import { createCustomer, createOrder, createOrGetTapPaymentAttempt, getAppSetting, recordTapHostedCheckout } from "./db";
import { createTapHostedCheckout, getTapSecretForEnvironment } from "./tapPayments";
import { getDb } from "./db";
import { customers, orders } from "../drizzle/schema";
import { eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";

const stateFile = "/tmp/tap-success-state.json";

async function main() {
  const raw = await getAppSetting("electronic_payment_providers_config");
  if (!raw) throw new Error("Tap configuration is missing");
  const providers = JSON.parse(raw) as Array<Record<string, unknown>>;
  const tap = providers.find((provider) => provider.code === "tap");
  const merchantId = typeof tap?.merchantId === "string" ? tap.merchantId.trim() : "";
  if (!merchantId || tap?.enabled !== true || tap?.mode !== "test") throw new Error("Tap Sandbox is not enabled");
  const secret = getTapSecretForEnvironment("test");
  if (!secret) throw new Error("Tap Sandbox secret is unavailable");
  const callbackUrl = typeof tap.callbackUrl === "string" ? tap.callbackUrl : "";
  const callback = new URL(callbackUrl);
  const suffix = randomUUID().replace(/-/g, "").slice(0, 10);
  const phone = `+9733363${String(Math.floor(1000 + Math.random() * 9000))}`;
  const customerId = await createCustomer({
    name: `Tap Sandbox Customer ${suffix}`,
    phone,
    passwordHash: "tap-sandbox-test-only",
    country: "Bahrain",
    city: "Manama",
  });
  const orderNumber = `TST-TAP-${suffix}`.slice(0, 20);
  const orderId = await createOrder({
    orderNumber,
    customerId: Number(customerId),
    products: JSON.stringify([{ name: "Tap Sandbox test item", quantity: 1, price: "1.000" }]),
    deliveryAddress: "Tap Sandbox test address",
    pickupAddress: "Tap Sandbox test pickup",
    notes: "Temporary Tap Sandbox success test; delete after verification",
    status: "new",
    paymentMethod: "card",
    fulfillmentType: "delivery",
    subtotal: "1.000",
    deliveryFee: "0.000",
    couponDiscount: "0.000",
    grandTotal: "1.000",
    deliveryOption: "local",
    approvalStatus: "not_required",
    isArchived: false,
  });
  const idempotencyKey = `tap:test:success:${suffix}`;
  const attempt = await createOrGetTapPaymentAttempt({
    orderId: Number(orderId),
    orderNumber,
    idempotencyKey,
    expectedAmount: "1.000",
    environment: "test",
  });
  const checkout = await createTapHostedCheckout({
    secret,
    amount: "1.000",
    currency: "BHD",
    customer: { name: `Tap Sandbox Customer ${suffix}`, phone },
    merchantId,
    orderNumber,
    transactionReference: `tap-${attempt.id}`,
    idempotencyKey,
    redirectUrl: `${callback.origin}/customer/payment-result`,
    webhookUrl: callback.toString(),
  });
  const saved = await recordTapHostedCheckout({
    id: attempt.id,
    providerChargeId: checkout.chargeId,
    redirectUrl: checkout.redirectUrl,
    providerReference: checkout.providerReference,
  });
  await writeFile(stateFile, JSON.stringify({ customerId: Number(customerId), orderId: Number(orderId), attemptId: saved.id, chargeId: checkout.chargeId, orderNumber }, null, 2));
  console.log(JSON.stringify({ stateFile, customerId: Number(customerId), orderId: Number(orderId), attemptId: saved.id, chargeId: checkout.chargeId, orderNumber, redirectUrl: checkout.redirectUrl }, null, 2));
  void getDb;
}

void main().catch((error) => { console.error(error instanceof Error ? error.message : "Tap test setup failed"); process.exitCode = 1; });

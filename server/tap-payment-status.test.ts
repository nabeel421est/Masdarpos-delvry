import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as db from "./db";
import { appRouter } from "./routers";
import { makeCtx } from "./test-helpers";

const suffix = randomUUID().slice(0, 8);
const ownerToken = `tap-status-owner-${randomUUID()}`;
const otherToken = `tap-status-other-${randomUUID()}`;
let ownerId = 0;
let otherId = 0;
let orderId = 0;

describe("حالة Tap المقيدة بمالك الطلب", () => {
  beforeAll(async () => {
    ownerId = Number(await db.createCustomer({
      name: "مالك حالة Tap",
      phone: `0793${suffix}`,
      passwordHash: "test-only-no-login",
    }));
    otherId = Number(await db.createCustomer({
      name: "عميل آخر لحالة Tap",
      phone: `0794${suffix}`,
      passwordHash: "test-only-no-login",
    }));
    await db.createSession(ownerToken, "customer", ownerId);
    await db.createSession(otherToken, "customer", otherId);
    orderId = Number(await db.createOrder({
      orderNumber: `TAP-S-${suffix}`,
      customerId: ownerId,
      products: "طلب اختبار حالة Tap",
      storeItems: JSON.stringify([{ productId: 1, name: "صنف تجريبي", qty: 1, price: 1.25, lineTotal: 1.25 }]),
      deliveryAddress: "عنوان اختبار",
      pickupAddress: "المحل",
      status: "new",
      fulfillmentType: "delivery",
      paymentMethod: "card",
      grandTotal: "1.250",
      approvalStatus: "pending",
    }));
  });

  afterAll(async () => {
    const database = await db.getDb();
    if (!database) return;
    const { customers, orders, paymentTransactions, sessions } = await import("../drizzle/schema");
    const { eq, inArray } = await import("drizzle-orm");
    if (orderId) await database.delete(paymentTransactions).where(eq(paymentTransactions.orderId, orderId));
    await database.delete(sessions).where(inArray(sessions.token, [ownerToken, otherToken]));
    if (orderId) await database.delete(orders).where(eq(orders.id, orderId));
    await database.delete(customers).where(inArray(customers.id, [ownerId, otherId].filter(Boolean)));
  });

  it("يعيد أقل حالة ممكنة للمالك ولا يعامل محاولة INITIATED كدفعة ناجحة", async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    const beforeAttempt = await caller.delivery.tapPaymentStatus({ token: ownerToken, orderId });
    expect(beforeAttempt).toMatchObject({ status: "not_started", webhookVerified: false, environment: null });

    const attempt = await db.createOrGetTapPaymentAttempt({
      orderId,
      orderNumber: `TAP-S-${suffix}`,
      idempotencyKey: `tap:test:status:${suffix}`,
      expectedAmount: "1.250",
      environment: "test",
    });
    await db.recordTapHostedCheckout({
      id: attempt.id,
      providerChargeId: `chg_test_${suffix}`,
      providerReference: `ref_test_${suffix}`,
      redirectUrl: "https://tap.company/checkout/test",
    });

    const initiated = await caller.delivery.tapPaymentStatus({ token: ownerToken, orderId });
    expect(initiated).toEqual({
      orderNumber: `TAP-S-${suffix}`,
      status: "initiated",
      webhookVerified: false,
      environment: "test",
      expectedAmount: "1.250",
    });
    expect(initiated).not.toHaveProperty("redirectUrl");
    expect(initiated).not.toHaveProperty("providerChargeId");
    expect(initiated).not.toHaveProperty("providerReference");
  });

  it("يرفض قراءة الحالة لعميل غير مالك", async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    await expect(caller.delivery.tapPaymentStatus({ token: otherToken, orderId })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("يرفض قراءة الحالة بعد انتهاء جلسة المالك", async () => {
    const database = await db.getDb();
    const { sessions } = await import("../drizzle/schema");
    const { eq } = await import("drizzle-orm");
    await database!.update(sessions).set({ expiresAt: new Date(Date.now() - 60_000) }).where(eq(sessions.token, ownerToken));
    const caller = appRouter.createCaller(makeCtx() as any);
    await expect(caller.delivery.tapPaymentStatus({ token: ownerToken, orderId })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });
});

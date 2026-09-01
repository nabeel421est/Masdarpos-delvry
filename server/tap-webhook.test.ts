import { afterAll, describe, expect, it } from "vitest";
import { createHmac } from "node:crypto";
import { eq } from "drizzle-orm";
import { paymentTransactions } from "../drizzle/schema";
import {
  createOrGetTapPaymentAttempt,
  getDb,
  getTapPaymentAttempt,
  recordTapHostedCheckout,
} from "./db";
import {
  buildTapChargeHashInput,
  mapTapFinalStatus,
  parseTapChargeWebhook,
  processVerifiedTapChargeWebhook,
  tapWebhookHandler,
  verifyTapChargeWebhookHash,
} from "./tapWebhook";

const secret = "sk_test_webhook_example";
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const createdIds: number[] = [];

function rawEvent(overrides: Record<string, unknown> = {}) {
  return Buffer.from(JSON.stringify({
    id: `chg_test_${suffix}`,
    live_mode: false,
    status: "CAPTURED",
    amount: 2.75,
    currency: "BHD",
    reference: { order: `ST-TAP-${suffix}`, transaction: "tap-0", gateway: "", payment: "ref-1" },
    transaction: { created: "1788286248727" },
    ...overrides,
  }));
}

function makeResponse() {
  return {
    statusCode: 0,
    body: undefined as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(body: unknown) {
      this.body = body;
      return this;
    },
  };
}

afterAll(async () => {
  const database = await getDb();
  for (const id of createdIds) {
    if (database) await database.delete(paymentTransactions).where(eq(paymentTransactions.id, id));
  }
});

describe("التحقق من Webhook Tap", () => {
  it("يتحقق من hashstring بمقارنة ثابتة الزمن ويرفض التوقيع الخاطئ", () => {
    const event = parseTapChargeWebhook(rawEvent());
    const validHash = createHmac("sha256", secret).update(buildTapChargeHashInput(event), "utf8").digest("hex");
    expect(verifyTapChargeWebhookHash(event, validHash, secret)).toBe(true);
    expect(verifyTapChargeWebhookHash(event, "0".repeat(64), secret)).toBe(false);
  });

  it("يرفض حمولة غير نهائية أو لا تحمل المراجع الإجبارية", () => {
    expect(() => parseTapChargeWebhook(rawEvent({ status: "INITIATED" }))).toThrow("حالة Tap");
    expect(() => parseTapChargeWebhook(Buffer.from(JSON.stringify({ id: "x", live_mode: false })))).toThrow("حقل status");
  });

  it("يحوّل كل حالات Tap النهائية الموثقة إلى نتيجة محلية آمنة", () => {
    expect(mapTapFinalStatus("CAPTURED")).toMatchObject({ status: "captured", failureCode: null });
    expect(mapTapFinalStatus("FAILED")).toMatchObject({ status: "failed", failureCode: "tap_failed" });
    expect(mapTapFinalStatus("ABANDONED")).toMatchObject({ status: "cancelled", failureCode: "tap_abandoned" });
    expect(mapTapFinalStatus("CANCELLED")).toMatchObject({ status: "cancelled", failureCode: "tap_cancelled" });
    expect(mapTapFinalStatus("DECLINED")).toMatchObject({ status: "failed", failureCode: "tap_declined" });
    expect(mapTapFinalStatus("RESTRICTED")).toMatchObject({ status: "failed", failureCode: "tap_restricted" });
    expect(mapTapFinalStatus("VOID")).toMatchObject({ status: "cancelled", failureCode: "tap_void" });
    expect(mapTapFinalStatus("TIMEDOUT")).toMatchObject({ status: "expired", failureCode: "tap_timedout" });
    expect(mapTapFinalStatus("UNKNOWN")).toMatchObject({ status: "failed", failureCode: "tap_unknown" });
  });

  it("لا يحدّث السجل إلا بعد تطابق Charge والمبلغ والعُملة ومرجع الطلب، ثم يرفض التكرار", async () => {
    const attempt = await createOrGetTapPaymentAttempt({
      orderId: 0,
      orderNumber: `ST-TAP-${suffix}`,
      idempotencyKey: `tap-webhook-${suffix}`,
      expectedAmount: "2.750",
      environment: "test",
    });
    createdIds.push(attempt.id);
    await recordTapHostedCheckout({
      id: attempt.id,
      providerChargeId: `chg_test_${suffix}`,
      redirectUrl: "https://tap.company/checkout/test",
      providerReference: "ref-1",
    });
    const event = parseTapChargeWebhook(rawEvent({
      reference: { order: `ST-TAP-${suffix}`, transaction: `tap-${attempt.id}`, gateway: "", payment: "ref-1" },
    }));
    const mismatch = { ...event, amount: 2.76 };
    await expect(processVerifiedTapChargeWebhook(mismatch, "test")).rejects.toThrow("لا تطابق");
    await expect(processVerifiedTapChargeWebhook(event, "test")).resolves.toEqual({ duplicate: false, status: "captured" });
    await expect(processVerifiedTapChargeWebhook(event, "test")).resolves.toEqual({ duplicate: true, status: "captured" });
  });

  it("يعالج إشعاري نجاح متزامنين كفائز واحد وإعادة واحدة", async () => {
    const attempt = await createOrGetTapPaymentAttempt({
      orderId: 0,
      orderNumber: `ST-TAP-RACE-${suffix}`,
      idempotencyKey: `tap-webhook-race-${suffix}`,
      expectedAmount: "2.750",
      environment: "test",
    });
    createdIds.push(attempt.id);
    await recordTapHostedCheckout({
      id: attempt.id,
      providerChargeId: `chg_test_race_${suffix}`,
      redirectUrl: "https://tap.company/checkout/test",
      providerReference: "ref-race",
    });
    const event = parseTapChargeWebhook(rawEvent({
      id: `chg_test_race_${suffix}`,
      reference: { order: `ST-TAP-RACE-${suffix}`, transaction: `tap-${attempt.id}`, gateway: "", payment: "ref-race" },
    }));
    const outcomes = await Promise.all([
      processVerifiedTapChargeWebhook(event, "test"),
      processVerifiedTapChargeWebhook(event, "test"),
    ]);
    expect(outcomes.map((outcome) => outcome.duplicate).sort()).toEqual([false, true]);
    expect(outcomes.every((outcome) => outcome.status === "captured")).toBe(true);
  });

  it("لا يثبت أي حالة عندما يكون توقيع المسار غير صالح", async () => {
    const attempt = await createOrGetTapPaymentAttempt({
      orderId: 0,
      orderNumber: `ST-H-${suffix}`,
      idempotencyKey: `tap-webhook-handler-${suffix}`,
      expectedAmount: "2.750",
      environment: "test",
    });
    createdIds.push(attempt.id);
    const chargeId = `chg_test_handler_${suffix}`;
    await recordTapHostedCheckout({
      id: attempt.id,
      providerChargeId: chargeId,
      redirectUrl: "https://tap.company/checkout/test",
      providerReference: "ref-handler",
    });
    const body = rawEvent({
      id: chargeId,
      reference: { order: `ST-H-${suffix}`, transaction: `tap-${attempt.id}`, gateway: "", payment: "ref-handler" },
    });
    const event = parseTapChargeWebhook(body);
    const previousSecret = process.env.TAP_SECRET_KEY;
    process.env.TAP_SECRET_KEY = secret;
    try {
      const invalidResponse = makeResponse();
      await tapWebhookHandler({
        body,
        header: (name: string) => name === "content-type" ? "application/json" : "0".repeat(64),
      } as any, invalidResponse as any);
      expect(invalidResponse.statusCode).toBe(401);
      expect((await getTapPaymentAttempt(attempt.id))?.status).toBe("initiated");
      expect((await getTapPaymentAttempt(attempt.id))?.webhookVerified).toBe(false);

      const validResponse = makeResponse();
      const validHash = createHmac("sha256", secret).update(buildTapChargeHashInput(event), "utf8").digest("hex");
      await tapWebhookHandler({
        body,
        header: (name: string) => name === "content-type" ? "application/json" : validHash,
      } as any, validResponse as any);
      expect(validResponse.statusCode).toBe(200);
      expect((await getTapPaymentAttempt(attempt.id))?.status).toBe("captured");
      expect((await getTapPaymentAttempt(attempt.id))?.webhookVerified).toBe(true);
    } finally {
      if (previousSecret === undefined) delete process.env.TAP_SECRET_KEY;
      else process.env.TAP_SECRET_KEY = previousSecret;
    }
  });
});

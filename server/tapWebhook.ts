import { createHmac, timingSafeEqual } from "node:crypto";
import type { Request, Response } from "express";
import * as db from "./db";
import { getTapSecretForEnvironment, type TapEnvironment } from "./tapPayments";

export type TapWebhookCharge = {
  id: string;
  liveMode: boolean;
  status: "CAPTURED" | "FAILED" | "ABANDONED" | "CANCELLED" | "DECLINED" | "RESTRICTED" | "VOID" | "TIMEDOUT" | "UNKNOWN";
  amount: number;
  currency: "BHD";
  reference: { order: string; transaction: string; gateway: string; payment: string };
  created: string;
};

export class TapWebhookError extends Error {
  constructor(public readonly kind: "payload" | "signature" | "mismatch" | "replay" | "configuration", message: string) {
    super(message);
    this.name = "TapWebhookError";
  }
}

const TAP_FINAL_STATUS_MAP = {
  CAPTURED: { status: "captured", failureCode: null, failureMessage: null },
  FAILED: { status: "failed", failureCode: "tap_failed", failureMessage: "لم تكتمل عملية الدفع لدى Tap." },
  ABANDONED: { status: "cancelled", failureCode: "tap_abandoned", failureMessage: "تم التخلي عن عملية الدفع لدى Tap." },
  CANCELLED: { status: "cancelled", failureCode: "tap_cancelled", failureMessage: "أُلغيت عملية الدفع لدى Tap." },
  DECLINED: { status: "failed", failureCode: "tap_declined", failureMessage: "رُفضت عملية الدفع لدى Tap." },
  RESTRICTED: { status: "failed", failureCode: "tap_restricted", failureMessage: "قُيّدت عملية الدفع لدى Tap." },
  VOID: { status: "cancelled", failureCode: "tap_void", failureMessage: "أُبطلت عملية الدفع لدى Tap." },
  TIMEDOUT: { status: "expired", failureCode: "tap_timedout", failureMessage: "انتهت مهلة عملية الدفع لدى Tap." },
  UNKNOWN: { status: "failed", failureCode: "tap_unknown", failureMessage: "تعذر تأكيد نتيجة الدفع لدى Tap." },
} as const;

export function mapTapFinalStatus(status: TapWebhookCharge["status"]) {
  return TAP_FINAL_STATUS_MAP[status];
}

function asShortString(value: unknown, name: string, maxLength = 160): string {
  if (typeof value !== "string" && typeof value !== "number") {
    throw new TapWebhookError("payload", `حقل ${name} غير صالح.`);
  }
  const result = String(value).trim();
  if (!result || result.length > maxLength) throw new TapWebhookError("payload", `حقل ${name} غير صالح.`);
  return result;
}

function asOptionalShortString(value: unknown, name: string, maxLength = 160): string {
  if (value == null) return "";
  if (typeof value !== "string" && typeof value !== "number") {
    throw new TapWebhookError("payload", `حقل ${name} غير صالح.`);
  }
  const result = String(value).trim();
  if (result.length > maxLength) throw new TapWebhookError("payload", `حقل ${name} غير صالح.`);
  return result;
}

function asObject(value: unknown, name: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new TapWebhookError("payload", `كائن ${name} غير صالح.`);
  }
  return value as Record<string, unknown>;
}

export function formatTapAmount(amount: number, currency: string): string {
  const decimals = ["BHD", "KWD", "OMR", "JOD"].includes(currency) ? 3 : 2;
  if (!Number.isFinite(amount) || amount <= 0 || Math.round(amount * 10 ** decimals) !== amount * 10 ** decimals) {
    throw new TapWebhookError("payload", "قيمة مبلغ Tap غير صالحة.");
  }
  return amount.toFixed(decimals);
}

/** يطابق سلسلة الحقول وترتيبها ما هو موثق من Tap لمسار Charge. */
export function buildTapChargeHashInput(event: TapWebhookCharge): string {
  return `x_id${event.id}x_amount${formatTapAmount(event.amount, event.currency)}x_currency${event.currency}` +
    `x_gateway_reference${event.reference.gateway}x_payment_reference${event.reference.payment}` +
    `x_status${event.status}x_created${event.created}`;
}

export function parseTapChargeWebhook(rawBody: Buffer): TapWebhookCharge {
  let value: unknown;
  try {
    value = JSON.parse(rawBody.toString("utf8"));
  } catch {
    throw new TapWebhookError("payload", "تعذر قراءة بيانات Tap.");
  }
  const body = asObject(value, "الطلب");
  const id = asShortString(body.id, "id", 128);
  if (typeof body.live_mode !== "boolean") {
    throw new TapWebhookError("payload", "حقل live_mode غير صالح.");
  }
  const statusValue = asShortString(body.status, "status", 24).toUpperCase();
  if (!Object.prototype.hasOwnProperty.call(TAP_FINAL_STATUS_MAP, statusValue)) {
    throw new TapWebhookError("payload", "حالة Tap ليست حالة نهائية مدعومة.");
  }
  const status = statusValue as TapWebhookCharge["status"];
  const amount = typeof body.amount === "number" ? body.amount : Number(body.amount);
  const currency = asShortString(body.currency, "currency", 3).toUpperCase();
  if (currency !== "BHD") throw new TapWebhookError("payload", "عملة Tap غير مدعومة.");
  formatTapAmount(amount, currency);
  const reference = asObject(body.reference, "reference");
  const transaction = asObject(body.transaction, "transaction");
  return {
    id,
    liveMode: body.live_mode,
    status,
    amount,
    currency,
    reference: {
      order: asShortString(reference.order, "reference.order", 32),
      transaction: asShortString(reference.transaction, "reference.transaction", 160),
      gateway: asOptionalShortString(reference.gateway, "reference.gateway", 160),
      payment: asOptionalShortString(reference.payment, "reference.payment", 160),
    },
    created: asShortString(transaction.created, "transaction.created", 32),
  };
}

export function verifyTapChargeWebhookHash(event: TapWebhookCharge, providedHash: string | undefined, secret: string): boolean {
  if (!providedHash || !/^[a-f0-9]{64}$/i.test(providedHash) || !secret) return false;
  const expected = createHmac("sha256", secret).update(buildTapChargeHashInput(event), "utf8").digest();
  const received = Buffer.from(providedHash, "hex");
  return received.length === expected.length && timingSafeEqual(expected, received);
}

function equalBhdAmounts(left: number, right: string): boolean {
  try {
    return formatTapAmount(left, "BHD") === formatTapAmount(Number(right), "BHD");
  } catch {
    return false;
  }
}

export async function processVerifiedTapChargeWebhook(event: TapWebhookCharge, environment: TapEnvironment) {
  const attempt = await db.getTapPaymentAttemptByProviderChargeId(event.id);
  if (!attempt || attempt.environment !== environment) {
    throw new TapWebhookError("mismatch", "لا توجد محاولة دفع مطابقة.");
  }
  if (attempt.webhookEventId) {
    if (attempt.webhookEventId === event.id && attempt.webhookVerified) return { duplicate: true, status: attempt.status };
    throw new TapWebhookError("replay", "تمت معالجة إشعار Tap سابقاً.");
  }
  if (
    attempt.currency !== event.currency ||
    !equalBhdAmounts(event.amount, attempt.expectedAmount) ||
    attempt.orderNumber !== event.reference.order ||
    event.reference.transaction !== `tap-${attempt.id}`
  ) {
    throw new TapWebhookError("mismatch", "بيانات إشعار Tap لا تطابق محاولة الدفع.");
  }
  const outcome = await db.finalizeVerifiedTapPaymentWebhook({
    id: attempt.id,
    providerChargeId: event.id,
    webhookEventId: event.id,
    ...mapTapFinalStatus(event.status),
  });
  return { duplicate: outcome.duplicate, status: outcome.transaction.status };
}

/** مسار منفصل عن tRPC؛ Tap يستدعيه خادمياً ولا يقرأ منه المتصفح. */
export async function tapWebhookHandler(req: Request, res: Response) {
  const contentType = req.header("content-type")?.toLowerCase() ?? "";
  if (!contentType.startsWith("application/json") || !Buffer.isBuffer(req.body)) {
    res.status(415).json({ received: false });
    return;
  }
  try {
    const event = parseTapChargeWebhook(req.body);
    const environment: TapEnvironment = event.liveMode ? "live" : "test";
    const secret = getTapSecretForEnvironment(environment);
    if (!secret) {
      throw new TapWebhookError("configuration", "إعداد Tap لهذا الوضع غير مكتمل.");
    }
    if (!verifyTapChargeWebhookHash(event, req.header("hashstring"), secret)) {
      throw new TapWebhookError("signature", "توقيع Tap غير صالح.");
    }
    await processVerifiedTapChargeWebhook(event, environment);
    res.status(200).json({ received: true });
  } catch (error) {
    const status = error instanceof TapWebhookError
      ? error.kind === "signature" ? 401 : error.kind === "payload" ? 400 : error.kind === "replay" ? 409 : 422
      : 500;
    // لا يسجل محتوى webhook أو التوقيع أو رؤوس الطلب، لأن حمولة Tap قد تحتوي بيانات دفع حساسة.
    res.status(status).json({ received: false });
  }
}

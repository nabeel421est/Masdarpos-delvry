import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { Request, Response } from "express";
import { getStripeWebhookSecret, StripeBillingError } from "./stripeBilling";
import * as subscriptionsDb from "./db/subscriptions";

const SIGNATURE_TOLERANCE_SECONDS = 300;

export type StripeWebhookEvent = {
  id: string;
  type: string;
  data: { object: Record<string, unknown> };
  livemode?: boolean;
};

export class StripeWebhookError extends Error {
  constructor(public readonly kind: "payload" | "signature" | "configuration" | "processing", message: string) {
    super(message);
    this.name = "StripeWebhookError";
  }
}

function shortString(value: unknown, name: string, max = 191) {
  if (typeof value !== "string" || value.length === 0 || value.length > max) {
    throw new StripeWebhookError("payload", `Stripe ${name} غير صالح.`);
  }
  return value;
}

export function verifyStripeWebhookSignature(
  rawBody: Buffer | string,
  signatureHeader: string | undefined,
  secret: string,
  nowMs = Date.now(),
  toleranceSeconds = SIGNATURE_TOLERANCE_SECONDS,
) {
  if (!signatureHeader || !/^whsec_[A-Za-z0-9_]+$/.test(secret)) return false;
  const parts = signatureHeader.split(",");
  const timestamp = parts.find((part) => part.startsWith("t="))?.slice(2);
  const signatures = parts.filter((part) => part.startsWith("v1=")).map((part) => part.slice(3));
  const timestampSeconds = Number(timestamp);
  if (!Number.isInteger(timestampSeconds) || Math.abs(Math.floor(nowMs / 1000) - timestampSeconds) > toleranceSeconds) return false;
  const signedPayload = `${timestamp}.${Buffer.isBuffer(rawBody) ? rawBody.toString("utf8") : rawBody}`;
  const expected = createHmac("sha256", secret).update(signedPayload, "utf8").digest();
  return signatures.some((candidate) => {
    if (!/^[a-f0-9]{64}$/i.test(candidate)) return false;
    const received = Buffer.from(candidate, "hex");
    return received.length === expected.length && timingSafeEqual(expected, received);
  });
}

export function parseStripeWebhookEvent(rawBody: Buffer): StripeWebhookEvent {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody.toString("utf8"));
  } catch {
    throw new StripeWebhookError("payload", "تعذر قراءة حدث Stripe.");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new StripeWebhookError("payload", "بنية حدث Stripe غير صالحة.");
  }
  const event = parsed as Record<string, unknown>;
  const data = event.data;
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new StripeWebhookError("payload", "بيانات حدث Stripe غير صالحة.");
  }
  const object = (data as Record<string, unknown>).object;
  if (!object || typeof object !== "object" || Array.isArray(object)) {
    throw new StripeWebhookError("payload", "كائن حدث Stripe غير صالح.");
  }
  return {
    id: shortString(event.id, "event id"),
    type: shortString(event.type, "event type", 160),
    data: { object: object as Record<string, unknown> },
    livemode: typeof event.livemode === "boolean" ? event.livemode : undefined,
  };
}

function payloadHash(rawBody: Buffer) {
  return createHash("sha256").update(rawBody).digest("hex");
}

/** مسار Stripe مستقل عن tRPC؛ يحتفظ بالجسم الخام للتحقق من التوقيع. */
export async function stripeWebhookHandler(req: Request, res: Response) {
  if (!req.header("content-type")?.toLowerCase().startsWith("application/json") || !Buffer.isBuffer(req.body)) {
    res.status(415).json({ received: false });
    return;
  }
  try {
    const secret = getStripeWebhookSecret();
    const signature = req.header("stripe-signature");
    if (!verifyStripeWebhookSignature(req.body, signature, secret)) {
      throw new StripeWebhookError("signature", "توقيع Stripe غير صالح.");
    }
    const event = parseStripeWebhookEvent(req.body);
    const result = await subscriptionsDb.processStripeWebhookEvent({
      providerEventId: event.id,
      eventType: event.type,
      payloadHash: payloadHash(req.body),
      object: event.data.object,
    });
    res.status(200).json({ received: true, duplicate: result.duplicate, status: result.status });
  } catch (error) {
    const status = error instanceof StripeWebhookError
      ? error.kind === "signature" ? 401 : error.kind === "payload" ? 400 : error.kind === "configuration" ? 503 : 422
      : error instanceof StripeBillingError && error.kind === "configuration" ? 503 : 500;
    // لا نسجل الحمولة أو التوقيع أو تفاصيل البطاقة؛ Stripe سيعيد المحاولة عند 4xx/5xx حسب حالته.
    res.status(status).json({ received: false });
  }
}

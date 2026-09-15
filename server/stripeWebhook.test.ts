import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { parseStripeWebhookEvent, verifyStripeWebhookSignature } from "./stripeWebhook";

function signed(raw: string, secret: string, timestamp: number) {
  const digest = createHmac("sha256", secret).update(`${timestamp}.${raw}`).digest("hex");
  return `t=${timestamp},v1=${digest}`;
}

describe("Stripe webhook verification", () => {
  const secret = "whsec_test_secret";
  const raw = JSON.stringify({ id: "evt_test_1", type: "invoice.paid", data: { object: { id: "in_test_1" } } });
  const now = 1_800_000_000_000;

  it("accepts the exact raw body with a fresh v1 signature", () => {
    expect(verifyStripeWebhookSignature(Buffer.from(raw), signed(raw, secret, Math.floor(now / 1000)), secret, now)).toBe(true);
  });

  it("rejects a modified body and an expired timestamp", () => {
    const timestamp = Math.floor(now / 1000);
    expect(verifyStripeWebhookSignature(Buffer.from(`${raw} `), signed(raw, secret, timestamp), secret, now)).toBe(false);
    expect(verifyStripeWebhookSignature(Buffer.from(raw), signed(raw, secret, timestamp - 301), secret, now)).toBe(false);
  });

  it("parses only a bounded event envelope", () => {
    const event = parseStripeWebhookEvent(Buffer.from(raw));
    expect(event).toMatchObject({ id: "evt_test_1", type: "invoice.paid" });
    expect(event.data.object.id).toBe("in_test_1");
    expect(() => parseStripeWebhookEvent(Buffer.from("{}"))).toThrow();
  });
});

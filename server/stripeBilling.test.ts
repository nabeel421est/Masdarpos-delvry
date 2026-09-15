import { describe, expect, it, vi } from "vitest";
import { buildStripeCheckoutForm, getStripeReadiness } from "./stripeBilling";

describe("Stripe billing safety contract", () => {
  it("keeps Checkout disabled when server secrets are absent", () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "");
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "");
    vi.stubEnv("VITE_STRIPE_PUBLISHABLE_KEY", "");
    vi.stubEnv("STRIPE_PUBLISHABLE_KEY", "");
    vi.stubEnv("PUBLIC_APP_URL", "");
    expect(getStripeReadiness()).toMatchObject({ configured: false, checkoutEnabled: false, webhookEnabled: false });
  });

  it("builds a subscription Checkout request with internal metadata", () => {
    const form = buildStripeCheckoutForm({
      providerPriceId: "price_test123",
      subscriptionId: 17,
      instanceId: 9,
      successUrl: "https://example.test/subscriptions?stripe=success",
      cancelUrl: "https://example.test/subscriptions?stripe=cancelled",
    });
    expect(form.get("mode")).toBe("subscription");
    expect(form.get("line_items[0][price]")).toBe("price_test123");
    expect(form.get("metadata[subscriptionId]")).toBe("17");
    expect(form.get("subscription_data[metadata][instanceId]")).toBe("9");
  });

  it("rejects an arbitrary non-Stripe price identifier", () => {
    expect(() => buildStripeCheckoutForm({
      providerPriceId: "https://attacker.invalid/price",
      subscriptionId: 17,
      instanceId: 9,
      successUrl: "https://example.test/success",
      cancelUrl: "https://example.test/cancel",
    })).toThrow("معرف سعر Stripe غير صالح");
  });
});

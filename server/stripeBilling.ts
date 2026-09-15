import type { Request } from "express";

const STRIPE_API_BASE = "https://api.stripe.com/v1";
const STRIPE_CHECKOUT_HOST = "https://checkout.stripe.com/";

export class StripeBillingError extends Error {
  constructor(
    public readonly kind: "configuration" | "request" | "response" | "payload",
    message: string,
  ) {
    super(message);
    this.name = "StripeBillingError";
  }
}

export type StripeReadiness = {
  provider: "stripe";
  configured: boolean;
  checkoutEnabled: boolean;
  webhookEnabled: boolean;
  missing: {
    secretKey: boolean;
    publishableKey: boolean;
    webhookSecret: boolean;
    publicAppUrl: boolean;
  };
  message: string;
};

function getStripeConfig() {
  return {
    secretKey: process.env.STRIPE_SECRET_KEY?.trim() ?? "",
    publishableKey: (process.env.VITE_STRIPE_PUBLISHABLE_KEY || process.env.STRIPE_PUBLISHABLE_KEY || "").trim(),
    webhookSecret: process.env.STRIPE_WEBHOOK_SECRET?.trim() ?? "",
    publicAppUrl: process.env.PUBLIC_APP_URL?.trim().replace(/\/$/, "") ?? "",
  };
}

export function getStripeReadiness(): StripeReadiness {
  const config = getStripeConfig();
  const missing = {
    secretKey: !config.secretKey,
    publishableKey: !config.publishableKey,
    webhookSecret: !config.webhookSecret,
    publicAppUrl: !config.publicAppUrl,
  };
  const configured = !missing.secretKey && !missing.publishableKey && !missing.webhookSecret && !missing.publicAppUrl;
  return {
    provider: "stripe",
    configured,
    checkoutEnabled: configured,
    webhookEnabled: !missing.webhookSecret,
    missing,
    message: configured
      ? "Stripe جاهز تقنياً؛ لا يبدأ التحصيل إلا من خلال Checkout وWebhook موثقين."
      : "التحصيل المتكرر متوقف حتى تكتمل مفاتيح Stripe وعنوان التطبيق العام من إعدادات الأسرار.",
  };
}

export function getStripePublicAppUrl(req?: Request): string {
  const configuredUrl = getStripeConfig().publicAppUrl;
  if (configuredUrl) return configuredUrl;
  if (!req) throw new StripeBillingError("configuration", "PUBLIC_APP_URL غير مهيأ.");
  const forwardedProto = req.header("x-forwarded-proto")?.split(",")[0]?.trim();
  const protocol = forwardedProto || req.protocol || "https";
  const host = req.get("host");
  if (!host) throw new StripeBillingError("configuration", "تعذر تحديد عنوان التطبيق العام.");
  return `${protocol}://${host}`;
}

function assertStripeKey() {
  const key = getStripeConfig().secretKey;
  if (!key || !/^sk_(test|live)_/.test(key)) {
    throw new StripeBillingError("configuration", "مفتاح Stripe السري غير مهيأ أو غير صالح.");
  }
  return key;
}

async function stripeRequest<T>(path: string, body?: URLSearchParams): Promise<T> {
  const key = assertStripeKey();
  let response: Response;
  try {
    response = await fetch(`${STRIPE_API_BASE}${path}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: body?.toString(),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new StripeBillingError("request", "تعذر الاتصال بمزود Stripe.");
  }
  const payload = await response.json().catch(() => null) as { error?: { message?: string; code?: string } } | T | null;
  if (!response.ok) {
    const error = payload && typeof payload === "object" && "error" in payload ? payload.error : undefined;
    throw new StripeBillingError("response", `رفض Stripe الطلب${error?.code ? ` (${error.code})` : ""}.`);
  }
  return payload as T;
}

export type StripeCheckoutSession = {
  id: string;
  url: string | null;
  mode?: string;
  status?: string;
};

export function buildStripeCheckoutForm(input: {
  providerPriceId: string;
  subscriptionId: number;
  instanceId: number;
  successUrl: string;
  cancelUrl: string;
}) {
  if (!/^price_[A-Za-z0-9]+$/.test(input.providerPriceId)) {
    throw new StripeBillingError("payload", "معرف سعر Stripe غير صالح.");
  }
  const form = new URLSearchParams();
  form.set("mode", "subscription");
  form.set("line_items[0][price]", input.providerPriceId);
  form.set("line_items[0][quantity]", "1");
  form.set("success_url", input.successUrl);
  form.set("cancel_url", input.cancelUrl);
  form.set("client_reference_id", `subscription:${input.subscriptionId}`);
  form.set("metadata[subscriptionId]", String(input.subscriptionId));
  form.set("metadata[instanceId]", String(input.instanceId));
  form.set("subscription_data[metadata][subscriptionId]", String(input.subscriptionId));
  form.set("subscription_data[metadata][instanceId]", String(input.instanceId));
  return form;
}

export async function createStripeCheckoutSession(input: {
  providerPriceId: string;
  subscriptionId: number;
  instanceId: number;
  successUrl: string;
  cancelUrl: string;
}) {
  const session = await stripeRequest<StripeCheckoutSession>(
    "/checkout/sessions",
    buildStripeCheckoutForm(input),
  );
  if (!session || typeof session.id !== "string" || typeof session.url !== "string" || !session.url.startsWith(STRIPE_CHECKOUT_HOST)) {
    throw new StripeBillingError("payload", "استجابة Checkout من Stripe غير صالحة.");
  }
  return { id: session.id, url: session.url };
}

export async function retryStripeInvoice(providerInvoiceId: string) {
  if (!/^in_[A-Za-z0-9]+$/.test(providerInvoiceId)) {
    throw new StripeBillingError("payload", "معرف فاتورة Stripe غير صالح.");
  }
  const invoice = await stripeRequest<{ id: string; status?: string; hosted_invoice_url?: string | null }>(
    `/invoices/${encodeURIComponent(providerInvoiceId)}/pay`,
  );
  return { id: invoice.id, status: invoice.status ?? null, hostedInvoiceUrl: invoice.hosted_invoice_url ?? null };
}

export function getStripeWebhookSecret() {
  const secret = getStripeConfig().webhookSecret;
  if (!secret || !/^whsec_/.test(secret)) {
    throw new StripeBillingError("configuration", "سر Webhook الخاص بـ Stripe غير مهيأ أو غير صالح.");
  }
  return secret;
}

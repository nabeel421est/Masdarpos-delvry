/**
 * طبقة Tap المعزولة. لا تُعاد الأسرار أو حمولة المزود كاملةً إلى أي مستهلك.
 * يعتمد التدفق على صفحة Tap المستضافة (`src_all`) ولا يستقبل بيانات البطاقة.
 */
export type TapEnvironment = "test" | "live";

export class TapPaymentError extends Error {
  constructor(
    public readonly reason:
      | "configuration"
      | "network"
      | "provider_rejected"
      | "invalid_response"
      | "validation",
    message: string,
    public readonly terminal: boolean,
    public readonly providerCode?: string,
    public readonly httpStatus?: number
  ) {
    super(message);
    this.name = "TapPaymentError";
  }
}

export function getTapSecretForEnvironment(
  environment: TapEnvironment
): string | null {
  const secret =
    environment === "test"
      ? process.env.TAP_PAYMENTS_TEST_SECRET_KEY || process.env.TAP_SECRET_KEY
      : process.env.TAP_PAYMENTS_LIVE_SECRET_KEY;
  const expectedPrefix = environment === "test" ? "sk_test_" : "sk_live_";
  return secret?.startsWith(expectedPrefix) ? secret : null;
}

function readTapProviderError(body: unknown): {
  code: string | null;
  message: string | null;
} {
  if (!body || typeof body !== "object") return { code: null, message: null };
  const record = body as Record<string, unknown>;
  const response =
    record.response && typeof record.response === "object"
      ? (record.response as Record<string, unknown>)
      : null;
  const firstError =
    Array.isArray(record.errors) &&
    record.errors[0] &&
    typeof record.errors[0] === "object"
      ? (record.errors[0] as Record<string, unknown>)
      : null;
  const code =
    [response?.code, firstError?.code, record.code].find(
      (value): value is string => typeof value === "string"
    ) ?? null;
  const message =
    [
      response?.message,
      firstError?.message,
      firstError?.description,
      record.message,
      record.description,
    ].find((value): value is string => typeof value === "string") ?? null;
  return {
    code: code?.slice(0, 100) ?? null,
    message: message?.slice(0, 240) ?? null,
  };
}

function tapProviderMessage(prefix: string, body: unknown) {
  const detail = readTapProviderError(body);
  return detail.message ? `${prefix} ${detail.message}` : prefix;
}

export async function testTapConnection(
  input: { secret: string; environment: TapEnvironment },
  options: { fetchImpl?: FetchLike; timeoutMs?: number } = {}
): Promise<{ ok: true; environment: TapEnvironment; status: number }> {
  const expectedPrefix = input.environment === "live" ? "sk_live_" : "sk_test_";
  if (!input.secret.startsWith(expectedPrefix)) {
    throw new TapPaymentError(
      "configuration",
      `مفتاح Tap لا يطابق وضع ${input.environment === "live" ? "الإنتاج" : "التجربة"}.`,
      false
    );
  }
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    options.timeoutMs ?? 10_000
  );
  let response: Response;
  try {
    response = await (options.fetchImpl ?? fetch)(
      "https://api.tap.company/v2/charges/list",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${input.secret}`,
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ limit: 1 }),
        signal: controller.signal,
      }
    );
  } catch (error) {
    throw new TapPaymentError(
      "network",
      error instanceof Error && error.name === "AbortError"
        ? "انتهت مهلة الاتصال بخوادم Tap."
        : "تعذر الوصول إلى خوادم Tap.",
      false
    );
  } finally {
    clearTimeout(timeout);
  }
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    // لا نحتاج محتوى الاستجابة لاختبار المصادقة.
  }
  const providerError = readTapProviderError(body);
  // Tap returns code 1249 when authentication succeeds but the account has no charges yet.
  if (providerError.code === "1249")
    return {
      ok: true,
      environment: input.environment,
      status: response.status,
    };
  if (response.status === 401 || response.status === 403) {
    throw new TapPaymentError(
      "configuration",
      tapProviderMessage("رفض Tap مفتاح المصادقة.", body),
      false,
      providerError.code ?? undefined,
      response.status
    );
  }
  if (!response.ok) {
    throw new TapPaymentError(
      "provider_rejected",
      tapProviderMessage("أعاد Tap استجابة غير متوقعة.", body),
      false,
      providerError.code ?? undefined,
      response.status
    );
  }
  return { ok: true, environment: input.environment, status: response.status };
}

function parseBahrainiPhone(phone: string): {
  countryCode: string;
  number: string;
} {
  let digits = phone.replace(/[^0-9]/g, "");
  if (digits.startsWith("00973")) digits = digits.slice(5);
  else if (digits.startsWith("973") && digits.length === 11)
    digits = digits.slice(3);
  if (!/^\d{8}$/.test(digits)) {
    throw new TapPaymentError(
      "validation",
      "رقم هاتف العميل غير صالح للدفع الإلكتروني.",
      false
    );
  }
  return { countryCode: "973", number: digits };
}

export type TapHostedCheckoutInput = {
  secret: string;
  amount: string;
  currency: "BHD";
  customer: { name: string; phone: string };
  merchantId: string;
  orderNumber: string;
  transactionReference: string;
  idempotencyKey: string;
  redirectUrl: string;
  webhookUrl: string;
};

type FetchLike = typeof fetch;

export function buildTapHostedCheckoutPayload(input: TapHostedCheckoutInput) {
  const amount = Number(input.amount);
  if (
    !Number.isFinite(amount) ||
    amount <= 0 ||
    Math.round(amount * 1000) !== amount * 1000
  ) {
    throw new TapPaymentError("validation", "قيمة طلب الدفع غير صالحة.", false);
  }
  const firstName = input.customer.name.trim().slice(0, 100);
  if (!firstName)
    throw new TapPaymentError(
      "validation",
      "اسم العميل غير صالح للدفع الإلكتروني.",
      false
    );
  const phone = parseBahrainiPhone(input.customer.phone);

  return {
    amount,
    currency: input.currency,
    customer_initiated: true,
    threeDSecure: true,
    save_card: false,
    description: `Masdar order ${input.orderNumber}`.slice(0, 250),
    reference: {
      transaction: input.transactionReference,
      order: input.orderNumber,
      idempotent: input.idempotencyKey,
    },
    receipt: { email: false, sms: false },
    customer: {
      first_name: firstName,
      phone: { country_code: phone.countryCode, number: phone.number },
    },
    merchant: { id: input.merchantId },
    source: { id: "src_all" },
    post: { url: input.webhookUrl },
    redirect: { url: input.redirectUrl },
  };
}

export type TapHostedCheckoutResult = {
  chargeId: string;
  redirectUrl: string;
  status: "INITIATED";
  providerReference: string | null;
};

export async function createTapHostedCheckout(
  input: TapHostedCheckoutInput,
  options: { fetchImpl?: FetchLike; timeoutMs?: number } = {}
): Promise<TapHostedCheckoutResult> {
  if (
    !input.secret.startsWith(
      input.secret.includes("sk_live_") ? "sk_live_" : "sk_test_"
    )
  ) {
    throw new TapPaymentError(
      "configuration",
      "مفتاح Tap الخادمي غير صالح للوضع المختار.",
      false
    );
  }
  const payload = buildTapHostedCheckoutPayload(input);
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    options.timeoutMs ?? 10_000
  );
  let response: Response;
  try {
    response = await (options.fetchImpl ?? fetch)(
      "https://api.tap.company/v2/charges/",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${input.secret}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      }
    );
  } catch (error) {
    const isTimeout = error instanceof Error && error.name === "AbortError";
    throw new TapPaymentError(
      "network",
      isTimeout
        ? "انتهت مهلة الاتصال ببوابة الدفع."
        : "تعذر الاتصال ببوابة الدفع.",
      false
    );
  } finally {
    clearTimeout(timeout);
  }

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    // لا تعاد استجابة المزود الخام؛ قد تحمل حقولاً غير ملائمة للسجل أو الواجهة.
  }
  if (!response.ok) {
    throw new TapPaymentError(
      "provider_rejected",
      "رفضت بوابة الدفع إنشاء جلسة الدفع.",
      true
    );
  }
  const result = body as {
    id?: unknown;
    status?: unknown;
    amount?: unknown;
    currency?: unknown;
    transaction?: { url?: unknown };
    reference?: { payment?: unknown };
  };
  const returnedAmount = Number(result?.amount);
  if (
    typeof result?.id !== "string" ||
    result.status !== "INITIATED" ||
    typeof result.transaction?.url !== "string" ||
    !result.transaction.url.startsWith("https://") ||
    !Number.isFinite(returnedAmount) ||
    returnedAmount !== Number(input.amount) ||
    result.currency !== input.currency
  ) {
    throw new TapPaymentError(
      "invalid_response",
      "استجابة بوابة الدفع غير صالحة.",
      true
    );
  }
  return {
    chargeId: result.id,
    redirectUrl: result.transaction.url,
    status: "INITIATED",
    providerReference:
      typeof result.reference?.payment === "string"
        ? result.reference.payment.slice(0, 160)
        : null,
  };
}

export type TapApplePayChargeInput = {
  secret: string;
  amount: string;
  currency: "BHD";
  token: string;
  merchantId: string;
  orderNumber: string;
  transactionReference: string;
  idempotencyKey: string;
  customer?: { name?: string; phone?: string };
};

export type TapApplePayChargeResult = {
  chargeId: string;
  status: "CAPTURED";
  providerReference: string | null;
};

/**
 * يحول token الصادر من Apple Pay Web SDK إلى Charge مكتمل. لا تُحفظ الفاتورة
 * في النظام قبل أن يعيد Tap حالة CAPTURED، ولا تُسجل بيانات بطاقة أو token.
 */
export async function createTapApplePayCharge(
  input: TapApplePayChargeInput,
  options: { fetchImpl?: FetchLike; timeoutMs?: number } = {}
): Promise<TapApplePayChargeResult> {
  if (!/^tok_[A-Za-z0-9_-]+$/.test(input.token)) {
    throw new TapPaymentError("validation", "رمز Apple Pay غير صالح.", false);
  }
  const amount = Number(input.amount);
  if (
    !Number.isFinite(amount) ||
    amount <= 0 ||
    Math.round(amount * 1000) !== amount * 1000
  ) {
    throw new TapPaymentError("validation", "قيمة Apple Pay غير صالحة.", false);
  }
  if (!/^sk_(test|live)_/.test(input.secret) || !input.merchantId.trim()) {
    throw new TapPaymentError(
      "configuration",
      "إعدادات Tap غير مكتملة.",
      false
    );
  }
  const customerName = input.customer?.name?.trim().slice(0, 100);
  const customerPhone = input.customer?.phone
    ? parseBahrainiPhone(input.customer.phone)
    : null;
  const payload: Record<string, unknown> = {
    amount,
    currency: input.currency,
    customer_initiated: true,
    threeDSecure: true,
    save_card: false,
    description: `Masdar POS Apple Pay ${input.orderNumber}`.slice(0, 250),
    reference: {
      transaction: input.transactionReference,
      order: input.orderNumber,
      idempotent: input.idempotencyKey,
    },
    receipt: { email: false, sms: false },
    merchant: { id: input.merchantId },
    source: { id: input.token },
  };
  if (customerName) {
    payload.customer = {
      first_name: customerName,
      ...(customerPhone
        ? {
            phone: {
              country_code: customerPhone.countryCode,
              number: customerPhone.number,
            },
          }
        : {}),
    };
  }
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    options.timeoutMs ?? 15_000
  );
  let response: Response;
  try {
    response = await (options.fetchImpl ?? fetch)(
      "https://api.tap.company/v2/charges/",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${input.secret}`,
          "Content-Type": "application/json",
          "Idempotency-Key": input.idempotencyKey,
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      }
    );
  } catch (error) {
    throw new TapPaymentError(
      "network",
      error instanceof Error && error.name === "AbortError"
        ? "انتهت مهلة الاتصال ببوابة الدفع."
        : "تعذر الاتصال ببوابة الدفع.",
      false
    );
  } finally {
    clearTimeout(timeout);
  }
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    // لا نعيد استجابة Tap الخام إلى المتصفح.
  }
  const result = body as {
    id?: unknown;
    status?: unknown;
    amount?: unknown;
    currency?: unknown;
    reference?: { payment?: unknown };
  };
  if (!response.ok || result.status !== "CAPTURED") {
    const providerError = readTapProviderError(body);
    throw new TapPaymentError(
      "provider_rejected",
      tapProviderMessage("لم تؤكد Tap عملية Apple Pay.", body),
      true,
      providerError.code ?? undefined,
      response.status
    );
  }
  if (
    typeof result.id !== "string" ||
    Number(result.amount) !== amount ||
    result.currency !== input.currency
  ) {
    throw new TapPaymentError(
      "invalid_response",
      "استجابة Apple Pay من Tap غير صالحة.",
      true
    );
  }
  return {
    chargeId: result.id,
    status: "CAPTURED",
    providerReference:
      typeof result.reference?.payment === "string"
        ? result.reference.payment.slice(0, 160)
        : null,
  };
}

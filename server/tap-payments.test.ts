import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildTapHostedCheckoutPayload,
  createTapApplePayCharge,
  createTapHostedCheckout,
  getTapSecretForEnvironment,
  TapPaymentError,
} from "./tapPayments";

const checkoutInput = {
  secret: "sk_test_example",
  amount: "4.500",
  currency: "BHD" as const,
  customer: { name: "عميل مصدر", phone: "+973 33334444" },
  merchantId: "merchant_test",
  orderNumber: "ST-00000001",
  transactionReference: "tap-10",
  idempotencyKey: "tap:test:order:10",
  redirectUrl: "https://delivdash-fptcqsw5.manus.space/customer/payment-result",
  webhookUrl: "https://delivdash-fptcqsw5.manus.space/api/tap/webhook",
};

describe("خدمة Tap المستضافة", () => {
  const originalTest = process.env.TAP_SECRET_KEY;
  const originalLive = process.env.TAP_PAYMENTS_LIVE_SECRET_KEY;

  afterEach(() => {
    if (originalTest === undefined) delete process.env.TAP_SECRET_KEY;
    else process.env.TAP_SECRET_KEY = originalTest;
    if (originalLive === undefined)
      delete process.env.TAP_PAYMENTS_LIVE_SECRET_KEY;
    else process.env.TAP_PAYMENTS_LIVE_SECRET_KEY = originalLive;
  });

  it("يبني حمولة Checkout مستضافة بلا أي بيانات بطاقة أو مبلغ من واجهة العميل", () => {
    const payload = buildTapHostedCheckoutPayload(checkoutInput);
    expect(payload).toMatchObject({
      amount: 4.5,
      currency: "BHD",
      source: { id: "src_all" },
      reference: {
        order: "ST-00000001",
        transaction: "tap-10",
        idempotent: "tap:test:order:10",
      },
      customer: { phone: { country_code: "973", number: "33334444" } },
    });
    expect(JSON.stringify(payload)).not.toMatch(/card_number|cvv|cvc|pan/i);
  });

  it("يعيد رابط Tap فقط بعد استجابة INITIATED المطابقة للمبلغ والعملة", async () => {
    const fetchImpl = async () =>
      new Response(
        JSON.stringify({
          id: "chg_test_1",
          status: "INITIATED",
          amount: 4.5,
          currency: "BHD",
          transaction: { url: "https://tap.company/checkout/test" },
          reference: { payment: "tap_reference_1" },
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    await expect(
      createTapHostedCheckout(checkoutInput, {
        fetchImpl: fetchImpl as typeof fetch,
      })
    ).resolves.toEqual({
      chargeId: "chg_test_1",
      redirectUrl: "https://tap.company/checkout/test",
      status: "INITIATED",
      providerReference: "tap_reference_1",
    });
  });

  it("يرفض استجابة مزود غير صالحة ولا يعرض محتواها الخام", async () => {
    const fetchImpl = async () =>
      new Response(
        JSON.stringify({
          id: "chg_test_2",
          status: "CAPTURED",
          amount: 4.5,
          currency: "BHD",
        }),
        { status: 200 }
      );
    await expect(
      createTapHostedCheckout(checkoutInput, {
        fetchImpl: fetchImpl as typeof fetch,
      })
    ).rejects.toMatchObject<TapPaymentError>({
      reason: "invalid_response",
      terminal: true,
    });
  });

  it("يقبل المفتاح السري المتوافق مع وضعه فقط", () => {
    process.env.TAP_SECRET_KEY = "sk_test_example";
    process.env.TAP_PAYMENTS_LIVE_SECRET_KEY = "sk_test_not_live";
    expect(getTapSecretForEnvironment("test")).toBe("sk_test_example");
    expect(getTapSecretForEnvironment("live")).toBeNull();
  });

  it("لا يعتبر Apple Pay ناجحاً إلا عند إعادة CAPTURED وبالمبلغ والعملة المطابقين", async () => {
    const fetchImpl = async (_url: string, init?: RequestInit) => {
      expect(init?.headers).toMatchObject({
        "Idempotency-Key": "mpos-apple-pay-1",
      });
      const payload = JSON.parse(String(init?.body));
      expect(payload.source).toEqual({ id: "tok_test_apple" });
      return new Response(
        JSON.stringify({
          id: "chg_test_apple",
          status: "CAPTURED",
          amount: 4.5,
          currency: "BHD",
          reference: { payment: "pay_apple_1" },
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    };
    await expect(
      createTapApplePayCharge(
        {
          secret: "sk_test_example",
          amount: "4.500",
          currency: "BHD",
          token: "tok_test_apple",
          merchantId: "merchant_test",
          orderNumber: "POS-0001",
          transactionReference: "mpos-apple-pay-1",
          idempotencyKey: "mpos-apple-pay-1",
        },
        { fetchImpl: fetchImpl as typeof fetch }
      )
    ).resolves.toEqual({
      chargeId: "chg_test_apple",
      status: "CAPTURED",
      providerReference: "pay_apple_1",
    });
  });

  it("يرفض token غير الصادر بصيغة Tap ولا يستدعي المزود", async () => {
    const fetchImpl = vi.fn();
    await expect(
      createTapApplePayCharge(
        {
          ...checkoutInput,
          token: "not-a-token",
        } as any,
        { fetchImpl }
      )
    ).rejects.toMatchObject<TapPaymentError>({ reason: "validation" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as bcrypt from "bcryptjs";
import { nanoid } from "nanoid";
import * as db from "./db";
import { appRouter } from "./routers";

const SETTING_KEY = "electronic_payment_providers_config";

function makeCtx() {
  return {
    user: null,
    req: { headers: {} } as any,
    res: { cookie: () => {}, clearCookie: () => {} } as any,
  };
}

describe("عقود المدفوعات الإلكترونية", () => {
  let adminCtx: ReturnType<typeof makeCtx>;
  let originalSetting: string | null = null;

  beforeAll(async () => {
    originalSetting = await db.getAppSetting(SETTING_KEY);
    const passwordHash = await bcrypt.hash("electronic-payments-test", 10);
    const adminId = await db.createAdmin({
      name: "مدير اختبار المدفوعات الإلكترونية",
      username: `electronic_payments_${nanoid(8)}`,
      passwordHash,
    });
    const token = nanoid(64);
    await db.createSession(token, "admin", adminId as number);
    adminCtx = makeCtx();
    (adminCtx.req.headers as any).authorization = `AdminToken ${token}`;
  }, 30000);

  afterAll(async () => {
    await db.setAppSetting(SETTING_KEY, originalSetting ?? "");
  }, 30000);

  it("يعيد المزودين الأربعة الافتراضيين دون بيانات اعتماد حساسة", async () => {
    await db.setAppSetting(SETTING_KEY, "");
    const result = await appRouter.createCaller(adminCtx as any).delivery.electronicProvidersAdmin();

    expect(result.providers.map((provider) => provider.code)).toEqual([
      "benefit_gateway",
      "tap",
      "myfatoorah",
      "paytabs",
    ]);
    expect(result.providers.every((provider) => provider.enabled === false)).toBe(true);
    expect(result.providers.every((provider) => provider.mode === "test")).toBe(true);
    expect(result.providers.every((provider) => provider.publicKey === "")).toBe(true);
  }, 30000);

  it("يحفظ الإعدادات غير الحساسة ويعيدها بالترتيب المعتمد", async () => {
    const caller = appRouter.createCaller(adminCtx as any);
    const providers = [
      { code: "benefit_gateway" as const, nameAr: "بوابة بنفت", nameEn: "Benefit Payment Gateway", enabled: true, mode: "test" as const, merchantId: "benefit-merchant", publicKey: "benefit-public", callbackUrl: "https://example.test/payments/benefit/callback" },
      { code: "tap" as const, nameAr: "تاب للمدفوعات", nameEn: "Tap Payments", enabled: false, mode: "test" as const, merchantId: "", publicKey: "", callbackUrl: "" },
      { code: "myfatoorah" as const, nameAr: "ماي فاتورة", nameEn: "MyFatoorah", enabled: false, mode: "test" as const, merchantId: "", publicKey: "", callbackUrl: "" },
      { code: "paytabs" as const, nameAr: "باي تابس", nameEn: "PayTabs", enabled: false, mode: "test" as const, merchantId: "", publicKey: "", callbackUrl: "" },
    ];

    await expect(caller.delivery.setElectronicProviders({ providers })).resolves.toEqual({ success: true });
    const saved = await caller.delivery.electronicProvidersAdmin();
    expect(saved.providers[0]).toMatchObject({
      code: "benefit_gateway",
      enabled: true,
      merchantId: "benefit-merchant",
      publicKey: "benefit-public",
      callbackUrl: "https://example.test/payments/benefit/callback",
    });
  }, 30000);

  it("يرفض تكرار المزود ورابط العودة غير الصالح", async () => {
    const caller = appRouter.createCaller(adminCtx as any);
    const baseProvider = { nameAr: "اختبار", nameEn: "Test", enabled: false, mode: "test" as const, merchantId: "", publicKey: "", callbackUrl: "" };
    await expect(caller.delivery.setElectronicProviders({
      providers: [
        { ...baseProvider, code: "benefit_gateway" as const },
        { ...baseProvider, code: "benefit_gateway" as const },
        { ...baseProvider, code: "myfatoorah" as const },
        { ...baseProvider, code: "paytabs" as const },
      ],
    })).rejects.toThrow("يجب إعداد كل مزود دفع مرة واحدة فقط");

    await expect(caller.delivery.setElectronicProviders({
      providers: [
        { ...baseProvider, code: "benefit_gateway" as const, callbackUrl: "ليس-رابطاً" },
        { ...baseProvider, code: "tap" as const },
        { ...baseProvider, code: "myfatoorah" as const },
        { ...baseProvider, code: "paytabs" as const },
      ],
    })).rejects.toThrow();
  }, 30000);

  it("يرفض تفعيل Tap عندما لا يكون المفتاح السري محفوظاً في إدارة الأسرار", async () => {
    const caller = appRouter.createCaller(adminCtx as any);
    const previous = process.env.TAP_PAYMENTS_TEST_SECRET_KEY;
    const previousManagedKey = process.env.TAP_SECRET_KEY;
    delete process.env.TAP_PAYMENTS_TEST_SECRET_KEY;
    delete process.env.TAP_SECRET_KEY;
    const providers = [
      { code: "benefit_gateway" as const, nameAr: "بوابة بنفت", nameEn: "Benefit Payment Gateway", enabled: false, mode: "test" as const, merchantId: "", publicKey: "", callbackUrl: "" },
      { code: "tap" as const, nameAr: "تاب للمدفوعات", nameEn: "Tap Payments", enabled: true, mode: "test" as const, merchantId: "", publicKey: "", callbackUrl: "" },
      { code: "myfatoorah" as const, nameAr: "ماي فاتورة", nameEn: "MyFatoorah", enabled: false, mode: "test" as const, merchantId: "", publicKey: "", callbackUrl: "" },
      { code: "paytabs" as const, nameAr: "باي تابس", nameEn: "PayTabs", enabled: false, mode: "test" as const, merchantId: "", publicKey: "", callbackUrl: "" },
    ];
    await expect(caller.delivery.setElectronicProviders({ providers })).rejects.toThrow("لا يمكن تفعيل Tap في وضع التجربة");
    if (previous === undefined) delete process.env.TAP_PAYMENTS_TEST_SECRET_KEY;
    else process.env.TAP_PAYMENTS_TEST_SECRET_KEY = previous;
    if (previousManagedKey === undefined) delete process.env.TAP_SECRET_KEY;
    else process.env.TAP_SECRET_KEY = previousManagedKey;
  }, 30000);

  it("يرفض القراءة والحفظ خارج جلسة الإدارة", async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    await expect(caller.delivery.electronicProvidersAdmin()).rejects.toThrow();
    await expect(caller.delivery.setElectronicProviders({ providers: [] })).rejects.toThrow();
  }, 30000);
});

import { describe, expect, it, beforeAll } from "vitest";
import { appRouter } from "./routers";
import * as db from "./db";
import { registerVerifiedCustomer } from "./test-helpers";

function makeCtx(cookie?: string) {
  return { user: null, req: { headers: cookie ? { cookie } : {} } as any, res: {} as any };
}

const suffix = Date.now().toString().slice(-6);

describe("تعديل عنوان العميل وتقرير طرق الدفع", () => {
  let customerToken: string;
  let customerId: number;

  beforeAll(async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    const reg = await registerVerifiedCustomer(caller, {
      name: "عميل عنوان",
      phone: `0761${suffix}5`,
      password: "test123456",
      country: "BH",
      city: "المنامة",
      flat: "11",
      building: "500",
      road: "2020",
      block: "310",
      area: "الجفير",
      locationLat: 26.21,
      locationLng: 50.59,
    });
    customerToken = reg.token;
    customerId = reg.customer.id as number;
  }, 60000);

  it("يجلب الملف الشخصي الكامل للعميل بما فيه العنوان والموقع", async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    const profile = await caller.auth.customerProfile({ token: customerToken });
    expect(profile).not.toBeNull();
    expect(profile?.city).toBe("المنامة");
    expect(profile?.flat).toBe("11");
    expect(Number(profile?.locationLat)).toBeCloseTo(26.21, 1);
  }, 30000);

  it("يحدّث العنوان والموقع بنجاح ويحفظ القيم الجديدة", async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    const res = await caller.auth.customerUpdateAddress({
      token: customerToken,
      country: "SA",
      city: "الرياض",
      flat: "33",
      building: "700",
      road: "3030",
      block: "420",
      area: "العليا",
      locationLat: 24.7136,
      locationLng: 46.6753,
    });
    expect(res.success).toBe(true);
    const customer = await db.getCustomerById(customerId);
    expect(customer?.country).toBe("SA");
    expect(customer?.city).toBe("الرياض");
    expect(customer?.area).toBe("العليا");
    expect(Number(customer?.locationLat)).toBeCloseTo(24.7136, 2);
  }, 30000);

  it("يرفض تعديل العنوان بدون جلسة صالحة", async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    await expect(
      caller.auth.customerUpdateAddress({
        token: "invalid-token-xyz",
        country: "BH",
        city: "المنامة",
        flat: "1",
        building: "1",
        road: "1",
        block: "1",
        area: "منطقة",
        locationLat: 26.2,
        locationLng: 50.5,
      })
    ).rejects.toThrow();
  }, 30000);

  it("يرفض تعديل العنوان بحقول ناقصة", async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    await expect(
      caller.auth.customerUpdateAddress({
        token: customerToken,
        country: "BH",
        city: "",
        flat: "1",
        building: "1",
        road: "1",
        block: "1",
        area: "منطقة",
        locationLat: 26.2,
        locationLng: 50.5,
      } as any)
    ).rejects.toThrow();
  }, 30000);

  it("getPaymentReport يجمع الطلبات المسلّمة حسب الشهر وطريقة الدفع", async () => {
    const report = await db.getPaymentReport();
    expect(Array.isArray(report)).toBe(true);
    // توجد طلبات مسلّمة سابقة في قاعدة البيانات (من اختبارات وتجارب سابقة)
    for (const row of report) {
      expect(row.month).toMatch(/^\d{4}-\d{2}$/);
      expect(row.total).toBe(row.deferred + row.card + row.benefit + row.cash + row.unspecified);
    }
  }, 30000);

  it("paymentReport يرفض الوصول بدون جلسة إدارة", async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    await expect(caller.orders.paymentReport()).rejects.toThrow();
  }, 30000);
});

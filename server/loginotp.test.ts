import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { appRouter } from "./routers";
import * as db from "./db";
import { makeCtx, registerVerifiedCustomer } from "./test-helpers";

const TEST_PHONE = "+97311100777";
const TEST_NAME = "عميل اختبار OTP";

function caller() {
  return appRouter.createCaller(makeCtx());
}

async function cleanup() {
  const existing = await db.getCustomerByPhone(TEST_PHONE);
  if (existing) await db.deleteCustomerById(existing.id);
  await db.deleteLoginOtp(TEST_PHONE);
}

describe("تسجيل دخول العملاء عبر رمز OTP واتساب (4 أرقام)", () => {
  beforeAll(async () => {
    await cleanup();
    await registerVerifiedCustomer(caller(), {
      name: TEST_NAME,
      phone: TEST_PHONE,
      password: "secret123",
      country: "BH",
      city: "المنامة",
      flat: "1",
      building: "2",
      road: "3",
      block: "4",
      area: "المنطقة",
      locationLat: 26.22,
      locationLng: 50.58,
    });
  }, 30000);

  afterAll(async () => {
    await cleanup();
  }, 30000);

  it("يرفض طلب رمز لرقم غير مسجل", async () => {
    await expect(
      caller().auth.requestLoginOtp({ phone: "+97399999000" })
    ).rejects.toThrow(/غير مسجل/);
  });

  it("يُنشئ رمزاً من 4 أرقام صالحاً 5 دقائق عند الطلب", async () => {
    const res = await caller().auth.requestLoginOtp({ phone: TEST_PHONE });
    expect(res.expiresInSeconds).toBe(300);
    const rec = await db.getLoginOtp(TEST_PHONE);
    expect(rec).toBeTruthy();
    expect(rec!.code).toMatch(/^\d{4}$/);
    expect(new Date(rec!.expiresAt).getTime()).toBeGreaterThan(Date.now());
  }, 20000);

  it("يمنع إعادة الطلب خلال 60 ثانية", async () => {
    await expect(
      caller().auth.requestLoginOtp({ phone: TEST_PHONE })
    ).rejects.toThrow(/الانتظار/);
  });

  it("يرفض الرمز الخاطئ ويزيد عدد المحاولات", async () => {
    const rec = await db.getLoginOtp(TEST_PHONE);
    const wrong = rec!.code === "1234" ? "4321" : "1234";
    await expect(
      caller().auth.verifyLoginOtp({ phone: TEST_PHONE, code: wrong })
    ).rejects.toThrow(/غير صحيح/);
    const after = await db.getLoginOtp(TEST_PHONE);
    expect(after!.attempts).toBeGreaterThanOrEqual(1);
  }, 20000);

  it("ينجح الدخول بالرمز الصحيح ويُنشئ جلسة ويحذف الرمز", async () => {
    const rec = await db.getLoginOtp(TEST_PHONE);
    const res = await caller().auth.verifyLoginOtp({ phone: TEST_PHONE, code: rec!.code });
    expect(res.token).toBeTruthy();
    expect(res.customer.phone).toBe(TEST_PHONE);
    // الرمز يُحذف بعد الاستخدام
    const after = await db.getLoginOtp(TEST_PHONE);
    expect(after).toBeFalsy();
    // لا يمكن إعادة استخدام الرمز
    await expect(
      caller().auth.verifyLoginOtp({ phone: TEST_PHONE, code: rec!.code })
    ).rejects.toThrow(/لم يُطلب/);
  }, 20000);

  it("الدخول بكلمة المرور ما زال يعمل كخيار بديل", async () => {
    const res = await caller().auth.customerLogin({ phone: TEST_PHONE, password: "secret123" });
    expect(res.token).toBeTruthy();
  }, 20000);
});

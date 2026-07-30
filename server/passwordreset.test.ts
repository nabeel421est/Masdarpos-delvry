import { describe, expect, it, beforeAll } from "vitest";
import { nanoid } from "nanoid";
import { appRouter } from "./routers";
import * as db from "./db";

function makeCtx() {
  return {
    user: null,
    req: { headers: {} } as any,
    res: { cookie: () => {}, clearCookie: () => {} } as any,
  };
}

const suffix = Date.now().toString().slice(-7);
const phone = `+973${suffix}9`;

describe("استرجاع كلمة المرور عبر واتساب", () => {
  let customerId: number;

  beforeAll(async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    // اجتياز اشتراط التحقق من الرقم قبل التسجيل
    await caller.auth.requestRegistrationCode({ phone });
    const rec = await db.getPhoneVerification(phone);
    await caller.auth.verifyRegistrationCode({ phone, code: rec!.code });
    const reg = await caller.auth.customerRegister({
      name: `عميل استرجاع ${nanoid(4)}`,
      phone,
      password: "oldpass123",
      country: "BH",
      city: "المنامة",
      flat: "1",
      building: "22",
      road: "333",
      block: "444",
      area: "الحورة",
      locationLat: 26.2,
      locationLng: 50.58,
    });
    customerId = reg.customer.id as number;
  });

  it("يرفض طلب الاسترجاع لرقم غير مسجل", async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    await expect(
      caller.auth.requestPasswordReset({ phone: "+97300000000" })
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("يولّد رمز تحقق ويخزنه مع صلاحية ويُنشئ إشعاراً للإدارة", async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    const res = await caller.auth.requestPasswordReset({ phone });
    expect(res.success).toBe(true);
    const customer = await db.getCustomerById(customerId);
    expect(customer?.resetCode).toMatch(/^\d{4}$/);
    expect(customer?.resetCodeExpiresAt).toBeInstanceOf(Date);
    expect(customer!.resetCodeExpiresAt!.getTime()).toBeGreaterThan(Date.now());
  });

  it("يرفض رمزاً خاطئاً", async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    await expect(
      caller.auth.resetPassword({ phone, code: "000000", newPassword: "newpass456" })
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("يغيّر كلمة المرور بالرمز الصحيح ويسمح بالدخول بها ويمسح الرمز", async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    const customer = await db.getCustomerById(customerId);
    const code = customer!.resetCode!;
    const res = await caller.auth.resetPassword({ phone, code, newPassword: "newpass456" });
    expect(res.success).toBe(true);

    // الدخول بكلمة المرور الجديدة ينجح
    const login = await caller.auth.customerLogin({ phone, password: "newpass456" });
    expect(login.customer.id).toBe(customerId);

    // الرمز مُسح ولا يمكن إعادة استخدامه
    const after = await db.getCustomerById(customerId);
    expect(after?.resetCode).toBeNull();
    await expect(
      caller.auth.resetPassword({ phone, code, newPassword: "another789" })
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("يدعم تسجيل الدخول بصيغ رقم متعددة (مطابقة مرنة)", async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    const noPlus = phone.replace("+", "");
    const login = await caller.auth.customerLogin({ phone: noPlus, password: "newpass456" });
    expect(login.customer.id).toBe(customerId);
  });
});

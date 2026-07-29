import { describe, expect, it, afterAll } from "vitest";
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
const phone = `+973${suffix}5`;
let createdCustomerId: number | null = null;

const registerPayload = {
  name: `عميل تحقق ${nanoid(4)}`,
  phone,
  password: "verify123",
  country: "BH",
  city: "المنامة",
  flat: "1",
  building: "10",
  road: "20",
  block: "30",
  area: "السيف",
  locationLat: 26.23,
  locationLng: 50.57,
};

describe("التحقق من رقم الواتساب عند تسجيل عميل جديد", () => {
  it("يرفض التسجيل بدون تحقق مسبق من الرقم", async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    await expect(caller.auth.customerRegister(registerPayload)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("يولّد رمز تحقق من 6 أرقام ويخزنه بصلاحية مستقبلية", async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    const res = await caller.auth.requestRegistrationCode({ phone });
    expect(res.success).toBe(true);
    const rec = await db.getPhoneVerification(phone);
    expect(rec).toBeTruthy();
    expect(rec!.code).toMatch(/^\d{6}$/);
    expect(new Date(rec!.expiresAt).getTime()).toBeGreaterThan(Date.now());
    expect(rec!.verified).toBeFalsy();
  });

  it("يمنع طلب رمز جديد قبل مرور 60 ثانية", async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    await expect(caller.auth.requestRegistrationCode({ phone })).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
    });
  });

  it("يرفض رمزاً خاطئاً ويحسب المحاولة", async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    await expect(
      caller.auth.verifyRegistrationCode({ phone, code: "000000" })
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    const rec = await db.getPhoneVerification(phone);
    expect(rec!.attempts).toBeGreaterThanOrEqual(1);
  });

  it("يقبل الرمز الصحيح ويعلّم الرقم كموثّق", async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    const rec = await db.getPhoneVerification(phone);
    const res = await caller.auth.verifyRegistrationCode({ phone, code: rec!.code });
    expect(res.success).toBe(true);
    const after = await db.getPhoneVerification(phone);
    expect(after!.verified).toBeTruthy();
  });

  it("يسمح بالتسجيل بعد التحقق وينظف سجل التحقق", async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    const reg = await caller.auth.customerRegister(registerPayload);
    expect(reg.token).toBeTruthy();
    expect(reg.customer.phone).toBe(phone);
    createdCustomerId = reg.customer.id as number;
    // السجل يُحذف بعد نجاح التسجيل (غير متزامن — ننتظر قليلاً)
    await new Promise((r) => setTimeout(r, 300));
    const rec = await db.getPhoneVerification(phone);
    expect(rec).toBeFalsy();
  });

  it("يرفض إرسال رمز لرقم مسجل مسبقاً", async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    await expect(caller.auth.requestRegistrationCode({ phone })).rejects.toMatchObject({
      code: "CONFLICT",
    });
  });

  afterAll(async () => {
    await db.deletePhoneVerification(phone).catch(() => {});
    if (createdCustomerId) {
      await db.deleteCustomerById(createdCustomerId).catch(() => {});
    }
  });
});

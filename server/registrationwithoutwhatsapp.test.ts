import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { appRouter } from "./routers";
import * as db from "./db";

const caller = appRouter.createCaller({
  user: null,
  req: { headers: {} } as any,
  res: { cookie: () => {}, clearCookie: () => {} } as any,
});

const local = `39${Date.now().toString().slice(-6)}`;
const phone = `+973${local}`;
const payload = {
  name: "عميل بدون واتساب",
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
let customerId: number | null = null;

describe("تسجيل العميل عندما يكون واتساب متوقفاً على الاستضافة", () => {
  beforeEach(() => {
    vi.stubEnv("WHATSAPP_LOCAL_ENABLED", "false");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });
  afterAll(async () => {
    if (customerId) await db.deleteCustomerById(customerId).catch(() => {});
  });

  it("يبقى الرمز مطلوباً إذا لم يُذكر أن واتساب متوقف", async () => {
    vi.stubEnv("WHATSAPP_LOCAL_ENABLED", "");
    await expect(caller.auth.customerRegister(payload)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("لا يطلب رمزاً، وينشئ الحساب، ويدخل بالرقم المحلي وكلمة المرور", async () => {
    const res = await caller.auth.requestRegistrationCode({ phone });
    expect(res.verificationRequired).toBe(false);
    expect(await db.getPhoneVerification(phone)).toBeFalsy();

    const reg = await caller.auth.customerRegister(payload);
    customerId = reg.customer.id as number;

    const login = await caller.auth.customerLogin({
      phone: local,
      password: payload.password,
    });
    expect(login.customer.id).toBe(customerId);
  });

  it("لا يسمح بتسجيل رقم له حساب", async () => {
    await expect(
      caller.auth.requestRegistrationCode({ phone })
    ).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(caller.auth.customerRegister(payload)).rejects.toMatchObject({
      code: "CONFLICT",
    });
  });
});

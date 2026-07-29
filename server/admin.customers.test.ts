import { describe, expect, it, beforeAll } from "vitest";
import * as bcrypt from "bcryptjs";
import { nanoid } from "nanoid";
import { appRouter } from "./routers";
import * as db from "./db";
import { registerVerifiedCustomer } from "./test-helpers";

function makeCtx() {
  return {
    user: null,
    req: { headers: {} } as any,
    res: { cookie: () => {}, clearCookie: () => {} } as any,
  };
}

const suffix = Date.now().toString().slice(-6);

describe("إدارة العملاء من لوحة التحكم", () => {
  let adminCtx: ReturnType<typeof makeCtx>;
  let customerId: number;
  let otherPhone: string;
  const phone = `0771${suffix}1`;

  beforeAll(async () => {
    // إنشاء مدير مؤقت وجلسة إدارة
    const uname = `cust_admin_${nanoid(6)}`;
    const passwordHash = await bcrypt.hash("adminpass123", 10);
    const adminId = await db.createAdmin({
      name: "مدير اختبار العملاء",
      username: uname,
      passwordHash,
    });
    const token = nanoid(64);
    await db.createSession(token, "admin", adminId as number);
    adminCtx = makeCtx();
    (adminCtx.req.headers as any).authorization = `AdminToken ${token}`;

    // تسجيل عميل تجريبي
    const pubCaller = appRouter.createCaller(makeCtx() as any);
    const reg = await registerVerifiedCustomer(pubCaller, {
      name: "عميل لوحة الإدارة",
      phone,
      password: "test123456",
      country: "BH",
      city: "المنامة",
      flat: "10",
      building: "200",
      road: "1010",
      block: "305",
      area: "السيف",
      locationLat: 26.23,
      locationLng: 50.55,
    });
    customerId = reg.customer.id as number;

    // عميل آخر لاختبار تعارض الهاتف
    otherPhone = `0772${suffix}2`;
    await registerVerifiedCustomer(pubCaller, {
      name: "عميل آخر",
      phone: otherPhone,
      password: "test123456",
      country: "BH",
      city: "المحرق",
      flat: "1",
      building: "2",
      road: "3",
      block: "4",
      area: "الحد",
      locationLat: 26.25,
      locationLng: 50.62,
    });
  }, 60000);

  it("customers.list يرجع العملاء مع عدد الطلبات", async () => {
    const caller = appRouter.createCaller(adminCtx as any);
    const list = await caller.customers.list();
    expect(Array.isArray(list)).toBe(true);
    const me = list.find((c) => c.id === customerId);
    expect(me).toBeTruthy();
    expect(me?.name).toBe("عميل لوحة الإدارة");
    expect(me?.phone).toBe(phone);
    expect(typeof Number(me?.ordersCount)).toBe("number");
  }, 30000);

  it("customers.list يرفض الوصول بدون جلسة إدارة", async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    await expect(caller.customers.list()).rejects.toThrow();
  }, 30000);

  it("customers.update يعدّل بيانات العميل ويحفظها", async () => {
    const caller = appRouter.createCaller(adminCtx as any);
    const res = await caller.customers.update({
      id: customerId,
      name: "عميل معدَّل",
      phone,
      country: "SA",
      city: "الدمام",
      flat: "55",
      building: "900",
      road: "4040",
      block: "777",
      area: "الشاطئ",
      locationLat: 26.4207,
      locationLng: 50.0888,
    });
    expect(res.success).toBe(true);
    const customer = await db.getCustomerById(customerId);
    expect(customer?.name).toBe("عميل معدَّل");
    expect(customer?.country).toBe("SA");
    expect(customer?.city).toBe("الدمام");
    expect(customer?.area).toBe("الشاطئ");
    expect(Number(customer?.locationLat)).toBeCloseTo(26.4207, 2);
  }, 30000);

  it("customers.update يغيّر كلمة المرور عند تمريرها ويقبل الدخول بها", async () => {
    const caller = appRouter.createCaller(adminCtx as any);
    await caller.customers.update({
      id: customerId,
      name: "عميل معدَّل",
      phone,
      country: "SA",
      city: "الدمام",
      flat: "55",
      building: "900",
      road: "4040",
      block: "777",
      area: "الشاطئ",
      locationLat: 26.4207,
      locationLng: 50.0888,
      password: "newpass789",
    });
    const pubCaller = appRouter.createCaller(makeCtx() as any);
    const login = await pubCaller.auth.customerLogin({ phone, password: "newpass789" });
    expect(login.token).toBeTruthy();
    await expect(
      pubCaller.auth.customerLogin({ phone, password: "test123456" })
    ).rejects.toThrow();
  }, 30000);

  it("customers.update يرفض رقم هاتف مستخدم لعميل آخر", async () => {
    const caller = appRouter.createCaller(adminCtx as any);
    await expect(
      caller.customers.update({
        id: customerId,
        name: "عميل معدَّل",
        phone: otherPhone,
        country: "SA",
        city: "الدمام",
        flat: "55",
        building: "900",
        road: "4040",
        block: "777",
        area: "الشاطئ",
        locationLat: 26.42,
        locationLng: 50.08,
      })
    ).rejects.toThrow();
  }, 30000);

  it("customers.update يرفض الوصول بدون جلسة إدارة", async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    await expect(
      caller.customers.update({
        id: customerId,
        name: "اختراق",
        phone,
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
});

import { describe, it, expect, beforeAll } from "vitest";
import * as bcrypt from "bcryptjs";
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

const suffix = Date.now().toString().slice(-6);

describe("أرشيف الطلبات وبيانات المندوب الموسعة", () => {
  let adminCtx: ReturnType<typeof makeCtx>;
  let driverId: number;

  beforeAll(async () => {
    // إنشاء مدير مؤقت وجلسة إدارة
    const uname = `arch_admin_${nanoid(6)}`;
    const passwordHash = await bcrypt.hash("adminpass123", 10);
    const adminId = await db.createAdmin({
      name: "مدير اختبار الأرشيف",
      username: uname,
      passwordHash,
    });
    const token = nanoid(64);
    await db.createSession(token, "admin", adminId as number);
    adminCtx = makeCtx();
    (adminCtx.req.headers as any).authorization = `AdminToken ${token}`;
  }, 60000);

  it("يرفض الوصول للأرشيف بدون جلسة إدارة", async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    await expect(caller.orders.archive({})).rejects.toThrow();
  });

  it("يرجع الأرشيف للإدارة مع بيانات العميل والمندوب", async () => {
    const caller = appRouter.createCaller(adminCtx as any);
    const rows = await caller.orders.archive({});
    expect(Array.isArray(rows)).toBe(true);
    if (rows.length > 0) {
      expect(rows[0]).toHaveProperty("orderNumber");
      expect(rows[0]).toHaveProperty("customerName");
      expect(rows[0]).toHaveProperty("driverName");
    }
  });

  it("يطبق فلتر الحالة في الأرشيف", async () => {
    const caller = appRouter.createCaller(adminCtx as any);
    const rows = await caller.orders.archive({ status: "delivered" });
    for (const r of rows) {
      expect(r.status).toBe("delivered");
    }
  });

  it("يطبق فلتر نطاق التاريخ في الأرشيف", async () => {
    const caller = appRouter.createCaller(adminCtx as any);
    // نطاق مستقبلي بعيد: يجب ألا يرجع شيئاً
    const rows = await caller.orders.archive({
      from: "2099-01-01",
      to: "2099-12-31",
    });
    expect(rows.length).toBe(0);
  });

  it("ينشئ مندوباً مع الدولة والمدينة ويحدّثهما", async () => {
    const caller = appRouter.createCaller(adminCtx as any);
    const created = await caller.drivers.create({
      name: `مندوب أرشيف ${suffix}`,
      phone: `0794${suffix}3`,
      username: `archdrv${suffix}`,
      password: "driver123",
      country: "البحرين",
      city: "المنامة",
    });
    driverId = created.id as number;
    let driver = await db.getDriverById(driverId);
    expect(driver?.country).toBe("البحرين");
    expect(driver?.city).toBe("المنامة");

    await caller.drivers.update({
      id: driverId,
      name: `مندوب أرشيف ${suffix}`,
      phone: `0794${suffix}3`,
      username: `archdrv${suffix}`,
      country: "السعودية",
      city: "الرياض",
    });
    driver = await db.getDriverById(driverId);
    expect(driver?.country).toBe("السعودية");
    expect(driver?.city).toBe("الرياض");
  });

  it("يطبق فلتر المندوب في الأرشيف", async () => {
    const caller = appRouter.createCaller(adminCtx as any);
    const rows = await caller.orders.archive({ driverId });
    // المندوب الجديد ليس لديه طلبات
    expect(rows.length).toBe(0);
  });
});

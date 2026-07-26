import { beforeAll, describe, expect, it, afterAll } from "vitest";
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

describe("مسار تحركات المندوب على خريطة التتبع", () => {
  let adminCtx: ReturnType<typeof makeCtx>;
  let driverId: number;
  let driverToken: string;

  beforeAll(async () => {
    const passwordHash = await bcrypt.hash("adminpass123", 10);
    const adminId = await db.createAdmin({
      name: "مدير اختبار المسار",
      username: `path_admin_${nanoid(6)}`,
      passwordHash,
    });
    const adminToken = nanoid(64);
    await db.createSession(adminToken, "admin", adminId as number);
    adminCtx = makeCtx();
    (adminCtx.req.headers as any).authorization = `AdminToken ${adminToken}`;

    const caller = appRouter.createCaller(adminCtx as any);
    const createdDriver = await caller.drivers.create({
      name: `مندوب مسار ${suffix}`,
      phone: `0796${suffix}7`,
      username: `pathdrv${suffix}`,
      password: "driver123",
    });
    driverId = createdDriver.id as number;
    driverToken = nanoid(64);
    await db.createSession(driverToken, "driver", driverId);
  }, 60000);

  it("updateLocation يسجل نقاط المسار وgetDriverPath يعيدها مرتبة", async () => {
    const pubCaller = appRouter.createCaller(makeCtx() as any);
    // ثلاث نقاط متباعدة مكانياً (أكثر من 11 متر) تُسجل جميعها
    await pubCaller.drivers.updateLocation({ token: driverToken, lat: 26.2285, lng: 50.586 });
    await pubCaller.drivers.updateLocation({ token: driverToken, lat: 26.2295, lng: 50.587 });
    await pubCaller.drivers.updateLocation({ token: driverToken, lat: 26.2305, lng: 50.588 });

    const adminCaller = appRouter.createCaller(adminCtx as any);
    const path = await adminCaller.drivers.getDriverPath({ driverId });
    expect(path.length).toBe(3);
    // مرتبة تصاعدياً حسب وقت التسجيل
    expect(path[0].lat).toBeCloseTo(26.2285, 4);
    expect(path[2].lat).toBeCloseTo(26.2305, 4);
    expect(path[0].lng).toBeCloseTo(50.586, 4);
    // الأنواع أرقام وليست نصوص
    expect(typeof path[0].lat).toBe("number");
    expect(typeof path[0].lng).toBe("number");
  });

  it("لا تُسجل نقطة مكررة إذا لم يمر الوقت الكافي ولم يتحرك المندوب", async () => {
    const pubCaller = appRouter.createCaller(makeCtx() as any);
    // نفس آخر إحداثيات تقريباً (أقل من ~11 متر) وخلال أقل من 20 ثانية
    await pubCaller.drivers.updateLocation({ token: driverToken, lat: 26.23051, lng: 50.58801 });
    const adminCaller = appRouter.createCaller(adminCtx as any);
    const path = await adminCaller.drivers.getDriverPath({ driverId });
    expect(path.length).toBe(3);
  });

  it("getDriverPath يرفض بدون جلسة إدارة", async () => {
    const pubCaller = appRouter.createCaller(makeCtx() as any);
    await expect(pubCaller.drivers.getDriverPath({ driverId })).rejects.toThrow();
  });

  afterAll(async () => {
    // تنظيف: حذف بيانات الاختبار مباشرة من قاعدة البيانات
    const database = await (db as any).getDb?.();
    // نستخدم SQL خام عبر drizzle إن توفر، وإلا نتجاهل التنظيف بأمان
    try {
      const { drizzle: _d } = await import("drizzle-orm/mysql2");
      void _d;
    } catch {
      /* ignore */
    }
    if (database) {
      const { driverLocationHistory, drivers, sessions } = await import("../drizzle/schema");
      const { eq } = await import("drizzle-orm");
      await database.delete(driverLocationHistory).where(eq(driverLocationHistory.driverId, driverId));
      await database.delete(sessions).where(eq(sessions.token, driverToken));
      await database.delete(drivers).where(eq(drivers.id, driverId));
    }
  }, 60000);
});

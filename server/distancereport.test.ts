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

describe("تقرير المسافة اليومية والفلتر الزمني للمسار", () => {
  let adminCtx: ReturnType<typeof makeCtx>;
  let driverId: number;
  let driverToken: string;

  beforeAll(async () => {
    const passwordHash = await bcrypt.hash("adminpass123", 10);
    const adminId = await db.createAdmin({
      name: "مدير اختبار المسافة",
      username: `dist_admin_${nanoid(6)}`,
      passwordHash,
    });
    const adminToken = nanoid(64);
    await db.createSession(adminToken, "admin", adminId as number);
    adminCtx = makeCtx();
    (adminCtx.req.headers as any).authorization = `AdminToken ${adminToken}`;

    const caller = appRouter.createCaller(adminCtx as any);
    const createdDriver = await caller.drivers.create({
      name: `مندوب مسافة ${suffix}`,
      phone: `0795${suffix}3`,
      username: `distdrv${suffix}`,
      password: "driver123",
    });
    driverId = createdDriver.id as number;
    driverToken = nanoid(64);
    await db.createSession(driverToken, "driver", driverId);

    // تسجيل نقاط مسار متباعدة (~1.1 كم بين كل نقطتين تقريباً)
    const pubCaller = appRouter.createCaller(makeCtx() as any);
    await pubCaller.drivers.updateLocation({ token: driverToken, lat: 26.2, lng: 50.58 });
    await pubCaller.drivers.updateLocation({ token: driverToken, lat: 26.21, lng: 50.58 });
    await pubCaller.drivers.updateLocation({ token: driverToken, lat: 26.22, lng: 50.58 });
  }, 60000);

  it("distanceReport يجمع المسافة اليومية للمندوب بشكل صحيح", async () => {
    const adminCaller = appRouter.createCaller(adminCtx as any);
    const report = await adminCaller.drivers.distanceReport({ days: 7 });
    const mine = report.filter((r) => r.driverId === driverId);
    expect(mine.length).toBe(1);
    // نقطتان انتقاليتان بمسافة ~1.11 كم لكل منهما => ~2.22 كم
    expect(mine[0].points).toBe(3);
    expect(mine[0].distanceKm).toBeGreaterThan(2);
    expect(mine[0].distanceKm).toBeLessThan(2.5);
    // اليوم بصيغة YYYY-MM-DD
    expect(mine[0].day).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(mine[0].driverName).toContain("مندوب مسافة");
  });

  it("getDriverPath يحترم معامل sinceHours", async () => {
    const adminCaller = appRouter.createCaller(adminCtx as any);
    const pathFull = await adminCaller.drivers.getDriverPath({ driverId, sinceHours: 24 });
    expect(pathFull.length).toBe(3);
    const pathHour = await adminCaller.drivers.getDriverPath({ driverId, sinceHours: 1 });
    expect(pathHour.length).toBe(3); // النقاط سُجلت الآن فكلها ضمن الساعة الأخيرة
  });

  it("distanceReport يرفض بدون جلسة إدارة", async () => {
    const pubCaller = appRouter.createCaller(makeCtx() as any);
    await expect(pubCaller.drivers.distanceReport({ days: 7 })).rejects.toThrow();
  });

  afterAll(async () => {
    const database = await (db as any).getDb?.();
    if (database) {
      const { driverLocationHistory, drivers, sessions } = await import("../drizzle/schema");
      const { eq } = await import("drizzle-orm");
      await database.delete(driverLocationHistory).where(eq(driverLocationHistory.driverId, driverId));
      await database.delete(sessions).where(eq(sessions.token, driverToken));
      await database.delete(drivers).where(eq(drivers.id, driverId));
    }
  }, 60000);
});


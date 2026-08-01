// اختبارات التغطية الجغرافية لمناطق التوصيل (اقتراح المنطقة تلقائياً) وعدّاد الطلبات المعلّقة للشارة
import * as bcrypt from "bcryptjs";
import { nanoid } from "nanoid";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as db from "./db";
import { appRouter } from "./routers";

function makeCtx() {
  return {
    user: null,
    req: { headers: {} } as any,
    res: { cookie: () => {}, clearCookie: () => {} } as any,
  };
}

let adminId = 0;
let adminCtx: ReturnType<typeof makeCtx>;
const createdZoneIds: number[] = [];

beforeAll(async () => {
  const passwordHash = await bcrypt.hash("adminpass123", 10);
  adminId = (await db.createAdmin({
    name: "مدير اختبار التغطية الجغرافية",
    username: `zg_admin_${nanoid(6)}`,
    passwordHash,
  })) as number;
  const token = nanoid(64);
  await db.createSession(token, "admin", adminId);
  adminCtx = makeCtx();
  (adminCtx.req.headers as any).authorization = `AdminToken ${token}`;
}, 60000);

afterAll(async () => {
  for (const id of createdZoneIds) {
    await db.deleteDeliveryZone(id).catch(() => {});
  }
  const database = await db.getDb();
  if (!database) return;
  const { admins } = await import("../drizzle/schema");
  const { eq } = await import("drizzle-orm");
  if (adminId) await database.delete(admins).where(eq(admins.id, adminId));
});

describe("التغطية الجغرافية لمناطق التوصيل", () => {
  it("يحفظ مركز المنطقة ونصف قطرها عند الإنشاء", { timeout: 30000 }, async () => {
    const caller = appRouter.createCaller(adminCtx as any);
    const res = await caller.delivery.zoneCreate({
      name: `منطقة جغرافية ${nanoid(4)}`,
      nameEn: "Geo Zone",
      fee: 1.5,
      centerLat: 26.2445,
      centerLng: 50.6553,
      radiusKm: 6,
      isActive: true,
      sortOrder: 90,
    });
    createdZoneIds.push(res.id as number);
    const zone = await db.getDeliveryZoneById(res.id as number);
    expect(Number(zone?.centerLat)).toBeCloseTo(26.2445, 4);
    expect(Number(zone?.centerLng)).toBeCloseTo(50.6553, 4);
    expect(Number(zone?.radiusKm)).toBeCloseTo(6, 2);
  });

  it("يسمح بمسح التغطية الجغرافية عند التعديل", { timeout: 30000 }, async () => {
    const caller = appRouter.createCaller(adminCtx as any);
    const res = await caller.delivery.zoneCreate({
      name: `منطقة للتعديل ${nanoid(4)}`,
      fee: 2,
      centerLat: 26.1,
      centerLng: 50.5,
      radiusKm: 10,
      isActive: true,
      sortOrder: 91,
    });
    const id = res.id as number;
    createdZoneIds.push(id);
    await caller.delivery.zoneUpdate({
      id,
      centerLat: null,
      centerLng: null,
      radiusKm: null,
    });
    const zone = await db.getDeliveryZoneById(id);
    expect(zone?.centerLat).toBeNull();
    expect(zone?.centerLng).toBeNull();
    expect(zone?.radiusKm).toBeNull();
  });

  it("يعيد إحداثيات المناطق للعميل في خيارات إتمام الطلب", { timeout: 30000 }, async () => {
    const adminCaller = appRouter.createCaller(adminCtx as any);
    const res = await adminCaller.delivery.zoneCreate({
      name: `منطقة للعميل ${nanoid(4)}`,
      fee: 2,
      centerLat: 26.0667,
      centerLng: 50.5577,
      radiusKm: 12,
      isActive: true,
      sortOrder: 92,
    });
    const id = res.id as number;
    createdZoneIds.push(id);
    const zones = await db.getActiveDeliveryZones();
    const target = zones.find((z) => z.id === id);
    expect(target).toBeTruthy();
    expect(Number(target?.centerLat)).toBeCloseTo(26.0667, 4);
    expect(Number(target?.radiusKm)).toBeCloseTo(12, 2);
  });
});

describe("عدّاد الطلبات المعلّقة (شارة القائمة الجانبية)", () => {
  it("يعيد عدداً غير سالب متوافقاً مع قائمة الطلبات المعلّقة", { timeout: 30000 }, async () => {
    const caller = appRouter.createCaller(adminCtx as any);
    const { count } = await caller.orders.pendingApprovalsCount();
    const list = await db.getPendingApprovalOrders();
    expect(typeof count).toBe("number");
    expect(count).toBeGreaterThanOrEqual(0);
    expect(count).toBe(list.length);
  });
});

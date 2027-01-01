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

describe("نظام الفروع وتقرير الطلبات النشطة", () => {
  let adminCtx: ReturnType<typeof makeCtx>;
  let branchId: number;
  let driverId: number;
  let driverToken: string;
  let customerId: number;
  let orderId: number;

  beforeAll(async () => {
    const passwordHash = await bcrypt.hash("adminpass123", 10);
    const adminId = await db.createAdmin({
      name: "مدير اختبار الفروع",
      username: `br_admin_${nanoid(6)}`,
      passwordHash,
      role: "superadmin",
    });
    const adminToken = nanoid(64);
    await db.createSession(adminToken, "admin", adminId as number);
    adminCtx = makeCtx();
    (adminCtx.req.headers as any).authorization = `AdminToken ${adminToken}`;
  }, 60000);

  it("إنشاء فرع وقراءته من القائمة", async () => {
    const caller = appRouter.createCaller(adminCtx as any);
    const created = await caller.branches.create({
      name: `فرع اختبار ${suffix}`,
      address: `شارع الاختبار ${suffix}`,
      lat: 26.2285,
      lng: 50.586,
      phone: "17000000",
    });
    branchId = created.id as number;
    expect(branchId).toBeGreaterThan(0);

    const list = await caller.branches.list();
    const found = list.find((b: any) => b.id === branchId);
    expect(found).toBeTruthy();
    expect(found!.name).toBe(`فرع اختبار ${suffix}`);
    expect(Number(found!.lat)).toBeCloseTo(26.2285, 3);
  });

  it("تعديل الفرع يحدّث الاسم والعنوان", async () => {
    const caller = appRouter.createCaller(adminCtx as any);
    await caller.branches.update({
      id: branchId,
      name: `فرع معدّل ${suffix}`,
      address: `عنوان معدّل ${suffix}`,
      lat: 26.24,
      lng: 50.59,
    });
    const list = await caller.branches.list();
    const found = list.find((b: any) => b.id === branchId);
    expect(found!.name).toBe(`فرع معدّل ${suffix}`);
    expect(found!.address).toBe(`عنوان معدّل ${suffix}`);
  });

  it("branches.main يُرجع فرعاً وsettings.storeInfo يقرأ من الفروع", async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    const main = await caller.branches.main();
    expect(main).toBeTruthy();
    const info = await caller.settings.storeInfo();
    expect(info).toBeTruthy();
    expect(info!.address).toBeTruthy();
  });

  it("ربط مندوب بالفرع عند الإنشاء وقراءته من myProfile", async () => {
    const caller = appRouter.createCaller(adminCtx as any);
    const createdDriver = await caller.drivers.create({
      name: `مندوب فرع ${suffix}`,
      phone: `0797${suffix}1`,
      username: `brdrv${suffix}`,
      password: "driver123",
      branchId,
    });
    driverId = createdDriver.id as number;
    driverToken = nanoid(64);
    await db.createSession(driverToken, "driver", driverId);

    const pubCaller = appRouter.createCaller(makeCtx() as any);
    const profile = await pubCaller.drivers.myProfile({ token: driverToken });
    expect(profile?.branchId).toBe(branchId);
  });

  it("منع حذف فرع مرتبط به مناديب", async () => {
    const caller = appRouter.createCaller(adminCtx as any);
    await expect(caller.branches.delete({ id: branchId })).rejects.toThrow();
  });

  it("activeOrdersReport يُظهر الطلب المقبول مع فلتر المندوب", async () => {
    const custHash = await bcrypt.hash("custpass123", 10);
    customerId = (await db.createCustomer({
      name: `عميل فروع ${suffix}`,
      phone: `0798${suffix}3`,
      passwordHash: custHash,
    })) as number;
    orderId = (await db.createOrder({
      orderNumber: `TST-BR-${suffix}`,
      customerId,
      products: "منتج تقرير نشط",
      deliveryAddress: "عنوان توصيل",
      pickupAddress: "عنوان استلام",
      status: "new",
    })) as number;

    const pubCaller = appRouter.createCaller(makeCtx() as any);
    await pubCaller.orders.driverAccept({ token: driverToken, orderId });

    const adminCaller = appRouter.createCaller(adminCtx as any);
    const all = await adminCaller.orders.activeOrdersReport({});
    const mine = all.find((o: any) => o.id === orderId);
    expect(mine).toBeTruthy();
    expect(mine!.status).toBe("accepted");
    expect(mine!.acceptedAt).toBeTruthy();
    expect(mine!.driverName).toBe(`مندوب فرع ${suffix}`);

    const filtered = await adminCaller.orders.activeOrdersReport({ driverId });
    expect(filtered.some((o: any) => o.id === orderId)).toBe(true);

    const filteredOther = await adminCaller.orders.activeOrdersReport({ driverId: 999999 });
    expect(filteredOther.some((o: any) => o.id === orderId)).toBe(false);
  });

  it("تنظيف: إلغاء الطلب وفك ربط المندوب وحذف الفرع", async () => {
    await db.updateOrderStatus(orderId, "cancelled");
    const caller = appRouter.createCaller(adminCtx as any);
    await caller.drivers.update({
      id: driverId,
      name: `مندوب فرع ${suffix}`,
      phone: `0797${suffix}1`,
      username: `brdrv${suffix}`,
      branchId: null,
    });
    const del = await caller.branches.delete({ id: branchId });
    expect(del.success).toBe(true);
    const list = await caller.branches.list();
    expect(list.some((b: any) => b.id === branchId)).toBe(false);
  });
});

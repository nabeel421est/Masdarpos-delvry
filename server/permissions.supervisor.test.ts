import { describe, it, expect, beforeAll, afterAll } from "vitest";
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

describe("الصلاحيات ومشرف المناديب وتعيين المندوب عند الإنشاء", () => {
  let superCtx: ReturnType<typeof makeCtx>;
  let superAdminId: number;
  let staffUserId: number;
  let supervisorDriverId: number;
  let supervisorToken: string;
  let normalDriverId: number;
  let normalDriverToken: string;
  let customerId: number;
  const createdOrderIds: number[] = [];

  beforeAll(async () => {
    // superadmin
    const passwordHash = await bcrypt.hash("superpass123", 10);
    superAdminId = (await db.createAdmin({
      name: "مدير عام اختبار",
      username: `perm_super_${nanoid(6)}`,
      passwordHash,
      role: "superadmin",
    })) as number;
    const superToken = nanoid(64);
    await db.createSession(superToken, "admin", superAdminId);
    superCtx = makeCtx();
    (superCtx.req.headers as any).authorization = `AdminToken ${superToken}`;

    const caller = appRouter.createCaller(superCtx as any);

    // مندوبان: مشرف وعادي
    const supDrv = await caller.drivers.create({
      name: `مشرف اختبار ${suffix}`,
      phone: `0791${suffix}1`,
      username: `permsup${suffix}`,
      password: "driver123",
    });
    supervisorDriverId = supDrv.id as number;
    supervisorToken = nanoid(64);
    await db.createSession(supervisorToken, "driver", supervisorDriverId);

    const nrmDrv = await caller.drivers.create({
      name: `مندوب عادي ${suffix}`,
      phone: `0792${suffix}2`,
      username: `permnrm${suffix}`,
      password: "driver123",
    });
    normalDriverId = nrmDrv.id as number;
    normalDriverToken = nanoid(64);
    await db.createSession(normalDriverToken, "driver", normalDriverId);

    // عميل
    const custHash = await bcrypt.hash("custpass123", 10);
    customerId = (await db.createCustomer({
      name: `عميل صلاحيات ${suffix}`,
      phone: `0793${suffix}7`,
      passwordHash: custHash,
      country: "البحرين",
      city: "المنامة",
      flat: "1",
      building: "2",
      road: "3",
      locationLat: "26.2285",
      locationLng: "50.5860",
    })) as number;
  }, 60000);

  afterAll(async () => {
    // تنظيف كل ما أنشأه الاختبار
    const dbi = await (db as any).getDb();
    for (const oid of createdOrderIds) {
      await dbi.execute(`DELETE FROM notifications WHERE "orderId" = ${oid}`);
      await dbi.execute(`DELETE FROM orders WHERE id = ${oid}`);
    }
    await dbi.execute(`DELETE FROM customers WHERE id = ${customerId}`);
    await dbi.execute(`DELETE FROM sessions WHERE "userId" IN (${supervisorDriverId}, ${normalDriverId}) AND "userType" = 'driver'`);
    await dbi.execute(`DELETE FROM notifications WHERE "targetType"='driver' AND "targetId" IN (${supervisorDriverId}, ${normalDriverId})`);
    await dbi.execute(`DELETE FROM drivers WHERE id IN (${supervisorDriverId}, ${normalDriverId})`);
    if (staffUserId) {
      await dbi.execute(`DELETE FROM sessions WHERE "userId" = ${staffUserId} AND "userType" = 'admin'`);
      await dbi.execute(`DELETE FROM admins WHERE id = ${staffUserId}`);
    }
    await dbi.execute(`DELETE FROM sessions WHERE "userId" = ${superAdminId} AND "userType" = 'admin'`);
    await dbi.execute(`DELETE FROM admins WHERE id = ${superAdminId}`);
  }, 60000);

  it("superadmin ينشئ مستخدم نظام بصلاحيات محددة ويستطيع تعديلها", async () => {
    const caller = appRouter.createCaller(superCtx as any);
    const created = await caller.users.create({
      name: `موظف اختبار ${suffix}`,
      username: `perm_staff_${nanoid(6)}`,
      password: "staffpass123",
      permissions: ["orders", "customers"],
    });
    staffUserId = created.id as number;
    expect(staffUserId).toBeGreaterThan(0);

    const list = await caller.users.list();
    const found = list.find((u: any) => u.id === staffUserId);
    expect(found).toBeTruthy();
    expect(found!.role).toBe("staff");
    expect(found!.permissions).toContain("orders");
    expect(found!.permissions).not.toContain("settings");

    await caller.users.update({ id: staffUserId, permissions: ["orders", "map"] });
    const list2 = await caller.users.list();
    const found2 = list2.find((u: any) => u.id === staffUserId);
    expect(found2!.permissions).toContain("map");
    expect(found2!.permissions).not.toContain("customers");
  });

  it("مستخدم staff لا يستطيع إدارة المستخدمين (superadmin فقط)", async () => {
    const staffToken = nanoid(64);
    await db.createSession(staffToken, "admin", staffUserId);
    const staffCtx = makeCtx();
    (staffCtx.req.headers as any).authorization = `AdminToken ${staffToken}`;
    const staffCaller = appRouter.createCaller(staffCtx as any);
    await expect(staffCaller.users.list()).rejects.toThrow();
  });

  it("orders.adminCreate مع driverId يعين المندوب ويجعل الحالة مقبولاً", async () => {
    const caller = appRouter.createCaller(superCtx as any);
    const res = await caller.orders.adminCreate({
      customerId,
      products: "منتج اختبار التعيين",
      fulfillmentType: "delivery",
      driverId: normalDriverId,
    });
    createdOrderIds.push(res.id as number);
    const order = await db.getOrderById(res.id as number);
    expect(order).toBeTruthy();
    expect(order!.driverId).toBe(normalDriverId);
    expect(order!.status).toBe("accepted");
  });

  it("منح منصب المشرف يفعّل إجراءات الإشراف، وغير المشرف يُرفض", async () => {
    const caller = appRouter.createCaller(superCtx as any);
    const pubCaller = appRouter.createCaller(makeCtx() as any);

    // قبل المنح: يُرفض
    await expect(
      pubCaller.supervisor.activeOrders({ token: supervisorToken })
    ).rejects.toThrow();

    await caller.drivers.setSupervisor({ id: supervisorDriverId, isSupervisor: true });
    const me = await pubCaller.supervisor.me({ token: supervisorToken });
    expect(me.isSupervisor).toBe(true);

    // طلب جديد بدون مندوب ليختبر التعيين من المشرف
    const res = await caller.orders.adminCreate({
      customerId,
      products: "منتج اختبار الإشراف",
      fulfillmentType: "delivery",
    });
    createdOrderIds.push(res.id as number);

    const active = await pubCaller.supervisor.activeOrders({ token: supervisorToken });
    expect(active.some((o: any) => o.id === res.id)).toBe(true);

    // تعيين المندوب العادي للطلب من المشرف
    await pubCaller.supervisor.assignOrder({
      token: supervisorToken,
      orderId: res.id as number,
      driverId: normalDriverId,
    });
    const order = await db.getOrderById(res.id as number);
    expect(order!.driverId).toBe(normalDriverId);
    expect(order!.status).toBe("accepted");

    // إرسال تعليمات لمندوب
    await pubCaller.supervisor.sendInstruction({
      token: supervisorToken,
      driverId: normalDriverId,
      message: "توجه إلى الفرع الرئيسي",
    });

    // المندوب العادي (غير مشرف) يُرفض
    await expect(
      pubCaller.supervisor.activeOrders({ token: normalDriverToken })
    ).rejects.toThrow();
  });
});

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

describe("الأرشفة التلقائية وإنشاء الطلب من الإدارة والحذف المحمي", () => {
  let adminCtx: ReturnType<typeof makeCtx>;
  let adminId: number;
  let adminToken: string;
  let customerId: number;
  const createdOrderIds: number[] = [];

  beforeAll(async () => {
    const passwordHash = await bcrypt.hash("adminpass123", 10);
    adminId = (await db.createAdmin({
      name: "مدير اختبار الأرشفة",
      username: `arc_admin_${nanoid(6)}`,
      passwordHash,
    })) as number;
    adminToken = nanoid(64);
    await db.createSession(adminToken, "admin", adminId);
    adminCtx = makeCtx();
    (adminCtx.req.headers as any).authorization = `AdminToken ${adminToken}`;

    const custPasswordHash = await bcrypt.hash("custpass123", 10);
    customerId = (await db.createCustomer({
      name: `عميل أرشفة ${suffix}`,
      phone: `0781${suffix}7`,
      passwordHash: custPasswordHash,
      country: "البحرين",
      city: "المنامة",
      flat: "1",
      building: "10",
      road: "5",
      block: "304",
      area: "السيف",
      locationLat: "26.2285000",
      locationLng: "50.5860000",
    } as any)) as number;
  }, 60000);

  it("archiveOldDeliveredOrders يؤرشف المسلّم القديم فقط ويستثنيه getAllOrders", async () => {
    // طلب مسلّم قديم (أقدم من 90 يوماً)
    const oldOrderId = (await db.createOrder({
      orderNumber: `ARC-OLD-${suffix}`,
      customerId,
      products: "طلب قديم",
      deliveryAddress: "عنوان",
      pickupAddress: "المحل",
      status: "delivered",
    })) as number;
    createdOrderIds.push(oldOrderId);
    // طلب مسلّم حديث
    const recentOrderId = (await db.createOrder({
      orderNumber: `ARC-NEW-${suffix}`,
      customerId,
      products: "طلب حديث",
      deliveryAddress: "عنوان",
      pickupAddress: "المحل",
      status: "delivered",
    })) as number;
    createdOrderIds.push(recentOrderId);

    // ضبط تاريخ التسليم يدوياً: القديم قبل 100 يوم والحديث الآن
    const database = await (db as any).getDb();
    const { orders } = await import("../drizzle/schema");
    const { eq } = await import("drizzle-orm");
    const oldDate = new Date(Date.now() - 100 * 24 * 60 * 60 * 1000);
    await database.update(orders).set({ deliveredAt: oldDate }).where(eq(orders.id, oldOrderId));
    await database.update(orders).set({ deliveredAt: new Date() }).where(eq(orders.id, recentOrderId));

    const result = await db.archiveOldDeliveredOrders(90);
    expect(result.archived).toBeGreaterThanOrEqual(1);

    // القديم مؤرشف، الحديث لا
    const oldRow = (await database.select().from(orders).where(eq(orders.id, oldOrderId)))[0];
    const recentRow = (await database.select().from(orders).where(eq(orders.id, recentOrderId)))[0];
    expect(oldRow.isArchived).toBe(true);
    expect(oldRow.archivedAt).not.toBeNull();
    expect(recentRow.isArchived).toBe(false);

    // getAllOrders يستثني المؤرشف
    const all = await db.getAllOrders();
    expect(all.find((o) => o.id === oldOrderId)).toBeUndefined();
    expect(all.find((o) => o.id === recentOrderId)).toBeDefined();

    // الأرشيف ما زال يعرضه
    const archive = await db.getOrdersArchive({});
    expect(archive.find((o) => o.id === oldOrderId)).toBeDefined();
  }, 60000);

  it("adminCreate ينشئ طلب توصيل لعميل بعنوان مكتمل", async () => {
    const caller = appRouter.createCaller(adminCtx as any);
    const res = await caller.orders.adminCreate({
      customerId,
      products: "منتج من الإدارة",
      fulfillmentType: "delivery",
      notes: "ملاحظة اختبار",
    });
    expect(res.orderNumber).toMatch(/^TST-\d{8}$/);
    createdOrderIds.push(res.id as number);
    const order = await db.getOrderById(res.id as number);
    expect(order?.customerId).toBe(customerId);
    expect(order?.status).toBe("new");
    expect(order?.deliveryAddress).toContain("شقة 1");
  }, 60000);

  it("adminCreate يرفض عميلاً غير موجود", async () => {
    const caller = appRouter.createCaller(adminCtx as any);
    await expect(
      caller.orders.adminCreate({
        customerId: 99999999,
        products: "منتج",
        fulfillmentType: "pickup",
      })
    ).rejects.toThrow();
  }, 60000);

  it("purgeTestData يرفض كلمة مرور خاطئة ولا يحذف شيئاً", async () => {
    const caller = appRouter.createCaller(adminCtx as any);
    await expect(
      caller.settings.purgeTestData({ password: "wrong-password" })
    ).rejects.toThrow();
    // الطلبات المنشأة في الاختبار ما زالت موجودة
    const order = await db.getOrderById(createdOrderIds[createdOrderIds.length - 1]);
    expect(order).toBeDefined();
  }, 60000);

  afterAll(async () => {
    const database = await (db as any).getDb?.();
    if (database) {
      const { orders, customers, admins, sessions, notifications } = await import(
        "../drizzle/schema"
      );
      const { eq, inArray } = await import("drizzle-orm");
      if (createdOrderIds.length > 0) {
        await database.delete(notifications).where(inArray(notifications.orderId, createdOrderIds));
        await database.delete(orders).where(inArray(orders.id, createdOrderIds));
      }
      await database.delete(customers).where(eq(customers.id, customerId));
      await database.delete(sessions).where(eq(sessions.token, adminToken));
      await database.delete(admins).where(eq(admins.id, adminId));
    }
  }, 60000);
});

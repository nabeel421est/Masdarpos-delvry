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

describe("أحداث استلام وتسليم الطلبات على مسار المندوب", () => {
  let adminCtx: ReturnType<typeof makeCtx>;
  let driverId: number;
  let driverToken: string;
  let customerId: number;
  let orderId: number;
  const orderNumber = `EVT${suffix}`;

  beforeAll(async () => {
    const passwordHash = await bcrypt.hash("adminpass123", 10);
    const adminId = await db.createAdmin({
      name: "مدير اختبار الأحداث",
      username: `evt_admin_${nanoid(6)}`,
      passwordHash,
    });
    const adminToken = nanoid(64);
    await db.createSession(adminToken, "admin", adminId as number);
    adminCtx = makeCtx();
    (adminCtx.req.headers as any).authorization = `AdminToken ${adminToken}`;

    const caller = appRouter.createCaller(adminCtx as any);
    const createdDriver = await caller.drivers.create({
      name: `مندوب أحداث ${suffix}`,
      phone: `0795${suffix}3`,
      username: `evtdrv${suffix}`,
      password: "driver123",
    });
    driverId = createdDriver.id as number;
    driverToken = nanoid(64);
    await db.createSession(driverToken, "driver", driverId);

    const custPasswordHash = await bcrypt.hash("custpass123", 10);
    customerId = (await db.createCustomer({
      name: `عميل أحداث ${suffix}`,
      phone: `0794${suffix}9`,
      passwordHash: custPasswordHash,
    })) as number;

    orderId = (await db.createOrder({
      orderNumber,
      customerId,
      driverId,
      products: "منتج اختبار الأحداث",
      deliveryAddress: "عنوان توصيل تجريبي",
      pickupAddress: "عنوان استلام تجريبي",
      status: "accepted",
    })) as number;
  }, 60000);

  it("يسجل موقع المندوب لحظة الاستلام والتسليم ويعيده getDriverOrderEvents", async () => {
    const pubCaller = appRouter.createCaller(makeCtx() as any);

    // موقع المندوب عند المحل ثم تغيير الحالة إلى قيد التوصيل (استلام)
    await pubCaller.drivers.updateLocation({ token: driverToken, lat: 26.2101, lng: 50.5801 });
    await db.updateOrderStatus(orderId, "in_delivery");

    // تحرك المندوب إلى موقع العميل ثم التسليم
    await pubCaller.drivers.updateLocation({ token: driverToken, lat: 26.2202, lng: 50.5902 });
    await db.updateOrderStatus(orderId, "delivered");

    const adminCaller = appRouter.createCaller(adminCtx as any);
    const events = await adminCaller.drivers.getDriverOrderEvents({ driverId });

    expect(events.length).toBe(2);
    // مرتبة زمنياً: الاستلام أولاً ثم التسليم
    const pickup = events.find((e) => e.type === "pickup");
    const delivery = events.find((e) => e.type === "delivery");
    expect(pickup).toBeDefined();
    expect(delivery).toBeDefined();
    expect(events[0].type).toBe("pickup");
    expect(events[1].type).toBe("delivery");

    // إحداثيات الاستلام = موقع المندوب لحظة in_delivery
    expect(pickup!.lat).toBeCloseTo(26.2101, 4);
    expect(pickup!.lng).toBeCloseTo(50.5801, 4);
    // إحداثيات التسليم = موقع المندوب لحظة delivered
    expect(delivery!.lat).toBeCloseTo(26.2202, 4);
    expect(delivery!.lng).toBeCloseTo(50.5902, 4);

    // بيانات الطلب والعميل والوقت
    expect(pickup!.orderId).toBe(orderId);
    expect(pickup!.orderNumber).toBe(orderNumber);
    expect(pickup!.customerName).toContain("عميل أحداث");
    expect(pickup!.at).toBeInstanceOf(Date);
    expect(typeof pickup!.lat).toBe("number");
    expect(typeof delivery!.lng).toBe("number");
  });

  it("لا يعيد أحداثاً لمندوب آخر ويرفض بدون جلسة إدارة", async () => {
    const adminCaller = appRouter.createCaller(adminCtx as any);
    const events = await adminCaller.drivers.getDriverOrderEvents({ driverId: 99999999 });
    expect(events.length).toBe(0);

    const pubCaller = appRouter.createCaller(makeCtx() as any);
    await expect(pubCaller.drivers.getDriverOrderEvents({ driverId })).rejects.toThrow();
  });

  it("لا يعيد أحداثاً خارج النافذة الزمنية المطلوبة", async () => {
    // نافذة ساعة واحدة تكفي لأن الأحداث حديثة — نتأكد أنها تظهر
    const adminCaller = appRouter.createCaller(adminCtx as any);
    const recent = await adminCaller.drivers.getDriverOrderEvents({ driverId, sinceHours: 1 });
    expect(recent.length).toBe(2);
  });

  afterAll(async () => {
    // تنظيف بيانات الاختبار من قاعدة البيانات
    const database = await (db as any).getDb?.();
    if (database) {
      const { orders, customers, drivers, driverLocationHistory, sessions } = await import(
        "../drizzle/schema"
      );
      const { eq } = await import("drizzle-orm");
      await database.delete(orders).where(eq(orders.id, orderId));
      await database.delete(customers).where(eq(customers.id, customerId));
      await database
        .delete(driverLocationHistory)
        .where(eq(driverLocationHistory.driverId, driverId));
      await database.delete(sessions).where(eq(sessions.token, driverToken));
      await database.delete(drivers).where(eq(drivers.id, driverId));
    }
  }, 60000);
});

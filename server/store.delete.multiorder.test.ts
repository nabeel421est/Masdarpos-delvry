// اختبارات: إعدادات المحل، تقرير التوصيل/الاستلام، حذف عميل/مندوب، عنوان مخصص للطلب، و10 طلبات متزامنة للمندوب
import * as bcrypt from "bcryptjs";
import { nanoid } from "nanoid";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as db from "./db";
import { appRouter } from "./routers";
import { registerVerifiedCustomer } from "./test-helpers";

function makeCtx() {
  return {
    user: null,
    req: { headers: {} } as any,
    res: { cookie: () => {}, clearCookie: () => {} } as any,
  };
}

const suffix = Date.now().toString().slice(-5);
const createdOrderIds: number[] = [];
let customerId = 0;
let customerToken = "";
let driverId = 0;
let driverToken = "";
let adminCtx: ReturnType<typeof makeCtx>;
let adminId = 0;

beforeAll(async () => {
  // جلسة إدارة
  const uname = `sd_admin_${nanoid(6)}`;
  const passwordHash = await bcrypt.hash("adminpass123", 10);
  adminId = (await db.createAdmin({ name: "مدير اختبار المحل", username: uname, passwordHash })) as number;
  const token = nanoid(64);
  await db.createSession(token, "admin", adminId);
  adminCtx = makeCtx();
  (adminCtx.req.headers as any).authorization = `AdminToken ${token}`;

  // عميل بعنوان كامل
  const pubCaller = appRouter.createCaller(makeCtx() as any);
  const reg = await registerVerifiedCustomer(pubCaller, {
    name: "عميل اختبار المحل",
    phone: `0771${suffix}`,
    password: "test123456",
    country: "BH",
    city: "المنامة",
    flat: "5",
    building: "10",
    road: "20",
    block: "30",
    area: "السيف",
    locationLat: 26.24,
    locationLng: 50.58,
  });
  customerId = reg.customer.id as number;
  customerToken = reg.token;

  // مندوب
  const dHash = await bcrypt.hash("driverpass123", 10);
  driverId = (await db.createDriver({
    name: `مندوب المحل ${nanoid(4)}`,
    username: `sd_drv_${nanoid(6)}`,
    passwordHash: dHash,
    phone: `0772${suffix}`,
  })) as number;
  driverToken = nanoid(64);
  await db.createSession(driverToken, "driver", driverId);
}, 60000);

afterAll(async () => {
  const database = await db.getDb();
  if (!database) return;
  const { orders, customers, drivers, admins } = await import("../drizzle/schema");
  const { eq } = await import("drizzle-orm");
  for (const id of createdOrderIds) {
    await database.delete(orders).where(eq(orders.id, id));
  }
  if (customerId) await database.delete(customers).where(eq(customers.id, customerId));
  if (driverId) await database.delete(drivers).where(eq(drivers.id, driverId));
  if (adminId) await database.delete(admins).where(eq(admins.id, adminId));
});

describe("إعدادات المحل", () => {
  it("الإدارة تحفظ بيانات المحل وتُقرأ عبر الإجراء العام", { timeout: 30000 }, async () => {
    const adminCaller = appRouter.createCaller(adminCtx as any);
    // حفظ البيانات الأصلية لاستعادتها بعد الاختبار (حتى لا تتغير بيانات المحل الحقيقية)
    const pub0 = appRouter.createCaller(makeCtx() as any);
    const original = await pub0.settings.storeInfo();
    await adminCaller.settings.setStoreInfo({
      address: "مجمع 333، طريق 12، المنامة",
      lat: 26.23,
      lng: 50.59,
    });
    const pub = appRouter.createCaller(makeCtx() as any);
    const info = await pub.settings.storeInfo();
    expect(info?.address).toBe("مجمع 333، طريق 12، المنامة");
    expect(info?.lat).toBeCloseTo(26.23);
    expect(info?.lng).toBeCloseTo(50.59);
    // استعادة البيانات الأصلية
    if (original?.address && original.lat != null && original.lng != null) {
      await adminCaller.settings.setStoreInfo({
        address: original.address,
        lat: original.lat,
        lng: original.lng,
      });
    }
  });

  it("طلب استلام من المحل يسجل عنوان المحل كنقطة استلام", { timeout: 30000 }, async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    const created = await caller.orders.create({
      token: customerToken,
      products: "طلب استلام لاختبار عنوان المحل",
      fulfillmentType: "pickup",
    });
    createdOrderIds.push(created.id as number);
    const order = await db.getOrderById(created.id as number);
    // عنوان الاستلام يطابق عنوان المحل الحالي (الفرع الرئيسي)
    const pub = appRouter.createCaller(makeCtx() as any);
    const store = await pub.settings.storeInfo();
    expect(order?.pickupAddress).toBe(store?.address);
    expect(order?.pickupLat).toBeTruthy();
    await caller.orders.customerCancel({ token: customerToken, orderId: created.id as number });
  });

  it("يرفض تحديث بيانات المحل بجلسة غير إدارية", async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    await expect(
      caller.settings.setStoreInfo({ address: "x", lat: 1, lng: 1 })
    ).rejects.toThrow();
  });
});

describe("العنوان المخصص للطلب الواحد", () => {
  it("ينشئ طلباً بعنوان مخصص دون تغيير عنوان العميل الأساسي", { timeout: 30000 }, async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    const created = await caller.orders.create({
      token: customerToken,
      products: "طلب بعنوان مخصص",
      fulfillmentType: "delivery",
      customAddress: {
        flat: "99",
        building: "88",
        road: "77",
        block: "66",
        area: "الجفير",
        city: "المنامة",
        lat: 26.21,
        lng: 50.6,
      },
    });
    createdOrderIds.push(created.id as number);
    const order = await db.getOrderById(created.id as number);
    expect(order?.deliveryAddress).toContain("شقة 99");
    expect(order?.deliveryAddress).toContain("الجفير");
    expect(Number(order?.deliveryLat)).toBeCloseTo(26.21);
    // العنوان الأساسي للعميل لم يتغير
    const customer = await db.getCustomerById(customerId);
    expect(customer?.flat).toBe("5");
    expect(customer?.area).toBe("السيف");
    await caller.orders.customerCancel({ token: customerToken, orderId: created.id as number });
  });

  it("يرفض عنواناً مخصصاً فارغ التفاصيل", { timeout: 30000 }, async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    await expect(
      caller.orders.create({
        token: customerToken,
        products: "طلب بعنوان مخصص فارغ",
        fulfillmentType: "delivery",
        customAddress: { lat: 26.2, lng: 50.6 },
      })
    ).rejects.toThrow();
  });
});

describe("تقرير التوصيل مقابل الاستلام", () => {
  it("orders.fulfillmentReport يرجع صفوفاً شهرية بجلسة الإدارة", { timeout: 30000 }, async () => {
    const caller = appRouter.createCaller(adminCtx as any);
    const rows = await caller.orders.fulfillmentReport();
    expect(Array.isArray(rows)).toBe(true);
    if (rows.length > 0) {
      expect(rows[0]).toHaveProperty("month");
      expect(rows[0]).toHaveProperty("delivery");
      expect(rows[0]).toHaveProperty("pickup");
    }
  });

  it("يرفض جلسة غير إدارية", async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    await expect(caller.orders.fulfillmentReport()).rejects.toThrow();
  });
});

describe("قبول المندوب لعدة طلبات متزامنة", () => {
  it("يقبل المندوب طلبين معاً وmyActiveOrders يرجع قائمة بهما", { timeout: 60000 }, async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    // إنشاء طلبين (نلغي قيد الطلب النشط للعميل بإنشاء ثم قبول فوري)
    const o1 = await caller.orders.create({
      token: customerToken,
      products: "طلب متزامن 1",
      fulfillmentType: "delivery",
    });
    createdOrderIds.push(o1.id as number);
    await caller.orders.driverAccept({ token: driverToken, orderId: o1.id as number });

    // الطلب الأول أصبح مقبولاً — العميل الحالي لديه طلب نشط، ننشئ الطلب الثاني عبر إدراج مباشر
    const o2Id = (await db.createOrder({
      orderNumber: `TST-T2-${nanoid(5).toUpperCase()}`,
      customerId,
      products: "طلب متزامن 2",
      deliveryAddress: "عنوان تجريبي 2",
      pickupAddress: "المحل",
      fulfillmentType: "delivery",
    })) as number;
    createdOrderIds.push(o2Id);
    await caller.orders.driverAccept({ token: driverToken, orderId: o2Id });

    const active = await caller.orders.myActiveOrders({ token: driverToken });
    expect(active.length).toBeGreaterThanOrEqual(2);
    const ids = active.map((o: any) => o.id);
    expect(ids).toContain(o1.id);
    expect(ids).toContain(o2Id);
  });
});

describe("حذف العميل والمندوب من الإدارة", () => {
  it("يحذف عميلاً تجريبياً وجلسة غير إدارية تُرفض", { timeout: 30000 }, async () => {
    const tempCustomerId = (await db.createCustomer({
      name: `حذف_${nanoid(4)}`,
      phone: `0773${suffix}`,
      passwordHash: "x",
    })) as number;

    const nonAdmin = appRouter.createCaller(makeCtx() as any);
    await expect(nonAdmin.customers.delete({ id: tempCustomerId })).rejects.toThrow();

    const adminCaller = appRouter.createCaller(adminCtx as any);
    await adminCaller.customers.delete({ id: tempCustomerId });
    const gone = await db.getCustomerById(tempCustomerId);
    expect(gone).toBeFalsy();
  });

  it("يحذف مندوباً تجريبياً بجلسة الإدارة", { timeout: 30000 }, async () => {
    const dHash = await bcrypt.hash("temppass123", 10);
    const tempDriverId = (await db.createDriver({
      name: `مندوب حذف ${nanoid(4)}`,
      username: `sd_del_${nanoid(6)}`,
      passwordHash: dHash,
      phone: `0774${suffix}`,
    })) as number;

    const adminCaller = appRouter.createCaller(adminCtx as any);
    await adminCaller.drivers.delete({ id: tempDriverId });
    const gone = await db.getDriverById(tempDriverId);
    expect(gone).toBeFalsy();
  });
});

import { describe, expect, it } from "vitest";
import * as bcrypt from "bcryptjs";
import { nanoid } from "nanoid";
import { appRouter } from "./routers";
import * as db from "./db";
import { registerVerifiedCustomer } from "./test-helpers";

function createCaller() {
  return appRouter.createCaller({
    user: null,
    req: { headers: {} } as any,
    res: { cookie: () => {}, clearCookie: () => {} } as any,
  } as any);
}

async function setupCustomer() {
  const caller = createCaller();
  const phone = `059${Date.now().toString().slice(-7)}${Math.floor(Math.random() * 90 + 10)}`;
  const reg = await registerVerifiedCustomer(caller, {
    name: "عميل تقييم",
    phone,
    password: "test123456",
      country: "البحرين",
      city: "المنامة",
      flat: "11",
      building: "1200",
      road: "2405",
      block: "324",
      area: "الجفير",
      locationLat: 26.2235,
      locationLng: 50.5876,
    });
  return { caller, token: reg.token, customerId: reg.customer.id as number };
}

async function setupDriver() {
  const passwordHash = await bcrypt.hash("driver123", 10);
  const driverId = await db.createDriver({
    name: "مندوب تقييم",
    phone: `058${Date.now().toString().slice(-7)}${Math.floor(Math.random() * 90 + 10)}`,
    username: `rate_drv_${nanoid(8)}`,
    passwordHash,
  });
  return driverId as number;
}

async function createDeliveredOrder(customerId: number, driverId: number) {
  const orderNumber = `TST-TEST-${nanoid(6).toUpperCase()}`;
  const orderId = await db.createOrder({
    orderNumber,
    customerId,
    products: "منتج اختبار التقييم",
    deliveryAddress: "عنوان توصيل تجريبي",
    pickupAddress: "المحل",
  });
  await db.updateOrderStatus(orderId as number, "accepted", { driverId });
  await db.updateOrderStatus(orderId as number, "delivered");
  return orderId as number;
}

describe("تدفق تقييم المندوب", () => {
  it("يعرض الطلب المُسلَّم غير المقيَّم في pendingForCustomer ثم يقبل التقييم ويخفيه", { timeout: 30000 }, async () => {
    const { caller, token, customerId } = await setupCustomer();
    const driverId = await setupDriver();
    const orderId = await createDeliveredOrder(customerId, driverId);

    const pending = await caller.ratings.pendingForCustomer({ token });
    expect(pending).not.toBeNull();
    expect(pending!.orderId).toBe(orderId);
    expect(pending!.driverId).toBe(driverId);

    const result = await caller.ratings.submit({
      token,
      orderId,
      stars: 5,
      comment: "خدمة ممتازة وسريعة",
    });
    expect(result.success).toBe(true);

    // بعد التقييم يختفي من قائمة الانتظار
    const after = await caller.ratings.pendingForCustomer({ token });
    expect(after).toBeNull();

    // التقييم مخزن بشكل صحيح
    const rating = await db.getRatingByOrderId(orderId);
    expect(rating).toBeDefined();
    expect(rating!.stars).toBe(5);
    expect(rating!.comment).toBe("خدمة ممتازة وسريعة");
    expect(rating!.driverId).toBe(driverId);
  });

  it("يرفض تقييم طلب لم يُسلَّم بعد", { timeout: 30000 }, async () => {
    const { caller, token, customerId } = await setupCustomer();
    const orderNumber = `TST-TEST-${nanoid(6).toUpperCase()}`;
    const orderId = await db.createOrder({
      orderNumber,
      customerId,
      products: "منتج غير مُسلَّم",
      deliveryAddress: "عنوان توصيل تجريبي",
      pickupAddress: "المحل",
    });

    await expect(
      caller.ratings.submit({ token, orderId: orderId as number, stars: 4 })
    ).rejects.toThrow();
  });

  it("يرفض التقييم المكرر لنفس الطلب", { timeout: 30000 }, async () => {
    const { caller, token, customerId } = await setupCustomer();
    const driverId = await setupDriver();
    const orderId = await createDeliveredOrder(customerId, driverId);

    await caller.ratings.submit({ token, orderId, stars: 3 });
    await expect(
      caller.ratings.submit({ token, orderId, stars: 5 })
    ).rejects.toThrow(/مسبقاً/);
  });

  it("يرفض التقييم بدون جلسة عميل صالحة", { timeout: 30000 }, async () => {
    const caller = createCaller();
    await expect(
      caller.ratings.submit({ token: "invalid-token", orderId: 1, stars: 5 })
    ).rejects.toThrow();
  });

  it("يحسب متوسط تقييم المندوب بشكل صحيح في إحصائيات الإدارة", { timeout: 60000 }, async () => {
    const driverId = await setupDriver();
    const c1 = await setupCustomer();
    const c2 = await setupCustomer();
    const o1 = await createDeliveredOrder(c1.customerId, driverId);
    const o2 = await createDeliveredOrder(c2.customerId, driverId);

    await c1.caller.ratings.submit({ token: c1.token, orderId: o1, stars: 5 });
    await c2.caller.ratings.submit({ token: c2.token, orderId: o2, stars: 4 });

    const stats = await db.getDriverRatingStats();
    const entry = stats.find((s) => s.driverId === driverId);
    expect(entry).toBeDefined();
    expect(entry!.count).toBe(2);
    expect(entry!.average).toBe(4.5);
  });
});

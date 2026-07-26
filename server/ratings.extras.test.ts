import { describe, expect, it, beforeAll } from "vitest";
import * as db from "./db";

// اختبارات الميزات الإضافية للتقييم: التفاصيل + متوسط المندوب + أفضل المندوبين
// تُنشئ بياناتها الخاصة وتنظفها لاحقاً عبر SQL خارجي عند الحاجة

const uniq = Date.now().toString(36);

describe("ratings extras: details, summary, top drivers", () => {
  let driverId: number;
  let customerId: number;
  let orderId: number;

  beforeAll(async () => {
    driverId = (await db.createDriver({
      name: `extras_drv_${uniq}`,
      phone: `078${Math.floor(Math.random() * 90000000 + 10000000)}`,
      username: `extras_drv_${uniq}`,
      passwordHash: "x",
    })) as number;
    customerId = (await db.createCustomer({
      name: `extras_cust_${uniq}`,
      phone: `079${Math.floor(Math.random() * 90000000 + 10000000)}`,
      passwordHash: "x",
    })) as number;
    orderId = (await db.createOrder({
      orderNumber: `ORD-EXTRAS-${uniq}`,
      customerId,
      products: "منتج اختبار",
      deliveryAddress: "عنوان توصيل تجريبي",
      pickupAddress: "المحل",
    })) as number;
    const database = await db.getDb();
    if (!database) throw new Error("no db");
    const { orders } = await import("../drizzle/schema");
    const { eq } = await import("drizzle-orm");
    await database
      .update(orders)
      .set({ status: "delivered", driverId, deliveredAt: new Date() })
      .where(eq(orders.id, orderId));
    await db.createRating({ orderId, customerId, driverId, stars: 5, comment: "خدمة ممتازة" });
  }, 60000);

  it("getDriverRatingSummary returns average and count", async () => {
    const summary = await db.getDriverRatingSummary(driverId);
    expect(summary.count).toBe(1);
    expect(summary.average).toBe(5);
  }, 30000);

  it("getDriverRatingSummary returns null average for unrated driver", async () => {
    const summary = await db.getDriverRatingSummary(999999999);
    expect(summary.count).toBe(0);
    expect(summary.average).toBeNull();
  }, 30000);

  it("getDriverRatingsDetailed returns comment, customer and order info", async () => {
    const details = await db.getDriverRatingsDetailed(driverId);
    expect(details.length).toBe(1);
    expect(details[0].stars).toBe(5);
    expect(details[0].comment).toBe("خدمة ممتازة");
    expect(details[0].customerName).toBe(`extras_cust_${uniq}`);
    expect(details[0].orderNumber).toBe(`ORD-EXTRAS-${uniq}`);
  }, 30000);

  it("getTopDrivers includes driver with rating and delivered count, sorted", async () => {
    const top = await db.getTopDrivers();
    const mine = top.find((d) => d.driverId === driverId);
    expect(mine).toBeDefined();
    expect(mine!.averageRating).toBe(5);
    expect(mine!.ratingCount).toBe(1);
    expect(mine!.deliveredCount).toBe(1);
    // التحقق من الترتيب التنازلي حسب المتوسط
    for (let i = 1; i < top.length; i++) {
      const prev = top[i - 1].averageRating ?? 0;
      const curr = top[i].averageRating ?? 0;
      expect(prev).toBeGreaterThanOrEqual(curr);
    }
  }, 30000);
});

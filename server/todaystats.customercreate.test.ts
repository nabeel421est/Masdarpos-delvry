import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { eq } from "drizzle-orm";
import * as db from "./db";
import { orders as ordersTable } from "../drizzle/schema";

// اختبارات دفعة: إحصائيات اليوم + إنشاء عميل من الإدارة
const stamp = Date.now();
const testPhone = `+973900${String(stamp).slice(-6)}`;
let customerId: number | null = null;
let orderId: number | null = null;

describe("getTodayOrderStats", () => {
  beforeAll(async () => {
    // إنشاء عميل وطلب جديد اليوم
    customerId = (await db.createCustomer({
      name: `عميل إحصائيات ${stamp}`,
      phone: testPhone,
      passwordHash: "x".repeat(60),
      country: "BH",
      city: "المنامة",
      flat: "1",
      building: "2",
      road: "3",
      block: "4",
      area: "منطقة الاختبار",
      locationLat: "26.2285000",
      locationLng: "50.5860000",
    })) as number;
    orderId = (await db.createOrder({
      orderNumber: `TST-${String(stamp).slice(-8)}`,
      customerId,
      products: "منتج اختبار الإحصائيات",
      deliveryAddress: "عنوان اختبار",
      pickupAddress: "المحل",
      fulfillmentType: "delivery",
    })) as number;
  });

  afterAll(async () => {
    // تنظيف بيانات الاختبار
    const dbi = await db.getDb();
    if (dbi && orderId) await dbi.delete(ordersTable).where(eq(ordersTable.id, orderId));
    if (customerId) await db.deleteCustomerById(customerId);
  });

  it("يحسب الطلب الجديد المنشأ اليوم ضمن newToday وtotalToday", async () => {
    const stats = await db.getTodayOrderStats();
    expect(stats.newToday).toBeGreaterThanOrEqual(1);
    expect(stats.totalToday).toBeGreaterThanOrEqual(stats.newToday);
    expect(stats.deliveredToday).toBeGreaterThanOrEqual(0);
    expect(stats.cancelledToday).toBeGreaterThanOrEqual(0);
  });

  it("getCustomerByPhone يجد العميل المنشأ حديثاً (منع تكرار الهاتف)", async () => {
    const found = await db.getCustomerByPhone(testPhone);
    expect(found).toBeTruthy();
    expect(found!.name).toContain("عميل إحصائيات");
  });
});

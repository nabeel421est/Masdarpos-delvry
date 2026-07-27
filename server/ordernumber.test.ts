import { describe, expect, it, afterAll } from "vitest";
import { formatOrderNumber, generateOrderNumber, TEST_ORDER_PREFIX } from "./orderNumber";
import { getDb } from "./db";
import { orders } from "../drizzle/schema";
import { like } from "drizzle-orm";

describe("نظام ترقيم الطلبات ORD/TST", () => {
  it("يصيغ الأرقام الحقيقية بـ ORD- و9 أرقام", () => {
    expect(formatOrderNumber(1)).toBe("ORD-000000001");
    expect(formatOrderNumber(42)).toBe("ORD-000000042");
    expect(formatOrderNumber(123456789)).toBe("ORD-123456789");
  });

  it("يصيغ الأرقام التجريبية بـ TST- و8 أرقام", () => {
    expect(formatOrderNumber(1, true)).toBe("TST-00000001");
    expect(formatOrderNumber(7, true)).toBe("TST-00000007");
  });

  it("generateOrderNumber داخل vitest يولّد أرقام TST تسلسلية", async () => {
    const first = await generateOrderNumber();
    expect(first).toMatch(/^TST-\d{8}$/);
    // إدخال الطلب فعلياً ثم التأكد أن الرقم التالي أعلى
    const db = await getDb();
    if (!db) throw new Error("Database not available");
    await db.insert(orders).values({
      orderNumber: first,
      customerId: 0,
      products: "اختبار ترقيم",
      deliveryAddress: "عنوان اختبار",
      pickupAddress: "المحل",
      status: "new",
    } as any);
    const second = await generateOrderNumber();
    expect(second).toMatch(/^TST-\d{8}$/);
    const n1 = parseInt(first.slice(4), 10);
    const n2 = parseInt(second.slice(4), 10);
    expect(n2).toBe(n1 + 1);
  });

  it("التوليد الصريح للتجريبي يعمل عبر isTest=true", async () => {
    const num = await generateOrderNumber(true);
    expect(num.startsWith(TEST_ORDER_PREFIX)).toBe(true);
  });

  afterAll(async () => {
    // تنظيف طلبات الترقيم التجريبية التي أدخلها هذا الاختبار
    const db = await getDb();
    if (db) {
      await db.delete(orders).where(like(orders.orderNumber, "TST-%"));
    }
  });
});

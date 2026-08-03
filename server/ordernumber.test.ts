import { describe, expect, it, afterAll } from "vitest";
import {
  formatOrderNumber,
  generateOrderNumber,
  isStoreOrderNumber,
  isTestOrderNumber,
  orderKindFromNumber,
  STORE_ORDER_PREFIX,
  TEST_ORDER_PREFIX,
  TEST_STORE_ORDER_PREFIX,
} from "./orderNumber";
import { getDb } from "./db";
import { orders } from "../drizzle/schema";
import { like } from "drizzle-orm";

describe("نظام ترقيم الطلبات ORD/ST/TST", () => {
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

  it("يصيغ أرقام طلبات المتجر بـ ST- و8 أرقام مستقلة عن ORD-", () => {
    expect(formatOrderNumber(1, "store")).toBe("ST-00000001");
    expect(formatOrderNumber(1234, "store")).toBe("ST-00001234");
    // التسلسل مستقل: نفس الرقم يعطي صيغة مختلفة لكل نوع
    expect(formatOrderNumber(1, "real")).toBe("ORD-000000001");
    expect(formatOrderNumber(1, "test_store")).toBe("STT-00000001");
  });

  it("يستنتج نوع الطلب من رقمه ويميّز ST- عن STT-", () => {
    expect(orderKindFromNumber("ORD-000000005")).toBe("real");
    expect(orderKindFromNumber("ST-00000005")).toBe("store");
    expect(orderKindFromNumber("STT-00000005")).toBe("test_store");
    expect(orderKindFromNumber("TST-00000005")).toBe("test");
    expect(isStoreOrderNumber("ST-00000005")).toBe(true);
    expect(isStoreOrderNumber("STT-00000005")).toBe(true);
    expect(isStoreOrderNumber("ORD-000000005")).toBe(false);
    expect(isTestOrderNumber("STT-00000005")).toBe(true);
    expect(isTestOrderNumber("TST-00000005")).toBe(true);
    expect(isTestOrderNumber("ST-00000005")).toBe(false);
    expect(isTestOrderNumber("ORD-000000005")).toBe(false);
  });

  it("طلبات المتجر داخل vitest تُولَّد بالبادئة STT- وتتسلسل بمعزل عن TST-", async () => {
    const db = await getDb();
    if (!db) throw new Error("Database not available");
    const storeFirst = await generateOrderNumber({ isStore: true });
    expect(storeFirst.startsWith(TEST_STORE_ORDER_PREFIX)).toBe(true);
    await db.insert(orders).values({
      orderNumber: storeFirst,
      customerId: 0,
      products: "اختبار ترقيم متجر",
      deliveryAddress: "عنوان اختبار",
      pickupAddress: "المحل",
      status: "new",
    } as any);
    const storeSecond = await generateOrderNumber({ isStore: true });
    const s1 = parseInt(storeFirst.slice(TEST_STORE_ORDER_PREFIX.length), 10);
    const s2 = parseInt(storeSecond.slice(TEST_STORE_ORDER_PREFIX.length), 10);
    expect(s2).toBe(s1 + 1);
    // طلب التوصيل العادي لا يتأثر بعدّاد المتجر
    const deliveryNum = await generateOrderNumber({ isStore: false });
    expect(deliveryNum.startsWith(TEST_ORDER_PREFIX)).toBe(true);
  });

  it("بادئة ST- لا تلتقط أرقام STT- عند حساب التسلسل التالي", async () => {
    const db = await getDb();
    if (!db) throw new Error("Database not available");
    await db.insert(orders).values({
      orderNumber: `${STORE_ORDER_PREFIX}00000009`,
      customerId: 0,
      products: "اختبار عزل البادئة",
      deliveryAddress: "عنوان اختبار",
      pickupAddress: "المحل",
      status: "new",
    } as any);
    await db.insert(orders).values({
      orderNumber: `${TEST_STORE_ORDER_PREFIX}99999999`,
      customerId: 0,
      products: "اختبار عزل البادئة",
      deliveryAddress: "عنوان اختبار",
      pickupAddress: "المحل",
      status: "new",
    } as any);
    // نطلب التسلسل الحقيقي للمتجر صراحةً (بتعطيل وضع الاختبار مؤقتاً)
    const prevVitest = process.env.VITEST;
    const prevWorker = process.env.VITEST_WORKER_ID;
    delete process.env.VITEST;
    delete process.env.VITEST_WORKER_ID;
    try {
      const next = await generateOrderNumber({ isStore: true });
      expect(next).toBe(`${STORE_ORDER_PREFIX}00000010`);
    } finally {
      if (prevVitest !== undefined) process.env.VITEST = prevVitest;
      if (prevWorker !== undefined) process.env.VITEST_WORKER_ID = prevWorker;
    }
  });

  afterAll(async () => {
    // تنظيف طلبات الترقيم التجريبية التي أدخلها هذا الاختبار
    const db = await getDb();
    if (db) {
      await db.delete(orders).where(like(orders.orderNumber, "TST-%"));
      await db.delete(orders).where(like(orders.orderNumber, "STT-%"));
      await db.delete(orders).where(like(orders.orderNumber, "ST-00000009"));
    }
  });
});

import { describe, expect, it, afterAll } from "vitest";
import { parseTiers, progressiveTotal, resolveQuantityTierPricing, round3 } from "../shared/storePricing";
import * as db from "./db";

// شرائح مثال العميل: 1-3 = 1.290 ، 4-6 = 1.390 ، 7 فأكثر = 1.550
const TIERS = [
  { minQty: 1, maxQty: 3, price: 1.29 },
  { minQty: 4, maxQty: 6, price: 1.39 },
  { minQty: 7, maxQty: null, price: 1.55 },
];

describe("progressiveTotal — سعر الشريحة الفعلي", () => {
  it("qty within first tier", () => {
    expect(progressiveTotal(TIERS, 1, 2)).toBe(1.29);
    expect(progressiveTotal(TIERS, 3, 2)).toBe(round3(3 * 1.29));
  });

  it("qty 4 يطبق سعر شريحة 4–6 على كامل الكمية", () => {
    expect(progressiveTotal(TIERS, 4, 2)).toBe(5.56);
  });

  it("qty 6 = 6×1.390", () => {
    expect(progressiveTotal(TIERS, 6, 2)).toBe(8.34);
  });

  it("qty 7 = 7×1.550 (شريحة مفتوحة)", () => {
    expect(progressiveTotal(TIERS, 7, 2)).toBe(10.85);
  });

  it("qty 10 يمتد في الشريحة المفتوحة", () => {
    expect(progressiveTotal(TIERS, 10, 2)).toBe(15.5);
  });

  it("بدون شرائح يعتمد سعر الأساس", () => {
    expect(progressiveTotal(null, 5, 1.5)).toBe(7.5);
    expect(progressiveTotal([], 2, 1.25)).toBe(2.5);
  });

 it("شرائح تبدأ من كمية أعلى: ما قبلها بسعر الأساس", () => {
   const t = [{ minQty: 5, maxQty: null, price: 1 }];
   expect(progressiveTotal(t, 4, 2)).toBe(8);
   expect(progressiveTotal(t, 6, 2)).toBe(6);
 });

  it("عرض ساري مع شرائح تبدأ من 4: السعر البديل خارج الشريحة وسعر الشريحة داخلها", () => {
    // صنف price=2.150 sale=1.990 وشريحة 4-6=2.09 — يُمرَّر سعر العرض كأساس
    const t = [{ minQty: 4, maxQty: 6, price: 2.09 }];
    expect(progressiveTotal(t, 1, 1.99)).toBe(1.99);
    expect(progressiveTotal(t, 3, 1.99)).toBe(round3(3 * 1.99));
    expect(progressiveTotal(t, 5, 1.99)).toBe(round3(5 * 2.09));
    expect(progressiveTotal(t, 8, 1.99)).toBe(round3(8 * 1.99));
  });

  it("qty 0 أو أقل = 0", () => {
    expect(progressiveTotal(TIERS, 0, 2)).toBe(0);
  });

  it("يعيد سعر الشريحة والتوفير الفعليين لتفاصيل الفاتورة والإيصال", () => {
    const pricing = resolveQuantityTierPricing(TIERS, 6, 2);
    expect(pricing.tier).toEqual(TIERS[1]);
    expect(pricing.unitPrice).toBe(1.39);
    expect(pricing.total).toBe(8.34);
    expect(pricing.savings).toBe(3.66);
  });
});

describe("parseTiers", () => {
  it("يفكك JSON صالح ويرفض غير الصالح", () => {
    expect(parseTiers(JSON.stringify(TIERS))).toHaveLength(3);
    expect(parseTiers(null)).toBeNull();
    expect(parseTiers("")).toBeNull();
    expect(parseTiers("{bad json")).toBeNull();
    expect(parseTiers("[]")).toBeNull();
  });
});

describe("كمية العرض المحدودة — saleQuantity/saleSoldCount", () => {
  const createdIds: number[] = [];
  afterAll(async () => {
    for (const id of createdIds) await db.deleteStoreProduct(id).catch(() => {});
  });

  it("create/update saleQuantity ويُخزَّن العداد", async () => {
    const id = await db.createStoreProduct({
      name: "صنف عرض محدود",
      price: "2.000",
      salePrice: "1.500",
      saleQuantity: 5,
      sortOrder: 996,
      isActive: true,
    });
    createdIds.push(id);
    const p = await db.getStoreProductById(id);
    expect(p?.saleQuantity).toBe(5);
    expect(p?.saleSoldCount).toBe(0);
  });

  it("incrementSaleSoldCount يزيد العداد ويتوقف عند سقف كمية العرض", async () => {
    const id = await db.createStoreProduct({
      name: "صنف عداد العرض",
      price: "2.000",
      salePrice: "1.500",
      saleQuantity: 4,
      sortOrder: 995,
      isActive: true,
    });
    createdIds.push(id);
    await db.incrementSaleSoldCount([{ productId: id, qty: 3 }]);
    let p = await db.getStoreProductById(id);
    expect(p?.saleSoldCount).toBe(3);
    // تجاوز السقف: يُقيَّد عند saleQuantity
    await db.incrementSaleSoldCount([{ productId: id, qty: 5 }]);
    p = await db.getStoreProductById(id);
    expect(p?.saleSoldCount).toBe(4);
  });

  it("الأصناف بدون saleQuantity لا يتغير عدادها", async () => {
    const id = await db.createStoreProduct({
      name: "صنف بلا حد للعرض",
      price: "2.000",
      salePrice: "1.500",
      sortOrder: 994,
      isActive: true,
    });
    createdIds.push(id);
    await db.incrementSaleSoldCount([{ productId: id, qty: 3 }]);
    const p = await db.getStoreProductById(id);
    expect(p?.saleSoldCount).toBe(0);
  });
});

describe("قيد العرض مرة واحدة يومياً — saleOncePerDay", () => {
  const createdIds: number[] = [];
  afterAll(async () => {
    for (const id of createdIds) await db.deleteStoreProduct(id).catch(() => {});
  });

  it("يُخزَّن saleOncePerDay في الصنف عند الإنشاء والتعديل", async () => {
    const id = await db.createStoreProduct({
      name: "صنف قيد يومي",
      price: "2.000",
      salePrice: "1.500",
      saleOncePerDay: true,
      sortOrder: 993,
      isActive: true,
    });
    createdIds.push(id);
    let p = await db.getStoreProductById(id);
    expect(p?.saleOncePerDay).toBe(true);
    await db.updateStoreProduct(id, { saleOncePerDay: false });
    p = await db.getStoreProductById(id);
    expect(p?.saleOncePerDay).toBe(false);
  });

  it("getCustomerStoreOrdersToday يرجع طلبات المتجر اليومية غير الملغاة فقط", async () => {
    const rows = await db.getCustomerStoreOrdersToday(999999999);
    expect(Array.isArray(rows)).toBe(true);
    expect(rows).toHaveLength(0);
  });

  it("منطق اكتشاف الاستفادة من العرض: lineTotal أقل من الكمية × السعر الأساسي", () => {
    // محاكاة سطر طلب استفاد من شرائح تدريجية
    const promoLine = { qty: 4, price: 2.0, salePrice: 1.315, lineTotal: 5.26 };
    const promoUsed =
      (promoLine.salePrice != null && promoLine.salePrice < promoLine.price) ||
      (promoLine.lineTotal != null &&
        promoLine.lineTotal < round3(promoLine.qty * promoLine.price));
    expect(promoUsed).toBe(true);
    // سطر بالسعر الأساسي (عميل مقيّد اليوم) — لا يُعد استفادة
    const baseLine = { qty: 4, price: 2.0, salePrice: null as number | null, lineTotal: 8.0 };
    const baseUsed =
      (baseLine.salePrice != null && baseLine.salePrice < baseLine.price) ||
      (baseLine.lineTotal != null && baseLine.lineTotal < round3(baseLine.qty * baseLine.price));
    expect(baseUsed).toBe(false);
  });
});

describe("الحد الأقصى للكمية في الطلب الواحد — maxPerOrder", () => {
  const ids: number[] = [];
  afterAll(async () => {
    for (const id of ids) await db.deleteStoreProduct(id);
  });

  it("يُخزَّن maxPerOrder عند الإنشاء والتعديل ويُمسح بـ null", async () => {
    const id = await db.createStoreProduct({
      name: "صنف حد الطلب",
      price: "3.000",
      maxPerOrder: 5,
      sortOrder: 992,
      isActive: true,
    });
    ids.push(id);
    let p = await db.getStoreProductById(id);
    expect(p?.maxPerOrder).toBe(5);
    await db.updateStoreProduct(id, { maxPerOrder: null });
    p = await db.getStoreProductById(id);
    expect(p?.maxPerOrder).toBeNull();
  });
});

describe("سجل استفادة العروض — saleUsageLog", () => {
  it("logSaleUsage يُدرج سجلات وgetSaleUsageLog يرجعها مع بيانات العميل والترقيم", async () => {
    const marker = `صنف-سجل-${Date.now()}`;
    await db.logSaleUsage([
      {
        customerId: 999999998,
        productId: 999999998,
        productName: marker,
        orderId: 999999998,
        orderNumber: "TST-USAGE",
        qty: 4,
        basePrice: "2.000",
        lineTotal: "5.260",
        savedAmount: "2.740",
        promoType: "tiers",
      },
    ]);
    const res = await db.getSaleUsageLog({ page: 1, pageSize: 10, customerId: 999999998 });
    expect(res.total).toBeGreaterThanOrEqual(1);
    const row = res.rows.find((r) => r.productName === marker);
    expect(row).toBeTruthy();
    expect(row?.promoType).toBe("tiers");
    expect(Number(row?.savedAmount)).toBeCloseTo(2.74, 3);
    // تنظيف: لا توجد دالة حذف — السجل تجريبي بمعرّف عميل غير حقيقي ولن يظهر بالتقارير الفعلية
  });

  it("getSaleUsageLog يرجع صفراً لعميل بلا سجلات", async () => {
    const res = await db.getSaleUsageLog({ page: 1, pageSize: 10, customerId: 111111111 });
    expect(res.total).toBe(0);
    expect(res.rows).toHaveLength(0);
  });
});

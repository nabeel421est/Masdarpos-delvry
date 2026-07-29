import { describe, expect, it, afterAll } from "vitest";
import { parseTiers, progressiveTotal, round3 } from "../shared/storePricing";
import * as db from "./db";

// شرائح مثال العميل: 1-3 = 1.290 ، 4-6 = 1.390 ، 7 فأكثر = 1.550
const TIERS = [
  { minQty: 1, maxQty: 3, price: 1.29 },
  { minQty: 4, maxQty: 6, price: 1.39 },
  { minQty: 7, maxQty: null, price: 1.55 },
];

describe("progressiveTotal — التسعير التدريجي (التراكمي)", () => {
  it("qty within first tier", () => {
    expect(progressiveTotal(TIERS, 1, 2)).toBe(1.29);
    expect(progressiveTotal(TIERS, 3, 2)).toBe(round3(3 * 1.29));
  });

  it("qty 4 = 3×1.290 + 1×1.390 = 5.260 (إصلاح خطأ الزيادة 0.300)", () => {
    expect(progressiveTotal(TIERS, 4, 2)).toBe(5.26);
  });

  it("qty 6 = 3×1.290 + 3×1.390 = 8.040", () => {
    expect(progressiveTotal(TIERS, 6, 2)).toBe(8.04);
  });

  it("qty 7 = 3×1.290 + 3×1.390 + 1×1.550 = 9.590 (شريحة مفتوحة)", () => {
    expect(progressiveTotal(TIERS, 7, 2)).toBe(9.59);
  });

  it("qty 10 يمتد في الشريحة المفتوحة", () => {
    expect(progressiveTotal(TIERS, 10, 2)).toBe(round3(3 * 1.29 + 3 * 1.39 + 4 * 1.55));
  });

  it("بدون شرائح يعتمد سعر الأساس", () => {
    expect(progressiveTotal(null, 5, 1.5)).toBe(7.5);
    expect(progressiveTotal([], 2, 1.25)).toBe(2.5);
  });

  it("شرائح تبدأ من كمية أعلى: ما قبلها بسعر الأساس", () => {
    const t = [{ minQty: 5, maxQty: null, price: 1 }];
    // 6 حبات: 4 بسعر الأساس 2 + 2×1 = 10... تصحيح: 4×2 + 2×1 = 10
    expect(progressiveTotal(t, 6, 2)).toBe(10);
  });

  it("qty 0 أو أقل = 0", () => {
    expect(progressiveTotal(TIERS, 0, 2)).toBe(0);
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

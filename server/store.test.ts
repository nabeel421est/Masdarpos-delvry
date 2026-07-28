// اختبارات المتجر الإلكتروني: دوال قاعدة البيانات لأصناف المتجر
import { afterAll, describe, expect, it } from "vitest";
import * as db from "./db";

const createdIds: number[] = [];
const createdCatIds: number[] = [];

afterAll(async () => {
  for (const id of createdIds) {
    try {
      await db.deleteStoreProduct(id);
    } catch {
      // ignore
    }
  }
  for (const id of createdCatIds) {
    try {
      await db.deleteStoreCategory(id);
    } catch {
      // ignore
    }
  }
});

describe("store products db helpers", () => {
  it("creates a product and finds it in listAll", async () => {
    const id = await db.createStoreProduct({
      name: "صنف اختبار المتجر",
      description: "وصف تجريبي",
      price: "1.500",
      imageUrl: null,
      category: "اختبار",
      sortOrder: 999,
      isActive: true,
    });
    createdIds.push(id);
    expect(id).toBeGreaterThan(0);
    const all = await db.getAllStoreProducts();
    const found = all.find((p) => p.id === id);
    expect(found).toBeDefined();
    expect(found?.name).toBe("صنف اختبار المتجر");
    expect(Number(found?.price)).toBeCloseTo(1.5, 3);
  });

  it("active products list excludes inactive ones", async () => {
    const id = await db.createStoreProduct({
      name: "صنف مخفي اختبار",
      price: "2.000",
      sortOrder: 999,
      isActive: false,
    });
    createdIds.push(id);
    const active = await db.getActiveStoreProducts();
    expect(active.find((p) => p.id === id)).toBeUndefined();
    // تفعيل الصنف ثم التحقق من ظهوره
    await db.updateStoreProduct(id, { isActive: true });
    const activeAfter = await db.getActiveStoreProducts();
    expect(activeAfter.find((p) => p.id === id)).toBeDefined();
  });

  it("updates product fields", async () => {
    const id = await db.createStoreProduct({
      name: "صنف للتعديل",
      price: "3.000",
      sortOrder: 999,
      isActive: true,
    });
    createdIds.push(id);
    await db.updateStoreProduct(id, { name: "صنف معدل", price: "4.250", category: "جديد" });
    const p = await db.getStoreProductById(id);
    expect(p?.name).toBe("صنف معدل");
    expect(Number(p?.price)).toBeCloseTo(4.25, 3);
    expect(p?.category).toBe("جديد");
  });

  it("deletes a product", async () => {
    const id = await db.createStoreProduct({
      name: "صنف للحذف",
      price: "1.000",
      sortOrder: 999,
      isActive: true,
    });
    await db.deleteStoreProduct(id);
    const p = await db.getStoreProductById(id);
    expect(p).toBeUndefined();
  });
});

describe("store sale price (special offers)", () => {
  it("stores and reads salePrice on a product", async () => {
    const id = await db.createStoreProduct({
      name: "صنف عرض خاص اختبار",
      price: "5.000",
      salePrice: "3.500",
      sortOrder: 999,
      isActive: true,
    });
    createdIds.push(id);
    const p = await db.getStoreProductById(id);
    expect(Number(p?.price)).toBeCloseTo(5.0, 3);
    expect(Number(p?.salePrice)).toBeCloseTo(3.5, 3);
  });

  it("clears salePrice when offer ends", async () => {
    const id = await db.createStoreProduct({
      name: "صنف انتهاء عرض",
      price: "2.000",
      salePrice: "1.000",
      sortOrder: 999,
      isActive: true,
    });
    createdIds.push(id);
    await db.updateStoreProduct(id, { salePrice: null });
    const p = await db.getStoreProductById(id);
    expect(p?.salePrice).toBeNull();
  });

  it("stores saleEndsAt, stockQuantity and outOfStockBehavior", async () => {
    const ends = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const id = await db.createStoreProduct({
      name: "صنف عرض مؤقت",
      price: "3.000",
      salePrice: "2.000",
      saleEndsAt: ends,
      stockQuantity: 5,
      outOfStockBehavior: "hide",
      sortOrder: 998,
      isActive: true,
    });
    createdIds.push(id);
    const p = await db.getStoreProductById(id);
    expect(p?.saleEndsAt).toBeTruthy();
    expect(p?.stockQuantity).toBe(5);
    expect(p?.outOfStockBehavior).toBe("hide");
    await db.updateStoreProduct(id, {
      saleEndsAt: null,
      stockQuantity: null,
      outOfStockBehavior: "badge",
    });
    const p2 = await db.getStoreProductById(id);
    expect(p2?.saleEndsAt).toBeNull();
    expect(p2?.stockQuantity).toBeNull();
    expect(p2?.outOfStockBehavior).toBe("badge");
  });
});

describe("store stock management", () => {
  it("decrements stock without going below zero", async () => {
    const id = await db.createStoreProduct({
      name: "صنف مخزون اختبار",
      price: "1.000",
      stockQuantity: 3,
      sortOrder: 998,
      isActive: true,
    });
    createdIds.push(id);
    await db.decrementStoreStock([{ productId: id, qty: 2 }]);
    let p = await db.getStoreProductById(id);
    expect(p?.stockQuantity).toBe(1);
    // خصم أكبر من المتبقي لا ينزل تحت الصفر
    await db.decrementStoreStock([{ productId: id, qty: 5 }]);
    p = await db.getStoreProductById(id);
    expect(p?.stockQuantity).toBe(0);
  });

  it("ignores unlimited-stock products (NULL stays NULL)", async () => {
    const id = await db.createStoreProduct({
      name: "صنف غير محدود اختبار",
      price: "1.000",
      stockQuantity: null,
      sortOrder: 998,
      isActive: true,
    });
    createdIds.push(id);
    await db.decrementStoreStock([{ productId: id, qty: 4 }]);
    const p = await db.getStoreProductById(id);
    expect(p?.stockQuantity).toBeNull();
  });
});

describe("store sales report", () => {
  it("returns aggregate shape with totals and products array", async () => {
    const report = await db.getStoreSalesReport(null, null);
    expect(report).toHaveProperty("totalRevenue");
    expect(report).toHaveProperty("totalOrders");
    expect(report).toHaveProperty("totalItems");
    expect(Array.isArray(report.products)).toBe(true);
    // الترتيب تنازلي بحسب الكمية المباعة
    for (let i = 1; i < report.products.length; i++) {
      expect(report.products[i - 1].qty).toBeGreaterThanOrEqual(report.products[i].qty);
    }
  });

  it("time-filtered report is a subset of the full report", async () => {
    const full = await db.getStoreSalesReport(null, null);
    const future = await db.getStoreSalesReport(new Date(Date.now() + 365 * 24 * 60 * 60 * 1000), null);
    expect(future.totalOrders).toBe(0);
    expect(future.totalOrders).toBeLessThanOrEqual(full.totalOrders);
  });
});

describe("store categories db helpers", () => {
  it("creates a category and finds it in listAll", async () => {
    const id = await db.createStoreCategory({
      name: "تصنيف اختبار",
      imageUrl: null,
      sortOrder: 999,
      isActive: true,
    });
    createdCatIds.push(id);
    expect(id).toBeGreaterThan(0);
    const all = await db.getAllStoreCategories();
    expect(all.find((c) => c.id === id)?.name).toBe("تصنيف اختبار");
  });

  it("active categories list excludes inactive ones", async () => {
    const id = await db.createStoreCategory({
      name: "تصنيف مخفي اختبار",
      sortOrder: 999,
      isActive: false,
    });
    createdCatIds.push(id);
    const active = await db.getActiveStoreCategories();
    expect(active.find((c) => c.id === id)).toBeUndefined();
    await db.updateStoreCategory(id, { isActive: true });
    const after = await db.getActiveStoreCategories();
    expect(after.find((c) => c.id === id)).toBeDefined();
  });

  it("deleting a category unlinks its products without deleting them", async () => {
    const catId = await db.createStoreCategory({
      name: "تصنيف للحذف",
      sortOrder: 999,
      isActive: true,
    });
    const prodId = await db.createStoreProduct({
      name: "صنف مرتبط بتصنيف",
      price: "1.250",
      category: "تصنيف للحذف",
      categoryId: catId,
      sortOrder: 999,
      isActive: true,
    });
    createdIds.push(prodId);
    await db.deleteStoreCategory(catId);
    const p = await db.getStoreProductById(prodId);
    expect(p).toBeDefined();
    expect(p?.categoryId).toBeNull();
    const all = await db.getAllStoreCategories();
    expect(all.find((c) => c.id === catId)).toBeUndefined();
  });
});

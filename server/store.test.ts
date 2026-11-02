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

describe("store product composite items", () => {
  it("saves, reads, and replaces the components of a bundle product", async () => {
    const suffix = Date.now().toString();
    const componentId = await db.createStoreProduct({
      name: `مادة خام تجميعة ${suffix}`,
      productCode: `COMPONENT-${suffix}`,
      price: "1.000",
      costPrice: "0.750",
      unitLabel: "حبة",
      sortOrder: 999,
      isActive: true,
    });
    const bundleId = await db.createStoreProduct({
      name: `تجميعة اختبار ${suffix}`,
      productCode: `BUNDLE-${suffix}`,
      productType: "bundle",
      rawMaterialWarehouse: "main",
      price: "2.000",
      sortOrder: 999,
      isActive: true,
    });
    createdIds.push(componentId, bundleId);

    await db.replaceStoreProductCompositeItems(bundleId, [{
      componentProductId: componentId,
      unitLabel: "حبة",
      quantity: 2,
      unitCost: 0.75,
    }]);
    const items = await db.getStoreProductCompositeItems(bundleId);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      productId: bundleId,
      componentProductId: componentId,
      componentName: `مادة خام تجميعة ${suffix}`,
      unitLabel: "حبة",
    });
    expect(Number(items[0]?.quantity)).toBeCloseTo(2, 3);
    expect(Number(items[0]?.unitCost)).toBeCloseTo(0.75, 3);

    await db.replaceStoreProductCompositeItems(bundleId, []);
    await expect(db.getStoreProductCompositeItems(bundleId)).resolves.toHaveLength(0);
  });
});

describe("store product identity uniqueness", () => {
  it("finds conflicting product codes and barcodes while excluding the product being edited", async () => {
    const suffix = Date.now().toString();
    const productCode = `TEST-CODE-${suffix}`;
    const barcode = `TEST-BARCODE-${suffix}`;
    const id = await db.createStoreProduct({
      name: "صنف تعريف فريد",
      price: "1.000",
      productCode,
      barcode,
      sortOrder: 999,
      isActive: true,
    });
    createdIds.push(id);

    await expect(db.findStoreProductIdentityConflict({ productCode })).resolves.toMatchObject({
      field: "productCode",
      product: { id },
    });
    await expect(db.findStoreProductIdentityConflict({ barcode })).resolves.toMatchObject({
      field: "barcode",
      product: { id },
    });
    await expect(
      db.findStoreProductIdentityConflict({ productCode, barcode, excludeProductId: id })
    ).resolves.toBeUndefined();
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

  it("deducts base units using the selected alternative unit factor", async () => {
    const id = await db.createStoreProduct({
      name: "صنف وحدة بديلة اختبار",
      price: "1.000",
      unitLabel: "حبة",
      unitConversions: JSON.stringify([{ label: "كرتون", factor: 12, price: 12 }]),
      stockQuantity: 30,
      sortOrder: 997,
      isActive: true,
    });
    createdIds.push(id);

    await db.decrementStoreStock([
      { productId: id, qty: 2, unitFactor: 12, unitLabel: "كرتون" },
    ]);

    const product = await db.getStoreProductById(id);
    expect(product?.stockQuantity).toBe(6);
  });

  it("uses the factor when a limited stock order is larger than the remaining base units", async () => {
    const id = await db.createStoreProduct({
      name: "صنف وحدة جزئية اختبار",
      price: "1.000",
      stockQuantity: 10,
      sortOrder: 996,
      isActive: true,
    });
    createdIds.push(id);

    await db.decrementStoreStock([
      { productId: id, qty: 1, unitFactor: 12, unitLabel: "كرتون" },
    ]);

    const product = await db.getStoreProductById(id);
    expect(product?.stockQuantity).toBe(0);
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

describe("store product barcode & tiered pricing", () => {
  it("stores barcode and tierPrices JSON on the product", async () => {
    const tiers = [
      { minQty: 1, maxQty: 3, price: 1.29 },
      { minQty: 4, maxQty: 6, price: 1.39 },
      { minQty: 7, maxQty: null, price: 1.55 },
    ];
    const id = await db.createStoreProduct({
      name: "صنف باركود وشرائح",
      price: "1.290",
      barcode: "6291041500213",
      tierPrices: JSON.stringify(tiers),
      sortOrder: 998,
      isActive: true,
    });
    createdIds.push(id);
    const p = await db.getStoreProductById(id);
    expect(p?.barcode).toBe("6291041500213");
    const parsed = JSON.parse(p!.tierPrices!);
    expect(parsed).toHaveLength(3);
    expect(parsed[0].price).toBeCloseTo(1.29);
    expect(parsed[2].maxQty).toBeNull();
  });

  it("validateTiers accepts valid consecutive tiers", async () => {
    const { validateTiers } = await import("./routers/store");
    expect(() =>
      validateTiers([
        { minQty: 1, maxQty: 3, price: 1.29 },
        { minQty: 4, maxQty: 6, price: 1.39 },
        { minQty: 7, maxQty: null, price: 1.55 },
      ])
    ).not.toThrow();
    expect(() => validateTiers(null)).not.toThrow();
    expect(() => validateTiers([])).not.toThrow();
  });

  it("validateTiers rejects overlapping or unordered tiers", async () => {
    const { validateTiers } = await import("./routers/store");
    // تداخل: 1-4 ثم 3-6
    expect(() =>
      validateTiers([
        { minQty: 1, maxQty: 4, price: 1.29 },
        { minQty: 3, maxQty: 6, price: 1.39 },
      ])
    ).toThrow();
    // شريحة مفتوحة ليست الأخيرة
    expect(() =>
      validateTiers([
        { minQty: 1, maxQty: null, price: 1.29 },
        { minQty: 5, maxQty: 8, price: 1.39 },
      ])
    ).toThrow();
    // حد أعلى أقل من الأدنى
    expect(() => validateTiers([{ minQty: 5, maxQty: 2, price: 1.29 }])).toThrow();
  });

  it("clearing tierPrices and barcode sets them to null", async () => {
    const id = await db.createStoreProduct({
      name: "صنف لمسح الشرائح",
      price: "2.000",
      barcode: "123",
      tierPrices: JSON.stringify([{ minQty: 1, maxQty: null, price: 1.9 }]),
      sortOrder: 997,
      isActive: true,
    });
    createdIds.push(id);
    await db.updateStoreProduct(id, { barcode: null, tierPrices: null });
    const p = await db.getStoreProductById(id);
    expect(p?.barcode).toBeNull();
    expect(p?.tierPrices).toBeNull();
  });

  it("stores unit conversion factors and rejects duplicate unit labels", async () => {
    const conversions = [
      { label: "كرتون", factor: 12 },
      { label: "صندوق", factor: 24 },
    ];
    const id = await db.createStoreProduct({
      name: "صنف معاملات وحدات",
      price: "0.100",
      unitLabel: "حبة",
      unitConversions: JSON.stringify(conversions),
      sortOrder: 996,
      isActive: true,
    });
    createdIds.push(id);
    const product = await db.getStoreProductById(id);
    expect(JSON.parse(product!.unitConversions!)).toEqual(conversions);

    const { validateUnitConversions } = await import("./routers/store");
    expect(() => validateUnitConversions(conversions, "حبة")).not.toThrow();
    expect(() => validateUnitConversions([{ label: "كرتون", factor: 12 }, { label: "كرتون", factor: 24 }], "حبة")).toThrow();
    expect(() => validateUnitConversions([{ label: "حبة", factor: 1 }], "حبة")).toThrow();
  });
});

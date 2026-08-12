import { afterAll, describe, expect, it } from "vitest";
import * as db from "./db";

const createdProductIds: number[] = [];
const createdPurchaseIds: number[] = [];

afterAll(async () => {
  // تنظيف أوامر التوريد أولاً لأنها تشير إلى المنتجات
  for (const id of createdPurchaseIds) {
    try {
      const orders = await db.getPurchaseOrders();
      const order = orders.find((o) => o.id === id);
      if (order && order.status === "draft") {
        await db.cancelPurchaseOrder(id);
      }
    } catch {
      // ignore
    }
  }
  for (const id of createdProductIds) {
    try {
      await db.deleteStoreProduct(id);
    } catch {
      // ignore
    }
  }
});

describe("inventory summary", () => {
  it("returns an array with product balance fields", async () => {
    const summary = await db.getInventorySummary();
    expect(Array.isArray(summary)).toBe(true);
    if (summary.length > 0) {
      const first = summary[0];
      expect(first).toHaveProperty("id");
      expect(first).toHaveProperty("name");
      expect(first).toHaveProperty("isTracked");
    }
  });

  it("tracked product appears in summary after creation", async () => {
    const productId = await db.createStoreProduct({
      name: "صنف مخزون اختبار الملخص",
      price: "2.000",
      stockQuantity: 10,
      sortOrder: 999,
      isActive: true,
    });
    createdProductIds.push(productId);
    const summary = await db.getInventorySummary();
    const found = summary.find((p) => p.id === productId);
    expect(found).toBeDefined();
    expect(found?.isTracked).toBe(true);
    expect(found?.stockQuantity).toBe(10);
  });

  it("untracked product (null stock) shows isTracked=false", async () => {
    const productId = await db.createStoreProduct({
      name: "صنف غير محدود اختبار الملخص",
      price: "1.000",
      stockQuantity: null,
      sortOrder: 999,
      isActive: true,
    });
    createdProductIds.push(productId);
    const summary = await db.getInventorySummary();
    const found = summary.find((p) => p.id === productId);
    expect(found).toBeDefined();
    expect(found?.isTracked).toBe(false);
  });
});

describe("stock movements", () => {
  it("addStockMovement records a movement and getStockMovements returns it", async () => {
    const productId = await db.createStoreProduct({
      name: "صنف حركات اختبار",
      price: "1.500",
      stockQuantity: 5,
      sortOrder: 999,
      isActive: true,
    });
    createdProductIds.push(productId);
    await db.addInventoryMovement({
      productId,
      movementType: "adjustment_in",
      quantity: 3,
      quantityBefore: 5,
      quantityAfter: 8,
      note: "اختبار تسجيل حركة",
    });
    const movements = await db.getInventoryMovements({ productId });
    expect(movements.length).toBeGreaterThan(0);
    const found = movements.find((m) => m.note === "اختبار تسجيل حركة");
    expect(found).toBeDefined();
    expect(found?.movementType).toBe("adjustment_in");
    expect(found?.quantity).toBe(3);
  });

  it("getStockMovements filtered by type returns only that type", async () => {
    const productId = await db.createStoreProduct({
      name: "صنف فلترة الحركات",
      price: "1.000",
      stockQuantity: 20,
      sortOrder: 999,
      isActive: true,
    });
    createdProductIds.push(productId);
    await db.addInventoryMovement({
      productId,
      movementType: "adjustment_in",
      quantity: 5,
      quantityBefore: 20,
      quantityAfter: 25,
      note: "زيادة",
    });
    await db.addInventoryMovement({
      productId,
      movementType: "adjustment_out",
      quantity: -2,
      quantityBefore: 25,
      quantityAfter: 23,
      note: "نقصان",
    });
    const inOnly = await db.getInventoryMovements({ productId, movementType: "adjustment_in" });
    expect(inOnly.every((m) => m.movementType === "adjustment_in")).toBe(true);
  });
});

describe("adjustStock", () => {
  it("positive adjustment increases stockQuantity and records movement", async () => {
    const productId = await db.createStoreProduct({
      name: "صنف تسوية موجبة",
      price: "1.000",
      stockQuantity: 10,
      sortOrder: 999,
      isActive: true,
    });
    createdProductIds.push(productId);
    await db.adjustStoreStock({ productId, quantityChange: 5, note: "اختبار زيادة", adminId: null });
    const p = await db.getStoreProductById(productId);
    expect(p?.stockQuantity).toBe(15);
    const movements = await db.getInventoryMovements({ productId });
    const found = movements.find((m) => m.note === "اختبار زيادة");
    expect(found?.movementType).toBe("adjustment_in");
  });

  it("negative adjustment decreases stockQuantity and records movement", async () => {
    const productId = await db.createStoreProduct({
      name: "صنف تسوية سالبة",
      price: "1.000",
      stockQuantity: 10,
      sortOrder: 999,
      isActive: true,
    });
    createdProductIds.push(productId);
    await db.adjustStoreStock({ productId, quantityChange: -3, note: "اختبار نقصان", adminId: null });
    const p = await db.getStoreProductById(productId);
    expect(p?.stockQuantity).toBe(7);
    const movements = await db.getInventoryMovements({ productId });
    const found = movements.find((m) => m.note === "اختبار نقصان");
    expect(found?.movementType).toBe("adjustment_out");
  });

  it("throws on untracked product (null stock)", async () => {
    const productId = await db.createStoreProduct({
      name: "صنف غير محدود للتسوية",
      price: "1.000",
      stockQuantity: null,
      sortOrder: 999,
      isActive: true,
    });
    createdProductIds.push(productId);
    await expect(db.adjustStoreStock({ productId, quantityChange: 5, note: "محاولة تسوية", adminId: null })).rejects.toThrow();
  });
});

describe("countStock", () => {
  it("sets stockQuantity to counted value and records stock_count movement", async () => {
    const productId = await db.createStoreProduct({
      name: "صنف جرد اختبار",
      price: "1.000",
      stockQuantity: 20,
      sortOrder: 999,
      isActive: true,
    });
    createdProductIds.push(productId);
    await db.setInventoryCount({ productId, countedQuantity: 15, note: "جرد فعلي اختبار", adminId: null });
    const p = await db.getStoreProductById(productId);
    expect(p?.stockQuantity).toBe(15);
    const movements = await db.getInventoryMovements({ productId });
    const found = movements.find((m) => m.movementType === "stock_count");
    expect(found).toBeDefined();
    expect(found?.note).toBe("جرد فعلي اختبار");
  });
});

describe("Excel inventory import", () => {
  it("applies all counted quantities and records an auditable stock_count movement per product", async () => {
    const firstProductId = await db.createStoreProduct({
      name: "صنف استيراد Excel أول",
      price: "1.000",
      stockQuantity: 8,
      sortOrder: 999,
      isActive: true,
    });
    const secondProductId = await db.createStoreProduct({
      name: "صنف استيراد Excel ثانٍ",
      price: "1.000",
      stockQuantity: 3,
      sortOrder: 999,
      isActive: true,
    });
    createdProductIds.push(firstProductId, secondProductId);

    const result = await db.applyInventoryCounts({
      adminId: null,
      items: [
        { productId: firstProductId, countedQuantity: 11, note: "استيراد Excel اختبار أول" },
        { productId: secondProductId, countedQuantity: 0, note: "استيراد Excel اختبار ثانٍ" },
      ],
    });

    expect(result.applied).toHaveLength(2);
    expect((await db.getStoreProductById(firstProductId))?.stockQuantity).toBe(11);
    expect((await db.getStoreProductById(secondProductId))?.stockQuantity).toBe(0);
    const movements = await db.getInventoryMovements({ productId: firstProductId });
    const imported = movements.find((movement) => movement.note === "استيراد Excel اختبار أول");
    expect(imported?.movementType).toBe("stock_count");
    expect(imported?.referenceType).toBe("excel_import");
  });

  it("rejects duplicated products before applying an import", async () => {
    await expect(
      db.applyInventoryCounts({
        adminId: null,
        items: [
          { productId: 1, countedQuantity: 5 },
          { productId: 1, countedQuantity: 7 },
        ],
      })
    ).rejects.toThrow();
  });
});

describe("purchase orders", () => {
  it("creates a purchase order with items and finds it in list", async () => {
    const productId = await db.createStoreProduct({
      name: "صنف أمر توريد اختبار",
      price: "1.000",
      stockQuantity: 0,
      sortOrder: 999,
      isActive: true,
    });
    createdProductIds.push(productId);
    const { id, reference } = await db.createPurchaseOrder({
      supplierName: "مورد اختبار",
      notes: "ملاحظة اختبار",
      createdByAdminId: null,
      items: [{ productId, quantity: 10, unitCost: "0.500" }],
    });
    createdPurchaseIds.push(id);
    expect(id).toBeGreaterThan(0);
    expect(reference).toMatch(/^PO-/);
    const orders = await db.getPurchaseOrders();
    const found = orders.find((o) => o.id === id);
    expect(found).toBeDefined();
    expect(found?.status).toBe("draft");
    expect(found?.items.length).toBe(1);
    expect(found?.items[0].quantity).toBe(10);
  });

  it("receiving a purchase order increases product stock and records movement", async () => {
    const productId = await db.createStoreProduct({
      name: "صنف استلام توريد اختبار",
      price: "1.000",
      stockQuantity: 5,
      sortOrder: 999,
      isActive: true,
    });
    createdProductIds.push(productId);
    const { id } = await db.createPurchaseOrder({
      supplierName: null,
      notes: null,
      createdByAdminId: null,
      items: [{ productId, quantity: 8, unitCost: null }],
    });
    createdPurchaseIds.push(id);
    await db.receivePurchaseOrder(id, null);
    const p = await db.getStoreProductById(productId);
    expect(p?.stockQuantity).toBe(13); // 5 + 8
    const movements = await db.getInventoryMovements({ productId });
    const purchaseMovement = movements.find((m) => m.movementType === "purchase");
    expect(purchaseMovement).toBeDefined();
    expect(purchaseMovement?.quantity).toBe(8);
    const orders = await db.getPurchaseOrders();
    expect(orders.find((o) => o.id === id)?.status).toBe("received");
  });

  it("cancelling a purchase order marks it cancelled without changing stock", async () => {
    const productId = await db.createStoreProduct({
      name: "صنف إلغاء توريد اختبار",
      price: "1.000",
      stockQuantity: 3,
      sortOrder: 999,
      isActive: true,
    });
    createdProductIds.push(productId);
    const { id } = await db.createPurchaseOrder({
      supplierName: null,
      notes: null,
      createdByAdminId: null,
      items: [{ productId, quantity: 5, unitCost: null }],
    });
    createdPurchaseIds.push(id);
    await db.cancelPurchaseOrder(id);
    const p = await db.getStoreProductById(productId);
    expect(p?.stockQuantity).toBe(3); // لم يتغير
    const orders = await db.getPurchaseOrders();
    expect(orders.find((o) => o.id === id)?.status).toBe("cancelled");
  });

  it("cannot receive an already-received order", async () => {
    const productId = await db.createStoreProduct({
      name: "صنف استلام مكرر اختبار",
      price: "1.000",
      stockQuantity: 0,
      sortOrder: 999,
      isActive: true,
    });
    createdProductIds.push(productId);
    const { id } = await db.createPurchaseOrder({
      supplierName: null,
      notes: null,
      createdByAdminId: null,
      items: [{ productId, quantity: 3, unitCost: null }],
    });
    createdPurchaseIds.push(id);
    await db.receivePurchaseOrder(id, null);
    await expect(db.receivePurchaseOrder(id, null)).rejects.toThrow();
  });
});

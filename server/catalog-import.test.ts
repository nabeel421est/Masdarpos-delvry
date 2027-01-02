import { afterAll, describe, expect, it } from "vitest";
import * as db from "./db";
import { getCustomerRewards, importRewardBalances } from "./rewards";

const stamp = Date.now();
const productIds: number[] = [];
let categoryId = 0;

describe("catalog import from another system", () => {
  afterAll(async () => {
    for (const id of productIds) await db.deleteStoreProduct(id);
    if (categoryId) await db.deleteStoreCategory(categoryId);
  });

  const row = (overrides: Partial<db.BulkStoreProductImportRow> = {}): db.BulkStoreProductImportRow => ({
    name: `صنف منقول ${stamp}`,
    nameEn: null,
    productCode: null,
    barcode: `IMP${stamp}`,
    category: `قسم ${stamp}`,
    taxCategory: "vat",
    taxType: "exclusive",
    costPrice: "0.155",
    price: "0.200",
    stockQuantity: -31.025,
    unitLabel: "كيلو KG",
    isActive: false,
    ...overrides,
  });

  const imported = async () => {
    const product = (await db.getAllStoreProducts()).find(item => item.barcode === `IMP${stamp}`)!;
    if (!productIds.includes(product.id)) productIds.push(product.id);
    return product;
  };

  it("links the category and keeps negative, fractional stock and units", async () => {
    categoryId = await db.createStoreCategory({ name: `قسم ${stamp}`, sortOrder: 0, isActive: true });
    const units = JSON.stringify([{ barcode: `U${stamp}`, label: "شوال", factor: 0.5, price: 1.1, cost: 0.8 }]);
    expect(await db.bulkImportStoreProducts([row({ unitConversions: units })])).toMatchObject({ created: 1, updated: 0 });
    const product = await imported();
    expect(product.categoryId).toBe(categoryId);
    expect(product.stockQuantity).toBe(-31.025);
    expect(product.taxType).toBe("exclusive");
    expect(product.unitConversions).toBe(units);
  });

  it("updates on a second import without erasing units the file does not mention", async () => {
    expect(await db.bulkImportStoreProducts([row({ stockQuantity: 10.5 })])).toMatchObject({ created: 0, updated: 1 });
    const product = await imported();
    expect(product.stockQuantity).toBe(10.5);
    expect(product.unitConversions).toContain("شوال");
  });

  it("deducts weighed quantities exactly and records them", async () => {
    const product = await imported();
    await db.decrementStoreStock([{ productId: product.id, qty: 1.235 }], { referenceType: "pos_sale" });
    expect((await imported()).stockQuantity).toBe(9.265);
    const [movement] = await db.getInventoryMovements({ productId: product.id });
    expect(movement).toMatchObject({ quantity: -1.235, quantityBefore: 10.5, quantityAfter: 9.265 });
  });

  it("sets reorder limits and expiry dates without touching other fields", async () => {
    const before = await imported();
    await db.updateStoreProductStockDetails([{ id: before.id, reorderPoint: 20, expiryDate: "2027-06-06" }]);
    await db.updateStoreProductStockDetails([{ id: before.id, reorderPoint: 25 }]);
    const after = await imported();
    expect(after).toMatchObject({ reorderPoint: 25, expiryDate: "2027-06-06", stockQuantity: before.stockQuantity, price: before.price, isActive: false });
    expect((await db.getLowStockPurchaseSuggestions()).some(item => item.productId === before.id)).toBe(false);
  });

  it("imports reward balances once per customer", async () => {
    const customerId = await db.createCustomer({ name: "عميل منقول", phone: `973${String(stamp).slice(-8)}`, passwordHash: "x" });
    try {
      expect(await importRewardBalances("Test", [{ customerId, points: 731 }])).toEqual({ imported: 1, skipped: 0 });
      expect(await importRewardBalances("Test", [{ customerId, points: 731 }])).toEqual({ imported: 0, skipped: 1 });
      expect((await getCustomerRewards(customerId)).points).toBe(731);
    } finally {
      await db.deleteCustomerById(customerId);
    }
  });

  it("does not expose purchase cost in the public store list", async () => {
    const product = await imported();
    await db.updateStoreProduct(product.id, { isActive: true });
    const listed = (await db.getActiveStoreProducts()).find(item => item.id === product.id)!;
    expect(listed).not.toHaveProperty("costPrice");
    expect(listed.unitConversions).toContain("شوال");
    expect(listed.unitConversions).not.toContain("cost");
  });
});

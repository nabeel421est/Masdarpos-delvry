// اختبارات المتجر الإلكتروني: دوال قاعدة البيانات لأصناف المتجر
import { afterAll, describe, expect, it } from "vitest";
import * as db from "./db";

const createdIds: number[] = [];

afterAll(async () => {
  for (const id of createdIds) {
    try {
      await db.deleteStoreProduct(id);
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

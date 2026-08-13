import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { inventoryTabFromSearch } from "../client/src/pages/AdminInventory";
import { inventoryMenuSections, purchaseInvoicePath, purchasesMenuSections } from "../client/src/components/AdminLayout";

describe("تنقل أقسام المخزون", () => {
  it("يعرض النظرة العامة عند عدم وجود تبويب أو عند تمرير قيمة غير معتمدة", () => {
    expect(inventoryTabFromSearch("")).toBe("overview");
    expect(inventoryTabFromSearch("?tab=unknown")).toBe("overview");
  });

  it("يقبل تبويبات الحركة والتوريد والجرد من روابط القائمة الفرعية", () => {
    expect(inventoryTabFromSearch("?tab=movements")).toBe("movements");
    expect(inventoryTabFromSearch("?tab=purchases")).toBe("purchases");
    expect(inventoryTabFromSearch("?tab=count")).toBe("count");
  });

  it("يحافظ على ترتيب أقسام القائمة الهرمية المرجعية وروابط بيانات الأصناف", () => {
    expect(inventoryMenuSections.map((section) => section.id)).toEqual([
      "products",
      "display-orders",
      "purchase-orders",
      "settlement",
      "stock-count",
      "manufacturing",
    ]);
    expect(inventoryMenuSections[0].children).toHaveLength(7);
    expect(inventoryMenuSections[0].children?.[0].href).toBe("/store");
    expect(inventoryMenuSections[0].children?.[1]).toMatchObject({
      href: "/store?create=1",
      action: "create",
    });
    expect(inventoryMenuSections[4].children?.[0].href).toBe("/inventory?tab=count");
  });

  it("يعرض قائمة المشتريات بالنموذج الهرمي وروابط التوريد والحركات", () => {
    expect(purchaseInvoicePath).toBe("/purchases/new");
    expect(purchasesMenuSections.map((section) => section.id)).toEqual(["purchase-list", "expenses-list"]);
    expect(purchasesMenuSections[0].children.map((item) => item.href)).toEqual([
      "/inventory?tab=purchases",
      "/inventory?tab=movements",
      "/inventory?tab=purchases",
    ]);
    expect(purchasesMenuSections[1].children.map((item) => item.href)).toEqual([
      "/inventory?tab=purchases",
      "/inventory?tab=movements",
      "/inventory?tab=movements",
    ]);
  });

  it("يضع مجموعة المشتريات داخل القائمة الفرعية للمخزون", () => {
    const layoutSource = readFileSync(
      resolve(process.cwd(), "client/src/components/AdminLayout.tsx"),
      "utf8"
    );
    expect(layoutSource).toMatch(
      /inventoryMenuSections\.map\(\(section\)[\s\S]*?border-t border-white\/15[\s\S]*?id="purchases-sub-navigation"/
    );
  });

  it("يبدأ قائمة المشتريات مطوية افتراضياً على الهاتف مع بقاء فتحها اليدوي متاحاً", () => {
    const layoutSource = readFileSync(
      resolve(process.cwd(), "client/src/components/AdminLayout.tsx"),
      "utf8"
    );
    expect(layoutSource).toMatch(
      /const \[purchasesMenuOpen, setPurchasesMenuOpen\][\s\S]*?window\.innerWidth < 768\) return false;[\s\S]*?admin_purchases_menu_open/
    );
    expect(layoutSource).toContain("const togglePurchasesMenu = () => {");
  });
});

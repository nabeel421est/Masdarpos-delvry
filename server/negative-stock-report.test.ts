import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(resolve(root, file), "utf8");

describe("negative stock sales controls", () => {
  it("exposes a protected report with product, employee and timestamp fields", () => {
    const db = read("server/db.ts");
    const storeRouter = read("server/routers/store.ts");
    expect(db).toContain("export async function getNegativeStockSales");
    expect(db).toContain("lt(inventoryMovements.quantityAfter, 0)");
    expect(db).toContain("employeeName: admins.name");
    expect(db).toContain("employeeUsername: admins.username");
    expect(storeRouter).toContain("negativeStockSales: adminSessionProcedure");
  });

  it("shows the credit restriction directly in the POS cart", () => {
    const pos = read("client/src/pages/MasdarPosSale.tsx");
    const report = read("client/src/components/NegativeStockSalesReport.tsx");
    expect(pos).toContain("allowDeferredSale?: boolean");
    expect(pos).toContain("item.allowDeferredSale === false");
    expect(pos).toContain("منع البيع الآجل");
    expect(report).toContain("تقرير مبيعات الرصيد السالب");
    expect(report).toContain("employeeName");
    expect(report).toContain("createdAt");
  });
});

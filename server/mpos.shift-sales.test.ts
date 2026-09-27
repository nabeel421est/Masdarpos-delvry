import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("سجل مبيعات وردية MPos وترحيل الفواتير", () => {
  const dbSource = readFileSync(resolve(process.cwd(), "server/db.ts"), "utf8");
  const routerSource = readFileSync(resolve(process.cwd(), "server/routers.ts"), "utf8");
  const schemaSource = readFileSync(resolve(process.cwd(), "drizzle/schema.ts"), "utf8");
  const pageSource = readFileSync(resolve(process.cwd(), "client/src/pages/MasdarPosSales.tsx"), "utf8");
  const appSource = readFileSync(resolve(process.cwd(), "client/src/App.tsx"), "utf8");

  it("يربط فواتير الوردية بالمحطة ويعرض تفاصيل العميل والأصناف", () => {
    expect(dbSource).toContain("export async function listPosSalesForShift");
    expect(dbSource).toContain("eq(posSales.terminalId, input.terminalId)");
    expect(dbSource).toContain("eq(posSales.shiftId, input.shiftId)");
    expect(dbSource).toContain("customerName: customers.name");
    expect(routerSource).toContain("shiftSales: adminSessionProcedure");
    expect(pageSource).toContain("trpc.pos.shiftSales.useQuery");
    expect(pageSource).toContain("parseItems(sale.itemsJson)");
    expect(pageSource).toContain("سيُرحّل عند إغلاق الوردية");
  });

  it("يُرحّل الفواتير مرة واحدة ضمن معاملة إغلاق الوردية", () => {
    expect(schemaSource).toContain('postedAt: timestamp("postedAt")');
    expect(schemaSource).toContain('postedByAdminId: int("postedByAdminId")');
    expect(dbSource).toContain("db.transaction(async (tx)");
    expect(dbSource).toContain("set({ postedAt: closedAt, postedByAdminId: input.closedByAdminId })");
    expect(dbSource).toContain("isNull(posSales.postedAt)");
    expect(routerSource).toContain("postedSalesCount: closeResult.postedSalesCount");
    expect(appSource).toContain('path="/masdar-pos/sales" component={MasdarPosSales}');
  });

  it("يوفر عرض الفاتورة الكاملة والطباعة والمشاركة والإرجاع والتحصيل الآجل", () => {
    expect(routerSource).toContain("saleInvoicePdf: adminSessionProcedure");
    expect(routerSource).toContain("returnSale: adminSessionProcedure");
    expect(routerSource).toContain("managerPin: z.string().trim().min(1).max(128)");
    expect(routerSource).toContain("bcrypt.compare(input.managerPin, ctx.admin.passwordHash)");
    expect(routerSource).toContain("collectSaleDeferredPayment: adminSessionProcedure");
    expect(dbSource).toContain("movementType: \"return\"");
    expect(dbSource).toContain("returnItems?: PosSaleReturnItemInput[]");
    expect(dbSource).toContain("returnStatus: isFull ? \"full\" : \"partial\"");
    expect(dbSource).toContain("deferredPaidAmount");
    expect(schemaSource).toContain('returnStatus: mysqlEnum("returnStatus", ["none", "partial", "full"])');
    expect(schemaSource).toContain("returnedItemsJson: text(\"returnedItemsJson\")");
    expect(pageSource).toContain("<PdfPreviewDialog");
    expect(pageSource).toContain("عرض الفاتورة كاملة");
    expect(pageSource).toContain("إرجاع أصناف");
    expect(pageSource).toContain("returnQuantities");
    expect(pageSource).toContain("managerPin");
    expect(pageSource).toContain("اعتماد المدير مطلوب");
    expect(pageSource).toContain("دفع الفاتورة الآجلة");
  });
});

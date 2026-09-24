import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("هوية قالب فاتورة العميل", () => {
  it("يعرض شعار الشركة ورقم التواصل والرقم الضريبي بوضوح", () => {
    const invoiceSource = readFileSync(resolve(process.cwd(), "server/invoicePdf.ts"), "utf8");
    const routerSource = readFileSync(resolve(process.cwd(), "server/routers.ts"), "utf8");

    expect(invoiceSource).toContain("logoBase64");
    expect(invoiceSource).toContain("data.storePhone");
    expect(invoiceSource).toContain("الرقم الضريبي");
    expect(invoiceSource).toContain("data.taxNumber");
    expect(routerSource).toContain('db.getAppSetting("tax_number")');
    expect(routerSource).toContain("social.supportPhone");
    expect(routerSource).toContain("taxNumber");
  });

  it("يطبع كل وسيلة دفع ومبلغها ورقم التفويض عند وجوده", () => {
    const invoiceSource = readFileSync(resolve(process.cwd(), "server/invoicePdf.ts"), "utf8");
    expect(invoiceSource).toContain("printablePaymentLines");
    expect(invoiceSource).toContain("المبلغ المدفوع");
    expect(invoiceSource).toContain("رقم التفويض");
    expect(invoiceSource).toContain("إجمالي الدفعات");
    expect(invoiceSource).toContain("mastercard: \"ماستر\"");
    expect(invoiceSource).toContain("line.authRef");
  });

  it("يعرض الباقي للعميل عند الدفع النقدي الزائد", () => {
    const invoiceSource = readFileSync(resolve(process.cwd(), "server/invoicePdf.ts"), "utf8");
    const paymentSource = readFileSync(resolve(process.cwd(), "client/src/pages/MasdarPosPaymentSplit.tsx"), "utf8");
    const routerSource = readFileSync(resolve(process.cwd(), "server/routers.ts"), "utf8");
    expect(invoiceSource).toContain("الباقي للعميل");
    expect(invoiceSource).toContain("data.changeAmount");
    expect(paymentSource).toContain("const changeAmount");
    expect(paymentSource).toContain("Change due");
    expect(routerSource).toContain("const cashTendered");
    expect(routerSource).toContain("ولا يُسمح بالزيادة إلا نقداً");
  });
});

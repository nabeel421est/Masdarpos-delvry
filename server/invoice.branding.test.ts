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

  it("يوحّد Tajawal Bold في ملفات PDF والفواتير الحرارية", () => {
    const invoiceSource = readFileSync(resolve(process.cwd(), "server/invoicePdf.ts"), "utf8");
    const thermalSource = readFileSync(resolve(process.cwd(), "client/src/pages/AdminPOSRegister.tsx"), "utf8");
    const shiftPrintSource = readFileSync(resolve(process.cwd(), "client/src/pages/AdminPOSTerminals.tsx"), "utf8");
    expect(invoiceSource).toContain('TAJAWAL_BOLD_KEY = "Tajawal-Bold_30f4a9a0.ttf"');
    expect(invoiceSource).toContain('font: "Tajawal"');
    expect(thermalSource).toContain("font-family:Tajawal");
    expect(shiftPrintSource).toContain("font-family:Tajawal");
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

  it("يوفر توليداً جماعياً لبطاقات الكوبونات المحددة", () => {
    const invoiceSource = readFileSync(resolve(process.cwd(), "server/invoicePdf.ts"), "utf8");
    const routerSource = readFileSync(resolve(process.cwd(), "server/routers.ts"), "utf8");
    const couponsSource = readFileSync(resolve(process.cwd(), "client/src/components/CouponsManager.tsx"), "utf8");
    expect(invoiceSource).toContain("generateCouponCardsPdf");
    expect(invoiceSource).toContain("pageBreak: \"before\"");
    expect(routerSource).toContain("couponCardsPreview");
    expect(routerSource).toContain("z.array(z.number().int().positive()).min(1).max(100)");
    expect(couponsSource).toContain("couponBulkPrintCards");
    expect(couponsSource).toContain("discount-coupon-cards.pdf");
  });

  it("يمرر ألوان الهوية ونمط التصميم إلى ملف البطاقات", () => {
    const invoiceSource = readFileSync(resolve(process.cwd(), "server/invoicePdf.ts"), "utf8");
    const routerSource = readFileSync(resolve(process.cwd(), "server/routers.ts"), "utf8");
    const couponsSource = readFileSync(resolve(process.cwd(), "client/src/components/CouponsManager.tsx"), "utf8");
    expect(invoiceSource).toContain("CouponCardTheme");
    expect(invoiceSource).toContain("couponCardBackground");
    expect(routerSource).toContain("couponCardThemeSchema");
    expect(routerSource).toContain("theme = input.theme ?? await getCouponCardTheme()");
    expect(couponsSource).toContain("couponCardCustomizeTitle");
    expect(couponsSource).toContain("type=\"color\"");
  });

  it("يوفر أحجام ورق متعددة وتخطيطاً شبكياً للبطاقات الجماعية", () => {
    const invoiceSource = readFileSync(resolve(process.cwd(), "server/invoicePdf.ts"), "utf8");
    const routerSource = readFileSync(resolve(process.cwd(), "server/routers.ts"), "utf8");
    const couponsSource = readFileSync(resolve(process.cwd(), "client/src/components/CouponsManager.tsx"), "utf8");
    expect(invoiceSource).toContain("COUPON_CARD_PAGE_LAYOUTS");
    expect(invoiceSource).toContain("cardsPerPage");
    expect(invoiceSource).toContain("pageLayout: CouponCardPageLayout");
    expect(routerSource).toContain('pageLayout: z.enum(["a4", "letter", "a5", "thermal"])');
    expect(couponsSource).toContain("couponCardPaperA4");
    expect(couponsSource).toContain("pageLayout");
  });

  it("يدعم تخصيص الهوامش والمسافات وخطوط القص", () => {
    const invoiceSource = readFileSync(resolve(process.cwd(), "server/invoicePdf.ts"), "utf8");
    const routerSource = readFileSync(resolve(process.cwd(), "server/routers.ts"), "utf8");
    const couponsSource = readFileSync(resolve(process.cwd(), "client/src/components/CouponsManager.tsx"), "utf8");
    expect(invoiceSource).toContain("pageMarginMm");
    expect(invoiceSource).toContain("cardGapMm");
    expect(invoiceSource).toContain("showCutGuides");
    expect(routerSource).toContain("printSettings");
    expect(couponsSource).toContain("couponCardCardGap");
    expect(couponsSource).toContain("couponCardCutGuides");
  });

  it("يوفر معاينة حية لشبكة البطاقات قبل الطباعة", () => {
    const couponsSource = readFileSync(resolve(process.cwd(), "client/src/components/CouponsManager.tsx"), "utf8");
    const translationsSource = readFileSync(resolve(process.cwd(), "client/src/i18n/translations.ts"), "utf8");
    expect(couponsSource).toContain("couponPagePreviewLayouts");
    expect(couponsSource).toContain("couponPreviewCards");
    expect(couponsSource).toContain("gridTemplateColumns");
    expect(couponsSource).toContain("couponCardLiveLayoutPreview");
    expect(translationsSource).toContain("couponCardLiveLayoutPreviewDescription");
  });
});

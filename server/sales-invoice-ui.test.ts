import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const readSource = (relativePath: string) =>
  readFileSync(fileURLToPath(new URL(`../${relativePath}`, import.meta.url)), "utf8");

describe("هوية واجهات فواتير المبيعات", () => {
  it("يحافظ على عقد شاشة البيع ويطبق حاوية النموذج الجديدة", () => {
    const source = readSource("client/src/pages/MasdarPosSale.tsx");

    expect(source).toContain("mpos-sale-item-header");
    expect(source).toContain("handleProceedToPayment");
    expect(source).toContain("saveCurrentDraft");
    expect(source).toContain("requestInvoiceCancellation");
    expect(source).toContain("sm:rounded-2xl");
    expect(source).toContain("Invoice summary");
  });

  it("يجعل البحث عن الصنف هو الحقل الافتراضي لتسريع إضافة الأصناف", () => {
    const source = readSource("client/src/pages/MasdarPosSale.tsx");

    expect(source).toContain("const focusTimer = window.setTimeout(() => searchInputRef.current?.focus(), 80)");
    expect(source).toContain("autoFocus");
    expect(source).toContain("aria-label={labels.search}");
  });

  it("يضيف الصنف تلقائياً عند اكتمال قراءة الباركود دون Enter", () => {
    const source = readSource("client/src/pages/MasdarPosSale.tsx");

    expect(source).toContain("const exactBarcode = barcodeMatch?.product ?? null;");
    expect(source).toContain("const addTimer = window.setTimeout(() => {");
    expect(source).toContain("addProduct(exactBarcode, selectedUnit");
    expect(source).toContain("window.clearTimeout(addTimer)");
  });

  it("يزيد كمية الصنف المكرر ويستخدم إعداد زمن القراءة والتنبيه", () => {
    const saleSource = readSource("client/src/pages/MasdarPosSale.tsx");
    const settingsSource = readSource("client/src/pages/AdminPOSSettings.tsx");

    expect(saleSource).toContain("Number((item.quantity + quantity).toFixed(3))");
    expect(saleSource).toContain("barcodeScanDelay");
    expect(saleSource).toContain("playBarcodeErrorTone");
    expect(settingsSource).toContain('barcodeScanDelay: "45"');
    expect(settingsSource).toContain("مدة انتظار قراءة الباركود");
    expect(settingsSource).toContain("min={25}");
    expect(settingsSource).toContain('barcodeCameraRepeatDelay: "650"');
    expect(settingsSource).toContain("حساسية تكرار قراءة الكاميرا");
    expect(saleSource).toContain("const settleDelay = barcodeInputRef.current.rapid ? Math.min(barcodeScanDelay, 28) : barcodeScanDelay;");
    expect(saleSource).toContain("barcodeProcessingRef.current");
  });

  it("يربط حساسية تكرار الكاميرا بقراءة MPos المستمرة فقط", () => {
    const saleSource = readSource("client/src/pages/MasdarPosSale.tsx");
    const cameraSource = readSource("client/src/components/BarcodeCameraScanner.tsx");

    expect(saleSource).toContain("barcodeCameraRepeatDelay");
    expect(saleSource).toContain("repeatDelayMs={barcodeCameraRepeatDelay}");
    expect(saleSource).toContain("continuous");
    expect(cameraSource).toContain("repeatDelayMs?: number");
    expect(cameraSource).toContain("Math.min(2000, Math.max(250, Number(repeatDelayMs) || 650))");
  });

  it("يحافظ على باركود الميزان والوحدات البديلة أثناء المسار السريع", () => {
    const source = readSource("client/src/pages/MasdarPosSale.tsx");

    expect(source).toContain("const parseScaleBarcode = (barcode: string): ScaleBarcodeParts | null");
    expect(source).toContain("findScaleBarcodeProduct(normalized)");
    expect(source).toContain("parseUnitConversions(product.unitConversions)");
    expect(source).toContain("selectedUnit: conversion.label");
    expect(source).toContain("quantity: parts.quantity");
  });

  it("يسجل الباركودات غير المسجلة ويعرض وميض نجاح على منطقة الفاتورة", () => {
    const source = readSource("client/src/pages/MasdarPosSale.tsx");
    const styles = readSource("client/src/index.css");

    expect(source).toContain("mpos-unknown-barcodes");
    expect(source).toContain("recordUnknownBarcode");
    expect(source).toContain("unknownBarcodeDialogOpen");
    expect(source).toContain("mpos-barcode-success-flash");
    expect(styles).toContain("@keyframes mpos-barcode-success-flash");
  });

  it("يحافظ على الدفع المقسم والمكافآت ومعاينة الفاتورة داخل التصميم الجديد", () => {
    const source = readSource("client/src/pages/MasdarPosPaymentSplit.tsx");

    expect(source).toContain("completeTransaction");
    expect(source).toContain("paymentLines");
    expect(source).toContain("rewardDiscount");
    expect(source).toContain("PdfPreviewDialog");
    expect(source).toContain("max-w-[720px]");
    expect(source).toContain("Sale invoice payment");
  });

  it("يثبت العميل الجديد قبل إرسال البيع حتى تُحتسب له النقاط التراكمية", () => {
    const paymentSource = readSource("client/src/pages/MasdarPosPaymentSplit.tsx");
    const routerSource = readSource("server/routers.ts");

    expect(paymentSource).toContain("const [selectedCustomerId, setSelectedCustomerId]");
    expect(paymentSource).toContain("setSelectedCustomerId(customer.id)");
    expect(paymentSource).toContain("const customerId = selectedCustomerId ?? context?.customerId");
    expect(routerSource).toContain("if (input.customerId && !customer)");
  });
});

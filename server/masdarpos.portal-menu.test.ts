import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("قائمة بوابة MPos للجوال", () => {
  const portalSource = readFileSync(
    resolve(process.cwd(), "client/src/pages/MasdarPosPortal.tsx"),
    "utf8"
  );
  const translationsSource = readFileSync(
    resolve(process.cwd(), "client/src/i18n/translations.ts"),
    "utf8"
  );
  const routersSource = readFileSync(resolve(process.cwd(), "server/routers.ts"), "utf8");
  const adminWhatsAppSource = readFileSync(resolve(process.cwd(), "client/src/pages/AdminWhatsApp.tsx"), "utf8");

  it("تعرض عناصر القائمة المرجعية كاملة بالعربية والإنجليزية", () => {
    const menuKeys = [
      "posMenuDashboard",
      "posMenuRegister",
      "posMenuProducts",
      "posMenuReimportAll",
      "posMenuReimportRecent",
      "posMenuSales",
      "posMenuReturns",
      "posMenuRegisterReports",
      "posMenuCustomers",
      "posMenuSystemInterface",
      "posMenuFullScreen",
      "posMenuDisplaySettings",
      "posMenuSettings",
      "posMenuRefreshSettings",
      "posMenuImportTemplates",
      "posMenuSyncAll",
      "posMenuLogout",
    ];

    for (const key of menuKeys) {
      expect(portalSource).toContain(`t("${key}")`);
      expect(translationsSource).toContain(`${key}:`);
    }
  });

  it("يربط العناصر المتاحة بمسارات MPos والنظام، ويحافظ على حالات العناصر غير المنفذة", () => {
    expect(portalSource).toContain('navigate("/masdar-pos/cash-drawer")');
    expect(portalSource).not.toContain('navigate("/masdar-pos/register")');
    expect(portalSource).toContain('navigate("/masdar-pos/sales")');
    expect(portalSource).toContain('navigate("/store")');
    expect(portalSource).toContain('navigate("/customers")');
    expect(portalSource).toContain('navigate("/settings")');
    expect(portalSource).toContain('disabled={unavailable}');
    expect(portalSource).toContain('t("posMenuComingSoon")');
  });

  it("يدعم ملء الشاشة وتسجيل الخروج من القائمة ذاتها", () => {
    expect(portalSource).toContain("document.documentElement.requestFullscreen");
    expect(portalSource).toContain("document.exitFullscreen");
    expect(portalSource).toContain("await logout()");
    expect(portalSource).toContain('navigate("/masdar-pos/login")');
  });

  it("يربط شعار MPos بشاشة نقد الصندوق ويعرض بنر شرائح متحركاً دون نص نطاق التشغيل", () => {
    const cashDrawerSource = readFileSync(
      resolve(process.cwd(), "client/src/pages/MasdarPosCashDrawer.tsx"),
      "utf8"
    );
    const appSource = readFileSync(resolve(process.cwd(), "client/src/App.tsx"), "utf8");

    expect(portalSource).toContain('navigate("/masdar-pos/cash-drawer")');
    expect(portalSource).toContain("setActiveSlide");
    expect(portalSource).not.toContain("نطاق تشغيلك:");
    expect(appSource).toContain('path="/masdar-pos/cash-drawer"');
    expect(cashDrawerSource).toContain("trpc.pos.openCashRegister.useMutation");
    expect(cashDrawerSource).toContain('navigate(`/masdar-pos/sale?terminalId=${terminalId}`)');
    expect(cashDrawerSource).toContain('inputMode="decimal"');
  });

  it("يعرض نموذج بيع MPos المستقل المرجعي بعد فتح السجل", () => {
    const saleSource = readFileSync(
      resolve(process.cwd(), "client/src/pages/MasdarPosSale.tsx"),
      "utf8"
    );
    const appSource = readFileSync(resolve(process.cwd(), "client/src/App.tsx"), "utf8");

    expect(appSource).toContain('path="/masdar-pos/sale" component={MasdarPosSale}');
    expect(saleSource).toContain('navigate("/masdar-pos/login")');
    expect(saleSource).toContain('grid h-[34px] shrink-0 grid-cols-3');
    expect(saleSource).toContain('Gauge className');
    expect(saleSource).toContain('grid h-[22px] shrink-0 grid-cols-[27px_1fr]');
    expect(saleSource).toContain('grid h-[17px] shrink-0 grid-cols-[1.65fr_1fr_1fr]');
    expect(saleSource).toContain('كود المنتج / اسم المنتج');
    expect(saleSource).toContain('product: "المنتج"');
    expect(saleSource).toContain('quantity: "الكمية"');
    expect(saleSource).toContain('total: "المجموع"');
    expect(saleSource).toContain('coupon: "كوبون"');
    expect(saleSource).toContain('discount: "الخصم"');
    expect(saleSource).toContain('tax: "النظام الضريبي"');
    expect(saleSource).toContain('delivery: "رسوم التوصيل"');
    expect(saleSource).toContain('hold: "وقف التنفيذ"');
    expect(saleSource).toContain('cancel: "إلغاء"');
    expect(saleSource).toContain('pay: "دفع"');
    expect(saleSource).toContain('bg-[#8ac993]');
    expect(saleSource).toContain('bg-[#e1940d]');
    expect(saleSource).toContain('bg-[#df6693]');
  });

  it("يفتح شاشة وسائل الدفع المرجعية من زر دفع MPos مع بيانات الفاتورة", () => {
    const saleSource = readFileSync(
      resolve(process.cwd(), "client/src/pages/MasdarPosSale.tsx"),
      "utf8"
    );
    const paymentSource = readFileSync(
      resolve(process.cwd(), "client/src/pages/MasdarPosPaymentSplit.tsx"),
      "utf8"
    );
    const appSource = readFileSync(resolve(process.cwd(), "client/src/App.tsx"), "utf8");

    expect(appSource).toContain('path="/masdar-pos/payment" component={MasdarPosPayment}');
    expect(saleSource).toContain("/masdar-pos/payment?terminalId=");
    expect(saleSource).toContain("total=${cartTotal}&items=${cart.length}");
    expect(saleSource).toContain("&cashier=${encodeURIComponent(cashierName)}");
    expect(saleSource).toContain("trpc.pos.terminals.useQuery");
    expect(paymentSource).toContain("دفع فاتورة البيع");
    expect(saleSource).toContain('sessionStorage.setItem("masdarpos-payment-context"');
    expect(saleSource).toContain('sessionStorage.setItem("masdarpos-sale-return"');
    expect(saleSource).toContain('sessionStorage.getItem("masdarpos-sale-return")');
    expect(saleSource).toContain("const proceedToPayment = (customerIdOverride?: number)");
    expect(saleSource).toContain("window.setTimeout(() => proceedToPayment(customer.id), 0)");
    expect(saleSource).toContain("customerId: paymentCustomerId");
    expect(paymentSource).toContain('sessionStorage.getItem("masdarpos-payment-context")');
    expect(paymentSource).toContain("trpc.pos.completeSale.useMutation");
    expect(paymentSource).toContain("تقسيم الدفع على وسائل متعددة");
    expect(paymentSource).toContain("إجمالي المستحق");
    expect(paymentSource).toContain("المبلغ المتبقي");
    expect(paymentSource).toContain("إجمالي المستحق");
    expect(paymentSource).toContain("إتمام العملية");
    expect(paymentSource).toContain("{customerId ? <div className=\"relative mt-3 grid grid-cols-2 gap-2 text-start\">");
    expect(paymentSource).toContain('navigate("/masdar-pos/login")');
    expect(paymentSource).toContain("paymentLines: isDeferred ? [{ method: \"deferred\", amount: total }]");
    expect(paymentSource).toContain('label: "بنفت"');
    expect(paymentSource).toContain('id: "electronic"');
    expect(paymentSource).toContain("toBackendPaymentMethod");
    expect(paymentSource).toContain('method === "electronic" ? "benefit" : method');
    expect(paymentSource).toContain('{isArabic ? "إغلاق" : "Close"}');
    expect(paymentSource).toContain("terminal.canOperate && terminal.hasOpenShift");
    expect(paymentSource).toContain("requestedTerminalId");
    expect(paymentSource).toContain("effectiveTerminalId = currentTerminal?.id ?? (terminalsQuery.isLoading ? requestedTerminalId : 0)");
  });

  it("يعرض فاتورة العميل مباشرة بعد نجاح الدفع مع الطباعة وواتساب", () => {
    const paymentSource = readFileSync(
      resolve(process.cwd(), "client/src/pages/MasdarPosPaymentSplit.tsx"),
      "utf8",
    );

    expect(paymentSource).toContain('import { PdfPreviewDialog } from "@/components/PdfPreviewDialog"');
    expect(paymentSource).toContain("setCompletedInvoice");
    expect(paymentSource).toContain("result.invoiceUrl");
    expect(paymentSource).toContain("printLabel={isArabic ? \"طباعة الفاتورة\" : \"Print invoice\"}");
    expect(paymentSource).toContain("shareLabel={isArabic ? \"إرسال عبر واتساب\" : \"Send via WhatsApp\"}");
    expect(paymentSource).toContain("directShareLabel={isArabic ? \"فتح واتساب مباشرة\" : \"Open WhatsApp directly\"}");
    expect(paymentSource).toContain("messagePreviewTitle={isArabic ? \"معاينة رسالة واتساب\" : \"WhatsApp message preview\"}");
    expect(paymentSource).toContain("messagePreviewEditLabel={isArabic ? \"نص الرسالة قابل للتعديل\" : \"Editable message text\"}");
    expect(paymentSource).toContain("messagePreviewSaveTemplateLabel={isArabic ? \"حفظ كنص افتراضي للفواتير القادمة\" : \"Save as default for future invoices\"}");
    expect(paymentSource).toContain("onWhatsAppSend={logInvoiceWhatsAppSend}");
    expect(paymentSource).toContain("trpc.whatsapp.invoiceSendLog.useMutation");
    expect(routersSource).toContain("invoiceSendLogs: adminSessionProcedure.query");
    expect(routersSource).toContain("createWhatsappInvoiceSendLog");
    expect(paymentSource).toContain("messagePreviewConfirmLabel={isArabic ? \"تأكيد وفتح واتساب\" : \"Confirm and open WhatsApp\"}");
    expect(paymentSource).not.toContain("window.setTimeout(() => navigate(saleUrl), 1100)");
  });

  it("يستخدم نموذج الفاتورة هوية النجاح الحديثة وشارة الحفظ", () => {
    const invoiceSource = readFileSync(resolve(process.cwd(), "client/src/components/PdfPreviewDialog.tsx"), "utf8");
    expect(invoiceSource).toContain("CheckCircle2");
    expect(invoiceSource).toContain("تم الحفظ");
    expect(invoiceSource).toContain("bg-gradient-to-l from-[#164d75]");
    expect(invoiceSource).toContain("invoiceNumber ?");
    expect(invoiceSource).toContain("rounded-xl bg-[#25D366]");
  });

  it("ينفذ إغلاقاً متدرجاً قبل العودة إلى شاشة البيع", () => {
    const invoiceSource = readFileSync(resolve(process.cwd(), "client/src/components/PdfPreviewDialog.tsx"), "utf8");
    const stylesSource = readFileSync(resolve(process.cwd(), "client/src/index.css"), "utf8");
    expect(invoiceSource).toContain("const [closing, setClosing] = useState(false)");
    expect(invoiceSource).toContain("const requestClose = () =>");
    expect(invoiceSource).toContain("window.setTimeout");
    expect(invoiceSource).toContain("invoice-dialog-closing");
    expect(stylesSource).toContain("@keyframes invoice-dialog-close");
    expect(stylesSource).toContain("prefers-reduced-motion: reduce");
  });

  it("يضيف نغمات نجاح خفيفة دون الاعتماد على ملفات صوتية خارجية", () => {
    const paymentSource = readFileSync(resolve(process.cwd(), "client/src/pages/MasdarPosPaymentSplit.tsx"), "utf8");
    expect(paymentSource).toContain("function playMposTone");
    expect(paymentSource).toContain("AudioContext");
    expect(paymentSource).toContain("playMposTone(659.25");
    expect(paymentSource).toContain("playMposTone(783.99");
    expect(paymentSource).toContain("playMposTone(523.25");
    expect(paymentSource).toContain("prefers-reduced-motion");
    expect(paymentSource).toContain("لا ينبغي أن يمنع إتمام البيع");
  });

  it("يتيح البحث والتصفية الزمنية في سجل فواتير واتساب", () => {
    const paymentSource = readFileSync(resolve(process.cwd(), "client/src/pages/MasdarPosPaymentSplit.tsx"), "utf8");
    const stylesSource = readFileSync(resolve(process.cwd(), "client/src/index.css"), "utf8");
    expect(paymentSource).toContain("mpos-payment-loading");
    expect(paymentSource).toContain("mpos-payment-success");
    expect(paymentSource).toContain("setSuccessVisible(true)");
    expect(paymentSource).toContain("Confirming payment");
    expect(paymentSource).toContain("Payment completed");
    expect(stylesSource).toContain("@keyframes mpos-payment-success-in");
    expect(stylesSource).toContain("@keyframes mpos-payment-progress");
    expect(adminWhatsAppSource).toContain("invoiceLogSearch");
    expect(adminWhatsAppSource).toContain("invoiceLogFrom");
    expect(adminWhatsAppSource).toContain("invoiceLogTo");
    expect(adminWhatsAppSource).toContain("filteredInvoiceSendLogs");
    expect(adminWhatsAppSource).toContain('type="date"');
    expect(adminWhatsAppSource).toContain("لا توجد نتائج مطابقة");
  });

  it("يحرس فصل الدفع الإلكتروني المحلي في MPos عن Tap Checkout المستضاف", () => {
    const paymentSource = readFileSync(
      resolve(process.cwd(), "client/src/pages/MasdarPosPaymentSplit.tsx"),
      "utf8"
    );

    expect(paymentSource).toContain('method === "electronic" ? "benefit" : method');
    expect(paymentSource).not.toContain("tapCreateCheckout.useMutation");
    expect(routersSource).toContain("tapCreateCheckout: publicProcedure");
    expect(routersSource).toContain('session.userType !== "customer"');
    expect(routersSource).toContain('order.paymentMethod !== "card"');
  });

  it("يمنع متابعة الدفع عندما تكون فاتورة MPos فارغة", () => {
    const saleSource = readFileSync(
      resolve(process.cwd(), "client/src/pages/MasdarPosSale.tsx"),
      "utf8"
    );

    expect(saleSource).toContain("const handleProceedToPayment");
    expect(saleSource).toContain("if (cart.length === 0)");
    expect(saleSource).toContain("أضف صنفاً واحداً على الأقل قبل الدفع");
    expect(saleSource).toContain("onClick={handleProceedToPayment}");
    expect(saleSource).toContain("disabled={cart.length === 0}");
    expect(saleSource).toContain("cursor-not-allowed bg-[#c1d1c3]");
    expect(saleSource).toContain("searchInputRef.current?.focus()");
  });

  it("يتيح تعديل كمية كل صنف من صف الفاتورة", () => {
    const saleSource = readFileSync(
      resolve(process.cwd(), "client/src/pages/MasdarPosSale.tsx"),
      "utf8"
    );

    expect(saleSource).toContain("const updateProductQuantity");
    expect(saleSource).toContain(".filter((item) => item.quantity > 0)");
    expect(saleSource).toContain("updateProductQuantity(item.id, -1)");
    expect(saleSource).toContain("updateProductQuantity(item.id, 1)");
    expect(saleSource).toContain('aria-label={isArabic ? `إنقاص كمية ${item.name}`');
    expect(saleSource).toContain('aria-label={isArabic ? `زيادة كمية ${item.name}`');
  });

  it("يضيف حركات دخول ونبض وخروج سلسة لأصناف سلة MPos", () => {
    const saleSource = readFileSync(resolve(process.cwd(), "client/src/pages/MasdarPosSale.tsx"), "utf8");
    const stylesSource = readFileSync(resolve(process.cwd(), "client/src/index.css"), "utf8");
    expect(saleSource).toContain("mpos-cart-line-enter");
    expect(saleSource).toContain("mpos-cart-line-exit");
    expect(saleSource).toContain("exitingProductIds");
    expect(stylesSource).toContain("@keyframes mpos-cart-line-enter");
    expect(stylesSource).toContain("@keyframes mpos-cart-line-bump");
    expect(stylesSource).toContain("@keyframes mpos-cart-line-exit");
    expect(stylesSource).toContain("prefers-reduced-motion: reduce");
  });

  it("يدعم بحث MPos باسم المنتج أو باركوده ويضيف النتيجة المختارة إلى الفاتورة", () => {
    const saleSource = readFileSync(
      resolve(process.cwd(), "client/src/pages/MasdarPosSale.tsx"),
      "utf8"
    );

    expect(saleSource).toContain("trpc.store.listAll.useQuery");
    expect(saleSource).toContain("product.barcode?.trim().toLocaleLowerCase() === entered");
    expect(saleSource).toContain("handleSearchKeyDown");
    expect(saleSource).toContain("onKeyDown={handleSearchKeyDown}");
    expect(saleSource).toContain("onClick={() => addProduct(product)}");
    expect(saleSource).toContain("current.find((item) => item.id === product.id)");
    expect(saleSource).toContain("searchInputRef.current?.focus()");
  });

  it("يربط حقل CASH بالعملاء ويقرأ باركود المنتج من كاميرا الهاتف", () => {
    const saleSource = readFileSync(
      resolve(process.cwd(), "client/src/pages/MasdarPosSale.tsx"),
      "utf8"
    );

    expect(saleSource).toContain("trpc.customers.list.useQuery");
    expect(saleSource).toContain("const [selectedCustomerId, setSelectedCustomerId]");
    expect(saleSource).toContain("const customerSearchResults");
    expect(saleSource).toContain("const selectCustomer");
    expect(saleSource).toContain("placeholder={labels.cash}");
    expect(saleSource).toContain("import BarcodeCameraScanner");
    expect(saleSource).toContain("setBarcodeScannerOpen(true)");
    expect(saleSource).toContain("const handleBarcodeDetected");
    expect(saleSource).toContain("item.barcode?.trim().toLocaleLowerCase() === normalizedBarcode");
    expect(saleSource).toContain("function playBarcodeSuccessTone()");
    expect(saleSource).toContain("oscillator.frequency.setValueAtTime(1046.5");
    expect(saleSource).toContain("playBarcodeSuccessTone();");
    expect(saleSource).toContain("<BarcodeCameraScanner");
    expect(saleSource).toContain("onDetected={handleBarcodeDetected}");
    expect(saleSource).toContain("&customerId=${selectedCustomer?.id ?? \"\"}");
  });

  it("يحسب ملخص MPos الخصم والكوبون والضريبة تلقائياً عبر التحقق الخادمي", () => {
    const saleSource = readFileSync(
      resolve(process.cwd(), "client/src/pages/MasdarPosSale.tsx"),
      "utf8"
    );

    expect(saleSource).toContain("trpc.pos.validateCoupon.useMutation");
    expect(saleSource).toContain("validateCouponMutation.mutate({ terminalId: activeTerminalId, couponCode: code, subtotal })");
    expect(saleSource).toContain("const manualDiscount");
    expect(saleSource).toContain("const usableCouponDiscount");
    expect(saleSource).toContain("const taxAmount");
    expect(saleSource).toContain("const cartTotal = round3(taxableAmount + addedTaxAmount)");
    expect(saleSource).toContain('aria-label={isArabic ? "رمز كوبون الخصم"');
    expect(saleSource).toContain('aria-label={isArabic ? "قيمة خصم الفاتورة"');
    expect(saleSource).toContain("إجمالي الضريبة المحسوبة حسب تصنيف كل صنف");
    expect(saleSource).toContain("ضريبة الصنف:");
  });

  it("يعرض تقرير الضرائب التفصيلي حسب الصنف والفئة والمعاملة", () => {
    const taxSource = readFileSync(resolve(process.cwd(), "client/src/pages/AdminTaxes.tsx"), "utf8");
    const dbSource = readFileSync(resolve(process.cwd(), "server/db.ts"), "utf8");
    expect(taxSource).toContain("ProductTaxDetailTable");
    expect(taxSource).toContain("تفاصيل الضريبة حسب الصنف والفئة");
    expect(dbSource).toContain("productDetails: Array.from(detailMap.values())");
  });

  it("يدعم وحدات الصنف وسجل المبيعات ونافذة الكوبون وتسعير الكميات في شاشة البيع", () => {
    const saleSource = readFileSync(
      resolve(process.cwd(), "client/src/pages/MasdarPosSale.tsx"),
      "utf8"
    );

    expect(saleSource).toContain("function getProductUnits");
    expect(saleSource).toContain("availableUnits?: string[] | null");
    expect(saleSource).toContain('aria-label={isArabic ? `وحدة ${item.name}`');
    expect(saleSource).toContain('navigate("/masdar-pos/sales")');
    expect(saleSource).toContain("setCouponDialogOpen(true)");
    expect(saleSource).toContain("<Dialog open={couponDialogOpen}");
    expect(saleSource).toContain('from "@shared/storePricing"');
    expect(saleSource).toContain("function getLinePricing");
    expect(saleSource).toContain("resolveQuantityTierPricing(tiers, baseQuantity, fallbackUnitPrice)");
    expect(saleSource).toContain("getLinePricing(item).total");
    expect(saleSource).toContain("const linePricing = getLinePricing(item)");
  });

  it("يحسب تحويل الوحدة ويبرز الشريحة النشطة ويمنع زيادة الكمية عند النقر على اسم الصنف", () => {
    const saleSource = readFileSync(
      resolve(process.cwd(), "client/src/pages/MasdarPosSale.tsx"),
      "utf8"
    );
    const storeSource = readFileSync(
      resolve(process.cwd(), "client/src/pages/AdminStore.tsx"),
      "utf8"
    );

    expect(saleSource).toContain("function parseUnitConversions");
    expect(saleSource).toContain("function getUnitConversionFactor");
    expect(saleSource).toContain("const baseQuantity = item.quantity * conversionFactor");
    expect(saleSource).toContain("selectedUnitPrice");
    expect(saleSource).toContain("الشريحة السعرية النشطة");
    expect(saleSource).toContain("const removeProduct");
    expect(saleSource).toContain("removeProduct(item.id)");
    expect(saleSource).not.toContain("onClick={() => addProduct(item)}");
    expect(storeSource).toContain("unitConversions");
    expect(storeSource).toContain("معاملات تحويل الوحدات");
  });

  it("يبرز الفرع والمحطة الحاليين في رأس البيع مع معالجة الفرع غير المعيّن", () => {
    const registerSource = readFileSync(
      resolve(process.cwd(), "client/src/pages/AdminPOSRegister.tsx"),
      "utf8"
    );

    expect(registerSource).toContain("trpc.branches.list.useQuery");
    expect(registerSource).toContain('tr("الفرع الحالي", "Current branch")');
    expect(registerSource).toContain('tr("المحطة الحالية", "Current terminal")');
    expect(registerSource).toContain('tr("غير معيّن", "Unassigned")');
    expect(registerSource).toContain("const currentBranchName");
    expect(registerSource).toContain("const currentTerminalName");
    expect(registerSource).toContain("Building2");
    expect(registerSource).toContain("MonitorSmartphone");
  });

  it("يسمي المحطة كاشيراً ويتابع السجل النقدي المفتوح دون طلب رصيد افتتاحي جديد", () => {
    const cashDrawerSource = readFileSync(
      resolve(process.cwd(), "client/src/pages/MasdarPosCashDrawer.tsx"),
      "utf8"
    );

    expect(cashDrawerSource).toContain('const MPOS_TERMINAL_STORAGE_KEY = "masdar-pos-terminal-id"');
    expect(cashDrawerSource).toContain('const MPOS_LEGACY_TERMINAL_STORAGE_KEY = "masdar-pos-cashier-id"');
    expect(cashDrawerSource).toContain('window.localStorage.getItem(MPOS_TERMINAL_STORAGE_KEY)');
    expect(cashDrawerSource).toContain('window.localStorage.getItem(MPOS_LEGACY_TERMINAL_STORAGE_KEY)');
    expect(cashDrawerSource).toContain("trpc.pos.cashRegister.useQuery");
    expect(cashDrawerSource).toContain("const openOperatingTerminal");
    expect(cashDrawerSource).toContain("openOperatingTerminal.id");
    expect(cashDrawerSource).toContain("const hasOpenCashRegister");
    expect(cashDrawerSource).toContain('dir === "rtl" ? "الكاشير" : "Cashier"');
    expect(cashDrawerSource).toContain('navigate(`/masdar-pos/sale?terminalId=${terminalId}`)');

    const routerSource = readFileSync(resolve(process.cwd(), "server/routers.ts"), "utf8");
    expect(routerSource).toContain("hasOpenShift: Boolean(await db.getOpenPosCashRegisterShift(terminal.id))");
    expect(routerSource).toContain("canOperate: !terminal.assignedCashierAdminId");
    expect(routerSource).toContain("Number(candidate.assignedCashierAdminId) !== Number(ctx.admin.id)");
    expect(routerSource).toContain("Number(candidate.branchId) !== Number(ctx.admin.posCashierBranchId)");
  });

  it("يحفظ مسودات MPos ويستعيدها ويؤمن إلغاء الفاتورة برقم سري", () => {
    const saleSource = readFileSync(
      resolve(process.cwd(), "client/src/pages/MasdarPosSale.tsx"),
      "utf8"
    );

    expect(saleSource).toContain("trpc.pos.drafts.useQuery");
    expect(saleSource).toContain("trpc.pos.saveDraft.useMutation");
    expect(saleSource).toContain("trpc.pos.deleteDraft.useMutation");
    expect(saleSource).toContain("const saveDraft");
    expect(saleSource).toContain("const restoreDraft");
    expect(saleSource).toContain("مسودات الفواتير");
    expect(saleSource).toContain("draftsQuery.data?.length");
    expect(saleSource).toContain("trpc.pos.cancelInvoice.useMutation");
    expect(saleSource).toContain("invoiceSnapshot");
    expect(saleSource).toContain("trpc.pos.cancellationAudits.useQuery");
    expect(saleSource).toContain("سجل إلغاءات الفواتير");
    expect(saleSource).toContain("canReviewCancellationAudits");
    expect(saleSource).toContain("تأكيد إلغاء الفاتورة");
    expect(saleSource).toContain("cancellationPin");
  });

  it("يعرض بيانات العميل الموسعة ويحسن تذييل البيع", () => {
    const saleSource = readFileSync(
      resolve(process.cwd(), "client/src/pages/MasdarPosSale.tsx"),
      "utf8"
    );

    expect(saleSource).toContain("deferredBalance");
    expect(saleSource).toContain("rewardPoints");
    expect(saleSource).toContain("رصيد:");
    expect(saleSource).toContain("النقاط:");
    expect(saleSource).toContain("text-[10px] font-semibold tracking-wide text-[#235f8b]");
    expect(saleSource).toContain("font-semibold");
  });

  it("يدعم الدفعات المتعددة والتفويض والآجل والتوصيل في شاشة دفع MPos", () => {
    const paymentSource = readFileSync(
      resolve(process.cwd(), "client/src/pages/MasdarPosPaymentSplit.tsx"),
      "utf8"
    );
    const routerSource = readFileSync(resolve(process.cwd(), "server/routers.ts"), "utf8");
    const invoiceSource = readFileSync(resolve(process.cwd(), "server/invoicePdf.ts"), "utf8");

    expect(paymentSource).toContain("trpc.pos.terminals.useQuery");
    expect(paymentSource).not.toContain("trpc.pos.manageTerminals.useQuery");
    expect(paymentSource).toContain("const currentTerminal");
    expect(paymentSource).toContain("المحطة الحالية");
    expect(paymentSource).toContain("طلبات التوصيل");
    expect(paymentSource).toContain("activeDrivers");
    expect(paymentSource).toContain("driver.isOnline");
    expect(paymentSource).toContain("بيع آجل — قيد على حساب العميل");
    expect(paymentSource).toContain("hasDeferredAccount");
    expect(paymentSource).toContain("deferredCreditLimit");
    expect(paymentSource).toContain("رقم تفويض");
    expect(paymentSource).toContain("تقسيم الدفع على وسائل متعددة");
    expect(paymentSource).toContain("const line = makeLine(remaining)");
    expect(paymentSource).toContain("allocateRemainingToLine");
    expect(paymentSource).toContain("توزيع المبلغ المتبقي تلقائياً");
    expect(paymentSource).toContain("paymentLines.length > 1 && paymentLines[0]?.id !== lineId");
    expect(paymentSource).toContain("paymentLines.map(({ method, amount, authRef })");
    expect(paymentSource).toContain("cardPaymentMethods.has(line.method)");
    expect(routerSource).toContain("paymentLines: z.array");
    expect(routerSource).toContain("paymentLinesJson: JSON.stringify(paymentLines)");
    expect(routerSource).toContain("مجموع الدفعات إجمالي الفاتورة");
    expect(invoiceSource).toContain("paymentLines?: Array");
    expect(invoiceSource).toContain("رقم التفويض:");
    expect(paymentSource).toContain("fulfillmentType");
  });
});


describe("قراءة معاملات شاشة دفع MPos", () => {
  const paymentSource = readFileSync(
    resolve(process.cwd(), "client/src/pages/MasdarPosPaymentSplit.tsx"),
    "utf8"
  );

  it("يستخدم query string المتصفح عند إعادة wouter المسار دون معاملات", () => {
    expect(paymentSource).toContain('location.includes("?")');
    expect(paymentSource).toContain('window.location.search');
    expect(paymentSource).toContain("new URLSearchParams(inlineQuery || browserSearch.slice(1))");
    expect(paymentSource).toContain('search.get("total")');
    expect(paymentSource).toContain('search.get("items")');
  });
});

import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { inventoryTabFromSearch } from "../client/src/pages/AdminInventory";
import {
  adminReferenceMenuSections,
  inventoryMenuSections,
  purchaseInvoicePath,
  purchasesMenuSections,
} from "../client/src/components/AdminLayout";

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

  it("يعرض مجموعة المشتريات كقسم مستقل بعد قائمة المخزون", () => {
    const layoutSource = readFileSync(
      resolve(process.cwd(), "client/src/components/AdminLayout.tsx"),
      "utf8"
    );
    const inventoryBranchIndex = layoutSource.indexOf('if (path === "/inventory") {');
    const purchasesBranchIndex = layoutSource.indexOf("{(isSuperadmin || (allowedPerms ?? []).includes(\"inventory\")) && (");
    expect(inventoryBranchIndex).toBeGreaterThan(-1);
    expect(purchasesBranchIndex).toBeGreaterThan(inventoryBranchIndex);
    expect(layoutSource.slice(inventoryBranchIndex, purchasesBranchIndex)).not.toContain("purchasesMenuSections.map");
  });

  it("يبدأ قائمة المشتريات مطوية افتراضياً على الهاتف مع بقاء فتحها اليدوي متاحاً", () => {
    const layoutSource = readFileSync(
      resolve(process.cwd(), "client/src/components/AdminLayout.tsx"),
      "utf8"
    );
    expect(layoutSource).toMatch(/const \[purchasesMenuOpen, setPurchasesMenuOpen\][\s\S]*?window\.innerWidth >= 768/);
    expect(layoutSource).toContain("const togglePurchasesMenu = useCallback(() => {");
  });

  it("يحفظ تفضيل المشتريات ويستعيده قبل الإعداد الافتراضي للهاتف أو سطح المكتب", () => {
    const layoutSource = readFileSync(
      resolve(process.cwd(), "client/src/components/AdminLayout.tsx"),
      "utf8"
    );
    expect(layoutSource).toContain('const PURCHASES_NAV_STORAGE_KEY = "admin-purchases-open"');
    expect(layoutSource).toMatch(
      /const savedPreference = localStorage\.getItem\(PURCHASES_NAV_STORAGE_KEY\)[\s\S]*?if \(savedPreference !== null\) return savedPreference === "1";[\s\S]*?window\.innerWidth >= 768/
    );
    expect(layoutSource).toContain('localStorage.setItem(PURCHASES_NAV_STORAGE_KEY, next ? "1" : "0")');
  });

  it("يعرض شارة مسودات التوريد ويطبق انتقالاً قابلاً للعكس على القوائم", () => {
    const layoutSource = readFileSync(
      resolve(process.cwd(), "client/src/components/AdminLayout.tsx"),
      "utf8"
    );
    expect(layoutSource).toContain("trpc.store.purchaseOrders.list.useQuery");
    expect(layoutSource).toContain('["draft", "sent", "confirmed", "partially_received"].includes(order.status)');
    expect(layoutSource).toContain("openPurchaseOrdersCount > 0");
    expect(layoutSource).toContain("transition-[grid-template-rows,opacity]");
    expect(layoutSource).toContain("motion-reduce:transition-none");
    expect(layoutSource).toContain("transition-transform duration-300 ease-out");
  });

  it("يفتح ويطوي قائمة المخزون بالنقر على عنوانها من دون أيقونة باركود منفصلة", () => {
    const layoutSource = readFileSync(
      resolve(process.cwd(), "client/src/components/AdminLayout.tsx"),
      "utf8"
    );
    const inventoryBranch = layoutSource.slice(
      layoutSource.indexOf('if (path === "/inventory") {'),
      layoutSource.indexOf("inventory-sub-navigation") + "inventory-sub-navigation".length
    );
    expect(inventoryBranch).toContain("onClick={toggleInventoryMenu}");
    expect(inventoryBranch).toContain("aria-expanded={inventoryMenuOpen}");
    expect(inventoryBranch).not.toContain("<Barcode");
    expect(inventoryBranch).not.toContain("Barcode className");
  });

  it("يُبقي قسماً رئيسياً واحداً فقط مفتوحاً ويجعل عناوين المجموعات الداخلية قابلة للطي", () => {
    const layoutSource = readFileSync(
      resolve(process.cwd(), "client/src/components/AdminLayout.tsx"),
      "utf8"
    );
    expect(layoutSource).toContain("if (next) {");
    expect(layoutSource).toContain("closePurchasesMenu();");
    expect(layoutSource).toContain("closeInventoryMenu();");
    expect(layoutSource).toContain("const toggleInventorySection = (sectionId: string) => {");
    expect(layoutSource).toContain("const togglePurchaseSection = (sectionId: string) => {");
    expect(layoutSource).toContain("onClick={() => togglePurchaseSection(section.id)}");
    expect(layoutSource).toContain("aria-expanded={Boolean(openPurchaseSections[section.id])}");
  });

  it("يبقي اختصار Ctrl+Alt+I وظيفياً من دون إظهاره أو اعتراض الكتابة في الحقول", () => {
    const layoutSource = readFileSync(
      resolve(process.cwd(), "client/src/components/AdminLayout.tsx"),
      "utf8"
    );
    expect(layoutSource).toContain('aria-keyshortcuts="Control+Alt+I"');
    expect(layoutSource).toContain('event.ctrlKey && event.altKey && event.code === "KeyI"');
    expect(layoutSource).toContain('target?.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes');
    expect(layoutSource).toContain('t("inventoryShortcutHint")');
    const inventoryBranch = layoutSource.slice(
      layoutSource.indexOf('if (path === "/inventory") {'),
      layoutSource.indexOf("inventory-sub-navigation") + "inventory-sub-navigation".length
    );
    expect(inventoryBranch).not.toContain("<kbd");
  });

  it("يحفظ القسم الرئيسي المفتوح ويستعيده قبل التفضيلات القديمة", () => {
    const layoutSource = readFileSync(
      resolve(process.cwd(), "client/src/components/AdminLayout.tsx"),
      "utf8"
    );
    expect(layoutSource).toContain('const ACTIVE_SIDEBAR_SECTION_STORAGE_KEY = "admin-sidebar-open-section"');
    expect(layoutSource).toContain('localStorage.getItem(ACTIVE_SIDEBAR_SECTION_STORAGE_KEY)');
    expect(layoutSource).toContain('localStorage.setItem(ACTIVE_SIDEBAR_SECTION_STORAGE_KEY, "inventory")');
    expect(layoutSource).toContain('localStorage.setItem(ACTIVE_SIDEBAR_SECTION_STORAGE_KEY, "purchases")');
    expect(layoutSource).toContain('localStorage.removeItem(ACTIVE_SIDEBAR_SECTION_STORAGE_KEY)');
  });

  it("يعرض الأقسام المرجعية كأربعة عشر قسماً مستقلاً بترتيب وفروع ثابتة", () => {
    expect(adminReferenceMenuSections.map((section) => section.id)).toEqual([
      "system-settings",
      "statistical-reports",
      "financial-reports",
      "offers-discounts",
      "templates",
      "sales",
      "users",
      "accounting-system",
      "inventory-transfer",
      "price-quotes",
      "discount-coupons",
      "sales-representatives",
      "point-of-sale",
      "customer-points",
    ]);
    expect(adminReferenceMenuSections.find((section) => section.id === "system-settings")?.children).toHaveLength(17);
    expect(adminReferenceMenuSections.find((section) => section.id === "statistical-reports")?.children).toHaveLength(36);
    expect(adminReferenceMenuSections.find((section) => section.id === "accounting-system")?.children).toHaveLength(26);
    expect(adminReferenceMenuSections.find((section) => section.id === "point-of-sale")?.children).toHaveLength(3);
  });

  it("يطوي الأقسام الجديدة متبادلاً ويحفظ القسم المرجعي المفتوح ويوفر رابط شجرة الحسابات", () => {
    const layoutSource = readFileSync(
      resolve(process.cwd(), "client/src/components/AdminLayout.tsx"),
      "utf8"
    );
    expect(layoutSource).toContain("const toggleReferenceSection = useCallback((sectionId: string) => {");
    expect(layoutSource).toContain("const closeReferenceMenu = useCallback(() => {");
    expect(layoutSource).toContain("setOpenReferenceSectionId(null);");
    expect(layoutSource).toContain("isReferenceSectionId(activeSection)");
    expect(layoutSource).toContain("localStorage.setItem(ACTIVE_SIDEBAR_SECTION_STORAGE_KEY, next)");
    expect(layoutSource).toContain("toast.info(t(\"adminReferenceSectionComingSoon\"))");
    expect(layoutSource).toContain("adminReferenceMenuSections.map((section) => {");
    expect(layoutSource).toContain('adminAccountingChart: "/accounting/chart-of-accounts"');
    expect(layoutSource).toContain("const href = adminReferenceRoutes[labelKey]");
    const appSource = readFileSync(resolve(process.cwd(), "client/src/App.tsx"), "utf8");
    const chartSource = readFileSync(resolve(process.cwd(), "client/src/pages/AdminChartOfAccounts.tsx"), "utf8");
    expect(appSource).toContain('path="/accounting/chart-of-accounts"');
    expect(chartSource).toContain("const CHART_OF_ACCOUNTS");
    expect(chartSource).toContain("هيكل الحسابات");
    expect(chartSource).toContain("رقم الحساب أو اسم الحساب");
    expect(chartSource).toContain("aria-expanded={hasChildren ? isExpanded : undefined}");
  });

  it("يربط صفحات نقاط البيع المستقلة ويحافظ على تبويبات الإعدادات المرجعية", () => {
    const layoutSource = readFileSync(
      resolve(process.cwd(), "client/src/components/AdminLayout.tsx"),
      "utf8"
    );
    const appSource = readFileSync(resolve(process.cwd(), "client/src/App.tsx"), "utf8");
    const salesSource = readFileSync(resolve(process.cwd(), "client/src/pages/AdminPOSSales.tsx"), "utf8");
    const terminalsSource = readFileSync(resolve(process.cwd(), "client/src/pages/AdminPOSTerminals.tsx"), "utf8");
    const registerSource = readFileSync(resolve(process.cwd(), "client/src/pages/AdminPOSRegister.tsx"), "utf8");
    const settingsSource = readFileSync(resolve(process.cwd(), "client/src/pages/AdminPOSSettings.tsx"), "utf8");
    expect(layoutSource).toContain('adminPointOfSaleSales: "/point-of-sale/sales"');
    expect(layoutSource).toContain('adminPointOfSaleTerminals: "/point-of-sale/terminals"');
    expect(layoutSource).toContain('adminPointOfSaleSettings: "/point-of-sale/settings"');
    expect(appSource).toContain('path="/point-of-sale/sales"');
    expect(appSource).toContain('path="/point-of-sale/terminals"');
    expect(appSource).toContain('path="/point-of-sale/register"');
    expect(appSource).toContain('path="/point-of-sale/settings"');
    expect(salesSource).toContain("مبيعات نقاط البيع");
    expect(terminalsSource).toContain("فتح السجل النقدي");
    expect(terminalsSource).toContain("الرصيد الافتتاحي");
    expect(terminalsSource).toContain("فتح السجل / بدء الوردية");
    expect(terminalsSource).toContain("updateBalance(balanceNumber + BALANCE_STEP)");
    expect(terminalsSource).toContain("trpc.pos.manageTerminals.useQuery");
    expect(terminalsSource).toContain("trpc.pos.openCashRegister.useMutation");
    expect(terminalsSource).toContain("trpc.pos.closeCashRegister.useMutation");
    expect(terminalsSource).toContain('navigate(`/point-of-sale/register?terminalId=${terminalId}`)');
    expect(terminalsSource).toContain('if (entry.openShift) navigate(`/point-of-sale/register?terminalId=${entry.terminal.id}`)');
    expect(terminalsSource).toContain("إدارة محطات العمل");
    expect(terminalsSource).toContain("سجل ورديات المحطة");
    expect(settingsSource).toContain("الحقول المخصصة للاستلام");
    expect(settingsSource).toContain("إعدادات شاشة العرض");
    expect(settingsSource).toContain("إعدادات العرض");
    expect(settingsSource).toContain("trpc.pos.terminals.useQuery");
    expect(settingsSource).toContain("trpc.pos.settings.useQuery");
    expect(settingsSource).toContain("trpc.pos.saveSettings.useMutation");
    expect(settingsSource).toContain("trpc.pos.settingsAudit.useQuery");
    expect(settingsSource).toContain("سجل تدقيق إعدادات المحطة");
    expect(settingsSource).toContain("حفظ إعدادات المحطة");
    expect(settingsSource).not.toContain('localStorage.setItem("masdar-pos-settings"');
    expect(registerSource).toContain('const routeSearchParams = new URLSearchParams(window.location.search)');
    expect(registerSource).toContain('routeSearchParams.get("terminalId") ?? routeSearchParams.get("terminal")');
    expect(registerSource).toContain('routeSearchParams.get("endShift") === "1"');
    expect(registerSource).toContain("trpc.pos.cashRegister.useQuery");
    expect(registerSource).toContain("gridTemplateColumns: `minmax(0,1fr) 84px ${paymentPanelWidth}px 176px`");
    expect(registerSource).toContain("النقد السريع");
    expect(registerSource).toContain("إجمالي المستحق");
    expect(registerSource).toContain("دفع Shift");
    expect(registerSource).toContain("trpc.customers.list.useQuery");
    expect(registerSource).toContain("trpc.customers.adminCreate.useMutation");
    expect(registerSource).toContain("اسم العميل");
    expect(registerSource).toContain("إضافة عميل جديد");
    expect(registerSource).toContain("product.barcode || product.productCode");
    expect(registerSource).toContain("product.stockQuantity ?? 0");
    expect(registerSource).toContain("startPanelResize");
    expect(registerSource).toContain("setSelectedCategoryId");
    expect(registerSource).toContain("listActiveCategories.useQuery");
    expect(registerSource).toContain("setDiscount");
    expect(registerSource).toContain("holdCurrentInvoice");
    expect(registerSource).toContain("restoreHeldInvoice");
    expect(registerSource).toContain("مسودات الفواتير");
    expect(registerSource).toContain("وقف التنفيذ F7");
  });

  it("يفرض ضوابط العميل والحساب الآجل والتحقق السري عند تشغيل نقطة البيع", () => {
    const schemaSource = readFileSync(resolve(process.cwd(), "drizzle/schema.ts"), "utf8");
    const dbSource = readFileSync(resolve(process.cwd(), "server/db.ts"), "utf8");
    const routerSource = readFileSync(resolve(process.cwd(), "server/routers.ts"), "utf8");
    const registerSource = readFileSync(resolve(process.cwd(), "client/src/pages/AdminPOSRegister.tsx"), "utf8");

    expect(schemaSource).toContain('hasDeferredAccount: boolean("hasDeferredAccount").default(false).notNull()');
    expect(schemaSource).toContain('deferredBalance: decimal("deferredBalance", { precision: 10, scale: 3 })');
    expect(dbSource).toContain("hasDeferredAccount: customers.hasDeferredAccount");
    expect(dbSource).toContain("deferredBalance: customers.deferredBalance");
    expect(routerSource).toContain("verifyAdminPin: adminSessionProcedure");
    expect(routerSource).toContain("bcrypt.compare(input.pin, ctx.admin.passwordHash)");
    expect(routerSource).toContain("hasDeferredAccount: z.boolean().optional()");
    expect(routerSource).toContain("updates.deferredBalance = input.deferredBalance.toFixed(3)");
    expect(registerSource).toContain("customerPickerRef");
    expect(registerSource).toContain('document.addEventListener("mousedown", closeMenusOnExternalClick)');
    expect(registerSource).toContain("حساب آجل");
    expect(registerSource).toContain("customer.hasDeferredAccount");
    expect(registerSource).toContain("grid-cols-[80px_minmax(0,1fr)_74px_130px]");
    expect(registerSource).toContain('methodId === "deferred" && !selectedCustomer?.hasDeferredAccount');
    expect(registerSource).toContain('paymentMethod === "deferred" && !selectedCustomer?.hasDeferredAccount');
    expect(registerSource).toContain("trpc.pos.verifyAdminPin.useMutation");
    expect(registerSource).toContain("requestInvoiceCancellation");
  });

  it("يسجل البيع الآجل في حساب العميل ويدعم تنفيذ الفاتورة فورياً أو عبر مندوب", () => {
    const schemaSource = readFileSync(resolve(process.cwd(), "drizzle/schema.ts"), "utf8");
    const dbSource = readFileSync(resolve(process.cwd(), "server/db.ts"), "utf8");
    const routerSource = readFileSync(resolve(process.cwd(), "server/routers.ts"), "utf8");
    const registerSource = readFileSync(resolve(process.cwd(), "client/src/pages/AdminPOSRegister.tsx"), "utf8");

    expect(schemaSource).toContain('export const posSales = mysqlTable("posSales"');
    expect(schemaSource).toContain('paymentMethod: varchar("paymentMethod", { length: 32 }).notNull()');
    expect(schemaSource).toContain('fulfillmentType: mysqlEnum("fulfillmentType", ["instant", "delivery"])');
    expect(dbSource).toContain("export async function createDeferredPosSale");
    expect(dbSource).toContain("db.transaction(async (tx) =>");
    expect(dbSource).toContain("deferredBalance: sql`${customers.deferredBalance} + ${data.deferredAmount}`");
    expect(routerSource).toContain("completeSale: adminSessionProcedure");
    expect(routerSource).toContain('fulfillmentType: z.enum(["instant", "delivery"])');
    expect(routerSource).toContain("await db.createDeferredPosSale");
    expect(routerSource).toContain("await db.createOrder");
    expect(registerSource).toContain("trpc.pos.completeSale.useMutation");
    expect(registerSource).toContain("trpc.drivers.list.useQuery");
    expect(registerSource).toContain("تنفيذ الطلب");
    expect(registerSource).toContain("توصيل طلبات");
    expect(registerSource).toContain("مندوب التوصيل");
    expect(registerSource).toContain("طرق الدفع");
    expect(registerSource).toContain("الباقي للعميل");
    expect(registerSource).toContain("إضافة إلى الحساب الآجل");
  });

  it("يعرض متابعة طلبات التوصيل من نقطة البيع مع العداد والتفاصيل وحالة التسليم", () => {
    const dbSource = readFileSync(resolve(process.cwd(), "server/db.ts"), "utf8");
    const routerSource = readFileSync(resolve(process.cwd(), "server/routers.ts"), "utf8");
    const registerSource = readFileSync(resolve(process.cwd(), "client/src/pages/AdminPOSRegister.tsx"), "utf8");

    expect(dbSource).toContain("export async function listPosDeliveryOrders(terminalId: number)");
    expect(dbSource).toContain('eq(posSales.fulfillmentType, "delivery")');
    expect(dbSource).toContain("assignedAt: orders.acceptedAt");
    expect(routerSource).toContain("deliveryOrders: adminSessionProcedure");
    expect(routerSource).toContain("return db.listPosDeliveryOrders(input.terminalId)");
    expect(routerSource).toContain("await assertAssignedCashierAccess(terminal, ctx.admin.id)");
    expect(registerSource).toContain("trpc.pos.deliveryOrders.useQuery");
    expect(registerSource).toContain("activeDeliveryCount");
    expect(registerSource).toContain("setDeliveryTrackerOpen(true)");
    expect(registerSource).toContain("متابعة طلبات التوصيل");
    expect(registerSource).toContain("تم التسليم");
    expect(registerSource).toContain("Clock3");
    expect(registerSource).toContain("Payment methods");
  });

  it("يدعم متابعة التوصيل المتأخر والتنبيه وإغلاق الوردية من لوحة المفاتيح مع تقرير فوري", () => {
    const registerSource = readFileSync(resolve(process.cwd(), "client/src/pages/AdminPOSRegister.tsx"), "utf8");

    expect(registerSource).toContain("const DELIVERY_LATE_THRESHOLD_MS = 30 * 60 * 1000");
    expect(registerSource).toContain("const [showLateOnly, setShowLateOnly] = useState(false)");
    expect(registerSource).toContain("showLateOnly ? deliveryOrders.filter");
    expect(registerSource).toContain('href={`tel:${order.driverPhone}`}');
    expect(registerSource).toContain("https://wa.me/${String(order.driverPhone).replace");
    expect(registerSource).toContain("AudioContextConstructor");
    expect(registerSource).toContain('event.shiftKey && event.key === "F8"');
    expect(registerSource).toContain("requestShiftClose()");
    expect(registerSource).toContain("printShiftDailyReport");
    expect(registerSource).toContain("shiftDailyReportMutation");
    expect(registerSource).toContain("salesCount");
    expect(registerSource).toContain("cashTotal");
    expect(registerSource).toContain("printThermalReceipt");
    expect(registerSource).toContain('window.open("", "pos-thermal-receipt"');
    expect(registerSource).toContain("pendingThermalReceiptRef");
    expect(registerSource).toContain("مسودات الفواتير الخاصة بهذه المحطة");
    expect(registerSource).toContain("allHeldInvoices.length > 0");
  });

  it("يطبق أسعار عروض الأصناف في نقطة البيع ويعرض المسودات كزر أيقوني", () => {
    const dbSource = readFileSync(resolve(process.cwd(), "server/db.ts"), "utf8");
    const routerSource = readFileSync(resolve(process.cwd(), "server/routers.ts"), "utf8");
    const registerSource = readFileSync(resolve(process.cwd(), "client/src/pages/AdminPOSRegister.tsx"), "utf8");

    expect(registerSource).toContain("function getLinePricing");
    expect(registerSource).toContain('tr("كوبون", "Coupon")');
    expect(registerSource).toContain("Invoice drafts");
    expect(registerSource).toContain("ReceiptText className=\"h-4 w-4\"");
    expect(registerSource).not.toContain('>CASH<');
    expect(routerSource).toContain("const offerActive = Boolean(");
    expect(routerSource).toContain("parseTiers(product.tierPrices)");
    expect(routerSource).toContain("const offerQuantity =\n            !tiers && offerActive");
    expect(routerSource).toContain("await db.incrementSaleSoldCount");
    expect(dbSource).toContain("export async function incrementSaleSoldCount");
  });

  it("يعيد تسعير نقطة البيع بشرائح الكمية من بيانات الصنف ولا يعتمد على الواجهة فقط", () => {
    const routerSource = readFileSync(resolve(process.cwd(), "server/routers.ts"), "utf8");
    const registerSource = readFileSync(resolve(process.cwd(), "client/src/pages/AdminPOSRegister.tsx"), "utf8");

    expect(registerSource).toContain('import { parseTiers, resolveQuantityTierPricing, round3 } from "@shared/storePricing"');
    expect(registerSource).toContain("hasQuantityPricing");
    expect(registerSource).toContain("resolveQuantityTierPricing(tiers, item.quantity, fallbackUnitPrice)");
    expect(registerSource).toContain('tr("الخصم", "Saving")');
    expect(registerSource).toContain("discountAmount");
    expect(routerSource).toContain("parseTiers(product.tierPrices)");
    expect(routerSource).toContain("resolveQuantityTierPricing(\n            tiers,\n            pricingQuantity,");
    expect(routerSource).toContain("pricingType: tierPricing.tier");
    expect(routerSource).toContain("appliedTier: tierPricing.tier");
  });

  it("يفتح نموذج كوبون الخصم المستقل ويعرض النتيجة أو سبب الرفض ويدعم المسح بالكاميرا", () => {
    const schemaSource = readFileSync(resolve(process.cwd(), "drizzle/schema.ts"), "utf8");
    const routerSource = readFileSync(resolve(process.cwd(), "server/routers.ts"), "utf8");
    const registerSource = readFileSync(resolve(process.cwd(), "client/src/pages/AdminPOSRegister.tsx"), "utf8");

    expect(routerSource).toContain("validateCoupon: adminSessionProcedure");
    expect(routerSource).toContain("customerId: z.number().int().positive().optional()");
    expect(routerSource).toContain("customer?.id,");
    expect(routerSource).toContain("input.customerId,\n        input.subtotal");
    expect(routerSource).toContain("if (appliedCoupon) {");
    expect(schemaSource).toContain('customerId: int("customerId"),');
    expect(registerSource).toContain("trpc.pos.validateCoupon.useMutation");
    expect(registerSource).toContain("const [couponDialogOpen, setCouponDialogOpen] = useState(false)");
    expect(registerSource).toContain("const [appliedCouponCode, setAppliedCouponCode] = useState");
    expect(registerSource).toContain("validateCouponMutation.mutate({ terminalId, couponCode: enteredCouponCode.trim(), subtotal })");
    expect(registerSource).toContain("couponCode: appliedCouponCode || undefined");
    expect(registerSource).toContain("const [couponScannerOpen, setCouponScannerOpen] = useState(false)");
    expect(registerSource).toContain("BarcodeCameraScanner open={couponScannerOpen}");
    expect(registerSource).toContain("handleCouponDetected");
    expect(registerSource).toContain('tr("مسح QR أو الباركود بالكاميرا", "Scan QR or barcode with camera")');
    expect(registerSource).toContain("نسبة الخصم:");
    expect(registerSource).toContain("قيمة الخصم المطبقة على هذه الفاتورة:");
    expect(registerSource).toContain("const [couponRejectionReason, setCouponRejectionReason] = useState");
    expect(registerSource).toContain("setCouponRejectionReason(error.message)");
    expect(registerSource).toContain('tr("تعذر تطبيق الكوبون", "Coupon could not be applied")');
    expect(registerSource).toContain('tr("ادخل كوبون الخصم", "Enter discount coupon")');
    expect(registerSource).toContain('tr("إلغاء الكوبون", "Remove coupon")');
    expect(registerSource).toContain('tr("التحقق من الكوبون Enter", "Verify coupon Enter")');
  });

  it("يعرض تنبيهات الإدارة ويفتح نموذج إضافة الصنف ويتيح تمرير لوحة الدفع", () => {
    const registerSource = readFileSync(resolve(process.cwd(), "client/src/pages/AdminPOSRegister.tsx"), "utf8");

    expect(registerSource).toContain('import { NotificationBell } from "@/components/NotificationBell"');
    expect(registerSource).toContain("<NotificationBell />");
    expect(registerSource).toContain("const [addProductDialogOpen, setAddProductDialogOpen] = useState(false)");
    expect(registerSource).toContain("const createProductMutation = trpc.store.create.useMutation");
    expect(registerSource).toContain("const submitNewProduct = (event: React.FormEvent<HTMLFormElement>)");
    expect(registerSource).toContain("onClick={openAddProductDialog}");
    expect(registerSource).toContain("<Dialog open={addProductDialogOpen}");
    expect(registerSource).toContain("void utils.store.listAll.invalidate()");
    expect(registerSource).toContain('tr("حفظ وإضافة للفاتورة", "Save and add to invoice")');
    expect(registerSource).toContain('tr("إضافة صنف جديد", "Add a new item")');
    expect(registerSource).toContain("max-h-[calc(100vh-36px)] overflow-y-auto");
  });

  it("يحفظ إعدادات نقاط البيع بصورة مستقلة لكل محطة عمل", () => {
    const schemaSource = readFileSync(resolve(process.cwd(), "drizzle/schema.ts"), "utf8");
    const dbSource = readFileSync(resolve(process.cwd(), "server/db.ts"), "utf8");
    const routerSource = readFileSync(resolve(process.cwd(), "server/routers.ts"), "utf8");
    expect(schemaSource).toContain('export const posTerminals = mysqlTable("posTerminals"');
    expect(schemaSource).toContain('export const posTerminalSettings = mysqlTable("posTerminalSettings"');
    expect(schemaSource).toContain('terminalId: int("terminalId").notNull().unique()');
    expect(dbSource).toContain("async function ensureDefaultPosTerminal()");
    expect(dbSource).toContain("export async function listPosTerminals()");
    expect(dbSource).toContain("export async function getPosTerminalSettings(terminalId: number)");
    expect(dbSource).toContain("export async function savePosTerminalSettings(input:");
    expect(dbSource).toContain(".onDuplicateKeyUpdate({");
    expect(routerSource).toContain("const posRouter = router({");
    expect(routerSource).toContain("terminals: adminSessionProcedure.query");
    expect(routerSource).toContain("saveSettings: adminSessionProcedure");
    expect(routerSource).toContain("manageTerminals: adminSessionProcedure.query");
    expect(routerSource).toContain("openCashRegister: adminSessionProcedure");
    expect(routerSource).toContain("closeCashRegister: adminSessionProcedure");
    expect(routerSource).toContain("settingsAudit: adminSessionProcedure");
    expect(routerSource).toContain("terminalId: z.number().int().positive()");
    expect(routerSource).toContain("updatedByAdminId: ctx.admin.id");
    expect(routerSource).toContain("pos: posRouter,");
  });

  it("يوفر تقارير إغلاق الورديات وصلاحيات الكاشير وتنبيهات المحطات المتأخرة", () => {
    const schemaSource = readFileSync(resolve(process.cwd(), "drizzle/schema.ts"), "utf8");
    const dbSource = readFileSync(resolve(process.cwd(), "server/db.ts"), "utf8");
    const routerSource = readFileSync(resolve(process.cwd(), "server/routers.ts"), "utf8");
    const terminalsSource = readFileSync(resolve(process.cwd(), "client/src/pages/AdminPOSTerminals.tsx"), "utf8");

    expect(schemaSource).toContain('assignedCashierAdminId: int("assignedCashierAdminId")');
    expect(schemaSource).toContain('openShiftAlertMinutes: int("openShiftAlertMinutes")');
    expect(dbSource).toContain("export async function getPosCashRegisterShiftCloseout(");
    expect(dbSource).toContain("export async function listOverduePosCashRegisterShifts()");
    expect(routerSource).toContain("async function assertAssignedCashierAccess(");
    expect(routerSource).toContain("cashiers: adminSessionProcedure.query");
    expect(routerSource).toContain("shiftCloseoutReport: adminSessionProcedure");
    expect(routerSource).toContain("overdueCashShifts: adminSessionProcedure.query");
    expect(routerSource).toContain("await assertAssignedCashierAccess(terminal, ctx.admin.id)");
    expect(terminalsSource).toContain("الكاشير المصرح له");
    expect(terminalsSource).toContain("حد تنبيه الوردية المفتوحة");
    expect(terminalsSource).toContain("وردية هذه المحطة متأخرة");
    expect(terminalsSource).toContain("تقرير إغلاق الوردية");
    expect(terminalsSource).toContain("window.print()");
  });

  it("يوفر اعتماداً إدارياً آمناً وتقارير قابلة للتصدير ولوحة حالة آنية لمحطات نقاط البيع", () => {
    const schemaSource = readFileSync(resolve(process.cwd(), "drizzle/schema.ts"), "utf8");
    const dbSource = readFileSync(resolve(process.cwd(), "server/db.ts"), "utf8");
    const routerSource = readFileSync(resolve(process.cwd(), "server/routers.ts"), "utf8");
    const terminalsSource = readFileSync(resolve(process.cwd(), "client/src/pages/AdminPOSTerminals.tsx"), "utf8");

    expect(schemaSource).toContain('approvalStatus: mysqlEnum("approvalStatus", ["not_required", "pending", "approved", "rejected"])');
    expect(schemaSource).toContain('reviewedByAdminId: int("reviewedByAdminId")');
    expect(schemaSource).toContain('reviewedAt: timestamp("reviewedAt")');
    expect(schemaSource).toContain('reviewNote: varchar("reviewNote", { length: 500 })');
    expect(dbSource).toContain("export async function reviewPosCashRegisterShift(input:");
    expect(dbSource).toContain("eq(posCashRegisterShifts.approvalStatus, \"pending\")");
    expect(dbSource).toContain("export async function listPendingPosCashRegisterShiftReviews(");
    expect(dbSource).toContain("export async function getPosTerminalStatusBoard()");
    expect(routerSource).toContain("pendingShiftReviews: adminSessionProcedure");
    expect(routerSource).toContain("reviewShiftCloseout: adminSessionProcedure");
    expect(routerSource).toContain("terminalStatusBoard: adminSessionProcedure.query");
    expect(routerSource).toContain("reviewedByAdminId: ctx.admin.id");
    expect(terminalsSource).toContain("trpc.pos.pendingShiftReviews.useQuery");
    expect(terminalsSource).toContain("trpc.pos.terminalStatusBoard.useQuery");
    expect(terminalsSource).toContain("لوحة حالة محطات العمل");
    expect(terminalsSource).toContain("مركز اعتماد الإغلاقات");
    expect(terminalsSource).toContain("تصدير Excel");
    expect(terminalsSource).toContain("تصدير PDF");
    expect(terminalsSource).toContain("await import(\"xlsx\")");
    expect(terminalsSource).toContain("approvalStatusLabel");
  });

  it("يدعم أرشفة تقارير الورديات وفلترتها وتنبيهات المراجعة وصلاحيات اعتماد الفروع", () => {
    const schemaSource = readFileSync(resolve(process.cwd(), "drizzle/schema.ts"), "utf8");
    const dbSource = readFileSync(resolve(process.cwd(), "server/db.ts"), "utf8");
    const routerSource = readFileSync(resolve(process.cwd(), "server/routers.ts"), "utf8");
    const terminalsSource = readFileSync(resolve(process.cwd(), "client/src/pages/AdminPOSTerminals.tsx"), "utf8");
    const settingsSource = readFileSync(resolve(process.cwd(), "client/src/pages/AdminSettings.tsx"), "utf8");
    const layoutSource = readFileSync(resolve(process.cwd(), "client/src/components/AdminLayout.tsx"), "utf8");

    expect(schemaSource).toContain('isArchived: boolean("isArchived")');
    expect(schemaSource).toContain('archivedAt: timestamp("archivedAt")');
    expect(schemaSource).toContain('posShiftApprovalBranchIds: text("posShiftApprovalBranchIds")');
    expect(dbSource).toContain("export async function listPosCashRegisterShiftArchive(");
    expect(dbSource).toContain("export async function setPosCashRegisterShiftArchived(");
    expect(dbSource).toContain("branchIds?: number[] | null");
    expect(routerSource).toContain("posShiftReviewBranchScope(ctx.admin)");
    expect(routerSource).toContain("pos_shift_review");
    expect(routerSource).toContain("shiftCloseoutArchive: adminSessionProcedure");
    expect(routerSource).toContain("archiveShiftCloseout: adminSessionProcedure");
    expect(terminalsSource).toContain("أرشيف تقارير إغلاق الورديات");
    expect(terminalsSource).toContain("archiveState");
    expect(terminalsSource).toContain("من تاريخ");
    expect(settingsSource).toContain("posShiftApprovalBranchIds");
    expect(settingsSource).toContain("pos_shift_review");
    expect(layoutSource).toContain("trpc.pos.pendingShiftReviews.useQuery");
    expect(layoutSource).toContain("posPendingShiftReviewToast");
    expect(layoutSource).toContain('section.id === "point-of-sale" && pendingShiftReviewCount > 0');
  });

  it("يوحّد هوية رؤوس الأقسام ولوحاتها وعناصرها الفرعية مع نمط المخزون والمشتريات", () => {
    const layoutSource = readFileSync(
      resolve(process.cwd(), "client/src/components/AdminLayout.tsx"),
      "utf8"
    );
    const stylesSource = readFileSync(resolve(process.cwd(), "client/src/index.css"), "utf8");
    expect(layoutSource).toContain("const SIDEBAR_SECTION_HEADER_CLASS");
    expect(layoutSource).toContain("const SIDEBAR_SECTION_PANEL_CLASS");
    expect(layoutSource).toContain("const SIDEBAR_SECTION_CHILD_CLASS");
    expect(layoutSource).toContain('"sidebar-active-surface"');
    expect(stylesSource).toContain(".sidebar-active-surface");
    expect(stylesSource).toContain("color-mix(in srgb, var(--sidebar-active-color");
    expect(layoutSource).toContain("bg-[linear-gradient(180deg,#103a58_0%,#08293f_100%)]");
    expect(layoutSource).toContain("className={SIDEBAR_SECTION_HEADER_CLASS}");
    expect(layoutSource).toContain("className={SIDEBAR_SECTION_CHILD_CLASS}");
    expect(layoutSource).toContain("${SIDEBAR_SECTION_PANEL_CLASS}");
  });

  it("يربط العناصر الرئيسية بسطح النشاط المركزي ويحافظ على شاراتها الموحدة", () => {
    const layoutSource = readFileSync(
      resolve(process.cwd(), "client/src/components/AdminLayout.tsx"),
      "utf8"
    );
    const stylesSource = readFileSync(resolve(process.cwd(), "client/src/index.css"), "utf8");
    const settingsSource = readFileSync(
      resolve(process.cwd(), "client/src/pages/AdminSettings.tsx"),
      "utf8"
    );
    const routersSource = readFileSync(resolve(process.cwd(), "server/routers.ts"), "utf8");
    expect(layoutSource).toContain("const SIDEBAR_PRIMARY_NAV_ITEM_CLASS");
    expect(layoutSource).toContain("const SIDEBAR_PRIMARY_NAV_ACTIVE_CLASS");
    expect(layoutSource).toContain("const SIDEBAR_PRIMARY_NAV_IDLE_CLASS");
    expect(layoutSource).toContain("const SIDEBAR_PURCHASES_HEADER_SURFACE_CLASS");
    expect(layoutSource).toContain("const SIDEBAR_PURCHASES_PANEL_SURFACE_CLASS");
    expect(layoutSource).toContain("SIDEBAR_PRIMARY_NAV_ACTIVE_CLASS =\n  SIDEBAR_PURCHASES_HEADER_SURFACE_CLASS");
    expect(layoutSource).toContain("SIDEBAR_PRIMARY_NAV_IDLE_CLASS =\n  SIDEBAR_PURCHASES_PANEL_SURFACE_CLASS");
    expect(layoutSource).toContain("${SIDEBAR_PRIMARY_NAV_ITEM_CLASS}");
    expect(layoutSource).toContain("SIDEBAR_PRIMARY_NAV_ACTIVE_CLASS");
    expect(layoutSource).toContain("SIDEBAR_PRIMARY_NAV_IDLE_CLASS");
    expect(layoutSource).toContain('path === "/orders" && unreadCount > 0');
    expect(layoutSource).toContain('path === "/delivery-payments" && pendingApprovalsCount > 0');
    expect(layoutSource).toContain("export const SIDEBAR_COUNT_BADGE_CLASS");
    expect(layoutSource).toContain("export const SIDEBAR_WARNING_BADGE_CLASS");
    expect(layoutSource).toContain("function SidebarCounterBadge");
    expect(layoutSource.match(/<SidebarCounterBadge/g)?.length).toBe(4);
    expect(layoutSource).toContain("ACTIVE_SIDEBAR_COLOR_STORAGE_KEY");
    expect(layoutSource).toContain("ACTIVE_SIDEBAR_WARNING_BADGE_COLOR_STORAGE_KEY");
    expect(layoutSource).toContain('variant="warning"');
    expect(layoutSource).toContain("trpc.settings.sidebarIdentity.useQuery()");
    expect(stylesSource).toContain(".sidebar-active-surface");
    expect(stylesSource).toContain(".sidebar-warning-badge");
    expect(stylesSource).toContain("--sidebar-warning-badge-color");
    expect(stylesSource).toContain("--sidebar-active-color");
    expect(settingsSource).toContain("function SidebarIdentitySettingsCard()");
    expect(settingsSource).toContain("sidebarIdentityPreview");
    expect(settingsSource).toContain("SIDEBAR_IDENTITY_PRESETS");
    expect(settingsSource).toContain("sidebarIdentityWarningBadgeColorLabel");
    expect(settingsSource).toContain("trpc.settings.setSidebarIdentity.useMutation");
    expect(routersSource).toContain("sidebarIdentity: adminSessionProcedure.query");
    expect(routersSource).toContain("setSidebarIdentity: adminSessionProcedure");
    expect(routersSource).toContain("admin_sidebar_warning_badge_color");
  });

  it("يعرض وحدة الصنف وشريط تشغيل نقطة البيع مع تحكم إنهاء الوردية", () => {
    const registerSource = readFileSync(
      resolve(process.cwd(), "client/src/pages/AdminPOSRegister.tsx"),
      "utf8"
    );
    const routersSource = readFileSync(resolve(process.cwd(), "server/routers.ts"), "utf8");

    expect(registerSource).toContain('tr("الوحدة", "Unit")');
    expect(registerSource).toContain('item.unitLabel || tr("قطعة", "Piece")');
    expect(registerSource).toContain('navigate("/point-of-sale/terminals")');
    expect(registerSource).toContain('tr("الرئيسية", "Home")');
    expect(registerSource).toContain("<UserRound");
    expect(registerSource).toContain("closeCashRegisterMutation");
    expect(registerSource).toContain('tr("إنهاء الوردية", "End shift")');
    expect(registerSource).toContain("closingBalance");
    expect(routersSource).toContain("closeCashRegister: adminSessionProcedure");
  });

  it("ينشئ سجل يومية الوردية للمراجعة والطباعة وPDF وإرسال واتساب قبل الإغلاق", () => {
    const registerSource = readFileSync(resolve(process.cwd(), "client/src/pages/AdminPOSRegister.tsx"), "utf8");
    const routerSource = readFileSync(resolve(process.cwd(), "server/routers.ts"), "utf8");
    const pdfSource = readFileSync(resolve(process.cwd(), "server/invoicePdf.ts"), "utf8");

    expect(routerSource).toContain("shiftDailyReportPdf: adminSessionProcedure");
    expect(routerSource).toContain("recipientPhone: z");
    expect(routerSource).toContain(".regex(/^\\+?[0-9]{8,15}$/");
    expect(pdfSource).toContain("generateShiftDailyReportPdf");
    expect(registerSource).toContain("shiftDailyReportMutation");
    expect(registerSource).toContain("generateShiftDailyReport");
    expect(registerSource).toContain("printShiftDailyReport");
    expect(registerSource).toContain('tr("تقرير السجل اليومي", "Daily register report")');
    expect(registerSource).toContain("trpc.pos.settings.useQuery");
    expect(registerSource).toContain("reportManagerPhone");
    expect(registerSource).toContain("setReportRecipientPhone(configuredReportManagerPhone)");
    expect(registerSource).toContain("recipientPhone: reportRecipientPhone.trim()");
    expect(registerSource).toContain('tr("واتساب مدير تقارير الوردية لإرسال PDF", "Shift report manager WhatsApp for PDF")');
    expect(registerSource).toContain('tr("إنهاء السجل وإرسال التقرير", "Close register and send report")');
    expect(registerSource).toContain('tr("كوبون", "Coupon")');
  });

  it("يوحد شعار MPos في إيصالات نقطة البيع وتقارير الوردية وأيقونة البوابة الرئيسية", () => {
    const registerSource = readFileSync(resolve(process.cwd(), "client/src/pages/AdminPOSRegister.tsx"), "utf8");
    const pdfSource = readFileSync(resolve(process.cwd(), "server/invoicePdf.ts"), "utf8");
    const manifestSyncSource = readFileSync(resolve(process.cwd(), "client/src/components/ManifestPortalSync.tsx"), "utf8");

    expect(pdfSource).toContain('const MPOS_LOGO_URL = "/manus-storage/mpos-logo_95975785.png"');
    expect(pdfSource).toContain("getMposPrintBranding");
    expect(pdfSource).toContain("makeMposPrintIdentity(mposLogoBase64, mposPrintBranding)");
    expect(pdfSource).toContain('rtl("تقرير السجل اليومي — MPos")');
    expect(registerSource).toContain('class="mpos-logo"');
    expect(registerSource).toContain("trpc.settings.mposPrintBranding.useQuery");
    expect(registerSource).toContain('class="mpos-brand ${logoPosition}"');
    expect(registerSource).toContain('src="/manus-storage/mpos-logo_95975785.png"');
    expect(manifestSyncSource).toContain('masdarpos: "/manus-storage/mpos-app-icon_327710b3.png"');
  });

  it("يوحد مسودات الفواتير الدائمة والمحلية ويطلب تأكيداً قبل حذف المسودة المستعادة", () => {
    const registerSource = readFileSync(resolve(process.cwd(), "client/src/pages/AdminPOSRegister.tsx"), "utf8");

    expect(registerSource).toContain("trpc.pos.drafts.useQuery");
    expect(registerSource).toContain("const persistentHeldInvoices = useMemo<HeldInvoice[]>");
    expect(registerSource).toContain("const allHeldInvoices = useMemo<HeldInvoice[]>(() => {");
    expect(registerSource).toContain("const persistentIds = new Set(persistentHeldInvoices.map((invoice) => invoice.id));");
    expect(registerSource).toContain("[...persistentHeldInvoices, ...heldInvoices.filter((invoice) => !persistentIds.has(invoice.id))]");
    expect(registerSource).toContain("setCart(invoice.cart);");
    expect(registerSource).toContain("setPaymentMethod(invoice.paymentMethod);");
    expect(registerSource).toContain("setSelectedCustomerId(invoice.customerId);");
    expect(registerSource).toContain("setAppliedCouponCode(invoice.couponCode ?? \"\");");
    expect(registerSource).toContain("setAppliedCouponDetails(invoice.couponDetails ?? null);");
    expect(registerSource).toContain("setFulfillmentType(invoice.fulfillmentType ?? \"instant\");");
    expect(registerSource).toContain("const [draftRestoreCandidate, setDraftRestoreCandidate] = useState<HeldInvoice | null>(null);");
    expect(registerSource).toContain("const requestRestoreHeldInvoice = (invoice: HeldInvoice) => {");
    expect(registerSource).toContain("setDraftRestoreCandidate(invoice);");
    expect(registerSource).toContain("<AlertDialog open={Boolean(draftRestoreCandidate)}");
    expect(registerSource).toContain('tr("إبقاء المسودة", "Keep draft")');
    expect(registerSource).toContain('tr("استعادة وحذف المسودة", "Restore and delete draft")');
    expect(registerSource).toContain("onClick={() => requestRestoreHeldInvoice(invoice)}");
    expect(registerSource).toContain("if (persistentHeldInvoices.some((entry) => entry.id === invoice.id)) {");
    expect(registerSource).toContain("deleteDraftMutation.mutate({ id: invoice.id, terminalId });");
  });

  it("يربط لوحة مراقبة الاستجابة بعقد إداري حي ومؤشرات المناديب والطلبات المتأخرة", () => {
    const monitorSource = readFileSync(
      resolve(process.cwd(), "client/src/pages/AdminDeliveryResponseMonitor.tsx"),
      "utf8"
    );
    const layoutSource = readFileSync(
      resolve(process.cwd(), "client/src/components/AdminLayout.tsx"),
      "utf8"
    );
    const appSource = readFileSync(resolve(process.cwd(), "client/src/App.tsx"), "utf8");
    const routersSource = readFileSync(resolve(process.cwd(), "server/routers.ts"), "utf8");
    const dbSource = readFileSync(resolve(process.cwd(), "server/db.ts"), "utf8");
    const schemaSource = readFileSync(resolve(process.cwd(), "drizzle/schema.ts"), "utf8");

    expect(appSource).toContain('path="/delivery-monitor"');
    expect(layoutSource).toContain('{ path: "/delivery-monitor", icon: Gauge, labelKey: "responseMonitoring" }');
    expect(layoutSource).toContain('if (path === "/delivery-monitor") return "supervision"');
    expect(monitorSource).toContain("trpc.orders.responseMonitoring.useQuery");
    expect(monitorSource).toContain("refetchInterval: 5000");
    expect(monitorSource).toContain("data.delayedOrders");
    expect(monitorSource).toContain("branchId");
    expect(monitorSource).toContain("filterOptions.branches");
    expect(monitorSource).toContain("filterOptions.areas");
    expect(monitorSource).toContain("trpc.orders.notifyDelayedDriver.useMutation");
    expect(monitorSource).toContain("trpc.orders.notifyDelayedDriversBulk.useMutation");
    expect(monitorSource).toContain("trpc.orders.delayAlertHistory.useQuery");
    expect(monitorSource).toContain("DEFAULT_DELAY_ALERT_TEMPLATE");
    expect(monitorSource).toContain("تنبيه واتساب جماعي");
    expect(monitorSource).toContain("سجل تتبع تنبيهات واتساب");
    expect(monitorSource).toContain("تنبيه واتساب");
    expect(monitorSource).toContain("Driver performance");
    expect(monitorSource).toContain("Response & Delay Monitor");
    expect(routersSource).toContain("responseMonitoring: adminSessionProcedure\n    .input");
    expect(routersSource).toContain("notifyDelayedDriver: adminSessionProcedure");
    expect(routersSource).toContain("notifyDelayedDriversBulk: adminSessionProcedure");
    expect(routersSource).toContain("delayAlertHistory: adminSessionProcedure");
    expect(routersSource).toContain("driver_delay_alert");
    expect(dbSource).toContain("getDeliveryResponseMonitoring");
    expect(dbSource).toContain("createDriverDelayWhatsAppAlert");
    expect(dbSource).toContain("listDriverDelayWhatsAppAlerts");
    expect(schemaSource).toContain('mysqlTable("driver_delay_whatsapp_alerts"');
    expect(schemaSource).toContain('isBulk: boolean("isBulk")');
    expect(dbSource).toContain("filters?: { branchId?: number; area?: string }");
  });

  it("يدير قوالب تنبيه واتساب ويعيد إرسال المحاولات الفاشلة ويعرض مؤشرات يومية", () => {
    const monitorSource = readFileSync(
      resolve(process.cwd(), "client/src/pages/AdminDeliveryResponseMonitor.tsx"),
      "utf8"
    );
    const routersSource = readFileSync(resolve(process.cwd(), "server/routers.ts"), "utf8");
    const dbSource = readFileSync(resolve(process.cwd(), "server/db.ts"), "utf8");
    const schemaSource = readFileSync(resolve(process.cwd(), "drizzle/schema.ts"), "utf8");

    expect(schemaSource).toContain('mysqlTable("whatsapp_message_templates"');
    expect(schemaSource).toContain('mysqlEnum("category", ["late_delivery", "reminder", "general"])');
    expect(dbSource).toContain("listWhatsappMessageTemplates");
    expect(dbSource).toContain("createWhatsappMessageTemplate");
    expect(dbSource).toContain("updateWhatsappMessageTemplate");
    expect(dbSource).toContain("deleteWhatsappMessageTemplate");
    expect(dbSource).toContain("getDriverDelayWhatsAppAlertById");
    expect(dbSource).toContain("getDailyDriverDelayAlertStats");
    expect(dbSource).toContain("getDailyDriverResponseStats");
    expect(routersSource).toContain("delayAlertTemplates: adminSessionProcedure");
    expect(routersSource).toContain("createDelayAlertTemplate: adminSessionProcedure");
    expect(routersSource).toContain("updateDelayAlertTemplate: adminSessionProcedure");
    expect(routersSource).toContain("deleteDelayAlertTemplate: adminSessionProcedure");
    expect(routersSource).toContain("retryDelayedDriverAlert: adminSessionProcedure");
    expect(routersSource).toContain("delayAlertDailyStats: adminSessionProcedure");
    expect(routersSource).toContain("driverResponseDailyStats: adminSessionProcedure");
    expect(routersSource).toContain("retry_target_unavailable");
    expect(monitorSource).toContain("trpc.orders.delayAlertTemplates.useQuery");
    expect(monitorSource).toContain("trpc.orders.retryDelayedDriverAlert.useMutation");
    expect(monitorSource).toContain("trpc.orders.delayAlertDailyStats.useQuery");
    expect(monitorSource).toContain("trpc.orders.driverResponseDailyStats.useQuery");
    expect(monitorSource).toContain("قوالب تنبيهات واتساب");
    expect(monitorSource).toContain("نجاح تنبيهات واتساب يومياً");
    expect(monitorSource).toContain("متوسط زمن قبول الطلب يومياً");
    expect(monitorSource).toContain("إعادة إرسال");
    expect(monitorSource).toContain("<LineChart");
    expect(monitorSource).toContain("<BarChart");
  });
});

import { useAdminAuth } from "@/hooks/useAdminAuth";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { NotificationBell } from "@/components/NotificationBell";
import { PushToggle } from "@/components/PushToggle";
import SiteFooter from "@/components/SiteFooter";
import { useLanguage } from "@/contexts/LanguageContext";
import { ERP_EXTRA_MENU, ERP_INSTALLMENT_MENU, ERP_INVENTORY_MENU, ERP_PURCHASES_MENU, erpPath, erpPermission, getErpSection } from "@shared/erpSections";
import {
  Archive,
  ArrowRightLeft,
  BarChart3,
  BadgeDollarSign,
  BadgePercent,
  Boxes,
  CircleDollarSign,
  ClipboardList,
  FileText,
  Gauge,
  Landmark,
  LayoutDashboard,
  LogOut,
  Map,
  Menu,
  MessageCircle,
  MonitorSmartphone,
  Package,
  PanelTop,
  Plus,
  ReceiptText,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Smartphone,
  Star,
  Layers3,
  Tag,
  TicketPercent,
  BellRing,
  Bike,
  Truck,
  UserCog,
  Users,
  CalendarClock,
} from "lucide-react";
import { ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { useIsMobile } from "@/hooks/useMobile";
import type { TranslationKey } from "@/i18n/translations";
import { toast } from "sonner";
import { gradientForPath } from "@shared/sectionGradients";
import { PORTAL_ICON_URLS } from "@/components/ManifestPortalSync";
import { AdminCustomerCreateModal } from "@/components/AdminCustomerCreateModal";
import { AdminQuickSearch } from "@/components/AdminQuickSearch";

// نغمة تحذير للطلبات المتأخرة (Web Audio — ثلاث نبضات هابطة)
function playDelayAlertSound() {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    const ctx = new AudioCtx();
    const playTone = (freq: number, start: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = "triangle";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, ctx.currentTime + start);
      gain.gain.exponentialRampToValueAtTime(0.35, ctx.currentTime + start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + duration);
      osc.start(ctx.currentTime + start);
      osc.stop(ctx.currentTime + start + duration);
    };
    // ثلاث نبضات تحذيرية هابطة تتكرر مرتين
    for (let r = 0; r < 2; r++) {
      const base = r * 0.7;
      playTone(988, base, 0.18);
      playTone(784, base + 0.18, 0.18);
      playTone(659, base + 0.36, 0.25);
    }
  } catch {
    // Web Audio غير متاح
  }
}

function soundPrefOn(): boolean {
  try {
    return localStorage.getItem("notification_sound") !== "off";
  } catch {
    return true;
  }
}

// مراقبة الطلبات المتأخرة عبر كامل لوحة الإدارة: toast + صوت لكل طلب متأخر جديد
function useDelayedOrdersAlert(t: (k: TranslationKey) => string, navigate: (p: string) => void) {
  const notifiedIdsRef = useRef<Set<number>>(new Set());
  const isFirstLoadRef = useRef(true);
  const { data: delayedData } = trpc.orders.delayedOrders.useQuery(undefined, {
    refetchInterval: 60000,
    refetchIntervalInBackground: true,
  });

  useEffect(() => {
    if (!delayedData) return;
    const orders = delayedData.orders ?? [];

    if (isFirstLoadRef.current) {
      // أول تحميل: نُنبّه أيضاً عن المتأخرات الموجودة حالياً (مقصود — المشرف فتح اللوحة للتو)
      isFirstLoadRef.current = false;
    }

    const newOnes = orders.filter((o) => !notifiedIdsRef.current.has(o.id));
    if (newOnes.length === 0) return;

    for (const o of newOnes.slice(0, 4)) {
      notifiedIdsRef.current.add(o.id);
      const mins = Math.floor((Date.now() - new Date(o.acceptedAt as any).getTime()) / 60000);
      toast.error(
        t("delayedOrderToast")
          .replace("{order}", o.orderNumber)
          .replace("{minutes}", String(mins)),
        {
          duration: 10000,
          action: {
            label: t("viewOrders"),
            onClick: () => navigate("/orders"),
          },
        }
      );
    }
    for (const o of newOnes.slice(4)) notifiedIdsRef.current.add(o.id);
    if (soundPrefOn()) playDelayAlertSound();
  }, [delayedData, t, navigate]);
}

const navItems: { path: string; icon: typeof LayoutDashboard; labelKey: TranslationKey; superadminOnly?: boolean }[] = [
  { path: "/dashboard", icon: LayoutDashboard, labelKey: "dashboard" },
  { path: "/orders", icon: Package, labelKey: "orders" },
  { path: "/drivers", icon: Truck, labelKey: "drivers" },
  { path: "/customers", icon: Users, labelKey: "customers" },
  { path: "/map", icon: Map, labelKey: "map" },
  { path: "/store", icon: ShoppingBag, labelKey: "storeNav" },
  { path: "/inventory", icon: Boxes, labelKey: "inventoryNav" },
  { path: "/delivery-payments", icon: Bike, labelKey: "deliveryPaymentsNav" },
  { path: "/electronic-payments", icon: CircleDollarSign, labelKey: "electronicPaymentsNav" },
  { path: "/taxes", icon: Landmark, labelKey: "taxesNav" },
  { path: "/rewards", icon: Sparkles, labelKey: "rewardsNav" },
  { path: "/subscriptions", icon: Layers3, labelKey: "subscriptionsNav", superadminOnly: true },
  { path: "/supervision", icon: ShieldCheck, labelKey: "supervision" },
  { path: "/delivery-monitor", icon: Gauge, labelKey: "responseMonitoring" },
  { path: "/stats", icon: BarChart3, labelKey: "stats" },
  { path: "/archive", icon: Archive, labelKey: "ordersArchive" },
  { path: "/push-devices", icon: Smartphone, labelKey: "pushDevices" },
  { path: "/push-logs", icon: BellRing, labelKey: "pushLogsNav" },
  { path: "/whatsapp", icon: MessageCircle, labelKey: "whatsappNav" },
  { path: "/settings", icon: Settings, labelKey: "settings" },
];

// Masdar OS workspace rail: مسارات العمل الرئيسية التي يحتاجها المدير يومياً.
// تبقى القائمة التفصيلية أسفلها حتى لا تتغير الروابط أو الصلاحيات الحالية.
const workspaceItems: { path: string; icon: typeof LayoutDashboard; labelKey: TranslationKey; permission: string }[] = [
  { path: "/dashboard", icon: LayoutDashboard, labelKey: "dashboard", permission: "dashboard" },
  { path: "/orders", icon: Package, labelKey: "orders", permission: "orders" },
  { path: "/masdar-pos", icon: MonitorSmartphone, labelKey: "adminPointOfSaleNav", permission: "point-of-sale" },
  { path: "/inventory", icon: Boxes, labelKey: "inventoryNav", permission: "inventory" },
  { path: "/customers", icon: Users, labelKey: "customers", permission: "customers" },
  { path: "/stats", icon: BarChart3, labelKey: "stats", permission: "stats" },
];

export const inventoryMenuSections: {
  id: string;
  labelKey: TranslationKey;
  children?: { labelKey: TranslationKey; href?: string; action?: "create" }[];
}[] = [
  {
    id: "products",
    labelKey: "inventoryProductsMenu",
    children: [
      { labelKey: "storeAllProductsAction", href: "/store" },
      { labelKey: "storeAddProduct", href: "/store?create=1", action: "create" },
      { labelKey: "inventoryPointOfSaleProducts" },
      { labelKey: "inventoryBundledProducts" },
      { labelKey: "inventoryUnitPricing" },
      { labelKey: "inventoryImportProducts", href: "/inventory?tab=count" },
      { labelKey: "inventoryPrintBarcodes", href: "/barcode-labels" },
    ],
  },
  {
    id: "display-orders",
    labelKey: "inventoryDisplayOrdersMenu",
    children: [{ labelKey: "inventoryMovements", href: "/inventory?tab=movements" }],
  },
  {
    id: "purchase-orders",
    labelKey: "inventoryPurchaseOrdersMenu",
    children: [{ labelKey: "inventoryPurchaseOrders", href: "/inventory?tab=purchases" }],
  },
  {
    id: "settlement",
    labelKey: "inventorySettlementMenu",
    children: [{ labelKey: "inventoryCountAndAdjust", href: "/inventory?tab=count" }],
  },
  {
    id: "stock-count",
    labelKey: "inventoryCountMenu",
    children: [{ labelKey: "inventoryQuickScan", href: "/inventory?tab=count" }],
  },
  { id: "manufacturing", labelKey: "inventoryManufacturingQty" },
];

export const purchaseInvoicePath = "/purchases/new";

const PURCHASES_NAV_STORAGE_KEY = "admin-purchases-open";
const LEGACY_PURCHASES_NAV_STORAGE_KEY = "admin_purchases_menu_open";
const ACTIVE_SIDEBAR_SECTION_STORAGE_KEY = "admin-sidebar-open-section";
export const ACTIVE_SIDEBAR_COLOR_STORAGE_KEY = "admin-sidebar-active-color";
export const DEFAULT_SIDEBAR_ACTIVE_COLOR = "#246b9f";
export const ACTIVE_SIDEBAR_WARNING_BADGE_COLOR_STORAGE_KEY = "admin-sidebar-warning-badge-color";
export const DEFAULT_SIDEBAR_WARNING_BADGE_COLOR = "#f59e0b";
const SIDEBAR_ACTIVE_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

// أسطح ألوان المشتريات هي المصدر الوحيد لهوية كل عناصر التنقل في الإدارة.
// تستعملها الرؤوس القابلة للطي والعناصر الرئيسية حرفياً، لمنع اختلاف الدرجات بينها.
const SIDEBAR_PURCHASES_HEADER_SURFACE_CLASS =
  "sidebar-active-surface";
const SIDEBAR_PURCHASES_PANEL_SURFACE_CLASS =
  "border-b border-sky-300/10 bg-[linear-gradient(180deg,#103a58_0%,#08293f_100%)] text-slate-100/90 hover:brightness-110 hover:text-white hover:shadow-[0_8px_20px_rgba(2,20,36,0.22)]";
const SIDEBAR_SECTION_HEADER_CLASS =
  `relative flex w-full items-center justify-between gap-2 px-5 py-3 transition-[filter,box-shadow,transform] duration-200 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-100/80 motion-reduce:transition-none ${SIDEBAR_PURCHASES_HEADER_SURFACE_CLASS}`;
const SIDEBAR_SECTION_PANEL_CLASS =
  `grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none ${SIDEBAR_PURCHASES_PANEL_SURFACE_CLASS}`;
const SIDEBAR_SECTION_CHILD_CLASS =
  "block w-full border-s-2 border-transparent px-8 py-2 text-start text-[13px] font-medium !text-slate-100/90 transition-[background-color,color,border-color] duration-200 hover:border-s-sky-200/80 hover:bg-white/10 hover:!text-white focus-visible:outline-none focus-visible:bg-white/10 focus-visible:!text-white motion-reduce:transition-none";
// العناصر الرئيسية ترث سطوح المشتريات نفسها دون إعادة تعريف ألوانها.
const SIDEBAR_PRIMARY_NAV_ITEM_CLASS =
  "relative flex w-full items-center gap-3 px-5 py-3 text-sm !text-white transition-[background-color,color,filter,box-shadow,transform] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-100/80 active:scale-[0.99] motion-reduce:transition-none";
const SIDEBAR_PRIMARY_NAV_ACTIVE_CLASS =
  SIDEBAR_PURCHASES_HEADER_SURFACE_CLASS;
const SIDEBAR_PRIMARY_NAV_IDLE_CLASS =
  SIDEBAR_PURCHASES_PANEL_SURFACE_CLASS;
export const SIDEBAR_COUNT_BADGE_CLASS =
  "ms-auto inline-flex min-h-5 min-w-5 items-center justify-center rounded-full border border-amber-100/50 bg-[linear-gradient(135deg,#fde68a_0%,#f59e0b_52%,#d97706_100%)] px-1.5 py-0.5 text-center text-[11px] font-bold leading-none tabular-nums text-slate-950 shadow-[0_2px_7px_rgba(2,20,36,0.34)] ring-1 ring-slate-950/10";
export const SIDEBAR_WARNING_BADGE_CLASS =
  "sidebar-warning-badge ms-auto inline-flex min-h-5 min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-center text-[11px] font-bold leading-none tabular-nums text-slate-950";

function SidebarCounterBadge({
  value,
  label,
  pulse = false,
  variant = "standard",
}: {
  value: number;
  label: string;
  pulse?: boolean;
  variant?: "standard" | "warning";
}) {
  return (
    <Badge
      className={`${variant === "warning" ? SIDEBAR_WARNING_BADGE_CLASS : SIDEBAR_COUNT_BADGE_CLASS} ${pulse ? "animate-pulse" : ""}`}
      aria-label={`${value} ${label}`}
      title={`${value} ${label}`}
    >
      {value}
    </Badge>
  );
}

export const purchasesMenuSections: {
  id: string;
  labelKey: TranslationKey;
  children: { labelKey: TranslationKey; href: string }[];
}[] = [
  {
    id: "purchase-list",
    labelKey: "purchasesListMenu",
    children: [
      { labelKey: "purchasesImportCsv", href: "/inventory?tab=purchases" },
      { labelKey: "purchasesExpenses", href: "/inventory?tab=movements" },
      { labelKey: "purchasesReviewWithoutInvoice", href: "/inventory?tab=purchases" },
    ],
  },
  {
    id: "expenses-list",
    labelKey: "purchasesExpensesListMenu",
    children: [
      { labelKey: "purchasesReceivedQuantities", href: "/inventory?tab=purchases" },
      { labelKey: "purchasesCreditNotes", href: "/inventory?tab=movements" },
      { labelKey: "purchasesDebitNotes", href: "/inventory?tab=movements" },
    ],
  },
];

type AdminReferenceMenuSection = {
  id: string;
  labelKey: TranslationKey;
  icon: typeof LayoutDashboard;
  children: TranslationKey[];
};

// أقسام مستقلة مطابقة لمجموعات الصور المرجعية. تحفظ الفروع كعناصر مستقلة لأن صفحاتها
// لم تُنفّذ بعد، ويظهر تنبيه «قريباً» بدلاً من نقل المستخدم إلى صفحة فارغة.
export const adminReferenceMenuSections: AdminReferenceMenuSection[] = [
  {
    id: "system-settings",
    labelKey: "adminSystemSettingsNav",
    icon: Settings,
    children: [
      "adminSystemSettingsGeneral", "adminSystemSettingsZatca", "adminSystemSettingsCustomerGroups",
      "adminSystemSettingsChangeLogo", "adminSystemSettingsCustomFields", "adminSystemSettingsBulkPrices",
      "adminSystemSettingsCategories", "adminSystemSettingsExpenseCategories", "adminSystemSettingsUnits",
      "adminSystemSettingsBrands", "adminSystemSettingsVariants", "adminSystemSettingsTaxRates",
      "adminSystemSettingsBranches", "adminSystemSettingsGroupInvoices", "adminSystemSettingsEmailTemplates",
      "adminSystemSettingsWhatsapp", "adminSystemSettingsWhatsappTemplates", "adminSystemSettingsSmartlife",
    ],
  },
  {
    id: "statistical-reports",
    labelKey: "adminStatisticalReportsNav",
    icon: BarChart3,
    children: [
      "adminStatsTaxInvoices", "adminStatsDailyPos", "adminStatsBestSellingProducts", "adminStatsSubInventoryChart",
      "adminStatsSlowMovingProducts", "adminStatsOutOfStockAlert", "adminStatsProductSales", "adminStatsProductExpiryAlert",
      "adminStatsInventoryCount", "adminStatsItemSales", "adminStatsRawItemSales", "adminStatsItemPurchases",
      "adminStatsTransferredItemQuantities", "adminStatsInventoryMovement", "adminStatsInventoryTransfer", "adminStatsPurchases",
      "adminStatsDailySales", "adminStatsMonthlySales", "adminStatsCommercialSales", "adminStatsSalesReport",
      "adminStatsTopSales", "adminStatsDriversByPayment", "adminStatsDailyPurchases", "adminStatsMonthlyPurchases",
      "adminStatsPurchaseCount", "adminStatsGroups", "adminStatsCustomers", "adminStatsSuppliers", "adminStatsEmployees",
      "adminStatsInventoryIssueOrders", "adminStatsIssueOrders", "adminStatsInventorySettlements", "adminStatsTransferReceipts",
      "adminStatsGrossProfit", "adminStatsTrees", "adminStatsSecretWarehouseReceipts",
    ],
  },
  {
    id: "financial-reports",
    labelKey: "adminFinancialReportsNav",
    icon: FileText,
    children: [
      "adminFinancialOptionalReports", "adminFinancialCostCenters", "adminFinancialCashLiquidity", "adminFinancialSalesCosts",
      "adminFinancialExpenses", "adminFinancialCustomersSuppliers", "adminFinancialSupplierAging", "adminFinancialPurchaseInvoiceAging",
      "adminFinancialCustomerAging", "adminFinancialSalesInvoiceAging",
    ],
  },
  {
    id: "offers-discounts",
    labelKey: "adminOffersDiscountsNav",
    icon: Tag,
    children: ["adminOffersDiscountsList"],
  },
  {
    id: "templates",
    labelKey: "adminTemplatesNav",
    icon: PanelTop,
    children: ["adminTemplatesList", "adminTemplatesImport"],
  },
  {
    id: "sales",
    labelKey: "adminSalesNav",
    icon: ReceiptText,
    children: [
      "adminSalesList", "adminSalesDebitNotes", "adminSalesCreditNotes", "adminSalesZatca",
      "adminSalesRecurringInvoices", "adminSalesCsvImport", "adminSalesDelivery", "adminSalesGiftCards", "adminSalesAddInvoice",
    ],
  },
  {
    id: "users",
    labelKey: "adminUsersNav",
    icon: UserCog,
    children: ["adminUsersMembers", "adminUsersCashiers", "adminUsersCustomers", "adminUsersSuppliers", "adminUsersLogs"],
  },
  {
    id: "accounting-system",
    labelKey: "adminAccountingSystemNav",
    icon: Landmark,
    children: [
      "adminAccountingChart", "adminAccountingAccounts", "adminAccountingJournalEntries", "adminAccountingAllVouchers",
      "adminAccountingPaymentVouchers", "adminAccountingReceiptVouchers", "adminAccountingTransferVouchers", "adminAccountingItemBalances",
      "adminAccountingCustomerBalances", "adminAccountingSupplierBalances", "adminAccountingTrialBalance", "adminAccountingIncomeStatement",
      "adminAccountingFinancialPosition", "adminAccountingBudgets", "adminAccountingCashFlows", "adminAccountingProfitLossDistribution",
      "adminAccountingAssetDepreciation", "adminAccountingCostCenters", "adminAccountingDetailedCostCenters", "adminAccountingPartnersCapital",
      "adminAccountingChequeBooks", "adminAccountingPaidCheques", "adminAccountingReceivedCheques", "adminAccountingPaymentMethods",
      "adminAccountingCurrencies", "adminAccountingSettings",
    ],
  },
  {
    id: "inventory-transfer",
    labelKey: "adminInventoryTransferNav",
    icon: ArrowRightLeft,
    children: ["adminInventoryTransferList", "adminInventoryTransferCsvImport"],
  },
  {
    id: "price-quotes",
    labelKey: "adminPriceQuotesNav",
    icon: BadgePercent,
    children: ["adminPriceQuotesList"],
  },
  {
    id: "discount-coupons",
    labelKey: "adminDiscountCouponsNav",
    icon: TicketPercent,
    children: ["adminDiscountCouponsList", "adminDiscountCouponsReport"],
  },
  {
    id: "sales-representatives",
    labelKey: "adminSalesRepresentativesNav",
    icon: BadgeDollarSign,
    children: [
      "adminSalesRepresentativesList", "adminSalesRepresentativesCommissions", "adminSalesRepresentativesReport",
      "adminSalesRepresentativesPositions", "adminSalesRepresentativesItemCommissions", "adminSalesRepresentativesCommissionSettings",
    ],
  },
  {
    id: "point-of-sale",
    labelKey: "adminPointOfSaleNav",
    icon: MonitorSmartphone,
    children: ["adminPointOfSaleSales", "adminPointOfSaleTerminals", "adminPointOfSaleSettings"],
  },
  {
    id: "customer-points",
    labelKey: "adminCustomerPointsNav",
    icon: CircleDollarSign,
    children: ["adminCustomerPointsList", "adminCustomerPointsProgram", "adminCustomerPointsReport"],
  },
];

const inventoryErpRoutes: Partial<Record<TranslationKey, string>> = {
  inventoryPointOfSaleProducts: "/store",
  inventoryBundledProducts: erpPath("bundled-products"),
  inventoryUnitPricing: erpPath("unit-prices"),
};

const adminReferenceRoutes: Partial<Record<TranslationKey, string>> = {
  adminAccountingChart: "/accounting/chart-of-accounts",
  adminDiscountCouponsList: "/discount-coupons",
  adminUsersCustomers: "/customers",
  adminPointOfSaleSales: "/point-of-sale/sales",
  adminPointOfSaleTerminals: "/point-of-sale/terminals",
  adminPointOfSaleSettings: "/point-of-sale/settings",
  adminSystemSettingsGeneral: "/erp/settings-general",
  adminSystemSettingsCustomerGroups: "/erp/customer-groups",
  adminSystemSettingsChangeLogo: "/settings",
  adminSystemSettingsCustomFields: "/erp/custom-fields",
  adminSystemSettingsBulkPrices: "/erp/price-groups",
  adminSystemSettingsCategories: "/store",
  adminSystemSettingsExpenseCategories: "/erp/expense-categories",
  adminSystemSettingsUnits: "/erp/units",
  adminSystemSettingsBrands: "/erp/brands",
  adminSystemSettingsVariants: "/erp/variants",
  adminSystemSettingsTaxRates: "/taxes",
  adminSystemSettingsBranches: "/branches",
  adminSystemSettingsEmailTemplates: "/erp/email-templates",
  adminSystemSettingsWhatsapp: "/whatsapp",
  adminSystemSettingsWhatsappTemplates: "/whatsapp",
  adminSystemSettingsSmartlife: "/smartlife",
  adminStatsTaxInvoices: "/taxes",
  adminStatsDailyPos: "/erp/daily-sales",
  adminStatsBestSellingProducts: "/erp/best-sellers",
  adminStatsSubInventoryChart: "/erp/stock-by-category",
  adminStatsSlowMovingProducts: "/erp/stagnant-products",
  adminStatsOutOfStockAlert: "/erp/low-stock",
  adminStatsProductSales: "/erp/product-sales",
  adminStatsProductExpiryAlert: "/erp/expiry-alerts",
  adminStatsInventoryCount: "/erp/stock-count-report",
  adminStatsItemSales: "/erp/product-sales",
  adminStatsRawItemSales: "/erp/raw-materials",
  adminStatsItemPurchases: "/erp/product-purchases",
  adminStatsTransferredItemQuantities: "/erp/transfers-report",
  adminStatsInventoryMovement: "/erp/stock-movements",
  adminStatsInventoryTransfer: "/erp/transfers-report",
  adminStatsPurchases: "/erp/purchases-list",
  adminStatsDailySales: "/erp/daily-sales",
  adminStatsMonthlySales: "/erp/monthly-sales",
  adminStatsCommercialSales: "/erp/sales-list",
  adminStatsSalesReport: "/erp/sales-list",
  adminStatsTopSales: "/erp/best-sellers",
  adminStatsDriversByPayment: "/erp/payments-by-method",
  adminStatsDailyPurchases: "/erp/daily-purchases",
  adminStatsMonthlyPurchases: "/erp/monthly-purchases",
  adminStatsPurchaseCount: "/erp/received-quantities",
  adminStatsGroups: "/erp/category-sales",
  adminStatsCustomers: "/erp/customers-report",
  adminStatsSuppliers: "/erp/suppliers-report",
  adminStatsEmployees: "/erp/staff-report",
  adminStatsInventoryIssueOrders: "/erp/issue-orders-report",
  adminStatsIssueOrders: "/erp/issue-orders-report",
  adminStatsInventorySettlements: "/erp/adjustments-report",
  adminStatsTransferReceipts: "/erp/transfers-report",
  adminStatsGrossProfit: "/erp/gross-profit",
  adminStatsSecretWarehouseReceipts: "/erp/received-quantities",
  adminFinancialOptionalReports: "/stats",
  adminFinancialCostCenters: "/erp/cost-center-details",
  adminFinancialCashLiquidity: "/erp/cash-liquidity",
  adminFinancialSalesCosts: "/erp/sales-costs",
  adminFinancialExpenses: "/erp/expenses-report",
  adminFinancialCustomersSuppliers: "/erp/customers-suppliers",
  adminFinancialSupplierAging: "/erp/supplier-aging",
  adminFinancialPurchaseInvoiceAging: "/erp/purchase-invoice-aging",
  adminFinancialCustomerAging: "/erp/customer-aging",
  adminFinancialSalesInvoiceAging: "/erp/sales-invoice-aging",
  adminOffersDiscountsList: "/erp/offers",
  adminTemplatesList: "/erp/templates",
  adminSalesList: "/point-of-sale/sales",
  adminSalesDebitNotes: "/erp/sales-debit-notes",
  adminSalesCreditNotes: "/erp/sales-credit-notes",
  adminSalesRecurringInvoices: "/erp/recurring-invoices",
  adminSalesDelivery: "/erp/deliveries",
  adminSalesGiftCards: "/erp/gift-cards",
  adminSalesAddInvoice: "/masdar-pos/sale",
  adminUsersMembers: "/settings",
  adminUsersCashiers: "/erp/billers",
  adminUsersSuppliers: "/erp/suppliers",
  adminUsersLogs: "/erp/user-activity",
  adminAccountingAccounts: "/erp/accounts",
  adminAccountingJournalEntries: "/erp/journal-entries",
  adminAccountingAllVouchers: "/erp/all-vouchers",
  adminAccountingPaymentVouchers: "/erp/payment-vouchers",
  adminAccountingReceiptVouchers: "/erp/receipt-vouchers",
  adminAccountingTransferVouchers: "/erp/transfer-vouchers",
  adminAccountingItemBalances: "/erp/item-balances",
  adminAccountingCustomerBalances: "/erp/customer-balances",
  adminAccountingSupplierBalances: "/erp/supplier-balances",
  adminAccountingTrialBalance: "/erp/trial-balance",
  adminAccountingIncomeStatement: "/erp/income-statement",
  adminAccountingFinancialPosition: "/erp/financial-position",
  adminAccountingBudgets: "/erp/budgets",
  adminAccountingCashFlows: "/erp/cash-flow",
  adminAccountingProfitLossDistribution: "/erp/profit-distribution",
  adminAccountingAssetDepreciation: "/erp/assets",
  adminAccountingCostCenters: "/erp/cost-centers",
  adminAccountingDetailedCostCenters: "/erp/cost-center-details",
  adminAccountingPartnersCapital: "/erp/partners",
  adminAccountingChequeBooks: "/erp/cheque-books",
  adminAccountingPaidCheques: "/erp/paid-cheques",
  adminAccountingReceivedCheques: "/erp/received-cheques",
  adminAccountingPaymentMethods: "/erp/payment-methods",
  adminAccountingCurrencies: "/erp/currencies",
  adminAccountingSettings: "/erp/accounting-settings",
  adminInventoryTransferList: "/erp/stock-transfers",
  adminPriceQuotesList: "/erp/quotes",
  adminDiscountCouponsReport: "/erp/coupons-report",
  adminSalesRepresentativesList: "/erp/sales-representatives",
  adminSalesRepresentativesCommissions: "/erp/commissions-report",
  adminSalesRepresentativesReport: "/erp/commissions-report",
  adminSalesRepresentativesPositions: "/erp/representative-locations",
  adminSalesRepresentativesCommissionSettings: "/erp/commission-settings",
  adminCustomerPointsList: "/erp/points-balances",
  adminCustomerPointsProgram: "/rewards",
  adminCustomerPointsReport: "/erp/points-report",
};

const INSTALLMENTS_SECTION_ID = "installments";
const isReferenceSectionId = (value: string | null) =>
  value === INSTALLMENTS_SECTION_ID || adminReferenceMenuSections.some((section) => section.id === value);

// استخراج مفتاح الصلاحية من المسار: /dashboard → dashboard، /archive → archive...
// أجهزة الإشعارات تتبع صلاحية الإعدادات
const pathToPermission = (path: string) => {
  if (path === "/delivery-monitor") return "supervision";
  if (
    path === "/push-devices" ||
    path === "/push-logs" ||
    path === "/whatsapp" ||
    path === "/branches" ||
    path === "/smartlife" ||
    path === "/delivery-payments" ||
    path === "/electronic-payments"
  ) {
    return "settings";
  }
  return path.replace("/", "");
};

export default function AdminLayout({ children }: { children: ReactNode }) {
  const { admin: user, logout } = useAdminAuth();
  const [location, navigate] = useLocation();
  const { t, dir, language } = useLanguage();
  const isMobile = useIsMobile();
  useDelayedOrdersAlert(t, navigate);

  // صلاحيات المستخدم الحالي: superadmin يرى كل الأقسام؛ الموظف يرى المسموح له فقط
  const adminUser = user as ({ role?: string; permissions?: string[] | null } & typeof user) | null;
  const isSuperadmin = adminUser?.role === "superadmin";
  const allowedPerms = isSuperadmin ? null : (adminUser?.permissions ?? []);
  const visibleNavItems = navItems.filter(
    (item) => isSuperadmin || (!item.superadminOnly && (allowedPerms ?? []).includes(pathToPermission(item.path)))
  );

  // روابط أقسام النظام الإداري المضافة، للمسموح للموظف فقط
  const renderErpLinks = (keys: string[] = []) => keys.map((key) => {
    const section = getErpSection(key);
    if (!section || !(isSuperadmin || (allowedPerms ?? []).includes(erpPermission(section)))) return null;
    return (
      <Link key={key} href={erpPath(key)} onClick={() => { if (window.innerWidth < 768) setSidebarOpen(false); }} className={SIDEBAR_SECTION_CHILD_CLASS}>
        {language === "ar" ? section.ar : section.en}
      </Link>
    );
  });

  // حماية الوصول المباشر عبر الرابط لقسم غير مسموح: توجيه لأول قسم مسموح
  useEffect(() => {
    if (!adminUser || isSuperadmin) return;
    const activeItem = navItems.find((item) => item.path === location);
    if (activeItem?.superadminOnly) {
      toast.error(t("noAccessPermission"));
      navigate(visibleNavItems[0]?.path ?? "/");
      return;
    }
    const perm = pathToPermission(location);
    const knownPerms = navItems.map((i) => pathToPermission(i.path));
    if (perm && knownPerms.includes(perm) && !(allowedPerms ?? []).includes(perm)) {
      toast.error(t("noAccessPermission"));
      const first = visibleNavItems[0]?.path;
      navigate(first ?? "/");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location, adminUser]);

  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => {
    try {
      if (typeof window !== "undefined" && window.innerWidth < 768) return false;
      return localStorage.getItem("admin_sidebar_open") !== "0";
    } catch {
      return true;
    }
  });
  const [showCreateCustomer, setShowCreateCustomer] = useState(false);
  const [activeSidebarColor, setActiveSidebarColor] = useState<string>(() => {
    try {
      const savedColor = localStorage.getItem(ACTIVE_SIDEBAR_COLOR_STORAGE_KEY);
      return savedColor && SIDEBAR_ACTIVE_COLOR_PATTERN.test(savedColor)
        ? savedColor
        : DEFAULT_SIDEBAR_ACTIVE_COLOR;
    } catch {
      return DEFAULT_SIDEBAR_ACTIVE_COLOR;
    }
  });
  const [warningBadgeColor, setWarningBadgeColor] = useState<string>(() => {
    try {
      const savedColor = localStorage.getItem(ACTIVE_SIDEBAR_WARNING_BADGE_COLOR_STORAGE_KEY);
      return savedColor && SIDEBAR_ACTIVE_COLOR_PATTERN.test(savedColor)
        ? savedColor
        : DEFAULT_SIDEBAR_WARNING_BADGE_COLOR;
    } catch {
      return DEFAULT_SIDEBAR_WARNING_BADGE_COLOR;
    }
  });
  const [inventoryMenuOpen, setInventoryMenuOpen] = useState<boolean>(() => {
    if (location === "/inventory") return true;
    try {
      const activeSection = localStorage.getItem(ACTIVE_SIDEBAR_SECTION_STORAGE_KEY);
      if (activeSection === "inventory") return true;
      if (activeSection === "purchases" || isReferenceSectionId(activeSection)) return false;
      return localStorage.getItem("admin_inventory_menu_open") === "1";
    } catch {
      return false;
    }
  });
  const [purchasesMenuOpen, setPurchasesMenuOpen] = useState<boolean>(() => {
    try {
      const activeSection = localStorage.getItem(ACTIVE_SIDEBAR_SECTION_STORAGE_KEY);
      if (activeSection === "purchases") return true;
      if (activeSection === "inventory" || isReferenceSectionId(activeSection)) return false;
      // يمنح التفضيل المحفوظ أولوية على الإعداد الافتراضي للهاتف أو سطح المكتب.
      const savedPreference = localStorage.getItem(PURCHASES_NAV_STORAGE_KEY)
        ?? localStorage.getItem(LEGACY_PURCHASES_NAV_STORAGE_KEY);
      if (savedPreference !== null) return savedPreference === "1";
      // في الهاتف نبدأ بقائمة مشتريات مدمجة لتقليل طول الشريط الجانبي، ويمكن فتحها يدوياً.
      return typeof window === "undefined" || window.innerWidth >= 768;
    } catch {
      return typeof window === "undefined" || window.innerWidth >= 768;
    }
  });
  const [openInventorySections, setOpenInventorySections] = useState<Record<string, boolean>>({
    products: true,
  });
  const [openPurchaseSections, setOpenPurchaseSections] = useState<Record<string, boolean>>({
    "purchase-list": true,
  });
  const [openReferenceSectionId, setOpenReferenceSectionId] = useState<string | null>(() => {
    try {
      const activeSection = localStorage.getItem(ACTIVE_SIDEBAR_SECTION_STORAGE_KEY);
      return isReferenceSectionId(activeSection) ? activeSection : null;
    } catch {
      return null;
    }
  });
  const toggleSidebar = () => {
    setSidebarOpen((prev) => {
      const next = !prev;
      try {
        if (!isMobile) localStorage.setItem("admin_sidebar_open", next ? "1" : "0");
      } catch {
        /* ignore */
      }
      return next;
    });
  };
  const closeInventoryMenu = useCallback(() => {
    setInventoryMenuOpen(false);
    try {
      localStorage.setItem("admin_inventory_menu_open", "0");
      if (localStorage.getItem(ACTIVE_SIDEBAR_SECTION_STORAGE_KEY) === "inventory") {
        localStorage.removeItem(ACTIVE_SIDEBAR_SECTION_STORAGE_KEY);
      }
    } catch {
      /* ignore */
    }
  }, []);
  const closePurchasesMenu = useCallback(() => {
    setPurchasesMenuOpen(false);
    try {
      localStorage.setItem(PURCHASES_NAV_STORAGE_KEY, "0");
      if (localStorage.getItem(ACTIVE_SIDEBAR_SECTION_STORAGE_KEY) === "purchases") {
        localStorage.removeItem(ACTIVE_SIDEBAR_SECTION_STORAGE_KEY);
      }
    } catch {
      /* ignore */
    }
  }, []);
  const closeReferenceMenu = useCallback(() => {
    setOpenReferenceSectionId(null);
    try {
      const activeSection = localStorage.getItem(ACTIVE_SIDEBAR_SECTION_STORAGE_KEY);
      if (isReferenceSectionId(activeSection)) {
        localStorage.removeItem(ACTIVE_SIDEBAR_SECTION_STORAGE_KEY);
      }
    } catch {
      /* ignore */
    }
  }, []);
  const toggleInventoryMenu = useCallback(() => {
    setInventoryMenuOpen((previous) => {
      const next = !previous;
      if (next) {
        closePurchasesMenu();
        closeReferenceMenu();
      }
      try {
        localStorage.setItem("admin_inventory_menu_open", next ? "1" : "0");
        if (next) localStorage.setItem(ACTIVE_SIDEBAR_SECTION_STORAGE_KEY, "inventory");
        else localStorage.removeItem(ACTIVE_SIDEBAR_SECTION_STORAGE_KEY);
      } catch {
        /* ignore */
      }
      return next;
    });
  }, [closePurchasesMenu, closeReferenceMenu]);
  const togglePurchasesMenu = useCallback(() => {
    setPurchasesMenuOpen((previous) => {
      const next = !previous;
      if (next) {
        closeInventoryMenu();
        closeReferenceMenu();
      }
      try {
        localStorage.setItem(PURCHASES_NAV_STORAGE_KEY, next ? "1" : "0");
        if (next) localStorage.setItem(ACTIVE_SIDEBAR_SECTION_STORAGE_KEY, "purchases");
        else localStorage.removeItem(ACTIVE_SIDEBAR_SECTION_STORAGE_KEY);
      } catch {
        /* ignore */
      }
      return next;
    });
  }, [closeInventoryMenu, closeReferenceMenu]);
  const toggleReferenceSection = useCallback((sectionId: string) => {
    setOpenReferenceSectionId((previous) => {
      const next = previous === sectionId ? null : sectionId;
      if (next) {
        closeInventoryMenu();
        closePurchasesMenu();
      }
      try {
        if (next) localStorage.setItem(ACTIVE_SIDEBAR_SECTION_STORAGE_KEY, next);
        else localStorage.removeItem(ACTIVE_SIDEBAR_SECTION_STORAGE_KEY);
      } catch {
        /* ignore */
      }
      return next;
    });
  }, [closeInventoryMenu, closePurchasesMenu]);
  const toggleInventorySection = (sectionId: string) => {
    setOpenInventorySections((previous) =>
      Object.fromEntries(
        inventoryMenuSections.map((section) => [
          section.id,
          section.id === sectionId ? !previous[sectionId] : false,
        ])
      )
    );
  };
  const togglePurchaseSection = (sectionId: string) => {
    setOpenPurchaseSections((previous) =>
      Object.fromEntries(
        purchasesMenuSections.map((section) => [
          section.id,
          section.id === sectionId ? !previous[sectionId] : false,
        ])
      )
    );
  };
  useEffect(() => {
    const handleInventoryShortcut = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTyping = target?.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target?.tagName ?? "");
      if (event.defaultPrevented || event.repeat || isTyping) return;
      if (event.ctrlKey && event.altKey && event.code === "KeyI") {
        event.preventDefault();
        toggleInventoryMenu();
      }
    };
    window.addEventListener("keydown", handleInventoryShortcut);
    return () => window.removeEventListener("keydown", handleInventoryShortcut);
  }, [toggleInventoryMenu]);
  const closeSidebarOnMobile = () => {
    if (isMobile) setSidebarOpen(false);
  };
  const { data: notifications } = trpc.notifications.listAdmin.useQuery(undefined, {
    refetchInterval: 15000,
  });
  const unreadCount = notifications?.filter((n) => !n.isRead).length ?? 0;
  // عدد الطلبات المعلّقة بانتظار الموافقة الإدارية — لشارة قسم وسائل النقل والدفع
  const { data: pendingApprovals } = trpc.orders.pendingApprovalsCount.useQuery(undefined, {
    refetchInterval: 15000,
  });
  const pendingApprovalsCount = pendingApprovals?.count ?? 0;
  // تقارير ورديات نقاط البيع المعلّقة تظهر في الشريط الجانبي وتطلق تنبيهاً مرة واحدة لكل تقرير جديد.
  const notifiedPendingShiftReviewIdsRef = useRef<Set<number>>(new Set());
  const { data: pendingShiftReviews = [] } = trpc.pos.pendingShiftReviews.useQuery(undefined, {
    refetchInterval: 15000,
    refetchIntervalInBackground: true,
  });
  const pendingShiftReviewCount = pendingShiftReviews.length;
  useEffect(() => {
    const newReviews = pendingShiftReviews.filter(
      (review) => !notifiedPendingShiftReviewIdsRef.current.has(review.shift.id)
    );
    if (newReviews.length === 0) return;

    newReviews.forEach((review) => notifiedPendingShiftReviewIdsRef.current.add(review.shift.id));
    toast.warning(
      t("posPendingShiftReviewToast").replace("{count}", String(newReviews.length)),
      {
        duration: 10000,
        action: {
          label: t("adminPointOfSaleTerminals"),
          onClick: () => navigate("/point-of-sale/terminals"),
        },
      }
    );
    if (soundPrefOn()) playDelayAlertSound();
  }, [pendingShiftReviews, t, navigate]);
  // شارة المشتريات تعرض مسودات التوريد التي ما زالت بانتظار الاستلام أو الإلغاء.
  const { data: purchaseOrders = [] } = trpc.store.purchaseOrders.list.useQuery(undefined, {
    refetchInterval: 30000,
  });
  const openPurchaseOrdersCount = purchaseOrders.filter((order) => ["draft", "sent", "confirmed", "partially_received"].includes(order.status)).length;
  const { data: sidebarIdentity } = trpc.settings.sidebarIdentity.useQuery();
  useEffect(() => {
    const savedColor = sidebarIdentity?.activeColor;
    const savedWarningColor = sidebarIdentity?.warningBadgeColor;
    if (savedColor && SIDEBAR_ACTIVE_COLOR_PATTERN.test(savedColor)) {
      setActiveSidebarColor(savedColor);
    }
    if (savedWarningColor && SIDEBAR_ACTIVE_COLOR_PATTERN.test(savedWarningColor)) {
      setWarningBadgeColor(savedWarningColor);
    }
    try {
      if (savedColor && SIDEBAR_ACTIVE_COLOR_PATTERN.test(savedColor)) {
        localStorage.setItem(ACTIVE_SIDEBAR_COLOR_STORAGE_KEY, savedColor);
      }
      if (savedWarningColor && SIDEBAR_ACTIVE_COLOR_PATTERN.test(savedWarningColor)) {
        localStorage.setItem(ACTIVE_SIDEBAR_WARNING_BADGE_COLOR_STORAGE_KEY, savedWarningColor);
      }
    } catch {
      /* التخزين المحلي اختياري؛ تظل القيمة المحفوظة في إعدادات النظام هي المرجع */
    }
  }, [sidebarIdentity?.activeColor, sidebarIdentity?.warningBadgeColor]);
  useEffect(() => {
    const syncSidebarIdentity = (event: Event) => {
      const requestedIdentity = (event as CustomEvent<{ activeColor?: string; warningBadgeColor?: string } | string>).detail;
      if (typeof requestedIdentity === "string" && SIDEBAR_ACTIVE_COLOR_PATTERN.test(requestedIdentity)) {
        setActiveSidebarColor(requestedIdentity);
      } else if (requestedIdentity && typeof requestedIdentity === "object") {
        if (requestedIdentity.activeColor && SIDEBAR_ACTIVE_COLOR_PATTERN.test(requestedIdentity.activeColor)) {
          setActiveSidebarColor(requestedIdentity.activeColor);
        }
        if (requestedIdentity.warningBadgeColor && SIDEBAR_ACTIVE_COLOR_PATTERN.test(requestedIdentity.warningBadgeColor)) {
          setWarningBadgeColor(requestedIdentity.warningBadgeColor);
        }
      }
      try {
        const savedColor = localStorage.getItem(ACTIVE_SIDEBAR_COLOR_STORAGE_KEY);
        if (savedColor && SIDEBAR_ACTIVE_COLOR_PATTERN.test(savedColor)) setActiveSidebarColor(savedColor);
        const savedWarningColor = localStorage.getItem(ACTIVE_SIDEBAR_WARNING_BADGE_COLOR_STORAGE_KEY);
        if (savedWarningColor && SIDEBAR_ACTIVE_COLOR_PATTERN.test(savedWarningColor)) setWarningBadgeColor(savedWarningColor);
      } catch {
        /* ignore */
      }
    };
    window.addEventListener("admin-sidebar-identity-change", syncSidebarIdentity);
    return () => window.removeEventListener("admin-sidebar-identity-change", syncSidebarIdentity);
  }, []);
  // تدرّج القسم الحالي — يُوحّد لون الشريط الجانبي النشط وشريط الرأس مع هوية الصفحة
  const activeGradient = gradientForPath(location);
  useEffect(() => {
    if (location === "/inventory") setInventoryMenuOpen(true);
  }, [location]);

  return (
    <div
      data-admin-shell="true"
      className="flex h-screen bg-background overflow-hidden"
      dir={dir}
      style={{
        ["--section-grad" as string]: activeGradient,
        ["--sidebar-active-color" as string]: activeSidebarColor,
        ["--sidebar-warning-badge-color" as string]: warningBadgeColor,
      }}
    >
      {/* Mobile overlay backdrop */}
      {isMobile && sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-40 md:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}
      {/* Sidebar */}
      <aside
        data-admin-sidebar="true"
        className={
          isMobile
            ? `fixed inset-y-0 z-50 bg-sidebar text-sidebar-foreground flex flex-col shadow-xl overflow-hidden transition-transform duration-300 ease-in-out w-64 ${
                dir === "rtl" ? "right-0" : "left-0"
              } ${
                sidebarOpen
                  ? "translate-x-0"
                  : dir === "rtl"
                    ? "translate-x-full"
                    : "-translate-x-full"
              }`
            : `bg-sidebar text-sidebar-foreground flex flex-col shadow-xl overflow-hidden transition-all duration-300 ease-in-out ${
                sidebarOpen ? "w-64" : "w-0"
              }`
        }
      >
        <div className="w-64 flex flex-col h-full">
        {/* Logo */}
        <div className="relative p-6 border-b border-sidebar-border overflow-hidden">
          {/* هالة بتدرّج القسم النشط تمنح رأس الشريط الجانبي هوية متغيّرة بهدوء */}
          <span
            aria-hidden="true"
            className="absolute inset-0 opacity-30 transition-opacity duration-500"
            style={{ backgroundImage: activeGradient }}
          />
          <span
            aria-hidden="true"
            className="absolute -top-10 -end-8 h-28 w-28 rounded-full bg-white/10 blur-2xl"
          />
          <div className="relative flex items-center gap-3">
            <img
              src={PORTAL_ICON_URLS.admin}
              alt="MASDAR"
              className="h-10 w-10 rounded-xl object-cover shadow-lg shadow-blue-900/40"
              draggable={false}
              decoding="async"
            />
            <div>
              <h1 className="font-bold text-sidebar-foreground text-sm">{t("appName")}</h1>
              <p className="text-xs text-sidebar-foreground/60">{t("adminPanel")}</p>
            </div>
          </div>
        </div>

        {/* Navigation — منطقة مستقلة قابلة للسحب مع شريط تمرير ظاهر للقوائم الطويلة */}
        <ScrollArea className="flex-1 min-h-0" dir={dir} type="always">
        <nav className="p-4 space-y-1">
          <div className="mb-4 rounded-2xl border border-sky-200/20 bg-slate-950/15 p-2">
            <div className="px-3 pb-2 text-[10px] font-bold uppercase tracking-[0.18em] text-sky-100/60">
              {t("appName")}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {workspaceItems
                .filter((item) => isSuperadmin || (allowedPerms ?? []).includes(item.permission))
                .map(({ path, icon: Icon, labelKey }) => {
                  const active = location === path;
                  return (
                    <Link key={path} href={path} onClick={closeSidebarOnMobile}>
                      <div className={`flex min-h-10 items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-bold transition-[background-color,color,transform] duration-200 hover:-translate-y-0.5 ${active ? "bg-sky-300 text-slate-950 shadow-lg shadow-sky-950/20" : "text-slate-100/85 hover:bg-white/10 hover:text-white"}`}>
                        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span className="truncate">{t(labelKey)}</span>
                      </div>
                    </Link>
                  );
                })}
            </div>
          </div>
          {visibleNavItems.map(({ path, icon: Icon, labelKey }) => {
            const isActive = location === path;
            if (path === "/inventory") {
              return (
                <div key={path} className="-mx-4 overflow-hidden">
                  <button
                    type="button"
                    onClick={toggleInventoryMenu}
                    aria-expanded={inventoryMenuOpen}
                    aria-controls="inventory-sub-navigation"
                    aria-keyshortcuts="Control+Alt+I"
                    title={t("inventoryShortcutHint")}
                    className={SIDEBAR_SECTION_HEADER_CLASS}
                  >
                      <span className="flex items-center gap-2 font-bold text-sm !text-white">
                      <Icon className="h-5 w-5 shrink-0" />
                      {t(labelKey)}
                    </span>
                  </button>
                  <div
                    id="inventory-sub-navigation"
                    className={`${SIDEBAR_SECTION_PANEL_CLASS} ${inventoryMenuOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
                  >
                    <div className="overflow-hidden">
                      <div className={`py-1 transition-transform duration-300 ease-out motion-reduce:transition-none ${inventoryMenuOpen ? "translate-y-0" : "-translate-y-1"}`}>
                        {inventoryMenuSections.map((section) => {
                          const isSectionOpen = Boolean(openInventorySections[section.id]);
                          const hasChildren = Boolean(section.children?.length);
                          return (
                            <div key={section.id}>
                              <button
                                type="button"
                                onClick={() => hasChildren ? toggleInventorySection(section.id) : navigate(erpPath("manufactured-products"))}
                                aria-expanded={hasChildren ? isSectionOpen : undefined}
                                className="flex w-full items-center justify-between px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/8"
                              >
                                <span>{t(section.labelKey)}</span>
                                {hasChildren ? (
                                  <span className={`text-xl font-bold leading-none transition-transform duration-200 ease-out motion-reduce:transition-none ${isSectionOpen ? "rotate-45" : "rotate-0"}`} aria-hidden="true">+</span>
                                ) : (
                                  <span className="w-5" aria-hidden="true" />
                                )}
                              </button>
                              {hasChildren && (
                                <div className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none ${isSectionOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
                                  <div className="overflow-hidden">
                                    {section.children!.map((item) => (item.href ?? inventoryErpRoutes[item.labelKey]) ? (
                                      <Link key={item.labelKey} href={(item.href ?? inventoryErpRoutes[item.labelKey])!} onClick={closeSidebarOnMobile}>
                                        <div className={`flex items-center gap-2 px-8 py-2 text-[13px] font-medium !text-slate-100/90 transition-colors ${item.action === "create" ? "my-1 mx-3 rounded-lg !bg-white/15 !text-white shadow-sm hover:!bg-white/25" : "hover:bg-white/10 hover:!text-white"}`}>
                                          {item.action === "create" && <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                                          {t(item.labelKey)}
                                        </div>
                                      </Link>
                                    ) : (
                                      <button
                                        key={item.labelKey}
                                        type="button"
                                        onClick={() => toast.info(t("inventorySectionComingSoon"))}
                                        className={SIDEBAR_SECTION_CHILD_CLASS}
                                      >
                                        {t(item.labelKey)}
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                        {renderErpLinks(ERP_INVENTORY_MENU)}
                      </div>
                    </div>
                  </div>
                </div>
              );
            }
            return (
              <Link key={path} href={path} onClick={closeSidebarOnMobile}>
                <div
                  className={`${SIDEBAR_PRIMARY_NAV_ITEM_CLASS} ${
                    isActive
                      ? SIDEBAR_PRIMARY_NAV_ACTIVE_CLASS
                      : SIDEBAR_PRIMARY_NAV_IDLE_CLASS
                  }`}
                >
                  {isActive && (
                    <span className="absolute inset-y-2 start-0 w-1 rounded-full bg-white/70" />
                  )}
                  <Icon className="h-5 w-5 flex-shrink-0" />
                  <span className="font-medium text-sm">{t(labelKey)}</span>
                  {path === "/orders" && unreadCount > 0 && (
                    <SidebarCounterBadge value={unreadCount} label={t("orders")} />
                  )}
                  {path === "/delivery-payments" && pendingApprovalsCount > 0 && (
                    <SidebarCounterBadge
                      value={pendingApprovalsCount}
                      label={t("pendingApprovalsBadgeTitle")}
                      pulse
                      variant="warning"
                    />
                  )}
                </div>
              </Link>
            );
          })}
          {(isSuperadmin || (allowedPerms ?? []).includes("inventory")) && (
            <div className="-mx-4 mt-2 overflow-hidden">
              <button
                type="button"
                onClick={togglePurchasesMenu}
                aria-expanded={purchasesMenuOpen}
                aria-controls="purchases-sub-navigation"
                className={SIDEBAR_SECTION_HEADER_CLASS}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <Star className="h-5 w-5 shrink-0 fill-current opacity-95" aria-hidden="true" />
                  <span className="truncate text-sm font-bold">{t("purchasesMenu")}</span>
                </span>
                {openPurchaseOrdersCount > 0 && (
                  <SidebarCounterBadge
                    value={openPurchaseOrdersCount}
                    label={t("inventoryPurchaseOrders")}
                  />
                )}
              </button>
              <div
                id="purchases-sub-navigation"
                className={`${SIDEBAR_SECTION_PANEL_CLASS} ${purchasesMenuOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
              >
                <div className="overflow-hidden">
                  <div className={`py-1 transition-transform duration-300 ease-out motion-reduce:transition-none ${purchasesMenuOpen ? "translate-y-0" : "-translate-y-1"}`}>
                    <Link href={purchaseInvoicePath} onClick={closeSidebarOnMobile}>
                        <div className="flex items-center gap-2 px-8 py-2 text-[13px] font-medium !text-slate-100/90 transition-colors hover:bg-white/10 hover:!text-white">
                        {t("purchasesAddExternal")}
                      </div>
                    </Link>
                    {purchasesMenuSections.map((section) => (
                      <div key={section.id}>
                        <button
                          type="button"
                          onClick={() => togglePurchaseSection(section.id)}
                          aria-expanded={Boolean(openPurchaseSections[section.id])}
                          className="flex w-full items-center justify-between px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/8"
                        >
                          <span>{t(section.labelKey)}</span>
                          <span className={`text-xl font-bold leading-none transition-transform duration-200 ease-out ${openPurchaseSections[section.id] ? "rotate-45" : "rotate-0"}`} aria-hidden="true">+</span>
                        </button>
                        <div className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none ${openPurchaseSections[section.id] ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
                          <div className="overflow-hidden">
                            {section.children.map((item) => (
                              <Link key={item.labelKey} href={item.href} onClick={closeSidebarOnMobile}>
                                <div className={SIDEBAR_SECTION_CHILD_CLASS}>
                                  {t(item.labelKey)}
                                </div>
                              </Link>
                            ))}
                          </div>
                        </div>
                      </div>
                    ))}
                    {renderErpLinks(ERP_PURCHASES_MENU)}
                  </div>
                </div>
              </div>
            </div>
          )}
          {adminReferenceMenuSections.map((section) => {
            const Icon = section.icon;
            const isOpen = openReferenceSectionId === section.id;
            const navigationId = `${section.id}-sub-navigation`;
            return (
              <div key={section.id} className="-mx-4 mt-2 overflow-hidden">
                <button
                  type="button"
                  onClick={() => toggleReferenceSection(section.id)}
                  aria-expanded={isOpen}
                  aria-controls={navigationId}
                  className={SIDEBAR_SECTION_HEADER_CLASS}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <span className="truncate text-sm font-bold">{t(section.labelKey)}</span>
                  </span>
                  <span className="flex items-center gap-2">
                    {section.id === "point-of-sale" && pendingShiftReviewCount > 0 && (
                      <SidebarCounterBadge
                        value={pendingShiftReviewCount}
                        label={t("posPendingShiftReviewsBadge")}
                        pulse
                        variant="warning"
                      />
                    )}
                    <span
                      className={`text-xl font-bold leading-none transition-transform duration-200 ease-out motion-reduce:transition-none ${isOpen ? "rotate-45" : "rotate-0"}`}
                      aria-hidden="true"
                    >
                      +
                    </span>
                  </span>
                </button>
                <div
                  id={navigationId}
                  className={`${SIDEBAR_SECTION_PANEL_CLASS} ${isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
                >
                  <div className="overflow-hidden">
                    <div className={`py-1 transition-transform duration-300 ease-out motion-reduce:transition-none ${isOpen ? "translate-y-0" : "-translate-y-1"}`}>
                      {section.children.map((labelKey) => {
                        const href = adminReferenceRoutes[labelKey];
                        const isCustomerList = labelKey === "adminUsersCustomers";
                        return href ? (
                          <Link
                            key={labelKey}
                            href={href}
                            onClick={(event) => {
                              if (isCustomerList) {
                                event.preventDefault();
                                setShowCreateCustomer(true);
                              }
                              closeSidebarOnMobile();
                            }}
                            className={
                              isCustomerList
                                ? "relative flex min-h-9 w-full items-center justify-center border-y border-sky-200/10 bg-[linear-gradient(90deg,#4c728b_0%,#36627d_100%)] px-12 py-2 text-center text-[13px] font-bold text-slate-50 shadow-inner transition-[filter,background-color] duration-200 hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-100 motion-reduce:transition-none"
                                : SIDEBAR_SECTION_CHILD_CLASS
                            }
                          >
                            {isCustomerList && (
                              <span
                                aria-hidden="true"
                                className="absolute inset-y-0 left-0 flex w-10 items-center justify-center border-r border-sky-100/15 bg-black/15 text-lg font-bold leading-none text-white"
                              >
                                <Plus className="h-4 w-4 stroke-[3]" />
                              </span>
                            )}
                            <span>{t(labelKey)}</span>
                          </Link>
                        ) : (
                          <button
                            key={labelKey}
                            type="button"
                            onClick={() => {
                              closeSidebarOnMobile();
                              toast.info(t("adminReferenceSectionComingSoon"));
                            }}
                            className={SIDEBAR_SECTION_CHILD_CLASS}
                          >
                            {t(labelKey)}
                          </button>
                        );
                      })}
                      {renderErpLinks(ERP_EXTRA_MENU[section.id])}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
          {(isSuperadmin || (allowedPerms ?? []).includes("settings")) && (
            <div className="-mx-4 mt-2 overflow-hidden">
              <button
                type="button"
                onClick={() => toggleReferenceSection(INSTALLMENTS_SECTION_ID)}
                aria-expanded={openReferenceSectionId === INSTALLMENTS_SECTION_ID}
                aria-controls="installments-sub-navigation"
                className={SIDEBAR_SECTION_HEADER_CLASS}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <CalendarClock className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span className="truncate text-sm font-bold">{language === "ar" ? "الأقساط" : "Installments"}</span>
                </span>
                <span className={`text-xl font-bold leading-none transition-transform duration-200 ease-out motion-reduce:transition-none ${openReferenceSectionId === INSTALLMENTS_SECTION_ID ? "rotate-45" : "rotate-0"}`} aria-hidden="true">+</span>
              </button>
              <div
                id="installments-sub-navigation"
                className={`${SIDEBAR_SECTION_PANEL_CLASS} ${openReferenceSectionId === INSTALLMENTS_SECTION_ID ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
              >
                <div className="overflow-hidden">
                  <div className="py-1">{renderErpLinks(ERP_INSTALLMENT_MENU)}</div>
                </div>
              </div>
            </div>
          )}
        </nav>
        </ScrollArea>

        {/* User Info */}
        <div className="p-4 border-t border-sidebar-border">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-8 h-8 rounded-full bg-sidebar-primary flex items-center justify-center text-xs font-bold text-sidebar-primary-foreground">
              {user?.name?.charAt(0) ?? "A"}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-sidebar-foreground truncate">{user?.name ?? "Admin"}</p>
              <p className="text-xs text-sidebar-foreground/50">{t("adminPanel")}</p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="w-full text-sidebar-foreground border-sidebar-border hover:bg-sidebar-accent"
            onClick={async () => {
              await logout();
              window.location.href = "/admin";
            }}
          >
            <LogOut className="h-4 w-4 me-2" />
            {t("logout")}
          </Button>
        </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top bar: زر القائمة + الإشعارات + مبدل اللغة */}
        <header data-admin-topbar="true" className="internal-topbar safe-area-top sticky top-0 z-40 relative flex min-h-14 items-center justify-between gap-2 border-b bg-background/85 px-3 py-2.5 backdrop-blur-xl supports-[backdrop-filter]:bg-background/70 sm:px-4">
          {/* خط رقيق بتدرّج القسم أسفل شريط الرأس */}
          <span
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-[2px] transition-all duration-500"
            style={{ backgroundImage: activeGradient }}
          />
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleSidebar}
            aria-label={sidebarOpen ? "إخفاء القائمة" : "إظهار القائمة"}
            className="text-foreground/70 hover:text-foreground"
          >
            <Menu className="h-5 w-5" />
          </Button>
          <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
            <AdminQuickSearch />
            <LanguageSwitcher />
            <PushToggle role="admin" compact />
            <NotificationBell />
          </div>
        </header>
        <main id="main-content" tabIndex={-1} className="flex-1 overflow-auto scroll-smooth internal-page-surface">
          <div className="min-h-full flex flex-col">
            <div className="internal-page-content flex-1">{children}</div>
            <SiteFooter />
          </div>
        </main>
      </div>
      <AdminCustomerCreateModal
        open={showCreateCustomer}
        onClose={() => setShowCreateCustomer(false)}
        onSuccess={() => setShowCreateCustomer(false)}
      />
    </div>
  );
}

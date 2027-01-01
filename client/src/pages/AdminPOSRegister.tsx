import { Button } from "@/components/ui/button";
import BarcodeCameraScanner from "@/components/BarcodeCameraScanner";
import { NotificationBell } from "@/components/NotificationBell";
import { PdfPreviewDialog } from "@/components/PdfPreviewDialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useIsMobile } from "@/hooks/useMobile";
import MposPhoneShift from "@/components/MposPhoneShift";
import { trpc } from "@/lib/trpc";
import { parseTiers, resolveQuantityTierPricing, round3 } from "@shared/storePricing";
import {
  Building2,
  Camera,
  Clock3,
  CreditCard,
  FileDown,
  GripVertical,
  Home,
  LockKeyhole,
  LogOut,
  MessageCircle,
  Minus,
  MonitorSmartphone,
  PackageSearch,
  Phone,
  Plus,
  ReceiptText,
  Printer,
  Search,
  Send,
  ShoppingBag,
  Trash2,
  Truck,
  UserRound,
  UserPlus,
  UsersRound,
  WalletCards,
  Zap,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useLocation } from "wouter";

type StoreProduct = {
  id: number;
  name: string;
  nameEn: string | null;
  productCode: string | null;
  barcode: string | null;
  price: string;
  salePrice: string | null;
  saleEndsAt: Date | string | null;
  saleQuantity: number | null;
  saleSoldCount: number | null;
  tierPrices: string | null;
  unitLabel: string | null;
  imageUrl: string | null;
  stockQuantity: number | null;
  category?: string | null;
  categoryId?: number | null;
};

type CartItem = StoreProduct & { quantity: number };

type POSCustomer = {
  id: number;
  name: string;
  phone: string;
  city: string | null;
  area: string | null;
  hasDeferredAccount: boolean;
  deferredBalance: string;
};

type HeldInvoice = {
  id: number;
  createdAt: number;
  cart: CartItem[];
  paymentMethod: string;
  tendered: number;
  saleNote: string;
  customerId: string;
  customerSearch: string;
  discount: string;
  couponCode?: string;
  couponDiscount?: string;
  couponDetails?: { discountType: "percent" | "fixed"; discountValue: number; maxDiscount: number | null };
  fulfillmentType: "instant" | "delivery";
  driverId: string;
};

type CompletedPosInvoice = {
  invoiceNumber: string;
  invoiceUrl: string | null;
  invoiceSent: boolean;
  total: number;
  changeAmount: number;
  customerName: string;
  customerPhone: string | null;
};

const EMPTY_CUSTOMER_FORM = {
  name: "",
  phone: "",
  password: "",
  country: "BH",
  city: "",
  area: "",
  flat: "",
  building: "",
  road: "",
  block: "",
};

const EMPTY_POS_PRODUCT_FORM = {
  name: "",
  nameEn: "",
  productCode: "",
  barcode: "",
  price: "",
  categoryId: "",
  unitLabel: "",
  stockQuantity: "",
};

const QUICK_CASH = ["0", "5", "10", "50", "100", "200", "300", "400", "500", "1000"];
const DELIVERY_LATE_THRESHOLD_MS = 30 * 60 * 1000;
const MPOS_LOGO_URL = "/manus-storage/mpos-logo_95975785.png";
const PAYMENT_METHODS = [
  { id: "cash", ar: "نقد كاش", en: "Cash", icon: WalletCards },
  { id: "benefit", ar: "نفت Benefit", en: "Benefit", icon: CreditCard },
  { id: "atm", ar: "شبكة ATM", en: "ATM", icon: CreditCard },
  { id: "visa", ar: "فيزا كارد", en: "Visa Card", icon: CreditCard },
  { id: "mastercard", ar: "ماستر كارد", en: "Mastercard", icon: CreditCard },
  { id: "transfer", ar: "تحويل إلى بنك السلام", en: "Bank Transfer", icon: CreditCard },
  { id: "deferred", ar: "حساب آجل", en: "Deferred account", icon: WalletCards },
  { id: "gift", ar: "بطاقة هدية", en: "Gift Card", icon: CreditCard },
];

function money(value: number) {
  return value.toFixed(3);
}

function escapeReceiptText(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[character] ?? character);
}

function getLinePricing(item: Pick<StoreProduct, "price" | "salePrice" | "saleEndsAt" | "saleQuantity" | "saleSoldCount" | "tierPrices"> & { quantity: number }) {
  const baseUnitPrice = Number(item.price || 0);
  const saleUnitPrice = Number(item.salePrice ?? baseUnitPrice);
  const remainingSaleQuantity = item.saleQuantity == null ? null : Math.max(0, item.saleQuantity - Number(item.saleSoldCount ?? 0));
  const hasActiveOffer = Boolean(
    item.salePrice != null
      && saleUnitPrice < baseUnitPrice
      && (!item.saleEndsAt || new Date(item.saleEndsAt).getTime() > Date.now())
      && (remainingSaleQuantity == null || remainingSaleQuantity > 0),
  );
  const tiers = parseTiers(item.tierPrices);
  const hasQuantityPricing = tiers != null;
  const offerQuantity = !hasQuantityPricing && hasActiveOffer ? (remainingSaleQuantity == null ? item.quantity : Math.min(item.quantity, remainingSaleQuantity)) : 0;
  const fallbackUnitPrice = hasActiveOffer ? saleUnitPrice : baseUnitPrice;
  const tierPricing = resolveQuantityTierPricing(tiers, item.quantity, fallbackUnitPrice);
  const total = hasQuantityPricing
    ? tierPricing.total
    : round3(offerQuantity * saleUnitPrice + (item.quantity - offerQuantity) * baseUnitPrice);
  const discountAmount = round3(Math.max(0, item.quantity * baseUnitPrice - total));
  const isDiscounted = discountAmount > 0;
  const appliedTierLabel = tierPricing.tier
    ? tierPricing.tier.maxQty == null
      ? `${tierPricing.tier.minQty}+`
      : `${tierPricing.tier.minQty}–${tierPricing.tier.maxQty}`
    : null;

  return {
    baseUnitPrice,
    hasActiveOffer,
    hasQuantityPricing,
    isDiscounted,
    offerDiscount: discountAmount,
    discountAmount,
    discountPercent: baseUnitPrice > 0 ? Math.round(((baseUnitPrice - saleUnitPrice) / baseUnitPrice) * 100) : 0,
    offerQuantity,
    total,
    // يعرض سعر الوحدة الجارية (سعر الشريحة أو السعر العادي بعد آخر شريحة)،
    // وليس متوسط السطر التراكمي؛ لأن الإجمالي نفسه يحفظ خصم الوحدات السابقة.
    unitPrice: tierPricing.unitPrice,
    appliedTierLabel,
  };
}

export default function AdminPOSRegister() {
  const { admin, isAuthenticated, loading } = useAdminAuth();
  const { language, dir } = useLanguage();
  const [, navigate] = useLocation();
  const isMasdarPosRoute = window.location.pathname.startsWith("/masdar-pos");
  const isPhone = useIsMobile();
  const [fullRegister, setFullRegister] = useState(false);
  const isArabic = language === "ar";
  const tr = (ar: string, en: string) => (isArabic ? ar : en);
  const routeSearchParams = new URLSearchParams(window.location.search);
  const routeTerminalId = routeSearchParams.get("terminalId") ?? routeSearchParams.get("terminal");
  const shouldOpenEndShift = routeSearchParams.get("endShift") === "1";
  const terminalId = Number(routeTerminalId);
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [tendered, setTendered] = useState(0);
  const [saleNote, setSaleNote] = useState("");
  const [discount, setDiscount] = useState("0");
  const [couponDialogOpen, setCouponDialogOpen] = useState(false);
  const [couponInput, setCouponInput] = useState("");
  const [appliedCouponCode, setAppliedCouponCode] = useState("");
  const [couponDiscount, setCouponDiscount] = useState("0");
  const [appliedCouponDetails, setAppliedCouponDetails] = useState<{ discountType: "percent" | "fixed"; discountValue: number; maxDiscount: number | null } | null>(null);
  const [couponRejectionReason, setCouponRejectionReason] = useState("");
  const [couponScannerOpen, setCouponScannerOpen] = useState(false);
  const [paymentPanelWidth, setPaymentPanelWidth] = useState(360);
  const [selectedCategoryId, setSelectedCategoryId] = useState("all");
  const [offerOnly, setOfferOnly] = useState(false);
  const [heldInvoices, setHeldInvoices] = useState<HeldInvoice[]>([]);
  const [draftsOpen, setDraftsOpen] = useState(false);
  const [draftRestoreCandidate, setDraftRestoreCandidate] = useState<HeldInvoice | null>(null);
  const [customerSearch, setCustomerSearch] = useState("");
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [customerMenuOpen, setCustomerMenuOpen] = useState(false);
  const [productMenuOpen, setProductMenuOpen] = useState(false);
  const [newCustomerOpen, setNewCustomerOpen] = useState(false);
  const [newCustomer, setNewCustomer] = useState(EMPTY_CUSTOMER_FORM);
  const [addProductDialogOpen, setAddProductDialogOpen] = useState(false);
  const [newProductForm, setNewProductForm] = useState(EMPTY_POS_PRODUCT_FORM);
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [managerPin, setManagerPin] = useState("");
  const [fulfillmentType, setFulfillmentType] = useState<"instant" | "delivery">("instant");
  const [selectedDriverId, setSelectedDriverId] = useState("");
  const [deliveryTrackerOpen, setDeliveryTrackerOpen] = useState(false);
  const [showLateOnly, setShowLateOnly] = useState(false);
  const [endShiftDialogOpen, setEndShiftDialogOpen] = useState(false);
  const [closingBalance, setClosingBalance] = useState("");
  const [closingNote, setClosingNote] = useState("");
  const [completedInvoice, setCompletedInvoice] = useState<CompletedPosInvoice | null>(null);
  const [dailyReportUrl, setDailyReportUrl] = useState<string | null>(null);
  const [dailyReportNumber, setDailyReportNumber] = useState("");
  const [reportRecipientPhone, setReportRecipientPhone] = useState("");
  const [currentTime, setCurrentTime] = useState(() => Date.now());
  const customerPickerRef = useRef<HTMLDivElement>(null);
  const productSearchRef = useRef<HTMLDivElement>(null);
  const productSearchInputRef = useRef<HTMLInputElement>(null);
  const deliveryAlertStateRef = useRef<Map<number, string>>(new Map());
  const deliveryAlertsInitializedRef = useRef(false);
  const pendingThermalReceiptRef = useRef<{ popup: Window | null; items: CartItem[]; paymentMethod: string; tendered: number } | null>(null);

  const registerQuery = trpc.pos.cashRegister.useQuery(
    { terminalId: Number.isFinite(terminalId) && terminalId > 0 ? terminalId : 0 },
    { enabled: isAuthenticated && Number.isFinite(terminalId) && terminalId > 0, refetchInterval: 30_000 },
  );
  const terminalSettingsQuery = trpc.pos.settings.useQuery(
    { terminalId: Number.isFinite(terminalId) && terminalId > 0 ? terminalId : 0 },
    { enabled: isAuthenticated && Number.isFinite(terminalId) && terminalId > 0 },
  );
  const mposPrintBrandingQuery = trpc.settings.mposPrintBranding.useQuery(undefined, { enabled: isAuthenticated });
  const productsQuery = trpc.store.listAll.useQuery(undefined, { enabled: isAuthenticated });
  const branchesQuery = trpc.branches.list.useQuery(undefined, { enabled: isAuthenticated });
  const categoriesQuery = trpc.store.listActiveCategories.useQuery(undefined, { enabled: isAuthenticated });
  const customersQuery = trpc.customers.list.useQuery(undefined, { enabled: isAuthenticated });
  const driversQuery = trpc.drivers.list.useQuery(undefined, { enabled: isAuthenticated });
  const deliveryOrdersQuery = trpc.pos.deliveryOrders.useQuery(
    { terminalId: Number.isFinite(terminalId) && terminalId > 0 ? terminalId : 0 },
    { enabled: isAuthenticated && Number.isFinite(terminalId) && terminalId > 0, refetchInterval: 15_000 },
  );
  const draftsQuery = trpc.pos.drafts.useQuery(
    { terminalId: Number.isFinite(terminalId) && terminalId > 0 ? terminalId : 0 },
    { enabled: isAuthenticated && Number.isFinite(terminalId) && terminalId > 0 },
  );
  const shiftSummaryQuery = trpc.pos.shiftSalesSummary.useQuery(
    { terminalId: Number.isFinite(terminalId) && terminalId > 0 ? terminalId : 0 },
    { enabled: isAuthenticated && Number.isFinite(terminalId) && terminalId > 0, refetchInterval: 30_000 },
  );
  const utils = trpc.useUtils();
  const products = (productsQuery.data ?? []) as StoreProduct[];
  const categories = categoriesQuery.data ?? [];
  const customers = (customersQuery.data ?? []) as POSCustomer[];
  const activeDrivers = (driversQuery.data ?? []).filter((driver) => driver.isActive);
  const deliveryOrders = deliveryOrdersQuery.data ?? [];
  const activeDeliveryCount = deliveryOrders.filter((order) => order.status === "accepted" || order.status === "in_delivery").length;
  const lateDeliveryCount = deliveryOrders.filter((order) => {
    const assignedAt = order.assignedAt ?? order.createdAt;
    return order.status !== "delivered" && Date.now() - new Date(assignedAt).getTime() >= DELIVERY_LATE_THRESHOLD_MS;
  }).length;
  const terminal = registerQuery.data?.terminal;
  const openShift = registerQuery.data?.openShift;
  const currentBranch = (branchesQuery.data ?? []).find((branch) => branch.id === terminal?.branchId);
  const currentBranchName = currentBranch?.name ?? tr("غير معيّن", "Unassigned");
  const currentTerminalName = isArabic ? terminal?.name : terminal?.nameEn || terminal?.name;
  const configuredReportManagerPhone = terminalSettingsQuery.data?.values?.reportManagerPhone?.trim() ?? "";
  const mposPrintBranding = mposPrintBrandingQuery.data ?? { size: 44, position: "left" as const };
  const shiftPaymentSummary = useMemo(() => {
    const summary = shiftSummaryQuery.data?.summary;
    const rows = [
      { key: "cash", label: tr("نقدي", "Cash"), value: Number(summary?.cashTotal ?? 0), color: "#2f89c2", track: "#e7f3fa" },
      { key: "benefit", label: tr("بنفت", "Benefit"), value: Number(summary?.benefitTotal ?? 0), color: "#18a477", track: "#e5f7f0" },
      { key: "card", label: tr("بطاقات", "Cards"), value: Number(summary?.cardTotal ?? 0), color: "#7c5ce5", track: "#eeeaff" },
      { key: "transfer", label: tr("تحويل", "Transfer"), value: Number(summary?.transferTotal ?? 0), color: "#df8a2e", track: "#fff3df" },
      { key: "gift", label: tr("قسائم", "Gift"), value: Number(summary?.giftTotal ?? 0), color: "#d4517b", track: "#fce8f0" },
      { key: "deferred", label: tr("آجل", "Deferred"), value: Number(summary?.deferredTotal ?? 0), color: "#687781", track: "#edf1f3" },
    ].filter((row) => row.value > 0);
    const total = rows.reduce((sum, row) => sum + row.value, 0);
    return { rows: rows.map((row) => ({ ...row, percent: total > 0 ? (row.value / total) * 100 : 0 })), total };
  }, [shiftSummaryQuery.data?.summary, tr]);
  const persistentHeldInvoices = useMemo<HeldInvoice[]>(() => (draftsQuery.data ?? []).flatMap((draft) => {
    try {
      const payload = JSON.parse(draft.draftJson) as Omit<HeldInvoice, "id" | "createdAt">;
      return [{ ...payload, id: draft.id, createdAt: new Date(draft.createdAt ?? draft.updatedAt).getTime() }];
    } catch {
      return [];
    }
  }), [draftsQuery.data]);
  const allHeldInvoices = useMemo<HeldInvoice[]>(() => {
    const persistentIds = new Set(persistentHeldInvoices.map((invoice) => invoice.id));
    return [...persistentHeldInvoices, ...heldInvoices.filter((invoice) => !persistentIds.has(invoice.id))]
      .sort((first, second) => second.createdAt - first.createdAt);
  }, [heldInvoices, persistentHeldInvoices]);

  useEffect(() => {
    if (!loading && !isAuthenticated) navigate(isMasdarPosRoute ? "/masdar-pos/login" : "/admin");
  }, [isAuthenticated, isMasdarPosRoute, loading, navigate]);

  useEffect(() => {
    const closeMenusOnExternalClick = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!customerPickerRef.current?.contains(target)) setCustomerMenuOpen(false);
      if (!productSearchRef.current?.contains(target)) setProductMenuOpen(false);
    };
    document.addEventListener("mousedown", closeMenusOnExternalClick);
    return () => document.removeEventListener("mousedown", closeMenusOnExternalClick);
  }, []);

  useEffect(() => {
    const focusSearch = () => productSearchInputRef.current?.focus();
    focusSearch();
    window.addEventListener("focus", focusSearch);
    return () => window.removeEventListener("focus", focusSearch);
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setCurrentTime(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!deliveryOrdersQuery.data) return;

    const nextStates = new Map<number, string>();
    const alertKinds: Array<"delivered" | "late"> = [];
    deliveryOrders.forEach((order) => {
      const assignedAt = order.assignedAt ?? order.createdAt;
      const isLate = order.status !== "delivered" && currentTime - new Date(assignedAt).getTime() >= DELIVERY_LATE_THRESHOLD_MS;
      const alertState = order.status === "delivered" ? "delivered" : isLate ? "late" : order.status;
      const previousState = deliveryAlertStateRef.current.get(order.saleId);
      nextStates.set(order.saleId, alertState);
      if (deliveryAlertsInitializedRef.current && previousState !== alertState && (alertState === "delivered" || alertState === "late")) {
        alertKinds.push(alertState);
      }
    });
    deliveryAlertStateRef.current = nextStates;

    if (!deliveryAlertsInitializedRef.current) {
      deliveryAlertsInitializedRef.current = true;
      return;
    }

    alertKinds.forEach((alertKind) => {
      try {
        const AudioContextConstructor = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioContextConstructor) return;
        const audioContext = new AudioContextConstructor();
        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();
        oscillator.type = alertKind === "delivered" ? "sine" : "square";
        oscillator.frequency.value = alertKind === "delivered" ? 880 : 420;
        gain.gain.setValueAtTime(0.05, audioContext.currentTime);
        oscillator.connect(gain);
        gain.connect(audioContext.destination);
        oscillator.start();
        oscillator.stop(audioContext.currentTime + (alertKind === "delivered" ? 0.18 : 0.28));
        oscillator.addEventListener("ended", () => void audioContext.close());
      } catch {
        // قد يمنع المتصفح تشغيل الصوت قبل أي تفاعل من المستخدم، بينما تبقى الإشعارات المرئية فعالة.
      }
      toast(alertKind === "delivered"
        ? tr("تنبيه نقطة البيع: تم تسليم أحد طلبات التوصيل.", "POS alert: a delivery order was completed.")
        : tr("تنبيه نقطة البيع: يوجد طلب توصيل متأخر لأكثر من 30 دقيقة.", "POS alert: a delivery order has been delayed for over 30 minutes."));
    });
  }, [currentTime, deliveryOrders, deliveryOrdersQuery.data, tr]);

  useEffect(() => {
    const warnBeforeExit = (event: BeforeUnloadEvent) => {
      if (!cart.length) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warnBeforeExit);
    return () => window.removeEventListener("beforeunload", warnBeforeExit);
  }, [cart.length]);

  const categoryProducts = useMemo(() => {
    const selectedCategory = categories.find((category) => String(category.id) === selectedCategoryId);
    const matchedCategory = selectedCategoryId === "all"
      ? products
      : products.filter((product) => String(product.categoryId ?? "") === selectedCategoryId || (selectedCategory?.name && product.category === selectedCategory.name));
    return offerOnly ? matchedCategory.filter((product) => {
      const pricing = getLinePricing({ ...product, quantity: 1 });
      return pricing.hasActiveOffer || pricing.hasQuantityPricing;
    }) : matchedCategory;
  }, [categories, products, selectedCategoryId, offerOnly]);

  const filteredProducts = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return categoryProducts;
    return categoryProducts
      .filter((product) =>
        [product.name, product.nameEn, product.productCode, product.barcode]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(needle)),
      );
  }, [categoryProducts, search]);

  const visibleProducts = useMemo(() => filteredProducts.slice(0, 8), [filteredProducts]);

  const visibleCustomers = useMemo(() => {
    const needle = customerSearch.trim().toLowerCase();
    if (!needle) return customers.slice(0, 8);
    return customers
      .filter((customer) => [customer.name, customer.phone, customer.city, customer.area].filter(Boolean).some((value) => String(value).toLowerCase().includes(needle)))
      .slice(0, 8);
  }, [customerSearch, customers]);

  const selectedCustomer = customers.find((customer) => String(customer.id) === selectedCustomerId) ?? null;

  const baseSubtotal = cart.reduce((sum, item) => sum + Number(item.price || 0) * item.quantity, 0);
  const subtotal = cart.reduce((sum, item) => sum + getLinePricing(item).total, 0);
  const offersDiscount = Math.max(0, baseSubtotal - subtotal);
  const appliedDiscount = Math.min(subtotal, Math.max(0, Number(discount) || 0));
  const appliedCouponDiscount = Math.min(Math.max(0, subtotal - appliedDiscount), Math.max(0, Number(couponDiscount) || 0));
  const totalDue = Math.max(0, subtotal - appliedDiscount - appliedCouponDiscount);
  const change = Math.max(0, tendered - totalDue);
  const totalSavings = offersDiscount + appliedDiscount + appliedCouponDiscount;
  const shiftElapsedMinutes = openShift ? Math.max(0, Math.floor((currentTime - new Date(openShift.openedAt).getTime()) / 60_000)) : 0;
  const shiftDuration = shiftElapsedMinutes >= 60
    ? `${Math.floor(shiftElapsedMinutes / 60)}:${String(shiftElapsedMinutes % 60).padStart(2, "0")}`
    : `${shiftElapsedMinutes} ${tr("د", "m")}`;
  const invoiceRows = useMemo(() => Array.from({ length: Math.max(15, cart.length) }, (_, index) => cart[index] ?? null), [cart]);

  useEffect(() => {
    setTendered(paymentMethod === "deferred" ? 0 : totalDue);
  }, [paymentMethod, totalDue]);

  const addProduct = (product: StoreProduct) => {
    setCart((current) => {
      const existing = current.find((item) => item.id === product.id);
      return existing
        ? current.map((item) => (item.id === product.id ? { ...item, quantity: item.quantity + 1 } : item))
        : [...current, { ...product, quantity: 1 }];
    });
    setSearch("");
    setProductMenuOpen(false);
    toast.success(tr(`تمت إضافة ${product.name} إلى الفاتورة.`, `${product.nameEn || product.name} was added to the invoice.`));
    window.setTimeout(() => productSearchInputRef.current?.focus(), 0);
  };

  const openAddProductDialog = () => {
    setProductMenuOpen(false);
    setNewProductForm({ ...EMPTY_POS_PRODUCT_FORM });
    setAddProductDialogOpen(true);
  };

  const createProductMutation = trpc.store.create.useMutation({
    onSuccess: ({ id }, variables) => {
      const newProduct: StoreProduct = {
        id,
        name: variables.name,
        nameEn: variables.nameEn ?? null,
        productCode: variables.productCode ?? null,
        barcode: variables.barcode ?? null,
        price: String(variables.price),
        salePrice: null,
        saleEndsAt: null,
        saleQuantity: null,
        saleSoldCount: 0,
        tierPrices: null,
        unitLabel: variables.unitLabel ?? null,
        imageUrl: null,
        stockQuantity: variables.stockQuantity ?? null,
        category: variables.category ?? null,
        categoryId: variables.categoryId ?? null,
      };
      void utils.store.listAll.invalidate();
      setAddProductDialogOpen(false);
      setNewProductForm({ ...EMPTY_POS_PRODUCT_FORM });
      toast.success(tr(`تم حفظ ${variables.name} وإضافته إلى الفاتورة.`, `${variables.name} was saved and added to the invoice.`));
      addProduct(newProduct);
    },
    onError: (error) => toast.error(error.message),
  });

  const submitNewProduct = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = newProductForm.name.trim();
    const price = Number(newProductForm.price);
    const stockValue = newProductForm.stockQuantity.trim();
    const stockQuantity = stockValue ? Number(stockValue) : null;

    if (!name) {
      toast.error(tr("أدخل اسم الصنف.", "Enter the item name."));
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      toast.error(tr("أدخل سعراً صحيحاً للصنف.", "Enter a valid item price."));
      return;
    }
    if (stockQuantity != null && (!Number.isInteger(stockQuantity) || stockQuantity < 0)) {
      toast.error(tr("أدخل كمية مخزون صحيحة أو اترك الحقل فارغاً.", "Enter a valid whole stock quantity or leave it empty."));
      return;
    }

    const selectedCategory = categories.find((category) => String(category.id) === newProductForm.categoryId);
    createProductMutation.mutate({
      name,
      nameEn: newProductForm.nameEn.trim() || null,
      productCode: newProductForm.productCode.trim() || null,
      productType: "standard",
      rawMaterialWarehouse: null,
      description: null,
      price,
      salePrice: null,
      saleEndsAt: null,
      saleQuantity: null,
      saleOncePerDay: false,
      maxPerOrder: null,
      stockQuantity,
      reorderPoint: null,
      stockAlertEnabled: false,
      outOfStockBehavior: "badge",
      costPrice: null,
      unitLabel: newProductForm.unitLabel.trim() || null,
      barcode: newProductForm.barcode.trim() || null,
      tierPrices: [],
      imageUrl: null,
      category: selectedCategory?.name ?? null,
      categoryId: selectedCategory?.id ?? null,
      sortOrder: 0,
      isActive: true,
      suppliers: [],
      compositeItems: [],
    });
  };

  const selectCustomer = (customer: POSCustomer) => {
    setSelectedCustomerId(String(customer.id));
    setCustomerSearch(customer.name);
    setCustomerMenuOpen(false);
  };

  const createCustomerMutation = trpc.customers.adminCreate.useMutation({
    onSuccess: (customer) => {
      toast.success(tr(`تمت إضافة العميل ${customer.name} واختياره للفاتورة.`, `${customer.name} was added and selected for the invoice.`));
      void utils.customers.list.invalidate();
      setSelectedCustomerId(String(customer.id));
      setCustomerSearch(customer.name);
      setCustomerMenuOpen(false);
      setNewCustomerOpen(false);
      setNewCustomer(EMPTY_CUSTOMER_FORM);
    },
    onError: (error) => toast.error(error.message),
  });

  const submitNewCustomer = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    createCustomerMutation.mutate({
      ...newCustomer,
      locationLat: 0,
      locationLng: 0,
    });
  };

  const setQuantity = (id: number, delta: number) => {
    setCart((current) =>
      current.map((item) => (item.id === id ? { ...item, quantity: Math.max(1, item.quantity + delta) } : item)),
    );
  };

  const removeItem = (id: number) => setCart((current) => current.filter((item) => item.id !== id));

  const selectPaymentMethod = (methodId: string) => {
    if (methodId === "deferred" && !selectedCustomer?.hasDeferredAccount) {
      toast.error(
        tr(
          "لا يمكن اختيار الدفع الآجل إلا بعد اختيار عميل مفعّل له حساب آجل.",
          "Deferred payment requires selecting a customer with an enabled deferred account.",
        ),
      );
      return;
    }
    setPaymentMethod(methodId);
    setTendered(methodId === "deferred" ? 0 : totalDue);
  };

  const clearInvoice = () => {
    setCart([]);
    setTendered(0);
    setSaleNote("");
    setSelectedCustomerId("");
    setCustomerSearch("");
    setDiscount("0");
    setCouponInput("");
    setAppliedCouponCode("");
    setCouponDiscount("0");
    setAppliedCouponDetails(null);
    setPaymentMethod("cash");
    setFulfillmentType("instant");
    setSelectedDriverId("");
  };

  const validateCouponMutation = trpc.pos.validateCoupon.useMutation({
    onSuccess: (result) => {
      setAppliedCouponCode(result.code);
      setCouponDiscount(result.discount.toFixed(3));
      setAppliedCouponDetails({ discountType: result.discountType, discountValue: result.discountValue, maxDiscount: result.maxDiscount });
      setCouponRejectionReason("");
      setCouponInput("");
      toast.success(tr(`تم تطبيق كوبون ${result.code} بخصم ${money(result.discount)} د.ب.`, `Coupon ${result.code} was applied for ${money(result.discount)} BHD off.`));
    },
    onError: (error) => {
      setCouponRejectionReason(error.message);
      toast.error(error.message);
    },
  });

  const applyCoupon = (enteredCouponCode = couponInput) => {
    if (!cart.length) {
      toast.error(tr("أضف أصنافاً إلى الفاتورة قبل إدخال الكوبون.", "Add items to the invoice before entering a coupon."));
      return;
    }
    if (!enteredCouponCode.trim()) {
      toast.error(tr("أدخل رمز كوبون الخصم.", "Enter a discount coupon code."));
      return;
    }
    setCouponRejectionReason("");
    validateCouponMutation.mutate({ terminalId, couponCode: enteredCouponCode.trim(), subtotal });
  };

  const handleCouponDetected = (couponCode: string) => {
    const normalizedCouponCode = couponCode.trim().toUpperCase();
    setCouponInput(normalizedCouponCode);
    applyCoupon(normalizedCouponCode);
  };

  const removeCoupon = () => {
    setCouponInput("");
    setAppliedCouponCode("");
    setCouponDiscount("0");
    setAppliedCouponDetails(null);
    setCouponRejectionReason("");
    setCouponDialogOpen(false);
    toast.success(tr("تمت إزالة كوبون الخصم من الفاتورة.", "The discount coupon was removed from the invoice."));
  };

  const verifyCancellationMutation = trpc.pos.verifyAdminPin.useMutation({
    onSuccess: () => {
      clearInvoice();
      setManagerPin("");
      setCancelDialogOpen(false);
      toast.success(tr("تم إلغاء الفاتورة الحالية.", "The current invoice has been cancelled."));
    },
    onError: (error) => toast.error(error.message),
  });

  const closeCashRegisterMutation = trpc.pos.closeCashRegister.useMutation({
    onSuccess: async (result) => {
      await Promise.all([
        utils.pos.cashRegister.invalidate({ terminalId }),
        utils.pos.deliveryOrders.invalidate({ terminalId }),
        utils.pos.overdueCashShifts.invalidate(),
        utils.pos.terminalStatusBoard.invalidate(),
        utils.pos.pendingShiftReviews.invalidate(),
      ]);
      setEndShiftDialogOpen(false);
      setClosingBalance("");
      setClosingNote("");
      toast.success(tr(`تم إنهاء الوردية وترحيل ${result.postedSalesCount} فاتورة إلى النظام الرئيسي.`, `The shift was closed and ${result.postedSalesCount} invoice(s) were posted to the main system.`));
      navigate("/point-of-sale/terminals");
    },
    onError: (error) => {
      toast.error(error.message || tr("تعذر إنهاء الوردية.", "Unable to close the shift."));
    },
  });

  const shiftDailyReportMutation = trpc.pos.shiftDailyReportPdf.useMutation({
    onSuccess: (result) => {
      setDailyReportUrl(result.url);
      setDailyReportNumber(result.reportNumber);
      toast.success(result.sent
        ? tr("تم إرسال ملف سجل اليومية إلى واتساب مدير النظام.", "The daily report PDF was sent to the system manager on WhatsApp.")
        : tr("تم إنشاء ملف PDF لسجل اليومية بنجاح.", "The daily report PDF was generated."));
    },
    onError: (error) => toast.error(error.message || tr("تعذر إنشاء سجل اليومية.", "Unable to generate the daily report.")),
  });

  const saveDraftMutation = trpc.pos.saveDraft.useMutation({
    onSuccess: () => {
      void utils.pos.drafts.invalidate({ terminalId });
      clearInvoice();
      setDraftsOpen(true);
      toast.success(tr("تم حفظ الفاتورة كمسودة دائمة خاصة بحسابك.", "Invoice saved as a persistent draft for your account."));
    },
    onError: (error) => toast.error(error.message),
  });

  const deleteDraftMutation = trpc.pos.deleteDraft.useMutation({
    onSuccess: () => {
      void utils.pos.drafts.invalidate({ terminalId });
      toast.success(tr("تم حذف المسودة.", "Draft deleted."));
    },
    onError: (error) => toast.error(error.message),
  });

  const requestInvoiceCancellation = () => {
    const hasInvoiceData = cart.length > 0 || Boolean(selectedCustomerId || saleNote || Number(discount) || appliedCouponCode);
    if (!hasInvoiceData) {
      clearInvoice();
      return;
    }
    setManagerPin("");
    setCancelDialogOpen(true);
  };

  const confirmInvoiceCancellation = () => {
    if (!managerPin.trim()) {
      toast.error(tr("أدخل الرقم السري للمتابعة.", "Enter the password to continue."));
      return;
    }
    verifyCancellationMutation.mutate({ pin: managerPin });
  };

  const requestShiftClose = () => {
    setClosingBalance("");
    setClosingNote("");
    setReportRecipientPhone(configuredReportManagerPhone);
    setDailyReportUrl(null);
    setDailyReportNumber("");
    setEndShiftDialogOpen(true);
  };

  useEffect(() => {
    if (!shouldOpenEndShift || loading || registerQuery.isLoading || !openShift) return;
    requestShiftClose();
  }, [loading, openShift?.id, registerQuery.isLoading, shouldOpenEndShift]);

  const printThermalReceipt = (invoice: CompletedPosInvoice) => {
    const pendingReceipt = pendingThermalReceiptRef.current;
    pendingThermalReceiptRef.current = null;
    if (!pendingReceipt?.popup) return;
    const paymentLabel = PAYMENT_METHODS.find((method) => method.id === pendingReceipt.paymentMethod)?.[isArabic ? "ar" : "en"] ?? pendingReceipt.paymentMethod;
    const itemRows = pendingReceipt.items.map((item) => {
      const linePrice = getLinePricing(item);
      const tierDetail = linePrice.appliedTierLabel
        ? `<div class="muted">${tr("شريحة الكمية", "Quantity tier")} ${linePrice.appliedTierLabel} · ${tr("سعر الوحدة", "Unit price")} ${money(linePrice.unitPrice)}${linePrice.discountAmount > 0 ? ` · ${tr("التوفير", "Saving")} ${money(linePrice.discountAmount)}` : ""}</div>`
        : linePrice.discountAmount > 0
          ? `<div class="muted">${tr("التوفير", "Saving")}: ${money(linePrice.discountAmount)}</div>`
          : "";
      return `<tr><td>${escapeReceiptText(item.name)}${tierDetail}</td><td>${item.quantity} × ${money(linePrice.unitPrice)}</td><td>${money(linePrice.total)}</td></tr>`;
    }).join("");
    const logoSize = Math.min(76, Math.max(28, Number(mposPrintBranding.size) || 44));
    const logoPosition = mposPrintBranding.position === "right" ? "right" : mposPrintBranding.position === "center" ? "center" : "left";
    pendingReceipt.popup.document.open();
    pendingReceipt.popup.document.write(`<!doctype html><html dir="${dir}" lang="${isArabic ? "ar" : "en"}"><head><title>${escapeReceiptText(invoice.invoiceNumber)}</title><style>@font-face{font-family:Tajawal;src:url("/manus-storage/Tajawal-Bold_30f4a9a0.ttf") format("truetype");font-style:normal;font-weight:700;font-display:block}@page{size:80mm auto;margin:3mm}body{font-family:Tajawal,Arial,sans-serif;font-weight:700;color:#182a31;width:74mm;margin:0 auto;font-size:11px}.center{text-align:center}.mpos-brand{display:flex;flex-direction:column;margin:0 0 3px}.mpos-brand.left{align-items:flex-start;text-align:left}.mpos-brand.center{align-items:center;text-align:center}.mpos-brand.right{align-items:flex-end;text-align:right}.mpos-logo{display:block;border-radius:8px;object-fit:cover}.mpos-name{font-size:9px;font-weight:800;letter-spacing:.04em;color:#1e40af;margin-top:1px}.brand{font-size:16px;font-weight:800;color:#186a9f}.muted{color:#64767d;font-size:10px}hr{border:0;border-top:1px dashed #829aa4;margin:8px 0}table{width:100%;border-collapse:collapse}td{padding:3px 0;vertical-align:top}td:nth-child(2),td:nth-child(3){text-align:left;direction:ltr;white-space:nowrap}.total{font-size:14px;font-weight:800;color:#1e40af}.note{font-size:10px;margin-top:6px}@media print{body{width:74mm}}</style></head><body><div class="mpos-brand ${logoPosition}"><img class="mpos-logo" style="width:${logoSize}px;height:${logoSize}px" src="/manus-storage/mpos-logo_95975785.png" alt="MPos"/><div class="mpos-name">MPos · POINT OF SALE</div></div><div class="center"><div class="brand">MASDAR</div><div>${tr("إيصال نقطة البيع", "Point of sale receipt")}</div><div class="muted">${escapeReceiptText(invoice.invoiceNumber)} · ${new Date().toLocaleString(isArabic ? "ar-BH" : "en-GB")}</div></div><hr><div>${tr("العميل", "Customer")}: ${escapeReceiptText(invoice.customerName)}</div><table><tbody>${itemRows}</tbody></table><hr><table><tbody><tr><td>${tr("الإجمالي", "Total")}</td><td></td><td class="total">${money(invoice.total)}</td></tr><tr><td>${tr("الدفع", "Payment")}</td><td></td><td>${escapeReceiptText(paymentLabel)}</td></tr>${invoice.changeAmount > 0 ? `<tr><td>${tr("الباقي", "Change")}</td><td></td><td>${money(invoice.changeAmount)}</td></tr>` : ""}</tbody></table><hr><div class="center muted">${tr("شكراً لتسوقكم معنا", "Thank you for shopping with us")}</div></body></html>`);
    pendingReceipt.popup.document.close();
    window.setTimeout(() => {
      pendingReceipt.popup?.focus();
      pendingReceipt.popup?.print();
      pendingReceipt.popup?.close();
    }, 250);
  };

  const printShiftDailyReport = () => {
    if (!closingBalance.trim()) {
      toast.error(tr("أدخل الرصيد النقدي الفعلي أولاً لمطابقة سجل اليومية.", "Enter the actual cash balance first to reconcile the daily report."));
      return;
    }
    if (!dailyReportUrl) {
      generateShiftDailyReport();
      toast.info(tr("تم إنشاء ملف سجل اليومية للمراجعة. اختر «طباعة السجل» من نافذة PDF بعد ظهوره.", "The daily register PDF is being created for review. Choose Print register from the PDF preview once it appears."));
      return;
    }
    const reportWindow = window.open(dailyReportUrl, "pos-shift-daily-report-pdf", "width=880,height=960");
    if (!reportWindow) {
      toast.error(tr("تعذر فتح ملف سجل اليومية للطباعة. تأكد من السماح بالنوافذ المنبثقة.", "Unable to open the daily register PDF for printing. Please allow pop-ups."));
      return;
    }
    reportWindow.focus();
  };

  const generateShiftDailyReport = (recipientPhone?: string) => {
    if (!closingBalance.trim()) {
      toast.error(tr("أدخل الرصيد النقدي الفعلي أولاً لمطابقة سجل اليومية.", "Enter the actual cash balance first to reconcile the daily report."));
      return;
    }
    shiftDailyReportMutation.mutate({
      terminalId,
      closingBalance,
      closingNote: closingNote.trim() || undefined,
      recipientPhone: recipientPhone?.trim() || undefined,
    });
  };

  const confirmShiftClose = () => {
    if (!closingBalance.trim()) {
      toast.error(tr("أدخل الرصيد النقدي الفعلي عند الإغلاق.", "Enter the actual cash balance at closing."));
      return;
    }
    if (!reportRecipientPhone.trim()) {
      toast.error(tr("أدخل رقم واتساب مدير تقارير الوردية أو احفظه من إعدادات المحطة قبل الإنهاء.", "Enter the shift report manager WhatsApp number or save it in terminal settings before closing."));
      return;
    }
    shiftDailyReportMutation.mutate(
      {
        terminalId,
        closingBalance,
        closingNote: closingNote.trim() || undefined,
        recipientPhone: reportRecipientPhone.trim(),
      },
      {
        onSuccess: () => closeCashRegisterMutation.mutate({ terminalId, closingBalance, closingNote: closingNote.trim() || undefined }),
      },
    );
  };

  const completeSaleMutation = trpc.pos.completeSale.useMutation({
    onSuccess: (result) => {
      const completionText = result.deferredAmount > 0
        ? tr(`تمت إضافة ${money(result.deferredAmount)} د.ب إلى حساب العميل الآجل.`, `${money(result.deferredAmount)} BHD was added to the customer's deferred account.`)
        : result.orderNumber
          ? tr(`تم إتمام البيع وإسناد طلب التوصيل رقم ${result.orderNumber} للمندوب.`, `Sale completed and delivery order ${result.orderNumber} was assigned.`)
          : tr("تم إتمام البيع بنجاح.", "Sale completed successfully.");
      toast.success(completionText);
      void utils.customers.list.invalidate();
      void utils.pos.cashRegister.invalidate({ terminalId });
      void utils.pos.deliveryOrders.invalidate({ terminalId });
      void utils.pos.shiftSalesSummary.invalidate({ terminalId });
      const invoice = {
        invoiceNumber: result.invoiceNumber,
        invoiceUrl: result.invoiceUrl,
        invoiceSent: result.invoiceSent,
        total: result.total,
        changeAmount: result.changeAmount,
        customerName: selectedCustomer?.name ?? tr("عميل نقدي", "Cash customer"),
        customerPhone: selectedCustomer?.phone ?? null,
      };
      setCompletedInvoice(invoice);
      printThermalReceipt(invoice);
      clearInvoice();
    },
    onError: (error) => {
      pendingThermalReceiptRef.current?.popup?.close();
      pendingThermalReceiptRef.current = null;
      toast.error(error.message);
    },
  });

  const completeSale = () => {
    if (!cart.length) {
      toast.error(tr("أضف صنفاً واحداً على الأقل قبل تنفيذ البيع.", "Add at least one item before completing the sale."));
      return;
    }
    if (paymentMethod === "deferred" && !selectedCustomer?.hasDeferredAccount) {
      toast.error(
        tr(
          "الدفع الآجل متاح فقط لعميل لديه حساب آجل مفعّل.",
          "Deferred payment is available only for a customer with an enabled deferred account.",
        ),
      );
      return;
    }
    if (fulfillmentType === "delivery" && !selectedCustomer) {
      toast.error(tr("اختر العميل أولاً قبل إنشاء طلب التوصيل.", "Select the customer before creating a delivery order."));
      return;
    }
    if (fulfillmentType === "delivery" && !selectedDriverId) {
      toast.error(tr("اختر مندوب توصيل للطلب.", "Select a delivery driver for the order."));
      return;
    }
    if (paymentMethod !== "deferred" && tendered < totalDue) {
      toast.error(tr("أدخل مبلغاً مدفوعاً يغطي إجمالي الفاتورة.", "Enter a tendered amount that covers the invoice total."));
      return;
    }
    pendingThermalReceiptRef.current = {
      popup: window.open("", "pos-thermal-receipt", "width=420,height=720"),
      items: cart.map((item) => ({ ...item })),
      paymentMethod,
      tendered,
    };
    completeSaleMutation.mutate({
      terminalId,
      customerId: selectedCustomer ? Number(selectedCustomerId) : undefined,
      fulfillmentType,
      driverId: fulfillmentType === "delivery" ? Number(selectedDriverId) : undefined,
      paymentMethod: paymentMethod as "cash" | "benefit" | "atm" | "visa" | "mastercard" | "transfer" | "gift" | "deferred",
      paidAmount: paymentMethod === "deferred" ? 0 : paymentMethod === "cash" ? tendered : totalDue,
      discount: appliedDiscount,
      couponCode: appliedCouponCode || undefined,
      notes: saleNote || undefined,
      items: cart.map((item) => ({ productId: item.id, quantity: item.quantity })),
    });
  };

  const holdCurrentInvoice = () => {
    if (!cart.length) {
      toast.error(tr("أضف صنفاً واحداً على الأقل قبل حفظ المسودة.", "Add at least one item before holding a draft."));
      return;
    }
    const invoice: HeldInvoice = {
      id: Date.now(),
      createdAt: Date.now(),
      cart,
      paymentMethod,
      tendered,
      saleNote,
      customerId: selectedCustomerId,
      customerSearch,
      discount,
      couponCode: appliedCouponCode,
      couponDiscount,
      couponDetails: appliedCouponDetails ?? undefined,
      fulfillmentType,
      driverId: selectedDriverId,
    };
    saveDraftMutation.mutate({
      terminalId,
      customerId: selectedCustomer ? Number(selectedCustomerId) : undefined,
      draftJson: JSON.stringify({ ...invoice, id: undefined, createdAt: undefined }),
    });
  };

  const requestRestoreHeldInvoice = (invoice: HeldInvoice) => {
    setDraftRestoreCandidate(invoice);
  };

  const restoreHeldInvoice = () => {
    const invoice = draftRestoreCandidate;
    if (!invoice) return;
    setCart(invoice.cart);
    setPaymentMethod(invoice.paymentMethod);
    setTendered(invoice.tendered);
    setSaleNote(invoice.saleNote);
    setSelectedCustomerId(invoice.customerId);
    setCustomerSearch(invoice.customerSearch);
    setDiscount(invoice.discount);
    setCouponInput("");
    setAppliedCouponCode(invoice.couponCode ?? "");
    setCouponDiscount(invoice.couponDiscount ?? "0");
    setAppliedCouponDetails(invoice.couponDetails ?? null);
    setCouponRejectionReason("");
    setFulfillmentType(invoice.fulfillmentType ?? "instant");
    setSelectedDriverId(invoice.driverId ?? "");
    if (persistentHeldInvoices.some((entry) => entry.id === invoice.id)) {
      deleteDraftMutation.mutate({ id: invoice.id, terminalId });
    } else {
      setHeldInvoices((current) => current.filter((entry) => entry.id !== invoice.id));
    }
    setDraftRestoreCandidate(null);
    setDraftsOpen(false);
    toast.success(tr("تمت استعادة المسودة إلى الفاتورة الحالية.", "Draft restored to the current invoice."));
  };

  const removeHeldInvoice = (id: number) => {
    if (persistentHeldInvoices.some((invoice) => invoice.id === id)) {
      deleteDraftMutation.mutate({ id, terminalId });
    } else {
      setHeldInvoices((current) => current.filter((invoice) => invoice.id !== id));
      toast.success(tr("تم حذف المسودة.", "Draft deleted."));
    }
  };

  const startPanelResize = (event: React.PointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = paymentPanelWidth;
    const handleMove = (moveEvent: PointerEvent) => setPaymentPanelWidth(Math.max(290, Math.min(520, startWidth - (moveEvent.clientX - startX))));
    const handleEnd = () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleEnd);
    };
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleEnd);
  };

  useEffect(() => {
    const handleKeyboardShortcut = (event: KeyboardEvent) => {
      if (event.shiftKey && event.key === "F8" && !closeCashRegisterMutation.isPending) {
        event.preventDefault();
        requestShiftClose();
      }
    };
    window.addEventListener("keydown", handleKeyboardShortcut);
    return () => window.removeEventListener("keydown", handleKeyboardShortcut);
  }, [closeCashRegisterMutation.isPending]);

  if (loading || registerQuery.isLoading) return <div className="min-h-screen bg-[#e5e7e8]" />;

  if (!terminal || !openShift) {
    return (
      <main dir={dir} className="flex min-h-screen items-center justify-center bg-[#eef3f6] p-5">
        <section className="w-full max-w-md rounded-sm border border-[#b7c9d4] bg-white p-8 text-center shadow-xl">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-sm bg-[#e3f0f8] text-[#2f8ac0]">
            <LockKeyhole className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-bold text-slate-800">{tr("لا توجد وردية مفتوحة للمحطة", "No open shift for this terminal")}</h1>
          <p className="mt-2 text-sm text-slate-500">
            {tr("افتح سجل المحطة أولاً للانتقال إلى واجهة البيع.", "Open the terminal register before entering the sales screen.")}
          </p>
          <Button onClick={() => navigate(isMasdarPosRoute ? "/masdar-pos" : "/point-of-sale/terminals")} className="mt-6 rounded-sm bg-[#3a91c7] hover:bg-[#287eae]">
            {tr("العودة إلى المحطات", "Back to terminals")}
          </Button>
        </section>
      </main>
    );
  }

  return (
    <main dir={dir} className={`min-h-screen overflow-x-auto font-sans ${isMasdarPosRoute ? "bg-[#e7edf3] text-[#19314d]" : "bg-[#e6e7e7] text-[#4c5960]"}`}>
      {isMasdarPosRoute && isPhone && !fullRegister ? (
        <MposPhoneShift
          dir={dir}
          tr={tr}
          total={money(Number(shiftSummaryQuery.data?.summary.total ?? 0))}
          invoices={shiftSummaryQuery.data?.summary.salesCount ?? 0}
          refreshing={shiftSummaryQuery.isFetching}
          error={shiftSummaryQuery.isError}
          payments={shiftPaymentSummary.rows.map((row) => ({ ...row, value: money(row.value) }))}
          cash={[
            [tr("النقد الافتتاحي", "Opening cash"), money(Number(openShift.openingBalance ?? 0))],
            [tr("المبيعات النقدية", "Cash sales"), money(Number(shiftSummaryQuery.data?.summary.cashTotal ?? 0))],
            [tr("النقد المتوقع", "Expected cash"), money(Number(openShift.openingBalance ?? 0) + Number(shiftSummaryQuery.data?.summary.cashTotal ?? 0)), "strong"],
          ]}
          details={[
            [tr("الخصومات", "Discounts"), money(Number(shiftSummaryQuery.data?.summary.discountTotal ?? 0))],
            [tr("المحطة", "Terminal"), `${currentTerminalName} · ${terminal.code}`],
            [tr("الفرع", "Branch"), currentBranchName],
            [tr("الكاشير", "Cashier"), admin?.name || admin?.username || "—"],
            [tr("وقت الافتتاح", "Opened"), openShift.openedAt ? new Date(openShift.openedAt).toLocaleString(isArabic ? "ar-BH-u-nu-latn" : "en-GB", { dateStyle: "short", timeStyle: "short" }) : "—"],
            [tr("المدة", "Duration"), shiftDuration],
          ]}
          deliveries={activeDeliveryCount}
          lateDeliveries={lateDeliveryCount}
          bell={<NotificationBell />}
          onBack={() => navigate(`/masdar-pos/sale?terminalId=${terminalId}`)}
          onRefresh={() => { void shiftSummaryQuery.refetch(); void registerQuery.refetch(); }}
          onSales={() => navigate(`/masdar-pos/sales?terminalId=${terminalId}`)}
          onDeliveries={() => setDeliveryTrackerOpen(true)}
          onFullScreen={() => setFullRegister(true)}
          onEndShift={requestShiftClose}
        />
      ) : <div className={isMasdarPosRoute ? "min-w-[960px]" : "min-w-[1280px]"}>
        {isMasdarPosRoute && isPhone ? <button type="button" onClick={() => setFullRegister(false)} className="fixed bottom-3 start-3 z-40 h-11 rounded bg-[#1c5d90] px-4 text-sm font-bold text-white shadow-lg">{tr("العودة إلى بيانات الوردية", "Back to shift data")}</button> : null}
        <header dir="ltr" className={`flex items-center text-[10px] font-semibold ${isMasdarPosRoute ? "h-14 border-b border-[#08233e] bg-gradient-to-r from-[#081d35] via-[#10436e] to-[#176797] text-white shadow-[0_3px_12px_rgba(8,29,53,0.24)]" : "h-9 border-y border-[#6b8592] bg-[#cfd3d3] text-[#34434a]"}`}>
          <button
            type="button"
            onClick={() => navigate(isMasdarPosRoute ? "/masdar-pos" : "/point-of-sale/terminals")}
            className={`flex h-full items-center justify-center gap-1 px-3 text-[11px] font-bold text-white transition ${isMasdarPosRoute ? "border-r border-white/15 bg-white/10 hover:bg-white/20" : "border-r border-[#6b8592] bg-[#186a9f] hover:bg-[#0e5888]"}`}
            aria-label={tr("الرئيسية", "Home")}
          >
            {isMasdarPosRoute ? <img src={MPOS_LOGO_URL} alt="MPos" className="h-9 w-9 rounded-lg object-cover shadow-sm" /> : <Home className="h-3.5 w-3.5" />}
            <span>{isMasdarPosRoute ? "MPos" : tr("الرئيسية", "Home")}</span>
          </button>
          {isMasdarPosRoute ? (
            <div dir={dir} className="flex min-w-0 flex-1 items-center justify-center gap-2 px-3 sm:gap-3">
              <div className="flex min-w-0 items-center gap-2 rounded-xl border border-sky-200/25 bg-white/10 px-2.5 py-1.5 shadow-[0_6px_18px_rgba(3,18,35,0.18)]" title={tr("الفرع الحالي", "Current branch")}>
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-cyan-300/15 text-cyan-100"><Building2 className="h-4 w-4" /></span>
                <span className="min-w-0 leading-tight">
                  <span className="block text-[8px] font-bold uppercase tracking-[0.12em] text-sky-200">{tr("الفرع الحالي", "Current branch")}</span>
                  <span className="block max-w-40 truncate text-[11px] font-black text-white">{branchesQuery.isLoading ? tr("جارٍ التحميل…", "Loading…") : currentBranchName}</span>
                </span>
              </div>
              <div className="flex min-w-0 items-center gap-2 rounded-xl border border-emerald-200/25 bg-emerald-300/10 px-2.5 py-1.5 shadow-[0_6px_18px_rgba(3,18,35,0.18)]" title={tr("المحطة الحالية", "Current terminal")}>
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-300/15 text-emerald-100"><MonitorSmartphone className="h-4 w-4" /></span>
                <span className="min-w-0 leading-tight">
                  <span className="block text-[8px] font-bold uppercase tracking-[0.12em] text-emerald-100">{tr("المحطة الحالية", "Current terminal")}</span>
                  <span className="block max-w-44 truncate text-[11px] font-black text-white">{currentTerminalName}</span>
                </span>
                <span dir="ltr" className="rounded-md border border-white/15 bg-[#071d33]/35 px-1.5 py-1 font-mono text-[9px] font-bold text-sky-50">{terminal.code}</span>
              </div>
              {allHeldInvoices.length > 0 && <span className="rounded-full bg-[#fff0d6] px-1.5 py-0.5 text-[9px] font-black text-[#9b6213]" title={tr("مسودات الفواتير الخاصة بهذه المحطة", "Invoice drafts for this terminal")}>{allHeldInvoices.length} {tr("مسودة", "drafts")}</span>}
              <span className="hidden text-[10px] font-bold text-sky-100 xl:inline">{tr("وردية مفتوحة", "Open shift")}</span>
              <span className="rounded-md bg-white/15 px-1.5 py-1 font-mono text-[9px] text-white" title={tr("مدة الوردية الحالية", "Current shift duration")}>{tr("المدة", "Duration")}: {shiftDuration}</span>
            </div>
          ) : (
            <div dir={dir} className="flex flex-1 items-center justify-center gap-3">
              <span className="font-bold">{currentTerminalName}</span>
              {allHeldInvoices.length > 0 && <span className="rounded-full bg-[#fff0d6] px-1.5 py-0.5 text-[9px] font-black text-[#9b6213]" title={tr("مسودات الفواتير الخاصة بهذه المحطة", "Invoice drafts for this terminal")}>{allHeldInvoices.length} {tr("مسودة", "drafts")}</span>}
              <span className="text-[#6c7d84]">{terminal.code} · {tr("وردية مفتوحة", "Open shift")}</span>
              <span className="rounded-sm bg-[#e3f0f7] px-1.5 py-0.5 font-mono text-[#206c99]" title={tr("مدة الوردية الحالية", "Current shift duration")}>{tr("المدة", "Duration")}: {shiftDuration}</span>
            </div>
          )}
          <div dir={dir} className={`flex h-full items-center gap-2 px-2.5 ${isMasdarPosRoute ? "border-s border-white/15" : "border-s border-[#aabcc5]"}`}>
            <NotificationBell />
            <div className={`flex items-center gap-1.5 ${isMasdarPosRoute ? "text-white" : "text-[#34434a]"}`} title={tr("المستخدم الحالي", "Current user")}>
              <UserRound className={`h-3.5 w-3.5 ${isMasdarPosRoute ? "text-sky-200" : "text-[#1e6c9c]"}`} />
              <span className="max-w-28 truncate font-bold">{admin?.name || admin?.username || tr("مستخدم", "User")}</span>
            </div>
            <button type="button" onClick={requestShiftClose} className="flex h-6 items-center gap-1 border border-[#b9556e] bg-[#d95c81] px-2 text-[10px] font-bold text-white transition hover:bg-[#bd3e63]" aria-label={tr("إنهاء الوردية", "End shift")}>
              <LogOut className="h-3.5 w-3.5" />
              <span>{tr("إنهاء الوردية", "End shift")}</span>
            </button>
          </div>
        </header>

        <div dir="ltr" className={`grid gap-px shadow-[0_1px_2px_rgba(0,0,0,0.18)] ${isMasdarPosRoute ? "bg-[#9db5c7]" : "bg-[#aebfc8]"}`} style={{ gridTemplateColumns: `minmax(0,1fr) 84px ${paymentPanelWidth}px 176px` }}>
          <section dir={dir} className="flex min-h-[728px] min-w-0 flex-col bg-white">
            <div className="border-b border-[#b9cbd3] bg-white">
              <div ref={customerPickerRef} dir={dir} className="relative ms-auto flex h-7 w-full max-w-[760px] items-stretch border-b border-s border-[#c6d0d4] bg-white shadow-inner">
                <span className="flex shrink-0 items-center border-e border-[#c6d0d4] bg-[#e8e8e8] px-3 text-xs font-bold text-[#36434a]">{tr("اسم العميل", "Customer")}</span>
                <div className="relative min-w-0 flex-1">
                  <Input value={customerSearch} onChange={(event) => { setCustomerSearch(event.target.value); setSelectedCustomerId(""); setCustomerMenuOpen(true); }} onFocus={() => setCustomerMenuOpen(true)} placeholder={tr("اختر أو ابحث عن عميل", "Select or search a customer")} className="h-full rounded-none border-0 bg-white px-2 text-right text-xs shadow-none focus-visible:ring-0" aria-label={tr("اختيار اسم العميل", "Select customer name")} />
                  {customerMenuOpen && (
                    <div className="absolute inset-x-0 top-[calc(100%+2px)] z-50 max-h-64 overflow-y-auto border border-[#94b5c7] bg-white text-right shadow-xl">
                      <div className="sticky top-0 grid grid-cols-[minmax(0,1fr)_116px_118px] border-b border-[#d7e1e5] bg-[#e7f1f6] px-3 py-1.5 text-[10px] font-bold text-[#527181]">
                        <span>{tr("اسم العميل", "Customer")}</span><span className="text-center">{tr("الهاتف", "Phone")}</span><span className="text-center">{tr("رصيد الآجل", "Deferred balance")}</span>
                      </div>
                      {visibleCustomers.length ? visibleCustomers.map((customer) => (
                        <button key={customer.id} type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => selectCustomer(customer)} className="grid w-full grid-cols-[minmax(0,1fr)_116px_118px] items-center border-b border-[#edf1f2] px-3 py-2 text-xs transition hover:bg-[#e6f3fa]">
                          <span className="truncate text-right font-semibold text-[#34444c]">{customer.name}</span>
                          <span dir="ltr" className="text-center text-[10px] text-[#718188]">{customer.phone}</span>
                          <span dir="ltr" className={`text-center text-[10px] font-bold ${customer.hasDeferredAccount ? "text-[#207e56]" : "text-[#a2adb2]"}`}>{customer.hasDeferredAccount ? money(Number(customer.deferredBalance || 0)) : "—"}</span>
                        </button>
                      )) : <p className="px-3 py-3 text-xs text-[#819097]">{tr("لا توجد نتائج مطابقة", "No matching customers")}</p>}
                    </div>
                  )}
                </div>
                <button type="button" onClick={() => { setCustomerMenuOpen(false); setNewCustomerOpen(true); }} className="flex w-8 shrink-0 items-center justify-center bg-[#2a8bc5] text-white transition hover:bg-[#1775ad]" aria-label={tr("إضافة عميل جديد", "Add new customer")}><UserPlus className="h-4 w-4" /></button>
              </div>
              <div className="flex h-9 items-center px-2">
              <button
                type="button"
                onClick={openAddProductDialog}
                className="flex h-7 w-7 shrink-0 items-center justify-center bg-[#2a8bc5] text-white transition hover:bg-[#1775ad]"
                aria-label={tr("إضافة صنف جديد", "Add a new item")}
                title={tr("إضافة صنف جديد", "Add a new item")}
              >
                <Plus className="h-4 w-4" />
              </button>
              <div ref={productSearchRef} className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6d9ebb]" />
                <Input
                  ref={productSearchInputRef}
                  value={search}
                  onChange={(event) => { setSearch(event.target.value); setProductMenuOpen(true); }}
                  onFocus={() => setProductMenuOpen(true)}
                  placeholder={tr("كود الصنف / اسم المنتج", "Item code / product name")}
                  className="h-8 border-0 bg-transparent pe-8 text-right text-xs shadow-none placeholder:text-[#a0adb3] focus-visible:ring-0"
                />
                {productMenuOpen && search.trim() && (
                  <div className="absolute inset-x-0 top-[calc(100%+3px)] z-40 overflow-hidden border border-[#94b5c7] bg-white shadow-xl">
                    <div dir={dir} className="grid grid-cols-[80px_minmax(0,1fr)_74px_130px] bg-[#e7f1f6] px-3 py-1.5 text-[10px] font-bold text-[#527181]">
                      <span className="text-center">{tr("المخزون", "Stock")}</span><span className="text-right">{tr("اسم الصنف", "Item name")}</span><span className="text-center">{tr("الوحدة", "Unit")}</span><span className="text-left">{tr("الباركود", "Barcode")}</span>
                    </div>
                    {visibleProducts.length ? visibleProducts.map((product) => (
                      <button key={product.id} type="button" onClick={() => addProduct(product)} className="grid w-full grid-cols-[80px_minmax(0,1fr)_74px_130px] items-center border-t border-[#e4ecef] px-3 py-2 text-[11px] transition hover:bg-[#e4f3fb]">
                        <span dir="ltr" className="text-center font-bold text-[#2c83b7]">{product.stockQuantity ?? 0}</span>
                        <span dir={dir} className="truncate text-right font-semibold text-[#35454d]">{isArabic ? product.name : product.nameEn || product.name}</span>
                        <span dir={dir} className="text-center font-semibold text-[#52666f]">{product.unitLabel || tr("قطعة", "Piece")}</span>
                        <span dir="ltr" className="text-left font-mono text-[#647982]">{product.barcode || product.productCode || "—"}</span>
                      </button>
                    )) : <p className="px-3 py-3 text-center text-xs text-[#7c8d94]">{tr("لا توجد أصناف مطابقة", "No matching items")}</p>}
                  </div>
                )}
              </div>
              </div>
            </div>

            <div dir="ltr" className={`grid grid-cols-[98px_78px_104px_86px_72px_minmax(0,1fr)] text-center text-[11px] font-bold text-white ${isMasdarPosRoute ? "bg-gradient-to-r from-[#0a2747] via-[#155c90] to-[#1980b1] shadow-[inset_0_-2px_0_rgba(0,0,0,0.16)]" : "bg-[#2f89c2]"}`}>
              <span className="border-r border-white/20 py-1.5">{tr("المجموع", "Total")}</span>
              <span className="border-r border-white/20 py-1.5">{tr("الخصم", "Saving")}</span>
              <span className="border-r border-white/20 py-1.5">{tr("السعر", "Price")}</span>
              <span className="border-r border-white/20 py-1.5">{tr("الكمية", "Qty")}</span>
              <span className="border-r border-white/20 py-1.5">{tr("الوحدة", "Unit")}</span>
              <span className="py-1.5">{tr("المنتج", "Product")}</span>
            </div>

            <div dir="ltr" className="flex-1 overflow-hidden border-b border-[#c8d4d9]">
              {invoiceRows.map((item, index) => (
                <div
                  key={item ? item.id : `empty-${index}`}
                  className={`grid h-[35px] grid-cols-[98px_78px_104px_86px_72px_minmax(0,1fr)] items-center border-b border-[#d8dddf] text-[11px] ${index % 2 ? "bg-[#e8e8e8]" : "bg-[#fafafa]"}`}
                >
                  {item ? (
                    <>
                      <span className="border-r border-[#d8dddf] text-center font-semibold" dir="ltr">{money(getLinePricing(item).total)}</span>
                      <span className={`border-r border-[#d8dddf] text-center text-[10px] font-bold ${getLinePricing(item).discountAmount > 0 ? "text-[#c5486b]" : "text-[#7f9097]"}`} dir="ltr">{getLinePricing(item).discountAmount > 0 ? `−${money(getLinePricing(item).discountAmount)}` : "—"}</span>
                      <span className="border-r border-[#d8dddf] text-center" dir="ltr">
                        {getLinePricing(item).isDiscounted && <span className="me-1 text-[9px] font-bold text-[#d65a79] line-through">{money(getLinePricing(item).baseUnitPrice)}</span>}
                        <span className={getLinePricing(item).isDiscounted ? "font-bold text-[#d65a79]" : ""}>{money(getLinePricing(item).unitPrice)}</span>
                      </span>
                      <div className="flex h-full items-center justify-center gap-1 border-r border-[#d8dddf]" dir="ltr">
                        <button type="button" onClick={() => setQuantity(item.id, -1)} className="grid h-5 w-5 place-items-center text-[#2e89c2] hover:bg-[#d8edf9]" aria-label={tr("إنقاص الكمية", "Decrease quantity")}><Minus className="h-3 w-3" /></button>
                        <span className="w-5 text-center">{item.quantity}</span>
                        <button type="button" onClick={() => setQuantity(item.id, 1)} className="grid h-5 w-5 place-items-center text-[#2e89c2] hover:bg-[#d8edf9]" aria-label={tr("زيادة الكمية", "Increase quantity")}><Plus className="h-3 w-3" /></button>
                      </div>
                      <span className="border-r border-[#d8dddf] text-center" dir={dir}>{item.unitLabel || tr("قطعة", "Piece")}</span>
                      <div dir={dir} className="flex min-w-0 items-center gap-2 px-3 text-right">
                        <button type="button" onClick={() => removeItem(item.id)} className="text-[#df5d87] hover:text-[#bf3d68]" aria-label={tr("حذف الصنف", "Remove item")}><Trash2 className="h-3.5 w-3.5" /></button>
                        <span className="truncate font-semibold">{isArabic ? item.name : item.nameEn || item.name}</span>
                        {getLinePricing(item).hasActiveOffer && <span className="shrink-0 rounded-sm bg-[#fce4eb] px-1 py-0.5 text-[8px] font-bold text-[#c5486b]">{tr(`خصم ${getLinePricing(item).discountPercent}%`, `${getLinePricing(item).discountPercent}% off`)}</span>}
                        {getLinePricing(item).hasQuantityPricing && <span className="shrink-0 rounded-sm bg-[#e4f3fb] px-1 py-0.5 text-[8px] font-bold text-[#1975a8]">{getLinePricing(item).appliedTierLabel ? tr(`شريحة ${getLinePricing(item).appliedTierLabel}`, `Tier ${getLinePricing(item).appliedTierLabel}`) : tr("سعر كمية", "Quantity price")}</span>}
                      </div>
                    </>
                  ) : (
                    <>
                      <span className="border-r border-[#d8dddf]" /><span className="border-r border-[#d8dddf]" /><span className="border-r border-[#d8dddf]" /><span className="border-r border-[#d8dddf]" /><span className="border-r border-[#d8dddf]" /><span />
                    </>
                  )}
                </div>
              ))}
            </div>

            <div dir="ltr" className={`grid grid-cols-4 border-b text-center text-[10px] ${isMasdarPosRoute ? "border-[#b8cad8] bg-[#f4f8fb]" : "border-[#b5c9d2] bg-white"}`}>
              <div dir={dir} className="border-r border-[#dde4e7] py-2"><p>{tr("رسوم توصيل", "Delivery fee")}</p><b dir="ltr">0.000</b></div>
              <div dir={dir} className="border-r border-[#dde4e7] py-2"><p>{tr("النظام الضريبي", "Tax")}</p><b dir="ltr">0.000</b></div>
              <label dir={dir} className="border-r border-[#dde4e7] py-1"><p>{tr("الخصم", "Discount")}</p><Input value={discount} onChange={(event) => setDiscount(event.target.value)} inputMode="decimal" className="mx-auto h-5 w-20 rounded-none border-0 bg-transparent p-0 text-center text-[11px] font-bold shadow-none focus-visible:ring-0" aria-label={tr("خصم الفاتورة", "Invoice discount")} /></label>
              <button type="button" dir={dir} onClick={() => { setCouponInput(appliedCouponCode); setCouponDialogOpen(true); }} className="py-2 transition hover:bg-[#eef7fb] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#2f89c2]" aria-label={tr("إدخال كوبون الخصم", "Enter discount coupon")}><p>{tr("كوبون", "Coupon")}</p><b dir="ltr" className={appliedCouponDiscount > 0 ? "text-[#c5486b]" : ""}>{appliedCouponDiscount > 0 ? `−${money(appliedCouponDiscount)}` : money(0)}</b></button>
            </div>
            <div dir={dir} className={`flex h-12 items-center justify-center text-center ${isMasdarPosRoute ? "border-y border-[#c7d7e2] bg-gradient-to-r from-[#e6f0f7] via-white to-[#e6f0f7]" : "bg-white"}`}>
              <div>
                <p className={`text-[11px] font-bold ${isMasdarPosRoute ? "text-[#12395b]" : "text-[#263941]"}`}>{tr("الإجمالي", "Total")}</p>
                <p dir="ltr" className={`text-[29px] font-extrabold leading-7 ${isMasdarPosRoute ? "text-[#0c5d8f]" : "text-[#246e9d]"}`}>{money(totalDue)}</p>
              </div>
            </div>
            <div dir="ltr" className={`grid grid-cols-[1fr_1.7fr] gap-1 p-1 ${isMasdarPosRoute ? "bg-[#d7e4ed]" : "bg-[#dce7eb]"}`}>
              <button type="button" onClick={requestInvoiceCancellation} className={`h-8 text-[11px] font-bold text-white transition active:scale-[0.98] ${isMasdarPosRoute ? "bg-[#df5d87] shadow-[inset_0_-2px_0_rgba(132,26,63,0.35)] hover:bg-[#c9436e]" : "bg-[#e15883] hover:bg-[#c9436e]"}`}>{tr("إلغاء F4", "Cancel F4")}</button>
              <button type="button" onClick={holdCurrentInvoice} className={`h-8 text-[11px] font-bold text-white transition active:scale-[0.98] ${isMasdarPosRoute ? "bg-[#135c92] shadow-[inset_0_-2px_0_rgba(6,48,79,0.35)] hover:bg-[#0d4774]" : "bg-[#2d8dc8] hover:bg-[#1d77b1]"}`}>{tr("وقف التنفيذ F7", "Hold F7")}</button>
            </div>
          </section>

          <aside dir={dir} className="min-h-[728px] bg-white pt-1 text-center">
            <div className="bg-[#6e9eb9] py-1 text-[10px] font-semibold text-white">{tr("النقد السريع", "Quick cash")}</div>
            {QUICK_CASH.map((amount) => (
              <button key={amount} type="button" onClick={() => setTendered(Number(amount))} className="block w-full border-b border-white bg-[#79adcf] py-1.5 text-[11px] text-white transition hover:bg-[#3e89bb]" dir="ltr">{amount}</button>
            ))}
            <button type="button" onClick={() => setTendered(0)} className="mt-8 w-[calc(100%-10px)] bg-[#df5d87] py-1 text-[10px] font-semibold text-white transition hover:bg-[#c54670]">{tr("مسح", "Clear")}</button>
          </aside>

          <section dir={dir} className="relative min-h-[728px] max-h-[calc(100vh-36px)] overflow-y-auto bg-white px-3 pb-20 pt-4">
            <button type="button" onPointerDown={startPanelResize} className="absolute inset-y-0 -start-1.5 z-20 flex w-3 cursor-col-resize items-center justify-center text-[#70a5c5] hover:bg-[#e5f3fa]" aria-label={tr("اسحب لتكبير أو تصغير لوحة الدفع", "Drag to resize payment panel")} title={tr("اسحب يميناً للتصغير ويساراً للتكبير", "Drag right to shrink and left to expand")}><GripVertical className="h-4 w-4" /></button>
            <div className="mb-3 overflow-hidden border border-[#b9cdda] bg-[#f6fbfe]">
              <div className="flex items-center justify-between border-b border-[#d3e1e7] bg-[#e3f1f7] px-2 py-1.5 text-[10px] font-bold text-[#35667f]">
                <span>{tr("تنفيذ الطلب", "Order fulfillment")}</span>
                <span className="text-[#6b8490]">{fulfillmentType === "instant" ? tr("فورية", "Instant") : tr("توصيل طلبات", "Delivery")}</span>
              </div>
              <div className="grid grid-cols-2 gap-1 p-1.5">
                <button type="button" onClick={() => { setFulfillmentType("instant"); setSelectedDriverId(""); }} className={`flex h-9 items-center justify-center gap-1 rounded-sm text-[10px] font-bold transition ${fulfillmentType === "instant" ? "bg-[#2f8fc6] text-white shadow-sm" : "bg-white text-[#51626a] hover:bg-[#e7f3f8]"}`}><Zap className="h-3.5 w-3.5" />{tr("فورية", "Instant")}</button>
                <div className="relative">
                  <button type="button" onClick={() => setFulfillmentType("delivery")} className={`flex h-9 w-full items-center justify-center gap-1 rounded-sm text-[10px] font-bold transition ${fulfillmentType === "delivery" ? "bg-[#2f8fc6] text-white shadow-sm" : "bg-white text-[#51626a] hover:bg-[#e7f3f8]"}`}><Truck className="h-3.5 w-3.5" />{tr("توصيل طلبات", "Delivery")}</button>
                  <button type="button" onClick={(event) => { event.stopPropagation(); setDeliveryTrackerOpen(true); }} className="absolute -end-1.5 -top-1.5 grid h-4.5 min-w-4.5 place-items-center rounded-full border border-white bg-[#df5d87] px-1 text-[9px] font-black leading-none text-white shadow-sm hover:bg-[#c9436e]" aria-label={tr(`عرض ${activeDeliveryCount} طلبات توصيل نشطة`, `Show ${activeDeliveryCount} active delivery orders`)}>{activeDeliveryCount}</button>
                </div>
              </div>
              {fulfillmentType === "delivery" && (
                <div className="border-t border-[#d3e1e7] p-1.5">
                  <label htmlFor="pos-delivery-driver" className="mb-1 block text-[10px] font-semibold text-[#5c727d]">{tr("مندوب التوصيل", "Delivery driver")}</label>
                  <select id="pos-delivery-driver" value={selectedDriverId} onChange={(event) => setSelectedDriverId(event.target.value)} className="h-8 w-full border border-[#bfd0d8] bg-white px-2 text-xs text-[#3e515a] outline-none focus:border-[#2f8fc6]">
                    <option value="">{tr("اختر مندوباً", "Select a driver")}</option>
                    {activeDrivers.map((driver) => <option key={driver.id} value={String(driver.id)}>{driver.name} · {driver.phone}</option>)}
                  </select>
                  {!activeDrivers.length && <p className="mt-1 text-[10px] text-[#bd5268]">{tr("لا يوجد مندوبون مفعّلون حالياً.", "No active drivers are available.")}</p>}
                </div>
              )}
            </div>

            <div dir="ltr" className="grid h-11 grid-cols-[54px_1fr_54px] overflow-hidden border border-[#d2d7d8] text-center">
              <button type="button" onClick={() => setTendered(tendered + 1)} className="bg-[#e8e8e8] text-xl text-[#4e5960] transition hover:bg-[#d9eef8]">+</button>
              <div className="bg-white py-1 text-2xl font-bold text-[#4c5459]" dir="ltr">{money(paymentMethod === "deferred" ? 0 : tendered)}</div>
              <button type="button" onClick={() => setTendered(Math.max(0, tendered - 1))} className="bg-[#e8e8e8] text-xl text-[#4e5960] transition hover:bg-[#d9eef8]">−</button>
            </div>

            <div className="mb-1 mt-3 flex items-center gap-1 px-1 text-[10px] font-bold text-[#4f6b78]"><WalletCards className="h-3.5 w-3.5 text-[#2f8fc6]" />{tr("طرق الدفع", "Payment methods")}</div>
            <div className="mx-auto mt-3 grid max-w-[245px] grid-cols-2 gap-1">
              {PAYMENT_METHODS.map((method) => {
                const Icon = method.icon;
                const active = paymentMethod === method.id;
                return (
                  <button
                    key={method.id}
                    type="button"
                    onClick={() => selectPaymentMethod(method.id)}
                    className={`flex h-8 items-center justify-center gap-1 rounded-md px-1 text-[10px] font-medium transition ${active ? "bg-[#2f8fc6] text-white shadow-sm" : "bg-[#f8f8f8] text-[#4d565b] hover:bg-[#e5f1f7]"}`}
                  >
                    <Icon className="h-3 w-3" />
                    {isArabic ? method.ar : method.en}
                  </button>
                );
              })}
            </div>

            <div className="mt-10 flex items-center justify-between text-[10px] text-[#7c8589]">
              <button type="button" onClick={() => setDraftsOpen(true)} className="relative grid h-7 w-7 place-items-center rounded-sm border border-[#b8d2e1] bg-[#edf7fc] text-[#2f8fc6] transition hover:bg-[#dceff9]" title={tr(`مسودات الفواتير (${allHeldInvoices.length})`, `Invoice drafts (${allHeldInvoices.length})`)} aria-label={tr(`مسودات الفواتير (${allHeldInvoices.length})`, `Invoice drafts (${allHeldInvoices.length})`)}>
                <ReceiptText className="h-4 w-4" />
                {allHeldInvoices.length > 0 && <span className="absolute -end-1.5 -top-1.5 grid min-h-4 min-w-4 place-items-center rounded-full bg-[#d95c81] px-1 text-[8px] font-black text-white">{allHeldInvoices.length}</span>}
              </button>
              <label className="flex items-center gap-1"><input type="checkbox" checked={paymentMethod === "deferred"} onChange={(event) => selectPaymentMethod(event.target.checked ? "deferred" : "cash")} className="h-3.5 w-3.5 accent-[#2f8fc6]" />{tr("آجل", "Credit")}</label>
            </div>

            <div className="mt-2 border border-[#cfd8dc] text-[11px]">
              <div className="grid grid-cols-[1fr_132px] border-b border-[#d7dfe2]"><span className="bg-[#f8fbfc] p-2 text-[#718085]">{tr("الأصناف", "Items")}</span><b dir="ltr" className="border-s border-[#d7dfe2] p-2 text-center font-medium">{cart.length} ({money(totalDue)})</b></div>
              <button type="button" onClick={() => setCouponDialogOpen(true)} className="grid w-full grid-cols-[1fr_132px] border-b border-[#d7dfe2] text-right transition hover:bg-[#fff3f7]"><span className="bg-[#f8fbfc] p-2 text-[#718085]">{tr("كوبون", "Coupon")}</span><b dir="ltr" className="border-s border-[#d7dfe2] p-2 text-center font-medium text-[#c5486b]">{money(Number(couponDiscount))}</b></button>
              <div className="grid grid-cols-[1fr_132px] border-b border-[#d7dfe2]"><span className="bg-[#f8fbfc] p-2 text-[#718085]">{tr("خصم الفاتورة", "Invoice discount")}</span><b dir="ltr" className="border-s border-[#d7dfe2] p-2 text-center font-medium">{money(appliedDiscount)}</b></div>
              <div className="grid grid-cols-[1fr_132px] border-b border-[#d7dfe2]"><span className="bg-[#fff7e8] p-2 font-semibold text-[#9a6519]">{tr("إجمالي المبلغ الموفر", "Total savings")}</span><b dir="ltr" className="border-s border-[#d7dfe2] bg-[#fffaf0] p-2 text-center font-bold text-[#b37215]">{money(totalSavings)}</b></div>
              <div className="grid grid-cols-[1fr_132px] border-b border-[#d7dfe2]"><span className="bg-[#f8fbfc] p-2 text-[#718085]">{tr("إجمالي المستحق", "Amount due")}</span><b dir="ltr" className="border-s border-[#d7dfe2] p-2 text-center font-medium">{money(totalDue)}</b></div>
              <div className="grid grid-cols-[1fr_132px] border-b border-[#d7dfe2]"><span className="bg-[#f8fbfc] p-2 text-[#718085]">{paymentMethod === "deferred" ? tr("المبلغ المضاف للآجل", "Added to deferred") : tr("إجمالي الدفع", "Payment total")}</span><b dir="ltr" className="border-s border-[#d7dfe2] p-2 text-center font-medium">{money(paymentMethod === "deferred" ? totalDue : tendered)}</b></div>
              <div className="grid grid-cols-[1fr_132px]"><span className="bg-[#f8fbfc] p-2 text-sm font-bold text-[#546066]">{paymentMethod === "cash" ? tr("الباقي للعميل", "Customer change") : tr("الباقي", "Change")}</span><b dir="ltr" className="border-s border-[#d7dfe2] p-2 text-center text-base">{money(paymentMethod === "cash" ? change : 0)}</b></div>
            </div>

            <label className="mt-4 block text-[10px] text-[#818c90]" htmlFor="pos-sale-note">{tr("ملاحظة البيع", "Sale note")}</label>
            <textarea id="pos-sale-note" value={saleNote} onChange={(event) => setSaleNote(event.target.value)} className="mt-1 h-[74px] w-full resize-none border border-[#e0e4e5] bg-[#fafafa] p-2 text-xs outline-none focus:border-[#2f8fc6]" />
            <div className="absolute inset-x-3 bottom-2">
              <button type="button" disabled={completeSaleMutation.isPending} onClick={completeSale} className={`h-14 w-full text-sm font-semibold text-white transition active:scale-[0.99] disabled:cursor-wait disabled:opacity-70 ${isMasdarPosRoute ? "bg-[#1f9a64] shadow-[inset_0_-3px_0_rgba(10,88,51,0.42)] hover:bg-[#168152]" : "bg-[#72a8cd] hover:bg-[#4d92c2]"}`}>{completeSaleMutation.isPending ? tr("جارٍ إتمام البيع…", "Completing sale…") : paymentMethod === "deferred" ? tr("إضافة إلى الحساب الآجل", "Add to deferred account") : tr("دفع Shift", "Pay Shift")}</button>
            </div>
          </section>

          <aside dir={dir} className="flex min-h-[728px] min-h-0 flex-col overflow-hidden bg-[#f9faf9]">
            <div className="bg-[#2f89c2] px-2 py-2 text-center text-[11px] font-bold text-white">{tr(`الأصناف (${filteredProducts.length})`, `Items (${filteredProducts.length})`)}</div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
              <div className="space-y-2">
              {filteredProducts.length ? filteredProducts.map((product) => (
                <button key={product.id} type="button" onClick={() => addProduct(product)} className="block w-full overflow-hidden border border-[#bdcbd2] bg-white text-right shadow-sm transition hover:border-[#2f89c2] hover:shadow-md">
                  <div className="h-20 bg-[#eef1f1]">
                    {product.imageUrl ? <img src={product.imageUrl} alt="" className="h-full w-full object-contain" /> : <div className="flex h-full items-center justify-center text-[#aebabe]"><ShoppingBag className="h-8 w-8" /></div>}
                  </div>
                  <div dir="ltr" className="flex items-center justify-between bg-[#2f89c2] px-1 py-0.5 text-[11px] font-bold text-white">
                    <span>{money(getLinePricing({ ...product, quantity: 1 }).unitPrice)}</span>
                    {getLinePricing({ ...product, quantity: 1 }).hasActiveOffer && <span className="rounded-sm bg-white/20 px-1 text-[8px]">{tr(`خصم ${getLinePricing({ ...product, quantity: 1 }).discountPercent}%`, `${getLinePricing({ ...product, quantity: 1 }).discountPercent}% off`)}</span>}
                    {getLinePricing({ ...product, quantity: 1 }).hasQuantityPricing && <span className="rounded-sm bg-white/20 px-1 text-[8px]">{tr("سعر كمية", "Qty price")}</span>}
                  </div>
                  {getLinePricing({ ...product, quantity: 1 }).hasActiveOffer && <div dir="ltr" className="bg-[#fdf0f4] px-1 py-0.5 text-left text-[9px] font-semibold text-[#c5486b] line-through">{money(getLinePricing({ ...product, quantity: 1 }).baseUnitPrice)}</div>}
                  <p className="min-h-8 p-1 text-center text-[10px] leading-3 text-[#48555b]">{isArabic ? product.name : product.nameEn || product.name}</p>
                </button>
              )) : <div className="p-4 text-center text-xs text-[#94a1a6]"><PackageSearch className="mx-auto mb-2 h-7 w-7" />{tr("لا توجد أصناف مطابقة", "No matching items")}</div>}
              </div>
            </div>
            <div className="border-t border-[#bdcbd2] bg-white px-1 py-2">
              <div className="mb-1 flex items-center justify-center gap-1 text-[10px] font-semibold text-[#3c6f8e]"><ReceiptText className="h-3.5 w-3.5" />{tr("فئات الأصناف", "Item categories")}</div>
              <div className="flex gap-1 overflow-x-auto pb-1">
                <button type="button" onClick={() => setSelectedCategoryId("all")} className={`shrink-0 border px-2 py-1 text-[10px] transition ${selectedCategoryId === "all" ? "border-[#2f89c2] bg-[#2f89c2] text-white" : "border-[#c5d2d8] bg-white text-[#53666f] hover:bg-[#e7f3f8]"}`}>{tr("الكل", "All")}</button>
                <button type="button" onClick={() => setOfferOnly((value) => !value)} className={`shrink-0 border px-2 py-1 text-[10px] transition ${offerOnly ? "border-[#c5486b] bg-[#fce4eb] text-[#ae3658]" : "border-[#c5d2d8] bg-white text-[#53666f] hover:bg-[#fff1f5]"}`}>{tr("العروض فقط", "Offers only")}</button>
                {categories.map((category) => <button key={category.id} type="button" onClick={() => setSelectedCategoryId(String(category.id))} className={`shrink-0 border px-2 py-1 text-[10px] transition ${selectedCategoryId === String(category.id) ? "border-[#2f89c2] bg-[#2f89c2] text-white" : "border-[#c5d2d8] bg-white text-[#53666f] hover:bg-[#e7f3f8]"}`}>{category.name}</button>)}
              </div>
            </div>
          </aside>
        </div>
      </div>}

      <Dialog open={addProductDialogOpen} onOpenChange={(open) => { if (!createProductMutation.isPending) setAddProductDialogOpen(open); }}>
        <DialogContent dir={dir} className="max-h-[88vh] max-w-2xl overflow-y-auto border-[#9cb7c5] bg-[#fbfdfe] p-0">
          <DialogHeader className="border-b border-[#c8d9e2] bg-[#2f89c2] px-6 py-4 text-white">
            <DialogTitle className="flex items-center gap-2 text-base text-white"><ShoppingBag className="h-5 w-5" />{tr("إضافة صنف جديد", "Add a new item")}</DialogTitle>
          </DialogHeader>
          <form onSubmit={submitNewProduct} className="space-y-4 p-5 sm:p-6">
            <p className="text-xs leading-5 text-[#65777f]">{tr("أدخل بيانات الصنف الأساسية. سيُحفظ الصنف ويُضاف مباشرة إلى الفاتورة الحالية.", "Enter the essential item details. The item will be saved and added directly to the current invoice.")}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-xs font-medium text-[#43545d] sm:col-span-2">
                <span>{tr("اسم الصنف بالعربية", "Item name")}</span>
                <Input required autoFocus value={newProductForm.name} onChange={(event) => setNewProductForm((current) => ({ ...current, name: event.target.value }))} placeholder={tr("مثال: مياه معدنية", "Example: Mineral water")} className="h-10 border-[#c9d9e0] bg-white text-sm focus-visible:ring-[#2f89c2]" />
              </label>
              <label className="space-y-1 text-xs font-medium text-[#43545d]">
                <span>{tr("الاسم بالإنجليزية", "English name")}</span>
                <Input value={newProductForm.nameEn} onChange={(event) => setNewProductForm((current) => ({ ...current, nameEn: event.target.value }))} placeholder={tr("اختياري", "Optional")} className="h-10 border-[#c9d9e0] bg-white text-sm focus-visible:ring-[#2f89c2]" />
              </label>
              <label className="space-y-1 text-xs font-medium text-[#43545d]">
                <span>{tr("السعر", "Price")}</span>
                <Input required value={newProductForm.price} onChange={(event) => setNewProductForm((current) => ({ ...current, price: event.target.value }))} inputMode="decimal" placeholder="0.000" dir="ltr" className="h-10 border-[#c9d9e0] bg-white text-sm focus-visible:ring-[#2f89c2]" />
              </label>
              <label className="space-y-1 text-xs font-medium text-[#43545d]">
                <span>{tr("التصنيف", "Category")}</span>
                <select value={newProductForm.categoryId} onChange={(event) => setNewProductForm((current) => ({ ...current, categoryId: event.target.value }))} className="h-10 w-full rounded-md border border-[#c9d9e0] bg-white px-3 text-sm text-[#43545d] outline-none transition focus:border-[#2f89c2] focus:ring-2 focus:ring-[#2f89c2]/20">
                  <option value="">{tr("بدون تصنيف", "No category")}</option>
                  {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                </select>
              </label>
              <label className="space-y-1 text-xs font-medium text-[#43545d]">
                <span>{tr("رقم المنتج", "Product code")}</span>
                <Input value={newProductForm.productCode} onChange={(event) => setNewProductForm((current) => ({ ...current, productCode: event.target.value }))} placeholder={tr("اختياري وفريد", "Optional and unique")} dir="ltr" className="h-10 border-[#c9d9e0] bg-white text-sm focus-visible:ring-[#2f89c2]" />
              </label>
              <label className="space-y-1 text-xs font-medium text-[#43545d]">
                <span>{tr("الباركود", "Barcode")}</span>
                <Input value={newProductForm.barcode} onChange={(event) => setNewProductForm((current) => ({ ...current, barcode: event.target.value }))} placeholder={tr("اختياري وفريد", "Optional and unique")} dir="ltr" className="h-10 border-[#c9d9e0] bg-white text-sm focus-visible:ring-[#2f89c2]" />
              </label>
              <label className="space-y-1 text-xs font-medium text-[#43545d]">
                <span>{tr("وحدة القياس", "Unit")}</span>
                <Input value={newProductForm.unitLabel} onChange={(event) => setNewProductForm((current) => ({ ...current, unitLabel: event.target.value }))} placeholder={tr("مثال: قطعة", "Example: Piece")} className="h-10 border-[#c9d9e0] bg-white text-sm focus-visible:ring-[#2f89c2]" />
              </label>
              <label className="space-y-1 text-xs font-medium text-[#43545d]">
                <span>{tr("الرصيد الافتتاحي", "Opening stock")}</span>
                <Input value={newProductForm.stockQuantity} onChange={(event) => setNewProductForm((current) => ({ ...current, stockQuantity: event.target.value }))} inputMode="numeric" placeholder={tr("اختياري", "Optional")} dir="ltr" className="h-10 border-[#c9d9e0] bg-white text-sm focus-visible:ring-[#2f89c2]" />
              </label>
            </div>
            <div className="flex flex-col-reverse justify-end gap-2 border-t border-[#e0e9ed] pt-4 sm:flex-row">
              <button type="button" disabled={createProductMutation.isPending} onClick={() => setAddProductDialogOpen(false)} className="h-10 border border-[#b5c7d0] bg-white px-4 text-sm font-bold text-[#536872] transition hover:bg-[#f3f7f9] disabled:cursor-not-allowed disabled:opacity-60">{tr("إلغاء", "Cancel")}</button>
              <button type="submit" disabled={createProductMutation.isPending} className="h-10 bg-[#2f89c2] px-5 text-sm font-bold text-white transition hover:bg-[#1f73aa] disabled:cursor-not-allowed disabled:opacity-70">{createProductMutation.isPending ? tr("جارٍ الحفظ…", "Saving…") : tr("حفظ وإضافة للفاتورة", "Save and add to invoice")}</button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={deliveryTrackerOpen} onOpenChange={setDeliveryTrackerOpen}>
        <DialogContent dir={dir} className="max-w-2xl border-[#b9cdda] bg-[#f8fbfc] p-0">
          <DialogHeader className="border-b border-[#cfe0e7] bg-[#e3f1f7] px-5 py-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pe-8">
              <DialogTitle className="flex items-center gap-2 text-[#2c6787]"><Truck className="h-5 w-5" />{tr("متابعة طلبات التوصيل", "Delivery order tracking")}</DialogTitle>
              <button type="button" onClick={() => setShowLateOnly((value) => !value)} className={`inline-flex items-center gap-1.5 border px-2.5 py-1 text-[11px] font-bold transition ${showLateOnly ? "border-[#c5486b] bg-[#fff0f4] text-[#ad3659]" : "border-[#a9c5d3] bg-white text-[#36718f] hover:bg-[#f0f8fb]"}`}>
                <Clock3 className="h-3.5 w-3.5" />
                {showLateOnly ? tr(`المتأخرة فقط (${lateDeliveryCount})`, `Late only (${lateDeliveryCount})`) : tr("إظهار المتأخرة فقط", "Show late only")}
              </button>
            </div>
          </DialogHeader>
          <div className="max-h-[60vh] overflow-y-auto p-4">
            {(showLateOnly ? deliveryOrders.filter((order) => {
              const assignedAt = order.assignedAt ?? order.createdAt;
              return order.status !== "delivered" && Date.now() - new Date(assignedAt).getTime() >= DELIVERY_LATE_THRESHOLD_MS;
            }) : deliveryOrders).length ? (
              <div className="space-y-2">
                {(showLateOnly ? deliveryOrders.filter((order) => {
                  const assignedAt = order.assignedAt ?? order.createdAt;
                  return order.status !== "delivered" && Date.now() - new Date(assignedAt).getTime() >= DELIVERY_LATE_THRESHOLD_MS;
                }) : deliveryOrders).map((order) => {
                  const isDelivered = order.status === "delivered";
                  const assignedAt = order.assignedAt ?? order.createdAt;
                  const elapsedMinutes = Math.max(0, Math.floor((Date.now() - new Date(assignedAt).getTime()) / 60_000));
                  const isLate = !isDelivered && elapsedMinutes >= 30;
                  const elapsed = elapsedMinutes >= 60 ? `${Math.floor(elapsedMinutes / 60)} ${tr("ساعة", "h")} ${elapsedMinutes % 60} ${tr("د", "m")}` : `${elapsedMinutes} ${tr("دقيقة", "min")}`;
                  return (
                    <div key={order.saleId} className="grid gap-3 border border-[#cbdbe2] bg-white p-3 text-xs shadow-sm sm:grid-cols-[auto_1fr_auto] sm:items-center">
                      <div className="rounded-sm bg-[#e6f3f9] px-2 py-1 text-center font-black text-[#2675a5]" dir="ltr">{order.orderNumber}</div>
                      <div className="min-w-0">
                        <p className="truncate font-bold text-[#374f5b]">{order.customerName || tr("عميل غير محدد", "Unnamed customer")}</p>
                        <p className="mt-0.5 text-[#74848c]">{tr("المندوب:", "Driver:")} <b className="text-[#4b6470]">{order.driverName || tr("غير مسند", "Unassigned")}</b> · {tr("الإجمالي:", "Total:")} <b dir="ltr">{money(Number(order.total || 0))}</b></p>
                        {order.driverPhone && <div className="mt-2 flex flex-wrap gap-1.5"><a href={`tel:${order.driverPhone}`} className="inline-flex items-center gap-1 border border-[#a6c8d8] bg-[#f0f8fb] px-2 py-1 text-[10px] font-bold text-[#276e90] hover:bg-[#dceff6]"><Phone className="h-3 w-3" />{tr("اتصال", "Call")}</a><a href={`https://wa.me/${String(order.driverPhone).replace(/\D/g, "")}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 border border-[#a6d5bd] bg-[#eefaf3] px-2 py-1 text-[10px] font-bold text-[#257345] hover:bg-[#ddf4e7]"><MessageCircle className="h-3 w-3" />{tr("واتساب", "WhatsApp")}</a></div>}
                      </div>
                      <div className={`flex items-center justify-center gap-1 rounded-sm px-2 py-1.5 font-bold ${isDelivered ? "bg-[#dff3e8] text-[#24764b]" : isLate ? "bg-[#fff0f4] text-[#b4375a]" : "bg-[#fff0d6] text-[#a46613]"}`}>
                        {isDelivered ? <ReceiptText className="h-3.5 w-3.5" /> : <Clock3 className="h-3.5 w-3.5" />}
                        {isDelivered ? tr("تم التسليم", "Delivered") : isLate ? `${tr("متأخر", "Late")} · ${elapsed}` : `${tr("منذ", "For")} ${elapsed}`}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : <div className="py-12 text-center text-sm text-[#7a8a91]"><Truck className="mx-auto mb-2 h-8 w-8 text-[#9bb8c8]" />{showLateOnly ? tr("لا توجد طلبات متأخرة لهذه المحطة حالياً.", "There are no delayed delivery orders for this terminal.") : tr("لا توجد طلبات توصيل مسجلة لهذه المحطة حالياً.", "No delivery orders are recorded for this terminal yet.")}</div>}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={newCustomerOpen} onOpenChange={setNewCustomerOpen}>
        <DialogContent dir={dir} className="max-h-[88vh] max-w-2xl overflow-y-auto border-[#9cb7c5] bg-[#fbfdfe] p-0">
          <DialogHeader className="border-b border-[#c8d9e2] bg-[#2f89c2] px-6 py-4 text-white">
            <DialogTitle className="flex items-center gap-2 text-base text-white"><UsersRound className="h-5 w-5" />{tr("إضافة عميل جديد", "Add new customer")}</DialogTitle>
          </DialogHeader>
          <form onSubmit={submitNewCustomer} className="space-y-4 p-6">
            <p className="text-xs text-[#65777f]">{tr("أدخل بيانات العميل الأساسية ليظهر مباشرة في حقل الفاتورة.", "Enter the customer details to select them directly on the invoice.")}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                ["name", tr("اسم العميل", "Customer name"), "text"],
                ["phone", tr("رقم الهاتف", "Phone number"), "tel"],
                ["password", tr("كلمة المرور", "Password"), "password"],
                ["country", tr("الدولة", "Country"), "text"],
                ["city", tr("المدينة", "City"), "text"],
                ["area", tr("المنطقة", "Area"), "text"],
                ["block", tr("المجمع", "Block"), "text"],
                ["road", tr("الطريق", "Road"), "text"],
                ["building", tr("المبنى", "Building"), "text"],
                ["flat", tr("الشقة", "Flat"), "text"],
              ].map(([field, label, type]) => (
                <label key={field} className="space-y-1 text-xs font-medium text-[#43545d]">
                  <span>{label}</span>
                  <Input required value={newCustomer[field as keyof typeof EMPTY_CUSTOMER_FORM]} type={type} onChange={(event) => setNewCustomer((current) => ({ ...current, [field]: event.target.value }))} className="h-9 border-[#c9d9e0] bg-white text-sm focus-visible:ring-[#2f89c2]" />
                </label>
              ))}
            </div>
            <div className="flex justify-end gap-2 border-t border-[#e0e9ed] pt-4">
              <Button type="button" variant="outline" onClick={() => setNewCustomerOpen(false)} className="border-[#b5c7d0]">{tr("إلغاء", "Cancel")}</Button>
              <Button type="submit" disabled={createCustomerMutation.isPending} className="bg-[#2f89c2] hover:bg-[#1f73aa]">{createCustomerMutation.isPending ? tr("جارٍ الحفظ…", "Saving…") : tr("حفظ وإضافة للفاتورة", "Save and select")}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={endShiftDialogOpen} onOpenChange={(open) => { if (!closeCashRegisterMutation.isPending && !shiftDailyReportMutation.isPending) setEndShiftDialogOpen(open); }}>
        <DialogContent dir={dir} className="max-h-[92vh] max-w-4xl overflow-y-auto border-[#adc7d6] bg-[#fbfcfd] p-0">
          <DialogHeader className="border-b border-[#b7d3e1] bg-[#2f89c2] px-6 py-4 text-white">
            <DialogTitle className="flex items-center gap-2 text-base text-white"><ReceiptText className="h-5 w-5" />{tr("تقرير السجل اليومي", "Daily register report")}</DialogTitle>
          </DialogHeader>
          <form onSubmit={(event) => { event.preventDefault(); confirmShiftClose(); }} className="space-y-4 p-5 sm:p-6">
            <div className="flex flex-col items-center border-b-2 border-[#2f89c2] pb-3 text-center">
              <b className="text-lg tracking-wide text-[#1b2f3a]">MASDAR</b>
              <span className="text-xs text-[#607581]">{tr("شركة مصدر للتجارة العامة — تقرير سجل يومية نقطة البيع", "Masdar General Trading — Point of Sale Daily Ledger")}</span>
              <span className="mt-1 text-sm font-bold text-[#1e6c9c]">{tr(`رقم السجل: SHIFT-${String(openShift?.id ?? 0).padStart(8, "0")}`, `Report: SHIFT-${String(openShift?.id ?? 0).padStart(8, "0")}`)}</span>
            </div>

            <section className="rounded-xl border border-[#c9dce6] bg-gradient-to-br from-[#f4fbfe] via-white to-[#f8fbfc] p-4 shadow-sm" aria-label={tr("ملخص المبيعات وطرق الدفع", "Sales and payment summary")}>
              <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#6d8793]">{tr("ملخص الوردية", "Shift overview")}</p>
                  <h3 className="mt-1 text-lg font-black text-[#1e3b49]">{tr("إجمالي المبيعات", "Total sales")}</h3>
                </div>
                <div className="rounded-lg bg-[#1e6c9c] px-4 py-2 text-end text-white shadow-sm">
                  <span className="block text-[10px] font-medium text-[#d8effa]">{shiftSummaryQuery.data?.summary.salesCount ?? 0} {tr("فاتورة", "invoices")}</span>
                  <strong dir="ltr" className="block text-xl font-black">{money(Number(shiftSummaryQuery.data?.summary.total ?? 0))}</strong>
                </div>
              </div>
              <div className="mb-4 h-3 overflow-hidden rounded-full bg-[#e8eff2]" aria-label={tr("شريط توزيع طرق الدفع", "Payment method distribution bar")}>
                {shiftPaymentSummary.rows.map((row) => <span key={row.key} className="inline-block h-full transition-all duration-500" style={{ width: `${row.percent}%`, backgroundColor: row.color }} title={`${row.label}: ${row.percent.toFixed(1)}%`} />)}
              </div>
              {shiftPaymentSummary.rows.length ? <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {shiftPaymentSummary.rows.map((row) => <div key={row.key} className="rounded-lg border border-white bg-white/90 p-2.5 shadow-sm">
                  <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                    <span className="flex items-center gap-1.5 font-bold text-[#405965]"><i className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: row.color }} />{row.label}</span>
                    <b dir="ltr" className="text-[#203f4f]">{row.percent.toFixed(1)}%</b>
                  </div>
                  <div className="mb-1.5 h-1.5 overflow-hidden rounded-full" style={{ backgroundColor: row.track }}><span className="block h-full rounded-full transition-all duration-500" style={{ width: `${row.percent}%`, backgroundColor: row.color }} /></div>
                  <strong dir="ltr" className="block text-sm text-[#243f4d]">{money(row.value)}</strong>
                </div>)}
              </div> : <div className="rounded-lg border border-dashed border-[#b9d0db] bg-white/70 px-3 py-5 text-center text-xs text-[#71858f]">{tr("لا توجد مبيعات مسجلة في هذه الوردية بعد.", "No sales have been recorded for this shift yet.")}</div>}
              <div className="mt-3 flex flex-wrap justify-between gap-2 border-t border-[#dbe8ed] pt-3 text-xs text-[#5e747f]">
                <span>{tr("إجمالي المدفوعات", "Total paid")}</span><b dir="ltr" className="text-[#1e6c9c]">{money(Number(shiftSummaryQuery.data?.summary.paidTotal ?? shiftPaymentSummary.total))}</b>
              </div>
            </section>

            <div className="overflow-hidden border border-[#d6dee3] bg-white text-xs">
              {[
                [tr("المستودع / المحطة", "Store / terminal"), terminal?.name ?? String(terminalId)],
                [tr("اسم المستخدم", "User"), admin?.name ?? admin?.username ?? "—"],
                [tr("وقت الافتتاح", "Opening time"), openShift?.openedAt ? new Date(openShift.openedAt).toLocaleString(isArabic ? "ar-BH" : "en-GB") : "—"],
                [tr("وقت إنشاء السجل", "Report time"), new Date().toLocaleString(isArabic ? "ar-BH" : "en-GB")],
              ].map(([label, value]) => <div key={String(label)} className="grid grid-cols-[1fr_160px] border-b border-[#dfe7eb] last:border-b-0"><span className="px-3 py-2 text-[#425964]">{value}</span><b className="border-s border-[#dfe7eb] bg-[#f8fafc] px-3 py-2 text-[#314651]">{label}</b></div>)}
            </div>

            <div className="overflow-hidden border border-[#d6dee3] bg-white text-xs">
              <div className="grid grid-cols-[1fr_150px] bg-[#fefce8] font-bold text-[#3d4650]"><span className="px-3 py-2">{tr("نقدي الصندوق", "Cash drawer")}</span><span dir="ltr" className="border-s border-[#d6dee3] px-3 py-2 text-center">{money(Number(closingBalance || 0))}</span></div>
              {[
                [tr("النقد الافتتاحي", "Opening cash"), Number(openShift?.openingBalance ?? 0), "bg-[#fefce8]"],
                [tr("المبيعات النقدية", "Cash sales"), Number(shiftSummaryQuery.data?.summary.cashTotal ?? 0), "bg-[#fefce8]"],
                [tr("النقد المتوقع", "Expected cash"), Number(openShift?.openingBalance ?? 0) + Number(shiftSummaryQuery.data?.summary.cashTotal ?? 0), "bg-[#fefce8]"],
                [tr("فرق المطابقة", "Reconciliation difference"), Number(closingBalance || 0) - (Number(openShift?.openingBalance ?? 0) + Number(shiftSummaryQuery.data?.summary.cashTotal ?? 0)), "bg-[#fefce8]"],
              ].map(([label, value, tone]) => <div key={String(label)} className={`grid grid-cols-[1fr_150px] border-t border-[#dfe7eb] ${tone}`}><span className="px-3 py-2">{label}</span><b dir="ltr" className="border-s border-[#dfe7eb] px-3 py-2 text-center">{money(Number(value))}</b></div>)}
              <div className="grid grid-cols-[1fr_150px] border-t border-[#d6dee3] bg-[#f5f7f9] font-bold"><span className="px-3 py-2">{tr(`المبيعات (${shiftSummaryQuery.data?.summary.salesCount ?? 0})`, `Sales (${shiftSummaryQuery.data?.summary.salesCount ?? 0})`)}</span><span dir="ltr" className="border-s border-[#d6dee3] px-3 py-2 text-center">{money(Number(shiftSummaryQuery.data?.summary.total ?? 0))}</span></div>
              {[
                [tr("صافي المبيعات قبل الخصم", "Sales before discount"), Number(shiftSummaryQuery.data?.summary.subtotal ?? 0), "bg-[#f5f7f9]"],
                [tr("الخصومات", "Discounts"), Number(shiftSummaryQuery.data?.summary.discountTotal ?? 0), "bg-[#f5f7f9]"],
                [tr("إجمالي المبيعات", "Total sales"), Number(shiftSummaryQuery.data?.summary.total ?? 0), "bg-[#f5f7f9]"],
              ].map(([label, value, tone]) => <div key={String(label)} className={`grid grid-cols-[1fr_150px] border-t border-[#dfe7eb] ${tone}`}><span className="px-3 py-2">{label}</span><b dir="ltr" className="border-s border-[#dfe7eb] px-3 py-2 text-center">{money(Number(value))}</b></div>)}
              <div className="grid grid-cols-[1fr_150px] border-t border-[#d6dee3] bg-[#fee2e2] font-bold"><span className="px-3 py-2">{tr("المرتجعات المسجلة (0)", "Recorded returns (0)")}</span><span dir="ltr" className="border-s border-[#d6dee3] px-3 py-2 text-center">0.000</span></div>
              <div className="grid grid-cols-[1fr_150px] border-t border-[#d6dee3] bg-[#fefce8] font-bold"><span className="px-3 py-2">{tr("المدفوعات", "Payments")}</span><span dir="ltr" className="border-s border-[#d6dee3] px-3 py-2 text-center">{money(Number(shiftSummaryQuery.data?.summary.paidTotal ?? 0))}</span></div>
              {[
                [tr("مجموع النقد", "Cash total"), Number(shiftSummaryQuery.data?.summary.cashTotal ?? 0)],
                [tr("بنفت وبطاقات إلكترونية", "Benefit and digital cards"), Number(shiftSummaryQuery.data?.summary.benefitTotal ?? 0) + Number(shiftSummaryQuery.data?.summary.cardTotal ?? 0)],
                [tr("مبيعات آجلة", "Deferred sales"), Number(shiftSummaryQuery.data?.summary.deferredTotal ?? 0)],
                [tr("الباقي المعاد للعملاء", "Change returned"), Number(shiftSummaryQuery.data?.summary.changeTotal ?? 0)],
              ].map(([label, value]) => <div key={String(label)} className="grid grid-cols-[1fr_150px] border-t border-[#dfe7eb] bg-[#fefce8]"><span className="px-3 py-2">{label}</span><b dir="ltr" className="border-s border-[#dfe7eb] px-3 py-2 text-center">{money(Number(value))}</b></div>)}
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <label className="block space-y-1.5 text-xs font-bold text-[#405764]" htmlFor="pos-closing-balance"><span>{tr("نقدي الصندوق عند الإغلاق", "Closing drawer cash")}</span><Input id="pos-closing-balance" autoFocus value={closingBalance} onChange={(event) => setClosingBalance(event.target.value)} inputMode="decimal" placeholder="0.000" className="h-10 border-[#b9ced9] bg-white text-sm focus-visible:ring-[#2f89c2]" /></label>
              <label className="block space-y-1.5 text-xs font-bold text-[#405764]" htmlFor="pos-report-phone"><span>{tr("واتساب مدير تقارير الوردية لإرسال PDF", "Shift report manager WhatsApp for PDF")}</span><Input id="pos-report-phone" dir="ltr" value={reportRecipientPhone} onChange={(event) => setReportRecipientPhone(event.target.value)} inputMode="tel" placeholder="973XXXXXXXX" className="h-10 border-[#b9ced9] bg-white text-sm focus-visible:ring-[#2f89c2]" /><small className="block font-normal leading-4 text-[#71838c]">{configuredReportManagerPhone ? tr("تمت تعبئة الرقم من إعدادات هذه المحطة، ويمكن تعديله لهذه الوردية فقط.", "Prefilled from this terminal's settings; it may be adjusted for this shift only.") : tr("احفظ الرقم من إعدادات المحطة ليُعبأ تلقائياً في كل وردية.", "Save this number in terminal settings to prefill it for every shift.")}</small></label>
            </div>
            <label className="block space-y-1.5 text-xs font-bold text-[#405764]" htmlFor="pos-closing-note"><span>{tr("ملاحظات", "Notes")}</span><textarea id="pos-closing-note" value={closingNote} onChange={(event) => setClosingNote(event.target.value)} maxLength={500} className="h-24 w-full resize-none border border-[#b9ced9] bg-[#f5f6f7] p-3 text-sm outline-none focus:border-[#2f89c2]" placeholder={tr("أضف ملاحظات المطابقة أو التسليم إن وجدت…", "Add reconciliation or handover notes if needed…")} /></label>

            <div className="flex flex-wrap justify-between gap-2 border-t border-[#dce7ec] pt-4">
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" onClick={printShiftDailyReport} className="border-[#2f89c2] text-[#1e6c9c]"><Printer className="me-1.5 h-4 w-4" />{tr("طباعة", "Print")}</Button>
                <Button type="button" variant="outline" disabled={shiftDailyReportMutation.isPending} onClick={() => generateShiftDailyReport()} className="border-[#2f89c2] text-[#1e6c9c]"><FileDown className="me-1.5 h-4 w-4" />{shiftDailyReportMutation.isPending ? tr("جارٍ الإنشاء…", "Generating…") : tr("إنشاء PDF", "Create PDF")}</Button>
                <Button type="button" disabled={shiftDailyReportMutation.isPending || !reportRecipientPhone.trim()} onClick={() => generateShiftDailyReport(reportRecipientPhone)} className="bg-[#25a86b] hover:bg-[#168755]"><Send className="me-1.5 h-4 w-4" />{tr("إرسال واتساب", "Send WhatsApp")}</Button>
              </div>
              <div className="flex gap-2">
                <Button type="button" variant="outline" disabled={closeCashRegisterMutation.isPending} onClick={() => setEndShiftDialogOpen(false)} className="border-[#9bb0bc] text-[#48626f]">{tr("إلغاء", "Cancel")}</Button>
                <Button type="submit" disabled={closeCashRegisterMutation.isPending || shiftDailyReportMutation.isPending} className="bg-[#2f89c2] hover:bg-[#1e6c9c]"><LogOut className="me-1.5 h-4 w-4" />{shiftDailyReportMutation.isPending ? tr("جارٍ إرسال التقرير…", "Sending report…") : closeCashRegisterMutation.isPending ? tr("جارٍ الإنهاء…", "Closing…") : tr("إنهاء السجل وإرسال التقرير", "Close register and send report")}</Button>
              </div>
            </div>
            {dailyReportUrl ? <p className="text-center text-xs font-semibold text-[#188b5a]">{tr(`تم تجهيز ملف ${dailyReportNumber} للمعاينة والطباعة.`, `${dailyReportNumber} is ready for preview and printing.`)}</p> : null}
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={couponDialogOpen} onOpenChange={setCouponDialogOpen}>
        <DialogContent dir={dir} className="max-w-[400px] overflow-hidden border-0 bg-white p-0 shadow-2xl [&>button]:hidden">
          <button type="button" onClick={() => setCouponDialogOpen(false)} className="absolute left-0 top-0 z-10 grid h-6 w-9 place-items-center bg-[#ef2a78] text-sm font-black text-white transition hover:bg-[#d71561]" aria-label={tr("إغلاق", "Close")}>×</button>
          <DialogHeader className="border-b-2 border-[#2f89c2] px-10 pb-2 pt-3">
            <DialogTitle className="text-center text-lg font-bold text-[#28363d]">{tr("ادخل كوبون الخصم", "Enter discount coupon")}</DialogTitle>
          </DialogHeader>
          <form onSubmit={(event) => { event.preventDefault(); applyCoupon(); }} className="pt-7">
            <div className="flex min-h-28 items-center px-10">
              <Input
                autoFocus
                dir="ltr"
                value={couponInput}
                onChange={(event) => setCouponInput(event.target.value.toUpperCase())}
                placeholder={tr("رمز الكوبون", "Coupon code")}
                className="h-12 rounded-none border-0 border-b-2 border-[#2f89c2] bg-white text-center text-xl font-bold tracking-[0.16em] text-[#33464f] shadow-none placeholder:tracking-normal placeholder:text-[#aec0ca] focus-visible:ring-0"
                aria-label={tr("رمز كوبون الخصم", "Discount coupon code")}
              />
            </div>
            <div className="px-8 pb-3 text-center">
              <Button type="button" variant="outline" onClick={() => setCouponScannerOpen(true)} className="h-9 border-[#2f89c2] bg-[#f6fbfe] text-xs font-bold text-[#1e6c9c] hover:bg-[#e6f4fb] hover:text-[#145275]"><Camera className="me-1.5 h-4 w-4" />{tr("مسح QR أو الباركود بالكاميرا", "Scan QR or barcode with camera")}</Button>
            </div>
            {couponRejectionReason ? <div role="alert" className="mx-8 mb-4 rounded-sm border border-[#f1b9ca] bg-[#fff2f6] p-3 text-center text-[#a92e55]"><p className="text-xs font-black">{tr("تعذر تطبيق الكوبون", "Coupon could not be applied")}</p><p className="mt-1 text-xs font-semibold leading-5">{couponRejectionReason}</p></div> : null}
            {appliedCouponCode && appliedCouponDetails ? <div className="mx-8 mb-4 rounded-sm border border-[#a9d8bf] bg-[#f0fbf4] p-3 text-center text-[#18734a]">
              <p className="text-xs font-bold">{tr(`تم التحقق من الكوبون: ${appliedCouponCode}`, `Coupon verified: ${appliedCouponCode}`)}</p>
              {appliedCouponDetails.discountType === "percent" ? <p className="mt-1 text-sm font-black">{tr(`نسبة الخصم: ${appliedCouponDetails.discountValue}%`, `Discount rate: ${appliedCouponDetails.discountValue}%`)}</p> : <p className="mt-1 text-sm font-black">{tr(`قيمة الخصم: ${money(appliedCouponDetails.discountValue)} د.ب`, `Discount value: ${money(appliedCouponDetails.discountValue)} BHD`)}</p>}
              <p className="mt-1 text-xs font-semibold">{tr(`قيمة الخصم المطبقة على هذه الفاتورة: ${money(appliedCouponDiscount)} د.ب`, `Applied discount on this invoice: ${money(appliedCouponDiscount)} BHD`)}</p>
              {appliedCouponDetails.maxDiscount != null ? <p className="mt-1 text-[11px] text-[#4c8065]">{tr(`الحد الأقصى للخصم: ${money(appliedCouponDetails.maxDiscount)} د.ب`, `Maximum discount: ${money(appliedCouponDetails.maxDiscount)} BHD`)}</p> : null}
            </div> : null}
            <div dir="ltr" className="grid grid-cols-2 gap-2 border-t border-[#e3e7e9] bg-[#f7f8f8] p-2">
              <Button type="button" onClick={removeCoupon} disabled={!appliedCouponCode && !couponInput} className="h-11 rounded-sm bg-[#ef1e71] text-xs font-bold text-white hover:bg-[#d61660] disabled:bg-[#f6a5c4]">{tr("إلغاء الكوبون", "Remove coupon")}</Button>
              <Button type="submit" disabled={validateCouponMutation.isPending} className="h-11 rounded-sm bg-[#87b7d6] text-xs font-bold text-white hover:bg-[#5a9cc7] disabled:bg-[#bad3e4]">{validateCouponMutation.isPending ? tr("جارٍ التحقق…", "Verifying…") : tr("التحقق من الكوبون Enter", "Verify coupon Enter")}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <BarcodeCameraScanner open={couponScannerOpen} onOpenChange={setCouponScannerOpen} onDetected={handleCouponDetected} />

      <Dialog open={cancelDialogOpen} onOpenChange={(open) => { if (!verifyCancellationMutation.isPending) setCancelDialogOpen(open); }}>
        <DialogContent dir={dir} className="max-w-md overflow-hidden border-[#c98ba0] bg-[#fffafb] p-0">
          <DialogHeader className="border-b border-[#f0cbd7] bg-[#e15883] px-6 py-4 text-white">
            <DialogTitle className="flex items-center gap-2 text-base text-white"><LockKeyhole className="h-5 w-5" />{tr("تأكيد إلغاء الفاتورة", "Confirm invoice cancellation")}</DialogTitle>
          </DialogHeader>
          <form onSubmit={(event) => { event.preventDefault(); confirmInvoiceCancellation(); }} className="space-y-4 p-6">
            <p className="text-sm leading-6 text-[#5e4a50]">{tr("لحماية عمليات نقطة البيع، أدخل الرقم السري للمدير الحالي قبل إلغاء الفاتورة ومسح الأصناف المختارة.", "To protect POS activity, enter the current manager password before cancelling the invoice and clearing its items.")}</p>
            <label className="block space-y-1.5 text-xs font-bold text-[#564149]" htmlFor="pos-cancellation-pin">
              <span>{tr("الرقم السري للمدير", "Manager password")}</span>
              <Input id="pos-cancellation-pin" autoFocus type="password" autoComplete="current-password" value={managerPin} onChange={(event) => setManagerPin(event.target.value)} className="h-10 border-[#d7b2bf] bg-white text-sm focus-visible:ring-[#d9587f]" />
            </label>
            <div className="flex justify-end gap-2 border-t border-[#f1dbe2] pt-4">
              <Button type="button" variant="outline" disabled={verifyCancellationMutation.isPending} onClick={() => { setManagerPin(""); setCancelDialogOpen(false); }} className="border-[#caaebb] text-[#69515a]">{tr("تراجع", "Back")}</Button>
              <Button type="submit" disabled={verifyCancellationMutation.isPending} className="bg-[#d84d76] hover:bg-[#bd365f]">{verifyCancellationMutation.isPending ? tr("جارٍ التحقق…", "Verifying…") : tr("تأكيد الإلغاء", "Confirm cancellation")}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={draftsOpen} onOpenChange={setDraftsOpen}>
        <DialogContent dir={dir} className="max-h-[80vh] max-w-xl overflow-y-auto border-[#9cb7c5] bg-[#fbfdfe] p-0">
          <DialogHeader className="border-b border-[#c8d9e2] bg-[#2f89c2] px-6 py-4 text-white">
            <DialogTitle className="flex items-center gap-2 text-base text-white"><ReceiptText className="h-5 w-5" />{tr("مسودات الفواتير", "Invoice drafts")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-2 p-5">
            {allHeldInvoices.length ? allHeldInvoices.map((invoice) => (
              <div key={invoice.id} className="flex items-center justify-between gap-3 border border-[#d4e0e5] bg-white p-3 shadow-sm">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[#33474f]">{invoice.customerSearch || tr("عميل نقدي", "Cash customer")}</p>
                  <p dir="ltr" className="mt-1 text-xs text-[#60747c]">{invoice.cart.length} {tr("صنف", "items")} · {money(Math.max(0, invoice.cart.reduce((sum, item) => sum + Number(item.price || 0) * item.quantity, 0) - (Number(invoice.discount) || 0)))}</p>
                  <p className="mt-1 text-[10px] text-[#86949a]">{new Date(invoice.createdAt).toLocaleTimeString(isArabic ? "ar-BH" : "en-US", { hour: "2-digit", minute: "2-digit" })}</p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <Button type="button" size="sm" onClick={() => requestRestoreHeldInvoice(invoice)} className="h-8 rounded-sm bg-[#2f89c2] text-xs hover:bg-[#1f73aa]">{tr("استعادة", "Restore")}</Button>
                  <Button type="button" size="sm" variant="outline" onClick={() => removeHeldInvoice(invoice.id)} className="h-8 rounded-sm border-[#e0a9b9] text-xs text-[#ca4b72] hover:bg-[#fff2f5]">{tr("حذف", "Delete")}</Button>
                </div>
              </div>
            )) : <div className="py-10 text-center text-sm text-[#7c8d94]"><ReceiptText className="mx-auto mb-2 h-7 w-7 text-[#9eb5c2]" />{tr("لا توجد مسودات محفوظة حالياً.", "There are no saved drafts right now.")}</div>}
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(draftRestoreCandidate)} onOpenChange={(open) => { if (!open) setDraftRestoreCandidate(null); }}>
        <AlertDialogContent dir={dir} className="max-w-md border-[#9cb7c5] bg-[#fbfdfe]">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-[#244454]">{tr("تأكيد استعادة المسودة", "Confirm draft restoration")}</AlertDialogTitle>
            <AlertDialogDescription className="leading-6 text-[#60747c]">
              {tr("سيتم نقل محتويات المسودة إلى الفاتورة الحالية ثم حذف المسودة المحفوظة. هل ترغب بالمتابعة؟", "The draft contents will be restored to the current invoice and the saved draft will then be deleted. Do you want to continue?")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-[#b8cbd5] text-[#4c6570] hover:bg-[#f1f7fa]">{tr("إبقاء المسودة", "Keep draft")}</AlertDialogCancel>
            <AlertDialogAction onClick={restoreHeldInvoice} className="bg-[#2f89c2] hover:bg-[#1f73aa]">{tr("استعادة وحذف المسودة", "Restore and delete draft")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <PdfPreviewDialog
        open={Boolean(completedInvoice)}
        url={completedInvoice?.invoiceUrl ?? null}
        title={tr("فاتورة العميل", "Customer invoice")}
        description={completedInvoice ? tr(`فاتورة ${completedInvoice.invoiceNumber} جاهزة للطباعة أو التنزيل أو المشاركة مع العميل.`, `Invoice ${completedInvoice.invoiceNumber} is ready to print, download, or share with the customer.`) : tr("سيظهر الإيصال هنا بعد إتمام الدفع.", "The receipt will appear here after payment.")}
        loadingLabel={tr("جارٍ تجهيز فاتورة العميل…", "Preparing customer invoice…")}
        displayLoadingLabel={tr("جارٍ عرض الفاتورة…", "Displaying invoice…")}
        printLabel={tr("طباعة الإيصال", "Print receipt")}
        downloadLabel={tr("تنزيل PDF", "Download PDF")}
        shareLabel={tr("مشاركة عبر واتساب", "Share on WhatsApp")}
        sharingLabel={tr("جارٍ المشاركة…", "Sharing…")}
        shareMessage={completedInvoice ? tr(`فاتورة نقطة البيع ${completedInvoice.invoiceNumber}`, `POS invoice ${completedInvoice.invoiceNumber}`) : ""}
        whatsappPhone={completedInvoice?.customerPhone ?? null}
        fileName={`${completedInvoice?.invoiceNumber ?? "pos-invoice"}.pdf`}
        closeLabel={tr("إغلاق", "Close")}
        unavailableLabel={tr("تعذّر تحميل ملف الفاتورة. يمكنك إغلاق النافذة والمحاولة لاحقاً.", "The invoice PDF could not be loaded. Close the dialog and try again later.")}
        dir={dir}
        onClose={() => setCompletedInvoice(null)}
      />
      <PdfPreviewDialog
        open={Boolean(dailyReportUrl)}
        url={dailyReportUrl}
        title={tr("سجل اليومية", "Daily register")}
        description={dailyReportUrl ? tr(`سجل اليومية ${dailyReportNumber} جاهز للطباعة أو التنزيل أو المشاركة مع مدير النظام.`, `Daily register ${dailyReportNumber} is ready to print, download, or share with the system manager.`) : tr("سيظهر سجل اليومية هنا بعد إنشائه.", "The daily register will appear here after creation.")}
        loadingLabel={tr("جارٍ تجهيز سجل اليومية…", "Preparing daily register…")}
        displayLoadingLabel={tr("جارٍ عرض سجل اليومية…", "Displaying daily register…")}
        printLabel={tr("طباعة السجل", "Print register")}
        downloadLabel={tr("تنزيل PDF", "Download PDF")}
        shareLabel={tr("مشاركة عبر واتساب", "Share on WhatsApp")}
        sharingLabel={tr("جارٍ المشاركة…", "Sharing…")}
        shareMessage={tr(`سجل يومية نقطة البيع ${dailyReportNumber}`, `Point of sale daily register ${dailyReportNumber}`)}
        whatsappPhone={reportRecipientPhone || null}
        fileName={`${dailyReportNumber || "pos-daily-register"}.pdf`}
        closeLabel={tr("إغلاق", "Close")}
        unavailableLabel={tr("تعذر تحميل ملف سجل اليومية. يمكنك إغلاق النافذة والمحاولة لاحقاً.", "The daily register PDF could not be loaded. Close the dialog and try again later.")}
        dir={dir}
        onClose={() => setDailyReportUrl(null)}
      />
    </main>
  );
}

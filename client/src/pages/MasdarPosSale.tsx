import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, TouchEvent } from "react";
import { ArchiveRestore, ArrowLeft, Barcode, BarChart3, Camera, ClipboardList, FileClock, History, KeyRound, LogOut, Plus, RefreshCw, ShieldCheck, ShoppingCart, Trash2, UserRound, Wifi, X } from "lucide-react";
import { useLocation } from "wouter";
import { toast } from "sonner";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useLanguage } from "@/contexts/LanguageContext";
import { usePageMeta } from "@/hooks/usePageMeta";
import { useIsMobile } from "@/hooks/useMobile";
import MposRegisterReport from "@/components/MposRegisterReport";
import { HeldInvoicesIcon, SalesReceiptIcon, ScanBarcodeIcon, ShiftGaugeIcon } from "@/components/MposPhoneIcons";
import { trpc } from "@/lib/trpc";
import { cacheMposReferenceData, listOfflineSales, markOfflineSaleAttempt, readMposReferenceData, removeOfflineSale } from "@/lib/mposOfflineStore";
import BarcodeCameraScanner, { type ScanOutcome } from "@/components/BarcodeCameraScanner";
import { LocationPicker } from "@/components/LocationPicker";
import PhoneInput, { composePhone } from "@/components/PhoneInput";
import { COUNTRIES } from "@/lib/countries";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getAppliedQuantityTier, parseTiers, resolveQuantityTierPricing } from "@shared/storePricing";

type PosSearchProduct = {
  id: number;
  name: string;
  nameEn: string | null;
  productCode: string | null;
  barcode: string | null;
  price: string;
  salePrice: string | null;
  saleUnitLabel: string | null;
  unitLabel: string | null;
  unitConversions: string | null;
  availableUnits?: string[] | null;
  tierPrices: string | null;
  costPrice?: string | null;
  stockQuantity: number | null;
  allowDeferredSale?: boolean;
  taxCategory?: "vat" | "excise" | "exempt" | null;
  taxType?: "inclusive" | "exclusive" | "exempt" | null;
};

type SaleLine = PosSearchProduct & { quantity: number; selectedUnit: string; scaleBarcode?: boolean };
type UnitConversion = { barcode?: string; label: string; factor: number; price?: number | null };
type BarcodeMatch = { product: PosSearchProduct; selectedUnit: string; quantity?: number; scaleBarcode?: boolean };
type ScaleBarcodeParts = { itemCode: string; quantity: number };

type PosCustomer = {
  id: number;
  name: string;
  phone: string;
  city: string | null;
  area: string | null;
  hasDeferredAccount: boolean;
  deferredBalance: string;
  rewardPoints: number;
};

type NewCustomerForm = {
  name: string;
  phone: string;
  password: string;
  country: string;
  city: string;
  flat: string;
  building: string;
  road: string;
  block: string;
  area: string;
  preferredLanguage: "ar" | "en";
};

type UnknownBarcodeRecord = { code: string; count: number; lastSeen: number };

const EMPTY_NEW_CUSTOMER: NewCustomerForm = {
  name: "",
  phone: "",
  password: "",
  country: "البحرين",
  city: "",
  flat: "",
  building: "",
  road: "",
  block: "",
  area: "",
  preferredLanguage: "ar",
};

type PosDraftPayload = {
  cart: SaleLine[];
  customerId: number | null;
  customerSearch: string;
  discountInput: string;
  couponInput: string;
  appliedCouponCode: string;
  couponDiscount: number;
  taxRateInput: string;
};
type PosTaxSettings = {
  vatEnabled: boolean;
  vatRate: string | number;
  vatPricesInclusive: boolean;
  exciseEnabled: boolean;
  exciseRate: string | number;
  excisePricesInclusive: boolean;
};

function toMoney(value: number) {
  return value.toFixed(3);
}

function round3(value: number) {
  return Number(value.toFixed(3));
}

function roundScaleTotal(value: number) {
  // ملصقات الميزان تطبع الإجمالي إلى منزلتين (0.156 ← 0.160، 1.32925 ← 1.330)
  return Number((Math.round((value + Number.EPSILON) * 100) / 100).toFixed(3));
}

function calculateLineTax(amount: number, category: PosSearchProduct["taxCategory"], type: PosSearchProduct["taxType"], settings: { vatEnabled: boolean; vatRate: string | number; vatPricesInclusive: boolean; exciseEnabled: boolean; exciseRate: string | number; excisePricesInclusive: boolean } | null | undefined) {
  if (!settings || category === "exempt" || type === "exempt") return { taxAmount: 0, addedAmount: 0 };
  const mode = category === "excise"
    ? { enabled: settings.exciseEnabled, rate: Number(settings.exciseRate), pricesInclusive: settings.excisePricesInclusive }
    : { enabled: settings.vatEnabled, rate: Number(settings.vatRate), pricesInclusive: settings.vatPricesInclusive };
  if (!mode.enabled || mode.rate <= 0) return { taxAmount: 0, addedAmount: 0 };
  const rate = mode.rate / 100;
  const pricesInclusive = type ? type === "inclusive" : mode.pricesInclusive;
  const taxAmount = pricesInclusive ? amount - amount / (1 + rate) : amount * rate;
  return { taxAmount: round3(taxAmount), addedAmount: type === "exclusive" ? round3(taxAmount) : 0 };
}

function parseUnitConversions(raw: string | null | undefined): UnitConversion[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as UnitConversion[];
    return Array.isArray(parsed)
      ? parsed.filter((conversion) => typeof conversion?.label === "string" && Number.isFinite(conversion?.factor) && conversion.factor > 0)
      : [];
  } catch {
    return [];
  }
}

function getProductUnits(product: Pick<PosSearchProduct, "unitLabel" | "unitConversions" | "availableUnits">) {
  return Array.from(new Set([
    product.unitLabel ?? "",
    ...parseUnitConversions(product.unitConversions).map((conversion) => conversion.label),
    ...(product.availableUnits ?? []),
  ].filter(Boolean)));
}

function supportsDecimalQuantity(unitLabel: string | null | undefined) {
  const unit = (unitLabel ?? "").trim().toLocaleLowerCase();
  return /kg|كيلو|كغ|جرام|غرام|غ\b|gram|g\b|رطل|lb|لتر|liter|litre|متر|meter|metre|سم|cm|قدم|ft/.test(unit);
}

function getUnitConversionFactor(product: Pick<PosSearchProduct, "unitLabel" | "unitConversions">, selectedUnit: string) {
  if (!selectedUnit || selectedUnit === product.unitLabel) return 1;
  return parseUnitConversions(product.unitConversions).find((conversion) => conversion.label === selectedUnit)?.factor ?? 1;
}

function getLinePricing(item: SaleLine) {
  const selectedConversion = parseUnitConversions(item.unitConversions).find((conversion) => conversion.label === item.selectedUnit);
  const independentUnitPrice = selectedConversion?.price;
  const conversionFactor = getUnitConversionFactor(item, item.selectedUnit);
  const baseQuantity = item.quantity * conversionFactor;
  const regularUnitPrice = independentUnitPrice ?? Number(item.price ?? 0) * conversionFactor;
  const offerTargetsUnit = item.salePrice != null && (item.saleUnitLabel ?? item.unitLabel) === item.selectedUnit;
  const offerUnitPrice = offerTargetsUnit ? Number(item.salePrice) : null;
  const fallbackUnitPrice = offerUnitPrice ?? regularUnitPrice;
  if (item.scaleBarcode) {
    const selectedUnitPrice = round3(offerUnitPrice ?? independentUnitPrice ?? Number(item.price ?? 0) * conversionFactor);
    const total = roundScaleTotal(item.quantity * selectedUnitPrice);
    return {
      tier: null,
      unitPrice: selectedUnitPrice,
      total,
      savings: 0,
      segments: [{ fromQty: 1, toQty: item.quantity, unitPrice: selectedUnitPrice, quantity: item.quantity, total }],
      conversionFactor,
      baseQuantity,
      selectedUnitPrice,
    };
  }
  const tiers = independentUnitPrice == null ? parseTiers(item.tierPrices) : null;
  const pricingQuantity = independentUnitPrice == null ? baseQuantity : item.quantity;
  const appliedTier = getAppliedQuantityTier(tiers, pricingQuantity);
  return {
    ...resolveQuantityTierPricing(tiers, pricingQuantity, fallbackUnitPrice),
    conversionFactor,
    baseQuantity,
    selectedUnitPrice: round3(offerUnitPrice ?? independentUnitPrice ?? (appliedTier?.price ?? Number(item.price ?? 0)) * conversionFactor),
  };
}

function playBarcodeSuccessTone() {
  if (typeof window === "undefined" || document.hidden) return;

  const safariWindow = window as Window & { webkitAudioContext?: typeof AudioContext };
  const AudioContextConstructor = window.AudioContext ?? safariWindow.webkitAudioContext;
  if (!AudioContextConstructor) return;

  try {
    const audioContext = new AudioContextConstructor();
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    const startAt = audioContext.currentTime;

    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(1046.5, startAt);
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.exponentialRampToValueAtTime(0.045, startAt + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.09);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.addEventListener("ended", () => void audioContext.close());

    void audioContext.resume()
      .then(() => {
        oscillator.start();
        oscillator.stop(audioContext.currentTime + 0.09);
      })
      .catch(() => void audioContext.close());
  } catch {
    // يبقى تأكيد الإضافة المرئي متاحاً إذا لم يدعم الجهاز تشغيل الصوت.
  }
}

function playBarcodeErrorTone() {
  if (typeof window === "undefined" || document.hidden) return;
  const safariWindow = window as Window & { webkitAudioContext?: typeof AudioContext };
  const AudioContextConstructor = window.AudioContext ?? safariWindow.webkitAudioContext;
  if (!AudioContextConstructor) return;
  try {
    const audioContext = new AudioContextConstructor();
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    const startAt = audioContext.currentTime;
    oscillator.type = "square";
    oscillator.frequency.setValueAtTime(220, startAt);
    oscillator.frequency.setValueAtTime(165, startAt + 0.11);
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.exponentialRampToValueAtTime(0.055, startAt + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.22);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.addEventListener("ended", () => void audioContext.close());
    void audioContext.resume()
      .then(() => {
        oscillator.start();
        oscillator.stop(audioContext.currentTime + 0.22);
      })
      .catch(() => void audioContext.close());
  } catch {
    // لا يمنع تعذر الصوت إظهار رسالة الخطأ المرئية.
  }
}

export default function MasdarPosSale() {
  const { dir } = useLanguage();
  const { admin, isAuthenticated, loading } = useAdminAuth();
  const [location, navigate] = useLocation();
  const isArabic = dir === "rtl";
  const isPhone = useIsMobile();
  const isDesktopApp = Boolean((window as Window & { masdarDesktop?: { isDesktop?: boolean } }).masdarDesktop?.isDesktop);
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<SaleLine[]>([]);
  const [discountInput, setDiscountInput] = useState("0");
  const [couponInput, setCouponInput] = useState("");
  const [couponDialogOpen, setCouponDialogOpen] = useState(false);
  const [appliedCouponCode, setAppliedCouponCode] = useState("");
  const [couponDiscount, setCouponDiscount] = useState(0);
  const [taxRateInput, setTaxRateInput] = useState("0");
  const [customerSearch, setCustomerSearch] = useState("");
  const [selectedCustomerId, setSelectedCustomerId] = useState<number | null>(null);
  const [customerRequirementOpen, setCustomerRequirementOpen] = useState(false);
  const [customerRequirementValue, setCustomerRequirementValue] = useState("");
  const [continueAfterCustomerCreate, setContinueAfterCustomerCreate] = useState(false);
  const [customerMenuOpen, setCustomerMenuOpen] = useState(false);
  const [newCustomerOpen, setNewCustomerOpen] = useState(false);
  const [newCustomer, setNewCustomer] = useState<NewCustomerForm>(EMPTY_NEW_CUSTOMER);
  const [newCustomerLocation, setNewCustomerLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [countrySearch, setCountrySearch] = useState("");
  const [customerScannerOpen, setCustomerScannerOpen] = useState(false);
  const [newCustomerDialCountry, setNewCustomerDialCountry] = useState("BH");
  const [barcodeScannerOpen, setBarcodeScannerOpen] = useState(false);
  const saleItemsRef = useRef<HTMLElement>(null);
  const [scannerOverlap, setScannerOverlap] = useState(0);
  const [draftsOpen, setDraftsOpen] = useState(false);
  const [mobileActionsOpen, setMobileActionsOpen] = useState(false);
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [cancellationPin, setCancellationPin] = useState("");
  const [cancellationAuditOpen, setCancellationAuditOpen] = useState(false);
  const [animatedProductId, setAnimatedProductId] = useState<number | null>(null);
  const [productDetailsId, setProductDetailsId] = useState<number | null>(null);
  const [barcodeSuccessFlash, setBarcodeSuccessFlash] = useState(false);
  const [unknownBarcodeDialogOpen, setUnknownBarcodeDialogOpen] = useState(false);
  const [unknownBarcodes, setUnknownBarcodes] = useState<UnknownBarcodeRecord[]>(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem("mpos-unknown-barcodes") ?? "[]") as UnknownBarcodeRecord[];
      return Array.isArray(saved) ? saved.filter((item) => item && typeof item.code === "string") : [];
    } catch {
      return [];
    }
  });
  const [exitingProductIds, setExitingProductIds] = useState<Set<number>>(() => new Set());
  const [isOnline, setIsOnline] = useState(() => typeof navigator === "undefined" ? true : navigator.onLine);
  const [offlineReferenceData, setOfflineReferenceData] = useState<Awaited<ReturnType<typeof readMposReferenceData>>>(null);
  const [offlineSalesCount, setOfflineSalesCount] = useState(0);
  const [registerReportOpen, setRegisterReportOpen] = useState(false);
  const [syncStatusOpen, setSyncStatusOpen] = useState(false);
  const [uiScale, setUiScale] = useState(() => {
    const stored = Number(window.localStorage.getItem("mpos-ui-scale"));
    const isDesktopApp = Boolean((window as Window & { masdarDesktop?: { isDesktop?: boolean } }).masdarDesktop?.isDesktop);
    return Number.isFinite(stored) && stored >= 0.9 && stored <= 1.2 ? stored : isDesktopApp ? 1.1 : 1;
  });
  const [uiDensity, setUiDensity] = useState<"compact" | "standard" | "comfortable">(() => {
    const stored = window.localStorage.getItem("mpos-ui-density");
    return stored === "compact" || stored === "comfortable" ? stored : "standard";
  });
  const [uiFontScale, setUiFontScale] = useState(() => {
    const stored = Number(window.localStorage.getItem("mpos-ui-font-scale"));
    return Number.isFinite(stored) && stored >= 0.85 && stored <= 1.2 ? stored : 1;
  });
  const searchInputRef = useRef<HTMLInputElement>(null);
  const barcodeInputRef = useRef({ lastAt: 0, rapid: false, value: "" });
  const barcodeProcessingRef = useRef<string | null>(null);
  const customerPickerRef = useRef<HTMLDivElement>(null);
  const mobileSwipeStartRef = useRef<{ x: number; y: number } | null>(null);
  usePageMeta("masdarPosPortal", "metaDescMasdarPos");

  const handleMposTouchStart = (event: TouchEvent<HTMLElement>) => {
    const touch = event.changedTouches[0];
    mobileSwipeStartRef.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
  };

  const handleMposTouchEnd = (event: TouchEvent<HTMLElement>) => {
    const start = mobileSwipeStartRef.current;
    mobileSwipeStartRef.current = null;
    const touch = event.changedTouches[0];
    if (!start || !touch) return;
    const deltaX = touch.clientX - start.x;
    const deltaY = touch.clientY - start.y;
    if (Math.abs(deltaX) < 64 || Math.abs(deltaX) < Math.abs(deltaY) * 1.25) return;
    if (deltaX < 0) setMobileActionsOpen(true);
    if (deltaX > 0) setMobileActionsOpen(false);
  };

  useEffect(() => {
    const handleScaleChange = (event: Event) => {
      const value = Number((event as CustomEvent<number>).detail);
      if (Number.isFinite(value)) setUiScale(Math.min(1.2, Math.max(0.9, value)));
    };
    const handleDensityChange = (event: Event) => {
      const value = (event as CustomEvent<string>).detail;
      if (value === "compact" || value === "standard" || value === "comfortable") setUiDensity(value);
    };
    const handleFontScaleChange = (event: Event) => {
      const value = Number((event as CustomEvent<number>).detail);
      if (Number.isFinite(value)) setUiFontScale(Math.min(1.2, Math.max(0.85, value)));
    };
    window.addEventListener("mpos-display-scale", handleScaleChange);
    window.addEventListener("mpos-display-density", handleDensityChange);
    window.addEventListener("mpos-display-font-scale", handleFontScaleChange);
    return () => { window.removeEventListener("mpos-display-scale", handleScaleChange); window.removeEventListener("mpos-display-density", handleDensityChange); window.removeEventListener("mpos-display-font-scale", handleFontScaleChange); };
  }, []);

  // يبدأ تدفق البيع من حقل الصنف مباشرة لتسريع الإضافة بالماسح أو لوحة المفاتيح.
  useEffect(() => {
    if (loading || !isAuthenticated) return;
    const focusTimer = window.setTimeout(() => searchInputRef.current?.focus(), 80);
    return () => window.clearTimeout(focusTimer);
  }, [loading, isAuthenticated]);

  const hasOfflineSession = typeof window !== "undefined" && window.localStorage.getItem("masdarpos-offline-session") === "1";
  const canUseOffline = !isOnline && hasOfflineSession;
  const referenceDataQuery = trpc.pos.referenceData.useQuery(undefined, {
    enabled: isAuthenticated && isOnline,
    staleTime: 30_000,
  });
  const cartProductIds = useMemo(() => Array.from(new Set(cart.map((item) => item.id))).sort((a, b) => a - b), [cart]);
  const stockLevelsQuery = trpc.pos.stockLevels.useQuery({ productIds: cartProductIds }, {
    enabled: isAuthenticated && isOnline && cartProductIds.length > 0 && cartProductIds.length <= 300,
    refetchInterval: 20_000,
    staleTime: 0,
    placeholderData: (previous) => previous,
  });
  const stockLevels = useMemo(() => new Map((stockLevelsQuery.data ?? []).map((level) => [level.id, level.stockQuantity])), [stockLevelsQuery.data]);
  const cashiersQuery = trpc.pos.terminals.useQuery(undefined, { enabled: isAuthenticated && isOnline });
  const taxSettingsQuery = trpc.taxes.settings.useQuery(undefined, { enabled: isAuthenticated && isOnline });
  const offlineSyncMutation = trpc.pos.completeSale.useMutation();
  const products = (referenceDataQuery.data?.products ?? offlineReferenceData?.products ?? []) as PosSearchProduct[];
  const searchLimit = referenceDataQuery.data?.searchLimit ?? 20;
  const customers = (referenceDataQuery.data?.customers ?? offlineReferenceData?.customers ?? []) as PosCustomer[];
  const customerRequirementSuggestions = useMemo(() => {
    const needle = customerRequirementValue.trim().toLocaleLowerCase();
    if (!needle) return [] as PosCustomer[];
    const phoneNeedle = needle.replace(/\D/g, "");
    return customers
      .map((customer) => {
        const name = customer.name.toLocaleLowerCase();
        const phone = String(customer.phone ?? "").replace(/\D/g, "");
        const account = String(customer.id);
        const rank = name === needle || account === needle || phone === phoneNeedle ? 0 : name.startsWith(needle) || phone.startsWith(phoneNeedle) || account.startsWith(needle) ? 1 : 2;
        return { customer, rank, haystack: `${name} ${phone} ${account}` };
      })
      .filter((entry) => entry.haystack.includes(needle) || (phoneNeedle.length >= 3 && entry.haystack.includes(phoneNeedle)))
      .sort((a, b) => a.rank - b.rank || a.customer.name.localeCompare(b.customer.name))
      .slice(0, 6)
      .map((entry) => entry.customer);
  }, [customerRequirementValue, customers]);
  const newCustomerPhoneValidation = useMemo(() => {
    const composed = composePhone(newCustomerDialCountry, newCustomer.phone.trim());
    const digits = composed.replace(/\D/g, "");
    const duplicate = digits.length > 0 && customers.some((customer) => String(customer.phone ?? "").replace(/\D/g, "") === digits);
    return { composed, digits, duplicate, valid: digits.length >= 7 && digits.length <= 15 };
  }, [customers, newCustomer.phone, newCustomerDialCountry]);
  const requestedTerminalId = useMemo(() => {
    const value = new URLSearchParams(location.split("?")[1] ?? "").get("terminalId");
    const parsed = Number(value);
    if (Number.isInteger(parsed) && parsed > 0) return parsed;
    const storedTerminal = Number(window.localStorage.getItem("masdar-pos-terminal-id"));
    if (Number.isInteger(storedTerminal) && storedTerminal > 0) return storedTerminal;
    // توافق رجعي مع الجلسات القديمة التي كانت تحفظ رقم الكاشير في هذا المفتاح.
    const legacyCashier = Number(window.localStorage.getItem("masdar-pos-cashier-id"));
    return Number.isInteger(legacyCashier) && legacyCashier > 0 ? legacyCashier : null;
  }, [location]);
  const activeTerminal = useMemo(() => {
    const visible = (cashiersQuery.data ?? offlineReferenceData?.terminals ?? []) as NonNullable<typeof cashiersQuery.data>;
    const requested = visible.find((terminal) => terminal.id === requestedTerminalId && terminal.isActive && terminal.canOperate && terminal.hasOpenShift);
    return requested ?? visible.find((terminal) => terminal.isActive && terminal.canOperate && terminal.hasOpenShift) ?? null;
  }, [cashiersQuery.data, offlineReferenceData?.terminals, requestedTerminalId]);
  const activeTerminalId = activeTerminal?.id ?? 0;
  const utils = trpc.useUtils();
  const terminalSettingsQuery = trpc.pos.settings.useQuery(
    { terminalId: activeTerminalId },
    { enabled: isAuthenticated && isOnline && activeTerminalId > 0, staleTime: 30_000 },
  );
  // الحد الأدنى الآمن قصير بما يكفي لقارئات USB، مع إبقاء الإعداد قابلاً للرفع
  // عند استخدام لوحة مفاتيح أو قارئ بطيء.
  const barcodeScanDelay = Math.min(500, Math.max(25, Number(terminalSettingsQuery.data?.values?.barcodeScanDelay ?? 45)));
  const barcodeCameraRepeatDelay = Math.min(1500, Math.max(300, Number(terminalSettingsQuery.data?.values?.barcodeCameraRepeatDelay ?? 650)));
  const barcodeUnknownSound = terminalSettingsQuery.data?.values?.presentationOutOfStockSound !== "off";
  const requireCustomerAtSale = Boolean(terminalSettingsQuery.data?.toggles?.requireCustomerAtSale);
  const createCustomerMutation = trpc.customers.adminCreate.useMutation({
    onSuccess: (customer) => {
      toast.success(isArabic ? `تمت إضافة العميل ${customer.name} واختياره للفاتورة.` : `${customer.name} was added and selected for the invoice.`);
      void utils.pos.referenceData.invalidate();
      setSelectedCustomerId(customer.id);
      setCustomerSearch(customer.name);
      setCustomerMenuOpen(false);
      setNewCustomerOpen(false);
      setNewCustomer(EMPTY_NEW_CUSTOMER);
      setNewCustomerDialCountry("BH");
      setNewCustomerLocation(null);
      setCountrySearch("");
      if (continueAfterCustomerCreate) {
        setContinueAfterCustomerCreate(false);
        window.setTimeout(() => proceedToPayment(customer.id), 0);
      }
    },
    onError: (error) => toast.error(error.message),
  });
  const customerRewardsQuery = trpc.rewards.customerForAdmin.useQuery(
    { customerId: selectedCustomerId ?? 0 },
    { enabled: isAuthenticated && isOnline && Boolean(selectedCustomerId) },
  );
  useEffect(() => {
    if (!selectedCustomerId || !isAuthenticated || !isOnline) return;
    void customerRewardsQuery.refetch();
  }, [customerRewardsQuery.refetch, isAuthenticated, isOnline, selectedCustomerId]);
  const redeemCustomerRewardMutation = trpc.rewards.redeemForCustomer.useMutation({
    onSuccess: (reward) => {
      if (reward.discountAmount > 0) setDiscountInput(String(reward.discountAmount.toFixed(3)));
      toast.success(reward.couponCode ? `تم إنشاء كوبون المكافأة: ${reward.couponCode}` : `تم تطبيق خصم المكافأة: ${reward.discountAmount.toFixed(3)}`);
      customerRewardsQuery.refetch();
    },
    onError: (error) => toast.error(error.message),
  });
  const refreshCustomerBalance = async () => {
    if (!isOnline) {
      toast.info(isArabic ? "تحديث الرصيد يحتاج إلى اتصال بالإنترنت" : "Balance refresh requires an internet connection");
      return;
    }
    await Promise.all([referenceDataQuery.refetch(), selectedCustomerId ? customerRewardsQuery.refetch() : Promise.resolve()]);
    toast.success(isArabic ? "تم تحديث بيانات العميل ورصيد النقاط" : "Customer data and points balance refreshed");
  };
  const filteredCountries = useMemo(() => {
    const needle = countrySearch.trim().toLocaleLowerCase();
    if (!needle) return COUNTRIES.slice(0, 12);
    return COUNTRIES.filter((country) => `${country.ar} ${country.en} ${country.code}`.toLocaleLowerCase().includes(needle)).slice(0, 12);
  }, [countrySearch]);
  const draftsQuery = trpc.pos.drafts.useQuery(
    { terminalId: activeTerminalId },
    { enabled: isAuthenticated && isOnline && activeTerminalId > 0, refetchOnWindowFocus: false },
  );
  const savedDraftCount = draftsQuery.data?.length ?? 0;
  const canReviewCancellationAudits = admin?.role === "superadmin";
  const cancellationAuditsQuery = trpc.pos.cancellationAudits.useQuery(
    { terminalId: activeTerminalId },
    {
      enabled: isAuthenticated && isOnline && canReviewCancellationAudits && cancellationAuditOpen && activeTerminalId > 0,
      refetchOnWindowFocus: false,
    },
  );

  useEffect(() => {
    const goOffline = () => setIsOnline(false);
    const goOnline = () => setIsOnline(true);
    window.addEventListener("offline", goOffline);
    window.addEventListener("online", goOnline);
    return () => {
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("online", goOnline);
    };
  }, []);

  useEffect(() => {
    if (admin) {
      try { window.localStorage.setItem("masdarpos-offline-session", "1"); } catch {}
    }
  }, [admin]);

  useEffect(() => {
    void readMposReferenceData().then(setOfflineReferenceData).catch(() => {});
    void listOfflineSales().then(rows => setOfflineSalesCount(rows.length)).catch(() => {});
  }, []);

  useEffect(() => {
    if (!isOnline || !isAuthenticated || !referenceDataQuery.data || !cashiersQuery.data) return;
    void cacheMposReferenceData({
      products: referenceDataQuery.data.products,
      customers: referenceDataQuery.data.customers,
      terminals: cashiersQuery.data,
      taxSettings: referenceDataQuery.data.taxSettings,
    }).catch(() => {});
  }, [cashiersQuery.data, isAuthenticated, isOnline, referenceDataQuery.data]);

  const offlineSyncingRef = useRef(false);
  useEffect(() => {
    if (!isOnline || !isAuthenticated || offlineSyncingRef.current) return;
    let cancelled = false;
    const sync = async () => {
      offlineSyncingRef.current = true;
      try {
        for (const record of await listOfflineSales()) {
          if (cancelled) break;
          try {
            await offlineSyncMutation.mutateAsync(record.payload as never);
            await removeOfflineSale(record.offlineId);
          } catch (error) {
            await markOfflineSaleAttempt(record.offlineId, error instanceof Error ? error.message : "Sync failed");
            break;
          }
        }
        if (!cancelled) setOfflineSalesCount((await listOfflineSales()).length);
      } finally {
        offlineSyncingRef.current = false;
      }
    };
    void sync();
    return () => { cancelled = true; };
  }, [isAuthenticated, isOnline, offlineSyncMutation]);

  useEffect(() => {
    if (!loading && !isAuthenticated && !canUseOffline) navigate("/masdar-pos/login");
  }, [canUseOffline, isAuthenticated, loading, navigate]);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem("masdarpos-sale-return");
      if (!raw) return;
      const saved = JSON.parse(raw) as Partial<PosDraftPayload>;
      if (!Array.isArray(saved.cart)) return;
      setCart(saved.cart as SaleLine[]);
      setSelectedCustomerId(saved.customerId ?? null);
      setCustomerSearch(saved.customerSearch ?? "");
      setDiscountInput(saved.discountInput ?? "0");
      setCouponInput(saved.couponInput ?? "");
      setAppliedCouponCode(saved.appliedCouponCode ?? "");
      setCouponDiscount(Number(saved.couponDiscount ?? 0));
      setTaxRateInput(saved.taxRateInput ?? "0");
      sessionStorage.removeItem("masdarpos-sale-return");
    } catch {
      sessionStorage.removeItem("masdarpos-sale-return");
    }
  }, []);

  useEffect(() => {
    const closeCustomerMenu = (event: MouseEvent) => {
      if (!customerPickerRef.current?.contains(event.target as Node)) setCustomerMenuOpen(false);
    };
    document.addEventListener("mousedown", closeCustomerMenu);
    return () => document.removeEventListener("mousedown", closeCustomerMenu);
  }, []);

  const notifyFutureStep = () => {
    toast.info(isArabic ? "ستتوفر هذه الخطوة ضمن مراحل شاشة البيع القادمة." : "This action will be enabled in the next sale-screen steps.");
  };

  const submitNewCustomer = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!newCustomerPhoneValidation.valid) {
      toast.error(isArabic ? "أدخل رقم هاتف صحيحاً." : "Enter a valid phone number.");
      return;
    }
    if (newCustomerPhoneValidation.duplicate) {
      toast.error(isArabic ? "رقم الهاتف مسجل مسبقاً لعميل آخر." : "This phone number is already registered to another customer.");
      return;
    }
    if (!newCustomerLocation) {
      toast.error(isArabic ? "حدد موقع العميل على الخريطة أولاً." : "Choose the customer's location on the map first.");
      return;
    }
    createCustomerMutation.mutate({
      ...newCustomer,
      name: newCustomer.name.trim(),
      phone: newCustomerPhoneValidation.composed,
      city: newCustomer.city.trim(),
      flat: newCustomer.flat.trim(),
      building: newCustomer.building.trim(),
      road: newCustomer.road.trim(),
      block: newCustomer.block.trim(),
      area: newCustomer.area.trim(),
      locationLat: newCustomerLocation.lat,
      locationLng: newCustomerLocation.lng,
    });
  };

  const searchResults = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase();
    if (!needle) return [];
    // الأقرب أولاً: المطابق تماماً ثم ما يبدأ بالنص ثم ما يحتويه، حتى لا يضيع الصنف بين آلاف الأصناف.
    const matches: { product: PosSearchProduct; rank: number }[] = [];
    for (const product of products) {
      const values = [product.name, product.nameEn, product.productCode, product.barcode]
        .filter(Boolean)
        .map((value) => String(value).toLocaleLowerCase());
      if (!values.some((value) => value.includes(needle))) continue;
      matches.push({ product, rank: values.includes(needle) ? 0 : values.some((value) => value.startsWith(needle)) ? 1 : 2 });
    }
    return matches
      .sort((a, b) => a.rank - b.rank)
      .slice(0, searchLimit)
      .map(({ product }) => product);
  }, [products, search, searchLimit]);

  const customerSearchResults = useMemo(() => {
    const rawNeedle = customerSearch.trim();
    const needle = rawNeedle.toLocaleLowerCase();
    const phoneNeedle = rawNeedle.replace(/\D/g, "");
    const ranked = customers.map((customer) => {
      const name = String(customer.name ?? "").toLocaleLowerCase();
      const phone = String(customer.phone ?? "").toLocaleLowerCase();
      const normalizedPhone = phone.replace(/\D/g, "");
      const city = String(customer.city ?? "").toLocaleLowerCase();
      const area = String(customer.area ?? "").toLocaleLowerCase();
      let score = rawNeedle ? -1 : 0;
      if (rawNeedle) {
        if (phoneNeedle.length >= 3 && normalizedPhone === phoneNeedle) score = 1000;
        else if (phoneNeedle.length >= 3 && normalizedPhone.startsWith(phoneNeedle)) score = 850 - phoneNeedle.length;
        else if (phoneNeedle.length >= 3 && normalizedPhone.includes(phoneNeedle)) score = 700 - normalizedPhone.indexOf(phoneNeedle);
        else if (name === needle) score = 650;
        else if (name.startsWith(needle)) score = 560;
        else if (name.includes(needle)) score = 460 - name.indexOf(needle);
        else if (phone.includes(needle) || city.includes(needle) || area.includes(needle)) score = 300;
      }
      return { customer, score };
    });
    return ranked
      .filter(({ score }) => score >= 0)
      .sort((a, b) => b.score - a.score || a.customer.name.localeCompare(b.customer.name))
      .slice(0, 6)
      .map(({ customer }) => customer);
  }, [customerSearch, customers]);

  const selectedCustomer = useMemo(
    () => customers.find((customer) => customer.id === selectedCustomerId) ?? null,
    [customers, selectedCustomerId],
  );
  const selectedCashier = useMemo(
    () => ((cashiersQuery.data ?? offlineReferenceData?.terminals ?? []) as NonNullable<typeof cashiersQuery.data>).find((cashier) => cashier.id === activeTerminalId) ?? null,
    [cashiersQuery.data, offlineReferenceData?.terminals, activeTerminalId],
  );
  const cashierName = selectedCashier?.name || (isArabic ? "كاشير مصدر - MASDAR" : "Masdar cashier");

  const subtotal = useMemo(
    () => round3(cart.reduce((total, item) => total + getLinePricing(item).total, 0)),
    [cart],
  );
  const manualDiscount = Math.min(subtotal, Math.max(0, Number(discountInput) || 0));
  const usableCouponDiscount = Math.min(Math.max(0, subtotal - manualDiscount), couponDiscount);
  const taxSettings = (taxSettingsQuery.data ?? offlineReferenceData?.taxSettings) as PosTaxSettings | null | undefined;
  const lineTaxDetails = useMemo(() => cart.map((item) => {
    const lineTotal = getLinePricing(item).total;
    return { item, lineTotal, ...calculateLineTax(lineTotal, item.taxCategory, item.taxType, taxSettings) };
  }), [cart, taxSettings]);
  const taxableAmount = Math.max(0, subtotal - manualDiscount - usableCouponDiscount);
  const taxAmount = round3(lineTaxDetails.reduce((sum, line) => sum + line.taxAmount, 0));
  const addedTaxAmount = round3(lineTaxDetails.reduce((sum, line) => sum + line.addedAmount, 0));
  const cartTotal = round3(taxableAmount + addedTaxAmount);
  const productDetailsItem = useMemo(
    () => cart.find((item) => item.id === productDetailsId) ?? null,
    [cart, productDetailsId],
  );
  const productDetailsPricing = productDetailsItem ? getLinePricing(productDetailsItem) : null;
  const productDetailsTax = productDetailsItem
    ? lineTaxDetails.find((line) => line.item.id === productDetailsItem.id)?.taxAmount ?? 0
    : 0;
  const productDetailsAddedTax = productDetailsItem
    ? lineTaxDetails.find((line) => line.item.id === productDetailsItem.id)?.addedAmount ?? 0
    : 0;

  const validateCouponMutation = trpc.pos.validateCoupon.useMutation({
    onSuccess: (result) => {
      setAppliedCouponCode(result.code);
      setCouponDiscount(result.discount);
      setCouponDialogOpen(false);
      toast.success(isArabic ? `تم تطبيق كوبون ${result.code}` : `Coupon ${result.code} applied`);
    },
    onError: (error) => {
      setAppliedCouponCode("");
      setCouponDiscount(0);
      toast.error(error.message || (isArabic ? "تعذر تطبيق الكوبون" : "Coupon could not be applied"));
    },
  });

  // كوبون مقروء بالكاميرا: نتيجته تظهر داخل القارئ بدل التنبيهات.
  const scanCouponMutation = trpc.pos.validateCoupon.useMutation();

  const clearInvoice = () => {
    setCart([]);
    setDiscountInput("0");
    setCouponInput("");
    setAppliedCouponCode("");
    setCouponDiscount(0);
    setTaxRateInput("0");
    setCustomerSearch("");
    setSelectedCustomerId(null);
  };

  const saveDraftMutation = trpc.pos.saveDraft.useMutation({
    onSuccess: () => {
      void utils.pos.drafts.invalidate({ terminalId: activeTerminalId });
      clearInvoice();
      setDraftsOpen(true);
      toast.success(isArabic ? "تم حفظ الفاتورة كمسودة." : "Invoice saved as a draft.");
    },
    onError: (error) => toast.error(error.message),
  });

  const deleteDraftMutation = trpc.pos.deleteDraft.useMutation({
    onSuccess: () => void utils.pos.drafts.invalidate({ terminalId: activeTerminalId }),
    onError: (error) => toast.error(error.message),
  });

  const cancelInvoiceMutation = trpc.pos.cancelInvoice.useMutation({
    onSuccess: () => {
      clearInvoice();
      setCancellationPin("");
      setCancelDialogOpen(false);
      void utils.pos.cancellationAudits.invalidate({ terminalId: activeTerminalId });
      toast.success(isArabic ? "تم إلغاء الفاتورة الحالية." : "The current invoice has been cancelled.");
    },
    onError: (error) => toast.error(error.message),
  });

  useEffect(() => {
    try {
      window.localStorage.setItem("mpos-unknown-barcodes", JSON.stringify(unknownBarcodes));
    } catch {
      // التخزين المحلي اختياري عند تقييد المتصفح.
    }
  }, [unknownBarcodes]);

  const recordUnknownBarcode = (value: string) => {
    const code = value.trim();
    if (!code) return;
    setUnknownBarcodes((current) => {
      const existing = current.find((item) => item.code === code);
      const next = existing
        ? current.map((item) => item.code === code ? { ...item, count: item.count + 1, lastSeen: Date.now() } : item)
        : [{ code, count: 1, lastSeen: Date.now() }, ...current];
      return next.sort((a, b) => b.lastSeen - a.lastSeen).slice(0, 100);
    });
  };

  const flashBarcodeSuccess = () => {
    setBarcodeSuccessFlash(true);
    window.setTimeout(() => setBarcodeSuccessFlash(false), 650);
  };

  const parseScaleBarcode = (barcode: string): ScaleBarcodeParts | null => {
    let normalized = barcode.trim().replace(/\D/g, "");
    // بعض قارئات EAN تعيد 0 بادئاً أو لا تعيد رقم التحقق، لذلك نقبل
    // 12/13 رقماً ونسخة 14 رقماً ذات الصفر البادئ أيضاً.
    if (normalized.length === 14 && normalized.startsWith("0")) normalized = normalized.slice(1);
    if (!normalized.startsWith("99") || (normalized.length !== 12 && normalized.length !== 13)) return null;
    const payload = normalized.length === 13 ? normalized.slice(2, -1) : normalized.slice(2);
    const itemCode = payload.slice(0, -5);
    const weightGrams = Number(payload.slice(-5));
    if (!/^9\d{3,6}$/.test(itemCode) || !Number.isFinite(weightGrams) || weightGrams <= 0) return null;
    return { itemCode, quantity: Number((weightGrams / 1000).toFixed(3)) };
  };

  const findScaleBarcodeProduct = (barcode: string): BarcodeMatch | null => {
    const parts = parseScaleBarcode(barcode);
    if (!parts) return null;
    const itemCode = parts.itemCode;
    // قد يُحفظ نفس الصنف في النظام بإحدى الصيغ الظاهرة في بطاقة الصنف:
    // 000105 (الكود المطبوع) أو 990105 (99 + الجزء بعد بادئة الميزان)،
    // بينما الجزء الموجود داخل باركود الميزان هو 90105.
    const itemTail = itemCode.startsWith("9") ? itemCode.slice(1) : itemCode;
    const productCodeCandidates = new Set([
      itemCode,
      itemTail.padStart(6, "0"),
      `99${itemTail}`,
      `99${itemTail.padStart(4, "0")}`,
      `99${itemCode}`,
      `0${itemCode}`,
    ]);
    const normalizeCode = (value: string) => value.trim()
      .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
      .replace(/\D/g, "");
    const exactProductCode = products.find((candidate) => {
      const storedProductCode = normalizeCode(String(candidate.productCode ?? ""));
      const storedBarcode = normalizeCode(String(candidate.barcode ?? ""));
      // قد يكون الرقم الظاهر في بطاقة الصنف محفوظاً كـ productCode أو barcode.
      return productCodeCandidates.has(storedProductCode) || productCodeCandidates.has(storedBarcode);
    });
    const product = exactProductCode ?? products.find((candidate) => {
      // fallback محدود فقط للأكواد القديمة التي أزيلت منها الأصفار في التخزين.
      const productCode = normalizeCode(String(candidate.productCode ?? ""));
      const barcodeCode = normalizeCode(String(candidate.barcode ?? ""));
      return Array.from(productCodeCandidates).some((code) =>
        productCode.replace(/^0+/, "") === code.replace(/^0+/, "") ||
        barcodeCode.replace(/^0+/, "") === code.replace(/^0+/, ""));
    });
    if (!product) return null;
    return {
      product,
      selectedUnit: product.unitLabel ?? getProductUnits(product)[0] ?? "كجم",
      quantity: parts.quantity,
      scaleBarcode: true,
    };
  };

  const findBarcodeProduct = (barcode: string): BarcodeMatch | null => {
    const normalized = barcode.trim().toLocaleLowerCase();
    const scaleMatch = findScaleBarcodeProduct(normalized);
    if (scaleMatch) return scaleMatch;
    for (const product of products) {
      if (product.barcode?.trim().toLocaleLowerCase() === normalized) {
        return { product, selectedUnit: product.unitLabel ?? getProductUnits(product)[0] ?? "" };
      }
      const conversion = parseUnitConversions(product.unitConversions).find(
        (candidate) => candidate.barcode?.trim().toLocaleLowerCase() === normalized,
      );
      if (conversion) return { product, selectedUnit: conversion.label };
    }
    return null;
  };

  const addProduct = (product: PosSearchProduct, selectedUnit = product.unitLabel ?? getProductUnits(product)[0] ?? "", quantity = 1, scaleBarcode = false) => {
    setExitingProductIds((current) => {
      if (!current.has(product.id)) return current;
      const next = new Set(current);
      next.delete(product.id);
      return next;
    });
    setCart((current) => {
      const existing = current.find((item) => item.id === product.id && item.selectedUnit === selectedUnit);
      return existing
        ? current.map((item) => item.id === product.id && item.selectedUnit === selectedUnit ? { ...item, quantity: Number((item.quantity + quantity).toFixed(3)) } : item)
        : [...current, { ...product, quantity, selectedUnit, scaleBarcode }];
    });
    setAnimatedProductId(product.id);
    window.setTimeout(() => setAnimatedProductId((current) => current === product.id ? null : current), 260);
    setSearch("");
    // أثناء المسح بالكاميرا لا نفتح لوحة مفاتيح الهاتف فوق الفاتورة.
    if (!barcodeScannerOpen) window.setTimeout(() => searchInputRef.current?.focus(), 0);
  };

  useEffect(() => {
    const entered = search.trim().toLocaleLowerCase();
    if (!entered) return;
    const barcodeMatch = findBarcodeProduct(entered);
    const exactBarcode = barcodeMatch?.product ?? null;
    const now = Date.now();
    const previousInput = barcodeInputRef.current;
    const rapidInput = previousInput.lastAt > 0 && now - previousInput.lastAt < 45;
    barcodeInputRef.current = { lastAt: now, rapid: previousInput.rapid || rapidInput, value: entered };
    if (!exactBarcode) {
      // لا نقطع كتابة البحث العادي؛ نطلق التحذير فقط عندما تبدو القراءة آلية وسريعة
      // وذات قيمة رقمية، وهي صيغة باركود المنتجات المعتادة.
      if (!barcodeInputRef.current.rapid || !/^\d{4,}$/.test(entered)) return;
      const unknownTimer = window.setTimeout(() => {
        if (barcodeInputRef.current.value !== entered) return;
        if (barcodeUnknownSound) playBarcodeErrorTone();
        recordUnknownBarcode(entered);
        toast.error(isArabic ? "الباركود غير مسجل في قاعدة البيانات" : "This barcode is not registered");
        barcodeInputRef.current = { lastAt: 0, rapid: false, value: "" };
        setSearch("");
        window.setTimeout(() => searchInputRef.current?.focus(), 0);
      }, barcodeScanDelay);
      return () => window.clearTimeout(unknownTimer);
    }

    // قارئ الباركود اليدوي يرسل الأحرف تباعاً؛ ننتظر لحظة قصيرة حتى تكتمل القراءة
    // ثم نضيف الصنف مباشرة دون مطالبة الكاشير بالضغط على Enter.
    if (barcodeProcessingRef.current === entered) return;
    // بعد اكتشاف نمط قارئ سريع، لا ننتظر مهلة الكتابة اليدوية كاملة.
    // هذا يختصر زمناً ملحوظاً من دون قطع باركود الميزان أو الباركود البديل.
    const settleDelay = barcodeInputRef.current.rapid ? Math.min(barcodeScanDelay, 28) : barcodeScanDelay;
    const addTimer = window.setTimeout(() => {
      if (barcodeProcessingRef.current === entered) return;
      barcodeProcessingRef.current = entered;
      barcodeInputRef.current = { lastAt: 0, rapid: false, value: "" };
      const selectedUnit = barcodeMatch?.selectedUnit ?? exactBarcode.unitLabel ?? "";
      addProduct(exactBarcode, selectedUnit, barcodeMatch?.quantity ?? 1, barcodeMatch?.scaleBarcode ?? false);
      playBarcodeSuccessTone();
      flashBarcodeSuccess();
      const offerApplied = exactBarcode.salePrice != null && (exactBarcode.saleUnitLabel ?? exactBarcode.unitLabel) === selectedUnit;
      toast.success(offerApplied
        ? (isArabic ? `تمت إضافة ${exactBarcode.name} بوحدة ${selectedUnit} وتطبيق العرض` : `${exactBarcode.nameEn || exactBarcode.name} added with the ${selectedUnit} offer`)
        : barcodeMatch?.scaleBarcode
          ? (isArabic ? `تمت إضافة ${exactBarcode.name} بكمية ${barcodeMatch.quantity?.toFixed(3)} كجم` : `${exactBarcode.nameEn || exactBarcode.name} added: ${barcodeMatch.quantity?.toFixed(3)} kg`)
          : (isArabic ? `تمت إضافة ${exactBarcode.name}` : `${exactBarcode.nameEn || exactBarcode.name} added`));
      // يسمح بإعادة قراءة نفس الكود بعد انتهاء دورة الإدخال الحالية.
      window.setTimeout(() => {
        if (barcodeProcessingRef.current === entered) barcodeProcessingRef.current = null;
      }, 220);
    }, settleDelay);
    return () => window.clearTimeout(addTimer);
  }, [barcodeScanDelay, barcodeUnknownSound, isArabic, products, search]);

  const updateProductQuantity = (productId: number, change: number) => {
    setCart((current) => current
      .map((item) => item.id === productId ? { ...item, quantity: item.quantity + change } : item)
      .filter((item) => item.quantity > 0));
    if (change > 0) {
      setAnimatedProductId(productId);
      window.setTimeout(() => setAnimatedProductId((current) => current === productId ? null : current), 260);
    }
  };

  const setProductQuantity = (productId: number, rawQuantity: string) => {
    const parsed = Number.parseFloat(rawQuantity);
    if (!Number.isFinite(parsed)) return;
    setCart((current) => current.map((item) => {
      if (item.id !== productId) return item;
      const decimal = supportsDecimalQuantity(item.selectedUnit);
      const quantity = decimal
        ? Math.min(999999, Math.max(0.001, Number(parsed.toFixed(3))))
        : Math.min(999999, Math.max(1, Math.round(parsed)));
      return { ...item, quantity };
    }));
  };

  const removeProduct = (productId: number) => {
    setExitingProductIds((current) => new Set(current).add(productId));
    window.setTimeout(() => {
      setCart((current) => current.filter((item) => item.id !== productId));
      setExitingProductIds((current) => {
        const next = new Set(current);
        next.delete(productId);
        return next;
      });
    }, 180);
  };

  const updateProductUnit = (productId: number, currentUnit: string, selectedUnit: string) => {
    setCart((current) => current.map((item) => {
      if (item.id !== productId || item.selectedUnit !== currentUnit) return item;
      const quantity = supportsDecimalQuantity(selectedUnit) ? item.quantity : Math.max(1, Math.round(item.quantity));
      return { ...item, selectedUnit, quantity };
    }));
  };

  const saveCurrentDraft = () => {
    if (!cart.length) {
      toast.error(isArabic ? "أضف صنفاً واحداً على الأقل قبل حفظ المسودة." : "Add at least one item before saving a draft.");
      return;
    }
    if (!activeTerminalId) {
      toast.error(isArabic ? "تعذر تحديد محطة الكاشير لحفظ المسودة." : "A cashier terminal is required to save a draft.");
      return;
    }
    const draft: PosDraftPayload = {
      cart,
      customerId: selectedCustomerId,
      customerSearch,
      discountInput,
      couponInput,
      appliedCouponCode,
      couponDiscount,
      taxRateInput,
    };
    saveDraftMutation.mutate({
      terminalId: activeTerminalId,
      customerId: selectedCustomerId ?? undefined,
      draftJson: JSON.stringify(draft),
    });
  };

  const restoreDraft = (id: number, draftJson: string) => {
    try {
      const draft = JSON.parse(draftJson) as Partial<PosDraftPayload>;
      if (!Array.isArray(draft.cart)) throw new Error("invalid-draft");
      setCart(draft.cart as SaleLine[]);
      setSelectedCustomerId(draft.customerId ?? null);
      setCustomerSearch(draft.customerSearch ?? "");
      setDiscountInput(draft.discountInput ?? "0");
      setCouponInput(draft.couponInput ?? "");
      setAppliedCouponCode(draft.appliedCouponCode ?? "");
      setCouponDiscount(Number(draft.couponDiscount ?? 0));
      setTaxRateInput(draft.taxRateInput ?? "0");
      deleteDraftMutation.mutate({ id, terminalId: activeTerminalId });
      setDraftsOpen(false);
      toast.success(isArabic ? "تمت استعادة المسودة إلى الفاتورة الحالية." : "Draft restored to the current invoice.");
    } catch {
      toast.error(isArabic ? "تعذر قراءة بيانات هذه المسودة." : "This draft could not be read.");
    }
  };

  const requestInvoiceCancellation = () => {
    if (!cart.length && !selectedCustomerId && !Number(discountInput) && !appliedCouponCode) {
      clearInvoice();
      return;
    }
    setCancellationPin("");
    setCancelDialogOpen(true);
  };

  const confirmInvoiceCancellation = () => {
    if (!cancellationPin.trim()) {
      toast.error(isArabic ? "أدخل الرقم السري لتأكيد الإلغاء." : "Enter the password to confirm cancellation.");
      return;
    }
    if (!activeTerminalId) {
      toast.error(isArabic ? "تعذر تحديد محطة الكاشير." : "A cashier terminal is required.");
      return;
    }
    const invoiceSnapshot = {
      customerId: selectedCustomerId,
      customerName: selectedCustomer?.name ?? null,
      cart,
      discountInput,
      couponInput,
      appliedCouponCode,
      taxRateInput,
      subtotal,
      discountAmount: round3(manualDiscount + usableCouponDiscount),
      taxAmount,
      totalAmount: cartTotal,
    };
    cancelInvoiceMutation.mutate({
      terminalId: activeTerminalId,
      pin: cancellationPin,
      customerId: selectedCustomerId ?? undefined,
      invoiceJson: JSON.stringify(invoiceSnapshot),
      lineCount: cart.reduce((count, item) => count + item.quantity, 0),
      subtotal,
      discountAmount: round3(manualDiscount + usableCouponDiscount),
      taxAmount,
      totalAmount: cartTotal,
    });
  };

  const selectCustomer = (customer: PosCustomer) => {
    setSelectedCustomerId(customer.id);
    setCustomerSearch(customer.name);
    setCustomerMenuOpen(false);
  };

  const normalizePhone = (value: string) => value.replace(/[^0-9]/g, "");
  const handleCustomerSearchKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const entered = customerSearch.trim().toLocaleLowerCase();
    const phone = normalizePhone(entered);
    const exact = customers.find((customer) =>
      (phone.length >= 6 && normalizePhone(customer.phone ?? "") === phone) ||
      String(customer.id) === entered,
    );
    if (exact) {
      selectCustomer(exact);
      toast.success(isArabic ? `تم اختيار ${exact.name}` : `${exact.name} selected`);
    } else if (entered) {
      toast.error(isArabic ? "لم يتم العثور على عميل بهذا الرقم." : "No customer was found with this number.");
    }
  };

  const handleCustomerCardDetected = (value: string): ScanOutcome => {
    if (customerRequirementOpen) {
      setCustomerRequirementValue(value.trim());
      return { status: "success", title: isArabic ? "تمت قراءة رمز العميل" : "Customer code scanned", detail: isArabic ? "اختر الاقتراح المطابق" : "Choose the matching suggestion" };
    }
    const entered = value.trim().toLocaleLowerCase();
    const phone = normalizePhone(entered);
    const customer = customers.find((candidate) =>
      (phone.length >= 6 && normalizePhone(candidate.phone ?? "") === phone) ||
      String(candidate.id) === entered,
    );
    if (customer) {
      selectCustomer(customer);
      return { status: "success", title: customer.name, detail: `${isArabic ? "تم اختيار العميل" : "Customer selected"}${customer.phone ? ` · \u2068${customer.phone}\u2069` : ""}` };
    }
    return { status: "error", title: isArabic ? "العميل غير مسجل" : "Customer not found", detail: `${isArabic ? "لا توجد بطاقة بالرقم" : "No card with number"} \u2068${value.trim()}\u2069` };
  };

  const handleBarcodeDetected = (barcode: string): ScanOutcome | Promise<ScanOutcome> => {
    const barcodeMatch = findBarcodeProduct(barcode);
    const product = barcodeMatch?.product;
    if (product) {
      const selectedUnit = barcodeMatch.selectedUnit;
      const addedQuantity = barcodeMatch.quantity ?? 1;
      const inCart = cart.find((item) => item.id === product.id && item.selectedUnit === selectedUnit)?.quantity ?? 0;
      addProduct(product, selectedUnit, addedQuantity, barcodeMatch.scaleBarcode ?? false);
      flashBarcodeSuccess();
      // آخر صنف مُضاف هو أول سطر في الفاتورة.
      saleItemsRef.current?.scrollTo({ top: 0 });
      const offerApplied = product.salePrice != null && (product.saleUnitLabel ?? product.unitLabel) === selectedUnit;
      const total = Number((inCart + addedQuantity).toFixed(3));
      return {
        status: "success",
        title: isArabic ? product.name : product.nameEn || product.name,
        detail: `${isArabic ? "تمت الإضافة · الكمية في الفاتورة" : "Added · quantity in invoice"}: ${total}${selectedUnit ? ` ${selectedUnit}` : ""}${offerApplied ? (isArabic ? " · عرض" : " · offer") : ""}`,
      };
    }

    const notFound = (): ScanOutcome => {
      recordUnknownBarcode(barcode);
      const scaleParts = parseScaleBarcode(barcode);
      return scaleParts
        ? { status: "error", title: isArabic ? "لم تتم الإضافة: صنف الميزان غير مسجل" : "Not added: scale item not registered", detail: isArabic ? `كود الصنف ${scaleParts.itemCode} · ${scaleParts.quantity.toFixed(3)} كجم` : `Item code ${scaleParts.itemCode} · ${scaleParts.quantity.toFixed(3)} kg` }
        : { status: "error", title: isArabic ? "لم تتم الإضافة: الصنف غير مسجل" : "Not added: item not registered", detail: `${isArabic ? "الباركود" : "Barcode"} \u2068${barcode.trim()}\u2069` };
    };

    // قد يكون الرمز كوبون خصم؛ لا نعرض نجاحاً قبل أن يؤكده الخادم.
    const couponCode = barcode.trim().toUpperCase();
    if (couponCode && activeTerminalId && subtotal > 0 && isOnline) {
      return scanCouponMutation.mutateAsync({ terminalId: activeTerminalId, couponCode, subtotal }).then((result): ScanOutcome => {
        setCouponInput(result.code);
        setAppliedCouponCode(result.code);
        setCouponDiscount(result.discount);
        return { status: "success", title: isArabic ? `تم تطبيق كوبون ${result.code}` : `Coupon ${result.code} applied`, detail: `${isArabic ? "الخصم" : "Discount"}: ${result.discount.toFixed(3)}` };
      }, (error): ScanOutcome => /^\d+$/.test(couponCode)
        ? notFound()
        : { status: "error", title: isArabic ? "لم يُقبل الرمز" : "Code not accepted", detail: error instanceof Error ? error.message : couponCode });
    }
    return notFound();
  };

  const handleSearchKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const entered = search.trim().toLocaleLowerCase();
    const barcodeMatch = findBarcodeProduct(entered);
    if (barcodeMatch) {
      addProduct(barcodeMatch.product, barcodeMatch.selectedUnit);
      return;
    }
    if (searchResults.length === 1) {
      addProduct(searchResults[0]);
      return;
    }
    if (entered && activeTerminalId && subtotal > 0 && isOnline) {
      setCouponInput(search.trim().toUpperCase());
      validateCouponMutation.mutate({ terminalId: activeTerminalId, couponCode: search.trim().toUpperCase(), subtotal });
    }
  };

  const applyCoupon = () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setAppliedCouponCode("");
      setCouponDiscount(0);
      return;
    }
    if (!activeTerminalId) {
      toast.error(isArabic ? "اختر محطة تشغيل صالحة قبل تطبيق الكوبون" : "Select a valid terminal before applying a coupon");
      return;
    }
    if (subtotal <= 0) {
      toast.error(isArabic ? "أضف صنفاً إلى الفاتورة قبل تطبيق الكوبون" : "Add an item before applying a coupon");
      return;
    }
    validateCouponMutation.mutate({ terminalId: activeTerminalId, couponCode: code, subtotal });
  };

  const handleProceedToPayment = () => {
    if (cashiersQuery.isLoading) {
      toast.info(isArabic ? "جارِ التحقق من محطة الكاشير…" : "Checking the cashier terminal…");
      return;
    }
    if (!activeTerminalId) {
      toast.error(isArabic ? "لا توجد محطة كاشير نشطة مرتبطة بحسابك مع سجل نقدي مفتوح" : "No active cashier terminal with an open cash register is available for your account");
      return;
    }
    if (cart.length === 0) {
      toast.error(isArabic ? "أضف صنفاً واحداً على الأقل قبل الدفع" : "Add at least one item before payment");
      window.setTimeout(() => searchInputRef.current?.focus(), 0);
      return;
    }
    proceedToPayment();
  };

  // اختصارات الكاشير: Ctrl/Cmd+K للبحث، Ctrl/Cmd+S للحفظ، وF4 للانتقال للدفع.
  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTyping = target?.tagName === "INPUT" || target?.tagName === "TEXTAREA" || target?.isContentEditable;
      if (event.key === "F4") {
        event.preventDefault();
        if (cart.length > 0) handleProceedToPayment();
        return;
      }
      if (!(event.ctrlKey || event.metaKey)) return;
      if (event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      } else if (event.key.toLowerCase() === "s" && !isTyping) {
        event.preventDefault();
        void saveCurrentDraft();
      }
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [cart.length, handleProceedToPayment, saveCurrentDraft]);

  const proceedToPayment = (customerIdOverride?: number) => {
    const paymentCustomerId = customerIdOverride ?? selectedCustomer?.id ?? null;

    try {
      sessionStorage.setItem("masdarpos-payment-context", JSON.stringify({
        terminalId: activeTerminalId,
        customerId: paymentCustomerId,
        items: cart.map((item) => ({ productId: item.id, quantity: item.quantity, unitLabel: item.selectedUnit || undefined })),
        subtotal,
        discount: manualDiscount,
        couponCode: appliedCouponCode || undefined,
        requireCustomerAtSale,
      }));
      sessionStorage.setItem("masdarpos-sale-return", JSON.stringify({
        cart,
        customerId: paymentCustomerId,
        customerSearch,
        discountInput,
        couponInput,
        appliedCouponCode,
        couponDiscount,
        taxRateInput,
      }));
    } catch {
      // يظل الانتقال متاحاً في البيئات التي لا توفر تخزين الجلسة.
    }
    navigate(`/masdar-pos/payment?terminalId=${activeTerminalId || ""}&total=${cartTotal}&items=${cart.length}&customerId=${paymentCustomerId ?? ""}&cashier=${encodeURIComponent(cashierName)}`);
  };

  const confirmRequiredCustomer = () => {
    const entered = customerRequirementValue.trim().toLocaleLowerCase();
    if (!entered) {
      toast.error(isArabic ? "أدخل اسم العميل أو رقم حسابه أو رقم هاتفه." : "Enter the customer name, account number, or phone.");
      return;
    }
    const phone = normalizePhone(entered);
    const exactMatches = customers.filter((customer) => customer.name.toLocaleLowerCase() === entered || String(customer.id) === entered || (phone.length >= 6 && normalizePhone(customer.phone ?? "") === phone));
    const matches = exactMatches.length === 1 ? exactMatches : customerRequirementSuggestions;
    if (matches.length !== 1) {
      toast.error(isArabic ? "لم يتم العثور على عميل مسجل مطابق. اختر العميل من القائمة أو تحقق من البيانات." : "No single registered customer matched. Select the customer or check the entered data.");
      return;
    }
    selectCustomer(matches[0]);
    setCustomerRequirementOpen(false);
    toast.success(isArabic ? `تم اختيار ${matches[0].name} ومتابعة الفاتورة.` : `${matches[0].name} selected. Continuing the invoice.`);
    window.setTimeout(() => proceedToPayment(matches[0].id), 0);
  };

  if ((loading && !hasOfflineSession) || (!isAuthenticated && !canUseOffline)) {
    return <div className="min-h-[100dvh] bg-white" dir={dir} />;
  }

  const labels = isArabic
    ? {
      cash: "CASH",
      customerSearch: "ابحث باسم العميل أو رقم الهاتف",
      customerPhone: "الهاتف",
      noCustomers: "لا يوجد عملاء مطابقون",
      search: "كود المنتج / اسم المنتج",
        product: "المنتج",
        quantity: "الكمية",
        total: "المجموع",
        coupon: "كوبون",
        discount: "الخصم",
        tax: "النظام الضريبي",
        delivery: "رسوم التوصيل",
        grandTotal: "الإجمالي",
        hold: "وقف التنفيذ",
        cancel: "إلغاء",
        pay: "دفع",
      }
    : {
      cash: "CASH",
      customerSearch: "Search by customer name or phone",
      customerPhone: "Phone",
      noCustomers: "No matching customers",
      search: "Product code / product name",
        product: "Product",
        quantity: "Qty",
        total: "Total",
        coupon: "Coupon",
        discount: "Discount",
        tax: "Tax system",
        delivery: "Delivery fee",
        grandTotal: "Grand total",
        hold: "Hold",
        cancel: "Cancel",
        pay: "Pay",
      };

  return (
    <div className={`${isDesktopApp ? "pt-9" : ""} mpos-premium-shell min-h-[100dvh] text-slate-950`} dir={dir}>
      <main data-density={uiDensity} onTouchStart={handleMposTouchStart} onTouchEnd={handleMposTouchEnd} style={{ zoom: uiScale, ["--mpos-table-font-scale" as string]: uiFontScale, touchAction: "pan-y" } as CSSProperties} className="mpos-sale-main relative mx-auto flex h-[100dvh] min-h-0 w-full max-w-[540px] flex-col overflow-hidden bg-white/95 shadow-[0_24px_70px_rgba(22,67,101,0.28)] sm:my-3 sm:h-[calc(100dvh-1.5rem)] sm:rounded-2xl md:max-w-[920px] lg:max-w-[1080px] xl:max-w-[1320px] 2xl:max-w-[1680px]">
        <section className="mpos-phone-bar md:hidden" dir="ltr" aria-label={isArabic ? "شريط نقطة البيع" : "Point of sale bar"}>
          <button type="button" onClick={() => navigate(`/masdar-pos/register?terminalId=${activeTerminalId || ""}`)} aria-label={isArabic ? "بيانات الوردية" : "Shift data"}><ShiftGaugeIcon /></button>
          <button type="button" onClick={() => navigate(`/masdar-pos/sales?terminalId=${activeTerminalId || ""}`)} aria-label={isArabic ? "استعراض المبيعات" : "Review sales"}><SalesReceiptIcon /></button>
          <button type="button" onClick={() => setRegisterReportOpen(true)} aria-label={isArabic ? "تقرير السجل الحالي" : "Current register report"}><HeldInvoicesIcon /></button>
          <button type="button" className="mpos-phone-menu" onClick={() => setMobileActionsOpen(true)} aria-label={isArabic ? `فتح القائمة، ${savedDraftCount} فاتورة معلقة` : `Open menu, ${savedDraftCount} suspended invoices`}><span /><span /><span />{savedDraftCount > 0 ? <b className="mpos-phone-badge">{savedDraftCount > 99 ? "99+" : savedDraftCount}</b> : null}</button>
        </section>
        {registerReportOpen ? <MposRegisterReport terminalId={activeTerminalId} isArabic={isArabic} pendingOffline={offlineSalesCount} onClose={() => setRegisterReportOpen(false)} onEnded={() => navigate("/masdar-pos")} /> : null}
        <section data-online={isOnline} className="mpos-sale-status flex h-[24px] shrink-0 items-center justify-between gap-2 border-b border-sky-100 bg-[#f7fbfe] px-3 text-[8px] font-semibold text-[#245b7f]" dir={dir} aria-label={isArabic ? "حالة شاشة البيع" : "Sale screen status"}>
          <span className="flex min-w-0 items-center gap-1.5 truncate"><span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500 shadow-[0_0_0_3px_rgba(16,185,129,0.12)]" /><span className="truncate">{activeTerminal ? `${activeTerminal.name}${activeTerminal.code ? ` · ${activeTerminal.code}` : ""}` : (isArabic ? "جارِ التحقق من الكاشير" : "Verifying cashier")}</span></span>
          <button type="button" onClick={() => setSyncStatusOpen(true)} className={`flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 shadow-sm transition hover:ring-2 hover:ring-sky-200 ${isOnline ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`} aria-label={isArabic ? "عرض حالة الاتصال والمزامنة" : "Show connection and sync status"}><Wifi className="h-3 w-3" />{isOnline ? (isArabic ? "متصل" : "Online") : (isArabic ? `بدون اتصال · ${offlineSalesCount} بانتظار المزامنة` : `Offline · ${offlineSalesCount} queued`)}</button>
          <span className="flex shrink-0 items-center gap-1 rounded-full bg-white/80 px-2 py-0.5 shadow-sm"><ShoppingCart className="h-3 w-3 text-[#216596]" />{cart.reduce((sum, item) => sum + item.quantity, 0)}</span>
        </section>
        {mobileActionsOpen ? (
          <div className="absolute inset-0 z-50 flex justify-end bg-slate-950/25 backdrop-blur-[2px]" role="dialog" aria-modal="true" aria-label={isArabic ? "إجراءات نقطة البيع" : "Point of sale actions"}>
            <aside className="flex h-full w-[min(88%,360px)] flex-col overflow-y-auto overscroll-contain border-s border-sky-100 bg-white p-4 shadow-[-18px_0_45px_rgba(19,64,96,0.24)]" dir={dir}>
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div><p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#2f89c2]">MASDAR POS</p><h2 className="mt-1 text-lg font-black text-[#173c5c]">{isArabic ? "اختصارات التشغيل" : "Operations shortcuts"}</h2><p className="mt-1 text-xs text-slate-500">{isArabic ? "اسحب الشاشة إلى اليمين أو اضغط الإغلاق للعودة إلى السلة." : "Swipe right or close to return to the cart."}</p></div>
                <button type="button" onClick={() => setMobileActionsOpen(false)} className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-slate-200 bg-slate-50 text-slate-600 transition hover:bg-slate-100" aria-label={isArabic ? "إغلاق اختصارات التشغيل" : "Close operations shortcuts"}><X className="h-5 w-5" /></button>
              </div>
              <div className="grid gap-3 pt-5">
                <button type="button" onClick={() => { setMobileActionsOpen(false); navigate(`/masdar-pos/register?terminalId=${activeTerminalId || ""}`); }} className="group flex items-center gap-3 rounded-2xl border border-sky-100 bg-gradient-to-br from-sky-50 to-white p-4 text-start shadow-sm transition hover:-translate-y-0.5 hover:border-sky-300 hover:shadow-md">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[#216596] text-white shadow-[0_8px_18px_rgba(33,101,150,0.22)]"><BarChart3 className="h-6 w-6" /></span><span className="min-w-0"><strong className="block text-sm font-black text-[#173c5c]">{isArabic ? "بيانات الوردية" : "Shift data"}</strong><span className="mt-1 block text-[11px] leading-5 text-slate-500">{isArabic ? "ملخص المبيعات والمدفوعات وحالة السجل." : "Sales, payments, and register summary."}</span></span><ArrowLeft className="ms-auto h-4 w-4 shrink-0 text-sky-500 transition group-hover:-translate-x-1" />
                </button>
                <button type="button" onClick={() => { setMobileActionsOpen(false); navigate(`/masdar-pos/sales?terminalId=${activeTerminalId || ""}`); }} className="group flex items-center gap-3 rounded-2xl border border-violet-100 bg-gradient-to-br from-violet-50 to-white p-4 text-start shadow-sm transition hover:-translate-y-0.5 hover:border-violet-300 hover:shadow-md">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-violet-600 text-white shadow-[0_8px_18px_rgba(124,58,237,0.2)]"><History className="h-6 w-6" /></span><span className="min-w-0"><strong className="block text-sm font-black text-[#173c5c]">{isArabic ? "استعراض المبيعات" : "Review sales"}</strong><span className="mt-1 block text-[11px] leading-5 text-slate-500">{isArabic ? "الوصول السريع إلى سجل مبيعات نقطة البيع." : "Quick access to the POS sales history."}</span></span><ArrowLeft className="ms-auto h-4 w-4 shrink-0 text-violet-500 transition group-hover:-translate-x-1" />
                </button>
                <button type="button" onClick={() => { setMobileActionsOpen(false); setDraftsOpen(true); }} className="group flex items-center gap-3 rounded-2xl border border-amber-100 bg-gradient-to-br from-amber-50 to-white p-4 text-start shadow-sm transition hover:-translate-y-0.5 hover:border-amber-300 hover:shadow-md" aria-label={isArabic ? `الفواتير المعلقة: ${savedDraftCount} محفوظة` : `Suspended invoices: ${savedDraftCount} saved`}>
                  <span className="relative grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-amber-500 text-white shadow-[0_8px_18px_rgba(245,158,11,0.22)]"><FileClock className="h-6 w-6" /><span className={`absolute -end-2 -top-2 grid min-h-6 min-w-6 place-items-center rounded-full border-2 border-white px-1 text-[10px] font-black leading-none text-white shadow-sm ${savedDraftCount > 0 ? "bg-rose-600 ring-2 ring-rose-200" : "bg-slate-500"}`}>{savedDraftCount > 99 ? "99+" : savedDraftCount}</span></span><span className="min-w-0"><strong className="block text-sm font-black text-[#173c5c]">{isArabic ? "الفواتير المعلقة" : "Suspended invoices"}</strong><span className="mt-1 block text-[11px] leading-5 text-slate-500">{isArabic ? `${savedDraftCount} فاتورة محفوظة حالياً · استعادة ومتابعة البيع.` : `${savedDraftCount} invoice(s) saved · restore and continue selling.`}</span></span><ArrowLeft className="ms-auto h-4 w-4 shrink-0 text-amber-500 transition group-hover:-translate-x-1" />
                </button>
                <button type="button" onClick={() => { setMobileActionsOpen(false); navigate(`/masdar-pos/register?terminalId=${activeTerminalId || ""}&endShift=1`); }} className="group flex items-center gap-3 rounded-2xl border border-rose-100 bg-gradient-to-br from-rose-50 to-white p-4 text-start shadow-sm transition hover:-translate-y-0.5 hover:border-rose-300 hover:shadow-md" aria-label={isArabic ? "إنهاء جلسة الوردية" : "End shift session"}>
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-rose-600 text-white shadow-[0_8px_18px_rgba(225,29,72,0.2)]"><LogOut className="h-6 w-6" /></span><span className="min-w-0"><strong className="block text-sm font-black text-[#173c5c]">{isArabic ? "إنهاء جلسة الوردية" : "End shift session"}</strong><span className="mt-1 block text-[11px] leading-5 text-slate-500">{isArabic ? "الانتقال إلى شاشة المراجعة والتأكيد قبل الإنهاء." : "Open the review and confirmation screen before closing."}</span></span><ArrowLeft className="ms-auto h-4 w-4 shrink-0 text-rose-500 transition group-hover:-translate-x-1" />
                </button>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 md:hidden">
                {([
                  [Camera, isArabic ? "مسح بطاقة العميل" : "Scan customer card", () => setCustomerScannerOpen(true), false],
                  [RefreshCw, isArabic ? "تحديث رصيد العميل" : "Refresh customer", () => void refreshCustomerBalance(), !isOnline || referenceDataQuery.isFetching],
                  [ClipboardList, isArabic ? `باركودات غير مسجلة (${unknownBarcodes.length})` : `Unknown barcodes (${unknownBarcodes.length})`, () => setUnknownBarcodeDialogOpen(true), false],
                  [Wifi, isOnline ? (isArabic ? "متصل · حالة المزامنة" : "Online · sync status") : (isArabic ? "بدون اتصال · المزامنة" : "Offline · sync"), () => setSyncStatusOpen(true), false],
                ] as const).map(([Icon, label, open, disabled]) => (
                  <button key={label} type="button" disabled={disabled} onClick={() => { setMobileActionsOpen(false); open(); }} className="flex min-h-12 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-start text-xs font-bold text-[#173c5c] disabled:opacity-50">
                    <Icon className="h-5 w-5 shrink-0 text-[#216596]" /><span className="min-w-0">{label}</span>
                  </button>
                ))}
              </div>
              {activeTerminal ? <p className="mt-3 text-center text-xs text-slate-500 md:hidden">{activeTerminal.name}{activeTerminal.code ? <> · <bdi dir="ltr">{activeTerminal.code}</bdi></> : null}</p> : null}
              <div className="mt-auto rounded-2xl border border-emerald-100 bg-emerald-50 p-3 text-xs leading-5 text-emerald-800"><span className="font-bold">{isArabic ? "نصيحة:" : "Tip:"}</span> {isArabic ? "يمكنك فتح هذه اللوحة في أي وقت بسحب الشاشة من اليمين إلى اليسار." : "Open this panel anytime by swiping from right to left."}</div>
            </aside>
          </div>
        ) : null}
        {referenceDataQuery.isError && isOnline ? (
          <div className="mx-2 mt-2 flex shrink-0 items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1.5 text-[9px] text-rose-800" role="alert">
            <span className="min-w-0 truncate">{isArabic ? "تعذر تحميل المنتجات والعملاء. تحقق من الاتصال ثم أعد المحاولة." : "Products and customers could not be loaded. Check the connection and retry."}</span>
            <button type="button" onClick={() => void referenceDataQuery.refetch()} disabled={referenceDataQuery.isFetching} className="shrink-0 rounded-md bg-rose-700 px-2 py-1 font-bold text-white disabled:opacity-60">
              {referenceDataQuery.isFetching ? (isArabic ? "جارٍ…" : "Loading…") : (isArabic ? "إعادة المحاولة" : "Retry")}
            </button>
          </div>
        ) : null}

        <section className="mpos-sale-customer mx-2 mt-2 grid h-[34px] shrink-0 grid-cols-[40px_1fr_38px_38px] overflow-visible rounded-lg border border-[#c9deed] bg-white shadow-sm md:mx-4 md:mt-3 md:h-[52px] md:grid-cols-[64px_1fr_64px_64px] md:rounded-xl xl:mx-6 xl:h-[60px] xl:grid-cols-[76px_1fr_76px_76px]" dir="ltr" aria-label={isArabic ? "إجراءات الفاتورة" : "Invoice actions"}>
          <button type="button" onClick={() => setNewCustomerOpen(true)} className="grid place-items-center border-e border-slate-100 bg-[#f7f7f7] text-[#2774a9] transition-colors hover:bg-sky-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2774a9]" aria-label={isArabic ? "إضافة عميل جديد" : "Add new customer"}>
            <Plus className="h-6 w-6 md:h-8 md:w-8 xl:h-9 xl:w-9" strokeWidth={2.1} />
          </button>
          <div ref={customerPickerRef} className="relative min-w-0" dir={dir}>
            <input
              value={customerSearch}
              onChange={(event) => {
                setCustomerSearch(event.target.value);
                setSelectedCustomerId(null);
                setCustomerMenuOpen(true);
              }}
              onKeyDown={handleCustomerSearchKeyDown}
              onFocus={() => setCustomerMenuOpen(true)}
              placeholder={isPhone && !customerMenuOpen ? "CASH" : labels.customerSearch}
              className="h-full w-full border-0 bg-white px-3 text-end text-[13px] font-semibold tracking-wide text-slate-900 outline-none placeholder:text-[12px] placeholder:font-normal placeholder:text-slate-400 focus:bg-sky-50 focus:ring-2 focus:ring-inset focus:ring-[#2774a9]/35 md:px-5 md:text-[20px] md:placeholder:text-[17px] xl:px-6 xl:text-[24px] xl:placeholder:text-[20px]"
              aria-label={labels.customerSearch}
              autoComplete="off"
            />
            {selectedCustomer && customerRewardsQuery.data?.tier ? <span className="pointer-events-none absolute bottom-1 start-2 rounded-full bg-violet-100 px-2 py-0.5 text-[8px] font-bold text-violet-700">{isArabic ? `مستوى ${customerRewardsQuery.data.tier.name} · مكتسب ${customerRewardsQuery.data.earnedPoints}` : `${customerRewardsQuery.data.tier.name} · ${customerRewardsQuery.data.earnedPoints} earned`}</span> : null}
            {selectedCustomer && customerRewardsQuery.data?.program && customerRewardsQuery.data.points >= customerRewardsQuery.data.program.rewardThreshold && (
              <button type="button" className="absolute bottom-1 start-2 rounded-md bg-fuchsia-600 px-2 py-0.5 text-[8px] font-bold text-white shadow-sm hover:bg-fuchsia-700 disabled:opacity-60" disabled={redeemCustomerRewardMutation.isPending} onMouseDown={(event) => event.preventDefault()} onClick={() => redeemCustomerRewardMutation.mutate({ customerId: selectedCustomer.id, subtotal })}>
                {isArabic ? `استبدال المكافأة (${customerRewardsQuery.data.points})` : `Redeem reward (${customerRewardsQuery.data.points})`}
              </button>
            )}
            {customerMenuOpen && (
              <div className="absolute inset-x-0 top-full z-40 max-h-[60dvh] overflow-y-auto rounded-b-lg border border-[#b7d4e9] bg-white shadow-[0_8px_20px_rgba(22,67,101,0.22)]" role="listbox" aria-label={labels.customerSearch}>
                {customerSearchResults.length ? customerSearchResults.map((customer, index) => (
                  <button
                    key={customer.id}
                    type="button"
                    role="option"
                    aria-selected={customer.id === selectedCustomer?.id}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => selectCustomer(customer)}
                    className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-slate-200 px-3 py-2 text-start last:border-b-0 hover:bg-sky-50 focus-visible:bg-sky-50 focus-visible:outline-none md:gap-5 md:px-5 md:py-3"
                  >
                    <span className="min-w-0"><span className="flex items-center gap-2 text-[15px] font-bold text-slate-900 md:text-[19px] xl:text-[22px]">{index === 0 && customerSearch.trim() ? <span className="rounded-full bg-emerald-100 shrink-0 px-2 py-0.5 text-[11px] font-bold text-emerald-700 md:text-[13px]">{isArabic ? "الأقرب" : "Best match"}</span> : null}<span className="line-clamp-2">{customer.name}</span></span><span className="mt-0.5 block truncate font-mono text-[13px] text-slate-600 md:text-[16px] xl:text-[18px]"><bdi dir="ltr">{customer.phone || labels.customerPhone}</bdi></span></span>
                    <span className="flex flex-col items-end gap-0.5 whitespace-nowrap text-[13px] font-semibold md:text-[16px] xl:text-[18px]"><span className="text-[#216596]">{isArabic ? `الرصيد: ${toMoney(Number(customer.deferredBalance ?? 0))}` : `Balance: ${toMoney(Number(customer.deferredBalance ?? 0))}`}</span><span className="text-[#8a5b06]">{isArabic ? `النقاط: ${customer.rewardPoints ?? 0}` : `Points: ${customer.rewardPoints ?? 0}`}</span></span>
                  </button>
                )) : (
                  <div className="px-3 py-3 text-start text-[15px] text-slate-600 md:px-5 md:text-[19px]">{labels.noCustomers}</div>
                )}
              </div>
            )}
          </div>
          <button type="button" onClick={() => void refreshCustomerBalance()} disabled={referenceDataQuery.isFetching || customerRewardsQuery.isFetching || !isOnline} className="grid place-items-center border-s border-slate-100 bg-[#f7fbfd] text-[#2774a9] transition-colors hover:bg-sky-50 disabled:cursor-wait disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2774a9]" data-phone="menu" aria-label={isArabic ? "تحديث رصيد العميل" : "Refresh customer balance"} title={isArabic ? "تحديث بيانات العميل ورصيد النقاط" : "Refresh customer data and points balance"}>
            <RefreshCw className={`h-4 w-4 md:h-6 md:w-6 xl:h-7 xl:w-7 ${referenceDataQuery.isFetching || customerRewardsQuery.isFetching ? "animate-spin" : ""}`} strokeWidth={2.1} />
          </button>
          <button type="button" onClick={() => setCustomerScannerOpen(true)} className="grid place-items-center border-s border-slate-100 bg-[#f7fbfd] text-[#2774a9] transition-colors hover:bg-sky-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2774a9]" data-phone="menu" aria-label={isArabic ? "مسح بطاقة العميل" : "Scan customer card"} title={isArabic ? "مسح بطاقة العميل بالكاميرا" : "Scan customer card with camera"}>
            <Camera className="h-5 w-5 md:h-7 md:w-7 xl:h-8 xl:w-8" strokeWidth={2.1} />
          </button>
        </section>

        <section className="mpos-sale-search mx-2 mt-2 grid h-[43px] shrink-0 grid-cols-[40px_1fr] overflow-visible rounded-lg border border-[#c9deed] bg-white shadow-sm md:mx-4 md:mt-3 md:h-[64px] md:grid-cols-[64px_1fr] md:rounded-xl xl:mx-6 xl:h-[74px] xl:grid-cols-[76px_1fr]" dir="ltr" aria-label={isArabic ? "بحث المنتجات" : "Product search"}>
          <div data-unknown={unknownBarcodes.length > 0} className="mpos-scan-buttons grid grid-cols-2 border-e border-slate-200 bg-white">
            <button type="button" onClick={() => setBarcodeScannerOpen(true)} className="grid place-items-center border-e border-slate-200 text-slate-950 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2774a9]" aria-label={isArabic ? "قارئ الباركود بالكاميرا" : "Camera barcode reader"} title={isArabic ? "قراءة باركود المنتج" : "Scan product barcode"}>
              <Barcode className="hidden md:block md:h-9 md:w-9 xl:h-10 xl:w-10" strokeWidth={1.35} />
              <ScanBarcodeIcon className="md:hidden" />
            </button>
            <button type="button" onClick={() => setUnknownBarcodeDialogOpen(true)} className="relative grid place-items-center text-amber-700 transition-colors hover:bg-amber-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-500" aria-label={isArabic ? "سجل الباركودات غير المسجلة" : "Unknown barcode history"} title={isArabic ? "سجل الباركودات غير المسجلة" : "Unknown barcode history"}>
              <ClipboardList className="h-5 w-5 md:h-7 md:w-7 xl:h-8 xl:w-8" strokeWidth={1.8} />
              {unknownBarcodes.length > 0 ? <span className="absolute end-0.5 top-0.5 min-w-3 rounded-full bg-amber-500 px-0.5 text-center text-[8px] font-black leading-3 text-white">{Math.min(99, unknownBarcodes.length)}</span> : null}
            </button>
          </div>
          <div className="relative min-w-0">
            <input
              ref={searchInputRef}
              type="search"
              dir="ltr"
              value={search}
              onChange={(event) => {
                const value = event.target.value;
                const now = Date.now();
                const previous = barcodeInputRef.current;
                barcodeInputRef.current = { lastAt: now, rapid: previous.lastAt > 0 && now - previous.lastAt < 55 ? true : false, value: value.trim().toLocaleLowerCase() };
                setSearch(value);
              }}
              onKeyDown={handleSearchKeyDown}
              placeholder={labels.search}
              className="barcode-field h-full w-full border-0 bg-white px-4 text-start text-[23px] font-medium text-slate-800 outline-none placeholder:text-end placeholder:text-[20px] placeholder:text-slate-400 focus:ring-2 focus:ring-inset focus:ring-[#2774a9]/35 md:px-6 md:text-[28px] md:placeholder:text-[23px] xl:px-8 xl:text-[34px] xl:placeholder:text-[28px]"
              aria-label={labels.search}
              autoComplete="off"
              autoFocus
            />
            {search.trim() && (
              <div className="absolute inset-x-0 top-full z-40 max-h-[55dvh] overflow-y-auto rounded-b-lg border border-[#b7d4e9] bg-white shadow-[0_8px_20px_rgba(22,67,101,0.22)]" dir={dir} role="listbox" aria-label={isArabic ? "نتائج بحث المنتجات" : "Product search results"}>
                {searchResults.length ? searchResults.map((product) => {
                  const defaultUnit = product.unitLabel ?? getProductUnits(product)[0] ?? "";
                  const unitPrice = getLinePricing({ ...product, quantity: 1, selectedUnit: defaultUnit }).unitPrice;
                  return (
                    <button
                      key={product.id}
                      type="button"
                      role="option"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => addProduct(product)}
                      className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-slate-200 px-3 py-2 text-start last:border-b-0 hover:bg-sky-50 focus-visible:bg-sky-50 focus-visible:outline-none md:gap-5 md:px-5 md:py-3"
                    >
                      <span className="min-w-0">
                        <span className="line-clamp-2 text-[16px] font-bold leading-snug text-slate-900 md:text-[21px] xl:text-[24px]">{isArabic ? product.name : product.nameEn || product.name}</span>
                        <span className="mt-0.5 block truncate font-mono text-[13px] text-slate-600 md:text-[16px] xl:text-[18px]"><bdi dir="ltr">{product.barcode || product.productCode || "—"}</bdi></span>
                      </span>
                      <span className="flex flex-col items-end whitespace-nowrap">
                        <span className="text-[16px] font-bold text-[#216596] md:text-[21px] xl:text-[24px]"><bdi className="font-mono" dir="ltr">{toMoney(unitPrice)}</bdi>{defaultUnit ? <span className="ms-1.5 text-[12px] font-medium text-slate-600 md:text-[15px] xl:text-[17px]">{defaultUnit}</span> : null}</span>
                        <span className={`mt-0.5 text-[13px] font-semibold md:text-[16px] xl:text-[18px] ${product.stockQuantity != null && product.stockQuantity <= 0 ? "text-rose-700" : "text-slate-600"}`}>{isArabic ? "المخزون: " : "Stock: "}<bdi dir="ltr">{product.stockQuantity ?? "—"}</bdi></span>
                      </span>
                    </button>
                  );
                }) : (
                  <div className="px-3 py-3 text-start text-[15px] text-slate-600 md:px-5 md:text-[19px]">{isArabic ? "لا توجد أصناف مطابقة" : "No matching items"}</div>
                )}
              </div>
            )}
          </div>
        </section>

        <section className="mpos-sale-item-header mx-2 mt-2 grid h-[52px] shrink-0 grid-cols-[1.65fr_1fr_1fr] overflow-hidden rounded-t-xl bg-[#348dcc] text-center text-[19px] font-semibold text-white shadow-[0_1px_1px_rgba(28,113,172,0.2)] md:mx-4 md:mt-3 md:h-[60px] md:text-[22px] xl:mx-6 xl:h-[68px] xl:grid-cols-[2.25fr_1fr_1fr] xl:text-[26px] 2xl:grid-cols-[2.6fr_1fr_1fr]" aria-label={isArabic ? "عناوين أصناف الفاتورة" : "Invoice item headers"}>
          <div className="flex items-center justify-center">{labels.product}</div>
          <div className="flex items-center justify-center">{labels.quantity}</div>
          <div className="flex items-center justify-center">{labels.total}</div>
        </section>

        <section ref={saleItemsRef} style={scannerOverlap ? { paddingTop: scannerOverlap } : undefined} className={`mpos-sale-items mx-2 min-h-0 flex-1 overflow-y-auto overscroll-contain border-x border-b border-[#c9deed] bg-white md:mx-4 xl:mx-6 ${barcodeSuccessFlash ? "mpos-barcode-success-flash" : ""}`} aria-label={isArabic ? "أصناف الفاتورة" : "Invoice items"}>
          {!cart.length ? (
            <button type="button" onClick={() => searchInputRef.current?.focus()} aria-label={isArabic ? "ابدأ بإضافة صنف" : "Add your first item"} className="mpos-empty-cart flex h-full min-h-[180px] w-full flex-col items-center justify-center gap-2 bg-[radial-gradient(circle_at_top,#eff9ff,transparent_60%)] px-8 text-center transition-colors hover:bg-sky-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2774a9]">
              <span className="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-[#dff3ff] to-[#effcf4] text-[#2774a9] shadow-[0_10px_24px_rgba(39,116,169,0.16)]"><ShoppingCart className="h-7 w-7" /></span>
              <span className="text-[13px] font-bold text-[#235f8b]">{isArabic ? "الفاتورة جاهزة للبدء" : "Invoice ready to start"}</span>
              <span className="text-[10px] leading-5 text-slate-400">{isArabic ? "ابحث باسم الصنف أو امسح الباركود لإضافة المنتجات بسرعة" : "Search by product name or scan a barcode to add items quickly"}</span>
              <span className="rounded-full bg-[#216596] px-3 py-1 text-[10px] font-bold text-white shadow-sm">{isArabic ? "ابدأ بإضافة صنف" : "Add your first item"}</span>
            </button>
          ) : cart.slice().reverse().map((item) => {
            const linePricing = getLinePricing(item);
            const stock = stockLevels.has(item.id) ? stockLevels.get(item.id)! : item.stockQuantity;
            // كل سطور الصنف نفسه (حبة وكرتون) تسحب من الرصيد ذاته.
            const requested = cart.reduce((sum, line) => (line.id === item.id ? sum + getLinePricing(line).baseQuantity : sum), 0);
            const stockShort = stock != null && stock < requested;
            const appliedTierLabel = linePricing.tier
              ? (linePricing.tier.maxQty == null
                ? `${linePricing.tier.minQty}+`
                : `${linePricing.tier.minQty}-${linePricing.tier.maxQty}`)
              : null;
            return (
              <div
                key={item.id}
                className={`mpos-cart-line grid min-h-[52px] w-full grid-cols-[1.65fr_1fr_1fr] border-b border-slate-100 text-[13px] text-slate-800 hover:bg-sky-50 xl:grid-cols-[2.25fr_1fr_1fr] 2xl:grid-cols-[2.6fr_1fr_1fr] ${exitingProductIds.has(item.id) ? "mpos-cart-line-exit" : animatedProductId === item.id ? "mpos-cart-line-bump" : "mpos-cart-line-enter"}`}
              >
                <div className="mpos-line-product flex min-w-0 items-center justify-center gap-1 px-1">
                  <div className="min-w-0 flex-1 text-center">
                    <button
                      type="button"
                      onClick={() => setProductDetailsId(item.id)}
                      className="block w-full truncate font-medium text-inherit underline decoration-transparent underline-offset-2 transition-colors hover:text-[#216596] hover:decoration-[#216596] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#2774a9]"
                      title={isArabic ? "عرض معلومات الصنف" : "View product details"}
                      aria-label={isArabic ? `عرض معلومات ${item.name}` : `View details for ${item.nameEn || item.name}`}
                    >
                      {isArabic ? item.name : item.nameEn || item.name}
                    </button>
                    {appliedTierLabel ? (
                      <span className="mt-0.5 inline-flex max-w-full items-center rounded-sm bg-sky-100 px-1 py-px text-[6px] font-semibold text-[#216596]" title={isArabic ? `الشريحة السعرية النشطة: ${appliedTierLabel} ${item.unitLabel || "وحدة"}` : `Active price tier: ${appliedTierLabel} ${item.unitLabel || "units"}`}>
                        {isArabic ? `شريحة ${appliedTierLabel}${item.unitLabel ? ` ${item.unitLabel}` : ""}` : `Tier ${appliedTierLabel}`}
                      </span>
                    ) : null}
                    {linePricing.conversionFactor > 1 ? <span className="mt-0.5 block text-[6px] text-slate-500">{isArabic ? `${item.quantity} ${item.selectedUnit} = ${linePricing.baseQuantity} ${item.unitLabel || "وحدة"}` : `${item.quantity} ${item.selectedUnit} = ${linePricing.baseQuantity} ${item.unitLabel || "base units"}`}</span> : null}
                    {(() => {
                      const tax = lineTaxDetails.find((line) => line.item.id === item.id)?.taxAmount ?? 0;
                      return tax > 0 ? <span className="mt-0.5 inline-flex rounded-sm bg-emerald-50 px-1 py-px text-[6px] font-semibold text-emerald-700" title={isArabic ? `ضريبة الصنف: ${toMoney(tax)}` : `Item tax: ${toMoney(tax)}`}>{isArabic ? `ضريبة ${toMoney(tax)}` : `Tax ${toMoney(tax)}`}</span> : null;
                    })()}
                    {item.allowDeferredSale === false ? (
                      <span className="mt-0.5 inline-flex items-center rounded-sm border border-rose-200 bg-rose-50 px-1 py-px text-[6px] font-bold text-rose-700" title={isArabic ? "هذا الصنف لا يقبل البيع الآجل أو الدفع المختلط" : "This item cannot be sold on credit or mixed payment"}>
                        {isArabic ? "منع البيع الآجل" : "Credit blocked"}
                      </span>
                    ) : null}
                  </div>
                  {getProductUnits(item).length ? (
                    <select
                      value={item.selectedUnit}
                      onChange={(event) => updateProductUnit(item.id, item.selectedUnit, event.target.value)}
                      className="h-4 max-w-[58px] rounded-sm border border-slate-200 bg-white px-0.5 text-[7px] text-slate-700 outline-none focus:ring-1 focus:ring-[#2774a9]"
                      aria-label={isArabic ? `وحدة ${item.name}` : `Unit for ${item.nameEn || item.name}`}
                      title={isArabic ? "وحدة الصنف" : "Product unit"}
                    >
                      {getProductUnits(item).map((unit) => {
                        const conversion = parseUnitConversions(item.unitConversions).find((candidate) => candidate.label === unit);
                        const priceLabel = conversion?.price != null ? ` — ${toMoney(conversion.price)}` : "";
                        return <option key={unit} value={unit}>{unit}{priceLabel}</option>;
                      })}
                    </select>
                  ) : null}
                </div>
                <div className="flex min-w-0 flex-col items-center justify-center gap-0.5 py-0.5">
                <div className="flex items-center justify-center gap-1 font-mono" dir="ltr" aria-label={isArabic ? `كمية ${item.name}` : `Quantity of ${item.nameEn || item.name}`}>
                  <button
                    type="button"
                    onClick={() => updateProductQuantity(item.id, -1)}
                    className="grid h-7 w-7 place-items-center rounded-sm border border-slate-300 bg-white text-[17px] leading-none text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#2774a9]"
                    aria-label={isArabic ? `إنقاص كمية ${item.name}` : `Decrease quantity of ${item.nameEn || item.name}`}
                  >
                    −
                  </button>
                  <input
                    type="number"
                    min={supportsDecimalQuantity(item.selectedUnit) ? 0.001 : 1}
                    max={999999}
                    step={supportsDecimalQuantity(item.selectedUnit) ? 0.001 : 1}
                    value={item.quantity}
                    onChange={(event) => setProductQuantity(item.id, event.target.value)}
                    onFocus={(event) => event.currentTarget.select()}
                    className="h-7 w-12 rounded-sm border border-sky-200 bg-sky-50 px-1 text-center text-[15px] font-mono text-slate-900 outline-none focus:border-[#2774a9] focus:ring-1 focus:ring-[#2774a9]"
                    aria-label={isArabic ? `إدخال كمية ${item.name}` : `Enter quantity of ${item.nameEn || item.name}`}
                  />
                  <button
                    type="button"
                    onClick={() => updateProductQuantity(item.id, 1)}
                    className="grid h-7 w-7 place-items-center rounded-sm border border-[#61a870] bg-[#8ac993] text-[17px] leading-none text-white transition-colors hover:bg-[#7aba83] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#2774a9]"
                    aria-label={isArabic ? `زيادة كمية ${item.name}` : `Increase quantity of ${item.nameEn || item.name}`}
                  >
                    +
                  </button>
                </div>
                {stock != null ? (
                  <span className={`max-w-full truncate text-[11px] font-semibold leading-[18px] md:text-[13px] ${stockShort ? "text-rose-700" : "text-slate-600"}`}>
                    {isArabic ? "الرصيد: " : "Stock: "}<bdi dir="ltr">{Number(stock)}</bdi>{linePricing.conversionFactor > 1 && item.unitLabel ? ` ${item.unitLabel}` : ""}
                  </span>
                ) : null}
                </div>
                <div
                  className="mpos-line-total flex items-center justify-center gap-1 font-mono"
                  title={appliedTierLabel
                    ? (isArabic
                      ? `تم تطبيق شريحة الكمية ${appliedTierLabel} بسعر ${toMoney(linePricing.selectedUnitPrice)} لكل ${item.selectedUnit}`
                      : `Quantity tier ${appliedTierLabel} applied at ${toMoney(linePricing.selectedUnitPrice)} per ${item.selectedUnit}`)
                    : undefined}
                >
                  <div className="flex min-w-0 flex-col items-center leading-tight">
                    <span>{toMoney(linePricing.total)}</span>
                    {item.scaleBarcode || supportsDecimalQuantity(item.selectedUnit) ? (
                      <span
                        className="mt-0.5 whitespace-nowrap text-[7px] font-sans font-medium text-slate-500"
                        title={isArabic ? `سعر الوحدة الأساسي: ${toMoney(linePricing.selectedUnitPrice)} لكل ${item.selectedUnit || item.unitLabel || "وحدة"}` : `Base unit price: ${toMoney(linePricing.selectedUnitPrice)} per ${item.selectedUnit || item.unitLabel || "unit"}`}
                      >
                        {isArabic ? `سعر الوحدة ${toMoney(linePricing.selectedUnitPrice)}` : `Unit price ${toMoney(linePricing.selectedUnitPrice)}`}
                      </span>
                    ) : null}
                  </div>
                  <button type="button" onClick={() => removeProduct(item.id)} className="grid h-4 w-4 place-items-center rounded-sm text-rose-500 transition-colors hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-rose-500" aria-label={isArabic ? `حذف ${item.name} من الفاتورة` : `Remove ${item.nameEn || item.name} from invoice`} title={isArabic ? "حذف الصنف" : "Remove item"}><Trash2 className="h-3 w-3" strokeWidth={2.1} /></button>
                </div>
              </div>
            );
          })}
        </section>

        <footer className="mpos-sale-footer sticky bottom-0 z-30 shrink-0 border-t border-sky-100 bg-[#f8fbfd]/95 px-2 pt-2 shadow-[0_-8px_24px_rgba(39,116,169,0.08)] backdrop-blur supports-[backdrop-filter]:backdrop-blur" aria-label={isArabic ? "ملخص الفاتورة" : "Invoice summary"}>
          <div className="overflow-hidden rounded-xl border border-[#c9deed] bg-white shadow-sm xl:grid xl:grid-cols-[1.45fr_1fr]">
          <div className="min-w-0 xl:col-span-1">
          <div className="mpos-sum grid grid-cols-4 divide-x divide-x-reverse divide-slate-100" dir={dir}>
            <button
              type="button"
              onClick={() => setCouponDialogOpen(true)}
              className="flex h-[68px] min-w-0 flex-col items-center justify-center gap-0.5 bg-white text-center transition-colors hover:bg-sky-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2774a9]"
              aria-haspopup="dialog"
              aria-label={isArabic ? "إدخال كوبون الخصم" : "Enter discount coupon"}
            >
              <span className="text-[14px] font-medium text-slate-900">{labels.coupon}</span>
              <span className="h-5 w-full min-w-0 truncate px-1 font-mono text-[13px] tracking-wide text-slate-900">{appliedCouponCode || couponInput || <span className="max-md:hidden">0.000</span>}</span>
            </button>
            <label className="flex h-[68px] min-w-0 flex-col items-center justify-center gap-0.5 bg-white">
              <span className="text-[14px] font-medium text-slate-900">{labels.discount}</span>
              <input
                value={isPhone && discountInput === "0" ? "0.000" : discountInput}
                onFocus={(event) => event.currentTarget.select()}
                onChange={(event) => setDiscountInput(event.target.value)}
                onBlur={() => setDiscountInput(toMoney(manualDiscount))}
                inputMode="decimal"
                className="h-5 w-full min-w-0 bg-transparent px-1 text-center font-mono text-[17px] tracking-wide text-slate-900 outline-none focus:bg-sky-50"
                aria-label={isArabic ? "قيمة خصم الفاتورة" : "Invoice discount amount"}
              />
            </label>
            <div className="flex h-[68px] min-w-0 flex-col items-center justify-center gap-0.5 bg-[#f4f6f6]" title={isArabic ? "إجمالي الضريبة المحسوبة حسب تصنيف كل صنف" : "Tax calculated from each product tax classification"}>
              <span className="text-[14px] font-medium text-slate-900">{labels.tax}</span>
              <span className="h-5 w-full min-w-0 px-1 text-center font-mono text-[17px] tracking-wide text-slate-900">{toMoney(taxAmount)}</span>
            </div>
            <div className="flex h-[68px] flex-col items-center justify-center gap-0.5 bg-white">
              <span className="text-[14px] font-medium text-slate-900">{labels.delivery}</span>
              <span className="font-mono text-[17px] tracking-wide text-slate-900">0.000</span>
            </div>
          </div>
          <div className="mpos-grand flex h-[82px] items-center justify-between border-t border-sky-100 bg-gradient-to-l from-sky-50 to-emerald-50 px-5" dir={dir}>
            <span className="text-[22px] font-medium text-slate-950">{labels.grandTotal}</span>
            <span className="font-mono text-[48px] font-light leading-none tracking-wide text-[#216596]">{toMoney(cartTotal)}</span>
          </div>
          </div>
          <div className="mpos-sale-actions grid grid-cols-[1fr_1fr] gap-2 border-t border-sky-100 bg-[#f3f7f9] p-2 xl:col-span-1 xl:content-center xl:border-s-2 xl:border-t-0 xl:p-4 2xl:p-6" dir="ltr">
            <div className="grid grid-rows-2 gap-1 xl:gap-2">
              <button type="button" onClick={saveCurrentDraft} disabled={saveDraftMutation.isPending} className="h-[42px] rounded-[5px] bg-[#e1940d] text-[18px] font-medium leading-none text-white shadow-[inset_0_-2px_0_rgba(129,75,0,0.2)] transition-transform duration-150 hover:bg-[#cf8506] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a36000] focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-70 xl:h-[56px] xl:text-[22px]" dir={dir}>{saveDraftMutation.isPending ? (isArabic ? "جارِ الحفظ…" : "Saving…") : labels.hold}</button>
              <button type="button" onClick={requestInvoiceCancellation} className="h-[42px] rounded-[5px] bg-[#df6693] text-[18px] font-medium leading-none text-white shadow-[inset_0_-2px_0_rgba(124,32,70,0.17)] transition-transform duration-150 hover:bg-[#d65585] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#af355f] focus-visible:ring-offset-2 xl:h-[56px] xl:text-[22px]" dir={dir}>{labels.cancel}</button>
            </div>
            <button
              type="button"
              onClick={handleProceedToPayment}
              disabled={cart.length === 0}
              title={cart.length === 0 ? (isArabic ? "أضف صنفاً واحداً على الأقل قبل الدفع" : "Add at least one item before payment") : undefined}
              className={`h-full min-h-[88px] rounded-[5px] text-[22px] font-medium text-white transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f9b5a] focus-visible:ring-offset-2 xl:min-h-[132px] xl:text-[30px] ${cart.length === 0 ? "cursor-not-allowed bg-[#c1d1c3] text-white/70 shadow-none" : "bg-[#8ac993] shadow-[inset_0_-2px_0_rgba(40,103,51,0.16)] hover:bg-[#7aba83] active:scale-[0.98]"}`}
              dir={dir}
            >
              {labels.pay}
            </button>
          </div>
          </div>
          <div className="mpos-tagline mt-2 rounded-b-xl border border-sky-100 bg-white px-3 py-1.5 text-center text-[10px] font-semibold tracking-wide text-[#235f8b]" dir={dir}>{isArabic ? "MASDAR POS · بيع واضح وآمن وسريع" : "MASDAR POS · Clear, secure, fast selling"}</div>
        </footer>
      </main>
      <Dialog open={Boolean(productDetailsItem)} onOpenChange={(open) => { if (!open) setProductDetailsId(null); }}>
        <DialogContent dir={dir} className="max-h-[92dvh] max-w-[calc(100%-1rem)] overflow-y-auto border-slate-300 bg-white p-0 text-slate-900 shadow-[0_20px_60px_rgba(15,23,42,0.28)] sm:max-w-[620px]">
          {productDetailsItem && productDetailsPricing ? (
            <>
              <DialogHeader className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-start sm:px-6">
                <DialogTitle className="flex items-center justify-between gap-3 text-lg font-bold text-slate-900">
                  <span className="min-w-0 truncate">{isArabic ? productDetailsItem.name : productDetailsItem.nameEn || productDetailsItem.name}</span>
                  <span className="shrink-0 rounded bg-rose-600 px-2 py-1 text-sm font-mono font-bold text-white" dir="ltr">{productDetailsItem.productCode || productDetailsItem.barcode || "—"}</span>
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-500">
                  {isArabic ? "تعديل ومراجعة معلومات الصنف قبل إغلاق النافذة." : "Review and adjust the item details before closing."}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3 px-4 py-4 sm:px-6" dir={dir}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-sm font-semibold text-slate-700">
                    {isArabic ? "وحدة المنتج" : "Product unit"}
                    <select
                      value={productDetailsItem.selectedUnit}
                      onChange={(event) => updateProductUnit(productDetailsItem.id, productDetailsItem.selectedUnit, event.target.value)}
                      className="mt-1 h-11 w-full rounded-md border border-slate-300 bg-white px-3 text-center text-base font-medium outline-none focus:border-[#2774a9] focus:ring-2 focus:ring-[#2774a9]/20"
                    >
                      {getProductUnits(productDetailsItem).map((unit) => <option key={unit} value={unit}>{unit}</option>)}
                    </select>
                  </label>
                  <label className="block text-sm font-semibold text-slate-700">
                    {isArabic ? "العرض" : "Offer"}
                    <select value={productDetailsItem.salePrice != null && (productDetailsItem.saleUnitLabel ?? productDetailsItem.unitLabel) === productDetailsItem.selectedUnit ? "offer" : "regular"} disabled className="mt-1 h-11 w-full rounded-md border border-slate-300 bg-white px-3 text-center text-base outline-none disabled:cursor-default disabled:opacity-100">
                      <option value="offer">{productDetailsItem.salePrice != null && (productDetailsItem.saleUnitLabel ?? productDetailsItem.unitLabel) === productDetailsItem.selectedUnit ? (isArabic ? `عرض ${toMoney(Number(productDetailsItem.salePrice))}` : `Offer ${toMoney(Number(productDetailsItem.salePrice))}`) : (isArabic ? "لا يوجد عرض" : "No offer")}</option>
                      <option value="regular">{isArabic ? "السعر العادي" : "Regular price"}</option>
                    </select>
                  </label>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-md border border-slate-300 bg-white p-2">
                    <p className="mb-1 text-sm font-semibold text-slate-700">{isArabic ? "سعر الوحدة" : "Unit price"}</p>
                    <div className="flex h-9 items-center justify-center border border-slate-300 bg-slate-50 font-mono font-bold" dir="ltr">{toMoney(productDetailsPricing.selectedUnitPrice)}</div>
                  </div>
                  <div className="rounded-md border border-slate-300 bg-white p-2">
                    <p className="mb-1 text-sm font-semibold text-slate-700">{isArabic ? "الكمية" : "Quantity"}</p>
                    <div className="flex items-center gap-2" dir="ltr">
                      <button type="button" onClick={() => updateProductQuantity(productDetailsItem.id, -1)} className="h-9 w-12 rounded border border-slate-300 bg-white text-lg hover:bg-slate-100">−</button>
                      <input type="number" value={productDetailsItem.quantity} min={supportsDecimalQuantity(productDetailsItem.selectedUnit) ? 0.001 : 1} step={supportsDecimalQuantity(productDetailsItem.selectedUnit) ? 0.001 : 1} onChange={(event) => setProductQuantity(productDetailsItem.id, event.target.value)} className="h-9 min-w-0 flex-1 border border-slate-300 text-center font-mono font-bold outline-none focus:border-[#2774a9]" />
                      <button type="button" onClick={() => updateProductQuantity(productDetailsItem.id, 1)} className="h-9 w-12 rounded border border-slate-300 bg-white text-lg hover:bg-slate-100">+</button>
                    </div>
                  </div>
                </div>

                <div className="overflow-hidden rounded-md border border-slate-200">
                  {[
                    [isArabic ? "الخصم" : "Discount", "0.000"],
                    [isArabic ? "التكلفة" : "Cost", toMoney(Number(productDetailsItem.costPrice ?? 0) * productDetailsPricing.conversionFactor)],
                    [isArabic ? "متوسط التكلفة" : "Average cost", toMoney(Number(productDetailsItem.costPrice ?? 0) * productDetailsPricing.conversionFactor)],
                    [isArabic ? "صافي سعر الوحدة" : "Net unit price", toMoney(productDetailsPricing.selectedUnitPrice)],
                    [isArabic ? "ضريبة المنتج" : "Product tax", toMoney(productDetailsTax)],
                    [isArabic ? "السعر" : "Price", toMoney(productDetailsPricing.selectedUnitPrice)],
                    [isArabic ? "الكمية" : "Quantity", productDetailsItem.quantity.toFixed(3)],
                    [isArabic ? "المجموع" : "Total", toMoney(productDetailsPricing.total + productDetailsAddedTax)],
                  ].map(([label, value]) => <div key={label} className="grid grid-cols-[1fr_1.4fr] border-b border-slate-200 last:border-b-0"><span className="bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700">{label}</span><span className="px-3 py-2 text-end font-mono text-sm font-semibold text-slate-900" dir="ltr">{value}</span></div>)}
                </div>

                <label className="block text-sm font-semibold text-slate-700">
                  {isArabic ? "ملاحظات" : "Notes"}
                  <textarea readOnly value={isArabic ? "لا توجد ملاحظات محفوظة لهذا الصنف" : "No saved notes for this product"} className="mt-1 min-h-20 w-full resize-none rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500 outline-none" />
                </label>
              </div>
              <DialogFooter className="border-t border-slate-200 px-4 py-3 sm:px-6">
                <button type="button" onClick={() => setProductDetailsId(null)} className="rounded-md bg-[#348dcc] px-6 py-2 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#2774a9]">{isArabic ? "حفظ وإغلاق" : "Save and close"}</button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
      <Dialog open={unknownBarcodeDialogOpen} onOpenChange={setUnknownBarcodeDialogOpen}>
        <DialogContent dir={dir} className="max-w-[calc(100%-2rem)] sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[#173c5c]"><ClipboardList className="h-5 w-5 text-amber-600" />{isArabic ? "سجل الباركودات غير المسجلة" : "Unknown barcode history"}</DialogTitle>
            <DialogDescription>{isArabic ? "قائمة بالباركودات التي تمت قراءتها ولم تطابق صنفاً، لتسهيل إضافتها لاحقاً إلى النظام." : "Barcodes read without a matching product, ready for later product creation."}</DialogDescription>
          </DialogHeader>
          <div className="max-h-[min(55vh,420px)] space-y-2 overflow-y-auto rounded-xl border border-amber-100 bg-amber-50/40 p-2">
            {unknownBarcodes.length ? unknownBarcodes.map((item) => <div key={item.code} className="flex items-center justify-between gap-3 rounded-lg border border-white bg-white px-3 py-2 shadow-sm">
              <div className="min-w-0 text-start"><p className="truncate font-mono text-sm font-bold text-slate-800" dir="ltr">{item.code}</p><p className="mt-0.5 text-[11px] text-slate-500">{isArabic ? `آخر قراءة: ${new Date(item.lastSeen).toLocaleString("ar-BH")}` : `Last read: ${new Date(item.lastSeen).toLocaleString()}`}</p></div>
              <span className="shrink-0 rounded-full bg-amber-100 px-2 py-1 text-xs font-bold text-amber-800">{isArabic ? `${item.count} قراءة` : `${item.count} reads`}</span>
            </div>) : <div className="py-10 text-center text-sm text-slate-500">{isArabic ? "لا توجد باركودات غير مسجلة حتى الآن." : "No unknown barcodes have been recorded yet."}</div>}
          </div>
          <DialogFooter className="flex-row justify-between gap-2 sm:justify-between">
            <button type="button" disabled={!unknownBarcodes.length} onClick={() => setUnknownBarcodes([])} className="rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40">{isArabic ? "مسح السجل" : "Clear history"}</button>
            <button type="button" onClick={() => setUnknownBarcodeDialogOpen(false)} className="rounded-lg bg-[#216596] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-[#174d76]">{isArabic ? "إغلاق" : "Close"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <BarcodeCameraScanner
        docked
        keepCameraReady
        open={barcodeScannerOpen}
        onOpenChange={(open) => {
          setBarcodeScannerOpen(open);
          if (!open) window.setTimeout(() => searchInputRef.current?.focus(), 80);
        }}
        onDockedBottomChange={(bottom) => setScannerOverlap(bottom ? Math.max(0, Math.ceil(bottom - (saleItemsRef.current?.getBoundingClientRect().top ?? bottom))) : 0)}
        onDetected={handleBarcodeDetected}
        errorFeedbackEnabled={barcodeUnknownSound}
        continuous
        repeatDelayMs={barcodeCameraRepeatDelay}
      />
      <BarcodeCameraScanner
        docked
        keepCameraReady
        open={customerScannerOpen}
        onOpenChange={setCustomerScannerOpen}
        onDetected={handleCustomerCardDetected}
        title={isArabic ? "مسح بطاقة العميل" : "Scan customer card"}
        description={isArabic ? "وجّه الكاميرا إلى باركود بطاقة العميل أو أدخل رقم الهاتف يدوياً." : "Point the camera at the customer card barcode or enter the phone number manually."}
        manualLabel={isArabic ? "رقم الهاتف أو رمز البطاقة" : "Phone number or card code"}
        placeholder={isArabic ? "أدخل رقم الهاتف" : "Enter phone number"}
        useLabel={isArabic ? "اختيار العميل" : "Select customer"}
      />
      <Dialog open={newCustomerOpen} onOpenChange={(open) => { if (!createCustomerMutation.isPending) setNewCustomerOpen(open); }}>
        <DialogContent dir={dir} className="max-h-[92dvh] max-w-[calc(100%-1.5rem)] overflow-y-auto border-[#9cb7c5] bg-[#fbfdfe] p-0 text-slate-900 shadow-[0_18px_48px_rgba(20,71,112,0.25)] sm:max-w-[520px]">
          <DialogHeader className="border-b border-[#c8d9e2] bg-gradient-to-l from-[#164d75] via-[#216596] to-[#348dcc] px-5 py-4 text-white">
            <DialogTitle className="flex items-center gap-2 text-[18px] text-white"><Plus className="h-5 w-5" />{isArabic ? "إضافة بيانات عميل" : "Add customer details"}</DialogTitle>
            <DialogDescription className="text-[11px] text-sky-100">{isArabic ? "أدخل البيانات المطلوبة ليتم حفظ العميل واختياره مباشرة للفاتورة." : "Enter the required details to save and select the customer for this invoice."}</DialogDescription>
          </DialogHeader>
          <form onSubmit={submitNewCustomer} className="space-y-3 p-4 sm:p-5">
            <div className="grid gap-3 sm:grid-cols-2">
              {([
                ["name", isArabic ? "اسم العميل" : "Customer name", "text"],
                ["password", isArabic ? "كلمة مرور العميل" : "Customer password", "password"],
                ["city", isArabic ? "المدينة" : "City", "text"],
                ["area", isArabic ? "المنطقة" : "Area", "text"],
                ["block", isArabic ? "المجمع" : "Block", "text"],
                ["road", isArabic ? "الطريق / الشارع" : "Road / street", "text"],
                ["building", isArabic ? "المبنى / الفيلا" : "Building / villa", "text"],
                ["flat", isArabic ? "الشقة" : "Apartment", "text"],
              ] as const).map(([field, label, type]) => (
                <label key={field} className="space-y-1 text-end text-[11px] font-semibold text-[#43545d]">
                  <span>{label}</span>
                  <input required value={newCustomer[field]} type={type} onChange={(event) => setNewCustomer((current) => ({ ...current, [field]: event.target.value }))} className="h-10 w-full rounded-md border border-[#c9d9e0] bg-white px-2 text-sm outline-none focus:border-[#2f89c2] focus:ring-2 focus:ring-[#2f89c2]/20" />
                </label>
              ))}
            </div>
            <label className="block space-y-1 text-end text-[11px] font-semibold text-[#43545d]">
              <span>{isArabic ? "رقم الهاتف" : "Phone number"}</span>
              <PhoneInput
                dialCountry={newCustomerDialCountry}
                onDialCountryChange={setNewCustomerDialCountry}
                value={newCustomer.phone}
                onChange={(value) => setNewCustomer((current) => ({ ...current, phone: value }))}
                id="mpos-new-customer-phone"
                placeholder={isArabic ? "أدخل الرقم المحلي" : "Enter local number"}
                inputClassName="h-10"
              />
              {!newCustomer.phone.trim() ? <p className="text-[10px] font-normal text-slate-400">{isArabic ? "اختر رمز الدولة وأدخل 7 إلى 15 رقماً." : "Choose a country code and enter 7 to 15 digits."}</p> : newCustomerPhoneValidation.duplicate ? <p className="text-[10px] font-semibold text-rose-600">{isArabic ? "هذا الرقم مسجل مسبقاً." : "This number is already registered."}</p> : !newCustomerPhoneValidation.valid ? <p className="text-[10px] font-semibold text-amber-600">{isArabic ? "رقم الهاتف غير مكتمل أو غير صحيح." : "The phone number is incomplete or invalid."}</p> : <p className="text-[10px] font-semibold text-emerald-600">{isArabic ? "رقم الهاتف صالح وغير مكرر." : "Phone number is valid and available."}</p>}
            </label>
            <div className="relative space-y-1 text-end text-[11px] font-semibold text-[#43545d]">
              <span>{isArabic ? "الدولة" : "Country"}</span>
              <input required value={newCustomer.country} onChange={(event) => { setNewCustomer((current) => ({ ...current, country: event.target.value })); setCountrySearch(event.target.value); }} onFocus={() => setCountrySearch(newCustomer.country)} placeholder={isArabic ? "ابحث عن الدولة" : "Search country"} className="h-10 w-full rounded-md border border-[#c9d9e0] bg-white px-2 text-sm outline-none focus:border-[#2f89c2] focus:ring-2 focus:ring-[#2f89c2]/20" />
              {countrySearch ? <div className="absolute inset-x-0 top-full z-10 mt-1 max-h-40 overflow-y-auto rounded-md border border-[#b7d4e9] bg-white shadow-lg">
                {filteredCountries.map((country) => <button key={country.code} type="button" onClick={() => { setNewCustomer((current) => ({ ...current, country: isArabic ? country.ar : country.en })); setCountrySearch(""); }} className="block w-full border-b border-slate-100 px-2 py-2 text-end text-xs hover:bg-sky-50">{isArabic ? country.ar : country.en} <span className="font-mono text-[10px] text-slate-400">{country.code}</span></button>)}
              </div> : null}
            </div>
            <label className="block space-y-1 text-end text-[11px] font-semibold text-[#43545d]"><span>{isArabic ? "لغة رسائل واتساب" : "WhatsApp message language"}</span><select value={newCustomer.preferredLanguage} onChange={(event) => setNewCustomer((current) => ({ ...current, preferredLanguage: event.target.value as "ar" | "en" }))} className="h-10 w-full rounded-md border border-[#c9d9e0] bg-white px-2 text-sm"><option value="ar">AR</option><option value="en">ENG</option></select></label>
            <div className="rounded-lg border border-[#c9deed] bg-white p-2.5">
              <p className="mb-2 text-end text-[11px] font-bold text-[#235f8b]">{isArabic ? "الموقع الدقيق للعميل" : "Customer precise location"}</p>
              <LocationPicker value={newCustomerLocation} onChange={setNewCustomerLocation} hint={isArabic ? "اضغط على الخريطة لتحديد الموقع" : "Tap the map to choose the location"} />
            </div>
            <DialogFooter className="grid grid-cols-2 gap-2 border-t border-[#e0e9ed] pt-3 sm:grid-cols-2">
              <button type="button" onClick={() => setNewCustomerOpen(false)} className="h-10 rounded-md border border-[#b5c7d0] bg-white text-[13px] font-semibold text-[#536872] transition hover:bg-[#f3f7f9]">{isArabic ? "إلغاء" : "Cancel"}</button>
              <button type="submit" disabled={createCustomerMutation.isPending} className="h-10 rounded-md bg-[#2f89c2] text-[13px] font-bold text-white transition hover:bg-[#1f73aa] disabled:cursor-wait disabled:opacity-70">{createCustomerMutation.isPending ? (isArabic ? "جارٍ الحفظ…" : "Saving…") : (isArabic ? "حفظ واختيار العميل" : "Save and select")}</button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog open={customerRequirementOpen} onOpenChange={setCustomerRequirementOpen}>
        <DialogContent dir={dir} className="max-w-[calc(100%-2rem)] border-[#b7d4e9] bg-white p-4 text-slate-900 shadow-[0_18px_48px_rgba(20,71,112,0.25)] sm:max-w-[390px]">
          <DialogHeader className="gap-1 text-start">
            <DialogTitle className="flex items-center gap-2 text-[18px] text-[#216596]"><UserRound className="h-5 w-5" />{isArabic ? "بيانات العميل مطلوبة" : "Customer identification required"}</DialogTitle>
            <DialogDescription className="text-[12px] text-slate-500">{isArabic ? "أدخل اسم العميل أو رقم حسابه أو رقم هاتفه للمتابعة. يجب أن يكون العميل مسجلاً في النظام." : "Enter the customer name, account number, or phone to continue. The customer must be registered."}</DialogDescription>
          </DialogHeader>
          <div className="flex gap-2"><input autoFocus value={customerRequirementValue} onChange={(event) => setCustomerRequirementValue(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") confirmRequiredCustomer(); }} className="h-11 min-w-0 flex-1 rounded-md border border-[#b7d4e9] bg-sky-50 px-3 text-center text-[15px] text-slate-900 outline-none focus:ring-2 focus:ring-[#2774a9]/45" placeholder={isArabic ? "الاسم أو رقم الحساب أو الهاتف" : "Name, account number, or phone"} aria-label={isArabic ? "بيانات تعريف العميل" : "Customer identification"} /><button type="button" onClick={() => setCustomerScannerOpen(true)} className="grid h-11 w-11 shrink-0 place-items-center rounded-md border border-[#b7d4e9] bg-white text-[#216596] transition-colors hover:bg-sky-50" title={isArabic ? "مسح بطاقة العميل بالكاميرا" : "Scan customer card with camera"} aria-label={isArabic ? "مسح بطاقة العميل بالكاميرا" : "Scan customer card with camera"}><Camera className="h-5 w-5" /></button></div>
          {customerRequirementSuggestions.length > 0 ? <div className="max-h-48 space-y-1 overflow-y-auto rounded-md border border-sky-100 bg-white p-1.5 shadow-sm">
            {customerRequirementSuggestions.map((customer) => <button key={customer.id} type="button" onClick={() => { selectCustomer(customer); setCustomerRequirementOpen(false); toast.success(isArabic ? `تم اختيار ${customer.name} ومتابعة الفاتورة.` : `${customer.name} selected. Continuing the invoice.`); window.setTimeout(proceedToPayment, 0); }} className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-start text-[12px] transition-colors hover:bg-sky-50">
              <span className="min-w-0 truncate font-semibold text-slate-800">{customer.name}</span><span className="ms-2 shrink-0 font-mono text-[10px] text-slate-500">#{customer.id} · {customer.phone || "—"}</span>
            </button>)}
          </div> : customerRequirementValue.trim() ? <p className="rounded-md bg-amber-50 px-3 py-2 text-center text-[11px] text-amber-700">{isArabic ? "لا توجد اقتراحات مطابقة. يمكنك إنشاء ملف عميل جديد." : "No matching suggestions. You can create a new customer profile."}</p> : null}
          <DialogFooter className="grid grid-cols-2 gap-2 sm:grid-cols-2 sm:justify-stretch">
            <button type="button" onClick={() => setCustomerRequirementOpen(false)} className="h-10 rounded-md border border-slate-200 bg-white text-[13px] font-medium text-slate-700 transition-colors hover:bg-slate-50">{isArabic ? "إلغاء" : "Cancel"}</button>
            <button type="button" onClick={confirmRequiredCustomer} disabled={!customerRequirementValue.trim()} className="h-10 rounded-md bg-[#216596] text-[13px] font-bold text-white transition-colors hover:bg-[#1e537a] disabled:cursor-not-allowed disabled:opacity-50">{isArabic ? "اختيار ومتابعة" : "Select and continue"}</button>
          </DialogFooter>
          <button type="button" onClick={() => { const value = customerRequirementValue.trim(); const isPhone = normalizePhone(value).length >= 6 && normalizePhone(value) === value.replace(/[^0-9]/g, ""); setNewCustomer((current) => ({ ...current, name: isPhone ? current.name : value, phone: isPhone ? value : current.phone })); setContinueAfterCustomerCreate(true); setCustomerRequirementOpen(false); setNewCustomerOpen(true); }} className="h-10 w-full rounded-md border border-emerald-200 bg-emerald-50 text-[12px] font-bold text-emerald-700 transition-colors hover:bg-emerald-100">{isArabic ? "+ إنشاء ملف عميل جديد والمتابعة" : "+ Create new customer profile and continue"}</button>
        </DialogContent>
      </Dialog>
      <Dialog open={couponDialogOpen} onOpenChange={setCouponDialogOpen}>
        <DialogContent dir={dir} className="max-w-[calc(100%-2rem)] border-[#b7d4e9] bg-white p-4 text-slate-900 shadow-[0_18px_48px_rgba(20,71,112,0.25)] sm:max-w-[360px]">
          <DialogHeader className="gap-1 text-start">
            <DialogTitle className="text-[18px] text-[#216596]">{isArabic ? "كوبون الخصم" : "Discount coupon"}</DialogTitle>
            <DialogDescription className="text-[12px] text-slate-500">{isArabic ? "أدخل رمز الكوبون ثم تحقّق منه لتطبيق الخصم على الفاتورة." : "Enter and validate a coupon code to apply its discount to this invoice."}</DialogDescription>
          </DialogHeader>
          <input
            autoFocus
            value={couponInput}
            onChange={(event) => { setCouponInput(event.target.value.toUpperCase()); setAppliedCouponCode(""); setCouponDiscount(0); }}
            onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); applyCoupon(); } }}
            placeholder={isArabic ? "رمز الكوبون" : "Coupon code"}
            className="h-11 w-full rounded-md border border-[#b7d4e9] bg-sky-50 px-3 text-center font-mono text-[16px] tracking-wider text-slate-900 outline-none focus:ring-2 focus:ring-[#2774a9]/45"
            aria-label={isArabic ? "رمز كوبون الخصم" : "Discount coupon code"}
          />
          {appliedCouponCode ? <p className="rounded-md bg-emerald-50 px-3 py-2 text-center text-[12px] font-medium text-emerald-700">{isArabic ? `تم تطبيق ${appliedCouponCode} بخصم ${toMoney(usableCouponDiscount)}` : `${appliedCouponCode} applied with ${toMoney(usableCouponDiscount)} discount`}</p> : null}
          <DialogFooter className="grid grid-cols-2 gap-2 sm:grid-cols-2 sm:justify-stretch">
            <button type="button" onClick={() => { setCouponInput(""); setAppliedCouponCode(""); setCouponDiscount(0); setCouponDialogOpen(false); }} className="h-10 rounded-md border border-slate-200 bg-white text-[13px] font-medium text-slate-700 transition-colors hover:bg-slate-50">{isArabic ? "إلغاء" : "Cancel"}</button>
            <button type="button" onClick={applyCoupon} disabled={validateCouponMutation.isPending} className="h-10 rounded-md bg-[#216596] text-[13px] font-medium text-white transition-colors hover:bg-[#1e537a] disabled:cursor-wait disabled:opacity-60">{validateCouponMutation.isPending ? (isArabic ? "جارِ التحقق…" : "Validating…") : (isArabic ? "تطبيق الكوبون" : "Apply coupon")}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={draftsOpen} onOpenChange={setDraftsOpen}>
        <DialogContent dir={dir} className="max-w-[calc(100%-2rem)] border-[#b7d4e9] bg-white p-4 text-slate-900 shadow-[0_18px_48px_rgba(20,71,112,0.25)] sm:max-w-[380px]">
          <DialogHeader className="gap-1 text-start">
            <DialogTitle className="flex items-center gap-2 text-[18px] text-[#216596]"><ArchiveRestore className="h-5 w-5" />{isArabic ? "مسودات الفواتير" : "Invoice drafts"}</DialogTitle>
            <DialogDescription className="text-[12px] text-slate-500">{isArabic ? "اختر مسودة لاستعادتها ومتابعة البيع. تظهر مسوداتك فقط." : "Choose a draft to restore and continue selling. Only your drafts are shown."}</DialogDescription>
          </DialogHeader>
          <div className="max-h-[48dvh] space-y-2 overflow-y-auto">
            {draftsQuery.isLoading ? (
              <p className="py-5 text-center text-[13px] text-slate-500">{isArabic ? "جارِ تحميل المسودات…" : "Loading drafts…"}</p>
            ) : draftsQuery.data?.length ? (
              draftsQuery.data.map((draft) => (
                <div key={draft.id} className="flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 p-2">
                  <button type="button" onClick={() => restoreDraft(draft.id, draft.draftJson)} className="min-w-0 flex-1 text-start">
                    <span className="block text-[12px] font-semibold text-slate-800">{isArabic ? `مسودة #${draft.id}` : `Draft #${draft.id}`}</span>
                    <span className="block text-[10px] text-slate-500">{new Date(draft.updatedAt).toLocaleString(isArabic ? "ar-BH" : "en-GB")}</span>
                  </button>
                  <button type="button" onClick={() => deleteDraftMutation.mutate({ id: draft.id, terminalId: activeTerminalId })} className="grid h-8 w-8 place-items-center rounded-md text-rose-500 transition-colors hover:bg-rose-50" aria-label={isArabic ? "حذف المسودة" : "Delete draft"}><Trash2 className="h-4 w-4" /></button>
                </div>
              ))
            ) : (
              <p className="py-5 text-center text-[13px] text-slate-500">{isArabic ? "لا توجد مسودات محفوظة." : "No saved drafts."}</p>
            )}
          </div>
        </DialogContent>
      </Dialog>
      <Dialog open={cancelDialogOpen} onOpenChange={setCancelDialogOpen}>
        <DialogContent dir={dir} className="max-w-[calc(100%-2rem)] border-rose-200 bg-white p-4 text-slate-900 shadow-[0_18px_48px_rgba(20,71,112,0.25)] sm:max-w-[360px]">
          <DialogHeader className="gap-1 text-start">
            <DialogTitle className="flex items-center gap-2 text-[18px] text-rose-700"><KeyRound className="h-5 w-5" />{isArabic ? "تأكيد إلغاء الفاتورة" : "Confirm invoice cancellation"}</DialogTitle>
            <DialogDescription className="text-[12px] text-slate-500">{isArabic ? "أدخل الرقم السري للكاشير أو المدير المخوّل لمسح الفاتورة الحالية." : "Enter the authorised cashier or manager password to clear the current invoice."}</DialogDescription>
          </DialogHeader>
          <input autoFocus type="password" value={cancellationPin} onChange={(event) => setCancellationPin(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") confirmInvoiceCancellation(); }} className="h-11 w-full rounded-md border border-rose-200 bg-rose-50 px-3 text-center font-mono text-[16px] tracking-wider text-slate-900 outline-none focus:ring-2 focus:ring-rose-400/50" placeholder={isArabic ? "الرقم السري" : "Password"} aria-label={isArabic ? "الرقم السري لتأكيد الإلغاء" : "Cancellation password"} />
          <DialogFooter className="grid grid-cols-2 gap-2 sm:grid-cols-2 sm:justify-stretch"><button type="button" onClick={() => setCancelDialogOpen(false)} className="h-10 rounded-md border border-slate-200 bg-white text-[13px] font-medium text-slate-700 transition-colors hover:bg-slate-50">{isArabic ? "رجوع" : "Back"}</button><button type="button" onClick={confirmInvoiceCancellation} disabled={cancelInvoiceMutation.isPending} className="h-10 rounded-md bg-rose-600 text-[13px] font-medium text-white transition-colors hover:bg-rose-700 disabled:cursor-wait disabled:opacity-60">{cancelInvoiceMutation.isPending ? (isArabic ? "جارِ التوثيق…" : "Recording…") : (isArabic ? "تأكيد الإلغاء" : "Confirm cancellation")}</button></DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={cancellationAuditOpen} onOpenChange={setCancellationAuditOpen}>
        <DialogContent dir={dir} className="max-w-[calc(100%-2rem)] border-[#b7d4e9] bg-white p-4 text-slate-900 shadow-[0_18px_48px_rgba(20,71,112,0.25)] sm:max-w-[410px]">
          <DialogHeader className="gap-1 text-start">
            <DialogTitle className="flex items-center gap-2 text-[18px] text-[#216596]"><ShieldCheck className="h-5 w-5" />{isArabic ? "سجل إلغاءات الفواتير" : "Invoice cancellation audit"}</DialogTitle>
            <DialogDescription className="text-[12px] text-slate-500">{isArabic ? "يوثق السجل الشخص الذي اعتمد الإلغاء ووقته وقيمة الفاتورة." : "Each entry records the approver, cancellation time, and invoice value."}</DialogDescription>
          </DialogHeader>
          <div className="max-h-[50dvh] space-y-2 overflow-y-auto">
            {cancellationAuditsQuery.isLoading ? <p className="py-5 text-center text-[13px] text-slate-500">{isArabic ? "جارِ تحميل سجل الإلغاءات…" : "Loading cancellation audit…"}</p> : cancellationAuditsQuery.data?.length ? cancellationAuditsQuery.data.map((audit) => (
              <article key={audit.id} className="rounded-md border border-slate-200 bg-slate-50 p-2.5 text-start">
                <div className="flex items-center justify-between gap-3"><span className="text-[12px] font-bold text-slate-800">{audit.approvedByAdminName}</span><span className="font-mono text-[12px] font-bold text-rose-700">{toMoney(Number(audit.totalAmount))}</span></div>
                <div className="mt-1 flex items-center justify-between gap-2 text-[10px] text-slate-500"><span>{new Date(audit.cancelledAt).toLocaleString(isArabic ? "ar-BH" : "en-GB")}</span><span>{isArabic ? `${audit.lineCount} وحدة` : `${audit.lineCount} units`}</span></div>
              </article>
            )) : <p className="py-5 text-center text-[13px] text-slate-500">{isArabic ? "لا توجد فواتير ملغاة في هذه المحطة." : "No cancelled invoices for this terminal."}</p>}
          </div>
        </DialogContent>
      </Dialog>
      <Dialog open={syncStatusOpen} onOpenChange={setSyncStatusOpen}>
        <DialogContent dir={dir} className="max-w-[calc(100%-2rem)] border-sky-200 bg-white p-4 text-slate-900 shadow-[0_18px_48px_rgba(20,71,112,0.25)] sm:max-w-[420px]">
          <DialogHeader className="gap-1 text-start">
            <DialogTitle className="flex items-center gap-2 text-[18px] text-[#216596]"><Wifi className="h-5 w-5" />{isArabic ? "حالة الاتصال والمزامنة" : "Connection and sync status"}</DialogTitle>
            <DialogDescription className="text-[12px] text-slate-500">{isArabic ? "تشخيص سريع لمعرفة ما إذا كانت الفواتير تعمل online أو تنتظر المزامنة." : "A quick diagnostic showing whether invoices are online or waiting for synchronization."}</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <div className={`flex items-center justify-between rounded-xl border p-3 ${isOnline ? "border-emerald-200 bg-emerald-50" : "border-amber-200 bg-amber-50"}`}><span className="text-sm font-semibold">{isArabic ? "اتصال الخادم" : "Server connection"}</span><span className={`rounded-full px-2 py-1 text-xs font-bold ${isOnline ? "bg-emerald-600 text-white" : "bg-amber-600 text-white"}`}>{isOnline ? (isArabic ? "متصل" : "Online") : (isArabic ? "غير متصل" : "Offline")}</span></div>
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-3"><span className="text-sm font-semibold">{isArabic ? "فواتير بانتظار المزامنة" : "Invoices waiting to sync"}</span><span className="font-mono text-lg font-black text-slate-800">{offlineSalesCount}</span></div>
            <div className="rounded-xl border border-sky-100 bg-sky-50 p-3 text-xs leading-5 text-sky-800">{isOnline ? (isArabic ? "الفواتير الجديدة سترسل مباشرة. وإذا حدث عطل مؤقت ستُحفظ محلياً وتُعاد محاولة مزامنتها." : "New invoices are sent directly. Temporary failures are saved locally and retried automatically.") : (isArabic ? "يمكن متابعة البيع محلياً، وستتم إعادة المزامنة تلقائياً عند عودة الاتصال." : "You can continue selling locally; synchronization will retry automatically when the connection returns.")}</div>
          </div>
          <DialogFooter><button type="button" onClick={() => setSyncStatusOpen(false)} className="h-10 rounded-lg bg-[#216596] px-5 text-sm font-bold text-white hover:bg-[#174d76]">{isArabic ? "إغلاق" : "Close"}</button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

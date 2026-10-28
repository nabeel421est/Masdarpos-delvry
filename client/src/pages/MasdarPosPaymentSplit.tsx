import {
  Banknote,
  Bike,
  CheckCircle2,
  CircleDollarSign,
  CreditCard,
  KeyRound,
  LoaderCircle,
  Minus,
  Plus,
  Pencil,
  ReceiptText,
  Sparkles,
  ScanLine,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import { ApplePayButton } from "@tap-payments/apple-pay-button";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useLanguage } from "@/contexts/LanguageContext";
import { usePageMeta } from "@/hooks/usePageMeta";
import { trpc } from "@/lib/trpc";
import { PdfPreviewDialog } from "@/components/PdfPreviewDialog";
import BarcodeCameraScanner from "@/components/BarcodeCameraScanner";
import PaymentCustomerDialog from "@/components/PaymentCustomerDialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  cacheMposReferenceData,
  createOfflineId,
  enqueueOfflineSale,
  listOfflineSales,
  markOfflineSaleAttempt,
  readMposReferenceData,
  removeOfflineSale,
} from "@/lib/mposOfflineStore";

type PaymentContext = {
  terminalId?: number | null;
  customerId?: number | null;
  items: Array<{ productId: number; quantity: number; unitLabel?: string }>;
  subtotal?: number;
  discount?: number;
  couponCode?: string;
  requireCustomerAtSale?: boolean;
};
type PosCustomer = {
  id: number;
  name: string;
  phone: string;
  city: string | null;
  area: string | null;
  hasDeferredAccount: boolean;
  deferredBalance: string;
  deferredCreditLimit: string | null;
  rewardPoints: number;
  block?: string | null;
  road?: string | null;
  building?: string | null;
  flat?: string | null;
};
type CompletedInvoice = {
  invoiceNumber: string;
  invoiceUrl: string | null;
  customerPhone: string | null;
  pendingSync?: boolean;
  totalDiscount?: number;
  rewardDiscount?: number;
  rewardPointsUsed?: number;
  earnedPoints?: number;
  pointsBalance?: number;
};
const MPOS_TERMINAL_STORAGE_KEY = "masdar-pos-terminal-id";
const MPOS_LEGACY_TERMINAL_STORAGE_KEY = "masdar-pos-cashier-id";

function readStoredPaymentContext(): PaymentContext | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem("masdarpos-payment-context");
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PaymentContext;
    return Array.isArray(parsed.items) ? parsed : null;
  } catch {
    return null;
  }
}

function readStoredTerminalId() {
  if (typeof window === "undefined") return 0;
  const parsed = Number(
    window.localStorage.getItem(MPOS_TERMINAL_STORAGE_KEY) ??
      window.localStorage.getItem(MPOS_LEGACY_TERMINAL_STORAGE_KEY)
  );
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 0;
}
const paymentMethods = [
  { id: "cash", label: "نقداً", icon: Banknote },
  { id: "benefit", label: "بنفت", icon: CreditCard },
  { id: "atm", label: "شبكة", icon: CircleDollarSign },
  { id: "visa", label: "فيزا", icon: CreditCard },
  { id: "mastercard", label: "ماستر", icon: CreditCard },
  { id: "transfer", label: "تحويل", icon: CircleDollarSign },
  { id: "gift", label: "هدية", icon: CreditCard },
  { id: "apple_pay", label: "Apple Pay", icon: CreditCard },
  { id: "electronic", label: "دفع إلكتروني", icon: CreditCard },
  { id: "deferred", label: "آجل", icon: ReceiptText },
] as const;
type PaymentMethod = (typeof paymentMethods)[number]["id"];
type BackendPaymentMethod = Exclude<PaymentMethod, "electronic">;
type PaymentLine = {
  id: string;
  method: PaymentMethod;
  amount: number;
  authRef?: string;
};
type ApplePaySupport =
  | { state: "checking" }
  | { state: "supported" }
  | { state: "unsupported"; reason: "browser" | "device" | "wallet" };

function detectApplePaySupport(): ApplePaySupport {
  if (typeof window === "undefined") return { state: "checking" };
  const appleWindow = window as typeof window & {
    ApplePaySession?: { canMakePayments?: () => boolean };
  };
  if (!appleWindow.ApplePaySession)
    return { state: "unsupported", reason: "browser" };
  if (typeof appleWindow.ApplePaySession.canMakePayments !== "function")
    return { state: "unsupported", reason: "device" };
  try {
    return appleWindow.ApplePaySession.canMakePayments()
      ? { state: "supported" }
      : { state: "unsupported", reason: "wallet" };
  } catch {
    return { state: "unsupported", reason: "device" };
  }
}
// يبقى خيار الدفع الإلكتروني مفهوماً في الواجهة، ثم يُرسل كـ Benefit المقبول في عقد الخادم.
const toBackendPaymentMethod = (method: PaymentMethod): BackendPaymentMethod =>
  method === "electronic" ? "benefit" : method;
const cardPaymentMethods = new Set<PaymentMethod>([
  "atm",
  "visa",
  "mastercard",
]);
const money = (value: number) => Math.max(0, value).toFixed(3);
const makeLine = (amount: number): PaymentLine => ({
  id: `payment-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  method: "cash",
  amount: Math.max(0, amount),
});
const methodLabel = (method: PaymentMethod, arabic: boolean) =>
  arabic
    ? (paymentMethods.find(item => item.id === method)?.label ?? method)
    : method === "electronic"
      ? "Electronic payment"
      : method;

function playMposTone(frequency: number, duration: number, volume: number) {
  if (
    typeof window === "undefined" ||
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  )
    return;
  try {
    const AudioContextClass =
      window.AudioContext ??
      (window as typeof window & { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioContextClass) return;
    const audioContext = new AudioContextClass();
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = "sine";
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(
      volume,
      audioContext.currentTime + 0.015
    );
    gain.gain.exponentialRampToValueAtTime(
      0.0001,
      audioContext.currentTime + duration
    );
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start();
    oscillator.stop(audioContext.currentTime + duration + 0.025);
    oscillator.addEventListener("ended", () => void audioContext.close());
  } catch {
    // الصوت تحسين اختياري؛ لا ينبغي أن يمنع إتمام البيع في المتصفحات المقيدة بالصوت.
  }
}

export default function MasdarPosPaymentSplit() {
  const utils = trpc.useUtils();
  const { dir } = useLanguage();
  const { admin, isAuthenticated, loading } = useAdminAuth();
  const [location, navigate] = useLocation();
  const isArabic = dir === "rtl";
  const isDesktopApp = Boolean((window as Window & { masdarDesktop?: { isDesktop?: boolean } }).masdarDesktop?.isDesktop);
  const browserSearch =
    typeof window !== "undefined" ? window.location.search : "";
  const search = useMemo(() => {
    const inlineQuery = location.includes("?")
      ? location.slice(location.indexOf("?") + 1)
      : "";
    return new URLSearchParams(inlineQuery || browserSearch.slice(1));
  }, [location, browserSearch]);
  const routeTerminalId = Math.max(
    0,
    Number(search.get("terminalId") ?? 0) || 0
  );
  const total = Math.max(0, Number(search.get("total") ?? 0) || 0);
  const itemCount = Math.max(0, Number(search.get("items") ?? 0) || 0);
  const routeCustomerId = Math.max(
    0,
    Number(search.get("customerId") ?? 0) || 0
  );
  const [context, setContext] = useState<PaymentContext | null>(() =>
    readStoredPaymentContext()
  );
  const [selectedCustomerId, setSelectedCustomerId] = useState<number | undefined>(() => {
    const stored = readStoredPaymentContext();
    return stored?.customerId ?? undefined;
  });
  const [customerDialogOpen, setCustomerDialogOpen] = useState(false);
  const [localCustomer, setLocalCustomer] = useState<PosCustomer | null>(null);
  const [customerEditOpen, setCustomerEditOpen] = useState(false);
  const [customerEditName, setCustomerEditName] = useState("");
  const [customerEditPhone, setCustomerEditPhone] = useState("");
  const [customerEditCity, setCustomerEditCity] = useState("");
  const [customerEditArea, setCustomerEditArea] = useState("");
  const [customerEditBlock, setCustomerEditBlock] = useState("");
  const [customerEditRoad, setCustomerEditRoad] = useState("");
  const [customerEditBuilding, setCustomerEditBuilding] = useState("");
  const [customerEditFlat, setCustomerEditFlat] = useState("");
  const [rewardRedemptionId, setRewardRedemptionId] = useState<number | null>(null);
  const [rewardDiscount, setRewardDiscount] = useState(0);
  const [rewardPointsUsed, setRewardPointsUsed] = useState(0);
  const [rewardCouponCode, setRewardCouponCode] = useState<string | null>(null);
  const [rewardCodeInput, setRewardCodeInput] = useState("");
  const [rewardScannerOpen, setRewardScannerOpen] = useState(false);
  const [rewardSuccessVisible, setRewardSuccessVisible] = useState(false);
  const [rewardSuccessMessage, setRewardSuccessMessage] = useState("");
  const [paymentLines, setPaymentLines] = useState<PaymentLine[]>(() => [
    makeLine(total),
  ]);
  const [activeLineId, setActiveLineId] = useState<string | null>(null);
  const [authLineId, setAuthLineId] = useState<string | null>(null);
  const [authValue, setAuthValue] = useState("");
  const [deferredCreditOverridePin, setDeferredCreditOverridePin] = useState("");
  const [isDeferred, setIsDeferred] = useState(false);
  const [fulfillmentType, setFulfillmentType] = useState<
    "instant" | "delivery"
  >("instant");
  const [driverId, setDriverId] = useState<number | null>(null);
  const [notes, setNotes] = useState("");
  const [paymentCompleted, setPaymentCompleted] = useState(false);
  const [successVisible, setSuccessVisible] = useState(false);
  const [completedInvoice, setCompletedInvoice] =
    useState<CompletedInvoice | null>(null);
  const [successEarnedPoints, setSuccessEarnedPoints] = useState(0);
  const [successPointsBalance, setSuccessPointsBalance] = useState<number | undefined>(undefined);
  const [pointsSuccessVisible, setPointsSuccessVisible] = useState(false);
  const [isOnline, setIsOnline] = useState(() => typeof navigator === "undefined" ? true : navigator.onLine);
  const [offlineReferenceData, setOfflineReferenceData] = useState<Awaited<ReturnType<typeof readMposReferenceData>>>(null);
  const [offlineSalesCount, setOfflineSalesCount] = useState(0);
  const [applePaySupport, setApplePaySupport] = useState<ApplePaySupport>(() =>
    typeof window === "undefined" ? { state: "checking" } : detectApplePaySupport()
  );
  const invoiceSoundTimerRef = useRef<number | null>(null);
  const rewardSuccessTimerRef = useRef<number | null>(null);
  usePageMeta("masdarPosPortal", "metaDescMasdarPos");

  useEffect(() => {
    setApplePaySupport(detectApplePaySupport());
  }, []);

  useEffect(() => () => {
    if (rewardSuccessTimerRef.current) window.clearTimeout(rewardSuccessTimerRef.current);
  }, []);

  const showRewardSuccess = (code: string | null, discountAmount: number) => {
    playMposTone(880, 0.12, 0.045);
    window.setTimeout(() => playMposTone(1175, 0.16, 0.04), 95);
    setRewardSuccessMessage(code ? (isArabic ? `تم تطبيق المكافأة — ${code}` : `Reward applied — ${code}`) : (isArabic ? `تم تطبيق خصم المكافأة ${money(discountAmount)} د.ب` : `Reward discount applied: ${money(discountAmount)} BHD`));
    setRewardSuccessVisible(true);
    if (rewardSuccessTimerRef.current) window.clearTimeout(rewardSuccessTimerRef.current);
    rewardSuccessTimerRef.current = window.setTimeout(() => setRewardSuccessVisible(false), 3200);
  };

  const clearAppliedReward = () => {
    setRewardRedemptionId(null);
    setRewardDiscount(0);
    setRewardPointsUsed(0);
    setRewardCouponCode(null);
    setRewardCodeInput("");
    setRewardSuccessVisible(false);
    toast.success(isArabic ? "تمت إزالة كود المكافأة" : "Reward code removed");
  };

  const hasOfflineSession = typeof window !== "undefined" && window.localStorage.getItem("masdarpos-offline-session") === "1";
  const canUseOffline = !isOnline && hasOfflineSession;
  const referenceDataQuery = trpc.pos.referenceData.useQuery(undefined, {
    enabled: isAuthenticated && isOnline,
    staleTime: 30_000,
  });
  // استخدم نفس قائمة المحطات التشغيلية التي تعتمدها شاشة البيع، لا قائمة الإدارة الشاملة.
  const terminalsQuery = trpc.pos.terminals.useQuery(undefined, {
    enabled: isAuthenticated && isOnline,
  });
  const applePayConfigQuery = trpc.pos.applePayConfig.useQuery(undefined, {
    enabled: isAuthenticated && isOnline,
    staleTime: 60_000,
  });
  const driversQuery = trpc.drivers.list.useQuery(undefined, {
    enabled: isAuthenticated && isOnline && fulfillmentType === "delivery",
  });
  // قد يعود المسار من جهاز أو متصفح بمعرف قديم؛ بعد تحميل القائمة نعيد ربط الفاتورة بالمحطة التشغيلية ذات الوردية المفتوحة.
  const requestedTerminalId =
    routeTerminalId || context?.terminalId || readStoredTerminalId() || 0;
  const currentTerminal = useMemo(() => {
    const terminals = (terminalsQuery.data ?? offlineReferenceData?.terminals ?? []) as NonNullable<typeof terminalsQuery.data>;
    if (terminalsQuery.isLoading)
      return (
        terminals.find(
          terminal => terminal.id === requestedTerminalId && terminal.isActive
        ) ?? null
      );
    return (
      terminals.find(
        terminal =>
          terminal.id === requestedTerminalId &&
          terminal.isActive &&
          terminal.canOperate &&
          terminal.hasOpenShift
      ) ??
      terminals.find(
        terminal =>
          terminal.isActive && terminal.canOperate && terminal.hasOpenShift
      ) ??
      null
    );
  }, [requestedTerminalId, terminalsQuery.data, offlineReferenceData?.terminals, terminalsQuery.isLoading]);
  const effectiveTerminalId =
    currentTerminal?.id ?? (terminalsQuery.isLoading ? requestedTerminalId : 0);
  // يحتفظ هذا المرجع باسم واضح للاختبارات ولعرض هوية الكاشير بعد حسم المعرف التشغيلي؛ المحطة الحالية تُحسم من الوردية المفتوحة.
  const activeDrivers = useMemo(
    () =>
      (driversQuery.data ?? []).filter(
        driver => driver.isActive && driver.isOnline
      ),
    [driversQuery.data]
  );
  // يحتفظ بمعرف العميل خارج سياق sessionStorage حتى لا تُرسل عملية الدفع
  // قبل اكتمال إعادة التصيير بعد إنشاء عميل جديد من نافذة الدفع.
  const customerId = selectedCustomerId ?? context?.customerId ?? (routeCustomerId || undefined);
  const selectedCustomer = useMemo(
    () =>
      localCustomer?.id === customerId
        ? localCustomer
        : ((referenceDataQuery.data?.customers ?? offlineReferenceData?.customers ?? []) as PosCustomer[]).find(customer => customer.id === customerId),
    [customerId, localCustomer, offlineReferenceData?.customers, referenceDataQuery.data?.customers]
  );
  const canUseDeferred = Boolean(selectedCustomer?.hasDeferredAccount);
  useEffect(() => {
    if (context?.requireCustomerAtSale && !customerId) setCustomerDialogOpen(true);
  }, [context?.requireCustomerAtSale, customerId]);
  useEffect(() => {
    if (selectedCustomerId == null && routeCustomerId > 0) {
      setSelectedCustomerId(routeCustomerId);
    }
  }, [routeCustomerId, selectedCustomerId]);
  const customerRewardsQuery = trpc.rewards.customerForAdmin.useQuery(
    { customerId: customerId ?? 0 },
    { enabled: isAuthenticated && isOnline && Boolean(customerId) },
  );
  const paymentCustomers = (referenceDataQuery.data?.customers ?? offlineReferenceData?.customers ?? []) as PosCustomer[];
  const handlePaymentCustomerSelected = (customer: PosCustomer) => {
    setLocalCustomer(customer);
    setSelectedCustomerId(customer.id);
    setContext(current => current ? { ...current, customerId: customer.id, requireCustomerAtSale: false } : current);
    void utils.pos.referenceData.invalidate();
    toast.success(isArabic ? `تم اختيار ${customer.name} وتفعيل المكافآت.` : `${customer.name} selected and rewards enabled.`);
  };
  const updateCustomerQuickMutation = trpc.customers.quickUpdate.useMutation({
    onSuccess: result => {
      setLocalCustomer(current => current ? { ...current, name: result.name, phone: result.phone, city: result.city, area: result.area, block: result.block, road: result.road, building: result.building, flat: result.flat } : current);
      setCustomerEditOpen(false);
      void utils.pos.referenceData.invalidate();
      toast.success(isArabic ? "تم تحديث بيانات العميل." : "Customer details updated.");
    },
    onError: error => toast.error(error.message),
  });
  const rewardProgramQuery = trpc.rewards.program.useQuery(undefined, { enabled: isAuthenticated && isOnline, staleTime: 30_000 });
  const rewardEarningTiersQuery = trpc.rewards.earningTiers.useQuery(undefined, { enabled: isAuthenticated && isOnline, staleTime: 30_000 });
  const nextRewardTierHint = useMemo(() => {
    const program = rewardProgramQuery.data?.[0];
    const tiers = (rewardEarningTiersQuery.data ?? []).filter(tier => tier.isActive).sort((a, b) => Number(a.minAmount) - Number(b.minAmount));
    if (!program || !tiers.length) return null;
    const basisAmount = program.earningType === "invoice_total" ? total : Number(context?.subtotal ?? total);
    const nextTier = tiers.find(tier => Number(tier.minAmount) > basisAmount);
    if (!nextTier) return null;
    const currentMinAmount = [...tiers].filter(tier => Number(tier.minAmount) <= basisAmount).at(-1)?.minAmount ?? 0;
    const range = Math.max(0.001, Number(nextTier.minAmount) - Number(currentMinAmount));
    const progressPercent = Math.min(99, Math.max(0, ((basisAmount - Number(currentMinAmount)) / range) * 100));
    const unitAmount = Math.max(0.001, Number(program.earningUnitAmount ?? 1));
    const basePoints = Number(program.earningType === "percent" ? basisAmount * Number(program.earningValue) / 100 : basisAmount / unitAmount * Number(program.earningValue));
    const currentMultiplier = tiers.filter(tier => Number(tier.minAmount) <= basisAmount).at(-1)?.pointsMultiplier ?? 1;
    const nextPoints = Number(program.earningType === "percent" ? Number(nextTier.minAmount) * Number(program.earningValue) / 100 : Number(nextTier.minAmount) / unitAmount * Number(program.earningValue)) * Number(nextTier.pointsMultiplier);
    const extraPoints = Math.max(0, Math.floor(nextPoints) - Math.floor(basePoints * Number(currentMultiplier)));
    return { remaining: Math.max(0, Number(nextTier.minAmount) - basisAmount), extraPoints, minAmount: Number(nextTier.minAmount), currentMinAmount: Number(currentMinAmount), progressPercent };
  }, [context?.subtotal, isOnline, rewardEarningTiersQuery.data, rewardProgramQuery.data, total]);
  const redeemRewardMutation = trpc.rewards.redeemForCustomer.useMutation({
    onSuccess: reward => {
      setRewardRedemptionId(reward.id);
      setRewardDiscount(Number(reward.discountAmount ?? 0));
      setRewardPointsUsed(Number(reward.pointsUsed ?? 0));
      setRewardCouponCode(reward.couponCode ?? null);
      toast.success(reward.couponCode ? `تم إصدار كود المكافأة: ${reward.couponCode}` : `تم تطبيق خصم المكافأة: ${Number(reward.discountAmount ?? 0).toFixed(3)} د.ب`);
      void customerRewardsQuery.refetch();
    },
    onError: error => toast.error(error.message),
  });
  const applyRewardMutation = trpc.rewards.applyForCustomer.useMutation({
    onSuccess: reward => {
      setRewardRedemptionId(reward.id);
      setRewardDiscount(Number(reward.discountAmount ?? 0));
      setRewardPointsUsed(Number(customerRewardsQuery.data?.redemptions?.find(item => item.id === reward.id)?.points ?? 0));
      setRewardCouponCode(reward.couponCode ?? null);
      showRewardSuccess(reward.couponCode ?? null, Number(reward.discountAmount ?? 0));
      toast.success(reward.discountAmount > 0 ? `تم تطبيق خصم المكافأة: ${Number(reward.discountAmount).toFixed(3)} د.ب` : `كود المكافأة: ${reward.couponCode ?? "—"}`);
    },
    onError: error => toast.error(error.message),
  });
  const applyRewardCodeMutation = trpc.rewards.applyCodeForCustomer.useMutation({
    onSuccess: reward => {
      setRewardRedemptionId(reward.id);
      setRewardDiscount(Number(reward.discountAmount ?? 0));
      setRewardPointsUsed(Number(reward.points ?? 0));
      setRewardCouponCode(reward.couponCode ?? rewardCodeInput.trim());
      setRewardCodeInput(reward.couponCode ?? rewardCodeInput.trim());
      showRewardSuccess(reward.couponCode ?? rewardCodeInput.trim(), Number(reward.discountAmount ?? 0));
      toast.success(reward.discountAmount > 0 ? `تم تطبيق خصم المكافأة: ${Number(reward.discountAmount).toFixed(3)} د.ب` : "تم التحقق من كود المكافأة");
    },
    onError: error => toast.error(error.message),
  });
  const payableTotal = Math.max(0, Number((total - rewardDiscount).toFixed(3)));
  const deferredCreditLimit = Number(selectedCustomer?.deferredCreditLimit ?? 0);
  const deferredBalance = Number(selectedCustomer?.deferredBalance ?? 0);
  const availableDeferredCredit = deferredCreditLimit > 0
    ? Math.max(0, deferredCreditLimit - deferredBalance)
    : null;
  const deferredPaymentAmount = Number(
    (isDeferred
      ? payableTotal
      : paymentLines
          .filter(line => line.method === "deferred")
          .reduce((sum, line) => sum + line.amount, 0)
    ).toFixed(3)
  );
  const hasDeferredPayment = deferredPaymentAmount > 0;
  const deferredCreditExceeded = Boolean(
    canUseDeferred &&
    hasDeferredPayment &&
    availableDeferredCredit != null &&
    deferredPaymentAmount > availableDeferredCredit + 0.0005
  );
  useEffect(() => {
    if (canUseDeferred || !isDeferred) return;
    setIsDeferred(false);
    const line = makeLine(payableTotal);
    setPaymentLines([line]);
    setActiveLineId(line.id);
  }, [canUseDeferred, isDeferred, payableTotal]);
  const paidTotal = useMemo(
    () =>
      Number(
        paymentLines.reduce((sum, line) => sum + line.amount, 0).toFixed(3)
      ),
    [paymentLines]
  );
  const remaining = Math.max(0, Number((payableTotal - paidTotal).toFixed(3)));
  const cashTendered = useMemo(
    () =>
      Number(
        paymentLines
          .filter(line => line.method === "cash")
          .reduce((sum, line) => sum + line.amount, 0)
          .toFixed(3)
      ),
    [paymentLines]
  );
  const nonCashPaid = useMemo(
    () =>
      Number(
        paymentLines
          .filter(line => line.method !== "cash")
          .reduce((sum, line) => sum + line.amount, 0)
          .toFixed(3)
      ),
    [paymentLines]
  );
  const changeAmount = Math.max(
    0,
    Number((cashTendered - Math.max(0, payableTotal - nonCashPaid)).toFixed(3))
  );
  const activeLine =
    paymentLines.find(line => line.id === activeLineId) ??
    paymentLines[0] ??
    null;
  const authLine = paymentLines.find(line => line.id === authLineId) ?? null;
  const saleUrl = `/masdar-pos/sale${effectiveTerminalId ? `?terminalId=${effectiveTerminalId}` : ""}`;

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
    void readMposReferenceData().then(setOfflineReferenceData).catch(() => {});
    void listOfflineSales().then(rows => setOfflineSalesCount(rows.length)).catch(() => {});
  }, [admin]);

  useEffect(() => {
    if (!isOnline || !isAuthenticated || !terminalsQuery.data || !referenceDataQuery.data) return;
    void cacheMposReferenceData({
      products: referenceDataQuery.data.products,
      customers: referenceDataQuery.data.customers,
      terminals: terminalsQuery.data,
      taxSettings: referenceDataQuery.data.taxSettings,
    }).catch(() => {});
  }, [isAuthenticated, isOnline, referenceDataQuery.data, terminalsQuery.data]);

  useEffect(() => {
    if (!loading && !isAuthenticated && !canUseOffline) navigate("/masdar-pos/login");
  }, [canUseOffline, isAuthenticated, loading, navigate]);
  useEffect(() => {
    const stored = readStoredPaymentContext();
    if (stored) setContext(stored);
  }, []);
  useEffect(() => {
    if (!total || paymentLines.length !== 1 || paymentLines[0].amount !== 0)
      return;
    setPaymentLines(([line]) =>
      line ? [{ ...line, amount: total }] : [makeLine(total)]
    );
  }, [paymentLines, total]);
  useEffect(() => {
    if (paymentLines.length === 1)
      setPaymentLines(lines => lines.map(line => ({ ...line, amount: payableTotal })));
  }, [payableTotal]);
  useEffect(() => {
    if (!activeLineId && paymentLines[0]) setActiveLineId(paymentLines[0].id);
  }, [activeLineId, paymentLines]);
  useEffect(
    () => () => {
      if (invoiceSoundTimerRef.current)
        window.clearTimeout(invoiceSoundTimerRef.current);
    },
    []
  );

  const updateLine = (lineId: string, next: Partial<Omit<PaymentLine, "id">>) =>
    setPaymentLines(lines =>
      lines.map(line => (line.id === lineId ? { ...line, ...next } : line))
    );
  const activateLine = (lineId: string) => setActiveLineId(lineId);
  const allocateRemainingToLine = (lineId: string) =>
    setPaymentLines(lines => {
      if (lines.length < 2 || !lines.some(line => line.id === lineId))
        return lines;
      const otherTotal = lines.reduce(
        (sum, line) => (line.id === lineId ? sum : sum + line.amount),
        0
      );
      const remainingForLine = Math.max(
        0,
        Number((payableTotal - otherTotal).toFixed(3))
      );
      return lines.map(line =>
        line.id === lineId ? { ...line, amount: remainingForLine } : line
      );
    });
  const selectMethod = (lineId: string, method: PaymentMethod) => {
    if (method === "deferred" && !canUseDeferred) {
      toast.info(isArabic ? "البيع الآجل متاح فقط للعميل الذي لديه حساب آجل مفعّل." : "Deferred payment requires an enabled customer account.");
      return;
    }
    const existing = paymentLines.find(line => line.id === lineId);
    updateLine(lineId, {
      method,
      authRef: cardPaymentMethods.has(method) ? existing?.authRef : undefined,
    });
    if (paymentLines.length > 1 && paymentLines[0]?.id !== lineId)
      allocateRemainingToLine(lineId);
    activateLine(lineId);
    if (cardPaymentMethods.has(method)) {
      setAuthValue(existing?.authRef ?? "");
      setAuthLineId(lineId);
    }
  };
  const updateActiveAmount = (amount: number) => {
    if (activeLine && !isDeferred)
      updateLine(activeLine.id, {
        amount: Math.max(0, Number.isFinite(amount) ? amount : 0),
      });
  };
  const addPaymentLine = () => {
    const line = makeLine(remaining);
    setPaymentLines(lines => [...lines, line]);
    setActiveLineId(line.id);
  };
  const removePaymentLine = (lineId: string) => {
    if (paymentLines.length === 1) {
      toast.error(
        isArabic
          ? "يجب الإبقاء على وسيلة دفع واحدة على الأقل."
          : "Keep at least one payment method."
      );
      return;
    }
    const rest = paymentLines.filter(line => line.id !== lineId);
    setPaymentLines(rest);
    if (activeLineId === lineId) setActiveLineId(rest[0]?.id ?? null);
  };
  const toggleDeferred = () => {
    if (!canUseDeferred) {
      toast.info(isArabic ? "البيع الآجل متاح فقط للعميل الذي لديه حساب آجل مفعّل." : "Deferred sale is available only for customers with an enabled deferred account.");
      return;
    }
    setIsDeferred(current => {
      const next = !current;
      if (next) {
        setPaymentLines([]);
        setActiveLineId(null);
      } else {
        const line = makeLine(payableTotal);
        setPaymentLines([line]);
        setActiveLineId(line.id);
      }
      return next;
    });
  };
  const saveAuthReference = () => {
    if (!authLine || !authValue.trim()) {
      toast.error(
        isArabic
          ? "أدخل رقم التفويض قبل المتابعة."
          : "Enter the authorization reference before continuing."
      );
      return;
    }
    updateLine(authLine.id, { authRef: authValue.trim() });
    setAuthLineId(null);
    setAuthValue("");
  };

  const syncingOfflineRef = useRef(false);
  const syncInFlightRef = useRef(false);
  const showCompletedInvoice = (result: { invoiceNumber: string; invoiceUrl?: string | null; alreadySynced?: boolean; earnedPoints?: number; pointsBalance?: number }, pendingSync = false) => {
      try {
        sessionStorage.removeItem("masdarpos-payment-context");
        sessionStorage.removeItem("masdarpos-sale-return");
      } catch {}
      setPaymentCompleted(true);
      setSuccessEarnedPoints(result.earnedPoints ?? 0);
      setSuccessPointsBalance(result.pointsBalance);
      setPointsSuccessVisible((result.earnedPoints ?? 0) > 0);
      window.setTimeout(() => setPointsSuccessVisible(false), 4200);
      playMposTone(659.25, 0.16, 0.035);
      window.setTimeout(() => playMposTone(783.99, 0.2, 0.03), 105);
      setSuccessVisible(true);
      invoiceSoundTimerRef.current = window.setTimeout(() => {
        setSuccessVisible(false);
        playMposTone(523.25, 0.14, 0.02);
        setCompletedInvoice({
          invoiceNumber: result.invoiceNumber,
          invoiceUrl: result.invoiceUrl ?? null,
          customerPhone: selectedCustomer?.phone ?? null,
          pendingSync,
          totalDiscount: Number(((context?.discount ?? 0) + rewardDiscount).toFixed(3)),
          rewardDiscount,
          rewardPointsUsed,
          earnedPoints: result.earnedPoints ?? 0,
          pointsBalance: result.pointsBalance,
        });
      }, 900);
      toast.success(
        isArabic
          ? pendingSync
            ? `تم حفظ الفاتورة ${result.invoiceNumber} محلياً وستتم مزامنتها عند عودة الإنترنت`
            : `تم إتمام الفاتورة ${result.invoiceNumber} بنجاح`
          : pendingSync
            ? `Invoice ${result.invoiceNumber} saved offline and queued for sync`
            : `Invoice ${result.invoiceNumber} completed successfully`
      );
  };
  const completeSaleMutation = trpc.pos.completeSale.useMutation({
    onSuccess: result => {
      if (syncingOfflineRef.current) return;
      void utils.pos.referenceData.invalidate();
      if (customerId) void utils.rewards.customerForAdmin.invalidate({ customerId });
      showCompletedInvoice(result);
    },
    onError: error => {
      if (syncingOfflineRef.current) return;
      setSuccessVisible(false);
      toast.error(
        error.message ||
          (isArabic
            ? "تعذر إتمام عملية الدفع"
            : "Payment could not be completed")
      );
    },
  });

  useEffect(() => {
    if (!isOnline || !isAuthenticated || syncInFlightRef.current) return;
    let cancelled = false;
    const syncQueuedSales = async () => {
      syncInFlightRef.current = true;
      try {
        const queued = await listOfflineSales();
        for (const record of queued) {
          if (cancelled) break;
          syncingOfflineRef.current = true;
          try {
            await completeSaleMutation.mutateAsync(record.payload as never);
            await removeOfflineSale(record.offlineId);
          } catch (error) {
            await markOfflineSaleAttempt(record.offlineId, error instanceof Error ? error.message : "Sync failed");
            break;
          } finally {
            syncingOfflineRef.current = false;
          }
        }
        if (!cancelled) setOfflineSalesCount((await listOfflineSales()).length);
      } finally {
        syncInFlightRef.current = false;
      }
    };
    void syncQueuedSales();
    return () => { cancelled = true; };
  }, [completeSaleMutation, isAuthenticated, isOnline]);
  const invoiceSendLogMutation = trpc.whatsapp.invoiceSendLog.useMutation();
  const logInvoiceWhatsAppSend = async (data: {
    invoiceNumber: string;
    invoiceUrl: string | null;
    customerPhone: string | null;
    messageText: string;
    channel: "direct_link" | "file_share";
  }) => {
    await invoiceSendLogMutation.mutateAsync({
      ...data,
      customerName: selectedCustomer?.name ?? null,
    });
  };
  const completeTransaction = (
    submittedLines = paymentLines,
    applePayToken?: string
  ) => {
    if (!context?.items?.length) {
      toast.error(
        isArabic
          ? "تعذر العثور على أصناف الفاتورة. ارجع إلى شاشة البيع ثم أعد المحاولة."
          : "Invoice items are unavailable. Return to sale and try again."
      );
      return;
    }
    if (!effectiveTerminalId) {
      toast.error(
        isArabic
          ? "لم يتم العثور على محطة كاشير نشطة ذات وردية مفتوحة. ارجع إلى شاشة فتح السجل وافتح الوردية ثم أعد المحاولة."
          : "No active cashier terminal with an open shift was found. Return to the cash drawer, open the shift, and try again."
      );
      return;
    }
    if (terminalsQuery.isLoading) {
      toast.info(
        isArabic
          ? "جارِ التحقق من الكاشير، أعد الضغط بعد لحظة."
          : "The cashier is still being verified. Try again in a moment."
      );
      return;
    }
    if (hasDeferredPayment && (!selectedCustomer || !selectedCustomer.hasDeferredAccount)) {
      toast.error(
        isArabic
          ? "الدفع الآجل يتطلب عميلاً بحساب آجل مفعّل."
          : "Deferred payment requires a customer with an enabled deferred account."
      );
      return;
    }
    if (hasDeferredPayment && deferredCreditExceeded && !deferredCreditOverridePin.trim()) {
      toast.error(
        isArabic
          ? "أدخل الرقم السري للمدير لاعتماد تجاوز الحد الائتماني أو خفّض مبلغ الدفع الآجل."
          : "Enter the manager password to approve exceeding the credit limit, or reduce the deferred amount."
      );
      return;
    }
    if (!isDeferred) {
      const submittedPaidTotal = Number(
        submittedLines.reduce((sum, line) => sum + line.amount, 0).toFixed(3)
      );
      const submittedCashTendered = Number(
        submittedLines
          .filter(line => line.method === "cash")
          .reduce((sum, line) => sum + line.amount, 0)
          .toFixed(3)
      );
      const submittedNonCashPaid = Number(
        submittedLines
          .filter(line => line.method !== "cash")
          .reduce((sum, line) => sum + line.amount, 0)
          .toFixed(3)
      );
      const submittedChangeAmount = Math.max(
        0,
        Number(
          (
            submittedCashTendered - Math.max(0, total - submittedNonCashPaid)
          ).toFixed(3)
        )
      );
      if (
        !submittedLines.length ||
        submittedLines.some(line => line.amount <= 0)
      ) {
        toast.error(
          isArabic
            ? "أدخل مبلغاً صحيحاً لكل سطر دفع."
            : "Enter a valid amount for every payment line."
        );
        return;
      }
      if (
        submittedPaidTotal < payableTotal - 0.0005 ||
        (submittedPaidTotal > payableTotal + 0.0005 && submittedChangeAmount <= 0)
      ) {
        toast.error(
          isArabic
            ? `يجب أن يغطي إجمالي الدفعات ${money(payableTotal)} د.ب، ولا يُسمح بالزيادة إلا نقداً.`
            : `Payments must cover ${money(payableTotal)} BHD; overpayment is allowed only in cash.`
        );
        return;
      }
      const missingAuth = submittedLines.find(
        line => cardPaymentMethods.has(line.method) && !line.authRef?.trim()
      );
      if (missingAuth) {
        activateLine(missingAuth.id);
        setAuthValue("");
        setAuthLineId(missingAuth.id);
        toast.error(
          isArabic
            ? "رقم التفويض مطلوب لدفعات البطاقات."
            : "An authorization reference is required for card payments."
        );
        return;
      }
    }
    if (fulfillmentType === "delivery" && !driverId) {
      toast.error(
        isArabic
          ? "اختر مندوب توصيل متصلاً ونشطاً للطلب."
          : "Choose an online, active delivery driver."
      );
      return;
    }
    const offlineId = createOfflineId();
    const salePayload = {
      terminalId: effectiveTerminalId,
      customerId,
      fulfillmentType,
      driverId:
        fulfillmentType === "delivery" ? (driverId ?? undefined) : undefined,
      paymentLines: (isDeferred
        ? [{ method: "deferred" as BackendPaymentMethod, amount: payableTotal }]
        : submittedLines.map(({ method, amount, authRef }) => ({
            method: toBackendPaymentMethod(method),
            amount,
            authRef: authRef?.trim() || undefined,
          }))) as Array<{ method: BackendPaymentMethod; amount: number; authRef?: string }>,
      applePayToken,
      discount: Number(((context.discount ?? 0) + rewardDiscount).toFixed(3)),
      requestedTotal: Number(total.toFixed(3)),
      couponCode: context.couponCode,
      rewardRedemptionId: rewardRedemptionId ?? undefined,
      deferredCreditOverridePin:
        hasDeferredPayment && deferredCreditExceeded && deferredCreditOverridePin.trim()
          ? deferredCreditOverridePin.trim()
          : undefined,
      notes: notes.trim() || undefined,
      items: context.items,
      offlineId,
    };
    if (!isOnline) {
      if (hasDeferredPayment || fulfillmentType === "delivery" || applePayToken || context.couponCode || rewardRedemptionId) {
        toast.error(
          isArabic
            ? "وضع Offline يدعم المبيعات الفورية فقط دون Apple Pay أو كوبون أو دفع آجل. أعد الاتصال لإتمام هذه العملية."
            : "Offline mode supports instant sales only, without Apple Pay, coupons, or deferred payment. Reconnect to continue."
        );
        return;
      }
      void enqueueOfflineSale(salePayload)
        .then(async () => {
          setOfflineSalesCount((await listOfflineSales()).length);
          setPaymentCompleted(true);
          showCompletedInvoice({ invoiceNumber: `OFF-${offlineId.slice(-8).toUpperCase()}`, invoiceUrl: null }, true);
        })
        .catch(() => {
          toast.error(isArabic ? "تعذر حفظ الفاتورة على الجهاز." : "The invoice could not be saved on this device.");
        });
      return;
    }
    completeSaleMutation.mutate(salePayload as Parameters<typeof completeSaleMutation.mutate>[0]);
  };
  if ((loading && !hasOfflineSession) || (!isAuthenticated && !canUseOffline))
    return <div className="min-h-screen bg-white" />;

  return (
    <div className={`${isDesktopApp ? "pt-9" : ""} min-h-[100svh] bg-[linear-gradient(135deg,#eaf5fb_0%,#f7fbfd_52%,#e8f7f1_100%)] font-sans text-[#17212a]`} dir={dir}>
      <main
        className="mpos-payment-main mx-auto flex min-h-[calc(100svh-2.25rem)] w-full max-w-[720px] flex-col overflow-hidden bg-white shadow-[0_18px_55px_rgba(22,67,101,0.18)] sm:my-3 sm:min-h-[calc(100svh-3.75rem)] sm:rounded-2xl md:max-w-[1080px] lg:max-w-[1280px] xl:max-w-[1500px]"
        aria-label={isArabic ? "دفع فاتورة البيع" : "Sale invoice payment"}
      >
        <header className="grid h-[68px] shrink-0 grid-cols-[1fr_2fr] border-b-2 border-[#174f7b] bg-gradient-to-l from-[#164d75] via-[#216596] to-[#348dcc] text-white">
          <button
            type="button"
            onClick={() => navigate(saleUrl)}
            className="flex items-center justify-center gap-1 bg-[#e91d68] text-[15px] font-semibold transition-colors hover:bg-[#d9165c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white"
          >
            <X className="h-4 w-4" strokeWidth={2.4} />
            {isArabic ? "إغلاق" : "Close"}
          </button>
          <h1 className="flex items-center justify-center px-3 text-[15px] font-semibold">
            {isArabic ? "دفع فاتورة البيع" : "Sale invoice payment"}
          </h1>
        </header>
        {!isOnline ? (
          <div className="shrink-0 bg-amber-50 px-3 py-1.5 text-center text-[11px] font-bold text-amber-800" role="status">
            {isArabic
              ? `وضع Offline — الفاتورة النقدية تحفظ على الجهاز وتتم مزامنتها عند عودة الإنترنت${offlineSalesCount ? ` · ${offlineSalesCount} بانتظار المزامنة` : ""}`
              : `Offline mode — cash sales are saved on this device and synced when online${offlineSalesCount ? ` · ${offlineSalesCount} queued` : ""}`}
          </div>
        ) : null}
        <section className="mx-3 mt-3 space-y-3 rounded-2xl border border-[#c9deed] bg-[#f7fbfd] p-3 shadow-sm sm:mx-4">
          <div className="grid grid-cols-[auto_1fr] items-center gap-4 text-[15px] font-semibold">
            <span>{isArabic ? "اختيار محطة" : "Select terminal"}</span>
              <span className="flex h-[38px] items-center justify-between rounded-lg border border-[#8ab8d8] bg-sky-50 px-3 text-[14px] font-medium text-[#15496e]">
              {currentTerminal
                ? `${currentTerminal.name}${currentTerminal.code ? ` (${currentTerminal.code})` : ""}`
                : isArabic
                  ? "جارِ تحميل المحطة…"
                  : "Loading terminal…"}
              <ReceiptText className="h-4 w-4 text-[#216596]" />
            </span>
          </div>
          <div className="grid grid-cols-[auto_1fr] items-center gap-4 text-[15px] font-semibold">
            <span>{isArabic ? "قالب الفاتورة" : "Invoice template"}</span>
            <span className="flex h-[38px] items-center justify-between rounded-lg border border-[#8ab8d8] bg-white px-3 text-[14px] font-medium text-[#235f8b]">
              {isArabic
                ? "فاتورة ضريبية مبسطة مع الشعار"
                : "Simplified tax invoice with logo"}
              <CheckCircle2 className="h-4 w-4 text-[#62a96c]" />
            </span>
          </div>
        </section>
        {selectedCustomer && isOnline ? (
          <section className="mx-3 mb-2 rounded-2xl border border-amber-200 bg-amber-50 px-3 py-3 text-[#6d5315] shadow-sm sm:mx-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] font-bold">
              <span className="flex items-center gap-1.5"><Sparkles className="h-4 w-4" />{isArabic ? `نقاط ${selectedCustomer.name}` : `${selectedCustomer.name}'s rewards`}<button type="button" onClick={() => { setCustomerEditName(selectedCustomer.name); setCustomerEditPhone(selectedCustomer.phone); setCustomerEditCity(selectedCustomer.city ?? ""); setCustomerEditArea(selectedCustomer.area ?? ""); setCustomerEditBlock(selectedCustomer.block ?? ""); setCustomerEditRoad(selectedCustomer.road ?? ""); setCustomerEditBuilding(selectedCustomer.building ?? ""); setCustomerEditFlat(selectedCustomer.flat ?? ""); setCustomerEditOpen(true); }} className="ms-1 inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-1.5 py-0.5 text-[10px] font-bold text-[#216596] hover:bg-amber-100" aria-label={isArabic ? "تعديل بيانات العميل" : "Edit customer details"}><Pencil className="h-3 w-3" />{isArabic ? "تعديل" : "Edit"}</button></span>
              <div className="flex items-center gap-1.5" aria-live="polite">
                <span className="rounded-full bg-white px-2 py-0.5 font-mono" title={isArabic ? "النقاط المتاحة للاستبدال" : "Points available to redeem"}>{customerRewardsQuery.isFetching ? "…" : customerRewardsQuery.data?.points ?? 0} {isArabic ? "متاح" : "available"}</span>
                <span className="rounded-full border border-amber-200 bg-amber-100/70 px-2 py-0.5 font-mono" title={isArabic ? "إجمالي النقاط المكتسبة" : "Total earned points"}>{customerRewardsQuery.isFetching ? "…" : customerRewardsQuery.data?.earnedPoints ?? 0} {isArabic ? "مكتسب" : "earned"}</span>
              </div>
            </div>
            {customerRewardsQuery.data?.tier ? <p className="mt-1 text-[11px]">{isArabic ? `المستوى: ${customerRewardsQuery.data.tier.name}` : `Tier: ${customerRewardsQuery.data.tier.name}`}</p> : null}
            {nextRewardTierHint ? <div className="mt-2 rounded-xl border border-violet-200 bg-violet-50 px-3 py-2 text-[11px] font-semibold text-violet-900" role="status"><div className="flex items-center justify-between gap-2"><p>{isArabic ? `التقدم نحو شريحة ${money(nextRewardTierHint.minAmount)} د.ب` : `Progress to ${money(nextRewardTierHint.minAmount)} BHD tier`}</p><b className="font-mono text-violet-700">{Math.round(nextRewardTierHint.progressPercent)}%</b></div><div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-violet-200" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(nextRewardTierHint.progressPercent)} aria-label={isArabic ? "التقدم نحو شريحة النقاط التالية" : "Progress to next reward tier"}><div className="h-full rounded-full transition-[width,background-color] duration-500 ease-out" style={{ width: `${nextRewardTierHint.progressPercent}%`, backgroundColor: `hsl(${270 - nextRewardTierHint.progressPercent * 1.5} 72% 52%)` }} /></div><p className="mt-1.5">{isArabic ? `أضف ${money(nextRewardTierHint.remaining)} د.ب للوصول إلى الشريحة التالية` : `Add ${money(nextRewardTierHint.remaining)} BHD to reach the next tier`}</p><p className="mt-0.5 font-black text-fuchsia-700">{isArabic ? `ستحصل على ${nextRewardTierHint.extraPoints} نقطة إضافية` : `You will earn ${nextRewardTierHint.extraPoints} extra points`}</p></div> : null}
            {rewardCouponCode || rewardRedemptionId !== null ? <div className="mt-1 flex items-center gap-2 rounded bg-white px-2 py-1"><p className="min-w-0 flex-1 truncate text-center font-mono text-[12px] font-bold tracking-wider">{rewardCouponCode ? (isArabic ? `كود المكافأة: ${rewardCouponCode}` : `Reward code: ${rewardCouponCode}`) : (isArabic ? "مكافأة مطبقة" : "Reward applied")}</p>{rewardRedemptionId !== null ? <button type="button" onClick={clearAppliedReward} className="flex shrink-0 items-center gap-1 rounded-md border border-rose-200 px-2 py-1 text-[10px] font-bold text-rose-700 transition hover:bg-rose-50" aria-label={isArabic ? "إزالة كود المكافأة" : "Remove reward code"}><X className="h-3 w-3" />{isArabic ? "إزالة" : "Remove"}</button> : null}</div> : null}
            <div className="mt-2 rounded-xl border border-amber-200 bg-white/80 p-2">
              <p className="mb-1 text-[11px] font-semibold">{isArabic ? "إدخال كود المكافأة" : "Enter reward code"}</p>
              <div className="flex gap-2">
                <input value={rewardCodeInput} onChange={event => setRewardCodeInput(event.target.value.toUpperCase())} onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); const code = rewardCodeInput.trim(); if (code) applyRewardCodeMutation.mutate({ customerId: selectedCustomer.id, couponCode: code, subtotal: total }); } }} placeholder={isArabic ? "اكتب الكود أو امسحه" : "Type or scan code"} className="h-9 min-w-0 flex-1 rounded-lg border border-amber-200 bg-white px-2 text-center font-mono text-xs outline-none focus:border-[#216596] focus:ring-2 focus:ring-sky-100" aria-label={isArabic ? "كود المكافأة" : "Reward code"} />
                <button type="button" onClick={() => setRewardScannerOpen(true)} disabled={rewardRedemptionId !== null} className="grid h-9 w-10 shrink-0 place-items-center rounded-lg bg-[#216596] text-white transition hover:bg-[#164d75] disabled:opacity-50" aria-label={isArabic ? "مسح كود المكافأة" : "Scan reward code"}><ScanLine className="h-4 w-4" /></button>
                <button type="button" disabled={!rewardCodeInput.trim() || applyRewardCodeMutation.isPending || rewardRedemptionId !== null} onClick={() => applyRewardCodeMutation.mutate({ customerId: selectedCustomer.id, couponCode: rewardCodeInput.trim(), subtotal: total })} className="rounded-lg bg-emerald-600 px-3 text-[11px] font-bold text-white disabled:opacity-50">{applyRewardCodeMutation.isPending ? "…" : isArabic ? "تطبيق" : "Apply"}</button>
              </div>
            </div>
            {customerRewardsQuery.data?.redemptions?.length ? <div className="mt-2 space-y-1">
              {customerRewardsQuery.data.redemptions.slice(0, 3).map(redemption => <div key={redemption.id} className="flex items-center justify-between gap-2 rounded bg-white px-2 py-1 text-[11px]"><span>{redemption.couponCode || redemption.rewardType}</span><button type="button" disabled={applyRewardMutation.isPending || rewardRedemptionId !== null} onClick={() => applyRewardMutation.mutate({ customerId: selectedCustomer.id, redemptionId: redemption.id, subtotal: total })} className="rounded bg-[#216596] px-2 py-1 font-semibold text-white disabled:opacity-50">{isArabic ? "تطبيق" : "Apply"}</button></div>)}
            </div> : <button type="button" disabled={redeemRewardMutation.isPending || (customerRewardsQuery.data?.points ?? 0) <= 0} onClick={() => redeemRewardMutation.mutate({ customerId: selectedCustomer.id, subtotal: total })} className="mt-2 w-full rounded bg-[#216596] px-2 py-1.5 text-[12px] font-semibold text-white disabled:opacity-50">{redeemRewardMutation.isPending ? (isArabic ? "جارِ الاستبدال…" : "Redeeming…") : (isArabic ? "استبدال النقاط" : "Redeem points")}</button>}
            {rewardDiscount > 0 ? <p className="mt-1 text-center text-[11px] font-bold text-emerald-700">{isArabic ? `خصم المكافأة: ${money(rewardDiscount)} د.ب` : `Reward discount: ${money(rewardDiscount)} BHD`}</p> : null}
            {rewardSuccessVisible ? <div role="status" className="mt-2 flex items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-emerald-100 px-3 py-2 text-center text-[12px] font-black text-emerald-800 animate-in fade-in zoom-in-95 duration-200"><CheckCircle2 className="h-4 w-4 shrink-0" />{rewardSuccessMessage}</div> : null}
          </section>
        ) : null}
        <BarcodeCameraScanner open={rewardScannerOpen} onOpenChange={setRewardScannerOpen} onDetected={code => { setRewardCodeInput(code.toUpperCase()); if (selectedCustomer) applyRewardCodeMutation.mutate({ customerId: selectedCustomer.id, couponCode: code.trim(), subtotal: total }); }} title={isArabic ? "مسح كود المكافأة" : "Scan reward code"} description={isArabic ? "وجّه الكاميرا إلى باركود بطاقة المكافأة" : "Point the camera at the reward card barcode"} manualLabel={isArabic ? "إدخال الكود يدوياً" : "Enter code manually"} placeholder={isArabic ? "كود المكافأة" : "Reward code"} useLabel={isArabic ? "استخدام الكود" : "Use code"} />
        <section className="mpos-payment-amount mx-3 mt-2 flex flex-1 flex-col rounded-2xl border border-[#c9deed] bg-[#f5f8fa] px-3 py-3 shadow-sm sm:mx-4 sm:px-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[13px] font-bold text-[#235f8b]">
              {isArabic ? "قيمة الدفعة المحددة" : "Selected payment amount"}
            </p>
            <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-semibold text-[#216596]">
              {isArabic
                ? `إجمالي الفاتورة ${money(total)} د.ب`
                : `Invoice total ${money(total)} BHD`}
            </span>
          </div>
          <div
            className="mt-2 grid h-[56px] grid-cols-[1fr_3fr_1fr] overflow-hidden rounded-xl border border-[#9fc5de] bg-white shadow-sm"
            dir="ltr"
          >
            <button
              type="button"
              onClick={() =>
                updateActiveAmount((activeLine?.amount ?? 0) - 0.1)
              }
              disabled={isDeferred || !activeLine}
              className="flex items-center justify-center border-r border-[#d5e4ee] text-[#216596] disabled:text-slate-300"
            >
              <Minus className="h-4 w-4" strokeWidth={3} />
            </button>
            <input
              value={activeLine ? money(activeLine.amount) : ""}
              onChange={event =>
                updateActiveAmount(Number(event.target.value) || 0)
              }
              disabled={isDeferred || !activeLine}
              inputMode="decimal"
              className="min-w-0 bg-white text-center font-mono text-[29px] font-semibold text-[#173c5c] outline-none focus:bg-sky-50 disabled:text-slate-400"
              aria-label={
                isArabic
                  ? "مبلغ الدفعة المحددة؛ يبدأ بإجمالي الفاتورة"
                  : "Selected payment amount; starts with the invoice total"
              }
            />
            <button
              type="button"
              onClick={() =>
                updateActiveAmount((activeLine?.amount ?? 0) + 0.1)
              }
              disabled={isDeferred || !activeLine}
              className="flex items-center justify-center border-l border-[#d5e4ee] text-[#216596] disabled:text-slate-300"
            >
              <Plus className="h-5 w-5" strokeWidth={3} />
            </button>
          </div>
          <p className="mt-2 text-center text-[12px] font-semibold text-[#216596]">
            {isArabic
              ? `يظهر هنا إجمالي قيمة الفاتورة عند الفتح، ويمكن تعديله لحساب المتبقي: ${money(isDeferred ? total : remaining)} د.ب`
              : `The field starts with the invoice total and can be edited to calculate the remaining: ${money(isDeferred ? total : remaining)} BHD`}
          </p>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            {paymentMethods
              .filter(method => method.id !== "apple_pay" && (method.id !== "deferred" || canUseDeferred))
              .map(method => {
                const Icon = method.icon;
                const active = !isDeferred && activeLine?.method === method.id;
                return (
                  <button
                    key={method.id}
                    type="button"
                    onClick={() =>
                      activeLine && selectMethod(activeLine.id, method.id)
                    }
                    disabled={isDeferred || !activeLine}
                    className={`flex h-[38px] items-center gap-1.5 rounded-lg border px-3 text-[13px] font-semibold shadow-sm transition-transform active:scale-[0.98] disabled:opacity-45 ${active ? "border-[#216596] bg-[#216596] text-white" : "border-white bg-white text-[#34556d]"}`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {method.label}
                  </button>
                );
              })}
          </div>
          {applePayConfigQuery.data?.available && applePaySupport.state === "supported" && !isDeferred ? (
            <div className="mt-3 rounded-lg border border-[#d8c28e] bg-[#fffaf0] p-2">
              <p className="mb-2 text-center text-[11px] font-bold text-[#80611d]">
                {isArabic
                  ? "الدفع الآمن عبر Apple Pay — سيُحفظ البيع بعد تأكيد Tap فقط"
                  : "Secure Apple Pay — the sale is saved only after Tap confirms it"}
              </p>
              <div className="mx-auto max-w-[320px] overflow-hidden rounded-lg">
                <ApplePayButton
                  scope="TapToken"
                  publicKey={applePayConfigQuery.data.publicKey}
                  environment={applePayConfigQuery.data.environment}
                  merchant={{
                    id: applePayConfigQuery.data.merchantId,
                    domain: applePayConfigQuery.data.domain,
                  }}
                  customer={{
                    name: [
                      {
                        lang: isArabic ? "ar" : "en",
                        first:
                          selectedCustomer?.name?.trim().split(/\s+/)[0] || "POS",
                        last:
                          selectedCustomer?.name?.trim().split(/\s+/).slice(1).join(" ") ||
                          "Customer",
                      },
                    ],
                    ...(selectedCustomer?.phone
                      ? {
                          contact: {
                            phone: {
                              countryCode: "+973",
                              number: selectedCustomer.phone.replace(/\D/g, "").replace(/^973/, ""),
                            },
                          },
                        }
                      : {}),
                  }}
                  acceptance={{
                    supportedBrands: ["mada", "masterCard", "visa"],
                  }}
                  features={{ supportsCouponCode: false }}
                  transaction={{ currency: "BHD", amount: total.toFixed(3) }}
                  interface={{
                    locale: isArabic ? "ar" : "en",
                    theme: "dark",
                    type: "pay",
                    edges: "curved",
                  }}
                  onSuccess={async data => {
                    const token =
                      typeof data?.id === "string"
                        ? data.id
                        : typeof data?.token === "string"
                          ? data.token
                          : typeof data?.tokenId === "string"
                            ? data.tokenId
                            : "";
                    if (!/^tok_[A-Za-z0-9_-]+$/.test(token)) {
                      toast.error(
                        isArabic
                          ? "لم يُرجع Apple Pay رمزاً صالحاً من Tap."
                          : "Apple Pay did not return a valid Tap token."
                      );
                      return;
                    }
                    if (!effectiveTerminalId || terminalsQuery.isLoading) {
                      toast.error(
                        isArabic
                          ? "لم يتم التحقق من محطة الكاشير بعد."
                          : "The cashier terminal is not ready yet."
                      );
                      return;
                    }
                    const line: PaymentLine = {
                      ...makeLine(total),
                      method: "apple_pay",
                    };
                    setPaymentLines([line]);
                    setActiveLineId(line.id);
                    completeTransaction([line], token);
                  }}
                  onCancel={() =>
                    toast.info(
                      isArabic
                        ? "تم إلغاء Apple Pay."
                        : "Apple Pay was cancelled."
                    )
                  }
                  onError={error =>
                    toast.error(
                      `${isArabic ? "تعذر بدء جلسة Apple Pay." : "Apple Pay could not start."}${error?.message ? ` ${error.message}` : ""}`
                    )
                  }
                />
              </div>
            </div>
          ) : null}
          {applePayConfigQuery.data?.available && applePaySupport.state === "unsupported" && !isDeferred ? (
            <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-center text-[11px] font-semibold text-slate-700">
              <p>
                {isArabic
                  ? applePaySupport.reason === "browser"
                    ? "Apple Pay غير متاح في هذا المتصفح. استخدم Safari على جهاز Apple أو اختر وسيلة دفع بديلة أدناه."
                    : applePaySupport.reason === "wallet"
                      ? "Apple Pay غير متاح لأن الجهاز لا يملك بطاقة أو محفظة Apple Pay مفعّلة. اختر وسيلة دفع بديلة أدناه."
                      : "Apple Pay غير متاح على هذا الجهاز. اختر وسيلة دفع بديلة أدناه."
                  : applePaySupport.reason === "browser"
                    ? "Apple Pay is not available in this browser. Use Safari on an Apple device or choose an alternative below."
                    : applePaySupport.reason === "wallet"
                      ? "Apple Pay is unavailable because no active Apple Pay card or wallet was detected. Choose an alternative below."
                      : "Apple Pay is not available on this device. Choose an alternative below."}
              </p>
              <p className="mt-1 text-[10px] text-slate-500">
                {isArabic ? "البدائل المتاحة: نقداً، بنفت، شبكة، فيزا." : "Available alternatives: cash, Benefit, ATM, or Visa."}
              </p>
            </div>
          ) : null}
          {applePayConfigQuery.data?.available && applePaySupport.state === "checking" && !isDeferred ? (
            <p className="mt-2 text-center text-[11px] font-semibold text-slate-500">
              {isArabic ? "جارٍ التحقق من توافق الجهاز مع Apple Pay…" : "Checking Apple Pay support on this device…"}
            </p>
          ) : null}
          {!applePayConfigQuery.isLoading &&
          applePayConfigQuery.data &&
          !applePayConfigQuery.data.available &&
          !isDeferred ? (
            <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-center text-[11px] font-semibold text-amber-800">
              {isArabic
                ? `Apple Pay غير جاهز: ${applePayConfigQuery.data.reason}`
                : `Apple Pay is not ready: ${applePayConfigQuery.data.reason}`}
            </p>
          ) : null}
          {!isDeferred ? (
            <div className="mpos-payment-methods mt-3 rounded-xl border border-[#c9deed] bg-white p-3 shadow-sm">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-[12px] font-bold text-[#235f8b]">
                  {isArabic
                    ? "تقسيم الدفع على وسائل متعددة"
                    : "Split payment methods"}
                </p>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={addPaymentLine}
                    className="inline-flex h-7 items-center gap-1 rounded-md bg-[#216596] px-2 text-[12px] font-bold text-white"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {isArabic ? "إضافة دفعة" : "Add payment"}
                  </button>
                  {paymentLines.length > 1 ? (
                    <button
                      type="button"
                      onClick={() =>
                        allocateRemainingToLine(
                          activeLine?.id ??
                            paymentLines[paymentLines.length - 1].id
                        )
                      }
                      className="inline-flex h-7 items-center gap-1 rounded-md border border-[#8ab8d8] bg-sky-50 px-2 text-[11px] font-bold text-[#216596]"
                      aria-label={
                        isArabic
                          ? "توزيع المبلغ المتبقي تلقائياً"
                          : "Automatically allocate remaining amount"
                      }
                    >
                      {isArabic ? "توزيع المتبقي" : "Auto-allocate"}
                    </button>
                  ) : null}
                </div>
              </div>
              <div className="space-y-1.5">
                {paymentLines.map((line, index) => (
                  <div
                    key={line.id}
                    className={`grid grid-cols-[minmax(0,1fr)_82px_auto_auto] items-center gap-1.5 rounded-lg border p-2 ${line.id === activeLine?.id ? "border-[#6da8ce] bg-sky-50 shadow-sm" : "border-slate-100 bg-white"}`}
                  >
                    <select
                      value={line.method}
                      onChange={event =>
                        selectMethod(
                          line.id,
                          event.target.value as PaymentMethod
                        )
                      }
                      onFocus={() => activateLine(line.id)}
                      className="min-w-0 bg-transparent px-1 text-[12px] font-semibold text-[#294f69] outline-none"
                    >
                      {paymentMethods
                        .filter(method => method.id !== "apple_pay" && (method.id !== "deferred" || canUseDeferred))
                        .map(method => (
                          <option key={method.id} value={method.id}>
                            {isArabic ? method.label : method.id}
                          </option>
                        ))}
                    </select>
                    <input
                      value={money(line.amount)}
                      onFocus={() => activateLine(line.id)}
                      onChange={event =>
                        updateLine(line.id, {
                          amount: Math.max(0, Number(event.target.value) || 0),
                        })
                      }
                      inputMode="decimal"
                      className="min-w-0 rounded border border-slate-200 bg-white px-1 py-1 text-center font-mono text-[12px] font-bold text-[#1d557e] outline-none"
                      aria-label={
                        isArabic
                          ? `مبلغ الدفعة ${index + 1}`
                          : `Payment line ${index + 1} amount`
                      }
                    />
                    {cardPaymentMethods.has(line.method) ? (
                      <button
                        type="button"
                        onClick={() => {
                          activateLine(line.id);
                          setAuthValue(line.authRef ?? "");
                          setAuthLineId(line.id);
                        }}
                        className={`h-7 rounded px-1.5 text-[10px] font-bold ${line.authRef ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}
                      >
                        {line.authRef
                          ? isArabic
                            ? "تم التفويض"
                            : "Authorized"
                          : isArabic
                            ? "تفويض"
                            : "Auth"}
                      </button>
                    ) : (
                      <span className="text-center text-[10px] text-slate-400">
                        {methodLabel(line.method, isArabic)}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => removePaymentLine(line.id)}
                      className="grid h-7 w-7 place-items-center rounded text-rose-500"
                      aria-label={
                        isArabic
                          ? `حذف الدفعة ${index + 1}`
                          : `Delete payment ${index + 1}`
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </section>
        <section className="mx-3 px-0 pt-3 sm:mx-4">
          <div className="rounded-2xl border border-[#c9deed] bg-white p-3 shadow-sm">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setFulfillmentType("instant");
                setDriverId(null);
              }}
              className={`flex h-11 items-center justify-center gap-2 rounded-lg border text-[14px] font-semibold transition-colors ${fulfillmentType === "instant" ? "border-[#216596] bg-sky-50 text-[#216596]" : "border-slate-200 bg-white text-slate-500"}`}
            >
              <Banknote className="h-4 w-4" />
              {isArabic ? "فوراً" : "Instant"}
            </button>
            <button
              type="button"
              onClick={() => setFulfillmentType("delivery")}
              className={`flex h-11 items-center justify-center gap-2 rounded-lg border text-[14px] font-semibold transition-colors ${fulfillmentType === "delivery" ? "border-[#216596] bg-sky-50 text-[#216596]" : "border-slate-200 bg-white text-slate-500"}`}
            >
              <Truck className="h-4 w-4" />
              {isArabic ? "طلبات التوصيل" : "Delivery orders"}
            </button>
          </div>
          {fulfillmentType === "delivery" ? (
            <label className="mt-2 flex items-center gap-2 rounded-md border border-[#b7d4e9] bg-sky-50 p-2 text-[13px] font-semibold text-[#235f8b]">
              <Bike className="h-4 w-4" />
              <select
                value={driverId ?? ""}
                onChange={event =>
                  setDriverId(Number(event.target.value) || null)
                }
                className="min-w-0 flex-1 bg-transparent text-[13px] outline-none"
              >
                <option value="">
                  {isArabic
                    ? "اختر مندوب توصيل متصلاً ونشطاً"
                    : "Choose an online, active driver"}
                </option>
                {activeDrivers.map(driver => (
                  <option key={driver.id} value={driver.id}>
                    {driver.name} · {driver.phone}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          {fulfillmentType === "delivery" &&
          !driversQuery.isLoading &&
          activeDrivers.length === 0 ? (
            <p className="mt-1.5 rounded-md bg-amber-50 px-2 py-1.5 text-[11px] font-medium text-amber-700">
              {isArabic
                ? "لا يوجد مندوب متصل ونشط حالياً."
                : "No online, active delivery driver is currently available."}
            </p>
          ) : null}
          {canUseDeferred ? (
            <div className="mt-3 rounded-md border border-sky-200 bg-sky-50 px-3 py-2 text-[11px] font-semibold text-sky-800" aria-live="polite">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>{isArabic ? "الرصيد الائتماني المتبقي" : "Available credit"}</span>
                <strong className="font-mono text-[14px] text-[#164d75]">
                  {availableDeferredCredit == null ? (isArabic ? "غير محدد" : "Unlimited") : `${money(availableDeferredCredit)} ${isArabic ? "د.ب" : "BHD"}`}
                </strong>
              </div>
              {availableDeferredCredit != null ? (
                <p className="mt-0.5 text-[10px] font-medium text-sky-700">
                  {isArabic
                    ? `الحد: ${money(deferredCreditLimit)} د.ب · المستخدم: ${money(deferredBalance)} د.ب · يتحدث تلقائياً مع تغيير قيمة الفاتورة.`
                    : `Limit: ${money(deferredCreditLimit)} BHD · Used: ${money(deferredBalance)} BHD · Updates automatically as the invoice changes.`}
                </p>
              ) : null}
            </div>
          ) : null}
          <button
            type="button"
            onClick={toggleDeferred}
            disabled={!canUseDeferred}
            className={`mt-3 flex h-[34px] w-full items-center justify-between rounded-md border px-3 ${isDeferred ? "border-[#216596] bg-[#216596] text-white" : "border-slate-200 bg-white text-slate-700"} ${!canUseDeferred ? "cursor-not-allowed opacity-55" : ""}`}
          >
            <span className="text-[14px] font-semibold">
              {isArabic
                ? "بيع آجل — قيد على حساب العميل"
                : "Deferred sale — charge customer account"} {!canUseDeferred ? ` · ${isArabic ? "يتطلب حساباً آجلاً مفعّلاً" : "Enabled deferred account required"}` : ""}
            </span>
            <span
              className={`grid h-5 w-5 place-items-center rounded border ${isDeferred ? "border-white bg-white text-[#216596]" : "border-slate-400 bg-white text-transparent"}`}
            >
              <CheckCircle2 className="h-4 w-4" />
            </span>
          </button>
          {isDeferred ? (
            <div
              className={`mt-1.5 rounded-md px-2 py-2 text-[11px] font-medium ${selectedCustomer?.hasDeferredAccount ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}
            >
              {selectedCustomer?.hasDeferredAccount ? (
                <>
                  <p className="font-bold">{selectedCustomer.name}</p>
                  <p className="mt-0.5">
                    {isArabic
                      ? `رصيد الحساب السابق: ${money(Number(selectedCustomer.deferredBalance ?? 0))} د.ب · الحد الائتماني: ${Number(selectedCustomer.deferredCreditLimit ?? 0) > 0 ? `${money(Number(selectedCustomer.deferredCreditLimit))} د.ب` : "غير محدد"}`
                      : `Previous balance: ${money(Number(selectedCustomer.deferredBalance ?? 0))} BHD · Credit limit: ${Number(selectedCustomer.deferredCreditLimit ?? 0) > 0 ? `${money(Number(selectedCustomer.deferredCreditLimit))} BHD` : "Not set"}`}
                  </p>
                  <p className="mt-0.5">
                    {isArabic
                      ? `سيُقيّد ${money(total)} د.ب على الحساب.`
                      : `${money(total)} BHD will be charged to the account.`}
                  </p>
                </>
              ) : isArabic ? (
                "اختر من شاشة البيع عميلاً بحساب آجل مفعّل لإتمام البيع الآجل."
              ) : (
                "Select a customer with an enabled deferred account from the sale screen."
              )}
            </div>
          ) : null}
          {deferredCreditExceeded ? (
            <div
              role="alert"
              className="mt-2 rounded-md border border-rose-300 bg-rose-50 px-3 py-2 text-[12px] font-bold leading-5 text-rose-800"
            >
              <p>
                {isArabic
                  ? `تنبيه: مبلغ الآجل ${money(deferredPaymentAmount)} د.ب، بينما الرصيد المتاح ${money(availableDeferredCredit ?? 0)} د.ب فقط.`
                  : `Alert: deferred amount is ${money(deferredPaymentAmount)} BHD, while only ${money(availableDeferredCredit ?? 0)} BHD credit is available.`}
              </p>
              <label className="mt-2 flex items-center gap-2 rounded-md border border-rose-200 bg-white px-2 py-1.5 font-semibold text-rose-900">
                <KeyRound className="h-4 w-4 shrink-0" />
                <input
                  type="password"
                  value={deferredCreditOverridePin}
                  onChange={event => setDeferredCreditOverridePin(event.target.value)}
                  placeholder={isArabic ? "الرقم السري للمدير لاعتماد التجاوز" : "Manager password to approve override"}
                  autoComplete="current-password"
                  className="min-w-0 flex-1 bg-transparent text-center text-[12px] outline-none"
                  aria-label={isArabic ? "الرقم السري للمدير لتجاوز الحد الائتماني" : "Manager password for credit override"}
                />
              </label>
            </div>
          ) : null}
          <div className="mt-3 grid overflow-hidden rounded-xl border border-[#d5e1e8] text-[15px] shadow-sm">
            {[
              [isArabic ? "عدد الأصناف" : "Items", String(itemCount)],
              [isArabic ? "إجمالي المستحق" : "Amount due", money(total)],
              [
                isArabic ? "إجمالي المدفوع" : "Total paid",
                money(isDeferred ? 0 : paidTotal),
              ],
              [
                isArabic ? "المبلغ المتبقي" : "Remaining",
                money(isDeferred ? total : remaining),
              ],
            ].map(([label, value]) => (
              <div
                key={label}
                className="grid h-[36px] grid-cols-2 border-b border-[#d5e1e8] last:border-b-0"
              >
                <span className="flex items-center justify-center bg-[#f2f7fa] text-[13px] font-semibold text-[#34556d]">
                  {label}
                </span>
                <span className="flex items-center justify-center bg-white font-mono text-[18px] font-semibold text-[#1d557e]">
                  {value}
                </span>
              </div>
            ))}
            {!isDeferred && changeAmount > 0 ? (
              <div className="grid h-[44px] grid-cols-2 bg-emerald-50">
                <span className="flex items-center justify-center text-[13px] font-bold text-emerald-800">
                  {isArabic ? "الباقي للعميل" : "Change due"}
                </span>
                <span className="flex items-center justify-center font-mono text-[21px] font-extrabold text-emerald-700">
                  {money(changeAmount)} د.ب
                </span>
              </div>
            ) : null}
          </div>
          <label className="mt-3 block rounded-xl border border-[#c9deed] bg-white p-3 text-end text-[13px] font-semibold text-[#34556d] shadow-sm">
            {isArabic ? "ملاحظة البيع" : "Sale note"}
            <textarea
              value={notes}
              onChange={event => setNotes(event.target.value)}
              className="mt-1 h-[64px] w-full resize-none rounded-md border border-slate-100 bg-[#f6f8f9] p-2 text-sm font-normal outline-none focus:ring-2 focus:ring-[#348dcc]/30"
            />
          </label>
          </div>
        </section>
        <footer className="border-t border-sky-100 bg-[#f7fbfd] p-3 pt-4 sm:p-4">
          <button
            type="button"
            onClick={() => completeTransaction()}
            disabled={completeSaleMutation.isPending || paymentCompleted || (hasDeferredPayment && deferredCreditExceeded && !deferredCreditOverridePin.trim())}
            style={{ color: "#ffffff", backgroundColor: paymentCompleted ? "#059669" : "#5eaf69", backgroundImage: paymentCompleted ? "linear-gradient(to left, #059669, #10b981)" : "linear-gradient(to left, #5eaf69, #86cc8e)" }}
            className={`flex h-[68px] w-full items-center justify-center gap-2 rounded-xl !text-white shadow-[inset_0_-2px_0_rgba(38,113,38,0.18)] transition-all duration-200 active:scale-[0.99] disabled:cursor-wait disabled:opacity-65 ${paymentCompleted ? "ring-4 ring-emerald-200" : ""}`}
          >
            <CheckCircle2
              aria-hidden="true"
              strokeWidth={2.6}
              style={{ color: "#ffffff" }}
              className={`h-6 w-6 shrink-0 !text-white ${paymentCompleted ? "animate-pulse" : ""}`}
            />
            {paymentCompleted
              ? isArabic
                ? "تم الدفع بنجاح"
                : "Payment completed successfully"
              : completeSaleMutation.isPending
                ? isArabic
                  ? "جارِ إتمام العملية…"
                  : "Completing transaction…"
                : isArabic
                  ? "إتمام العملية"
                  : "Complete transaction"}
          </button>
        </footer>
      </main>
      {authLine ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/35 px-5">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="payment-auth-title"
            className="w-full max-w-sm rounded-xl bg-white p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="payment-auth-title"
                  className="text-base font-bold text-[#173c5c]"
                >
                  {isArabic
                    ? `رقم تفويض ${methodLabel(authLine.method, true)}`
                    : `${methodLabel(authLine.method, false)} authorization reference`}
                </h2>
                <p className="mt-1 text-xs leading-5 text-slate-500">
                  {isArabic
                    ? `سيُحفظ هذا الرقم أسفل الفاتورة مع دفعة ${money(authLine.amount)} د.ب.`
                    : `This reference will be saved on the invoice with the ${money(authLine.amount)} BHD payment.`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAuthLineId(null);
                  setAuthValue("");
                }}
                className="grid h-8 w-8 place-items-center rounded-md text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              autoFocus
              value={authValue}
              onChange={event => setAuthValue(event.target.value)}
              onKeyDown={event => {
                if (event.key === "Enter") saveAuthReference();
              }}
              inputMode="numeric"
              placeholder={
                isArabic ? "أدخل رقم التفويض" : "Enter authorization reference"
              }
              className="mt-4 h-11 w-full rounded-md border border-[#9fc5de] bg-sky-50 px-3 text-center font-mono text-base font-semibold text-[#173c5c] outline-none"
            />
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setAuthLineId(null);
                  setAuthValue("");
                }}
                className="h-10 rounded-md border border-slate-200 text-sm font-semibold text-slate-600"
              >
                {isArabic ? "إلغاء" : "Cancel"}
              </button>
              <button
                type="button"
                onClick={saveAuthReference}
                className="h-10 rounded-md bg-[#216596] text-sm font-semibold text-white"
              >
                {isArabic ? "حفظ التفويض" : "Save reference"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {completeSaleMutation.isPending ? (
        <div
          className="fixed inset-0 z-[60] grid place-items-center bg-[#082238]/55 px-5 backdrop-blur-[3px]"
          role="status"
          aria-live="polite"
        >
          <div className="mpos-payment-loading w-full max-w-xs rounded-2xl border border-white/40 bg-white/95 p-6 text-center shadow-2xl">
            <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-gradient-to-br from-[#dff4ff] to-[#e7fff0] text-[#216596]">
              <LoaderCircle
                className="h-9 w-9 animate-spin"
                strokeWidth={2.2}
              />
            </span>
            <p className="mt-4 text-base font-extrabold text-[#173c5c]">
              {isArabic ? "جارٍ تأكيد عملية الدفع" : "Confirming payment"}
            </p>
            <p className="mt-1 text-xs leading-5 text-slate-500">
              {isArabic
                ? "يرجى الانتظار، لا تغلق الشاشة أو تضغط مرة أخرى."
                : "Please wait. Do not close the screen or press again."}
            </p>
            <div className="mx-auto mt-4 h-1.5 w-40 overflow-hidden rounded-full bg-sky-100">
              <span className="mpos-payment-progress block h-full w-1/2 rounded-full bg-gradient-to-r from-[#216596] to-[#6cc48a]" />
            </div>
          </div>
        </div>
      ) : null}
      {successVisible && completedInvoice === null ? (
        <div
          className="fixed inset-0 z-[55] grid place-items-center bg-[#07304b]/45 px-5 backdrop-blur-[3px]"
          role="status"
          aria-live="assertive"
        >
          <div className="mpos-payment-success relative w-full max-w-sm overflow-hidden rounded-3xl border border-white/60 bg-white p-7 text-center shadow-2xl">
            <span className="pointer-events-none absolute -end-8 -top-10 h-28 w-28 rounded-full bg-emerald-100/70" />
            <span className="pointer-events-none absolute -start-8 bottom-0 h-20 w-20 rounded-full bg-sky-100/70" />
            <span className="relative mx-auto grid h-20 w-20 place-items-center rounded-full bg-gradient-to-br from-[#4fbf78] to-[#1d9c68] text-white shadow-[0_12px_28px_rgba(36,167,103,0.32)]">
              <CheckCircle2 className="h-11 w-11" strokeWidth={2.4} />
            </span>
            <Sparkles className="absolute end-10 top-9 h-5 w-5 text-amber-400" />
            <p className="relative mt-5 text-xl font-black text-[#173c5c]">
              {isArabic ? "تمت العملية بنجاح" : "Payment completed"}
            </p>
            <p className="relative mt-2 text-sm text-slate-500">
              {isArabic
                ? "تم حفظ الفاتورة بنجاح، جارٍ تجهيز نموذج فاتورة العميل."
                : "The invoice was saved successfully. Preparing the customer invoice."}
            </p>
            <div className="relative mt-5 rounded-xl bg-gradient-to-r from-sky-50 to-emerald-50 px-4 py-3 text-sm font-bold text-[#216596]">
              {isArabic
                ? `إجمالي العملية: ${money(total)} د.ب`
                : `Transaction total: ${money(total)} BHD`}
            </div>
            {customerId ? <div className="relative mt-3 grid grid-cols-2 gap-2 text-start">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2"><p className="text-[10px] font-semibold text-emerald-700">{isArabic ? "النقاط المكتسبة" : "Earned points"}</p><p className="mt-0.5 font-mono text-lg font-black text-emerald-800">+{successEarnedPoints}</p></div>
              <div className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2"><p className="text-[10px] font-semibold text-sky-700">{isArabic ? "الرصيد الحالي" : "Current balance"}</p><p className="mt-0.5 font-mono text-lg font-black text-sky-800">{successPointsBalance ?? customerRewardsQuery.data?.points ?? 0}</p></div>
            </div> : null}
            {pointsSuccessVisible ? <div className="relative mt-3 animate-in slide-in-from-bottom-2 fade-in rounded-xl border border-emerald-300 bg-emerald-100 px-3 py-2 text-center text-sm font-black text-emerald-800 duration-500" role="status" aria-live="polite">{isArabic ? `تمت إضافة ${successEarnedPoints} نقطة إلى رصيد العميل بنجاح` : `${successEarnedPoints} points were added to the customer balance`}</div> : null}
          </div>
        </div>
      ) : null}
      <PaymentCustomerDialog
        open={customerDialogOpen}
        customers={paymentCustomers}
        initialValue={context?.customerId ? "" : ""}
        onOpenChange={setCustomerDialogOpen}
        onSelected={(customer) => handlePaymentCustomerSelected(customer as PosCustomer)}
      />
      <Dialog open={customerEditOpen} onOpenChange={setCustomerEditOpen}>
        <DialogContent dir={dir} className="max-w-[calc(100%-2rem)] sm:max-w-[390px]">
          <DialogHeader>
            <DialogTitle>{isArabic ? "تعديل بيانات العميل" : "Edit customer details"}</DialogTitle>
            <DialogDescription>{isArabic ? "يمكنك تحديث الاسم والهاتف والمدينة والعنوان دون إلغاء الفاتورة الحالية." : "Update the name, phone, city, and address without cancelling the current invoice."}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <label className="block text-xs font-semibold">{isArabic ? "اسم العميل" : "Customer name"}<input value={customerEditName} onChange={event => setCustomerEditName(event.target.value)} className="mt-1 h-10 w-full rounded-md border px-3" /></label>
            <label className="block text-xs font-semibold">{isArabic ? "رقم الهاتف" : "Phone number"}<input value={customerEditPhone} onChange={event => setCustomerEditPhone(event.target.value)} dir="ltr" className="mt-1 h-10 w-full rounded-md border px-3 text-start" /></label>
            <div className="grid gap-2 sm:grid-cols-2">
              {([["city", customerEditCity, setCustomerEditCity, isArabic ? "المدينة" : "City"], ["area", customerEditArea, setCustomerEditArea, isArabic ? "المنطقة" : "Area"], ["block", customerEditBlock, setCustomerEditBlock, isArabic ? "المجمع" : "Block"], ["road", customerEditRoad, setCustomerEditRoad, isArabic ? "الطريق" : "Road"], ["building", customerEditBuilding, setCustomerEditBuilding, isArabic ? "المبنى" : "Building"], ["flat", customerEditFlat, setCustomerEditFlat, isArabic ? "الشقة" : "Apartment"]] as const).map(([key, value, setter, label]) => <label key={key} className="block text-xs font-semibold">{label}<input value={value} onChange={event => setter(event.target.value)} className="mt-1 h-9 w-full rounded-md border px-2" /></label>)}
            </div>
          </div>
          <DialogFooter><button type="button" onClick={() => setCustomerEditOpen(false)} className="rounded-md border px-4 py-2">{isArabic ? "إلغاء" : "Cancel"}</button><button type="button" disabled={!selectedCustomer || updateCustomerQuickMutation.isPending} onClick={() => { if (selectedCustomer) updateCustomerQuickMutation.mutate({ id: selectedCustomer.id, name: customerEditName.trim(), phone: customerEditPhone.trim(), city: customerEditCity.trim(), area: customerEditArea.trim(), block: customerEditBlock.trim(), road: customerEditRoad.trim(), building: customerEditBuilding.trim(), flat: customerEditFlat.trim() }); }} className="rounded-md bg-[#216596] px-4 py-2 font-bold text-white disabled:opacity-50">{updateCustomerQuickMutation.isPending ? "…" : isArabic ? "حفظ التعديل" : "Save changes"}</button></DialogFooter>
        </DialogContent>
      </Dialog>
      <PdfPreviewDialog
        open={Boolean(completedInvoice)}
        url={completedInvoice?.invoiceUrl ?? null}
        title={isArabic ? "فاتورة العميل" : "Customer invoice"}
        description={
          completedInvoice
            ? isArabic
              ? `الفاتورة ${completedInvoice.invoiceNumber} جاهزة للطباعة أو الإرسال للعميل عبر واتساب.`
              : `Invoice ${completedInvoice.invoiceNumber} is ready to print or send to the customer via WhatsApp.`
            : ""
        }
        loadingLabel={
          isArabic ? "جارٍ تجهيز فاتورة العميل…" : "Preparing customer invoice…"
        }
        displayLoadingLabel={
          isArabic ? "جارٍ عرض الفاتورة…" : "Displaying invoice…"
        }
        printLabel={isArabic ? "طباعة الفاتورة" : "Print invoice"}
        downloadLabel={isArabic ? "تنزيل PDF" : "Download PDF"}
        shareLabel={isArabic ? "إرسال عبر واتساب" : "Send via WhatsApp"}
        directShareLabel={
          isArabic ? "فتح واتساب مباشرة" : "Open WhatsApp directly"
        }
        messagePreviewTitle={
          isArabic ? "معاينة رسالة واتساب" : "WhatsApp message preview"
        }
        messagePreviewEditLabel={
          isArabic ? "نص الرسالة قابل للتعديل" : "Editable message text"
        }
        messagePreviewSaveTemplateLabel={
          isArabic
            ? "حفظ كنص افتراضي للفواتير القادمة"
            : "Save as default for future invoices"
        }
        messagePreviewConfirmLabel={
          isArabic ? "تأكيد وفتح واتساب" : "Confirm and open WhatsApp"
        }
        messagePreviewCancelLabel={isArabic ? "إلغاء" : "Cancel"}
        sharingLabel={isArabic ? "جارٍ الإرسال…" : "Sending…"}
        shareMessage={
          completedInvoice
            ? isArabic
              ? `فاتورة نقطة البيع ${completedInvoice.invoiceNumber}`
              : `POS invoice ${completedInvoice.invoiceNumber}`
            : ""
        }
        whatsappPhone={completedInvoice?.customerPhone ?? null}
        invoiceNumber={completedInvoice?.invoiceNumber ?? null}
        discountSummary={completedInvoice ? {
          totalDiscount: completedInvoice.totalDiscount ?? 0,
          rewardDiscount: completedInvoice.rewardDiscount ?? 0,
          rewardPointsUsed: completedInvoice.rewardPointsUsed ?? 0,
          earnedPoints: completedInvoice.earnedPoints ?? 0,
          pointsBalance: completedInvoice.pointsBalance,
        } : undefined}
        onWhatsAppSend={logInvoiceWhatsAppSend}
        fileName={`${completedInvoice?.invoiceNumber ?? "pos-invoice"}.pdf`}
        closeLabel={isArabic ? "إغلاق" : "Close"}
        continueLabel={isArabic ? "متابعة الفاتورة الأولى" : "Continue this invoice"}
        unavailableLabel={
          isArabic
            ? "تعذر تحميل ملف الفاتورة. يمكنك إغلاق النافذة والمحاولة لاحقاً."
            : "The invoice PDF could not be loaded. Close the dialog and try again later."
        }
        dir={dir}
        onClose={() => {
          setCompletedInvoice(null);
          navigate(saleUrl);
        }}
      />
    </div>
  );
}

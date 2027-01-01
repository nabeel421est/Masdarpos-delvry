import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { MapView } from "@/components/Map";
import ChatDialog from "@/components/ChatDialog";
import { PushToggle } from "@/components/PushToggle";
import { DriverOrderAlarm, DriverPushBanner } from "@/components/DriverOrderAlarm";
import AppLogo from "@/components/AppLogo";
import SiteFooter from "@/components/SiteFooter";
import { BannerCarousel } from "@/components/BannerCarousel";
import { PortalSurface } from "@/components/PortalHero";
import { PushTestButton } from "@/components/PushTestButton";
import { NotificationPrefsCard } from "@/components/NotificationPrefsCard";
import { LocationPicker } from "@/components/LocationPicker";
import { haversineKm, formatDistance } from "@/lib/geo";
import { useLanguage } from "@/contexts/LanguageContext";
import { useDriverAuth } from "@/hooks/useDriverAuth";
import { trpc } from "@/lib/trpc";
import { usePageMeta } from "@/hooks/usePageMeta";
import { playNewOrderTone } from "@/lib/newOrderSound";
import { isPushSupported } from "@/lib/webPush";
import {
  Banknote,
  BellRing,
  Bike,
  CalendarClock,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  CreditCard,
  Languages,
  Loader2,
  LogOut,
  MapPin,
  MapPinOff,
  Megaphone,
  MessageCircle,
  MessageSquare,
  Navigation,
  Package,
  Phone,
  PhoneCall,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  StickyNote,
  Store,
  Truck,
  User,
  Volume2,
  VolumeX,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import "./driver-portal.css";

// تحويل رقم الهاتف إلى صيغة واتساب الدولية (أرقام فقط بدون + أو أصفار بادئة)
// الأرقام المحلية البحرينية (8 خانات) تُسبق بكود البحرين 973 تلقائياً
function toWhatsAppNumber(phone: string): string {
  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  else if (digits.startsWith("0")) digits = digits.slice(1);
  if (digits.length === 8) digits = "973" + digits;
  return digits;
}

// رابط محادثة واتساب مع العميل (مع رسالة مسبقة اختيارية)
function buildWhatsAppUrl(phone: string, message?: string): string {
  const base = `https://wa.me/${toWhatsAppNumber(phone)}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}

// ==================== صوت التنبيه للمندوب ====================
const DRIVER_SOUND_KEY = "driver_notification_sound";

function getDriverSoundPref(): boolean {
  try {
    return localStorage.getItem(DRIVER_SOUND_KEY) !== "off";
  } catch {
    return true;
  }
}

function playDriverAlertSound() {
  // نغمة "طلب جديد" المرفوعة من المالك (تتضمن fallback تلقائياً عند تعذّر التشغيل)
  playNewOrderTone();
}

// نغمة الجرس المولّدة سابقاً — أُبقيت كمرجع احتياطي غير مستخدم افتراضياً
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function playLegacyBellSound() {
  try {
    const AudioCtx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    // نغمة جرس مرتفعة متكررة (3 ضربات جرس): أساسية + توافقية لطابع الجرس المعدني
    const bellStrike = (start: number) => {
      const partials = [
        { freq: 1568, gainPeak: 0.5, dur: 0.55 }, // الأساسية G6
        { freq: 2349, gainPeak: 0.25, dur: 0.4 }, // توافقية D7
        { freq: 3136, gainPeak: 0.12, dur: 0.3 }, // توافقية G7
      ];
      for (const p of partials) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.value = p.freq;
        gain.gain.setValueAtTime(0.001, ctx.currentTime + start);
        gain.gain.exponentialRampToValueAtTime(p.gainPeak, ctx.currentTime + start + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + p.dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + start);
        osc.stop(ctx.currentTime + start + p.dur + 0.05);
      }
    };
    // ثلاث ضربات جرس متتابعة بصوت مرتفع
    bellStrike(0);
    bellStrike(0.45);
    bellStrike(0.9);
    setTimeout(() => ctx.close(), 2000);
  } catch {
    // Web Audio غير متاح
  }
}

type HomeTab = "available" | "current" | "supervision" | "account";

/** عمر الطلب منذ إنشائه: «الآن»، «قبل 5 د»، «قبل 2 س». */
function formatAge(date: Date | string, language: string) {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(date).getTime()) / 60_000));
  const ar = language === "ar";
  if (minutes < 1) return ar ? "الآن" : "Now";
  if (minutes < 60) return ar ? `قبل ${minutes} د` : `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return ar ? `قبل ${hours} س` : `${hours} h ago`;
  return new Date(date).toLocaleDateString(ar ? "ar" : "en", { dateStyle: "short" });
}

export default function DriverPortal() {
  const { token, driver, isAuthenticated, loading, saveSession, clearSession } = useDriverAuth();
  const { t, dir } = useLanguage();
  usePageMeta("driverPortal", "metaDescDriver");
  const signedIn = Boolean(isAuthenticated && token && driver);
  // هوية التطبيق على body لتشمل النوافذ والقوائم المرسومة خارج الصفحة (driver-portal.css)
  useLayoutEffect(() => {
    document.body.dataset.driverApp = signedIn ? "home" : "login";
    return () => { delete document.body.dataset.driverApp; };
  }, [signedIn]);

  if (loading) {
    return (
      <PortalSurface portal="driver" className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </PortalSurface>
    );
  }

  return (
    <PortalSurface portal="driver" dir={dir} className="min-h-screen flex flex-col">
      <div className="flex-1">
        {isAuthenticated && token && driver ? (
          <DriverHome token={token} driverName={driver.name} onLogout={clearSession} driverId={driver.id} />
        ) : (
          <DriverLogin onLogin={saveSession} />
        )}
      </div>
      {/* بعد الدخول يظهر الدعم والتواصل في صفحة «حسابي» */}
      {!signedIn && <SiteFooter />}
    </PortalSurface>
  );
}

// ==================== شاشة تسجيل الدخول ====================
function DriverLogin({ onLogin }: { onLogin: (token: string, info: { id: number; name: string; phone: string; username: string }) => void }) {
  const { t } = useLanguage();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  const loginMutation = trpc.auth.driverLogin.useMutation({
    onSuccess: (data) => {
      onLogin(data.token, data.driver);
      toast.success(`${t("welcomeBack")} ${data.driver.name}`);
    },
    onError: (err) => {
      toast.error(err.message || t("loginFailed"));
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      toast.error(t("fillAllFields"));
      return;
    }
    loginMutation.mutate({ username: username.trim(), password });
  };

  return (
    <div className="portal-auth-shell mx-auto flex min-h-[100dvh] w-full max-w-md flex-col px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-8">
      <div className="flex justify-end">
        <LanguageSwitcher />
      </div>
      <div className="my-auto py-8">
        <AppLogo scope="driver"
          className="h-20 w-20"
          imgClassName="max-w-full max-h-full"
          fallbackIcon={Bike}
          fallbackClassName="h-16 w-16 rounded-2xl bg-primary shadow-none"
          iconClassName="h-8 w-8"
        />
        <h1 className="mt-6 text-[1.75rem] font-bold leading-tight">{t("driverPortal")}</h1>
        <p className="mt-1 text-base text-muted-foreground">{t("appName")}</p>

        <form onSubmit={handleSubmit} className="portal-glass-card mt-8 space-y-4 rounded-2xl p-4">
          <div className="space-y-2">
            <Label htmlFor="username">{t("username")}</Label>
            <Input
              id="username"
              className="h-12"
              placeholder={t("enterUsername")}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              autoCapitalize="none"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">{t("password")}</Label>
            <Input
              id="password"
              type="password"
              className="h-12"
              placeholder={t("enterPassword")}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
            />
          </div>
          <Button type="submit" className="h-12 w-full text-base font-semibold" disabled={loginMutation.isPending}>
            {loginMutation.isPending ? (
              <>
                <Loader2 className="size-5 animate-spin" />
                {t("loggingIn")}
              </>
            ) : (
              t("login")
            )}
          </Button>
        </form>
        <a href="/admin" className="mt-2 flex h-11 items-center justify-center text-sm font-medium text-muted-foreground hover:text-foreground">
          {t("goToAdminLogin")}
        </a>
      </div>
    </div>
  );
}

// ==================== أجزاء العرض المشتركة بين الشاشات ====================
const STATUS_DOT: Record<string, string> = {
  new: "bg-blue-600",
  accepted: "bg-amber-500",
  in_delivery: "bg-primary",
  delivered: "bg-[var(--driver-ok)]",
};

function OrderStatus({ status }: { status: string }) {
  const { t } = useLanguage();
  const labels: Record<string, string> = {
    new: t("statusNew"),
    accepted: t("statusAccepted"),
    in_delivery: t("statusInDelivery"),
    delivered: t("statusDelivered"),
  };
  return (
    <span className="inline-flex h-8 shrink-0 items-center gap-2 rounded-full bg-muted px-3 text-sm font-medium">
      <span className={`h-2 w-2 rounded-full ${STATUS_DOT[status] ?? "bg-muted-foreground"}`} />
      {labels[status] ?? status}
    </span>
  );
}

/** رأس بطاقة الطلب: نوعه ورقمه، ثم حالته أو وقته. */
function OrderHeading({ order, children }: { order: { orderNumber: string; fulfillmentType: string }; children: ReactNode }) {
  const { t } = useLanguage();
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-base font-semibold">{order.fulfillmentType === "pickup" ? t("pickupFromStore") : t("deliverOrder")}</p>
        <p className="text-sm text-muted-foreground"><bdi dir="ltr">#{order.orderNumber}</bdi></p>
      </div>
      {children}
    </div>
  );
}

/** مسار الطلب: من نقطة الاستلام إلى عنوان العميل. */
function OrderRoute({ from, to }: { from: string; to: string }) {
  const { t } = useLanguage();
  return (
    <ol>
      <li className="relative flex gap-3 pb-4">
        <span aria-hidden className="absolute bottom-0 start-[0.6875rem] top-6 w-0.5 bg-border" />
        <span aria-hidden className="grid h-6 w-6 shrink-0 place-items-center"><span className="h-3 w-3 rounded-full border-[3px] border-muted-foreground" /></span>
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">{t("pickupFrom")}</p>
          <p className="break-words text-sm">{from}</p>
        </div>
      </li>
      <li className="flex gap-3">
        <MapPin aria-hidden className="size-6 shrink-0 text-primary" />
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">{t("deliverTo")}</p>
          <p className="break-words text-base font-semibold">{to}</p>
        </div>
      </li>
    </ol>
  );
}

/** الأصناف والملاحظة والمبلغ. المبلغ محفوظ لطلبات المتجر فقط. */
function OrderContents({ order }: { order: { products: string; notes: string | null; grandTotal: string | null; paymentMethod: string | null } }) {
  const { t, language } = useLanguage();
  const payment: Record<string, string> = {
    deferred: t("payDeferred"),
    card: t("payCard"),
    benefit: t("payBenefit"),
    cash: t("payCash"),
  };
  return (
    <div className="rounded-xl bg-background p-4">
      <p className="whitespace-pre-line break-words text-sm">{order.products}</p>
      {order.notes && (
        <p className="mt-3 flex items-start gap-2 border-t pt-3 text-sm font-medium">
          <StickyNote aria-label={language === "ar" ? "ملاحظة" : "Note"} className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <span className="min-w-0 break-words">{order.notes}</span>
        </p>
      )}
      {order.grandTotal != null && (
        <div className="mt-3 flex items-baseline justify-between gap-3 border-t pt-3">
          <span className="text-sm text-muted-foreground">
            {t("total")}
            {order.paymentMethod ? ` · ${payment[order.paymentMethod] ?? order.paymentMethod}` : ""}
          </span>
          <span className="text-xl font-bold"><bdi>{Number(order.grandTotal).toFixed(3)}</bdi> <span className="text-sm font-medium">{t("currencyBHD")}</span></span>
        </div>
      )}
    </div>
  );
}

function EmptyState({ icon: Icon, title, hint }: { icon: LucideIcon; title: string; hint?: string }) {
  return (
    <div className="flex flex-col items-center px-4 py-12 text-center">
      <span className="grid h-16 w-16 place-items-center rounded-full bg-muted text-muted-foreground"><Icon className="size-7" /></span>
      <p className="mt-4 text-base font-semibold">{title}</p>
      {hint && <p className="mt-1 max-w-72 text-sm text-muted-foreground">{hint}</p>}
    </div>
  );
}

function Loading() {
  return (
    <div className="flex justify-center py-12">
      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
    </div>
  );
}

/** سطر في صفحة «حسابي». */
function SettingRow({ icon: Icon, label, hint, children, onClick }: { icon: LucideIcon; label: string; hint?: string; children?: ReactNode; onClick?: () => void }) {
  const content = (
    <>
      <Icon className="size-5 shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1">
        <span className="block text-base font-medium">{label}</span>
        {hint && <span className="block text-sm text-muted-foreground">{hint}</span>}
      </span>
      {children}
    </>
  );
  const className = "flex min-h-16 w-full items-center gap-3 px-4 py-3 text-start";
  return onClick ? (
    <button type="button" onClick={onClick} className={`${className} transition-colors active:bg-muted`}>{content}</button>
  ) : (
    <div className={className}>{content}</div>
  );
}

/** أيقونات ثابتة لعلامتي الخريطة (مسارات Lucide: house وbike). */
const PIN_ICONS = {
  customer: '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  driver: '<circle cx="18.5" cy="17.5" r="3.5"/><circle cx="5.5" cy="17.5" r="3.5"/><circle cx="15" cy="5" r="1"/><path d="M12 17.5V14l-3-3 4-3 2 3h2"/>',
};

function createPin(kind: keyof typeof PIN_ICONS) {
  const pin = document.createElement("div");
  pin.className = `driver-pin driver-pin--${kind}`;
  pin.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${PIN_ICONS[kind]}</svg>`;
  return pin;
}

const CARD = "rounded-2xl border bg-card p-4";
const CONTACT = "flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl bg-muted px-1 py-2 text-center text-xs font-medium transition-colors active:bg-border";
const PRIMARY = "h-14 w-full rounded-xl text-base font-semibold";
const TAB = "relative h-16 flex-col gap-1 rounded-none border-0 px-1 py-0 text-xs font-medium text-muted-foreground data-[state=active]:bg-transparent data-[state=active]:text-primary data-[state=active]:shadow-none";

// ==================== الشاشة الرئيسية بعد الدخول ====================
function DriverHome({ token, driverName, driverId, onLogout }: { token: string; driverName: string; driverId: number; onLogout: () => void }) {
  const { t, language, dir } = useLanguage();
  const utils = trpc.useUtils();
  // مشاركة الموقع مفعّلة تلقائياً عند الدخول (يُطلب إذن المتصفح مرة واحدة أول مرة ثم يُحفظ)
  const [gpsOn, setGpsOn] = useState(true);
  const watchIdRef = useRef<number | null>(null);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(getDriverSoundPref);
  const knownOrderIdsRef = useRef<Set<number> | null>(null);
  // نافذة رقم الفاتورة (بدء التوصيل) ونافذة طريقة الدفع (تم التسليم)
  const [invoiceDialogOpen, setInvoiceDialogOpen] = useState(false);
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<string>("");
  // حوار تفضيلات الإشعارات
  const [notifPrefsOpen, setNotifPrefsOpen] = useState(false);
  // آخر موقع معروف للمندوب لعرض المسافة على الخريطة
  const [myPos, setMyPos] = useState<{ lat: number; lng: number } | null>(null);
  const driverMarkerRef = useRef<google.maps.marker.AdvancedMarkerElement | null>(null);
  const customerMarkerRef = useRef<google.maps.marker.AdvancedMarkerElement | null>(null);
  const mapRef = useRef<google.maps.Map | null>(null);
  // يتغير مع كل خريطة جديدة، فتُرسم العلامات عليها
  const [mapVersion, setMapVersion] = useState(0);

  const logoutMutation = trpc.auth.driverLogout.useMutation();

  // حالة توفر المندوب (متاح / غير متاح)
  const { data: myProfile } = trpc.drivers.myProfile.useQuery({ token }, { refetchInterval: 30000 });
  const toggleAvailabilityMutation = trpc.drivers.toggleAvailability.useMutation({
    onSuccess: (data) => {
      toast.success(data.isAvailable ? t("nowAvailable") : t("nowUnavailable"));
      utils.drivers.myProfile.invalidate();
      utils.orders.available.invalidate();
    },
    onError: (err) => toast.error(err.message),
  });
  const isAvailable = myProfile?.isAvailable ?? true;

  // بيانات المحل (عنوان + موقع) لعرضها للمندوب
  const { data: mainStoreInfo } = trpc.settings.storeInfo.useQuery(undefined, {
    staleTime: 5 * 60 * 1000,
  });
  // قائمة الفروع: إذا كان المندوب مرتبطاً بفرع تُعرض بيانات فرعه، وإلا الفرع الرئيسي
  const { data: branchesList } = trpc.branches.list.useQuery(undefined, {
    staleTime: 5 * 60 * 1000,
  });
  const storeInfo = useMemo(() => {
    if (myProfile?.branchId && branchesList) {
      const myBranch = branchesList.find((b) => b.id === myProfile.branchId);
      if (myBranch) {
        return {
          name: myBranch.name,
          address: myBranch.address,
          lat: myBranch.lat != null ? Number(myBranch.lat) : null,
          lng: myBranch.lng != null ? Number(myBranch.lng) : null,
        };
      }
    }
    return mainStoreInfo ?? null;
  }, [myProfile?.branchId, branchesList, mainStoreInfo]);
  const [storeOpen, setStoreOpen] = useState(false);
  const [tab, setTab] = useState<HomeTab>("available");

  // الطلبات النشطة الحالية (حتى 10 طلبات متزامنة)
  const { data: myOrders, isLoading: myOrderLoading } = trpc.orders.myActiveOrders.useQuery(
    { token },
    { refetchInterval: 5000 }
  );
  // من فتح التطبيق وعنده طلب نشط يبدأ بشاشة طلبه
  const openedRef = useRef(false);
  useEffect(() => {
    if (!myOrders || openedRef.current) return;
    openedRef.current = true;
    if (myOrders.length > 0) setTab((current) => (current === "available" ? "current" : current));
  }, [myOrders]);
  // الطلب المستهدف بنافذتي الفاتورة/الدفع
  const [actionOrderId, setActionOrderId] = useState<number | null>(null);
  // الطلب الذي تُعرض خريطته حالياً
  const [mapOrderId, setMapOrderId] = useState<number | null>(null);
  const myOrder = myOrders && myOrders.length > 0
    ? (myOrders.find((o) => o.id === mapOrderId) ?? myOrders[0])
    : null;
  const actionOrder = myOrders?.find((o) => o.id === actionOrderId) ?? null;

  // الطلبات المتاحة (تحديث تلقائي كل 8 ثوانٍ)
  const { data: availableOrders, isLoading: availableLoading } = trpc.orders.available.useQuery(
    { token },
    { refetchInterval: 5000 }
  );

  const updateLocationMutation = trpc.drivers.updateLocation.useMutation();

  // ==== الإشراف: يظهر تبويب إضافي إذا كان المندوب مشرفاً ====
  const { data: supervisorMe } = trpc.supervisor.me.useQuery({ token }, { staleTime: 60 * 1000 });
  const isSupervisor = !!supervisorMe?.isSupervisor;
  const { data: supActiveOrders, isLoading: supOrdersLoading, refetch: refetchSupOrders } =
    trpc.supervisor.activeOrders.useQuery({ token }, { enabled: isSupervisor, refetchInterval: 10000 });
  const { data: supDrivers } = trpc.supervisor.availableDrivers.useQuery(
    { token },
    { enabled: isSupervisor, refetchInterval: 30000 }
  );
  const supAssignMutation = trpc.supervisor.assignOrder.useMutation({
    onSuccess: () => {
      toast.success(t("supAssignSuccess"));
      refetchSupOrders();
    },
    onError: (e) => toast.error(e.message),
  });
  const supInstructionMutation = trpc.supervisor.sendInstruction.useMutation({
    onSuccess: () => {
      toast.success(t("supInstructionSent"));
      setSupInstructionOpen(false);
      setSupInstructionText("");
      utils.notifications.supervisorInstructionsLog.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });
  // نافذة إرسال تعليمات لمندوب
  const [supInstructionOpen, setSupInstructionOpen] = useState(false);
  const [supInstructionDriverId, setSupInstructionDriverId] = useState<string>("");
  const [supInstructionText, setSupInstructionText] = useState("");
  // سجل تعليمات المشرف مع حالة القراءة وردود المناديب
  const { data: supInstructionsLog } = trpc.notifications.supervisorInstructionsLog.useQuery(
    { token },
    { enabled: isSupervisor, refetchInterval: 10000 }
  );
  // ==== محادثة المشرف مع مناديبه (تبويب الإشراف) ====
  const [supChatTarget, setSupChatTarget] = useState<{ id: number; name: string } | null>(null);
  const [supChatInput, setSupChatInput] = useState("");
  const { data: supChatMessages, isLoading: supChatLoading } =
    trpc.chat.supervisorMessages.useQuery(
      { token, driverId: supChatTarget?.id ?? 0, markRead: true },
      { enabled: isSupervisor && !!supChatTarget, refetchInterval: 4000 }
    );
  const supChatSendMutation = trpc.chat.supervisorSend.useMutation({
    onSuccess: () => {
      setSupChatInput("");
      utils.chat.supervisorMessages.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });

  // ==== استقبال التعليمات من الإدارة والمشرفين (نافذة منبثقة + تسجيل القراءة) ====
  const { data: myNotifications } = trpc.notifications.listForDriver.useQuery(
    { token },
    { enabled: !!token, refetchInterval: 7000, refetchIntervalInBackground: true }
  );
  const [instructionQueue, setInstructionQueue] = useState<
    Array<{ id: number; title: string; body: string; createdAt: Date }>
  >([]);
  const seenInstructionIdsRef = useRef<Set<number> | null>(null);
  useEffect(() => {
    if (!myNotifications) return;
    const unreadInstructions = myNotifications.filter(
      (n) => n.title.startsWith("تعليمات") && !n.isRead
    );
    const firstLoad = seenInstructionIdsRef.current === null;
    if (firstLoad) seenInstructionIdsRef.current = new Set();
    const fresh = unreadInstructions.filter((n) => !seenInstructionIdsRef.current!.has(n.id));
    for (const n of myNotifications) seenInstructionIdsRef.current!.add(n.id);
    if (fresh.length > 0) {
      setInstructionQueue((q) => {
        const existing = new Set(q.map((i) => i.id));
        const additions = fresh
          .filter((n) => !existing.has(n.id))
          .map((n) => ({ id: n.id, title: n.title, body: n.body, createdAt: n.createdAt }));
        return additions.length > 0 ? [...q, ...additions] : q;
      });
      if (getDriverSoundPref()) playDriverAlertSound();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myNotifications]);
  const markReadMutation = trpc.notifications.driverMarkRead.useMutation({
    onSuccess: () => utils.notifications.listForDriver.invalidate(),
    onError: (e) => toast.error(e.message),
  });
  const [instructionReply, setInstructionReply] = useState("");
  const replyMutation = trpc.notifications.replyToNotification.useMutation({
    onSuccess: () => {
      utils.notifications.listForDriver.invalidate();
      toast.success(t("driverReplySent"));
    },
    onError: (e) => toast.error(e.message),
  });
  const acknowledgeInstruction = (id: number) => {
    const replyText = instructionReply.trim();
    if (replyText) {
      replyMutation.mutate({ token, id, reply: replyText });
    } else {
      markReadMutation.mutate({ token, id });
    }
    setInstructionReply("");
    setInstructionQueue((q) => q.filter((i) => i.id !== id));
  };
  const currentInstruction = instructionQueue[0] ?? null;

  // ==== المحادثة المستمرة مع الإدارة والمشرف ====
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState("");
  const { data: chatMessages, isLoading: chatLoading } = trpc.chat.driverMessages.useQuery(
    { token, markRead: chatOpen },
    { enabled: !!token, refetchInterval: chatOpen ? 4000 : 8000, refetchIntervalInBackground: true }
  );
  const chatSendMutation = trpc.chat.driverSend.useMutation({
    onSuccess: () => {
      setChatInput("");
      utils.chat.driverMessages.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });
  // عدد غير المقروء + فتح تلقائي للنافذة عند وصول رسالة جديدة من الإدارة/المشرف
  const chatUnread = useMemo(
    () =>
      (chatMessages ?? []).filter((m) => m.senderType !== "driver" && !m.isRead).length,
    [chatMessages]
  );
  const lastStaffMsgIdRef = useRef<number | null>(null);
  useEffect(() => {
    if (!chatMessages || chatMessages.length === 0) return;
    const staffMsgs = chatMessages.filter((m) => m.senderType !== "driver");
    const lastStaff = staffMsgs[staffMsgs.length - 1];
    if (!lastStaff) return;
    if (lastStaffMsgIdRef.current === null) {
      // أول تحميل: حفظ المرجع فقط — لكن إن وُجدت رسائل غير مقروءة نفتح النافذة
      lastStaffMsgIdRef.current = lastStaff.id;
      if (!lastStaff.isRead && !chatOpen) {
        setChatOpen(true);
        if (getDriverSoundPref()) playDriverAlertSound();
      }
      return;
    }
    if (lastStaff.id !== lastStaffMsgIdRef.current) {
      lastStaffMsgIdRef.current = lastStaff.id;
      if (getDriverSoundPref()) playDriverAlertSound();
      toast.info(t("chatNewMessageFrom"), {
        description: `${lastStaff.senderName ?? ""}: ${lastStaff.body.slice(0, 60)}`,
        duration: 8000,
      });
      if (!chatOpen) setChatOpen(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatMessages]);

  // تنبيه صوتي + toast عند ظهور طلب جديد متاح
  useEffect(() => {
    if (!availableOrders) return;
    const currentIds = new Set(availableOrders.map((o) => o.id));
    if (knownOrderIdsRef.current === null) {
      // أول تحميل: حفظ المرجع فقط بدون تنبيه
      knownOrderIdsRef.current = currentIds;
      return;
    }
    // طلبات التوصيل لها شاشة تنبيه كاملة (DriverOrderAlarm)
    const newOrders = availableOrders.filter((o) => o.fulfillmentType !== "delivery" && !knownOrderIdsRef.current!.has(o.id));
    if (newOrders.length > 0) {
      if (getDriverSoundPref()) playDriverAlertSound();
      for (const o of newOrders.slice(0, 3)) {
        toast.info(t("newOrderAvailable"), {
          description: `${o.orderNumber} — ${o.products}`,
          duration: 8000,
        });
      }
    }
    knownOrderIdsRef.current = currentIds;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [availableOrders]);

  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    try {
      localStorage.setItem(DRIVER_SOUND_KEY, next ? "on" : "off");
    } catch {
      /* ignore */
    }
    if (next) playDriverAlertSound();
    toast.success(next ? t("soundOn") : t("soundOff"));
  };

  // مشاركة الموقع الجغرافي أثناء وجود طلب قيد التوصيل
  useEffect(() => {
    if (!gpsOn) {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      return;
    }
    if (!("geolocation" in navigator)) {
      toast.error(t("locationError"));
      setGpsOn(false);
      return;
    }
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        try {
          localStorage.setItem("driver_gps_granted", "1");
        } catch {
          /* ignore */
        }
        setMyPos({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        updateLocationMutation.mutate({ token, lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      (err) => {
        // يُطلب الإذن مرة واحدة عند أول دخول؛ إذا رفض المستخدم نوقف المحاولة، وإلا نبقيها فعّالة
        if (err.code === err.PERMISSION_DENIED) {
          toast.error(t("locationError"));
          try {
            localStorage.removeItem("driver_gps_granted");
          } catch {
            /* ignore */
          }
          setGpsOn(false);
        }
      },
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 15000 }
    );
    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gpsOn, token]);

  const acceptMutation = trpc.orders.driverAccept.useMutation({
    onSuccess: () => {
      toast.success(t("orderAcceptedByYou"));
      utils.orders.myActiveOrders.invalidate();
      utils.orders.available.invalidate();
    },
    onError: (err) => {
      toast.error(err.message === "لديك طلب نشط بالفعل" ? t("youHaveActiveOrder") : err.message);
      utils.orders.available.invalidate();
    },
  });

  const updateStatusMutation = trpc.orders.updateStatus.useMutation({
    onSuccess: (_data, vars) => {
      toast.success(vars.status === "in_delivery" ? t("deliveryStarted") : t("orderDelivered"));
      utils.orders.myActiveOrders.invalidate();
      if (vars.status === "in_delivery") {
        setInvoiceDialogOpen(false);
        setInvoiceNumber("");
        setGpsOn(true);
      }
      if (vars.status === "delivered") {
        setPaymentDialogOpen(false);
        setPaymentMethod("");
        // لا نوقف مشاركة الموقع إذا بقيت طلبات قيد التوصيل
      }
      setActionOrderId(null);
    },
    onError: (err) => toast.error(err.message),
  });

  const handleStartDelivery = () => {
    if (!invoiceNumber.trim()) {
      toast.error(t("invoiceRequired"));
      return;
    }
    if (!actionOrder) return;
    updateStatusMutation.mutate({
      token,
      orderId: actionOrder.id,
      status: "in_delivery",
      invoiceNumber: invoiceNumber.trim(),
    });
  };

  /** بدء التوصيل لطلب متجر: رقم الفاتورة = رقم الطلب تلقائياً بدون نافذة */
  const startDeliveryForStoreOrder = (order: { id: number; orderNumber: string }) => {
    updateStatusMutation.mutate({
      token,
      orderId: order.id,
      status: "in_delivery",
      invoiceNumber: order.orderNumber,
    });
  };

  /** تأكيد التسليم لطلب متجر: بدون نافذة اختيار طريقة الدفع (الخادم يستخدم دفع العميل) */
  const confirmDeliveredForStoreOrder = (orderId: number) => {
    updateStatusMutation.mutate({ token, orderId, status: "delivered" });
  };

  const handleConfirmDelivered = () => {
    if (!paymentMethod) {
      toast.error(t("paymentRequired"));
      return;
    }
    if (!actionOrder) return;
    updateStatusMutation.mutate({
      token,
      orderId: actionOrder.id,
      status: "delivered",
      paymentMethod: paymentMethod as "deferred" | "card" | "benefit" | "cash",
    });
  };

  // تحديث markers خريطة العميل/المندوب عند تغير المواقع
  const customerPos =
    myOrder && myOrder.customerLat != null && myOrder.customerLng != null
      ? { lat: Number(myOrder.customerLat), lng: Number(myOrder.customerLng) }
      : null;
  const distanceKm =
    customerPos && myPos
      ? haversineKm(myPos.lat, myPos.lng, customerPos.lat, customerPos.lng)
      : null;

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !window.google?.maps?.marker) return;
    if (customerPos) {
      if (customerMarkerRef.current) {
        customerMarkerRef.current.position = customerPos;
      } else {
        customerMarkerRef.current = new google.maps.marker.AdvancedMarkerElement({
          map,
          position: customerPos,
          content: createPin("customer"),
          title: myOrder?.customerName ?? "",
        });
      }
    }
    if (myPos) {
      if (driverMarkerRef.current) {
        driverMarkerRef.current.position = myPos;
      } else {
        driverMarkerRef.current = new google.maps.marker.AdvancedMarkerElement({
          map,
          position: myPos,
          content: createPin("driver"),
          title: driverName,
        });
      }
      if (customerPos) {
        const bounds = new google.maps.LatLngBounds();
        bounds.extend(myPos);
        bounds.extend(customerPos);
        map.fitBounds(bounds, 60);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customerPos?.lat, customerPos?.lng, myPos?.lat, myPos?.lng, mapVersion]);

  const handleLogout = () => {
    logoutMutation.mutate({ token, driverId });
    setGpsOn(false);
    onLogout();
  };

  const tr = (ar: string, en: string) => (language === "ar" ? ar : en);
  const waitingCount = availableOrders?.length ?? 0;
  const activeCount = myOrders?.length ?? 0;
  const otherDrivers = (supDrivers ?? []).filter((d) => d.id !== driverId);
  const formatTime = (date: Date | string) =>
    new Date(date).toLocaleString(language === "ar" ? "ar" : "en", { dateStyle: "short", timeStyle: "short" });
  const tabs: Array<{ value: HomeTab; icon: LucideIcon; label: string; count: number }> = [
    { value: "available", icon: Package, label: t("availableOrders"), count: waitingCount },
    { value: "current", icon: Truck, label: t("myOrder"), count: activeCount },
    ...(isSupervisor
      ? [{ value: "supervision" as const, icon: ShieldCheck, label: t("supervisionTab"), count: supActiveOrders?.length ?? 0 }]
      : []),
    { value: "account", icon: User, label: tr("حسابي", "Account"), count: 0 },
  ];

  return (
    <div className="min-h-screen pb-[calc(5rem+env(safe-area-inset-bottom))]">
      <header className="sticky top-0 z-10 border-b bg-background pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-16 max-w-2xl items-center justify-between gap-3 px-4">
          <button type="button" className="flex min-w-0 items-center gap-3 text-start" onClick={() => setTab("account")}>
            <AppLogo scope="driver"
              className="h-10 w-10 shrink-0 overflow-hidden rounded-xl border bg-card"
              imgClassName="max-w-full max-h-full"
              fallbackIcon={Bike}
              fallbackClassName="h-10 w-10 shrink-0 rounded-xl bg-primary shadow-none"
              iconClassName="size-5"
            />
            <span className="min-w-0">
              <span className="block truncate text-base font-semibold leading-snug">{driverName}</span>
              <span className="block text-xs text-muted-foreground">{t("driverPortal")}</span>
            </span>
          </button>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              className="grid h-11 w-11 place-items-center rounded-full border bg-card transition-colors active:bg-muted"
              onClick={toggleSound}
              aria-pressed={soundEnabled}
              aria-label={soundEnabled ? t("soundOn") : t("soundOff")}
            >
              {soundEnabled ? <Volume2 className="size-5" /> : <VolumeX className="size-5 text-destructive" />}
            </button>
            <button
              type="button"
              className="relative grid h-11 w-11 place-items-center rounded-full border bg-card transition-colors active:bg-muted"
              onClick={() => setChatOpen(true)}
              aria-label={t("driverChatTitle")}
            >
              <MessageSquare className="size-5" />
              {chatUnread > 0 && (
                <span className="absolute -end-1 -top-1 h-5 min-w-5 rounded-full bg-primary px-1 text-center text-xs font-semibold leading-5 text-primary-foreground">{chatUnread}</span>
              )}
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-2xl px-4 pt-4">
        <DriverPushBanner token={token} warningOnly={tab !== "available"} />
        <DriverOrderAlarm
          orders={availableOrders ?? []}
          soundOn={soundEnabled}
          accepting={acceptMutation.isPending}
          canAccept={activeCount < 10}
          onAccept={(orderId) => acceptMutation.mutate({ token, orderId })}
        />

        <Tabs dir={dir} value={tab} onValueChange={(value) => { setTab(value as HomeTab); window.scrollTo(0, 0); }} className="w-full gap-0">
          {/* ==================== الطلبات المتاحة ==================== */}
          <TabsContent value="available" className="space-y-6">
            <section className="flex items-center justify-between gap-4 rounded-2xl bg-foreground p-4 text-background">
              <label htmlFor="driver-availability" className="min-w-0 flex-1">
                <span className="flex items-center gap-2 text-xl font-bold">
                  <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${isAvailable ? "bg-green-400" : "bg-stone-500"}`} />
                  {isAvailable ? tr("تستقبل الطلبات", "Receiving orders") : t("unavailableStatus")}
                </span>
                <span className="mt-1 block text-sm text-stone-300">
                  {isAvailable
                    ? tr("القائمة تتحدث تلقائياً كل 5 ثوانٍ", "The list refreshes every 5 seconds")
                    : tr("فعّل التوفر لترى الطلبات الجديدة", "Turn this on to see new orders")}
                </span>
              </label>
              <Switch
                id="driver-availability"
                checked={isAvailable}
                disabled={toggleAvailabilityMutation.isPending}
                onCheckedChange={() => toggleAvailabilityMutation.mutate({ token })}
              />
            </section>

            <section>
              <h1 className="text-xl font-bold">{t("availableOrders")}</h1>
              {availableLoading ? (
                <Loading />
              ) : waitingCount === 0 ? (
                <EmptyState
                  icon={Package}
                  title={t("noAvailableOrders")}
                  hint={isAvailable ? tr("يرنّ التطبيق عند وصول طلب توصيل جديد", "The app rings when a new delivery order arrives") : undefined}
                />
              ) : (
                <div className="mt-3 space-y-4">
                  {availableOrders!.map((order) => (
                    <article key={order.id} className={`${CARD} space-y-4`}>
                      <OrderHeading order={order}>
                        <time className="shrink-0 pt-0.5 text-sm text-muted-foreground" dateTime={new Date(order.createdAt).toISOString()}>{formatAge(order.createdAt, language)}</time>
                      </OrderHeading>
                      <OrderRoute from={order.pickupAddress} to={order.deliveryAddress} />
                      <OrderContents order={order} />
                      <Button
                        className={PRIMARY}
                        disabled={acceptMutation.isPending || activeCount >= 10}
                        onClick={() => acceptMutation.mutate({ token, orderId: order.id })}
                      >
                        {acceptMutation.isPending ? <Loader2 className="size-5 animate-spin" /> : t("acceptThisOrder")}
                      </Button>
                    </article>
                  ))}
                </div>
              )}
            </section>

            {/* بنر سلايد متحرك — يُدار من إعدادات الإدارة */}
            <BannerCarousel audience="driver" />

            {storeInfo && storeInfo.address && (
              <section className="rounded-2xl border bg-card">
                <button
                  type="button"
                  className="flex w-full items-center gap-3 p-4 text-start"
                  aria-expanded={storeOpen}
                  onClick={() => setStoreOpen((v) => !v)}
                >
                  <Store className="size-5 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-base font-semibold">{storeInfo.name ? storeInfo.name : t("storeInfo")}</span>
                    <span className="block text-sm text-muted-foreground">{storeInfo.address}</span>
                  </span>
                  <ChevronDown className={`size-5 shrink-0 text-muted-foreground transition-transform ${storeOpen ? "rotate-180" : ""}`} />
                </button>
                {storeOpen && storeInfo.lat != null && storeInfo.lng != null && (
                  <div className="space-y-3 px-4 pb-4">
                    <LocationPicker value={{ lat: storeInfo.lat, lng: storeInfo.lng }} onChange={() => {}} readOnly />
                    <Button asChild variant="secondary" className="h-12 w-full rounded-xl text-base">
                      <a href={`https://www.google.com/maps/dir/?api=1&destination=${storeInfo.lat},${storeInfo.lng}`} target="_blank" rel="noreferrer">
                        <Navigation className="size-5" />
                        {t("openInMaps")}
                      </a>
                    </Button>
                  </div>
                )}
              </section>
            )}
          </TabsContent>

          {/* ==================== طلبي الحالي ==================== */}
          <TabsContent value="current">
            <div className="flex items-baseline justify-between gap-3">
              <h1 className="text-xl font-bold">{t("myOrder")}</h1>
              {activeCount > 1 && (
                <p className="text-sm text-muted-foreground">{tr(`${activeCount} من 10 طلبات`, `${activeCount} of 10 orders`)}</p>
              )}
            </div>
            {myOrderLoading ? (
              <Loading />
            ) : !myOrders || activeCount === 0 ? (
              <EmptyState icon={Truck} title={t("noActiveOrder")} hint={tr("الطلب الذي تقبله يظهر هنا", "Orders you accept appear here")} />
            ) : (
              <div className="mt-3 space-y-4">
                {myOrders.map((order) => {
                  const orderCustomerPos =
                    order.customerLat != null && order.customerLng != null
                      ? { lat: Number(order.customerLat), lng: Number(order.customerLng) }
                      : null;
                  const isMapOrder = myOrder?.id === order.id;
                  return (
                    <article key={order.id} className={`${CARD} space-y-4`}>
                      <OrderHeading order={order}>
                        <OrderStatus status={order.status} />
                      </OrderHeading>
                      <OrderRoute from={order.pickupAddress} to={order.deliveryAddress} />

                      <div className="border-t pt-4">
                        <p className="text-xs text-muted-foreground">{tr("العميل", "Customer")}</p>
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                          <p className="min-w-0 break-words text-base font-semibold">{order.customerName}</p>
                          {order.customerPhone && <p dir="ltr" className="text-sm text-muted-foreground">{order.customerPhone}</p>}
                        </div>
                        {order.customerPhone && (
                          <div className="mt-3 grid grid-cols-3 gap-2">
                            <a href={`tel:${order.customerPhone}`} className={CONTACT}>
                              <Phone className="size-5" />
                              {t("callCustomer")}
                            </a>
                            <a href={buildWhatsAppUrl(order.customerPhone)} target="_blank" rel="noopener noreferrer" className={CONTACT}>
                              <PhoneCall className="size-5 text-[var(--driver-ok)]" />
                              {t("whatsappCallCustomer")}
                            </a>
                            <a
                              href={buildWhatsAppUrl(
                                order.customerPhone,
                                t("whatsappPrefillCustomer").replace("{orderNumber}", order.orderNumber)
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={CONTACT}
                            >
                              <MessageCircle className="size-5 text-[var(--driver-ok)]" />
                              {t("whatsappMessageCustomer")}
                            </a>
                          </div>
                        )}
                      </div>

                      <OrderContents order={order} />

                      {/* خريطة موقع العميل والمندوب مع المسافة */}
                      {orderCustomerPos && isMapOrder ? (
                        <div className="space-y-3">
                          <div className="flex items-baseline justify-between gap-3">
                            <p className="text-base font-semibold">{t("customerLocation")}</p>
                            {distanceKm != null && (
                              <p className="text-sm text-muted-foreground">
                                {tr("يبعد", "Away")} <bdi className="font-semibold text-foreground">{formatDistance(distanceKm, language === "ar" ? "ar" : "en")}</bdi>
                              </p>
                            )}
                          </div>
                          <MapView
                            className="h-56 overflow-hidden rounded-xl border"
                            initialCenter={orderCustomerPos}
                            initialZoom={14}
                            onMapReady={(map) => {
                              mapRef.current = map;
                              customerMarkerRef.current = null;
                              driverMarkerRef.current = null;
                              setMapVersion((version) => version + 1);
                            }}
                          />
                          {order.customerAddress && <p className="text-sm text-muted-foreground">{order.customerAddress}</p>}
                          <Button asChild variant="secondary" className="h-12 w-full rounded-xl text-base">
                            <a
                              href={`https://www.google.com/maps/dir/?api=1&destination=${orderCustomerPos.lat},${orderCustomerPos.lng}`}
                              target="_blank"
                              rel="noreferrer"
                            >
                              <Navigation className="size-5" />
                              {t("openInMaps")}
                            </a>
                          </Button>
                        </div>
                      ) : orderCustomerPos ? (
                        <Button variant="secondary" className="h-12 w-full rounded-xl text-base" onClick={() => setMapOrderId(order.id)}>
                          <MapPin className="size-5" />
                          {tr("عرض الخريطة لهذا الطلب", "Show map for this order")}
                        </Button>
                      ) : (
                        <p className="flex items-center gap-2 text-sm text-muted-foreground">
                          <MapPinOff className="h-4 w-4 shrink-0" />
                          {tr("العميل لم يحدد موقعه على الخريطة", "The customer has no location on the map")}
                        </p>
                      )}

                      {/* أزرار تحديث الحالة */}
                      {order.status === "accepted" && (
                        <Button
                          className={PRIMARY}
                          disabled={updateStatusMutation.isPending}
                          onClick={() => {
                            setActionOrderId(order.id);
                            // طلبات المتجر: رقم الفاتورة يُعبأ تلقائياً برقم الطلب بدون نافذة
                            if (order.storeItems) {
                              startDeliveryForStoreOrder({ id: order.id, orderNumber: order.orderNumber });
                            } else {
                              setInvoiceDialogOpen(true);
                            }
                          }}
                        >
                          <Truck className="size-5" />
                          {t("startDelivery")}
                        </Button>
                      )}
                      {order.status === "in_delivery" && (
                        <Button
                          className={`${PRIMARY} bg-[var(--driver-ok)] hover:bg-green-800`}
                          disabled={updateStatusMutation.isPending}
                          onClick={() => {
                            setActionOrderId(order.id);
                            // طلبات المتجر: تأكيد التسليم مباشرة بدون اختيار طريقة الدفع
                            if (order.storeItems) {
                              confirmDeliveredForStoreOrder(order.id);
                            } else {
                              setPaymentDialogOpen(true);
                            }
                          }}
                        >
                          <CheckCircle2 className="size-5" />
                          {t("markDelivered")}
                        </Button>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </TabsContent>

          {/* ==================== الإشراف (للمشرف فقط) ==================== */}
          {isSupervisor && (
            <TabsContent value="supervision" className="space-y-6">
              <section>
                <div className="flex items-center justify-between gap-3">
                  <h1 className="text-xl font-bold">{t("supActiveOrdersTitle")}</h1>
                  <Button variant="ghost" className="h-11 w-11" onClick={() => refetchSupOrders()} aria-label={tr("تحديث", "Refresh")}>
                    <RefreshCw className="size-5" />
                  </Button>
                </div>
                {supOrdersLoading ? (
                  <Loading />
                ) : !supActiveOrders || supActiveOrders.length === 0 ? (
                  <EmptyState icon={Package} title={t("supNoActiveOrders")} />
                ) : (
                  <div className="mt-3 space-y-4">
                    {supActiveOrders.map((order) => (
                      <article key={order.id} className={`${CARD} space-y-4`}>
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="break-words text-base font-semibold">{order.customerName}</p>
                            <p className="text-sm text-muted-foreground">
                              <bdi dir="ltr">#{order.orderNumber}</bdi>
                              {order.customerPhone && <> · <bdi dir="ltr">{order.customerPhone}</bdi></>}
                            </p>
                          </div>
                          <OrderStatus status={order.status} />
                        </div>
                        <p className="flex items-center gap-2 text-sm">
                          <Bike className="size-5 shrink-0 text-muted-foreground" />
                          <span className="text-muted-foreground">{t("supCurrentDriver")}</span>
                          <span className="font-semibold">{order.driverName ?? t("supNoDriver")}</span>
                        </p>
                        <Select
                          dir={dir}
                          value=""
                          onValueChange={(v) => supAssignMutation.mutate({ token, orderId: order.id, driverId: Number(v) })}
                        >
                          <SelectTrigger className="w-full rounded-xl text-base data-[size=default]:h-12">
                            <SelectValue placeholder={t("supAssignToDriver")} />
                          </SelectTrigger>
                          <SelectContent>
                            {(supDrivers ?? []).map((d) => (
                              <SelectItem key={d.id} value={String(d.id)} className="min-h-11 text-base">
                                {d.name} ({d.isOnline ? t("supOnline") : t("supOffline")})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </article>
                    ))}
                  </div>
                )}
              </section>

              {/* المناديب: محادثة مباشرة أو تعليمات */}
              <section>
                <h2 className="text-xl font-bold">{tr("المناديب", "Drivers")}</h2>
                <div className="mt-3 divide-y overflow-hidden rounded-2xl border bg-card">
                  {otherDrivers.map((d) => (
                    <SettingRow
                      key={d.id}
                      icon={MessageSquare}
                      label={d.name}
                      hint={t("chatTitle")}
                      onClick={() => setSupChatTarget({ id: d.id, name: d.name })}
                    >
                      <span className="flex shrink-0 items-center gap-2 text-sm text-muted-foreground">
                        <span className={`h-2 w-2 rounded-full ${d.isOnline ? "bg-[var(--driver-ok)]" : "bg-stone-400"}`} />
                        {d.isOnline ? t("supOnline") : t("supOffline")}
                      </span>
                    </SettingRow>
                  ))}
                  {otherDrivers.length === 0 && <p className="p-4 text-center text-sm text-muted-foreground">{t("noData")}</p>}
                </div>
                <Button variant="secondary" className="mt-3 h-12 w-full rounded-xl text-base" onClick={() => setSupInstructionOpen(true)}>
                  <Megaphone className="size-5" />
                  {t("supSendInstruction")}
                </Button>
              </section>

              {/* سجل تعليماتي المرسلة مع حالة القراءة وردود المناديب */}
              {supInstructionsLog && supInstructionsLog.length > 0 && (
                <section>
                  <h2 className="text-xl font-bold">{t("instructionsLogTitle")}</h2>
                  <div className="mt-3 max-h-96 divide-y overflow-y-auto rounded-2xl border bg-card">
                    {supInstructionsLog.map((n) => (
                      <div key={n.id} className="p-4">
                        <div className="flex items-center justify-between gap-3">
                          <p className="truncate text-base font-semibold">{n.driverName}</p>
                          <span className={`flex shrink-0 items-center gap-1 text-sm ${n.isRead ? "text-[var(--driver-ok)]" : "text-muted-foreground"}`}>
                            {n.isRead && <CheckCheck className="h-4 w-4" />}
                            {n.isRead ? t("instructionReadStatus") : t("instructionUnreadStatus")}
                          </span>
                        </div>
                        <p className="mt-1 whitespace-pre-wrap break-words text-sm">{n.body}</p>
                        {n.reply && (
                          <div className="mt-3 rounded-lg bg-background p-3">
                            <p className="text-xs text-muted-foreground">{t("instructionReplyLabel")}</p>
                            <p className="whitespace-pre-wrap break-words text-sm font-medium">{n.reply}</p>
                          </div>
                        )}
                        <p className="mt-2 text-xs text-muted-foreground">{formatTime(n.createdAt)}</p>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </TabsContent>
          )}

          {/* ==================== حسابي ==================== */}
          <TabsContent value="account" className="space-y-6">
            <h1 className="text-xl font-bold">{tr("حسابي", "Account")}</h1>
            <section className="divide-y overflow-hidden rounded-2xl border bg-card">
              <SettingRow icon={Volume2} label={tr("صوت التنبيهات", "Alert sound")} hint={tr("والتطبيق مفتوح", "While the app is open")}>
                <Switch checked={soundEnabled} onCheckedChange={toggleSound} aria-label={tr("صوت التنبيهات", "Alert sound")} />
              </SettingRow>
              {isPushSupported() && (
                <SettingRow icon={BellRing} label={tr("إشعارات الهاتف", "Phone notifications")} hint={tr("والتطبيق مغلق", "While the app is closed")}>
                  <PushToggle role="driver" token={token} asSwitch />
                </SettingRow>
              )}
              <SettingRow icon={SlidersHorizontal} label={t("notifPrefsTitle")} onClick={() => setNotifPrefsOpen(true)}>
                <ChevronLeft className="size-5 shrink-0 text-muted-foreground ltr:rotate-180" />
              </SettingRow>
              <SettingRow icon={Languages} label={tr("اللغة", "Language")} hint={tr("العربية", "English")}>
                <LanguageSwitcher variant="outline" />
              </SettingRow>
            </section>
            <div className="[&>button]:h-12 [&>button]:w-full [&>button]:rounded-xl [&>button]:bg-card [&>button]:text-base">
              <PushTestButton role="driver" token={token} />
            </div>
            <Button variant="ghost" className="h-12 w-full rounded-xl text-base text-destructive hover:text-destructive" onClick={handleLogout}>
              <LogOut className="size-5 rtl:rotate-180" />
              {t("logout")}
            </Button>
            <SiteFooter />
          </TabsContent>

          <nav className="fixed inset-x-0 bottom-0 z-20 border-t bg-card pb-[env(safe-area-inset-bottom)]">
            <TabsList className={`mx-auto grid h-16 w-full max-w-2xl rounded-none bg-transparent p-0 ${isSupervisor ? "grid-cols-4" : "grid-cols-3"}`}>
              {tabs.map(({ value, icon: Icon, label, count }) => (
                <TabsTrigger key={value} value={value} className={TAB}>
                  <span className="relative">
                    <Icon className="size-6" />
                    {count > 0 && (
                      <span className="absolute -top-2 start-5 h-5 min-w-5 rounded-full bg-primary px-1 text-center text-xs font-semibold leading-5 text-primary-foreground ring-2 ring-card">{count}</span>
                    )}
                  </span>
                  {label}
                </TabsTrigger>
              ))}
            </TabsList>
          </nav>
        </Tabs>
      </main>

      <Dialog open={notifPrefsOpen} onOpenChange={setNotifPrefsOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader className="text-start sm:text-start">
            <DialogTitle>{t("notifPrefsTitle")}</DialogTitle>
          </DialogHeader>
          {/* العنوان مكتوب أعلى النافذة، فيُخفى تكراره داخل البطاقة */}
          <div className="min-w-0 [&_p]:whitespace-normal [&>div>p:first-child]:hidden">
            <NotificationPrefsCard role="driver" token={token} />
          </div>
        </DialogContent>
      </Dialog>

      {/* نافذة رقم الفاتورة عند بدء التوصيل */}
      <Dialog open={invoiceDialogOpen} onOpenChange={setInvoiceDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader className="pe-10 text-start sm:text-start">
            <DialogTitle>{t("startDeliveryTitle")}</DialogTitle>
            <DialogDescription>{t("startDeliveryDesc")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="invoice">{t("invoiceNumber")} *</Label>
            <Input
              id="invoice"
              className="h-12"
              placeholder={t("enterInvoiceNumber")}
              value={invoiceNumber}
              onChange={(e) => setInvoiceNumber(e.target.value)}
              autoFocus
            />
          </div>
          <DialogFooter className="gap-2">
            <Button variant="secondary" className="h-12 rounded-xl text-base" onClick={() => setInvoiceDialogOpen(false)}>
              {t("close")}
            </Button>
            <Button className="h-12 rounded-xl text-base font-semibold" disabled={updateStatusMutation.isPending} onClick={handleStartDelivery}>
              {updateStatusMutation.isPending ? <Loader2 className="size-5 animate-spin" /> : t("startDelivery")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* نافذة طريقة الدفع عند تأكيد التسليم */}
      <Dialog open={paymentDialogOpen} onOpenChange={setPaymentDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader className="pe-10 text-start sm:text-start">
            <DialogTitle>{t("confirmDeliveryTitle")}</DialogTitle>
            <DialogDescription>{t("confirmDeliveryDesc")}</DialogDescription>
          </DialogHeader>
          <div role="group" aria-label={t("paymentMethod")} className="grid grid-cols-2 gap-2">
            {[
              { value: "cash", label: t("payCash"), icon: Banknote },
              { value: "benefit", label: t("payBenefit"), icon: Smartphone },
              { value: "card", label: t("payCard"), icon: CreditCard },
              { value: "deferred", label: t("payDeferred"), icon: CalendarClock },
            ].map(({ value, label, icon: Icon }) => (
              <button
                key={value}
                type="button"
                aria-pressed={paymentMethod === value}
                onClick={() => setPaymentMethod(value)}
                className="flex min-h-20 flex-col items-center justify-center gap-2 rounded-xl border-2 border-border bg-card text-base font-medium transition-colors aria-pressed:border-primary aria-pressed:text-primary"
              >
                <Icon className="size-6" />
                {label}
              </button>
            ))}
          </div>
          <DialogFooter className="gap-2">
            <Button variant="secondary" className="h-12 rounded-xl text-base" onClick={() => setPaymentDialogOpen(false)}>
              {t("close")}
            </Button>
            <Button
              className="h-12 rounded-xl bg-[var(--driver-ok)] text-base font-semibold hover:bg-green-800"
              disabled={updateStatusMutation.isPending}
              onClick={handleConfirmDelivered}
            >
              {updateStatusMutation.isPending ? <Loader2 className="size-5 animate-spin" /> : t("confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* نافذة إرسال تعليمات المشرف لمندوب */}
      {isSupervisor && (
        <Dialog open={supInstructionOpen} onOpenChange={setSupInstructionOpen}>
          <DialogContent className="max-w-sm">
            <DialogHeader className="pe-10 text-start sm:text-start">
              <DialogTitle>{t("supInstructionTitle")}</DialogTitle>
              <DialogDescription>{t("supervisorToggleDesc")}</DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div className="space-y-2">
                <Label>{t("supSelectDriver")} *</Label>
                <Select dir={dir} value={supInstructionDriverId} onValueChange={setSupInstructionDriverId}>
                  <SelectTrigger className="w-full rounded-xl text-base data-[size=default]:h-12">
                    <SelectValue placeholder={t("supSelectDriver")} />
                  </SelectTrigger>
                  <SelectContent>
                    {otherDrivers.map((d) => (
                        <SelectItem key={d.id} value={String(d.id)} className="min-h-11 text-base">
                          {d.name} ({d.isOnline ? t("supOnline") : t("supOffline")})
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>{t("supSendInstruction")} *</Label>
                <Textarea
                  value={supInstructionText}
                  onChange={(e) => setSupInstructionText(e.target.value)}
                  placeholder={t("supInstructionPlaceholder")}
                  rows={3}
                />
              </div>
            </div>
            <DialogFooter className="gap-2">
              <Button variant="secondary" className="h-12 rounded-xl text-base" onClick={() => setSupInstructionOpen(false)}>
                {t("close")}
              </Button>
              <Button
                className="h-12 rounded-xl text-base font-semibold"
                disabled={
                  supInstructionMutation.isPending || !supInstructionDriverId || !supInstructionText.trim()
                }
                onClick={() =>
                  supInstructionMutation.mutate({
                    token,
                    driverId: Number(supInstructionDriverId),
                    message: supInstructionText.trim(),
                  })
                }
              >
                {supInstructionMutation.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  t("supSendInstruction")
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* نافذة منبثقة: تعليمات واردة من الإدارة أو المشرف — تتطلب تأكيد القراءة */}
      <Dialog open={!!currentInstruction} onOpenChange={() => { /* تُغلق فقط بزر التأكيد */ }}>
        <DialogContent
          className="max-w-sm"
          showCloseButton={false}
          onInteractOutside={(e) => e.preventDefault()}
          onEscapeKeyDown={(e) => e.preventDefault()}
        >
          <DialogHeader className="text-start sm:text-start">
            <DialogTitle className="flex items-center gap-2">
              <Megaphone className="size-5 shrink-0 text-primary" />
              {currentInstruction?.title ?? t("driverInstructionTitle")}
            </DialogTitle>
            <DialogDescription>{t("driverInstructionDesc")}</DialogDescription>
          </DialogHeader>
          <div className="whitespace-pre-wrap break-words rounded-xl bg-card p-4 text-base">
            {currentInstruction?.body}
          </div>
          {currentInstruction && (
            <p className="text-xs text-muted-foreground">
              {formatTime(currentInstruction.createdAt)}
              {instructionQueue.length > 1 && (
                <span className="ms-2 font-semibold text-foreground">
                  (+{instructionQueue.length - 1})
                </span>
              )}
            </p>
          )}
          {/* رد سريع اختياري على التعليمات — يظهر لدى المشرف في سجل التعليمات */}
          <div className="space-y-2">
            <Label htmlFor="instruction-reply">
              {t("driverReplyLabel")}
            </Label>
            <Textarea
              id="instruction-reply"
              value={instructionReply}
              onChange={(e) => setInstructionReply(e.target.value)}
              placeholder={t("driverReplyPlaceholder")}
              maxLength={500}
              rows={2}
              className="resize-none"
            />
          </div>
          <DialogFooter>
            <Button
              className={PRIMARY}
              disabled={markReadMutation.isPending || replyMutation.isPending}
              onClick={() => currentInstruction && acknowledgeInstruction(currentInstruction.id)}
            >
              {markReadMutation.isPending || replyMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <CheckCircle2 className="size-5" />
                  {instructionReply.trim() ? t("driverReplyAndAck") : t("driverInstructionAck")}
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* نافذة المحادثة المستمرة مع الإدارة والمشرف */}
      <ChatDialog
        open={chatOpen}
        onOpenChange={setChatOpen}
        title={t("driverChatTitle")}
        subtitle={driverName ?? undefined}
        viewer="driver"
        messages={(chatMessages ?? []) as never}
        isLoading={chatLoading}
        inputValue={chatInput}
        onInputChange={setChatInput}
        onSend={() => chatSendMutation.mutate({ token, body: chatInput.trim() })}
        sending={chatSendMutation.isPending}
      />

      {/* نافذة محادثة المشرف مع أحد مناديبه */}
      <ChatDialog
        open={!!supChatTarget}
        onOpenChange={(v) => !v && setSupChatTarget(null)}
        title={t("chatTitle")}
        subtitle={supChatTarget?.name}
        viewer="staff"
        messages={(supChatMessages ?? []) as never}
        isLoading={supChatLoading}
        inputValue={supChatInput}
        onInputChange={setSupChatInput}
        onSend={() =>
          supChatTarget &&
          supChatSendMutation.mutate({ token, driverId: supChatTarget.id, body: supChatInput.trim() })
        }
        sending={supChatSendMutation.isPending}
      />
    </div>
  );
}

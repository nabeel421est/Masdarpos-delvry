import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { MapView } from "@/components/Map";
import ChatDialog from "@/components/ChatDialog";
import { PushToggle } from "@/components/PushToggle";
import AppLogo from "@/components/AppLogo";
import SiteFooter from "@/components/SiteFooter";
import { PushTestButton } from "@/components/PushTestButton";
import { NotificationPrefsCard } from "@/components/NotificationPrefsCard";
import { LocationPicker } from "@/components/LocationPicker";
import { haversineKm, formatDistance } from "@/lib/geo";
import { useLanguage } from "@/contexts/LanguageContext";
import { useDriverAuth } from "@/hooks/useDriverAuth";
import { trpc } from "@/lib/trpc";
import { usePageMeta } from "@/hooks/usePageMeta";
import { playNewOrderTone } from "@/lib/newOrderSound";
import {
  Bike,
  BellRing,
  BellOff,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  FileText,
  Loader2,
  LogOut,
  MapPin,
  MessageCircle,
  MessageSquare,
  Navigation,
  Package,
  Phone,
  RefreshCw,
  Ruler,
  ShieldCheck,
  SlidersHorizontal,
  Store,
  Truck,
  User,
  Wallet,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

// تحويل رقم الهاتف إلى صيغة واتساب الدولية (أرقام فقط بدون + أو أصفار بادئة)
// الأرقام المحلية البحرينية (8 خانات) تُسبق بكود البحرين 973 تلقائياً
function toWhatsAppNumber(phone: string): string {
  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  else if (digits.startsWith("0")) digits = digits.slice(1);
  if (digits.length === 8) digits = "973" + digits;
  return digits;
}

// ==================== بنر سلايد متحرك (يُدار من إعدادات الإدارة) ====================
function DriverBannerCarousel({
  slides,
}: {
  slides: { imageUrl: string; title: string; text: string }[];
}) {
  const [current, setCurrent] = useState(0);
  // تقدّم تلقائي كل 5 ثوانٍ
  useEffect(() => {
    if (slides.length <= 1) return;
    const timer = setInterval(() => {
      setCurrent((c) => (c + 1) % slides.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [slides.length]);
  if (slides.length === 0) return null;
  return (
    <Card className="border-0 shadow-sm mb-4 overflow-hidden">
      <div className="relative">
        <div
          className="flex transition-transform duration-500"
          style={{ transform: `translateX(${document.dir === "rtl" ? "" : "-"}${current * 100}%)` }}
        >
          {slides.map((slide, i) => (
            <div key={i} className="w-full shrink-0">
              {slide.imageUrl ? (
                <div className="relative h-36 sm:h-44 w-full">
                  <img src={slide.imageUrl} alt={slide.title || `slide-${i + 1}`} className="w-full h-full object-cover" />
                  {(slide.title || slide.text) && (
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-3 text-white">
                      {slide.title && <p className="font-bold text-sm">{slide.title}</p>}
                      {slide.text && <p className="text-xs opacity-90">{slide.text}</p>}
                    </div>
                  )}
                </div>
              ) : (
                <div className="h-36 sm:h-44 w-full bg-gradient-to-br from-sky-500 to-blue-600 flex flex-col items-center justify-center text-white p-4 text-center">
                  {slide.title && <p className="font-bold text-base mb-1">{slide.title}</p>}
                  {slide.text && <p className="text-sm opacity-90">{slide.text}</p>}
                </div>
              )}
            </div>
          ))}
        </div>
        {slides.length > 1 && (
          <div className="absolute bottom-2 inset-x-0 flex justify-center gap-1.5">
            {slides.map((_, i) => (
              <button
                key={i}
                type="button"
                aria-label={`slide ${i + 1}`}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  i === current ? "w-5 bg-white" : "w-1.5 bg-white/60"
                }`}
                onClick={() => setCurrent(i)}
              />
            ))}
          </div>
        )}
      </div>
    </Card>
  );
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

export default function DriverPortal() {
  const { token, driver, isAuthenticated, loading, saveSession, clearSession } = useDriverAuth();
  const { t, dir } = useLanguage();
  usePageMeta("driverPortal", "metaDescDriver");

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-sky-100 via-blue-50 to-sky-200">
        <Loader2 className="w-8 h-8 animate-spin text-sky-500" />
      </div>
    );
  }

  return (
    <div dir={dir} className="min-h-screen flex flex-col bg-gradient-to-br from-sky-100 via-blue-50 to-sky-200">
      <div className="flex-1">
        {isAuthenticated && token && driver ? (
          <DriverHome token={token} driverName={driver.name} onLogout={clearSession} driverId={driver.id} />
        ) : (
          <DriverLogin onLogin={saveSession} />
        )}
      </div>
      <SiteFooter />
    </div>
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
    <div className="min-h-screen flex flex-col items-center justify-center p-4">
      <div className="absolute top-4 start-4">
        <LanguageSwitcher />
      </div>
      <div className="flex flex-col items-center mb-8">
        <AppLogo
          className="w-24 h-24 mb-4"
          imgClassName="max-w-full max-h-full drop-shadow-md"
          fallbackIcon={Bike}
          fallbackClassName="w-20 h-20 mb-4"
          iconClassName="w-10 h-10"
        />
        <h1 className="text-3xl font-bold text-sky-800">{t("driverPortal")}</h1>
        <p className="text-sky-700 mt-1 font-medium">{t("appName")}</p>
        <p className="text-sky-600 mt-1">{t("driverPortalDescription")}</p>
      </div>

      <Card className="w-full max-w-md border-0 shadow-xl bg-white/90 backdrop-blur">
        <CardHeader>
          <CardTitle className="text-center text-xl">{t("login")}</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="username">{t("username")}</Label>
              <div className="relative">
                <User className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  id="username"
                  className="ps-9"
                  placeholder={t("enterUsername")}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoComplete="username"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">{t("password")}</Label>
              <Input
                id="password"
                type="password"
                placeholder={t("enterPassword")}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
              />
            </div>
            <Button type="submit" className="w-full bg-sky-500 hover:bg-sky-600 text-white" disabled={loginMutation.isPending}>
              {loginMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin me-2" />
                  {t("loggingIn")}
                </>
              ) : (
                t("login")
              )}
            </Button>
          </form>
          <div className="mt-4 text-center">
            <a href="/admin" className="text-sm text-sky-600 hover:underline">
              {t("goToAdminLogin")}
            </a>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ==================== الشاشة الرئيسية بعد الدخول ====================
function DriverHome({ token, driverName, driverId, onLogout }: { token: string; driverName: string; driverId: number; onLogout: () => void }) {
  const { t, language } = useLanguage();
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

  // الطلبات النشطة الحالية (حتى 10 طلبات متزامنة)
  const { data: myOrders, isLoading: myOrderLoading } = trpc.orders.myActiveOrders.useQuery(
    { token },
    { refetchInterval: 5000 }
  );
  // الطلب المستهدف بنافذتي الفاتورة/الدفع
  const [actionOrderId, setActionOrderId] = useState<number | null>(null);
  // الطلب الذي تُعرض خريطته حالياً
  const [mapOrderId, setMapOrderId] = useState<number | null>(null);
  const myOrder = myOrders && myOrders.length > 0
    ? (myOrders.find((o) => o.id === mapOrderId) ?? myOrders[0])
    : null;
  const actionOrder = myOrders?.find((o) => o.id === actionOrderId) ?? null;

  // الطلبات المتاحة (تحديث تلقائي كل 8 ثوانٍ)
  const { data: availableOrders, isLoading: availableLoading, refetch: refetchAvailable } = trpc.orders.available.useQuery(
    { token },
    { refetchInterval: 5000 }
  );

  // شرائح البنر المتحرك (تُدار من إعدادات الإدارة)
  const { data: bannerData } = trpc.settings.driverBanner.useQuery(undefined, {
    staleTime: 60 * 1000,
  });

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
    const newOrders = availableOrders.filter((o) => !knownOrderIdsRef.current!.has(o.id));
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
        const pin = document.createElement("div");
        pin.textContent = "🏠";
        pin.style.fontSize = "26px";
        customerMarkerRef.current = new google.maps.marker.AdvancedMarkerElement({
          map,
          position: customerPos,
          content: pin,
          title: myOrder?.customerName ?? "",
        });
      }
    }
    if (myPos) {
      if (driverMarkerRef.current) {
        driverMarkerRef.current.position = myPos;
      } else {
        const pin = document.createElement("div");
        pin.textContent = "🛵";
        pin.style.fontSize = "26px";
        driverMarkerRef.current = new google.maps.marker.AdvancedMarkerElement({
          map,
          position: myPos,
          content: pin,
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
  }, [customerPos?.lat, customerPos?.lng, myPos?.lat, myPos?.lng]);

  const handleLogout = () => {
    logoutMutation.mutate({ token, driverId });
    setGpsOn(false);
    onLogout();
  };

  const statusBadge = (status: string) => {
    const map: Record<string, { label: string; cls: string }> = {
      new: { label: t("statusNew"), cls: "bg-blue-100 text-blue-700" },
      accepted: { label: t("statusAccepted"), cls: "bg-amber-100 text-amber-700" },
      in_delivery: { label: t("statusInDelivery"), cls: "bg-orange-100 text-orange-700" },
      delivered: { label: t("statusDelivered"), cls: "bg-green-100 text-green-700" },
    };
    const item = map[status] ?? { label: status, cls: "bg-gray-100 text-gray-700" };
    return <Badge className={`${item.cls} border-0`}>{item.label}</Badge>;
  };

  return (
    <div className="min-h-screen pb-10">
      {/* الشريط العلوي */}
      <header className="bg-white/80 backdrop-blur border-b border-sky-100 sticky top-0 z-10">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center justify-between">
          {/* الضغط على اسم المندوب يعرض قائمة فيها خيار تسجيل الخروج */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="flex items-center gap-2 rounded-lg px-1 py-0.5 hover:bg-sky-50 transition-colors" type="button">
                <AppLogo
                  className="w-9 h-9 rounded-xl"
                  imgClassName="max-w-full max-h-full"
                  fallbackIcon={Bike}
                  fallbackClassName="w-9 h-9 rounded-xl shadow-none"
                  iconClassName="w-5 h-5"
                />
                <div className="text-start">
                  <p className="font-bold text-sm flex items-center gap-1">
                    {driverName}
                    <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />
                  </p>
                  <p className="text-xs text-muted-foreground">{t("driverPortal")}</p>
                </div>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuItem className="text-red-600 focus:text-red-700 gap-2" onClick={handleLogout}>
                <LogOut className="w-4 h-4" />
                {t("logout")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <div className="flex items-center gap-2">
            <LanguageSwitcher />
            <PushToggle role="driver" token={token} compact />
            <PushTestButton role="driver" token={token} compact />
            {/* تفضيلات الإشعارات — اختيار أنواع الأحداث */}
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setNotifPrefsOpen(true)}
              title={t("notifPrefsTitle")}
            >
              <SlidersHorizontal className="w-4 h-4" />
            </Button>
            <Dialog open={notifPrefsOpen} onOpenChange={setNotifPrefsOpen}>
              <DialogContent className="max-w-md">
                <DialogHeader>
                  <DialogTitle>{t("notifPrefsTitle")}</DialogTitle>
                </DialogHeader>
                <NotificationPrefsCard role="driver" token={token} />
              </DialogContent>
            </Dialog>
            {/* أيقونة التوفر: خضراء = متاح، حمراء = غير متاح */}
            <Button
              variant="ghost"
              size="icon"
              onClick={() => toggleAvailabilityMutation.mutate({ token })}
              disabled={toggleAvailabilityMutation.isPending}
              title={`${isAvailable ? t("availableStatus") : t("unavailableStatus")} — ${t("availabilityHint")}`}
            >
              <span className="relative flex items-center justify-center">
                <span
                  className={`w-3.5 h-3.5 rounded-full transition-colors duration-200 ${
                    isAvailable ? "bg-green-500" : "bg-red-500"
                  }`}
                />
                {isAvailable && (
                  <span className="absolute w-3.5 h-3.5 rounded-full bg-green-500 animate-ping opacity-50" />
                )}
              </span>
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleSound}
              title={soundEnabled ? t("soundOn") : t("soundOff")}
            >
              {soundEnabled ? (
                <BellRing className="w-4 h-4 text-sky-600" />
              ) : (
                <BellOff className="w-4 h-4 text-muted-foreground" />
              )}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="relative"
              onClick={() => setChatOpen(true)}
              title={t("driverChatTitle")}
            >
              <MessageSquare className="w-4 h-4 text-violet-600" />
              {chatUnread > 0 && (
                <span className="absolute -top-0.5 -end-0.5 h-4 min-w-4 px-1 rounded-full bg-red-500 text-white text-[10px] leading-4 text-center font-bold">
                  {chatUnread}
                </span>
              )}
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 mt-4">
        {/* شريط حالة التوفر */}
        <Card className={`border-0 shadow-sm mb-4 ${isAvailable ? "bg-green-50" : "bg-red-50"}`}>
          <CardContent className="p-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span
                className={`w-3 h-3 rounded-full shrink-0 ${isAvailable ? "bg-green-500" : "bg-red-500"}`}
              />
              <span className="text-sm font-medium">
                {isAvailable ? t("availableStatus") : t("unavailableStatus")}
              </span>
            </div>
            <Button
              size="sm"
              variant="outline"
              className={
                isAvailable
                  ? "border-red-300 text-red-600 hover:bg-red-50 bg-white"
                  : "border-green-300 text-green-700 hover:bg-green-50 bg-white"
              }
              onClick={() => toggleAvailabilityMutation.mutate({ token })}
              disabled={toggleAvailabilityMutation.isPending}
            >
              {toggleAvailabilityMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : isAvailable ? (
                t("unavailableStatus")
              ) : (
                t("availableStatus")
              )}
            </Button>
          </CardContent>
        </Card>

        {/* بنر سلايد متحرك — يُدار من إعدادات الإدارة */}
        {bannerData?.enabled && bannerData.slides.length > 0 && (
          <DriverBannerCarousel slides={bannerData.slides} />
        )}

        {/* بطاقة عنوان وموقع المحل */}
        {storeInfo && storeInfo.address && (
          <Card className="border-0 shadow-sm mb-4 bg-white">
            <CardContent className="p-4">
              <button
                type="button"
                className="w-full flex items-center justify-between gap-2"
                onClick={() => setStoreOpen((v) => !v)}
              >
                <span className="flex items-center gap-2 text-sm font-medium">
                  <Store className="w-5 h-5 text-amber-600" />
                  {storeInfo.name ? storeInfo.name : t("storeInfo")}
                </span>
                <ChevronDown className={`w-4 h-4 text-muted-foreground transition-transform ${storeOpen ? "rotate-180" : ""}`} />
              </button>
              <p className="text-sm text-muted-foreground mt-2 flex items-start gap-1.5">
                <MapPin className="w-3.5 h-3.5 mt-0.5 shrink-0 text-amber-500" />
                {storeInfo.address}
              </p>
              {storeOpen && storeInfo.lat != null && storeInfo.lng != null && (
                <div className="mt-3 space-y-2">
                  <LocationPicker
                    value={{ lat: storeInfo.lat, lng: storeInfo.lng }}
                    onChange={() => {}}
                    readOnly
                  />
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${storeInfo.lat},${storeInfo.lng}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs text-sky-600 hover:underline"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    {t("openInMaps")}
                  </a>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        <Tabs defaultValue={myOrder ? "current" : "available"} className="w-full">
          <TabsList className={`w-full grid ${isSupervisor ? "grid-cols-3" : "grid-cols-2"} bg-sky-100`}>
            <TabsTrigger value="available" className="data-[state=active]:bg-white">
              <Package className="w-4 h-4 me-1" />
              {t("availableOrders")}
              {availableOrders && availableOrders.length > 0 && (
                <Badge className="ms-1 bg-sky-500 text-white border-0 h-5 min-w-5 px-1">{availableOrders.length}</Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="current" className="data-[state=active]:bg-white">
              <Truck className="w-4 h-4 me-1" />
              {t("myOrder")}
              {myOrders && myOrders.length > 0 && (
                <Badge className="ms-1 bg-orange-500 text-white border-0 h-5 min-w-5 px-1">{myOrders.length}</Badge>
              )}
            </TabsTrigger>
            {isSupervisor && (
              <TabsTrigger value="supervision" className="data-[state=active]:bg-white">
                <ShieldCheck className="w-4 h-4 me-1" />
                {t("supervisionTab")}
                {supActiveOrders && supActiveOrders.length > 0 && (
                  <Badge className="ms-1 bg-amber-500 text-white border-0 h-5 min-w-5 px-1">{supActiveOrders.length}</Badge>
                )}
              </TabsTrigger>
            )}
          </TabsList>

          {/* تبويب الإشراف (للمشرف فقط) */}
          {isSupervisor && (
            <TabsContent value="supervision" className="mt-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-bold text-amber-700 inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4" />
                  {t("supActiveOrdersTitle")}
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="border-amber-300 text-amber-700 hover:bg-amber-50"
                    onClick={() => setSupInstructionOpen(true)}
                  >
                    <MessageSquare className="w-4 h-4 me-1" />
                    {t("supSendInstruction")}
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => refetchSupOrders()}>
                    <RefreshCw className="w-4 h-4" />
                  </Button>
                </div>
              </div>
              {supOrdersLoading ? (
                <div className="flex justify-center py-10">
                  <Loader2 className="w-6 h-6 animate-spin text-amber-500" />
                </div>
              ) : !supActiveOrders || supActiveOrders.length === 0 ? (
                <Card className="border-0 shadow-sm">
                  <CardContent className="py-12 text-center text-muted-foreground">
                    <Package className="w-10 h-10 mx-auto mb-3 opacity-40" />
                    <p className="text-sm">{t("supNoActiveOrders")}</p>
                  </CardContent>
                </Card>
              ) : (
                supActiveOrders.map((order) => (
                  <Card key={order.id} className="border-0 shadow-sm border-s-4 border-s-amber-400">
                    <CardContent className="p-4 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <p className="font-bold text-amber-700">{order.orderNumber}</p>
                        {statusBadge(order.status)}
                      </div>
                      <div className="text-xs text-muted-foreground space-y-1">
                        <p>👤 {order.customerName}{order.customerPhone ? ` — ${order.customerPhone}` : ""}</p>
                        <p>
                          🚚 {t("supCurrentDriver")}: {order.driverName ?? t("supNoDriver")}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Select
                          value=""
                          onValueChange={(v) =>
                            supAssignMutation.mutate({ token, orderId: order.id, driverId: Number(v) })
                          }
                        >
                          <SelectTrigger className="flex-1 h-9">
                            <SelectValue placeholder={t("supAssignToDriver")} />
                          </SelectTrigger>
                          <SelectContent>
                            {(supDrivers ?? []).map((d) => (
                              <SelectItem key={d.id} value={String(d.id)}>
                                {d.name} {d.isOnline ? `(${t("supOnline")})` : `(${t("supOffline")})`}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </CardContent>
                  </Card>
                ))
              )}

              {/* سجل تعليماتي المرسلة مع حالة القراءة وردود المناديب */}
              {/* محادثات المشرف مع مناديبه */}
              <Card className="border-0 shadow-md bg-white/90">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 text-violet-600" />
                    {t("chatTitle")}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-1.5 max-h-56 overflow-y-auto">
                  {(supDrivers ?? [])
                    .filter((d) => d.id !== driverId)
                    .map((d) => (
                      <button
                        key={d.id}
                        className="w-full flex items-center justify-between gap-2 rounded-lg border p-2.5 text-sm hover:bg-violet-50 transition-colors"
                        onClick={() => setSupChatTarget({ id: d.id, name: d.name })}
                      >
                        <span className="font-medium truncate">{d.name}</span>
                        <span
                          className={`text-[10px] shrink-0 ${d.isOnline ? "text-green-600" : "text-muted-foreground"}`}
                        >
                          {d.isOnline ? t("supOnline") : t("supOffline")}
                        </span>
                      </button>
                    ))}
                  {(supDrivers ?? []).filter((d) => d.id !== driverId).length === 0 && (
                    <p className="text-xs text-muted-foreground text-center py-3">{t("noData")}</p>
                  )}
                </CardContent>
              </Card>
              {supInstructionsLog && supInstructionsLog.length > 0 && (
                <Card className="border-0 shadow-md bg-white/90">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm flex items-center gap-2">
                      <MessageSquare className="w-4 h-4 text-amber-600" />
                      {t("instructionsLogTitle")}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2 max-h-72 overflow-y-auto">
                    {supInstructionsLog.map((n) => (
                      <div key={n.id} className="rounded-lg border p-2.5 text-sm">
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-medium truncate">{n.driverName}</p>
                          {n.isRead ? (
                            <Badge className="bg-green-100 text-green-700 border-green-200 hover:bg-green-100 shrink-0">
                              {t("instructionReadStatus")}
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-amber-700 border-amber-300 bg-amber-50 shrink-0">
                              {t("instructionUnreadStatus")}
                            </Badge>
                          )}
                        </div>
                        <p className="text-muted-foreground mt-0.5 whitespace-pre-wrap break-words">{n.body}</p>
                        {n.reply && (
                          <div className="mt-1.5 rounded-md bg-sky-50 border border-sky-200 px-2 py-1.5">
                            <p className="text-[11px] font-medium text-sky-700">{t("instructionReplyLabel")}</p>
                            <p className="text-sky-800 whitespace-pre-wrap break-words">{n.reply}</p>
                          </div>
                        )}
                        <p className="text-[11px] text-muted-foreground mt-1">
                          {new Date(n.createdAt).toLocaleString(language === "ar" ? "ar" : "en", {
                            dateStyle: "short",
                            timeStyle: "short",
                          })}
                        </p>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}
            </TabsContent>
          )}

          {/* الطلبات المتاحة */}
          <TabsContent value="available" className="mt-4 space-y-3">
            {!isAvailable && (
              <Card className="border-0 shadow-sm bg-red-50">
                <CardContent className="p-4 flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-red-500 shrink-0" />
                  <p className="text-sm text-red-700">{t("unavailableOrdersHidden")}</p>
                </CardContent>
              </Card>
            )}
            <div className="flex items-center justify-between">
              <p className="text-xs text-muted-foreground">{t("waitingNewOrders")}</p>
              <Button variant="ghost" size="sm" onClick={() => refetchAvailable()}>
                <RefreshCw className="w-4 h-4 me-1" />
                {t("refreshOrders")}
              </Button>
            </div>
            {availableLoading ? (
              <div className="flex justify-center py-10">
                <Loader2 className="w-6 h-6 animate-spin text-sky-500" />
              </div>
            ) : !availableOrders || availableOrders.length === 0 ? (
              <Card className="border-0 shadow-sm">
                <CardContent className="py-12 text-center text-muted-foreground">
                  <Package className="w-10 h-10 mx-auto mb-3 opacity-40" />
                  <p className="text-sm">{t("noAvailableOrders")}</p>
                </CardContent>
              </Card>
            ) : (
              availableOrders.map((order) => (
                <Card key={order.id} className="border-0 shadow-sm">
                  <CardContent className="p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <p className="font-bold text-sky-700">{order.orderNumber}</p>
                      {statusBadge(order.status)}
                    </div>
                    <p className="text-sm">{order.products}</p>
                    <div className="space-y-1 text-xs text-muted-foreground">
                      <p>
                        <span className={`inline-block rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${order.fulfillmentType === "pickup" ? "bg-amber-100 text-amber-700" : "bg-sky-100 text-sky-700"}`}>
                          {order.fulfillmentType === "pickup" ? t("pickupFromStore") : t("deliverOrder")}
                        </span>
                      </p>
                      <p className="flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-sky-500" />
                        <span className="font-medium">{t("pickupFrom")}:</span> {order.pickupAddress}
                      </p>
                      <p className="flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-orange-500" />
                        <span className="font-medium">{t("deliverTo")}:</span> {order.deliveryAddress}
                      </p>
                      {order.notes && <p>📝 {order.notes}</p>}
                    </div>
                    <Button
                      className="w-full bg-sky-500 hover:bg-sky-600 text-white"
                      disabled={acceptMutation.isPending || (myOrders?.length ?? 0) >= 10}
                      onClick={() => acceptMutation.mutate({ token, orderId: order.id })}
                    >
                      {acceptMutation.isPending ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <>
                          <CheckCircle2 className="w-4 h-4 me-1" />
                          {t("acceptThisOrder")}
                        </>
                      )}
                    </Button>
                  </CardContent>
                </Card>
              ))
            )}
          </TabsContent>

          {/* طلبي الحالي */}
          <TabsContent value="current" className="mt-4">
            {myOrderLoading ? (
              <div className="flex justify-center py-10">
                <Loader2 className="w-6 h-6 animate-spin text-sky-500" />
              </div>
            ) : !myOrders || myOrders.length === 0 ? (
              <Card className="border-0 shadow-sm">
                <CardContent className="py-12 text-center text-muted-foreground">
                  <Truck className="w-10 h-10 mx-auto mb-3 opacity-40" />
                  <p className="text-sm">{t("noActiveOrder")}</p>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-4">
                {myOrders.length > 1 && (
                  <p className="text-xs text-muted-foreground">
                    {language === "ar"
                      ? `لديك ${myOrders.length} طلبات نشطة (الحد الأقصى 10)`
                      : `You have ${myOrders.length} active orders (max 10)`}
                  </p>
                )}
                {myOrders.map((order) => {
                  const orderCustomerPos =
                    order.customerLat != null && order.customerLng != null
                      ? { lat: Number(order.customerLat), lng: Number(order.customerLng) }
                      : null;
                  const isMapOrder = myOrder?.id === order.id;
                  return (
              <Card key={order.id} className="border-0 shadow-md">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-base text-sky-700">{order.orderNumber}</CardTitle>
                    {statusBadge(order.status)}
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="p-3 bg-sky-50 rounded-lg">
                    <p className="text-sm font-medium mb-1">{t("items")}</p>
                    <p className="text-sm text-muted-foreground whitespace-pre-wrap">{order.products}</p>
                  </div>

                  <div className="space-y-2 text-sm">
                    <p>
                      <span className={`inline-block rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${order.fulfillmentType === "pickup" ? "bg-amber-100 text-amber-700" : "bg-sky-100 text-sky-700"}`}>
                        {order.fulfillmentType === "pickup" ? t("pickupFromStore") : t("deliverOrder")}
                      </span>
                    </p>
                    <p className="flex items-center gap-2">
                      <User className="w-4 h-4 text-sky-500" />
                      {order.customerName}
                    </p>
                    <p className="flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-sky-500" />
                      <span className="font-medium">{t("pickupFrom")}:</span> {order.pickupAddress}
                    </p>
                    <p className="flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-orange-500" />
                      <span className="font-medium">{t("deliverTo")}:</span> {order.deliveryAddress}
                    </p>
                    {order.notes && (
                      <p className="text-xs text-muted-foreground">📝 {order.notes}</p>
                    )}
                  </div>

                  {order.customerPhone && (
                    <div className="space-y-1.5">
                      <a href={`tel:${order.customerPhone}`} className="block">
                        <Button variant="outline" className="w-full border-sky-200 text-sky-700">
                          <Phone className="w-4 h-4 me-1" />
                          {t("callCustomer")} ({order.customerPhone})
                        </Button>
                      </a>
                      <div className="grid grid-cols-2 gap-1.5">
                        <a
                          href={buildWhatsAppUrl(order.customerPhone)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-w-0"
                        >
                          <Button
                            variant="outline"
                            size="sm"
                            className="w-full px-1.5 bg-green-50 border-green-300 text-green-700 hover:bg-green-100 hover:text-green-800"
                          >
                            <Phone className="w-3.5 h-3.5 me-1 shrink-0" />
                            <span className="truncate text-xs">{t("whatsappCallCustomer")}</span>
                          </Button>
                        </a>
                        <a
                          href={buildWhatsAppUrl(
                            order.customerPhone,
                            t("whatsappPrefillCustomer").replace("{orderNumber}", order.orderNumber)
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-w-0"
                        >
                          <Button
                            variant="outline"
                            size="sm"
                            className="w-full px-1.5 bg-green-50 border-green-300 text-green-700 hover:bg-green-100 hover:text-green-800"
                          >
                            <MessageCircle className="w-3.5 h-3.5 me-1 shrink-0" />
                            <span className="truncate text-xs">{t("whatsappMessageCustomer")}</span>
                          </Button>
                        </a>
                      </div>
                    </div>
                  )}

                  {/* خريطة موقع العميل والمندوب مع المسافة */}
                  {orderCustomerPos && isMapOrder ? (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-medium flex items-center gap-1.5">
                          <MapPin className="w-4 h-4 text-sky-500" />
                          {t("customerLocation")}
                        </p>
                        {distanceKm != null && (
                          <Badge className="bg-sky-100 text-sky-700 border-0 gap-1">
                            <Ruler className="w-3.5 h-3.5" />
                            {t("distanceToCustomer")}: {formatDistance(distanceKm)}
                          </Badge>
                        )}
                      </div>
                      <MapView
                        className="h-56 rounded-lg border"
                        initialCenter={orderCustomerPos}
                        initialZoom={14}
                        onMapReady={(map) => {
                          mapRef.current = map;
                        }}
                      />
                      {order.customerAddress && (
                        <p className="text-xs text-muted-foreground">{order.customerAddress}</p>
                      )}
                      <a
                        href={`https://www.google.com/maps/dir/?api=1&destination=${orderCustomerPos.lat},${orderCustomerPos.lng}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <Button variant="outline" size="sm" className="w-full border-sky-200 text-sky-700">
                          <Navigation className="w-4 h-4 me-1" />
                          {t("openInMaps")}
                        </Button>
                      </a>
                    </div>
                  ) : orderCustomerPos ? (
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full border-sky-200 text-sky-700"
                      onClick={() => setMapOrderId(order.id)}
                    >
                      <MapPin className="w-4 h-4 me-1" />
                      {language === "ar" ? "عرض الخريطة لهذا الطلب" : "Show map for this order"}
                    </Button>
                  ) : (
                    <p className="text-xs text-muted-foreground flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5" />
                      {t("locationUnavailable")}
                    </p>
                  )}

                  {/* أزرار تحديث الحالة */}
                  {order.status === "accepted" && (
                    <Button
                      className="w-full bg-orange-500 hover:bg-orange-600 text-white"
                      disabled={updateStatusMutation.isPending}
                      onClick={() => {
                        setActionOrderId(order.id);
                        setInvoiceDialogOpen(true);
                      }}
                    >
                      <Truck className="w-4 h-4 me-1" />
                      {t("startDelivery")}
                    </Button>
                  )}
                  {order.status === "in_delivery" && (
                    <Button
                      className="w-full bg-green-500 hover:bg-green-600 text-white"
                      disabled={updateStatusMutation.isPending}
                      onClick={() => {
                        setActionOrderId(order.id);
                        setPaymentDialogOpen(true);
                      }}
                    >
                      <CheckCircle2 className="w-4 h-4 me-1" />
                      {t("markDelivered")}
                    </Button>
                  )}
                </CardContent>
              </Card>
                  );
                })}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </main>

      {/* نافذة رقم الفاتورة عند بدء التوصيل */}
      <Dialog open={invoiceDialogOpen} onOpenChange={setInvoiceDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="w-5 h-5 text-orange-500" />
              {t("startDeliveryTitle")}
            </DialogTitle>
            <DialogDescription>{t("startDeliveryDesc")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="invoice">{t("invoiceNumber")} *</Label>
            <Input
              id="invoice"
              placeholder={t("enterInvoiceNumber")}
              value={invoiceNumber}
              onChange={(e) => setInvoiceNumber(e.target.value)}
              autoFocus
            />
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setInvoiceDialogOpen(false)}>
              {t("close")}
            </Button>
            <Button
              className="bg-orange-500 hover:bg-orange-600 text-white"
              disabled={updateStatusMutation.isPending}
              onClick={handleStartDelivery}
            >
              {updateStatusMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                t("startDelivery")
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* نافذة طريقة الدفع عند تأكيد التسليم */}
      <Dialog open={paymentDialogOpen} onOpenChange={setPaymentDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Wallet className="w-5 h-5 text-green-600" />
              {t("confirmDeliveryTitle")}
            </DialogTitle>
            <DialogDescription>{t("confirmDeliveryDesc")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label>{t("paymentMethod")} *</Label>
            <Select value={paymentMethod} onValueChange={setPaymentMethod}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder={t("selectPaymentMethod")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="deferred">{t("payDeferred")}</SelectItem>
                <SelectItem value="card">{t("payCard")}</SelectItem>
                <SelectItem value="benefit">{t("payBenefit")}</SelectItem>
                <SelectItem value="cash">{t("payCash")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setPaymentDialogOpen(false)}>
              {t("close")}
            </Button>
            <Button
              className="bg-green-500 hover:bg-green-600 text-white"
              disabled={updateStatusMutation.isPending}
              onClick={handleConfirmDelivered}
            >
              {updateStatusMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                t("confirm")
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* نافذة إرسال تعليمات المشرف لمندوب */}
      {isSupervisor && (
        <Dialog open={supInstructionOpen} onOpenChange={setSupInstructionOpen}>
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <MessageSquare className="w-5 h-5 text-amber-600" />
                {t("supInstructionTitle")}
              </DialogTitle>
              <DialogDescription>{t("supervisorToggleDesc")}</DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div className="space-y-2">
                <Label>{t("supSelectDriver")} *</Label>
                <Select value={supInstructionDriverId} onValueChange={setSupInstructionDriverId}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder={t("supSelectDriver")} />
                  </SelectTrigger>
                  <SelectContent>
                    {(supDrivers ?? [])
                      .filter((d) => d.id !== driverId)
                      .map((d) => (
                        <SelectItem key={d.id} value={String(d.id)}>
                          {d.name} {d.isOnline ? `(${t("supOnline")})` : `(${t("supOffline")})`}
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
              <Button variant="outline" onClick={() => setSupInstructionOpen(false)}>
                {t("close")}
              </Button>
              <Button
                className="bg-amber-500 hover:bg-amber-600 text-white"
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
          className="max-w-sm border-2 border-amber-300"
          onInteractOutside={(e) => e.preventDefault()}
          onEscapeKeyDown={(e) => e.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-amber-700">
              <BellRing className="w-5 h-5 text-amber-600" />
              {currentInstruction?.title ?? t("driverInstructionTitle")}
            </DialogTitle>
            <DialogDescription>{t("driverInstructionDesc")}</DialogDescription>
          </DialogHeader>
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-sm leading-relaxed whitespace-pre-wrap">
            {currentInstruction?.body}
          </div>
          {currentInstruction && (
            <p className="text-xs text-muted-foreground">
              {new Date(currentInstruction.createdAt).toLocaleString(
                language === "ar" ? "ar" : "en",
                { dateStyle: "short", timeStyle: "short" }
              )}
              {instructionQueue.length > 1 && (
                <span className="ms-2 font-medium text-amber-700">
                  (+{instructionQueue.length - 1})
                </span>
              )}
            </p>
          )}
          {/* رد سريع اختياري على التعليمات — يظهر لدى المشرف في سجل التعليمات */}
          <div className="space-y-1.5">
            <Label htmlFor="instruction-reply" className="text-xs font-medium text-amber-800">
              {t("driverReplyLabel")}
            </Label>
            <Textarea
              id="instruction-reply"
              value={instructionReply}
              onChange={(e) => setInstructionReply(e.target.value)}
              placeholder={t("driverReplyPlaceholder")}
              maxLength={500}
              rows={2}
              className="resize-none text-sm"
            />
          </div>
          <DialogFooter>
            <Button
              className="w-full bg-amber-500 hover:bg-amber-600 text-white font-bold"
              disabled={markReadMutation.isPending || replyMutation.isPending}
              onClick={() => currentInstruction && acknowledgeInstruction(currentInstruction.id)}
            >
              {markReadMutation.isPending || replyMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4 me-1.5" />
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

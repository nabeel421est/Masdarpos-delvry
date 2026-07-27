import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { LocationPicker } from "@/components/LocationPicker";
import { MapView } from "@/components/Map";
import { haversineKm, formatDistance } from "@/lib/geo";
import { COUNTRIES } from "@/lib/countries";
import { useLanguage } from "@/contexts/LanguageContext";
import { useCustomerAuth, CustomerInfo } from "@/hooks/useCustomerAuth";
import { trpc } from "@/lib/trpc";
import {
  Ban,
  Check,
  ChevronsUpDown,
  CheckCircle2,
  Clock,
  CreditCard,
  History,
  Loader2,
  LogOut,
  MapPin,
  MessageCircle,
  Package,
  PackageCheck,
  Phone,
  Receipt,
  Share2,
  ShoppingBag,
  Star,
  Store,
  Timer,
  Truck,
  User,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useRef } from "react";

// ==================== إشعارات العميل الفورية ====================
// صوت تنبيه قصير عبر Web Audio API (نفس نمط بوابتي الإدارة والمندوب)
function playTones(notes: { freq: number; start: number; dur: number; peak?: number }[], closeAfterMs = 1500) {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    const ctx = new AudioCtx();
    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = "sine";
      osc.frequency.value = n.freq;
      gain.gain.setValueAtTime(0.001, ctx.currentTime + n.start);
      gain.gain.exponentialRampToValueAtTime(n.peak ?? 0.25, ctx.currentTime + n.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + n.start + n.dur);
      osc.start(ctx.currentTime + n.start);
      osc.stop(ctx.currentTime + n.start + n.dur + 0.05);
    }
    setTimeout(() => ctx.close(), closeAfterMs);
  } catch {
    // Web Audio غير متاح
  }
}

// نغمة عامة (تُستخدم لاختبار مفتاح الصوت والإلغاء)
function playStatusSound() {
  playTones([
    { freq: 659.25, start: 0, dur: 0.2 },
    { freq: 830.61, start: 0.15, dur: 0.2 },
    { freq: 1046.5, start: 0.3, dur: 0.35 },
  ]);
}

// نغمة "تم قبول الطلب": لحن مبهج قصير يوحي بالتأكيد
function playAcceptedSound() {
  playTones([
    { freq: 523.25, start: 0, dur: 0.16 },   // C5
    { freq: 659.25, start: 0.14, dur: 0.16 }, // E5
    { freq: 783.99, start: 0.28, dur: 0.3, peak: 0.3 }, // G5
  ]);
}

// نغمة "الطلب على وشك الوصول": نغمتان متكررتان لجذب الانتباه
function playArrivingSound() {
  playTones(
    [
      { freq: 987.77, start: 0, dur: 0.18, peak: 0.3 },  // B5
      { freq: 1318.5, start: 0.2, dur: 0.22, peak: 0.3 }, // E6
      { freq: 987.77, start: 0.5, dur: 0.18, peak: 0.3 },
      { freq: 1318.5, start: 0.7, dur: 0.3, peak: 0.3 },
    ],
    1800
  );
}

// نغمة "تم التسليم": لحن ختامي هابط هادئ
function playDeliveredSound() {
  playTones([
    { freq: 1046.5, start: 0, dur: 0.2 },   // C6
    { freq: 783.99, start: 0.18, dur: 0.2 }, // G5
    { freq: 523.25, start: 0.36, dur: 0.4 }, // C5
  ]);
}

function getCustomerSoundPref(): boolean {
  try {
    return localStorage.getItem("customer_notification_sound") !== "off";
  } catch {
    return true;
  }
}

// تحويل رقم الهاتف إلى صيغة واتساب الدولية (أرقام فقط بدون + أو أصفار بادئة)
// الأرقام المحلية البحرينية (8 خانات) تُسبق بكود البحرين 973 تلقائياً
function toWhatsAppNumber(phone: string): string {
  let digits = phone.replace(/\D/g, "");
  // إزالة 00 الدولية البادئة
  if (digits.startsWith("00")) digits = digits.slice(2);
  // إزالة الصفر المحلي البادئ (مثل 07xxxxxxx)
  else if (digits.startsWith("0")) digits = digits.slice(1);
  // رقم محلي بحريني من 8 خانات بدون كود دولة
  if (digits.length === 8) digits = "973" + digits;
  return digits;
}

// رابط محادثة واتساب مع المندوب (يفتح المحادثة، ومنها يمكن الاتصال الصوتي أيضاً)
function buildWhatsAppUrl(phone: string, message?: string): string {
  const base = `https://wa.me/${toWhatsAppNumber(phone)}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}

// رابط مشاركة نص عبر واتساب بدون رقم محدد (يختار المستخدم جهة الإرسال بنفسه)
function buildWhatsAppShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export default function CustomerPortal() {
  const { token, customer, isAuthenticated, loading, saveSession, clearSession } = useCustomerAuth();
  const { dir } = useLanguage();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-sky-100 via-blue-50 to-sky-200">
        <Loader2 className="w-8 h-8 animate-spin text-sky-500" />
      </div>
    );
  }

  return (
    <div dir={dir} className="min-h-screen bg-gradient-to-br from-sky-100 via-blue-50 to-sky-200">
      {isAuthenticated && token && customer ? (
        <CustomerHome token={token} customer={customer} onLogout={clearSession} />
      ) : (
        <CustomerAuth onLogin={saveSession} />
      )}
    </div>
  );
}

// ==================== شاشة تسجيل الدخول / إنشاء حساب ====================
function CustomerAuth({ onLogin }: { onLogin: (token: string, info: CustomerInfo) => void }) {
  const { t, language } = useLanguage();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  // حقول العنوان التفصيلي الإجبارية
  const [country, setCountry] = useState("");
  const [countryOpen, setCountryOpen] = useState(false);
  const [city, setCity] = useState("");
  const [flat, setFlat] = useState("");
  const [building, setBuilding] = useState("");
  const [road, setRoad] = useState("");
  const [block, setBlock] = useState("");
  const [area, setArea] = useState("");
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null);

  const loginMutation = trpc.auth.customerLogin.useMutation({
    onSuccess: (data) => {
      onLogin(data.token, data.customer);
      toast.success(`${t("welcomeBack")} ${data.customer.name}`);
    },
    onError: (err) => toast.error(err.message || t("loginFailed")),
  });

  const registerMutation = trpc.auth.customerRegister.useMutation({
    onSuccess: (data) => {
      onLogin(data.token, data.customer as CustomerInfo);
      toast.success(t("registerSuccess"));
    },
    onError: (err) => toast.error(err.message || t("error")),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === "login") {
      if (!phone.trim() || !password.trim()) {
        toast.error(t("fillAllFields"));
        return;
      }
      loginMutation.mutate({ phone: phone.trim(), password });
    } else {
      if (!name.trim() || !phone.trim() || !password.trim()) {
        toast.error(t("fillAllFields"));
        return;
      }
      if (!country) {
        toast.error(t("countryRequired"));
        return;
      }
      if (!city.trim()) {
        toast.error(t("cityRequired"));
        return;
      }
      if (!flat.trim() || !building.trim() || !road.trim() || !block.trim() || !area.trim()) {
        toast.error(t("addressFieldsRequired"));
        return;
      }
      if (!location) {
        toast.error(t("locationRequired"));
        return;
      }
      if (password.length < 6) {
        toast.error(t("passwordTooShort"));
        return;
      }
      if (password !== confirm) {
        toast.error(t("passwordsDontMatch"));
        return;
      }
      registerMutation.mutate({
        name: name.trim(),
        phone: phone.trim(),
        password,
        country,
        city: city.trim(),
        flat: flat.trim(),
        building: building.trim(),
        road: road.trim(),
        block: block.trim(),
        area: area.trim(),
        locationLat: location.lat,
        locationLng: location.lng,
      });
    }
  };

  const pending = loginMutation.isPending || registerMutation.isPending;
  const selectedCountry = COUNTRIES.find((c) => c.code === country);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4">
      <div className="absolute top-4 start-4">
        <LanguageSwitcher />
      </div>
      <div className="flex flex-col items-center mb-8">
        <div className="w-20 h-20 rounded-3xl bg-sky-500 flex items-center justify-center shadow-lg shadow-sky-200 mb-4">
          <ShoppingBag className="w-10 h-10 text-white" />
        </div>
        <h1 className="text-3xl font-bold text-sky-800">{t("customerPortal")}</h1>
        <p className="text-sky-600 mt-1 text-center">{t("customerPortalDescription")}</p>
      </div>

      <Card className="w-full max-w-md border-0 shadow-xl bg-white/90 backdrop-blur">
        <CardHeader>
          <CardTitle className="text-center text-xl">
            {mode === "login" ? t("login") : t("register")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "register" && (
              <div className="space-y-2">
                <Label htmlFor="name">{t("fullName")}</Label>
                <div className="relative">
                  <User className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    id="name"
                    className="ps-9"
                    placeholder={t("enterFullName")}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="phone">{t("phoneNumber")}</Label>
              <div className="relative">
                <Phone className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  id="phone"
                  type="tel"
                  dir="ltr"
                  className="ps-9"
                  placeholder={t("enterPhoneNumber")}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  autoComplete="tel"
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
                autoComplete={mode === "login" ? "current-password" : "new-password"}
              />
            </div>
            {mode === "register" && (
              <div className="space-y-2">
                <Label htmlFor="confirm">{t("confirmPassword")}</Label>
                <Input
                  id="confirm"
                  type="password"
                  placeholder={t("confirmPassword")}
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  autoComplete="new-password"
                />
              </div>
            )}
            {mode === "register" && (
              <>
                {/* اختيار الدولة (إجباري، قائمة قابلة للبحث) */}
                <div className="space-y-2">
                  <Label>{t("country")} *</Label>
                  <Popover open={countryOpen} onOpenChange={setCountryOpen}>
                    <PopoverTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        role="combobox"
                        aria-expanded={countryOpen}
                        className="w-full justify-between bg-white font-normal"
                      >
                        {selectedCountry
                          ? language === "ar"
                            ? selectedCountry.ar
                            : selectedCountry.en
                          : t("selectCountry")}
                        <ChevronsUpDown className="ms-2 h-4 w-4 shrink-0 opacity-50" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                      <Command
                        filter={(value, search) => {
                          const c = COUNTRIES.find((x) => x.code === value);
                          if (!c) return 0;
                          const q = search.toLowerCase();
                          return c.ar.includes(search) || c.en.toLowerCase().includes(q) ? 1 : 0;
                        }}
                      >
                        <CommandInput placeholder={t("searchCountry")} />
                        <CommandList>
                          <CommandEmpty>{t("noCountryFound")}</CommandEmpty>
                          <CommandGroup>
                            {COUNTRIES.map((c) => (
                              <CommandItem
                                key={c.code}
                                value={c.code}
                                onSelect={(val) => {
                                  setCountry(val);
                                  setCountryOpen(false);
                                }}
                              >
                                <Check
                                  className={`me-2 h-4 w-4 ${country === c.code ? "opacity-100" : "opacity-0"}`}
                                />
                                {language === "ar" ? c.ar : c.en}
                                <span className="ms-auto text-xs text-muted-foreground">
                                  {language === "ar" ? c.en : c.ar}
                                </span>
                              </CommandItem>
                            ))}
                          </CommandGroup>
                        </CommandList>
                      </Command>
                    </PopoverContent>
                  </Popover>
                </div>
                {/* المدينة (كتابة يدوية) */}
                <div className="space-y-2">
                  <Label htmlFor="city">{t("city")} *</Label>
                  <Input
                    id="city"
                    placeholder={t("enterCity")}
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                  />
                </div>
                {/* العنوان التفصيلي: 5 خانات إجبارية */}
                <div className="space-y-2">
                  <Label>{t("detailedAddress")} *</Label>
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      placeholder={t("flat")}
                      value={flat}
                      onChange={(e) => setFlat(e.target.value)}
                    />
                    <Input
                      placeholder={t("building")}
                      value={building}
                      onChange={(e) => setBuilding(e.target.value)}
                    />
                    <Input
                      placeholder={t("road")}
                      value={road}
                      onChange={(e) => setRoad(e.target.value)}
                    />
                    <Input
                      placeholder={t("block")}
                      value={block}
                      onChange={(e) => setBlock(e.target.value)}
                    />
                    <Input
                      className="col-span-2"
                      placeholder={t("area")}
                      value={area}
                      onChange={(e) => setArea(e.target.value)}
                    />
                  </div>
                </div>
                {/* تحديد الموقع الدقيق على الخريطة (إجباري) */}
                <div className="space-y-2">
                  <Label>{t("pickLocation")} *</Label>
                  <LocationPicker
                    value={location}
                    onChange={setLocation}
                    hint={t("tapMapToPick")}
                  />
                </div>
              </>
            )}
            <Button type="submit" className="w-full bg-sky-500 hover:bg-sky-600 text-white" disabled={pending}>
              {pending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin me-2" />
                  {t("loggingIn")}
                </>
              ) : mode === "login" ? (
                t("login")
              ) : (
                t("register")
              )}
            </Button>
          </form>
          <div className="mt-4 text-center space-y-2">
            <button
              type="button"
              className="text-sm text-sky-600 hover:underline"
              onClick={() => setMode((m) => (m === "login" ? "register" : "login"))}
            >
              {mode === "login" ? t("noAccount") : t("haveAccount")}
            </button>
            <div>
              <a href="/" className="text-xs text-muted-foreground hover:underline">
                {t("goToAdminLogin")}
              </a>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ==================== الشاشة الرئيسية بعد الدخول ====================
function CustomerHome({ token, customer, onLogout }: { token: string; customer: CustomerInfo; onLogout: () => void }) {
  const { t } = useLanguage();
  const utils = trpc.useUtils();
  const [tab, setTab] = useState<string>("track");
  const [soundEnabled, setSoundEnabled] = useState(getCustomerSoundPref);

  const logoutMutation = trpc.auth.customerLogout.useMutation();

  const { data: activeOrder, isLoading: activeLoading } = trpc.orders.customerActiveOrder.useQuery(
    { token },
    { refetchInterval: 10000 }
  );

  const { data: history } = trpc.orders.myHistory.useQuery({ token }, { refetchInterval: 30000 });

  const { data: pendingRating } = trpc.ratings.pendingForCustomer.useQuery(
    { token },
    { refetchInterval: 15000 }
  );

  // رصد تغيّر حالة الطلب النشط: toast مرئي + صوت دون تحديث الصفحة
  const lastStatusRef = useRef<{ orderId: number; status: string; driverId: number | null } | null>(null);
  const activeLoadedRef = useRef(false);
  useEffect(() => {
    if (activeLoading) return;
    const prev = lastStatusRef.current;

    if (activeOrder) {
      if (!activeLoadedRef.current) {
        // أول تحميل: حفظ المرجع فقط دون تنبيه
        lastStatusRef.current = { orderId: activeOrder.id, status: activeOrder.status, driverId: activeOrder.driverId ?? null };
        activeLoadedRef.current = true;
        return;
      }
      if (prev && prev.orderId === activeOrder.id && prev.status !== activeOrder.status) {
        // تغيّرت حالة الطلب نفسه
        const msg =
          activeOrder.status === "accepted"
            ? t("orderAcceptedNotif")
            : activeOrder.status === "in_delivery"
              ? t("orderInDeliveryNotif")
              : null;
        if (msg) {
          toast.success(t("orderStatusUpdated"), { description: msg, duration: 8000 });
          if (getCustomerSoundPref()) {
            if (activeOrder.status === "accepted") playAcceptedSound();
            else playArrivingSound();
          }
        }
      }
      // رصد تحويل الطلب لمندوب آخر (نفس الطلب، تغيّر المندوب وهو مسند مسبقاً)
      if (
        prev &&
        prev.orderId === activeOrder.id &&
        prev.driverId !== null &&
        activeOrder.driverId !== null &&
        prev.driverId !== activeOrder.driverId
      ) {
        toast.info(t("orderStatusUpdated"), {
          description: `${t("driverChangedNotif")}: ${activeOrder.driverName ?? ""}`,
          duration: 10000,
        });
        if (getCustomerSoundPref()) playAcceptedSound();
      }
      lastStatusRef.current = { orderId: activeOrder.id, status: activeOrder.status, driverId: activeOrder.driverId ?? null };
    } else {
      // لا يوجد طلب نشط الآن — إن كان هناك طلب سابق فقد سُلّم أو أُلغي
      if (activeLoadedRef.current && prev) {
        utils.orders.myHistory
          .fetch({ token })
          .then((hist) => {
            const finished = hist?.find((o) => o.id === prev.orderId);
            if (!finished) return;
            if (finished.status === "delivered") {
              toast.success(t("orderStatusUpdated"), { description: t("orderDeliveredNotif"), duration: 10000 });
              if (getCustomerSoundPref()) playDeliveredSound();
            } else if (finished.status === "cancelled" && prev.status !== "new") {
              // الإلغاء من الإدارة (إلغاء العميل نفسه يعرض toast خاصاً به)
              toast.error(t("orderStatusUpdated"), { description: t("orderCancelledNotif"), duration: 8000 });
              if (getCustomerSoundPref()) playStatusSound();
            }
            utils.orders.myHistory.invalidate();
            utils.ratings.pendingForCustomer.invalidate();
          })
          .catch(() => {});
      }
      lastStatusRef.current = null;
      activeLoadedRef.current = true;
    }
  }, [activeOrder, activeLoading, t, token, utils]);

  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    try {
      localStorage.setItem("customer_notification_sound", next ? "on" : "off");
    } catch {}
    if (next) playStatusSound();
  };

  const handleLogout = () => {
    logoutMutation.mutate({ token });
    onLogout();
  };

  return (
    <div className="min-h-screen pb-10">
      {/* الشريط العلوي */}
      <header className="bg-white/80 backdrop-blur border-b border-sky-100 sticky top-0 z-10">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-sky-500 flex items-center justify-center">
              <ShoppingBag className="w-5 h-5 text-white" />
            </div>
            <div>
              <p className="font-bold text-sm">{customer.name}</p>
              <p className="text-xs text-muted-foreground" dir="ltr">{customer.phone}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <LanguageSwitcher />
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleSound}
              title={soundEnabled ? t("soundOn") : t("soundOff")}
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4 text-sky-600" />
              ) : (
                <VolumeX className="w-4 h-4 text-muted-foreground" />
              )}
            </Button>
            <Button variant="ghost" size="icon" onClick={handleLogout} title={t("logout")}>
              <LogOut className="w-4 h-4 text-red-500" />
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 mt-4">
        {/* بطاقات التواصل الاجتماعي */}
        <div className="grid grid-cols-3 gap-3 mb-4">
          <a
            href="https://chat.whatsapp.com/KwEHpLk8U3YHc4Pjdrp4yy"
            target="_blank"
            rel="noopener noreferrer"
            className="relative overflow-hidden rounded-2xl border-0 bg-gradient-to-br from-emerald-600 via-emerald-500 to-green-400 text-white shadow-lg shadow-emerald-200 transition-transform hover:-translate-y-0.5 active:scale-[0.97]"
          >
            <div className="absolute -top-6 -end-6 h-20 w-20 rounded-full bg-white/15 blur-xl" />
            <div className="relative p-4 flex flex-col items-center justify-center gap-1.5">
              <svg viewBox="0 0 24 24" className="w-7 h-7 fill-white" aria-hidden="true">
                <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.52.149-.174.198-.298.297-.497.1-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
              </svg>
              <span className="text-xs font-bold">WhatsApp</span>
            </div>
          </a>
          <a
            href="https://www.instagram.com/masderco"
            target="_blank"
            rel="noopener noreferrer"
            className="relative overflow-hidden rounded-2xl border-0 bg-gradient-to-br from-purple-600 via-pink-500 to-orange-400 text-white shadow-lg shadow-pink-200 transition-transform hover:-translate-y-0.5 active:scale-[0.97]"
          >
            <div className="absolute -top-6 -end-6 h-20 w-20 rounded-full bg-white/15 blur-xl" />
            <div className="relative p-4 flex flex-col items-center justify-center gap-1.5">
              <svg viewBox="0 0 24 24" className="w-7 h-7 fill-white" aria-hidden="true">
                <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zm0 10.162a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z" />
              </svg>
              <span className="text-xs font-bold">Instagram</span>
            </div>
          </a>
          <a
            href="https://www.tiktok.com/@masderco"
            target="_blank"
            rel="noopener noreferrer"
            className="relative overflow-hidden rounded-2xl border-0 bg-gradient-to-br from-slate-900 via-slate-800 to-slate-600 text-white shadow-lg shadow-slate-300 transition-transform hover:-translate-y-0.5 active:scale-[0.97]"
          >
            <div className="absolute -top-6 -end-6 h-20 w-20 rounded-full bg-white/15 blur-xl" />
            <div className="relative p-4 flex flex-col items-center justify-center gap-1.5">
              <svg viewBox="0 0 24 24" className="w-7 h-7 fill-white" aria-hidden="true">
                <path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" />
              </svg>
              <span className="text-xs font-bold">TikTok</span>
            </div>
          </a>
        </div>

        <Tabs value={tab} onValueChange={setTab} className="w-full">
          <TabsList className="w-full grid grid-cols-3 bg-sky-100">
            <TabsTrigger value="new" className="data-[state=active]:bg-white">
              <Package className="w-4 h-4 me-1" />
              {t("newOrder")}
            </TabsTrigger>
            <TabsTrigger value="track" className="data-[state=active]:bg-white">
              <Truck className="w-4 h-4 me-1" />
              {t("trackMyOrder")}
            </TabsTrigger>
            <TabsTrigger value="address" className="data-[state=active]:bg-white">
              <MapPin className="w-4 h-4 me-1" />
              {t("myAddress")}
            </TabsTrigger>
          </TabsList>

          {/* طلب جديد */}
          <TabsContent value="new" className="mt-4">
            <NewOrderForm
              token={token}
              hasActiveOrder={!!activeOrder}
              onCreated={() => {
                utils.orders.customerActiveOrder.invalidate();
                setTab("track");
              }}
            />
          </TabsContent>

          {/* تتبع طلبي */}
          <TabsContent value="track" className="mt-4 space-y-4">
            {/* بطاقة تقييم المندوب بعد التسليم */}
            {pendingRating && (
              <RatingCard
                token={token}
                pending={pendingRating}
                onDone={() => {
                  utils.ratings.pendingForCustomer.invalidate();
                }}
              />
            )}
            {activeLoading ? (
              <div className="flex justify-center py-10">
                <Loader2 className="w-6 h-6 animate-spin text-sky-500" />
              </div>
            ) : activeOrder ? (
              <TrackingCard
                order={activeOrder}
                token={token}
                onCancelled={() => {
                  utils.orders.customerActiveOrder.invalidate();
                  utils.orders.myHistory.invalidate();
                }}
              />
            ) : (
              <Card className="border-0 shadow-sm">
                <CardContent className="py-12 text-center text-muted-foreground">
                  <Truck className="w-10 h-10 mx-auto mb-3 opacity-40" />
                  <p className="text-sm">{t("noActiveOrderCustomer")}</p>
                  <p className="text-xs mt-1">{t("createFirstOrder")}</p>
                </CardContent>
              </Card>
            )}

            {/* سجل الطلبات */}
            {history && history.length > 0 && (
              <Card className="border-0 shadow-sm">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <History className="w-4 h-4 text-sky-500" />
                    {t("myOrdersHistory")}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {history.slice(0, 10).map((o) => (
                    <div key={o.id} className="text-sm border-b border-sky-50 pb-2 last:border-0 last:pb-0 space-y-1">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="font-medium text-sky-700">{o.orderNumber}</p>
                          <p className="text-xs text-muted-foreground">
                            {o.createdAt ? new Date(o.createdAt).toLocaleString() : ""}
                          </p>
                        </div>
                        <StatusBadge status={o.status} />
                      </div>
                      {/* رقم الفاتورة وطريقة الدفع للطلبات المسلّمة - للشفافية */}
                      {o.status === "delivered" && (o.invoiceNumber || o.paymentMethod) && (
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground bg-sky-50/70 rounded-lg px-2.5 py-1.5">
                          {o.invoiceNumber && (
                            <span className="inline-flex items-center gap-1">
                              <Receipt className="w-3.5 h-3.5 text-sky-500" />
                              {t("invoiceNumber")}: <span className="font-medium text-foreground" dir="ltr">{o.invoiceNumber}</span>
                            </span>
                          )}
                          {o.paymentMethod && (
                            <span className="inline-flex items-center gap-1">
                              <CreditCard className="w-3.5 h-3.5 text-green-600" />
                              {t("paymentMethod")}: <PaymentMethodBadge method={o.paymentMethod} />
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}
          </TabsContent>

          {/* تعديل العنوان والموقع */}
          <TabsContent value="address" className="mt-4">
            <EditAddressForm token={token} />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}

// شارة طريقة الدفع في سجل الطلبات
function PaymentMethodBadge({ method }: { method: string }) {
  const { t } = useLanguage();
  const map: Record<string, { label: string; cls: string }> = {
    deferred: { label: t("payDeferred"), cls: "bg-purple-100 text-purple-700" },
    card: { label: t("payCard"), cls: "bg-blue-100 text-blue-700" },
    benefit: { label: t("payBenefit"), cls: "bg-rose-100 text-rose-700" },
    cash: { label: t("payCash"), cls: "bg-green-100 text-green-700" },
  };
  const item = map[method] ?? { label: method, cls: "bg-gray-100 text-gray-700" };
  return <Badge className={`${item.cls} border-0 text-[11px] px-1.5 py-0`}>{item.label}</Badge>;
}

// ==================== نموذج تعديل العنوان والموقع ====================
function EditAddressForm({ token }: { token: string }) {
  const { t, language } = useLanguage();
  const utils = trpc.useUtils();
  const { data: profile, isLoading } = trpc.auth.customerProfile.useQuery({ token });

  const [country, setCountry] = useState("");
  const [countryOpen, setCountryOpen] = useState(false);
  const [city, setCity] = useState("");
  const [flat, setFlat] = useState("");
  const [building, setBuilding] = useState("");
  const [road, setRoad] = useState("");
  const [block, setBlock] = useState("");
  const [area, setArea] = useState("");
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [initialized, setInitialized] = useState(false);

  // تعبئة النموذج مسبقاً من بيانات العميل الحالية (مرة واحدة)
  useEffect(() => {
    if (profile && !initialized) {
      // بعض السجلات القديمة تخزّن اسم الدولة (عربي/إنجليزي) بدل الكود — نحوّلها للكود
      const rawCountry = profile.country ?? "";
      const matched = COUNTRIES.find(
        (c) => c.code === rawCountry || c.ar === rawCountry || c.en === rawCountry
      );
      setCountry(matched?.code ?? rawCountry);
      setCity(profile.city ?? "");
      setFlat(profile.flat ?? "");
      setBuilding(profile.building ?? "");
      setRoad(profile.road ?? "");
      setBlock(profile.block ?? "");
      setArea(profile.area ?? "");
      if (profile.locationLat && profile.locationLng) {
        setLocation({ lat: Number(profile.locationLat), lng: Number(profile.locationLng) });
      }
      setInitialized(true);
    }
  }, [profile, initialized]);

  const updateMutation = trpc.auth.customerUpdateAddress.useMutation({
    onSuccess: () => {
      toast.success(t("addressUpdated"));
      utils.auth.customerProfile.invalidate();
    },
    onError: (err) => toast.error(err.message || t("error")),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!country) {
      toast.error(t("countryRequired"));
      return;
    }
    if (!city.trim()) {
      toast.error(t("cityRequired"));
      return;
    }
    if (!flat.trim() || !building.trim() || !road.trim() || !block.trim() || !area.trim()) {
      toast.error(t("addressFieldsRequired"));
      return;
    }
    if (!location) {
      toast.error(t("locationRequired"));
      return;
    }
    updateMutation.mutate({
      token,
      country,
      city: city.trim(),
      flat: flat.trim(),
      building: building.trim(),
      road: road.trim(),
      block: block.trim(),
      area: area.trim(),
      locationLat: location.lat,
      locationLng: location.lng,
    });
  };

  if (isLoading) {
    return (
      <div className="flex justify-center py-10">
        <Loader2 className="w-6 h-6 animate-spin text-sky-500" />
      </div>
    );
  }

  const selectedCountry = COUNTRIES.find((c) => c.code === country);

  return (
    <Card className="border-0 shadow-sm">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm flex items-center gap-2">
          <MapPin className="w-4 h-4 text-sky-500" />
          {t("editAddress")}
        </CardTitle>
        <p className="text-xs text-muted-foreground">{t("editAddressDesc")}</p>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* اختيار الدولة (قائمة قابلة للبحث) */}
          <div className="space-y-2">
            <Label>{t("country")} *</Label>
            <Popover open={countryOpen} onOpenChange={setCountryOpen}>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  role="combobox"
                  aria-expanded={countryOpen}
                  className="w-full justify-between bg-white font-normal"
                >
                  {selectedCountry
                    ? language === "ar"
                      ? selectedCountry.ar
                      : selectedCountry.en
                    : t("selectCountry")}
                  <ChevronsUpDown className="ms-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                <Command
                  filter={(value, search) => {
                    const c = COUNTRIES.find((x) => x.code === value);
                    if (!c) return 0;
                    const q = search.toLowerCase();
                    return c.ar.includes(search) || c.en.toLowerCase().includes(q) ? 1 : 0;
                  }}
                >
                  <CommandInput placeholder={t("searchCountry")} />
                  <CommandList>
                    <CommandEmpty>{t("noCountryFound")}</CommandEmpty>
                    <CommandGroup>
                      {COUNTRIES.map((c) => (
                        <CommandItem
                          key={c.code}
                          value={c.code}
                          onSelect={(val) => {
                            setCountry(val);
                            setCountryOpen(false);
                          }}
                        >
                          <Check className={`me-2 h-4 w-4 ${country === c.code ? "opacity-100" : "opacity-0"}`} />
                          {language === "ar" ? c.ar : c.en}
                          <span className="ms-auto text-xs text-muted-foreground">
                            {language === "ar" ? c.en : c.ar}
                          </span>
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
          </div>
          {/* المدينة */}
          <div className="space-y-2">
            <Label htmlFor="edit-city">{t("city")} *</Label>
            <Input
              id="edit-city"
              placeholder={t("enterCity")}
              value={city}
              onChange={(e) => setCity(e.target.value)}
            />
          </div>
          {/* العنوان التفصيلي */}
          <div className="space-y-2">
            <Label>{t("detailedAddress")} *</Label>
            <div className="grid grid-cols-2 gap-2">
              <Input placeholder={t("flat")} value={flat} onChange={(e) => setFlat(e.target.value)} />
              <Input placeholder={t("building")} value={building} onChange={(e) => setBuilding(e.target.value)} />
              <Input placeholder={t("road")} value={road} onChange={(e) => setRoad(e.target.value)} />
              <Input placeholder={t("block")} value={block} onChange={(e) => setBlock(e.target.value)} />
              <Input className="col-span-2" placeholder={t("area")} value={area} onChange={(e) => setArea(e.target.value)} />
            </div>
          </div>
          {/* تحديد الموقع الدقيق على الخريطة */}
          <div className="space-y-2">
            <Label>{t("pickLocation")} *</Label>
            <LocationPicker value={location} onChange={setLocation} hint={t("tapMapToPick")} />
          </div>
          <Button type="submit" className="w-full bg-sky-500 hover:bg-sky-600 text-white" disabled={updateMutation.isPending}>
            {updateMutation.isPending ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin me-2" />
                {t("loading")}
              </>
            ) : (
              <>
                <Check className="w-4 h-4 me-1" />
                {t("saveChanges")}
              </>
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

// ==================== نموذج إنشاء طلب ====================
function NewOrderForm({ token, hasActiveOrder, onCreated }: { token: string; hasActiveOrder: boolean; onCreated: () => void }) {
  const { t, language } = useLanguage();
  const [products, setProducts] = useState("");
  const [notes, setNotes] = useState("");
  const [fulfillmentType, setFulfillmentType] = useState<"delivery" | "pickup">("delivery");
  // خيار العنوان المخصص لهذا الطلب فقط
  const [useCustom, setUseCustom] = useState(false);
  const [customFlat, setCustomFlat] = useState("");
  const [customBuilding, setCustomBuilding] = useState("");
  const [customRoad, setCustomRoad] = useState("");
  const [customBlock, setCustomBlock] = useState("");
  const [customArea, setCustomArea] = useState("");
  const [customCity, setCustomCity] = useState("");
  const [customLocation, setCustomLocation] = useState<{ lat: number; lng: number } | null>(null);

  // بيانات العميل المسجلة لعرض عنوان التوصيل تلقائياً
  const { data: profile } = trpc.auth.customerProfile.useQuery({ token }, { enabled: !!token });
  // بيانات المحل (تظهر عند اختيار الاستلام من المحل)
  const { data: storeInfo } = trpc.settings.storeInfo.useQuery(undefined, {
    enabled: fulfillmentType === "pickup",
  });

  const registeredAddress = profile
    ? [
        profile.flat ? `${t("flat")} ${profile.flat}` : null,
        profile.building ? `${t("building")} ${profile.building}` : null,
        profile.road ? `${t("road")} ${profile.road}` : null,
        profile.block ? `${t("block")} ${profile.block}` : null,
        profile.area || null,
        profile.city || null,
      ]
        .filter(Boolean)
        .join("، ")
    : "";
  const hasCompleteAddress = !!registeredAddress && !!profile?.locationLat && !!profile?.locationLng;

  const createMutation = trpc.orders.create.useMutation({
    onSuccess: () => {
      toast.success(t("orderCreated"));
      setProducts("");
      setNotes("");
      setUseCustom(false);
      setCustomFlat("");
      setCustomBuilding("");
      setCustomRoad("");
      setCustomBlock("");
      setCustomArea("");
      setCustomCity("");
      setCustomLocation(null);
      onCreated();
    },
    onError: (err) => {
      toast.error(err.message === "لديك طلب نشط بالفعل" ? t("youHaveActiveOrderCustomer") : err.message);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!products.trim()) {
      toast.error(t("productsRequired"));
      return;
    }
    const usingCustom = fulfillmentType === "delivery" && useCustom;
    if (usingCustom) {
      const hasCustomDetails = [customFlat, customBuilding, customRoad, customBlock, customArea, customCity].some(
        (v) => v.trim() !== ""
      );
      if (!hasCustomDetails || !customLocation) {
        toast.error(t("customAddressIncomplete"));
        return;
      }
    } else if (fulfillmentType === "delivery" && !hasCompleteAddress) {
      toast.error(t("completeAddressFirst"));
      return;
    }
    createMutation.mutate({
      token,
      products: products.trim(),
      notes: notes.trim() || undefined,
      fulfillmentType,
      customAddress: usingCustom && customLocation
        ? {
            flat: customFlat.trim() || undefined,
            building: customBuilding.trim() || undefined,
            road: customRoad.trim() || undefined,
            block: customBlock.trim() || undefined,
            area: customArea.trim() || undefined,
            city: customCity.trim() || undefined,
            lat: customLocation.lat,
            lng: customLocation.lng,
          }
        : undefined,
    });
  };

  if (hasActiveOrder) {
    return (
      <Card className="border-0 shadow-sm">
        <CardContent className="py-12 text-center text-muted-foreground">
          <Timer className="w-10 h-10 mx-auto mb-3 opacity-40" />
          <p className="text-sm">{t("youHaveActiveOrderCustomer")}</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-0 shadow-sm">
      <CardContent className="p-4">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="products">{t("productsLabel")}</Label>
            <Textarea
              id="products"
              placeholder={t("productsPlaceholder")}
              value={products}
              onChange={(e) => setProducts(e.target.value)}
              rows={3}
            />
          </div>
          {/* طريقة الاستلام */}
          <div className="space-y-2">
            <Label>{t("fulfillmentType")}</Label>
            <Select value={fulfillmentType} onValueChange={(v) => setFulfillmentType(v as "delivery" | "pickup")}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="delivery">
                  <span className="inline-flex items-center gap-2">
                    <Truck className="w-4 h-4 text-sky-500" />
                    {t("deliverOrder")}
                  </span>
                </SelectItem>
                <SelectItem value="pickup">
                  <span className="inline-flex items-center gap-2">
                    <Store className="w-4 h-4 text-orange-500" />
                    {t("pickupFromStore")}
                  </span>
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
          {/* عنوان الاستلام من المحل */}
          {fulfillmentType === "pickup" && (
            <div className="rounded-xl border bg-amber-50/60 p-3 space-y-2">
              <div className="flex items-center gap-1.5 text-sm font-medium text-amber-800">
                <Store className="w-4 h-4" />
                {t("storePickupInfo")}
              </div>
              {storeInfo && storeInfo.address ? (
                <>
                  <p className="text-sm text-slate-700">{storeInfo.address}</p>
                  {storeInfo.lat != null && storeInfo.lng != null && (
                    <>
                      <LocationPicker
                        value={{ lat: storeInfo.lat, lng: storeInfo.lng }}
                        onChange={() => {}}
                        readOnly
                      />
                      <a
                        href={`https://www.google.com/maps/dir/?api=1&destination=${storeInfo.lat},${storeInfo.lng}`}
                        target="_blank"
                        rel="noreferrer"
                        className="block"
                      >
                        <Button type="button" variant="outline" size="sm" className="w-full border-amber-200 text-amber-700">
                          <MapPin className="w-4 h-4 me-1" />
                          {t("openInMaps")}
                        </Button>
                      </a>
                    </>
                  )}
                </>
              ) : (
                <p className="text-xs text-muted-foreground">
                  {language === "ar"
                    ? "لم تحدد الإدارة عنوان المحل بعد — تواصل مع المحل لمعرفة موقع الاستلام"
                    : "The store address has not been set yet — contact the store for pickup location"}
                </p>
              )}
            </div>
          )}
          {/* عنوان التوصيل من بيانات العميل المسجلة */}
          {fulfillmentType === "delivery" && !useCustom && (
            <div className="rounded-xl border bg-sky-50/60 p-3 space-y-1">
              <div className="flex items-center gap-1.5 text-sm font-medium text-sky-800">
                <MapPin className="w-4 h-4" />
                {t("registeredAddress")}
              </div>
              {hasCompleteAddress ? (
                <>
                  <p className="text-sm text-slate-700">{registeredAddress}</p>
                  <p className="text-xs text-muted-foreground">{t("registeredAddressHint")}</p>
                </>
              ) : (
                <p className="text-xs text-rose-600">{t("completeAddressFirst")}</p>
              )}
            </div>
          )}
          {/* خيار العنوان المخصص لهذا الطلب فقط */}
          {fulfillmentType === "delivery" && (
            <div className="space-y-3">
              <label className="flex items-center gap-2 text-sm cursor-pointer select-none">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-sky-500"
                  checked={useCustom}
                  onChange={(e) => setUseCustom(e.target.checked)}
                />
                <span>{t("useCustomAddress")}</span>
              </label>
              {useCustom && (
                <div className="rounded-xl border bg-slate-50 p-3 space-y-3">
                  <p className="text-xs text-muted-foreground">{t("customAddressHint")}</p>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label className="text-xs">{t("flat")}</Label>
                      <Input value={customFlat} onChange={(e) => setCustomFlat(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">{t("building")}</Label>
                      <Input value={customBuilding} onChange={(e) => setCustomBuilding(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">{t("road")}</Label>
                      <Input value={customRoad} onChange={(e) => setCustomRoad(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">{t("block")}</Label>
                      <Input value={customBlock} onChange={(e) => setCustomBlock(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">{t("area")}</Label>
                      <Input value={customArea} onChange={(e) => setCustomArea(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">{t("city")}</Label>
                      <Input value={customCity} onChange={(e) => setCustomCity(e.target.value)} />
                    </div>
                  </div>
                  <LocationPicker
                    key={`custom-${fulfillmentType}-${useCustom}`}
                    value={customLocation}
                    onChange={setCustomLocation}
                    hint={t("tapMapToPick")}
                  />
                </div>
              )}
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="notes">{t("notes")}</Label>
            <Textarea
              id="notes"
              placeholder={t("notesPlaceholder")}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
            />
          </div>
          <Button type="submit" className="w-full bg-sky-500 hover:bg-sky-600 text-white" disabled={createMutation.isPending}>
            {createMutation.isPending ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin me-2" />
                {t("submittingOrder")}
              </>
            ) : (
              <>
                <Package className="w-4 h-4 me-1" />
                {t("submitOrder")}
              </>
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

// ==================== بطاقة التتبع مع العداد ====================
const STATUS_STEPS = ["new", "accepted", "in_delivery", "delivered"] as const;

// خريطة تتبع حي لموقع المندوب أثناء التوصيل (marker مندوب 🛵 + منزل العميل 🏠)
function DriverLiveMap({
  driverPos,
  customerPos,
  driverName,
}: {
  driverPos: { lat: number; lng: number };
  customerPos: { lat: number; lng: number } | null;
  driverName: string | null;
}) {
  const { t, language } = useLanguage();
  const mapRef = useRef<google.maps.Map | null>(null);
  const driverMarkerRef = useRef<google.maps.marker.AdvancedMarkerElement | null>(null);
  const homeMarkerRef = useRef<google.maps.marker.AdvancedMarkerElement | null>(null);
  const directionsRendererRef = useRef<google.maps.DirectionsRenderer | null>(null);
  const lastRouteOriginRef = useRef<{ lat: number; lng: number } | null>(null);
  const [routeInfo, setRouteInfo] = useState<{ etaText: string; distText: string } | null>(null);

  // رسم مسار الطريق الفعلي عبر DirectionsService وتحديثه عند تغيّر موقع المندوب
  const updateRoute = (map: google.maps.Map) => {
    if (!customerPos || !window.google?.maps?.DirectionsService) return;
    // تجنب إعادة الطلب إذا لم يتغير موقع المندوب فعلياً (> ~30م)
    const prev = lastRouteOriginRef.current;
    if (
      prev &&
      haversineKm(prev.lat, prev.lng, driverPos.lat, driverPos.lng) < 0.03
    )
      return;
    lastRouteOriginRef.current = { lat: driverPos.lat, lng: driverPos.lng };
    const svc = new google.maps.DirectionsService();
    svc.route(
      {
        origin: driverPos,
        destination: customerPos,
        travelMode: google.maps.TravelMode.DRIVING,
      },
      (result, status) => {
        if (status !== google.maps.DirectionsStatus.OK || !result) return;
        if (!directionsRendererRef.current) {
          directionsRendererRef.current = new google.maps.DirectionsRenderer({
            map,
            suppressMarkers: true, // نستخدم 🛵 و 🏠 الخاصة بنا
            preserveViewport: true,
            polylineOptions: {
              strokeColor: "#0ea5e9",
              strokeWeight: 5,
              strokeOpacity: 0.85,
            },
          });
        }
        directionsRendererRef.current.setDirections(result);
        const leg = result.routes?.[0]?.legs?.[0];
        if (leg?.duration && leg?.distance) {
          setRouteInfo({ etaText: leg.duration.text, distText: leg.distance.text });
        }
      }
    );
  };

  // تحديث marker المندوب عند كل تغيّر بالموقع (polling كل 10 ثوانٍ)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !window.google?.maps?.marker) return;
    if (driverMarkerRef.current) {
      driverMarkerRef.current.position = driverPos;
    } else {
      const pin = document.createElement("div");
      pin.textContent = "🛵";
      pin.style.fontSize = "26px";
      driverMarkerRef.current = new google.maps.marker.AdvancedMarkerElement({
        map,
        position: driverPos,
        content: pin,
        title: driverName ?? "",
      });
    }
    if (customerPos && !homeMarkerRef.current) {
      const pin = document.createElement("div");
      pin.textContent = "🏠";
      pin.style.fontSize = "26px";
      homeMarkerRef.current = new google.maps.marker.AdvancedMarkerElement({
        map,
        position: customerPos,
      });
    }
    updateRoute(map);
  }, [driverPos.lat, driverPos.lng, customerPos?.lat, customerPos?.lng, driverName]);

  const distKm = customerPos
    ? haversineKm(driverPos.lat, driverPos.lng, customerPos.lat, customerPos.lng)
    : null;

  return (
    <div>
      <p className="text-xs font-medium text-muted-foreground mb-2 flex items-center gap-1.5">
        <Truck className="w-3.5 h-3.5 text-sky-500" />
        {t("driverLiveLocation")}
      </p>
      <MapView
        className="h-56 rounded-xl border overflow-hidden"
        initialCenter={driverPos}
        initialZoom={13}
        onMapReady={(map: google.maps.Map) => {
          mapRef.current = map;
          setTimeout(() => {
            google.maps.event.trigger(map, "resize");
            if (customerPos) {
              const bounds = new google.maps.LatLngBounds();
              bounds.extend(driverPos);
              bounds.extend(customerPos);
              map.fitBounds(bounds, 50);
            } else {
              map.setCenter(driverPos);
            }
            updateRoute(map);
          }, 0);
        }}
      />
      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1">
        {routeInfo && (
          <p className="text-xs text-muted-foreground flex items-center gap-1.5">
            <Timer className="w-3.5 h-3.5 text-emerald-500" />
            {t("etaLabel")}: <span className="font-semibold text-foreground" dir="ltr">{routeInfo.etaText}</span>
          </p>
        )}
        {routeInfo ? (
          <p className="text-xs text-muted-foreground flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-orange-500" />
            {t("distanceFromYou")}: <span className="font-semibold text-foreground" dir="ltr">{routeInfo.distText}</span>
          </p>
        ) : (
          distKm != null && (
            <p className="text-xs text-muted-foreground flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-orange-500" />
              {t("distanceFromYou")}: <span className="font-semibold text-foreground" dir="ltr">{formatDistance(distKm, language)}</span>
            </p>
          )
        )}
      </div>
    </div>
  );
}

function TrackingCard({
  order,
  token,
  onCancelled,
}: {
  order: NonNullable<ReturnType<typeof useActiveOrderType>>;
  token: string;
  onCancelled: () => void;
}) {
  const { t, dir } = useLanguage();
  const currentIndex = STATUS_STEPS.indexOf(order.status as (typeof STATUS_STEPS)[number]);

  const cancelMutation = trpc.orders.customerCancel.useMutation({
    onSuccess: () => {
      toast.success(t("orderCancelledByYou"));
      onCancelled();
    },
    onError: (err) => {
      toast.error(err.message === "لا يمكن إلغاء الطلب بعد قبوله من مندوب" ? t("cannotCancelAccepted") : err.message);
      onCancelled();
    },
  });

  const stepLabels: Record<string, string> = {
    new: t("statusNew"),
    accepted: t("statusAccepted"),
    in_delivery: t("statusInDelivery"),
    delivered: t("statusDelivered"),
  };

  const stepIcons = [Package, CheckCircle2, Truck, PackageCheck];

  return (
    <Card className="border-0 shadow-sm">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base text-sky-700">{order.orderNumber}</CardTitle>
          <StatusBadge status={order.status} />
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* مراحل الطلب */}
        <div>
          <p className="text-xs font-medium text-muted-foreground mb-3">{t("orderProgress")}</p>
          <div className="flex items-center">
            {STATUS_STEPS.map((step, i) => {
              const Icon = stepIcons[i];
              const done = i <= currentIndex;
              return (
                <div key={step} className="flex-1 flex flex-col items-center relative">
                  {i > 0 && (
                    <div
                      className={`absolute top-4 h-0.5 w-full ${i <= currentIndex ? "bg-sky-500" : "bg-sky-100"}`}
                      style={{ insetInlineStart: "-50%" }}
                    />
                  )}
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center z-10 ${
                      done ? "bg-sky-500 text-white" : "bg-sky-100 text-sky-400"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className={`text-[10px] mt-1 text-center ${done ? "text-sky-700 font-medium" : "text-muted-foreground"}`}>
                    {stepLabels[step]}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* العداد */}
        {order.status === "new" ? (
          <div className="flex items-center gap-2 bg-sky-50 rounded-xl p-3 text-sm text-sky-700">
            <Clock className="w-4 h-4 animate-pulse" />
            {t("waitingAcceptance")}
          </div>
        ) : order.acceptedAt ? (
          <ElapsedTimer since={new Date(order.acceptedAt).getTime()} running={order.status !== "delivered"} endAt={order.deliveredAt ? new Date(order.deliveredAt).getTime() : undefined} />
        ) : null}

        {/* تفاصيل الطلب */}
        <div className="space-y-1 text-xs text-muted-foreground">
          <p className="text-sm text-foreground">{order.products}</p>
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

        {/* بيانات المندوب */}
        {order.driverName && (
          <div className="bg-sky-50 rounded-xl p-3 space-y-2.5">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-sky-500 flex items-center justify-center text-white text-xs font-bold">
                {order.driverName.charAt(0)}
              </div>
              <div>
                <p className="text-sm font-medium inline-flex items-center gap-1.5">
                  {order.driverName}
                  {order.driverRatingAverage != null && (
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700 text-[11px] font-semibold">
                      <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                      {Number(order.driverRatingAverage).toFixed(1)}
                    </span>
                  )}
                </p>
                <p className="text-xs text-muted-foreground">{t("yourDriver")}</p>
              </div>
            </div>
            {order.driverPhone && (
              <div className="grid grid-cols-3 gap-1.5">
                <a href={`tel:${order.driverPhone}`} className="min-w-0">
                  <Button size="sm" variant="outline" className="bg-white w-full px-1.5">
                    <Phone className="w-3.5 h-3.5 me-1 shrink-0" />
                    <span className="truncate text-xs">{t("callDriver")}</span>
                  </Button>
                </a>
                <a
                  href={buildWhatsAppUrl(order.driverPhone)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-w-0"
                >
                  <Button
                    size="sm"
                    variant="outline"
                    className="w-full px-1.5 bg-green-50 border-green-300 text-green-700 hover:bg-green-100 hover:text-green-800"
                  >
                    <Phone className="w-3.5 h-3.5 me-1 shrink-0" />
                    <span className="truncate text-xs">{t("whatsappCallDriver")}</span>
                  </Button>
                </a>
                <a
                  href={buildWhatsAppUrl(order.driverPhone, t("whatsappPrefillDriver").replace("{orderNumber}", order.orderNumber))}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-w-0"
                >
                  <Button
                    size="sm"
                    variant="outline"
                    className="w-full px-1.5 bg-green-50 border-green-300 text-green-700 hover:bg-green-100 hover:text-green-800"
                  >
                    <MessageCircle className="w-3.5 h-3.5 me-1 shrink-0" />
                    <span className="truncate text-xs">{t("whatsappMessageDriver")}</span>
                  </Button>
                </a>
              </div>
            )}
          </div>
        )}

        {/* زر مشاركة تفاصيل الطلب ورابط التتبع عبر واتساب */}
        <a
          href={buildWhatsAppShareUrl(
            [
              t("shareOrderIntro"),
              `${t("shareOrderNumber")}: ${order.orderNumber}`,
              `${t("shareOrderStatus")}: ${stepLabels[order.status] ?? order.status}`,
              `${t("shareOrderProducts")}: ${order.products}`,
              `${t("pickupFrom")}: ${order.pickupAddress}`,
              `${t("deliverTo")}: ${order.deliveryAddress}`,
              order.driverName ? `${t("yourDriver")}: ${order.driverName}` : "",
              "",
              `${t("shareTrackingLink")}: ${window.location.origin}/customer`,
            ]
              .filter(Boolean)
              .join("\n")
          )}
          target="_blank"
          rel="noopener noreferrer"
          className="block"
        >
          <Button
            variant="outline"
            className="w-full bg-green-50 border-green-300 text-green-700 hover:bg-green-100 hover:text-green-800"
          >
            <Share2 className="w-4 h-4 me-1" />
            {t("shareOrderWhatsapp")}
          </Button>
        </a>

        {/* خريطة تتبع المندوب أثناء التوصيل */}
        {order.status === "in_delivery" &&
          order.driverLat != null &&
          order.driverLng != null && (
            <DriverLiveMap
              driverPos={{ lat: Number(order.driverLat), lng: Number(order.driverLng) }}
              customerPos={
                order.deliveryLat != null && order.deliveryLng != null
                  ? { lat: Number(order.deliveryLat), lng: Number(order.deliveryLng) }
                  : null
              }
              driverName={order.driverName}
            />
          )}

        {/* زر إلغاء الطلب - متاح فقط بحالة جديد قبل قبول أي مندوب */}
        {order.status === "new" && (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                variant="outline"
                className="w-full border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700 bg-white"
                disabled={cancelMutation.isPending}
              >
                {cancelMutation.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin me-1" />
                ) : (
                  <Ban className="w-4 h-4 me-1" />
                )}
                {t("cancelMyOrder")}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent dir={dir}>
              <AlertDialogHeader>
                <AlertDialogTitle>{t("cancelOrderConfirmTitle")}</AlertDialogTitle>
                <AlertDialogDescription>{t("cancelOrderConfirmDesc")}</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{t("keepOrder")}</AlertDialogCancel>
                <AlertDialogAction
                  className="bg-red-600 hover:bg-red-700 text-white"
                  onClick={() => cancelMutation.mutate({ token, orderId: order.id })}
                >
                  {t("confirmCancelOrder")}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </CardContent>
    </Card>
  );
}

// عداد الوقت المنقضي منذ قبول الطلب
function ElapsedTimer({ since, running, endAt }: { since: number; running: boolean; endAt?: number }) {
  const { t } = useLanguage();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [running]);

  const end = running ? now : (endAt ?? now);
  const totalSec = Math.max(0, Math.floor((end - since) / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const fmt = (n: number) => String(n).padStart(2, "0");

  return (
    <div className="flex items-center justify-between bg-sky-50 rounded-xl p-3">
      <div className="flex items-center gap-2 text-sm text-sky-700">
        <Timer className="w-4 h-4" />
        {t("elapsedTime")}
      </div>
      <span className="font-mono font-bold text-sky-800 text-lg" dir="ltr">
        {h > 0 ? `${fmt(h)}:` : ""}{fmt(m)}:{fmt(s)}
      </span>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const { t } = useLanguage();
  const map: Record<string, { label: string; cls: string }> = {
    new: { label: t("statusNew"), cls: "bg-blue-100 text-blue-700" },
    accepted: { label: t("statusAccepted"), cls: "bg-amber-100 text-amber-700" },
    in_delivery: { label: t("statusInDelivery"), cls: "bg-orange-100 text-orange-700" },
    delivered: { label: t("statusDelivered"), cls: "bg-green-100 text-green-700" },
    cancelled: { label: t("statusCancelled"), cls: "bg-red-100 text-red-700" },
  };
  const item = map[status] ?? { label: status, cls: "bg-gray-100 text-gray-700" };
  return <Badge className={`${item.cls} border-0`}>{item.label}</Badge>;
}

// ==================== بطاقة تقييم المندوب بعد التسليم ====================
function RatingCard({
  token,
  pending,
  onDone,
}: {
  token: string;
  pending: {
    orderId: number;
    orderNumber: string;
    products: string;
    driverName: string;
  };
  onDone: () => void;
}) {
  const { t } = useLanguage();
  const [stars, setStars] = useState(0);
  const [hovered, setHovered] = useState(0);
  const [comment, setComment] = useState("");

  const submitMutation = trpc.ratings.submit.useMutation({
    onSuccess: () => {
      toast.success(t("ratingThanks"));
      onDone();
    },
    onError: (err) => toast.error(err.message || t("error")),
  });

  const handleSubmit = () => {
    if (stars < 1) {
      toast.error(t("pleaseSelectStars"));
      return;
    }
    submitMutation.mutate({
      token,
      orderId: pending.orderId,
      stars,
      comment: comment.trim() || undefined,
    });
  };

  const active = hovered || stars;

  return (
    <Card className="border-0 shadow-md bg-gradient-to-br from-amber-50 to-white ring-1 ring-amber-200">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm flex items-center gap-2 text-amber-700">
          <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
          {t("rateYourDriver")}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-xs text-muted-foreground">
          {t("ratingOrderInfo")} <span className="font-medium text-foreground">{pending.orderNumber}</span>
          {" — "}
          <span className="font-medium text-foreground">{pending.driverName}</span>
        </p>

        {/* النجوم */}
        <div className="flex items-center justify-center gap-1 py-1" dir="ltr">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              aria-label={`${n}`}
              className="p-1 transition-transform hover:scale-110 active:scale-95"
              onMouseEnter={() => setHovered(n)}
              onMouseLeave={() => setHovered(0)}
              onClick={() => setStars(n)}
            >
              <Star
                className={`w-8 h-8 transition-colors ${
                  n <= active ? "fill-amber-400 text-amber-400" : "text-gray-300"
                }`}
              />
            </button>
          ))}
        </div>

        <Textarea
          placeholder={t("ratingCommentPlaceholder")}
          value={comment}
          onChange={(e) => setComment(e.target.value.slice(0, 500))}
          rows={2}
          className="bg-white resize-none text-sm"
        />

        <Button
          className="w-full bg-amber-500 hover:bg-amber-600 text-white"
          onClick={handleSubmit}
          disabled={submitMutation.isPending}
        >
          {submitMutation.isPending ? (
            <Loader2 className="w-4 h-4 animate-spin me-1" />
          ) : (
            <Star className="w-4 h-4 me-1" />
          )}
          {t("submitRating")}
        </Button>
      </CardContent>
    </Card>
  );
}

// helper نوع الطلب النشط (للاستدلال فقط)
function useActiveOrderType() {
  return trpc.orders.customerActiveOrder.useQuery({ token: "" }, { enabled: false }).data;
}

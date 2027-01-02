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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import SocialLinksCards from "@/components/SocialLinksCards";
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
import { PushToggle } from "@/components/PushToggle";
import AppLogo from "@/components/AppLogo";
import SiteFooter from "@/components/SiteFooter";
import { BannerCarousel } from "@/components/BannerCarousel";
import PortalHero, { PortalSurface } from "@/components/PortalHero";
import { haversineKm, formatDistance } from "@/lib/geo";
import { COUNTRIES, DIAL_CODES, countryFlag, dialCodeFor } from "@/lib/countries";
import PhoneInput, { composePhone } from "@/components/PhoneInput";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { parseTiers, progressiveTotal, round3, type PriceTier } from "@shared/storePricing";
import { BENEFIT_LOGO } from "@/lib/paymentAssets";
import { compressImageFile } from "@/lib/imageCompression";
import BarcodeCameraScanner from "@/components/BarcodeCameraScanner";
import { useLanguage } from "@/contexts/LanguageContext";
import { useCustomerAuth, CustomerInfo } from "@/hooks/useCustomerAuth";
import { trpc } from "@/lib/trpc";
import { usePageMeta } from "@/hooks/usePageMeta";
import {
  Ban,
  Bell,
  Camera,
  Check,
  ChevronsUpDown,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Eye,
  History,
  Info,
  Loader2,
  LogOut,
  MapPin,
  MessageCircle,
  Package,
  PackageCheck,
  Phone,
  Receipt,
  FileText,
  Search,
  ScanLine,
  Sparkles,
  ArrowUpDown,
  Flame,
  X,
  Share2,
  ShoppingBag,
  Star,
  Store,
  Layers,
  Timer,
  Truck,
  Upload,
  User,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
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
  usePageMeta("customerPortal", "metaDescCustomer");

  if (loading) {
    return (
      <PortalSurface portal="customer" className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-violet-500" />
      </PortalSurface>
    );
  }

  return (
    <PortalSurface portal="customer" dir={dir} className="min-h-screen flex flex-col">
      <div className="flex-1">
        {isAuthenticated && token && customer ? (
          <CustomerHome token={token} customer={customer} onLogout={clearSession} />
        ) : (
          <CustomerAuth onLogin={saveSession} />
        )}
      </div>
      <SiteFooter />
    </PortalSurface>
  );
}

// ==================== شاشة تسجيل الدخول / إنشاء حساب ====================
// مفاتيح حفظ بيانات الدخول (تذكرني)
const REMEMBER_KEY = "customer_remember_login";

function loadRemembered(): { phone: string; dial: string } | null {
  try {
    const raw = localStorage.getItem(REMEMBER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed?.phone === "string" && typeof parsed?.dial === "string") return parsed;
    return null;
  } catch {
    return null;
  }
}

/** تركيب الرقم الدولي الكامل من مفتاح الدولة والرقم المحلي (موحّد عبر PhoneInput) */
const composeFullPhone = composePhone;

// ==================== نافذة استرجاع كلمة المرور عبر واتساب ====================
function ForgotPasswordDialog({
  open,
  onOpenChange,
  initialDialCountry,
  initialPhone,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  initialDialCountry: string;
  initialPhone: string;
}) {
  const { t } = useLanguage();
  const [step, setStep] = useState<"request" | "verify">("request");
  const [phone, setPhone] = useState(initialPhone);
  const [dial, setDial] = useState(initialDialCountry);
  const [code, setCode] = useState("");
  const [newPass, setNewPass] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  // مزامنة الرقم المبدئي عند فتح النافذة
  useEffect(() => {
    if (open) {
      setPhone(initialPhone);
      setDial(initialDialCountry);
      setStep("request");
      setCode("");
      setNewPass("");
      setSuccessMsg("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const requestMutation = trpc.auth.requestPasswordReset.useMutation({
    onSuccess: (data) => {
      const msg = data.sentViaWhatsApp ? t("resetCodeSent") : t("verificationCodeAdminFallback");
      toast.success(msg);
      setSuccessMsg(msg);
      setStep("verify");
    },
    onError: (err) => toast.error(err.message || t("error")),
  });

  const resetMutation = trpc.auth.resetPassword.useMutation({
    onSuccess: () => {
      toast.success(t("resetSuccess"));
      setSuccessMsg(t("resetSuccess"));
      setTimeout(() => onOpenChange(false), 1200);
    },
    onError: (err) => toast.error(err.message || t("error")),
  });

  const fullPhone = () => composeFullPhone(dial, phone.trim());

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{t("resetPasswordTitle")}</DialogTitle>
        </DialogHeader>
        {step === "request" ? (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">{t("resetPasswordDesc")}</p>
            <div className="space-y-2">
              <Label htmlFor="fp-phone">{t("phoneNumber")}</Label>
              <PhoneInput
                id="fp-phone"
                dialCountry={dial}
                onDialCountryChange={setDial}
                value={phone}
                onChange={setPhone}
              />
            </div>
            <Button
              className="w-full"
              disabled={!phone.trim() || requestMutation.isPending}
              onClick={() => requestMutation.mutate({ phone: fullPhone() })}
            >
              {requestMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin me-2" />
                  {t("sendingResetCode")}
                </>
              ) : (
                t("sendResetCode")
              )}
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            {successMsg && (
              <div className="flex items-center gap-2 rounded-lg bg-green-50 border border-green-200 px-3 py-2 text-sm text-green-700">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                {successMsg}
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="fp-code">{t("enterResetCode")}</Label>
              <Input
                id="fp-code"
                dir="ltr"
                inputMode="numeric"
                maxLength={6}
                placeholder={t("resetCodePlaceholder")}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="fp-newpass">{t("newPassword")}</Label>
              <Input
                id="fp-newpass"
                type="password"
                placeholder={t("enterPassword")}
                value={newPass}
                onChange={(e) => setNewPass(e.target.value)}
                autoComplete="new-password"
              />
            </div>
            <Button
              className="w-full"
              disabled={code.length < 4 || newPass.length < 6 || resetMutation.isPending}
              onClick={() => resetMutation.mutate({ phone: fullPhone(), code, newPassword: newPass })}
            >
              {resetMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin me-2" />
                  {t("resettingPassword")}
                </>
              ) : (
                t("confirmReset")
              )}
            </Button>
            <button
              type="button"
              className="w-full text-center text-sm text-violet-600 hover:underline"
              onClick={() => setStep("request")}
            >
              {t("backToLogin")}
            </button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function CustomerAuth({ onLogin }: { onLogin: (token: string, info: CustomerInfo) => void }) {
  const { t, language } = useLanguage();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const remembered = useMemo(loadRemembered, []);
  const [phone, setPhone] = useState(remembered?.phone ?? "");
  // دولة مفتاح الهاتف (افتراضي البحرين، وتُحدَّث تلقائياً حسب موقع الزبون)
  const [dialCountry, setDialCountry] = useState(remembered?.dial ?? "BH");
  const [rememberMe, setRememberMe] = useState(!!remembered);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  // طريقة الدخول: OTP عبر واتساب (أساسية) أو كلمة المرور (بديلة)
  const [loginMethod, setLoginMethod] = useState<"otp" | "password">("otp");
  // خطوة إدخال رمز OTP للدخول
  const [otpStep, setOtpStep] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [otpResendTimer, setOtpResendTimer] = useState(0);
  const otpResendRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // خطوة التحقق من رقم الواتساب
  const [verifyStep, setVerifyStep] = useState(false);
  const [verifyCode, setVerifyCode] = useState("");
  const [codeSentViaWA, setCodeSentViaWA] = useState(true);
  const [resendTimer, setResendTimer] = useState(0);
  const resendRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // كشف دولة الزبون تلقائياً من موقعه (IP) لتحديد مفتاح الدولة — ما لم تكن محفوظة مسبقاً
  useEffect(() => {
    if (remembered?.dial) return;
    let cancelled = false;
    fetch("https://ipapi.co/json/")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const cc = data?.country_code;
        if (!cancelled && typeof cc === "string" && DIAL_CODES[cc.toUpperCase()]) {
          setDialCountry(cc.toUpperCase());
        }
      })
      .catch(() => {
        /* نبقى على الافتراضي BH */
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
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
      persistRemember();
      onLogin(data.token, data.customer);
      toast.success(`${t("welcomeBack")} ${data.customer.name}`);
    },
    onError: (err) => toast.error(err.message || t("loginFailed")),
  });

  const registerMutation = trpc.auth.customerRegister.useMutation({
    onSuccess: (data) => {
      persistRemember();
      onLogin(data.token, data.customer as CustomerInfo);
      toast.success(t("registerSuccess"));
    },
    onError: (err) => toast.error(err.message || t("error")),
  });

  // بدء عدّاد إعادة الإرسال (60 ثانية)
  const startResendTimer = () => {
    setResendTimer(60);
    if (resendRef.current) clearInterval(resendRef.current);
    resendRef.current = setInterval(() => {
      setResendTimer((s) => {
        if (s <= 1) {
          if (resendRef.current) clearInterval(resendRef.current);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
  };
  useEffect(() => {
    return () => {
      if (resendRef.current) clearInterval(resendRef.current);
    };
  }, []);

  // عدّاد إعادة إرسال رمز الدخول OTP (60 ثانية)
  const startOtpResendTimer = () => {
    setOtpResendTimer(60);
    if (otpResendRef.current) clearInterval(otpResendRef.current);
    otpResendRef.current = setInterval(() => {
      setOtpResendTimer((s) => {
        if (s <= 1) {
          if (otpResendRef.current) clearInterval(otpResendRef.current);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
  };
  useEffect(() => {
    return () => {
      if (otpResendRef.current) clearInterval(otpResendRef.current);
    };
  }, []);

  // إرسال رمز OTP للدخول عبر واتساب
  const requestOtpMutation = trpc.auth.requestLoginOtp.useMutation({
    onSuccess: (data) => {
      setOtpCode("");
      if (!data.sent) {
        // تعذر واتساب: ننتقل مباشرة لرقم الهاتف وكلمة المرور بدل انتظار رمز لن يصل
        setOtpStep(false);
        setLoginMethod("password");
        toast.error(t("otpSendFailed"));
        return;
      }
      setOtpStep(true);
      startOtpResendTimer();
      toast.success(t("otpSentWA"));
    },
    onError: (err) => toast.error(err.message || t("error")),
  });

  // التحقق من رمز OTP وإتمام الدخول
  const verifyOtpMutation = trpc.auth.verifyLoginOtp.useMutation({
    onSuccess: (data) => {
      persistRemember();
      onLogin(data.token, data.customer);
      toast.success(`${t("welcomeBack")} ${data.customer.name}`);
    },
    onError: (err) => {
      setOtpCode("");
      toast.error(err.message || t("error"));
    },
  });

  // إرسال رمز التحقق من رقم الواتساب قبل إتمام التسجيل
  const requestCodeMutation = trpc.auth.requestRegistrationCode.useMutation({
    onSuccess: (data) => {
      if (!data.verificationRequired) {
        submitRegistration();
        return;
      }
      setCodeSentViaWA(data.sentViaWhatsApp);
      setVerifyStep(true);
      setVerifyCode("");
      startResendTimer();
      toast.success(data.sentViaWhatsApp ? t("verificationCodeSentWA") : t("verificationCodeAdminFallback"));
    },
    onError: (err) => toast.error(err.message || t("error")),
  });

  // التحقق من الرمز ثم إتمام التسجيل تلقائياً
  const verifyCodeMutation = trpc.auth.verifyRegistrationCode.useMutation({
    onSuccess: () => {
      toast.success(t("codeVerified"));
      submitRegistration();
    },
    onError: (err) => toast.error(err.message || t("error")),
  });

  // حفظ/مسح بيانات الدخول حسب خيار "حفظ بيانات العميل"
  const persistRemember = () => {
    try {
      if (rememberMe) {
        localStorage.setItem(REMEMBER_KEY, JSON.stringify({ phone: phone.trim(), dial: dialCountry }));
      } else {
        localStorage.removeItem(REMEMBER_KEY);
      }
    } catch {
      /* تجاهل أخطاء التخزين */
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const fullPhone = composeFullPhone(dialCountry, phone.trim());
    if (mode === "login") {
      if (loginMethod === "otp") {
        if (!phone.trim()) {
          toast.error(t("fillAllFields"));
          return;
        }
        requestOtpMutation.mutate({ phone: fullPhone });
      } else {
        if (!phone.trim() || !password.trim()) {
          toast.error(t("fillAllFields"));
          return;
        }
        loginMutation.mutate({ phone: fullPhone, password });
      }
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
      // خطوة التحقق من رقم الواتساب: إرسال رمز قبل إتمام التسجيل
      requestCodeMutation.mutate({ phone: fullPhone });
    }
  };

  // إتمام التسجيل بعد نجاح التحقق من الرمز
  const submitRegistration = () => {
    const fullPhone = composeFullPhone(dialCountry, phone.trim());
    if (!location) return;
    registerMutation.mutate({
      name: name.trim(),
      phone: fullPhone,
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
  };

  const pending =
    loginMutation.isPending ||
    registerMutation.isPending ||
    requestCodeMutation.isPending ||
    requestOtpMutation.isPending;
  const verifyPending = verifyCodeMutation.isPending || registerMutation.isPending;
  const selectedCountry = COUNTRIES.find((c) => c.code === country);

  return (
    <div className="portal-auth-shell flex min-h-screen flex-col items-center justify-center p-4">
      <div className="absolute top-4 start-4">
        <LanguageSwitcher />
      </div>
      <div className="flex flex-col items-center mb-8">
        <AppLogo scope="customer"
          className="w-24 h-24 mb-4"
          imgClassName="max-w-full max-h-full drop-shadow-md"
          fallbackIcon={ShoppingBag}
          fallbackClassName="w-20 h-20 mb-4"
          iconClassName="w-10 h-10"
        />
        <h1 className="text-3xl font-bold text-violet-900">{t("customerPortal")}</h1>
        <p className="text-violet-700 mt-1 font-medium">{t("appName")}</p>
        <p className="text-violet-600 mt-1 text-center">{t("customerPortalDescription")}</p>
      </div>

      <Card className="portal-glass-card premium-hover w-full max-w-md border-0">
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
              <PhoneInput
                id="phone"
                dialCountry={dialCountry}
                onDialCountryChange={setDialCountry}
                value={phone}
                onChange={setPhone}
                showHint
              />
            </div>
            {(mode === "register" || loginMethod === "password") && (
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
            )}
            {mode === "login" && loginMethod === "otp" && (
              <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                <MessageCircle className="w-3.5 h-3.5 text-green-600 shrink-0" />
                {t("otpLoginHint")}
              </p>
            )}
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
            {/* حفظ بيانات العميل (تذكرني) + نسيت كلمة المرور */}
            {mode === "login" && (
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-sm cursor-pointer select-none">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-gray-300 text-violet-600 focus:ring-violet-500 accent-violet-500"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                  />
                  {t("rememberMe")}
                </label>
                {loginMethod === "password" && (
                  <button
                    type="button"
                    className="text-sm text-violet-600 hover:underline"
                    onClick={() => setForgotOpen(true)}
                  >
                    {t("forgotPassword")}
                  </button>
                )}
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
            <Button type="submit" className="w-full portal-btn text-white" disabled={pending}>
              {pending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin me-2" />
                  {mode === "login"
                    ? loginMethod === "otp"
                      ? t("sendingOtp")
                      : t("loggingIn")
                    : t("sendingVerificationCode")}
                </>
              ) : mode === "login" ? (
                loginMethod === "otp" ? t("sendOtpCode") : t("login")
              ) : (
                t("register")
              )}
            </Button>
          </form>
          <div className="mt-4 text-center space-y-2">
            {mode === "login" && (
              <button
                type="button"
                className="text-sm text-violet-600 hover:underline block w-full"
                onClick={() => setLoginMethod((m) => (m === "otp" ? "password" : "otp"))}
              >
                {loginMethod === "otp" ? t("loginWithPassword") : t("loginWithOtp")}
              </button>
            )}
            <button
              type="button"
              className="text-sm text-violet-600 hover:underline"
              onClick={() => setMode((m) => (m === "login" ? "register" : "login"))}
            >
              {mode === "login" ? t("noAccount") : t("haveAccount")}
            </button>
          </div>
        </CardContent>
      </Card>

      {/* نافذة استرجاع كلمة المرور عبر واتساب */}
      <ForgotPasswordDialog
        open={forgotOpen}
        onOpenChange={setForgotOpen}
        initialDialCountry={dialCountry}
        initialPhone={phone}
      />

      {/* نافذة إدخال رمز الدخول OTP (4 أرقام عبر واتساب) — على نمط النموذج المرفق */}
      <Dialog open={otpStep} onOpenChange={(o) => { if (!verifyOtpMutation.isPending) setOtpStep(o); }}>
        <DialogContent className="max-w-sm" dir={language === "ar" ? "rtl" : "ltr"}>
          <DialogHeader>
            <DialogTitle className="text-xl">{t("enterOtpTitle")}</DialogTitle>
            <DialogDescription>
              {t("otpSentWA")}
              <span className="block mt-1 font-medium text-foreground" dir="ltr">
                {composeFullPhone(dialCountry, phone.trim())}
              </span>
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-5 pt-2">
            <div className="flex justify-center" dir="ltr">
              <InputOTP
                maxLength={4}
                value={otpCode}
                onChange={(v) => setOtpCode(v.replace(/\D/g, ""))}
                autoFocus
                containerClassName="gap-3"
              >
                <InputOTPGroup className="gap-3">
                  {[0, 1, 2, 3].map((i) => (
                    <InputOTPSlot
                      key={i}
                      index={i}
                      className="h-16 w-16 rounded-xl border text-2xl font-bold first:rounded-xl last:rounded-xl data-[active=true]:border-violet-500 data-[active=true]:ring-violet-300/50"
                    />
                  ))}
                </InputOTPGroup>
              </InputOTP>
            </div>
            <Button
              className="w-full h-11 portal-btn text-white text-base"
              disabled={otpCode.length !== 4 || verifyOtpMutation.isPending}
              onClick={() => {
                verifyOtpMutation.mutate({
                  phone: composeFullPhone(dialCountry, phone.trim()),
                  code: otpCode,
                });
              }}
            >
              {verifyOtpMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin me-2" />
                  {t("verifyingCode")}
                </>
              ) : (
                t("verify")
              )}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="w-full h-11 border-violet-300 text-violet-600 hover:bg-violet-50 text-base"
              disabled={otpResendTimer > 0 || requestOtpMutation.isPending}
              onClick={() => requestOtpMutation.mutate({ phone: composeFullPhone(dialCountry, phone.trim()) })}
            >
              {requestOtpMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin me-2" />
                  {t("sendingOtp")}
                </>
              ) : otpResendTimer > 0 ? (
                `${t("resendIn")} ${otpResendTimer}`
              ) : (
                t("sendAnotherCode")
              )}
            </Button>
            <div className="text-center">
              <button
                type="button"
                className="text-sm text-violet-600 hover:underline"
                onClick={() => {
                  setOtpStep(false);
                  setLoginMethod("password");
                }}
              >
                {t("loginWithPassword")}
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* نافذة التحقق من رقم الواتساب قبل إتمام التسجيل */}
      <Dialog open={verifyStep} onOpenChange={(o) => { if (!verifyPending) setVerifyStep(o); }}>
        <DialogContent className="max-w-sm" dir={language === "ar" ? "rtl" : "ltr"}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <MessageCircle className="w-5 h-5 text-green-600" />
              {t("verifyYourNumber")}
            </DialogTitle>
            <DialogDescription>
              {codeSentViaWA ? t("verificationCodeSentWA") : t("verificationCodeAdminFallback")}
              <span className="block mt-1 font-medium text-foreground" dir="ltr">
                {composeFullPhone(dialCountry, phone.trim())}
              </span>
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="verify-code">{t("enterVerificationCode")}</Label>
              <Input
                id="verify-code"
                inputMode="numeric"
                maxLength={6}
                dir="ltr"
                className="text-center text-2xl tracking-[0.5em] font-bold"
                placeholder="••••••"
                value={verifyCode}
                onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, ""))}
                autoFocus
              />
            </div>
            <Button
              className="w-full bg-green-600 hover:bg-green-700 text-white"
              disabled={verifyCode.length !== 6 || verifyPending}
              onClick={() => {
                verifyCodeMutation.mutate({
                  phone: composeFullPhone(dialCountry, phone.trim()),
                  code: verifyCode,
                });
              }}
            >
              {verifyPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin me-2" />
                  {t("verifyingCode")}
                </>
              ) : (
                t("verifyAndRegister")
              )}
            </Button>
            <div className="text-center">
              <button
                type="button"
                className="text-sm text-violet-600 hover:underline disabled:opacity-50 disabled:no-underline"
                disabled={resendTimer > 0 || requestCodeMutation.isPending}
                onClick={() => requestCodeMutation.mutate({ phone: composeFullPhone(dialCountry, phone.trim()) })}
              >
                {resendTimer > 0 ? `${t("resendIn")} ${resendTimer}` : t("resendCode")}
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* بطاقات التواصل الاجتماعي — مرئية للزوار قبل الدخول */}
      <div className="w-full max-w-md mt-6">
        <SocialLinksCards />
      </div>
    </div>
  );
}

// ==================== الشاشة الرئيسية بعد الدخول ====================
// التبويبات المسموح فتحها عبر معامل الرابط `?tab=` (تستخدمه اختصارات PWA
// السريعة عند الضغط المطوّل على أيقونة التطبيق على الشاشة الرئيسية)
const CUSTOMER_TABS = ["new", "store", "track", "address", "rewards"] as const;

export function initialCustomerTab(search: string): string {
  try {
    const requested = new URLSearchParams(search).get("tab");
    if (requested && (CUSTOMER_TABS as readonly string[]).includes(requested)) {
      return requested;
    }
  } catch {
    /* تجاهل أي رابط غير صالح */
  }
  return "new";
}

function CustomerHome({ token, customer, onLogout }: { token: string; customer: CustomerInfo; onLogout: () => void }) {
  const { t } = useLanguage();
  const utils = trpc.useUtils();
  // "طلب جديد" هو التبويب الافتراضي، ويمكن لاختصارات التطبيق فتح تبويب محدد
  // مباشرة عبر `?tab=store` أو `?tab=track`
  const [tab, setTab] = useState<string>(() =>
    initialCustomerTab(typeof window !== "undefined" ? window.location.search : ""),
  );
  const [soundEnabled, setSoundEnabled] = useState(getCustomerSoundPref);
  const [notificationOpen, setNotificationOpen] = useState(false);

  const logoutMutation = trpc.auth.customerLogout.useMutation();

  const { data: activeOrder, isLoading: activeLoading } = trpc.orders.customerActiveOrder.useQuery(
    { token },
    { refetchInterval: 10000 }
  );

  const { data: history } = trpc.orders.myHistory.useQuery({ token }, { refetchInterval: 30000 });
  const { data: rewards } = trpc.rewards.customer.useQuery({ token }, { refetchInterval: 30000 });
  const { data: customerNotifications } = trpc.notifications.listForCustomer.useQuery({ token }, { refetchInterval: 10000 });
  const [upgradedTier, setUpgradedTier] = useState<{ name: string; discountLabel: string | null } | null>(null);
  const markCustomerNotificationRead = trpc.notifications.customerMarkRead.useMutation();
  const redeemRewardMutation = trpc.rewards.redeem.useMutation({
    onSuccess: () => {
      toast.success("تم استبدال المكافأة وإضافتها إلى حسابك");
      utils.rewards.customer.invalidate({ token });
    },
    onError: error => toast.error(error.message),
  });

  useEffect(() => {
    const tier = rewards?.tier;
    if (!tier) return;
    const storageKey = `customer_loyalty_tier_${customer.id}`;
    try {
      const previousTierId = localStorage.getItem(storageKey);
      if (previousTierId && previousTierId !== String(tier.id)) {
        const discountLabel = tier.discountType !== "none" && Number(tier.discountValue) > 0
          ? tier.discountType === "percent" ? `${tier.discountValue}%` : `${tier.discountValue} ر.س`
          : null;
        setUpgradedTier({ name: tier.name, discountLabel });
        if (getCustomerSoundPref()) playAcceptedSound();
      }
      localStorage.setItem(storageKey, String(tier.id));
    } catch {
      /* التخزين المحلي اختياري ولا يمنع عرض البوابة */
    }
  }, [customer.id, rewards?.tier]);

  const latestNotificationIdRef = useRef<number | null>(null);
  useEffect(() => {
    const newest = customerNotifications?.[0];
    if (!newest) return;
    if (latestNotificationIdRef.current === null) {
      latestNotificationIdRef.current = newest.id;
      return;
    }
    if (newest.id > latestNotificationIdRef.current && !newest.isRead) {
      latestNotificationIdRef.current = newest.id;
      toast.success(newest.title, { description: newest.body, duration: 9000 });
      if (getCustomerSoundPref()) playAcceptedSound();
    }
  }, [customerNotifications]);
  const { data: pendingRating } = trpc.ratings.pendingForCustomer.useQuery(
    { token },
    { refetchInterval: 15000 }
  );

  // تخطي نافذة التقييم لطلب معيّن (لا تُفتح مرة أخرى لنفس الطلب على هذا الجهاز)
  const [skippedRatingOrderIds, setSkippedRatingOrderIds] = useState<number[]>(() => {
    try {
      const raw = localStorage.getItem("customer_skipped_ratings");
      const arr = raw ? (JSON.parse(raw) as unknown) : [];
      return Array.isArray(arr) ? arr.filter((n): n is number => typeof n === "number") : [];
    } catch {
      return [];
    }
  });
  const skipRating = (orderId: number) => {
    setSkippedRatingOrderIds((prev) => {
      const next = prev.includes(orderId) ? prev : [...prev, orderId].slice(-30);
      try {
        localStorage.setItem("customer_skipped_ratings", JSON.stringify(next));
      } catch {
        /* تجاهل */
      }
      return next;
    });
  };
  const ratingSkipped = !!pendingRating && skippedRatingOrderIds.includes(pendingRating.orderId);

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
      <Dialog open={!!upgradedTier} onOpenChange={(open) => !open && setUpgradedTier(null)}>
        <DialogContent className="overflow-hidden border-0 bg-gradient-to-br from-white via-violet-50 to-fuchsia-50 text-center sm:max-w-md">
          <div className="loyalty-upgrade-celebration" aria-hidden="true">
            {Array.from({ length: 18 }, (_, index) => <span key={index} style={{ "--confetti-index": index } as CSSProperties} />)}
          </div>
          <DialogHeader className="relative z-10 items-center">
            <div className="loyalty-upgrade-badge mb-2 flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-amber-300 via-fuchsia-500 to-violet-600 text-white shadow-xl shadow-fuchsia-200">
              <Sparkles className="h-10 w-10" />
            </div>
            <DialogTitle className="text-2xl font-black text-violet-800">مبروك! مستوى جديد</DialogTitle>
            <DialogDescription className="text-sm leading-6 text-slate-600">
              وصلت إلى مستوى <strong className="text-fuchsia-700">{upgradedTier?.name}</strong> واستحققت مزايا جديدة.
              {upgradedTier?.discountLabel ? <span className="mt-1 block font-bold text-emerald-700">خصم خاص: {upgradedTier.discountLabel}</span> : null}
            </DialogDescription>
          </DialogHeader>
          <Button className="relative z-10 mx-auto bg-violet-600 px-8 hover:bg-violet-700" onClick={() => setUpgradedTier(null)}>رائع، استمر في جمع النقاط</Button>
        </DialogContent>
      </Dialog>
      {/* الشريط العلوي — رأس بوابة متدرّج موحّد مع هوية النظام */}
      <PortalHero portal="customer" className="sticky top-0 z-10">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <span className="section-hero-icon shrink-0 !p-1.5">
              <AppLogo scope="customer"
                className="w-8 h-8 rounded-lg"
                imgClassName="max-w-full max-h-full"
                fallbackIcon={ShoppingBag}
                fallbackClassName="w-8 h-8 rounded-lg shadow-none bg-transparent"
                iconClassName="w-5 h-5"
              />
            </span>
            <div className="min-w-0">
              <p className="font-bold text-sm text-white truncate">{customer.name}</p>
              <p className="text-xs text-white/80" dir="ltr">{customer.phone}</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <LanguageSwitcher />
            <PushToggle role="customer" token={token} compact />
            <div className="relative">
              <Button
                variant="ghost"
                size="icon"
                className="relative text-white hover:bg-white/20 hover:text-white"
                onClick={() => setNotificationOpen(open => !open)}
                title="إشعارات الحساب"
                aria-label="إشعارات الحساب"
                aria-expanded={notificationOpen}
              >
                <Bell className="w-4 h-4" />
                {customerNotifications?.some(notification => !notification.isRead) ? (
                  <span className="absolute -end-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-black leading-none text-white ring-2 ring-[#5b3b9b]">
                    {customerNotifications.filter(notification => !notification.isRead).length > 9 ? "9+" : customerNotifications.filter(notification => !notification.isRead).length}
                  </span>
                ) : null}
              </Button>
              {notificationOpen ? (
                <div className="absolute end-0 top-11 z-30 w-[min(21rem,calc(100vw-2rem))] rounded-2xl border border-violet-100 bg-white p-2 text-slate-800 shadow-2xl">
                  <div className="flex items-center justify-between border-b border-slate-100 px-2 pb-2 pt-1">
                    <p className="text-sm font-black text-violet-800">إشعارات الحساب</p>
                    <Badge variant="secondary">{customerNotifications?.filter(notification => !notification.isRead).length ?? 0} جديد</Badge>
                  </div>
                  {customerNotifications && customerNotifications.length > 0 ? (
                    <div className="mt-2 max-h-72 space-y-2 overflow-y-auto">
                      {customerNotifications.slice(0, 5).map(notification => (
                        <button
                          key={notification.id}
                          type="button"
                          className={`w-full rounded-xl border p-3 text-start transition-colors ${notification.isRead ? "border-slate-100 bg-slate-50" : "border-violet-200 bg-violet-50/70"}`}
                          onClick={() => {
                            if (!notification.isRead) markCustomerNotificationRead.mutate({ token, id: notification.id });
                            setNotificationOpen(false);
                          }}
                        >
                          <p className="text-sm font-bold text-slate-800">{notification.title}</p>
                          <p className="mt-1 text-xs leading-5 text-slate-600">{notification.body}</p>
                          <p className="mt-1 text-[10px] text-slate-400">{new Date(notification.createdAt).toLocaleString()}</p>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="px-2 py-5 text-center text-xs text-slate-500">لا توجد إشعارات جديدة</p>
                  )}
                </div>
              ) : null}
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="text-white hover:bg-white/20 hover:text-white"
              onClick={toggleSound}
              title={soundEnabled ? t("soundOn") : t("soundOff")}
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4" />
              ) : (
                <VolumeX className="w-4 h-4 opacity-60" />
              )}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="text-white hover:bg-white/20 hover:text-white"
              onClick={handleLogout}
              title={t("logout")}
            >
              <LogOut className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </PortalHero>

      <main className="max-w-2xl mx-auto px-4 mt-4">
        {/* البنر الإعلاني المتحرك (يُدار من إعدادات الإدارة) */}
        <BannerCarousel audience="customer" />

        {/* بطاقات التواصل الاجتماعي */}
        <SocialLinksCards className="mb-4" />
        <Card className="mb-4 overflow-hidden border-amber-200 bg-gradient-to-br from-amber-50 via-white to-fuchsia-50 shadow-sm">
          <CardContent className="flex items-center justify-between gap-3 p-4">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-400 text-white shadow-md shadow-amber-200"><Sparkles className="h-5 w-5" /></span>
              <div>
                <p className="text-xs font-semibold text-amber-700">برنامج مكافآت العملاء</p>
                <p className="text-2xl font-black text-slate-900">{rewards?.points ?? customer.rewardPoints ?? 0} <span className="text-xs font-medium text-slate-500">نقطة متاحة</span></p>
                {rewards?.tier ? <p className="mt-1 inline-flex rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-bold text-violet-700">المستوى: {rewards.tier.name}</p> : null}
                {rewards?.program ? <p className="text-[11px] text-slate-500">إجمالي المكتسب: {rewards.earnedPoints} · الاستبدال عند {rewards.program.rewardThreshold} نقطة</p> : <p className="text-[11px] text-slate-500">اجمع نقاطاً مع كل عملية شراء</p>}
              </div>
            </div>
            {rewards?.program && rewards.points >= rewards.program.rewardThreshold ? <Button size="sm" className="bg-fuchsia-600 hover:bg-fuchsia-700" onClick={() => redeemRewardMutation.mutate({ token })} disabled={redeemRewardMutation.isPending}>{redeemRewardMutation.isPending ? "جارٍ..." : "استبدال المكافأة"}</Button> : null}
          </CardContent>
        </Card>

        <section className="mb-4" aria-labelledby="customer-quick-access-title">
          <div className="mb-2 flex items-end justify-between gap-3 px-1">
            <div>
              <h2 id="customer-quick-access-title" className="text-sm font-black text-slate-900">{t("customerQuickAccess")}</h2>
              <p className="mt-0.5 text-[11px] text-slate-500">{t("customerQuickAccessDesc")}</p>
            </div>
            <Sparkles className="h-4 w-4 text-violet-500" aria-hidden="true" />
          </div>
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            {[
              { value: "track", label: t("trackMyOrder"), hint: activeOrder ? t("customerQuickActiveHint") : t("customerQuickOrdersHint"), icon: Receipt, tone: "fuchsia" },
              { value: "store", label: t("storeTab"), hint: t("customerQuickStoreHint"), icon: Store, tone: "violet" },
              { value: "rewards", label: t("customerQuickRewards"), hint: `${rewards?.points ?? customer.rewardPoints ?? 0} ${t("customerPointsUnit")}`, icon: Star, tone: "amber" },
            ].map(({ value, label, hint, icon: ShortcutIcon, tone }) => (
              <button
                key={value}
                type="button"
                onClick={() => setTab(value)}
                className={`group flex min-h-[104px] flex-col items-start justify-between rounded-2xl border bg-white/80 p-3 text-start shadow-sm backdrop-blur transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
                  tone === "fuchsia" ? "border-fuchsia-100 hover:border-fuchsia-300" : tone === "violet" ? "border-violet-100 hover:border-violet-300" : "border-amber-100 hover:border-amber-300"
                }`}
                aria-label={label}
              >
                <span className={`flex h-9 w-9 items-center justify-center rounded-xl text-white shadow-md transition-transform duration-200 group-hover:scale-105 ${tone === "fuchsia" ? "bg-gradient-to-br from-fuchsia-500 to-purple-600 shadow-fuchsia-200" : tone === "violet" ? "bg-gradient-to-br from-violet-500 to-indigo-600 shadow-violet-200" : "bg-gradient-to-br from-amber-400 to-orange-500 shadow-amber-200"}`}>
                  <ShortcutIcon className="h-4 w-4" />
                </span>
                <span className="mt-2 min-w-0">
                  <span className="block truncate text-xs font-black text-slate-800">{label}</span>
                  <span className="mt-0.5 block truncate text-[10px] font-medium text-slate-500">{hint}</span>
                </span>
              </button>
            ))}
          </div>
        </section>

        <Tabs value={tab} onValueChange={setTab} className="w-full">
          {/* تطوير بصري مميز للتبويبات: أيقونات دائرية متدرجة اللون مع نص أسفلها */}
          <TabsList className="w-full grid grid-cols-5 h-auto gap-2 bg-transparent p-0">
            <TabsTrigger
              value="new"
              className="group flex flex-col items-center gap-1.5 rounded-2xl border border-violet-100 bg-white/85 py-3 shadow-sm backdrop-blur transition-all data-[state=active]:border-fuchsia-300 data-[state=active]:bg-gradient-to-b data-[state=active]:from-fuchsia-50 data-[state=active]:to-white data-[state=active]:shadow-md"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-fuchsia-100 text-fuchsia-600 transition-all group-data-[state=active]:bg-gradient-to-br group-data-[state=active]:from-fuchsia-400 group-data-[state=active]:to-purple-600 group-data-[state=active]:text-white group-data-[state=active]:shadow-lg group-data-[state=active]:shadow-fuchsia-200">
                <Package className="w-4.5 h-4.5" />
              </span>
              <span className="text-xs font-semibold text-muted-foreground group-data-[state=active]:text-fuchsia-700">
                {t("newOrder")}
              </span>
            </TabsTrigger>
            <TabsTrigger
              value="store"
              className="group flex flex-col items-center gap-1.5 rounded-2xl border border-violet-100 bg-white/85 py-3 shadow-sm backdrop-blur transition-all data-[state=active]:border-violet-300 data-[state=active]:bg-gradient-to-b data-[state=active]:from-violet-50 data-[state=active]:to-white data-[state=active]:shadow-md"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-violet-100 text-violet-600 transition-all group-data-[state=active]:bg-gradient-to-br group-data-[state=active]:from-violet-400 group-data-[state=active]:to-purple-600 group-data-[state=active]:text-white group-data-[state=active]:shadow-lg group-data-[state=active]:shadow-violet-200">
                <Store className="w-4.5 h-4.5" />
              </span>
              <span className="text-xs font-semibold text-muted-foreground group-data-[state=active]:text-violet-700">
                {t("storeTab")}
              </span>
            </TabsTrigger>
            <TabsTrigger
              value="track"
              className="group flex flex-col items-center gap-1.5 rounded-2xl border border-violet-100 bg-white/85 py-3 shadow-sm backdrop-blur transition-all data-[state=active]:border-amber-300 data-[state=active]:bg-gradient-to-b data-[state=active]:from-amber-50 data-[state=active]:to-white data-[state=active]:shadow-md"
            >
              <span className="relative flex h-9 w-9 items-center justify-center rounded-full bg-amber-100 text-amber-600 transition-all group-data-[state=active]:bg-gradient-to-br group-data-[state=active]:from-amber-400 group-data-[state=active]:to-orange-500 group-data-[state=active]:text-white group-data-[state=active]:shadow-lg group-data-[state=active]:shadow-amber-200">
                <Truck className="w-4.5 h-4.5" />
                {activeOrder && (
                  <span className="absolute -top-0.5 -end-0.5 h-2.5 w-2.5 rounded-full bg-green-500 ring-2 ring-white" />
                )}
              </span>
              <span className="text-xs font-semibold text-muted-foreground group-data-[state=active]:text-amber-700">
                {t("trackMyOrder")}
              </span>
            </TabsTrigger>
            <TabsTrigger
              value="address"
              className="group flex flex-col items-center gap-1.5 rounded-2xl border border-violet-100 bg-white/85 py-3 shadow-sm backdrop-blur transition-all data-[state=active]:border-emerald-300 data-[state=active]:bg-gradient-to-b data-[state=active]:from-emerald-50 data-[state=active]:to-white data-[state=active]:shadow-md"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 transition-all group-data-[state=active]:bg-gradient-to-br group-data-[state=active]:from-emerald-400 group-data-[state=active]:to-green-600 group-data-[state=active]:text-white group-data-[state=active]:shadow-lg group-data-[state=active]:shadow-emerald-200">
                <MapPin className="w-4.5 h-4.5" />
              </span>
              <span className="text-xs font-semibold text-muted-foreground group-data-[state=active]:text-emerald-700">
                {t("myAddress")}
              </span>
            </TabsTrigger>
            <TabsTrigger
              value="rewards"
              className="group flex flex-col items-center gap-1.5 rounded-2xl border border-violet-100 bg-white/85 py-3 shadow-sm backdrop-blur transition-all data-[state=active]:border-amber-300 data-[state=active]:bg-gradient-to-b data-[state=active]:from-amber-50 data-[state=active]:to-white data-[state=active]:shadow-md"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-amber-100 text-amber-600 transition-all group-data-[state=active]:bg-gradient-to-br group-data-[state=active]:from-amber-400 group-data-[state=active]:to-orange-500 group-data-[state=active]:text-white group-data-[state=active]:shadow-lg group-data-[state=active]:shadow-amber-200">
                <Star className="w-4.5 h-4.5" />
              </span>
              <span className="text-xs font-semibold text-muted-foreground group-data-[state=active]:text-amber-700">النقاط</span>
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

          {/* المتجر الإلكتروني */}
          <TabsContent value="store" className="mt-4">
            <StoreTab
              token={token}
              hasActiveOrder={!!activeOrder}
              onOrdered={() => {
                utils.orders.customerActiveOrder.invalidate();
                setTab("track");
              }}
            />
          </TabsContent>

          {/* تتبع طلبي */}
          <TabsContent value="track" className="mt-4 space-y-4">
            {activeLoading ? (
              <div className="flex justify-center py-10">
                <Loader2 className="w-6 h-6 animate-spin text-violet-500" />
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
              <OrdersHistoryCard history={history} />
            )}
          </TabsContent>

          {/* سجل النقاط وتطور مستويات الولاء */}
          <TabsContent value="rewards" className="mt-4 space-y-4">
            <Card className="overflow-hidden border-amber-200 bg-gradient-to-br from-amber-50 via-white to-violet-50 shadow-sm">
              <CardContent className="p-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold text-amber-700">رصيد النقاط الحالي</p>
                    <p className="mt-1 text-4xl font-black text-slate-900">{rewards?.points ?? 0}</p>
                    <p className="mt-1 text-xs text-slate-500">إجمالي النقاط المكتسبة: {rewards?.earnedPoints ?? 0}</p>
                  </div>
                  <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-400 text-white shadow-lg shadow-amber-200"><Star className="h-7 w-7" /></span>
                </div>
                {rewards?.tier ? <div className="mt-4 rounded-xl border border-violet-100 bg-white/80 p-3"><p className="text-xs text-slate-500">مستواك الحالي</p><p className="mt-1 text-lg font-black text-violet-700">{rewards.tier.name}</p></div> : null}
              </CardContent>
            </Card>
            {rewards?.tiers && rewards.tiers.length > 0 ? (
              <Card className="border-violet-100 shadow-sm">
                <CardHeader><CardTitle className="text-base">تطور مستويات الولاء</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  {rewards.tiers.map((tier, index) => {
                    const earned = rewards.earnedPoints ?? 0;
                    const reached = earned >= tier.minEarnedPoints;
                    const nextTier = rewards.tiers?.[index + 1];
                    const progress = nextTier ? Math.min(100, Math.max(0, ((earned - tier.minEarnedPoints) / Math.max(1, nextTier.minEarnedPoints - tier.minEarnedPoints)) * 100)) : reached ? 100 : 0;
                    return (
                      <div key={tier.id} className={`rounded-xl border p-3 ${reached ? "border-amber-200 bg-amber-50/70" : "border-slate-100 bg-slate-50/70"}`}>
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2"><span className={`h-3 w-3 rounded-full ${reached ? "bg-amber-400" : "bg-slate-300"}`} /><span className="font-bold text-slate-800">{tier.name}</span></div>
                          <span className="text-xs text-slate-500">من {tier.minEarnedPoints} نقطة</span>
                        </div>
                        <div className="mt-3 grid gap-3 sm:grid-cols-[1.2fr_1fr]">
                          <div>
                            <div className="h-2 overflow-hidden rounded-full bg-slate-200"><div className={`h-full rounded-full ${reached ? "bg-gradient-to-r from-amber-400 to-fuchsia-500" : "bg-slate-300"}`} style={{ width: `${progress}%` }} /></div>
                            {nextTier && reached ? <p className="mt-1 text-[11px] text-slate-500">تبقى {Math.max(0, nextTier.minEarnedPoints - earned)} نقطة للوصول إلى {nextTier.name}</p> : null}
                          </div>
                          <div className="rounded-lg border border-white/80 bg-white/75 p-2.5">
                            <p className="text-[10px] font-bold text-violet-700">مزايا هذا المستوى</p>
                            <p className="mt-1 text-xs leading-5 text-slate-600">{tier.benefitDescription || "استمر بجمع النقاط لاكتشاف مزايا جديدة"}</p>
                            {tier.discountType !== "none" && Number(tier.discountValue) > 0 ? <p className="mt-1 text-xs font-black text-emerald-700">خصم {tier.discountType === "percent" ? `${tier.discountValue}%` : `${tier.discountValue} ر.س`}</p> : <p className="mt-1 text-[11px] text-slate-400">مزايا حصرية عند الوصول</p>}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            ) : null}
            <Card className="border-violet-100 shadow-sm">
              <CardHeader><CardTitle className="text-base">السجل التفصيلي</CardTitle></CardHeader>
              <CardContent>
                {rewards?.ledger?.length ? (
                  <div className="space-y-2">
                    {rewards.ledger.map(entry => {
                      const positive = entry.points > 0;
                      return <div key={entry.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-white p-3"><div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-800">{entry.referenceLabel || entry.note || (positive ? "نقاط مكتسبة" : "نقاط مستبدلة")}</p><p className="mt-1 text-[11px] text-slate-400">{new Date(entry.createdAt).toLocaleString()}</p></div><span className={`shrink-0 rounded-full px-2.5 py-1 text-sm font-black ${positive ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"}`}>{positive ? "+" : ""}{entry.points}</span></div>;
                    })}
                  </div>
                ) : <div className="rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-500">لا يوجد سجل نقاط حتى الآن</div>}
              </CardContent>
            </Card>
          </TabsContent>

          {/* تعديل العنوان والموقع */}
          <TabsContent value="address" className="mt-4">
            <EditAddressForm token={token} />
          </TabsContent>
        </Tabs>
      </main>

      {/* نافذة تقييم المندوب — تظهر مرة واحدة بعد تسليم الطلب */}
      {pendingRating && !ratingSkipped && (
        <RatingDialog
          token={token}
          pending={pendingRating}
          onDone={() => {
            utils.ratings.pendingForCustomer.invalidate();
          }}
          onSkip={() => skipRating(pendingRating.orderId)}
        />
      )}
    </div>
  );
}

// شارة طريقة الدفع في سجل الطلبات
function PaymentMethodBadge({ method }: { method: string }) {
  return <PaymentMethodBadgeInner method={method} />;
}

// ==================== المتجر الإلكتروني للعملاء ====================
type CartItem = {
  id: number;
  name: string;
  price: number;
  salePrice: number | null;
  qty: number;
  imageUrl: string | null;
  stock: number | null;
  tiers: PriceTier[] | null;
  /** المتبقي من كمية العرض المحدودة (null = بلا حد) */
  saleRemaining: number | null;
  /** الحد الأقصى المسموح به في الطلب الواحد (null = بلا حد) */
  maxPerOrder: number | null;
  /** هل استفاد العميل اليوم من عرض هذا الصنف؟ (يُحسب بالسعر الأساسي) */
  promoUsedToday: boolean;
  unitLabel: string;
  unitFactor: number;
  unitPrice: number;
  unitOptions: { label: string; factor: number; price: number | null }[];
};

/**
 * إجمالي سطر السلة — تسعير تدريجي (تراكمي):
 * كل وحدة بسعر شريحتها (مثلاً بشرائح 1-3=1.290 و4-6=1.390 تكون 4 حبات = 3×1.290 + 1×1.390).
 * بدون شرائح: وحدات العرض المتبقية بسعر العرض والباقي بالسعر الأصلي.
 */
const cartLineTotal = (i: {
  price: number;
  salePrice: number | null;
  tiers?: PriceTier[] | null;
  qty: number;
  saleRemaining?: number | null;
}) => {
  if (i.tiers && i.tiers.length > 0) {
    // الوحدات خارج الشرائح تُسعَّر بسعر العرض الساري إن وُجد، وإلا بالسعر الأساسي
    const fallbackUnit =
      i.salePrice != null && (i.saleRemaining == null || i.saleRemaining > 0)
        ? i.salePrice
        : i.price;
    return progressiveTotal(i.tiers, i.qty, fallbackUnit);
  }
  if (i.salePrice != null) {
    const saleUnits =
      i.saleRemaining == null ? i.qty : Math.min(i.qty, Math.max(i.saleRemaining, 0));
    return round3(saleUnits * i.salePrice + (i.qty - saleUnits) * i.price);
  }
  return round3(i.qty * i.price);
};

/** متوسط سعر الوحدة الفعلي لسطر السلة */
const cartAvgUnit = (i: {
  price: number;
  salePrice: number | null;
  tiers?: PriceTier[] | null;
  qty: number;
  saleRemaining?: number | null;
}) => (i.qty > 0 ? round3(cartLineTotal(i) / i.qty) : i.price);

const parseCustomerUnitOptions = (
  unitLabel: string | null | undefined,
  basePrice: number,
  rawConversions: string | null | undefined
) => {
  const options = [{ label: unitLabel?.trim() || "وحدة", factor: 1, price: basePrice }];
  try {
    const conversions = rawConversions ? JSON.parse(rawConversions) as Array<{ label?: string; factor?: number; price?: number | null }> : [];
    for (const conversion of conversions) {
      const label = conversion.label?.trim();
      const factor = Number(conversion.factor);
      if (label && factor > 0 && !options.some((option) => option.label === label)) {
        options.push({ label, factor, price: conversion.price == null ? round3(basePrice * factor) : Number(conversion.price) });
      }
    }
  } catch {
    // تجاهل إعداد وحدات قديم غير صالح، وتبقى الوحدة الأساسية متاحة.
  }
  return options;
};

/** هل العرض الخاص فعّال الآن؟ (يعود السعر الأصلي تلقائياً بعد الانقضاء) */
const isSaleActive = (
  p: {
    salePrice: string | null;
    saleEndsAt: Date | string | null;
    saleQuantity?: number | null;
    saleSoldCount?: number | null;
  },
  now: number
) =>
  p.salePrice != null &&
  (p.saleEndsAt == null || new Date(p.saleEndsAt).getTime() > now) &&
  (p.saleQuantity == null || (p.saleSoldCount ?? 0) < p.saleQuantity);

/** مؤقت تنازلي جذاب لانتهاء العرض */
function SaleCountdown({ endsAt, label }: { endsAt: Date | string; label: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const iv = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(iv);
  }, []);
  const remain = Math.max(0, new Date(endsAt).getTime() - now);
  if (remain <= 0) return null;
  const d = Math.floor(remain / 86400000);
  const h = Math.floor((remain % 86400000) / 3600000);
  const m = Math.floor((remain % 3600000) / 60000);
  const s = Math.floor((remain % 60000) / 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    <div className="flex items-center justify-center gap-0.5 rounded-md bg-gradient-to-l from-rose-500 to-red-600 text-white px-1.5 py-0.5 shadow-sm">
      <Clock className="w-2.5 h-2.5 shrink-0" />
      <span className="text-[8px] font-semibold">{label}</span>
      <span className="text-[9px] font-bold tabular-nums tracking-wide" dir="ltr">
        {d > 0 ? `${d}d ` : ""}
        {pad(h)}:{pad(m)}:{pad(s)}
      </span>
    </div>
  );
}

function StoreTab({
  token,
  hasActiveOrder,
  onOrdered,
}: {
  token: string;
  hasActiveOrder: boolean;
  onOrdered: () => void;
}) {
  const { t } = useLanguage();
  const { data: products, isLoading } = trpc.store.listActive.useQuery();
  const { data: storeCategories } = trpc.store.listActiveCategories.useQuery();
  const { language } = useLanguage();
  const isEn = language === "en";
  const utils = trpc.useUtils();
  // الأصناف التي استفاد منها العميل اليوم من عرض/شرائح (لأصناف القيد اليومي)
  const { data: promoStatus } = trpc.orders.promoStatus.useQuery({ token });
  const usedPromoIds = useMemo(
    () => new Set(promoStatus?.usedProductIds ?? []),
    [promoStatus]
  );
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  // شاشة مراجعة الطلب قبل الإرسال (طلبات المتجر فقط)
  const [reviewOpen, setReviewOpen] = useState(false);
  // وسيلة الدفع إجبارية الاختيار — تبدأ فارغة
  const [payMethod, setPayMethod] = useState<"cash" | "card" | "benefit" | "deferred" | null>(null);
  // يمنع النقر المزدوج أثناء إنشاء Checkout أو الانتقال إلى صفحة Tap المستضافة.
  const [tapRedirecting, setTapRedirecting] = useState(false);
  // خيار التوصيل: local (عنواني في الحد) / paid_zone (وسائل توصيل أخرى) / pickup (استلام من المحل)
  const [deliveryOption, setDeliveryOption] = useState<"local" | "paid_zone" | "pickup">("local");
  // نافذة وسائل التوصيل الأخرى
  const [otherDeliveryOpen, setOtherDeliveryOpen] = useState(false);
  const [zoneDraft, setZoneDraft] = useState<string>("");
  const [selectedZoneId, setSelectedZoneId] = useState<number | null>(null);
  // نافذة الدفع عبر بنفت (رقم الحساب + رفع الإيصال)
  const [benefitOpen, setBenefitOpen] = useState(false);
  const [receiptFile, setReceiptFile] = useState<{
    name: string;
    base64: string;
    mimeType: "image/png" | "image/jpeg" | "image/webp" | "application/pdf";
  } | null>(null);
  const receiptInputRef = useRef<HTMLInputElement>(null);
  const receiptCameraInputRef = useRef<HTMLInputElement>(null);
  const [receiptProcessing, setReceiptProcessing] = useState(false);
  const [couponInput, setCouponInput] = useState("");
  const fulfillType: "delivery" | "pickup" = deliveryOption === "pickup" ? "pickup" : "delivery";
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discount: number;
    description?: string | null;
  } | null>(null);
  const [category, setCategory] = useState<string>("all");
  // بحث فوري وفرز — تحسينات تجربة التصفّح البصرية
  const [search, setSearch] = useState("");
  const [storeBarcodeScannerOpen, setStoreBarcodeScannerOpen] = useState(false);
  const [sortBy, setSortBy] = useState<"featured" | "priceAsc" | "priceDesc" | "offers">("featured");
  // دقيقة واحدة كافية لإعادة تقييم فعالية العروض على مستوى الشبكة (المؤقت له مكوّنه الخاص بثانية)
  const [nowTs, setNowTs] = useState(() => Date.now());
  useEffect(() => {
    const iv = setInterval(() => setNowTs(Date.now()), 30000);
    return () => clearInterval(iv);
  }, []);

  const handleStoreBarcodeDetected = (barcode: string) => {
    const normalizedBarcode = barcode.trim();
    if (!normalizedBarcode) return;
    setCategory("all");
    setSearch(normalizedBarcode);
  };

  // التصنيفات المصوّرة من الإدارة + توافق خلفي مع التصنيفات النصية القديمة
  const categories = useMemo(() => {
    // أقسام أصنافها للكاشير فقط لا تظهر للعميل فارغة.
    const usedIds = new Set((products ?? []).map((p: { categoryId: number | null }) => p.categoryId));
    const managed = (storeCategories ?? []).filter((c) => usedIds.has(c.id)).map((c) => ({
      key: `id:${c.id}`,
      name: c.name,
      imageUrl: c.imageUrl,
      id: c.id,
    }));
    const managedNames = new Set(managed.map((c) => c.name));
    const legacy = new Set<string>();
    (products ?? []).forEach((p: { category: string | null; categoryId: number | null }) => {
      if (p.category && p.categoryId == null && !managedNames.has(p.category)) {
        legacy.add(p.category);
      }
    });
    return [
      ...managed,
      ...Array.from(legacy).map((name) => ({
        key: `name:${name}`,
        name,
        imageUrl: null as string | null,
        id: null as number | null,
      })),
    ];
  }, [products, storeCategories]);

  /** الأصناف المعروضة للعميل بعد استبعاد المخفية عند نفاد المخزون (بدون فلترة تصنيف/بحث) */
  const displayable = useMemo(
    () =>
      (products ?? []).filter(
        (p: { stockQuantity: number | null; outOfStockBehavior: "badge" | "hide" }) =>
          !(p.stockQuantity != null && p.stockQuantity <= 0 && p.outOfStockBehavior === "hide")
      ),
    [products]
  );

  /** عدد الأصناف في كل تصنيف — يظهر كعدّاد أنيق على كبسولة التصنيف */
  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    displayable.forEach((p: { category: string | null; categoryId: number | null }) => {
      const key = p.categoryId != null ? `id:${p.categoryId}` : p.category ? `name:${p.category}` : null;
      if (key) map.set(key, (map.get(key) ?? 0) + 1);
    });
    return map;
  }, [displayable]);

  const matchesCategory = useCallback(
    (p: { category: string | null; categoryId: number | null }) => {
      if (category === "all") return true;
      if (category.startsWith("id:")) return p.categoryId === Number(category.slice(3));
      return p.category === category.slice(5);
    },
    [category]
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = displayable.filter(
      (p: {
        name: string;
        description: string | null;
        barcode: string | null;
        category: string | null;
        categoryId: number | null;
      }) => {
        if (!matchesCategory(p)) return false;
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          (p.description ?? "").toLowerCase().includes(q) ||
          (p.barcode ?? "").toLowerCase().includes(q)
        );
      }
    );
    const effPrice = (p: { price: string; salePrice: string | null; saleEndsAt: Date | string | null }) => {
      const on = isSaleActive(p as Parameters<typeof isSaleActive>[0], nowTs);
      return on && p.salePrice != null ? Number(p.salePrice) : Number(p.price);
    };
    const sorted = [...filtered];
    if (sortBy === "priceAsc") sorted.sort((a, b) => effPrice(a) - effPrice(b));
    else if (sortBy === "priceDesc") sorted.sort((a, b) => effPrice(b) - effPrice(a));
    else if (sortBy === "offers") {
      sorted.sort((a, b) => {
        const sa = isSaleActive(a as Parameters<typeof isSaleActive>[0], nowTs) ? 1 : 0;
        const sb = isSaleActive(b as Parameters<typeof isSaleActive>[0], nowTs) ? 1 : 0;
        return sb - sa;
      });
    }
    return sorted;
  }, [displayable, matchesCategory, search, sortBy, nowTs]);

  /** أصناف العروض السارية — تُعرض في شريط «عروض اليوم» الأفقي */
  const offerProducts = useMemo(
    () =>
      displayable
        .filter(
          (p: {
            id: number;
            saleOncePerDay?: boolean;
            price: string;
            salePrice: string | null;
            saleEndsAt: Date | string | null;
          }) =>
            !(p.saleOncePerDay && usedPromoIds.has(p.id)) &&
            isSaleActive(p as Parameters<typeof isSaleActive>[0], nowTs)
        )
        .slice(0, 12),
    [displayable, nowTs, usedPromoIds]
  );

  const totalQty = cart.reduce((s, i) => s + i.qty, 0);
  const totalPrice = round3(cart.reduce((s, i) => s + cartLineTotal(i), 0));

  const addToCart = (p: {
    id: number;
    name: string;
    price: string;
    salePrice: string | null;
    saleEndsAt: Date | string | null;
    saleQuantity?: number | null;
    saleSoldCount?: number | null;
    saleOncePerDay?: boolean;
    maxPerOrder?: number | null;
    stockQuantity: number | null;
	    imageUrl: string | null;
	    tierPrices: string | null;
	    unitLabel?: string | null;
	    unitConversions?: string | null;
	  }) => {
    const promoUsedToday = !!p.saleOncePerDay && usedPromoIds.has(p.id);
    const saleOn = !promoUsedToday && isSaleActive(p, Date.now());
    setCart((c) => {
      const found = c.find((i) => i.id === p.id);
      if (found) {
        if (found.stock != null && found.qty >= found.stock) {
          toast.error(t("storeMaxStockReached"));
          return c;
        }
        if (found.maxPerOrder != null && found.qty >= found.maxPerOrder) {
          toast.error(t("storeMaxPerOrderReached").replace("{n}", String(found.maxPerOrder)));
          return c;
        }
        return c.map((i) => (i.id === p.id ? { ...i, qty: i.qty + 1 } : i));
      }
      if (p.stockQuantity != null && p.stockQuantity <= 0) return c;
      return [
        ...c,
        {
          id: p.id,
          name: p.name,
          price: Number(p.price),
          salePrice: saleOn && p.salePrice != null ? Number(p.salePrice) : null,
          qty: 1,
          imageUrl: p.imageUrl,
          stock: p.stockQuantity,
          tiers: promoUsedToday ? null : parseTiers(p.tierPrices),
          saleRemaining:
            saleOn && p.saleQuantity != null
              ? Math.max(p.saleQuantity - (p.saleSoldCount ?? 0), 0)
              : null,
	          maxPerOrder: p.maxPerOrder ?? null,
	          promoUsedToday,
	          unitLabel: p.unitLabel?.trim() || "وحدة",
	          unitFactor: 1,
	          unitPrice: Number(p.price),
	          unitOptions: parseCustomerUnitOptions(p.unitLabel, Number(p.price), p.unitConversions),
	        },
      ];
    });
  };

  const changeUnit = (id: number, label: string) => {
    setCart((current) => current.map((item) => {
      if (item.id !== id) return item;
      const selected = item.unitOptions.find((option) => option.label === label) ?? item.unitOptions[0];
      return {
        ...item,
        unitLabel: selected.label,
        unitFactor: selected.factor,
        unitPrice: selected.price ?? round3(item.price * selected.factor),
        price: selected.price ?? round3(item.price * selected.factor),
        salePrice: selected.factor === 1 ? item.salePrice : null,
        tiers: selected.factor === 1 ? item.tiers : null,
      };
    }));
  };

  const changeQty = (id: number, delta: number) => {
    setCart((c) =>
      c
        .map((i) => {
          if (i.id !== id) return i;
          const next = i.qty + delta;
          if (delta > 0 && i.stock != null && next > i.stock) {
            toast.error(t("storeMaxStockReached"));
            return i;
          }
          if (delta > 0 && i.maxPerOrder != null && next > i.maxPerOrder) {
            toast.error(t("storeMaxPerOrderReached").replace("{n}", String(i.maxPerOrder)));
            return i;
          }
          return { ...i, qty: next };
        })
        .filter((i) => i.qty > 0)
    );
  };

  const resetStoreOrderDraft = () => {
    setCart([]);
    setCartOpen(false);
    setReviewOpen(false);
    setBenefitOpen(false);
    setOtherDeliveryOpen(false);
    setReceiptFile(null);
    setPayMethod(null);
    setCouponInput("");
    setAppliedCoupon(null);
    utils.orders.promoStatus.invalidate();
  };

  const tapCreateCheckoutMutation = trpc.delivery.tapCreateCheckout.useMutation({
    onSuccess: (checkout) => {
      // لا نعتمد نتيجة العودة من المتصفح؛ صفحة النتيجة تتحقق لاحقاً من Webhook موثّق في الخادم.
      window.location.assign(checkout.redirectUrl);
    },
    onError: (err, variables) => {
      setTapRedirecting(false);
      toast.error(`${t("tapStartFailed")} ${err.message}`);
      // يبقى الطلب بانتظار الاعتماد ولا يصبح متاحاً للمندوبين. تعرض الصفحة حالة المحاولة الآمنة فقط.
      window.location.assign(`/customer/payment-result?order=${variables.orderId}`);
    },
  });

  const createMutation = trpc.orders.create.useMutation({
    onSuccess: (res, variables) => {
      resetStoreOrderDraft();
      if (variables.paymentMethod === "card") {
        setTapRedirecting(true);
        toast.message(t("tapRedirecting"));
        tapCreateCheckoutMutation.mutate({ token, orderId: res.id });
        return;
      }
      toast.success(res?.needsApproval ? t("orderApprovedToast") : t("storeOrderPlaced"));
      onOrdered();
    },
    onError: (err) => {
      toast.error(
        err.message === "لديك طلب نشط بالفعل" ? t("youHaveActiveOrderCustomer") : err.message
      );
    },
  });

  // خيارات إتمام الطلب (وسائل التوصيل والمناطق ووسائل الدفع وبيانات البنفت)
  const { data: checkoutOptions } = trpc.delivery.checkoutOptions.useQuery(
    { token },
    { enabled: reviewOpen }
  );
  // تثبيت مراجع المصفوفات: بدون useMemo تُنشأ مصفوفة جديدة كل render مما يسبب حلقة تحديث لا نهائية
  const zones = useMemo(() => checkoutOptions?.zones ?? [], [checkoutOptions?.zones]);
  const enabledDeliveryOptions = useMemo(
    () => checkoutOptions?.deliveryOptions ?? [],
    [checkoutOptions?.deliveryOptions]
  );
  const enabledPaymentMethods = useMemo(
    () => checkoutOptions?.paymentMethods ?? [],
    [checkoutOptions?.paymentMethods]
  );
  const selectedZone = zones.find((z) => z.id === selectedZoneId) ?? null;
  const selectedPaymentConfig = enabledPaymentMethods.find((m) => m.code === payMethod) ?? null;
  const tapHostedCheckoutAvailable = checkoutOptions?.tapHostedCheckoutAvailable === true;
  const checkoutSubmitting = createMutation.isPending || tapCreateCheckoutMutation.isPending || tapRedirecting;

  // ===== اقتراح منطقة التوصيل تلقائياً من موقع العميل =====
  // الموقع المحفوظ في ملف العميل يُستخدم كأساس، مع إمكانية تحديثه لحظياً من GPS الجهاز
  const { data: customerProfile } = trpc.auth.customerProfile.useQuery(
    { token },
    { enabled: reviewOpen }
  );
  const [gpsPoint, setGpsPoint] = useState<{ lat: number; lng: number } | null>(null);
  const [zoneAutoState, setZoneAutoState] = useState<{
    zoneId: number | null;
    exact: boolean;
    distanceKm: number | null;
  }>({ zoneId: null, exact: false, distanceKm: null });
  const [zoneAutoApplied, setZoneAutoApplied] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const customerPoint = useMemo(() => {
    if (gpsPoint) return gpsPoint;
    const lat = customerProfile?.locationLat;
    const lng = customerProfile?.locationLng;
    if (lat == null || lng == null) return null;
    const latNum = Number(lat);
    const lngNum = Number(lng);
    if (isNaN(latNum) || isNaN(lngNum)) return null;
    return { lat: latNum, lng: lngNum };
  }, [gpsPoint, customerProfile?.locationLat, customerProfile?.locationLng]);

  // حساب المنطقة الأنسب: داخل النطاق أولاً، وإلا الأقرب لمركز منطقة مُعرّفة
  const zoneSuggestion = useMemo(() => {
    if (!customerPoint) return { zoneId: null, exact: false, distanceKm: null };
    const geoZones = zones.filter((z) => z.centerLat != null && z.centerLng != null);
    if (geoZones.length === 0) return { zoneId: null, exact: false, distanceKm: null };
    const scored = geoZones
      .map((z) => ({
        zone: z,
        distanceKm: haversineKm(customerPoint.lat, customerPoint.lng, z.centerLat!, z.centerLng!),
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm);
    const inside = scored.find((s) => s.zone.radiusKm != null && s.distanceKm <= s.zone.radiusKm!);
    if (inside) {
      return { zoneId: inside.zone.id, exact: true, distanceKm: inside.distanceKm };
    }
    return { zoneId: scored[0].zone.id, exact: false, distanceKm: scored[0].distanceKm };
  }, [customerPoint, zones]);

  useEffect(() => {
    setZoneAutoState((prev) =>
      prev.zoneId === zoneSuggestion.zoneId &&
      prev.exact === zoneSuggestion.exact &&
      prev.distanceKm === zoneSuggestion.distanceKm
        ? prev
        : zoneSuggestion
    );
  }, [zoneSuggestion]);

  // تطبيق الاقتراح تلقائياً مرة واحدة عند فتح نافذة وسائل التوصيل الأخرى دون اختيار مسبق
  useEffect(() => {
    if (!otherDeliveryOpen) return;
    if (zoneAutoApplied) return;
    if (selectedZoneId != null) return;
    if (zoneSuggestion.zoneId == null || !zoneSuggestion.exact) return;
    setZoneDraft(String(zoneSuggestion.zoneId));
    setZoneAutoApplied(true);
  }, [otherDeliveryOpen, zoneAutoApplied, selectedZoneId, zoneSuggestion]);

  // إعادة تحديد الموقع من GPS الجهاز عند طلب العميل
  const detectZoneFromGps = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      toast.error(t("zoneAutoNoMatch"));
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsLoading(false);
        setGpsPoint({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setZoneAutoApplied(false);
      },
      () => {
        setGpsLoading(false);
        toast.error(t("zoneAutoNoMatch"));
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  };
  const suggestedZone = zones.find((z) => z.id === zoneAutoState.zoneId) ?? null;
  const validateCouponMutation = trpc.coupons.validate.useMutation({
    onSuccess: (res) => {
      if (res.valid) {
        setAppliedCoupon({ code: res.code, discount: res.discount, description: res.description });
        toast.success(t("reviewCouponApplied"));
      } else {
        setAppliedCoupon(null);
        toast.error(res.reason ?? t("error"));
      }
    },
    onError: (err) => {
      setAppliedCoupon(null);
      toast.error(err.message);
    },
  });

  const deliveryFee =
    deliveryOption === "paid_zone"
      ? (selectedZone?.fee ?? 0)
      : deliveryOption === "local"
        ? (checkoutOptions?.localDeliveryFee ?? 0)
        : 0;
  const couponDiscount = appliedCoupon?.discount ?? 0;
  const grandTotal = round3(Math.max(totalPrice + deliveryFee - couponDiscount, 0));

  /** نص تلميح رسوم التوصيل المحلي (يظهر على بطاقة «توصيل الحد») */
  const localFee = checkoutOptions?.localDeliveryFee ?? 0;
  const localFeeTip =
    localFee > 0 ? t("localFeeTipPaid").replace("{fee}", localFee.toFixed(3)) : t("localFeeTipFree");

  const checkout = () => {
    if (cart.length === 0) return;
    // فتح شاشة مراجعة الطلب بدل الإرسال المباشر
    setReviewOpen(true);
  };

  /** إرسال الطلب فعلياً (يُستدعى مباشرة أو بعد رفع إيصال البنفت) */
  const submitOrder = (receipt?: {
    base64: string;
    mimeType: "image/png" | "image/jpeg" | "image/webp" | "application/pdf";
  }) => {
    if (cart.length === 0 || !payMethod) return;
    const lines = cart.map(
      (i) => `${i.name} × ${i.qty} (${cartLineTotal(i).toFixed(3)} ${t("currencyBHD")})`
    );
    lines.push(`${t("storeTotal")}: ${totalPrice.toFixed(3)} ${t("currencyBHD")}`);
    createMutation.mutate({
      token,
      products: lines.join("\n"),
      fulfillmentType: fulfillType,
      paymentMethod: payMethod,
      deliveryOption,
      deliveryZoneId: deliveryOption === "paid_zone" ? (selectedZoneId ?? undefined) : undefined,
      paymentReceipt: receipt,
      couponCode: appliedCoupon?.code,
      storeItems: cart.map((i) => ({
        productId: i.id,
        name: i.name,
        qty: i.qty,
        price: i.price,
	        salePrice: cartAvgUnit(i) !== i.price ? cartAvgUnit(i) : i.salePrice,
	        lineTotal: cartLineTotal(i),
	        unitLabel: i.unitLabel,
	        unitFactor: i.unitFactor,
	      })),
    });
  };

  /** تأكيد الطلب من شاشة المراجعة: يتحقق من الدفع الإجباري ومنطقة التوصيل ثم يفتح نافذة البنفت إن لزم */
  const confirmOrder = () => {
    if (cart.length === 0) return;
    if (!payMethod) {
      toast.error(t("paymentRequired"));
      return;
    }
    if (payMethod === "card" && !tapHostedCheckoutAvailable) {
      toast.error(t("tapUnavailable"));
      return;
    }
    if (deliveryOption === "paid_zone" && !selectedZoneId) {
      toast.error(t("otherDeliveryZoneRequired"));
      setOtherDeliveryOpen(true);
      return;
    }
    if (selectedPaymentConfig?.requiresReceipt) {
      setBenefitOpen(true);
      return;
    }
    submitOrder();
  };

  /** اختيار إيصال الدفع وضغط الصور محلياً قبل تحويلها إلى base64. */
  const onReceiptPicked = async (file: File) => {
    const allowed = ["image/png", "image/jpeg", "image/webp", "application/pdf"] as const;
    if (!allowed.includes(file.type as (typeof allowed)[number])) {
      toast.error(t("benefitReceiptInvalid"));
      return;
    }
    const isImage = file.type.startsWith("image/");
    if ((!isImage && file.size > 5 * 1024 * 1024) || (isImage && file.size > 12 * 1024 * 1024)) {
      toast.error(t("benefitReceiptTooLarge"));
      return;
    }
    setReceiptProcessing(isImage);
    try {
      const compressed = isImage ? await compressImageFile(file) : null;
      const preparedFile = compressed?.file ?? file;
      const mimeType = compressed?.mimeType ?? (file.type as (typeof allowed)[number]);
      if (preparedFile.size > 5 * 1024 * 1024) {
        toast.error(t("benefitReceiptTooLarge"));
        return;
      }
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result || "");
          resolve(result.includes(",") ? result.split(",")[1] : result);
        };
        reader.onerror = reject;
        reader.readAsDataURL(preparedFile);
      });
      setReceiptFile({ name: preparedFile.name, base64, mimeType });
      if (compressed?.wasCompressed) toast.success(t("storeImageCompressed"));
    } catch {
      toast.error(t("benefitReceiptInvalid"));
    } finally {
      setReceiptProcessing(false);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4 pb-20">
        {/* هيكل عظمي للرأس */}
        <div className="h-28 rounded-3xl bg-gradient-to-br from-violet-200/70 via-indigo-200/60 to-fuchsia-200/60 animate-pulse" />
        {/* هيكل عظمي لكبسولات التصنيفات */}
        <div className="flex gap-2.5 overflow-hidden">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="shrink-0 flex flex-col items-center gap-1.5">
              <div className="h-14 w-14 rounded-2xl bg-violet-100 animate-pulse" />
              <div className="h-2 w-10 rounded-full bg-violet-100 animate-pulse" />
            </div>
          ))}
        </div>
        {/* هيكل عظمي لشبكة الأصناف */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="rounded-2xl overflow-hidden border border-violet-100/70 bg-white"
              style={{ animationDelay: `${i * 60}ms` }}
            >
              <div className="aspect-[4/3] bg-gradient-to-br from-violet-50 to-fuchsia-50 animate-pulse" />
              <div className="p-2 space-y-1.5">
                <div className="h-2 w-full rounded-full bg-slate-100 animate-pulse" />
                <div className="h-2 w-2/3 rounded-full bg-slate-100 animate-pulse" />
                <div className="h-6 w-full rounded-full bg-violet-100 animate-pulse mt-2" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (!products || products.length === 0) {
    return (
      <Card className="border-0 shadow-sm overflow-hidden rounded-3xl">
        <div className="h-1.5 bg-gradient-to-r from-violet-500 via-indigo-500 to-fuchsia-500" />
        <CardContent className="py-14 text-center">
          <div className="mx-auto mb-4 h-16 w-16 rounded-2xl bg-gradient-to-br from-violet-100 to-indigo-100 flex items-center justify-center">
            <Store className="w-8 h-8 text-violet-400" />
          </div>
          <p className="text-sm font-semibold text-slate-600">{t("storeEmptyCustomer")}</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4 pb-24">
      <BarcodeCameraScanner
        open={storeBarcodeScannerOpen}
        onOpenChange={setStoreBarcodeScannerOpen}
        onDetected={handleStoreBarcodeDetected}
      />
      {/* ===== رأس المتجر: تدرّج راقٍ + هالات ضوئية + بحث فوري ===== */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-violet-700 via-indigo-700 to-fuchsia-700 px-4 py-4 shadow-lg shadow-violet-300/40">
        {/* هالات ضوئية ناعمة */}
        <div className="pointer-events-none absolute -top-14 -end-10 h-40 w-40 rounded-full bg-fuchsia-400/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-16 -start-8 h-44 w-44 rounded-full bg-fuchsia-400/20 blur-3xl" />
        <div className="relative flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-white/70">
              <Sparkles className="h-3.5 w-3.5" />
              {t("storeTab")}
            </p>
            <h2 className="mt-0.5 text-lg font-extrabold leading-tight text-white drop-shadow-sm">
              {t("storeHeroTitle")}
            </h2>
            <p className="mt-0.5 text-[11px] leading-snug text-white/75 line-clamp-1">
              {t("storeHeroSubtitle")}
            </p>
          </div>
          <span className="shrink-0 rounded-2xl bg-white/15 px-2.5 py-1.5 text-center backdrop-blur-sm ring-1 ring-white/20">
            <span className="block text-base font-extrabold leading-none text-white tabular-nums">
              {displayable.length}
            </span>
            <span className="mt-0.5 block text-[9px] font-semibold text-white/70">
              {t("storeProductsTab")}
            </span>
          </span>
        </div>
        {/* شريط البحث الزجاجي */}
        <div className="relative mt-3">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/60" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("storeSearchPh")}
            className="h-10 w-full rounded-2xl border-0 bg-white/15 ps-9 pe-20 text-[13px] font-medium text-white placeholder:text-white/55 outline-none ring-1 ring-white/20 backdrop-blur-sm transition-all focus:bg-white/20 focus:ring-2 focus:ring-white/50"
          />
          <button
            type="button"
            onClick={() => setStoreBarcodeScannerOpen(true)}
            title={t("storeScanBarcode")}
            aria-label={t("storeScanBarcode")}
            className="absolute end-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-xl bg-white/15 text-white ring-1 ring-white/20 transition-all hover:bg-white/25 active:scale-95"
          >
            <ScanLine className="h-4 w-4" />
          </button>
          {search && (
            <button
              onClick={() => setSearch("")}
              title={t("storeClearSearch")}
              className="absolute end-10.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-white/20 text-white transition-transform active:scale-95"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* ===== كبسولات التصنيفات ===== */}
      {categories.length > 0 && (
        <div className="flex gap-2.5 overflow-x-auto pb-1.5 -mx-1 px-1 items-start [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button
            onClick={() => setCategory("all")}
            className="group shrink-0 flex flex-col items-center gap-1.5 w-16 active:scale-95 transition-transform duration-150"
          >
            <span
              className={`relative h-14 w-14 rounded-2xl flex items-center justify-center transition-all duration-200 ${
                category === "all"
                  ? "bg-gradient-to-br from-violet-600 via-indigo-600 to-fuchsia-600 text-white shadow-lg shadow-violet-300/60 scale-105"
                  : "bg-white text-violet-400 ring-1 ring-violet-100 shadow-sm"
              }`}
            >
              <Store className="w-6 h-6" />
              {category === "all" && (
                <span className="absolute -bottom-1 h-1.5 w-1.5 rounded-full bg-violet-600 ring-2 ring-white" />
              )}
            </span>
            <span
              className={`text-[10px] font-bold leading-tight line-clamp-1 ${
                category === "all" ? "text-violet-700" : "text-slate-500"
              }`}
            >
              {t("storeAllCategories")}
            </span>
          </button>
          {categories.map((c) => {
            const count = categoryCounts.get(c.key) ?? 0;
            const active = category === c.key;
            return (
              <button
                key={c.key}
                onClick={() => setCategory(c.key)}
                className="group shrink-0 flex flex-col items-center gap-1.5 w-16 active:scale-95 transition-transform duration-150"
              >
                <span
                  className={`relative h-14 w-14 rounded-2xl flex items-center justify-center transition-all duration-200 ${
                    active
                      ? "p-[2px] bg-gradient-to-br from-violet-600 via-indigo-600 to-fuchsia-600 shadow-lg shadow-violet-300/60 scale-105"
                      : "ring-1 ring-violet-100 shadow-sm bg-white"
                  }`}
                >
                  <span
                    className={`h-full w-full overflow-hidden rounded-[14px] flex items-center justify-center ${
                      c.imageUrl ? "bg-white" : "bg-gradient-to-br from-violet-50 to-fuchsia-50"
                    }`}
                  >
                    {c.imageUrl ? (
                      <img src={c.imageUrl} alt={c.name} className="w-full h-full object-cover" />
                    ) : (
                      <Package className="w-6 h-6 text-violet-300" />
                    )}
                  </span>
                  {count > 0 && (
                    <span className="absolute -top-1 -end-1 min-w-4 rounded-full bg-slate-900 px-1 text-[9px] font-bold leading-4 text-white tabular-nums shadow-sm">
                      {count}
                    </span>
                  )}
                  {active && (
                    <span className="absolute -bottom-1 h-1.5 w-1.5 rounded-full bg-violet-600 ring-2 ring-white" />
                  )}
                </span>
                <span
                  className={`text-[10px] font-bold leading-tight line-clamp-1 ${
                    active ? "text-violet-700" : "text-slate-500"
                  }`}
                >
                  {c.name}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* ===== عروض اليوم: شريط أفقي مميز (يظهر فقط بلا بحث ومع «الكل») ===== */}
      {offerProducts.length > 0 && !search.trim() && category === "all" && (
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-rose-50 via-amber-50 to-orange-50 ring-1 ring-amber-200/70 p-3">
          <div className="pointer-events-none absolute -top-10 -end-8 h-28 w-28 rounded-full bg-amber-300/25 blur-2xl" />
          <div className="relative flex items-center justify-between gap-2 mb-2.5">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-[13px] font-extrabold text-rose-700">
                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-br from-rose-500 to-orange-500 text-white shadow-sm shadow-rose-300/50">
                  <Flame className="h-3.5 w-3.5" />
                </span>
                {t("storeOffersSection")}
              </p>
              <p className="mt-0.5 text-[10px] font-medium text-amber-700/80 line-clamp-1">
                {t("storeOffersSubtitle")}
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-bold text-rose-600 ring-1 ring-rose-200">
              {t("storeItemsCount").replace("{count}", String(offerProducts.length))}
            </span>
          </div>
          <div className="relative flex gap-2.5 overflow-x-auto pb-1 snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {offerProducts.map((p) => {
              const off = Math.round((1 - Number(p.salePrice) / Number(p.price)) * 100);
              const inCart = cart.find((i) => i.id === p.id);
              const outOfStock = p.stockQuantity != null && p.stockQuantity <= 0;
              return (
                <div
                  key={p.id}
                  className="snap-start shrink-0 w-[112px] rounded-2xl bg-white p-2 shadow-sm ring-1 ring-rose-100 flex flex-col gap-1.5"
                >
                  <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-gradient-to-br from-rose-50 to-amber-50 flex items-center justify-center">
                    {p.imageUrl ? (
                      <img
                        src={p.imageUrl}
                        alt={p.name}
                        className={`max-w-[88%] max-h-[88%] object-contain ${outOfStock ? "grayscale" : ""}`}
                        loading="lazy"
                      />
                    ) : (
                      <Package className="h-7 w-7 text-rose-200" />
                    )}
                    <span className="absolute top-1 start-1 rounded-full bg-gradient-to-br from-rose-500 to-red-600 px-1.5 py-0.5 text-[9px] font-bold text-white shadow-sm">
                      −{off}%
                    </span>
                  </div>
                  <p className="text-[10px] font-bold leading-snug line-clamp-2 min-h-[26px]">{p.name}</p>
                  <p className="text-[11px] leading-none" dir="ltr">
                    <span className="font-extrabold text-rose-600">{Number(p.salePrice).toFixed(3)}</span>{" "}
                    <span className="text-[9px] text-slate-400 line-through">
                      {Number(p.price).toFixed(3)}
                    </span>
                  </p>
                  {outOfStock ? (
                    <span className="h-6 rounded-full bg-slate-100 text-[9px] font-bold text-slate-400 flex items-center justify-center">
                      {t("storeOutOfStock")}
                    </span>
                  ) : (
                    <button
                      onClick={() => addToCart(p)}
                      className="h-6 rounded-full bg-gradient-to-br from-rose-500 to-orange-500 text-[10px] font-bold text-white shadow-sm shadow-rose-300/50 transition-transform duration-150 active:scale-95"
                    >
                      {inCart ? `${inCart.qty} ×` : `+ ${t("storeAddToCart")}`}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ===== شريط العنوان والفرز ===== */}
      <div className="space-y-2">
        <p className="flex items-center gap-1.5 text-[13px] font-extrabold text-slate-700">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-violet-600 to-indigo-600 text-white shadow-sm shadow-violet-300/50">
            <Store className="h-3.5 w-3.5" />
          </span>
          <span className="whitespace-nowrap">
            {search.trim() ? t("storeSearchResults") : t("storeProductsSection")}
          </span>
          <span className="rounded-full bg-violet-50 px-1.5 py-0.5 text-[10px] font-bold text-violet-600 tabular-nums">
            {visible.length}
          </span>
        </p>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 -mx-1 px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <ArrowUpDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          {(
            [
              ["featured", t("storeSortDefault")],
              ["offers", t("storeSortOffers")],
              ["priceAsc", t("storeSortPriceAsc")],
              ["priceDesc", t("storeSortPriceDesc")],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setSortBy(key)}
              className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] font-bold transition-all duration-150 active:scale-95 ${
                sortBy === key
                  ? "bg-gradient-to-br from-violet-600 to-indigo-600 text-white shadow-sm shadow-violet-300/50"
                  : "bg-white text-slate-500 ring-1 ring-slate-200"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* لا نتائج بحث */}
      {visible.length === 0 && (
        <div className="rounded-3xl border border-dashed border-violet-200 bg-violet-50/40 py-12 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-white shadow-sm ring-1 ring-violet-100">
            <Search className="h-6 w-6 text-violet-300" />
          </div>
          <p className="text-sm font-semibold text-slate-600">{t("storeSearchNoResults")}</p>
          {search && (
            <button
              onClick={() => setSearch("")}
              className="mt-3 rounded-full bg-gradient-to-br from-violet-600 to-indigo-600 px-4 py-1.5 text-[11px] font-bold text-white shadow-sm transition-transform duration-150 active:scale-95"
            >
              {t("storeClearSearch")}
            </button>
          )}
        </div>
      )}

      {/* شبكة الأصناف */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {visible.map((p) => {
          const inCart = cart.find((i) => i.id === p.id);
          const promoBlocked = !!p.saleOncePerDay && usedPromoIds.has(p.id);
          const saleOn = !promoBlocked && isSaleActive(p, nowTs);
          const outOfStock = p.stockQuantity != null && p.stockQuantity <= 0;
          return (
            <Card
              key={p.id}
              className={`group relative overflow-hidden border-0 rounded-2xl bg-white flex flex-col h-full py-0 gap-0 shadow-[0_2px_10px_-4px_rgba(76,29,149,0.18)] ring-1 ring-violet-100/70 transition-all duration-200 hover:shadow-[0_10px_24px_-10px_rgba(76,29,149,0.35)] hover:-translate-y-0.5 ${
                outOfStock ? "opacity-75" : ""
              }`}
            >
              {/* شريط تدرّج علوي رقيق يوحّد الهوية */}
              <span
                className={`absolute inset-x-0 top-0 z-10 h-[3px] ${
                  saleOn
                    ? "bg-gradient-to-r from-rose-500 via-orange-400 to-amber-400"
                    : "bg-gradient-to-r from-violet-500 via-indigo-500 to-fuchsia-500"
                }`}
              />
              <div className="relative aspect-[4/3] w-full shrink-0 bg-gradient-to-br from-violet-50 via-white to-fuchsia-50 overflow-hidden flex items-center justify-center">
                {p.imageUrl ? (
                  <img
                    src={p.imageUrl}
                    alt={p.name}
                    className={`max-w-[85%] max-h-[85%] object-contain mx-auto transition-transform duration-300 group-hover:scale-[1.06] ${outOfStock ? "grayscale" : ""}`}
                    loading="lazy"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <Package className="w-8 h-8 text-violet-200" />
                  </div>
                )}
                {saleOn && (
                  <div className="absolute top-1 end-1 flex flex-col items-end gap-0.5">
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-gradient-to-br from-rose-500 to-red-600 text-white text-[9px] font-bold px-1.5 py-0.5 shadow-md shadow-rose-300/50">
                      {t("storeSpecialOffer")} −
                      {Math.round((1 - Number(p.salePrice) / Number(p.price)) * 100)}%
                    </span>
                    {p.saleQuantity != null && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-gradient-to-br from-amber-400 to-orange-500 text-white text-[8px] font-bold px-1.5 py-0.5 shadow-md shadow-amber-300/50">
                        {t("storeLimitedQty")}
                      </span>
                    )}
                  </div>
                )}
               {outOfStock && (
                 <div className="absolute inset-0 flex items-center justify-center bg-slate-900/40">
                   <span className="rounded-full bg-slate-800/90 text-white text-[10px] font-bold px-2.5 py-0.5 shadow-md">
                     {t("storeOutOfStock")}
                   </span>
                 </div>
               )}
                {/* اسم التصنيف مخفي عن العميل في المتجر — يُستخدم داخلياً للفلترة فقط */}
             </div>
              <CardContent className="p-2 flex flex-col flex-1 gap-1">
                {p.barcode && (
                  <p
                    className="text-[8px] text-slate-400 font-medium tabular-nums tracking-wide line-clamp-1 leading-none"
                    dir="ltr"
                  >
                    {p.barcode}
                  </p>
                )}
                <p className="text-[11px] font-semibold leading-snug line-clamp-2">{p.name}</p>
                {p.description && (
                  <p className="text-[10px] text-muted-foreground line-clamp-1 leading-tight">{p.description}</p>
                )}
                {saleOn && p.saleEndsAt != null && (
                  <SaleCountdown endsAt={p.saleEndsAt} label={t("storeSaleEndsIn")} />
                )}
                {(() => {
                  const tiers = parseTiers(p.tierPrices);
                  if (!tiers) return null;
                  return (
                    <div className="rounded-lg bg-amber-50 border border-amber-200/70 px-1.5 py-1 space-y-0.5">
                      <p className="text-[9px] font-bold text-amber-700 flex items-center gap-0.5">
                        <Layers className="w-2.5 h-2.5 shrink-0" />
                        {t("storeQtyPricing")}
                      </p>
                      {tiers.map((tr, i) => (
                        <p
                          key={i}
                          className="text-[9px] text-amber-800 flex items-center justify-between gap-1"
                        >
                          <span>
                            {tr.maxQty != null
                              ? t("storeTierRange")
                                  .replace("{min}", String(tr.minQty))
                                  .replace("{max}", String(tr.maxQty))
                              : t("storeTierFromOnly").replace("{min}", String(tr.minQty))}
                          </span>
                          <span className="font-bold tabular-nums" dir="ltr">
                            {tr.price.toFixed(3)}
                          </span>
                        </p>
                      ))}
                    </div>
                  );
                })()}
                <div className="flex flex-col items-center gap-1 mt-auto pt-1">
                  {saleOn ? (
                    <p className="text-[12px] leading-tight text-center" dir="ltr">
                      <span className="whitespace-nowrap bg-gradient-to-r from-rose-600 to-orange-500 bg-clip-text font-extrabold text-transparent">
                        {Number(p.salePrice).toFixed(3)} {t("currencyBHD")}
                      </span>
                      {" "}
                      <span className="text-slate-400 line-through text-[9px] whitespace-nowrap">
                        {Number(p.price).toFixed(3)}
                      </span>
                    </p>
                  ) : (
                    <p
                      className="whitespace-nowrap bg-gradient-to-r from-violet-700 to-indigo-600 bg-clip-text text-center text-[12px] font-extrabold text-transparent"
                      dir="ltr"
                    >
                      {Number(p.price).toFixed(3)} {t("currencyBHD")}
                    </p>
                  )}
                  {outOfStock ? (
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-400">
                      {t("storeOutOfStock")}
                    </span>
                  ) : inCart ? (
                    <div className="flex items-center gap-1.5 rounded-full bg-gradient-to-r from-violet-50 to-indigo-50 ring-1 ring-violet-200 px-1 py-0.5">
                      <button
                        className="h-6 w-6 rounded-full bg-white shadow-sm text-violet-600 font-bold text-sm transition-transform duration-150 active:scale-90"
                        onClick={() => changeQty(p.id, -1)}
                      >
                        −
                      </button>
                      <span className="text-xs font-extrabold w-4 text-center text-violet-700 tabular-nums">
                        {inCart.qty}
                      </span>
                      <button
                        className="h-6 w-6 rounded-full bg-gradient-to-br from-violet-600 to-indigo-600 text-white font-bold text-sm shadow-sm shadow-violet-300/50 transition-transform duration-150 active:scale-90"
                        onClick={() => changeQty(p.id, 1)}
                      >
                        +
                      </button>
                    </div>
                  ) : (
                    <Button
                      size="sm"
                      className="h-7 w-full max-w-[140px] rounded-full bg-gradient-to-r from-violet-600 via-indigo-600 to-fuchsia-600 hover:brightness-110 text-white text-[11px] font-bold px-2.5 shadow-sm shadow-violet-300/50 transition-all duration-150 active:scale-95"
                      onClick={() => addToCart(p)}
                    >
                      + {t("storeAddToCart")}
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* شريط السلة العائم */}
      {totalQty > 0 && (
        <div className="fixed bottom-4 inset-x-0 z-20 px-4">
          <div className="max-w-2xl mx-auto">
            <button
              onClick={() => setCartOpen(true)}
              className="relative w-full overflow-hidden flex items-center justify-between rounded-2xl bg-gradient-to-r from-violet-700 via-indigo-700 to-fuchsia-700 text-white px-4 py-3 shadow-xl shadow-violet-400/40 ring-1 ring-white/20 backdrop-blur transition-transform duration-150 active:scale-[0.98]"
            >
              <span className="pointer-events-none absolute -top-8 -end-6 h-24 w-24 rounded-full bg-white/15 blur-2xl" />
              <span className="flex items-center gap-2 text-sm font-bold">
                <span className="relative">
                  <ShoppingBag className="w-5 h-5" />
                  <span className="absolute -top-1.5 -end-1.5 h-4 w-4 rounded-full bg-white text-violet-700 text-[10px] font-extrabold flex items-center justify-center shadow-sm tabular-nums">
                    {totalQty}
                  </span>
                </span>
                {t("storeCart")}
              </span>
              <span className="text-sm font-extrabold tabular-nums" dir="ltr">
                {totalPrice.toFixed(3)} {t("currencyBHD")}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* نافذة السلة */}
      <Dialog open={cartOpen} onOpenChange={setCartOpen}>
        <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShoppingBag className="w-5 h-5 text-violet-600" />
              {t("storeCart")}
            </DialogTitle>
          </DialogHeader>
          {cart.length === 0 ? (
            <p className="text-center text-sm text-muted-foreground py-8">{t("storeCartEmpty")}</p>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-muted-foreground">{t("storeCartHint")}</p>
              <div className="space-y-2">
                {cart.map((i) => (
                  <div
                    key={i.id}
                    className="flex items-center gap-2.5 rounded-xl border border-violet-100 bg-violet-50/40 p-2"
                  >
                    <div className="h-11 w-11 rounded-lg overflow-hidden bg-white shrink-0">
                      {i.imageUrl ? (
                        <img src={i.imageUrl} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <Package className="w-5 h-5 text-violet-200" />
                        </div>
                      )}
                    </div>
	                    <div className="flex-1 min-w-0">
	                      <p className="text-sm font-semibold line-clamp-1">{i.name}</p>
	                      {i.unitOptions.length > 1 ? (
	                        <label className="mt-1 flex items-center gap-1.5 text-[10px] font-semibold text-violet-700">
	                          <span className="shrink-0">الوحدة:</span>
	                          <select
	                            value={i.unitLabel}
	                            onChange={(event) => changeUnit(i.id, event.target.value)}
	                            className="min-w-0 flex-1 rounded-md border border-violet-200 bg-white px-1.5 py-1 text-[11px] font-bold text-slate-700 outline-none focus:ring-2 focus:ring-violet-300"
	                          >
	                            {i.unitOptions.map((option) => (
	                              <option key={option.label} value={option.label}>
	                                {option.label} · {(option.price ?? i.price).toFixed(3)} {t("currencyBHD")}
	                              </option>
	                            ))}
	                          </select>
	                        </label>
                      ) : (
                        <p className="mt-0.5 text-[10px] font-semibold text-muted-foreground">الوحدة: {i.unitLabel}</p>
                      )}
	                      <p className="text-xs font-bold" dir="ltr">
                        <span
                          className={
                            cartAvgUnit(i) < i.price
                              ? "text-rose-600"
                              : cartAvgUnit(i) > i.price
                                ? "text-amber-700"
                                : "text-violet-600"
                          }
                        >
                          {cartLineTotal(i).toFixed(3)} {t("currencyBHD")}
                        </span>
                        {cartAvgUnit(i) < i.price && (
                          <span className="text-muted-foreground line-through text-[10px] ms-1">
                            {(i.price * i.qty).toFixed(3)}
                          </span>
                        )}
                      </p>
                      {i.tiers && (
                        <p className="text-[9px] text-amber-700 font-semibold">
                          {t("storeTierApplied").replace(
                            "{price}",
                            cartAvgUnit(i).toFixed(3)
                          )}
                        </p>
                      )}
                      {i.promoUsedToday && (
                        <p className="text-[9px] text-violet-700 font-semibold bg-violet-50 rounded px-1 py-0.5 mt-0.5">
                          {t("cartDailyPromoUsed")}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        className="h-7 w-7 rounded-full bg-white border border-violet-200 text-violet-600 font-bold active:scale-95 transition-transform"
                        onClick={() => changeQty(i.id, -1)}
                      >
                        −
                      </button>
                      <span className="text-sm font-bold w-5 text-center">{i.qty}</span>
                      <button
                        className="h-7 w-7 rounded-full bg-gradient-to-br from-violet-500 to-purple-600 text-white font-bold active:scale-95 transition-transform"
                        onClick={() => changeQty(i.id, 1)}
                      >
                        +
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between border-t pt-3">
                <span className="text-sm font-bold">{t("storeTotal")}</span>
                <span className="text-base font-bold text-violet-700" dir="ltr">
                  {totalPrice.toFixed(3)} {t("currencyBHD")}
                </span>
              </div>
              {hasActiveOrder && (
                <p className="text-xs text-amber-600 bg-amber-50 rounded-lg p-2">
                  {t("youHaveActiveOrderCustomer")}
                </p>
              )}
              <Button
                className="w-full bg-gradient-to-br from-violet-600 to-purple-700 hover:from-violet-700 hover:to-purple-800"
                disabled={createMutation.isPending || hasActiveOrder}
                onClick={checkout}
              >
                {createMutation.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  t("storeCheckout")
                )}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* نافذة مراجعة الطلب قبل الإرسال */}
      <Dialog open={reviewOpen} onOpenChange={setReviewOpen}>
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Receipt className="w-5 h-5 text-violet-600" />
              {t("reviewOrderTitle")}
            </DialogTitle>
            <DialogDescription>{t("reviewOrderHint")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {/* ملخص الأصناف */}
            <div className="space-y-1.5">
              <p className="text-xs font-bold text-muted-foreground">{t("reviewItems")}</p>
              <div className="rounded-xl border border-violet-100 divide-y divide-violet-50 overflow-hidden">
                {cart.map((i) => (
                  <div key={i.id} className="flex items-center justify-between gap-2 px-3 py-2 bg-violet-50/30">
	                    <span className="text-sm line-clamp-1">
	                      {i.name} <span className="text-muted-foreground text-xs">· {i.unitLabel} × {i.qty}</span>
                    </span>
                    <span className="text-sm font-semibold shrink-0" dir="ltr">
                      {cartLineTotal(i).toFixed(3)} {t("currencyBHD")}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* وسيلة التوصيل — ثلاثة خيارات */}
            <div className="space-y-1.5">
              <p className="text-xs font-bold text-muted-foreground">{t("reviewFulfillment")}</p>
              <TooltipProvider delayDuration={150}>
                <div className="grid grid-cols-3 gap-2.5">
                {(enabledDeliveryOptions.length > 0
                  ? enabledDeliveryOptions
                  : ([
                      { code: "local" as const, nameAr: t("deliveryOptLocal"), nameEn: t("deliveryOptLocal") },
                      { code: "paid_zone" as const, nameAr: t("deliveryOptOther"), nameEn: t("deliveryOptOther") },
                      { code: "pickup" as const, nameAr: t("deliveryOptPickup"), nameEn: t("deliveryOptPickup") },
                    ] as { code: "local" | "paid_zone" | "pickup"; nameAr: string; nameEn: string }[])
                ).map((opt) => {
                  const active = deliveryOption === opt.code;
                  const Icon = opt.code === "pickup" ? Store : opt.code === "paid_zone" ? Layers : Truck;
                  const theme =
                    opt.code === "local"
                      ? {
                          ring: "ring-violet-400",
                          bg: "bg-gradient-to-br from-violet-50 to-purple-100/70",
                          iconOn: "bg-gradient-to-br from-violet-500 to-purple-600 text-white shadow-violet-300/50",
                          text: "text-violet-800",
                        }
                      : opt.code === "paid_zone"
                        ? {
                            ring: "ring-violet-400",
                            bg: "bg-gradient-to-br from-violet-50 to-fuchsia-100/70",
                            iconOn:
                              "bg-gradient-to-br from-violet-500 to-fuchsia-600 text-white shadow-violet-300/50",
                            text: "text-violet-800",
                          }
                        : {
                            ring: "ring-amber-400",
                            bg: "bg-gradient-to-br from-amber-50 to-orange-100/70",
                            iconOn:
                              "bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-amber-300/50",
                            text: "text-amber-800",
                          };
                  return (
                    <button
                      key={opt.code}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setDeliveryOption(opt.code);
                        if (opt.code === "paid_zone") {
                          setZoneDraft(selectedZoneId ? String(selectedZoneId) : "");
                          setOtherDeliveryOpen(true);
                        } else {
                          setSelectedZoneId(null);
                        }
                      }}
                      className={`group relative aspect-square w-full overflow-hidden rounded-2xl p-2 flex flex-col items-center justify-center gap-1.5 text-center transition-[transform,box-shadow,background-color] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] ${
                        active
                          ? `${theme.bg} ${theme.text} ring-2 ${theme.ring} shadow-md font-semibold`
                          : "bg-white ring-1 ring-slate-200 text-slate-500 hover:ring-slate-300 hover:shadow-sm"
                      }`}
                    >
                      {active && (
                        <span className="absolute top-1.5 end-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-white/90 shadow-sm">
                          <Check className="h-2.5 w-2.5" strokeWidth={3} />
                        </span>
                      )}
                      <span
                        className={`flex h-9 w-9 items-center justify-center rounded-xl transition-all duration-200 ${
                          active
                            ? `${theme.iconOn} shadow-md`
                            : "bg-slate-100 text-slate-400 group-hover:bg-slate-200"
                        }`}
                      >
                        <Icon className="h-5 w-5" />
                      </span>
                      <span className="px-0.5 text-[11px] leading-tight line-clamp-2">
                        {isEn ? opt.nameEn : opt.nameAr}
                      </span>
                      {active && opt.code === "paid_zone" && selectedZone && (
                        <span
                          className="rounded-full bg-white/80 px-1.5 py-0.5 text-[10px] font-bold tabular-nums"
                          dir="ltr"
                        >
                          {selectedZone.fee.toFixed(3)} {t("currencyBHD")}
                        </span>
                      )}
                      {opt.code === "local" && (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span
                              role="button"
                              tabIndex={0}
                              aria-label={localFeeTip}
                              onClick={(e) => e.stopPropagation()}
                              onKeyDown={(e) => e.stopPropagation()}
                              className="absolute bottom-1.5 start-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-white/85 text-slate-400 shadow-sm ring-1 ring-slate-200 transition-colors hover:text-violet-600 hover:ring-violet-300"
                            >
                              <Info className="h-2.5 w-2.5" strokeWidth={2.5} />
                            </span>
                          </TooltipTrigger>
                          <TooltipContent side="top" className="max-w-[220px] text-center">
                            {localFeeTip}
                          </TooltipContent>
                        </Tooltip>
                      )}
                    </button>
                  );
                })}
                </div>
              </TooltipProvider>
              {deliveryOption === "paid_zone" && (
                <div className="flex items-center justify-between rounded-lg bg-amber-50 border border-amber-100 px-2.5 py-1.5">
                  <span className="text-[11px] text-amber-800">
                    {selectedZone
                      ? `${t("selectedZone")}: ${isEn ? (selectedZone.nameEn ?? selectedZone.name) : selectedZone.name}`
                      : t("otherDeliveryZoneRequired")}
                    {selectedZone && zoneAutoState.exact && zoneAutoState.zoneId === selectedZone.id && (
                      <span className="ms-1 inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-700">
                        <MapPin className="w-3 h-3" />
                        {t("zoneAutoSuggestedBadge")}
                      </span>
                    )}
                  </span>
                  <button
                    type="button"
                    className="text-[11px] font-semibold text-violet-700 hover:underline"
                    onClick={() => {
                      setZoneDraft(selectedZoneId ? String(selectedZoneId) : "");
                      setOtherDeliveryOpen(true);
                    }}
                  >
                    {t("changeSelection")}
                  </button>
                </div>
              )}
            </div>

            {/* وسيلة الدفع — إجبارية الاختيار */}
            <div className="space-y-1.5">
              <p className="text-xs font-bold text-muted-foreground">
                {t("reviewPayment")} <span className="text-rose-600">*</span>
              </p>
              <TooltipProvider delayDuration={150}>
                <div className="grid grid-cols-3 gap-2.5">
                {(enabledPaymentMethods.length > 0
                  ? enabledPaymentMethods
                  : ([
                      { code: "cash" as const, nameAr: t("payCashLabel"), nameEn: t("payCashLabel"), requiresReceipt: false },
                      { code: "card" as const, nameAr: t("payCardLabel"), nameEn: t("payCardLabel"), requiresReceipt: false },
                      { code: "benefit" as const, nameAr: t("payBenefitLabel"), nameEn: t("payBenefitLabel"), requiresReceipt: true },
                    ] as { code: "cash" | "card" | "benefit" | "deferred"; nameAr: string; nameEn: string; requiresReceipt: boolean }[])
                ).map((m) => {
                  const active = payMethod === m.code;
                  const cardUnavailable = m.code === "card" && checkoutOptions != null && !tapHostedCheckoutAvailable;
                  const PayIcon =
                    m.code === "cash"
                      ? ShoppingBag
                      : m.code === "card"
                        ? CreditCard
                        : m.code === "benefit"
                          ? Phone
                          : Clock;
                  const payTheme =
                    m.code === "cash"
                      ? {
                          ring: "ring-emerald-400",
                          bg: "bg-gradient-to-br from-emerald-50 to-teal-100/70",
                          iconOn:
                            "bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-emerald-300/50",
                          text: "text-emerald-800",
                          hint: "hover:text-emerald-600 hover:ring-emerald-300",
                        }
                      : m.code === "card"
                        ? {
                            ring: "ring-indigo-400",
                            bg: "bg-gradient-to-br from-indigo-50 to-blue-100/70",
                            iconOn:
                              "bg-gradient-to-br from-indigo-500 to-blue-600 text-white shadow-indigo-300/50",
                            text: "text-indigo-800",
                            hint: "hover:text-indigo-600 hover:ring-indigo-300",
                          }
                        : m.code === "benefit"
                          ? {
                              ring: "ring-rose-400",
                              bg: "bg-gradient-to-br from-rose-50 to-pink-100/70",
                              iconOn:
                                "bg-gradient-to-br from-rose-500 to-pink-600 text-white shadow-rose-300/50",
                              text: "text-rose-800",
                              hint: "hover:text-rose-600 hover:ring-rose-300",
                            }
                          : {
                              ring: "ring-slate-400",
                              bg: "bg-gradient-to-br from-slate-50 to-slate-200/70",
                              iconOn:
                                "bg-gradient-to-br from-slate-500 to-slate-700 text-white shadow-slate-300/50",
                              text: "text-slate-800",
                              hint: "hover:text-slate-600 hover:ring-slate-300",
                            };
                  const payTip =
                    m.code === "cash"
                      ? t("payTipCash")
                      : m.code === "card"
                        ? (cardUnavailable ? t("tapUnavailable") : t("payTipCard"))
                        : m.code === "benefit"
                          ? t("payTipBenefit")
                          : t("payTipDeferred");
                  return (
                    <button
                      key={m.code}
                      type="button"
                      aria-pressed={active}
                      disabled={cardUnavailable || checkoutSubmitting}
                      onClick={() => {
                        if (cardUnavailable || checkoutSubmitting) return;
                        setPayMethod(m.code);
                        if (!m.requiresReceipt) setReceiptFile(null);
                      }}
                      className={`group relative aspect-square w-full overflow-hidden rounded-2xl p-2 flex flex-col items-center justify-center gap-1.5 text-center transition-[transform,box-shadow,background-color] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-55 ${
                        active
                          ? `${payTheme.bg} ${payTheme.text} ring-2 ${payTheme.ring} shadow-md font-semibold`
                          : "bg-white ring-1 ring-slate-200 text-slate-500 hover:ring-slate-300 hover:shadow-sm"
                      }`}
                    >
                      {active && (
                        <span className="absolute top-1.5 end-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-white/90 shadow-sm">
                          <Check className="h-2.5 w-2.5" strokeWidth={3} />
                        </span>
                      )}
                      <span
                        className={`flex h-9 w-9 items-center justify-center rounded-xl transition-all duration-200 ${
                          active
                            ? `${payTheme.iconOn} shadow-md`
                            : "bg-slate-100 text-slate-400 group-hover:bg-slate-200"
                        }`}
                      >
                        {m.code === "benefit" ? (
                          <img
                            src={BENEFIT_LOGO}
                            alt="Benefit"
                            className={`h-5 w-5 rounded-md object-contain transition-all duration-200 ${
                              active ? "" : "opacity-70 grayscale group-hover:opacity-90 group-hover:grayscale-0"
                            }`}
                          />
                        ) : (
                          <PayIcon className="h-5 w-5" />
                        )}
                      </span>
                      <span className="px-0.5 text-[11px] leading-tight line-clamp-2">
                        {isEn ? m.nameEn : m.nameAr}
                      </span>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span
                            role="button"
                            tabIndex={0}
                            aria-label={payTip}
                            onClick={(e) => e.stopPropagation()}
                            onKeyDown={(e) => e.stopPropagation()}
                            className={`absolute bottom-1.5 start-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-white/85 text-slate-400 shadow-sm ring-1 ring-slate-200 transition-colors ${payTheme.hint}`}
                          >
                            <Info className="h-2.5 w-2.5" strokeWidth={2.5} />
                          </span>
                        </TooltipTrigger>
                        <TooltipContent side="top" className="max-w-[220px] text-center">
                          {payTip}
                        </TooltipContent>
                      </Tooltip>
                    </button>
                  );
                })}
                </div>
              </TooltipProvider>
              {selectedPaymentConfig?.requiresApproval && (
                <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-100 rounded-lg px-2.5 py-1.5">
                  {t("benefitApprovalNote")}
                </p>
              )}
              {payMethod === "card" && (
                <p className="text-[11px] text-indigo-800 bg-indigo-50 border border-indigo-100 rounded-lg px-2.5 py-1.5" role="status">
                  {tapHostedCheckoutAvailable ? t("tapSandboxNote") : t("tapUnavailable")}
                </p>
              )}
            </div>

            {/* كوبون الخصم */}
            <div className="space-y-1.5">
              <p className="text-xs font-bold text-muted-foreground">{t("reviewCoupon")}</p>
              {appliedCoupon ? (
                <div className="flex items-center justify-between rounded-xl border border-green-200 bg-green-50 px-3 py-2">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-green-600 shrink-0" />
                    <div>
                      <p className="text-sm font-bold text-green-700" dir="ltr">
                        {appliedCoupon.code}
                      </p>
                      <p className="text-xs text-green-600" dir="ltr">
                        - {appliedCoupon.discount.toFixed(3)} {t("currencyBHD")}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="text-xs text-rose-600 hover:underline"
                    onClick={() => {
                      setAppliedCoupon(null);
                      setCouponInput("");
                    }}
                  >
                    {t("reviewCouponRemove")}
                  </button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <Input
                    dir="ltr"
                    placeholder={t("reviewCouponPh")}
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    className="flex-1"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    className="shrink-0 border-violet-300 text-violet-700"
                    disabled={!couponInput.trim() || validateCouponMutation.isPending}
                    onClick={() =>
                      validateCouponMutation.mutate({
                        token,
                        code: couponInput.trim(),
                        subtotal: totalPrice,
                      })
                    }
                  >
                    {validateCouponMutation.isPending ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      t("reviewCouponApply")
                    )}
                  </Button>
                </div>
              )}
            </div>

            {/* الإجماليات */}
            <div className="rounded-xl bg-violet-50/60 border border-violet-100 p-3 space-y-1.5">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">{t("reviewSubtotal")}</span>
                <span dir="ltr">
                  {totalPrice.toFixed(3)} {t("currencyBHD")}
                </span>
              </div>
              {fulfillType === "delivery" && (
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">{t("reviewDeliveryFee")}</span>
                  <span dir="ltr">
                    {deliveryFee > 0
                      ? `${deliveryFee.toFixed(3)} ${t("currencyBHD")}`
                      : t("reviewFreeDelivery")}
                  </span>
                </div>
              )}
              {couponDiscount > 0 && (
                <div className="flex items-center justify-between text-sm text-green-600">
                  <span>{t("reviewCouponDiscount")}</span>
                  <span dir="ltr">
                    - {couponDiscount.toFixed(3)} {t("currencyBHD")}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between border-t border-violet-200 pt-1.5">
                <span className="text-sm font-bold">{t("reviewGrandTotal")}</span>
                <span className="text-base font-bold text-violet-700" dir="ltr">
                  {grandTotal.toFixed(3)} {t("currencyBHD")}
                </span>
              </div>
            </div>

            <p className="text-[11px] text-muted-foreground bg-violet-50 border border-violet-100 rounded-lg px-2.5 py-1.5 flex items-center gap-1.5">
              <MessageCircle className="w-3.5 h-3.5 text-violet-500 shrink-0" />
              {t("reviewInvoiceNote")}
            </p>

            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1 border-gray-300"
                onClick={() => setReviewOpen(false)}
                disabled={checkoutSubmitting}
              >
                {t("reviewBack")}
              </Button>
              <Button
                className="flex-1 bg-gradient-to-br from-violet-600 to-purple-700 hover:from-violet-700 hover:to-purple-800"
                disabled={
                  checkoutSubmitting ||
                  hasActiveOrder ||
                  cart.length === 0 ||
                  (payMethod === "card" && !tapHostedCheckoutAvailable)
                }
                onClick={confirmOrder}
              >
                {checkoutSubmitting ? (
                  <span className="inline-flex items-center gap-1.5"><Loader2 className="w-4 h-4 animate-spin" />{tapRedirecting ? t("tapRedirecting") : t("reviewConfirm")}</span>
                ) : (
                  t("reviewConfirm")
                )}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* نافذة وسائل التوصيل الأخرى — توصيل عبر المناديب برسوم منطقة */}
      <Dialog open={otherDeliveryOpen} onOpenChange={setOtherDeliveryOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Layers className="w-5 h-5 text-violet-600" />
              {t("otherDeliveryTitle")}
            </DialogTitle>
            <DialogDescription>{t("otherDeliveryHint")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="rounded-xl border border-violet-200 bg-violet-50/60 p-3 flex items-start gap-2">
              <Truck className="w-4 h-4 text-violet-600 mt-0.5 shrink-0" />
              <p className="text-sm font-semibold text-violet-800">{t("otherDeliveryCourier")}</p>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-muted-foreground">{t("otherDeliveryZone")}</Label>
              {zones.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-3 py-4 text-center text-[12px] text-muted-foreground">
                  {t("otherDeliveryZonePh")}
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2 max-h-[46vh] overflow-y-auto pe-0.5">
                  {zones.map((z) => {
                    const zActive = zoneDraft === String(z.id);
                    const isSuggested = suggestedZone?.id === z.id;
                    return (
                      <button
                        key={z.id}
                        type="button"
                        aria-pressed={zActive}
                        onClick={() => setZoneDraft(String(z.id))}
                        className={`group relative aspect-square w-full overflow-hidden rounded-xl p-1.5 flex flex-col items-center justify-center gap-1 text-center transition-[transform,box-shadow,background-color] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] ${
                          zActive
                            ? "bg-gradient-to-br from-violet-50 to-fuchsia-100/70 text-violet-800 ring-2 ring-violet-400 shadow-md font-semibold"
                            : "bg-white ring-1 ring-slate-200 text-slate-500 hover:ring-slate-300 hover:shadow-sm"
                        }`}
                      >
                        {zActive && (
                          <span className="absolute top-1 end-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-white/90 shadow-sm">
                            <Check className="h-2 w-2" strokeWidth={3} />
                          </span>
                        )}
                        {isSuggested && !zActive && (
                          <span className="absolute top-1 start-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 ring-1 ring-emerald-200">
                            <MapPin className="h-2 w-2" strokeWidth={2.5} />
                          </span>
                        )}
                        <span
                          className={`flex h-7 w-7 items-center justify-center rounded-lg transition-all duration-200 ${
                            zActive
                              ? "bg-gradient-to-br from-violet-500 to-fuchsia-600 text-white shadow-md shadow-violet-300/50"
                              : "bg-slate-100 text-slate-400 group-hover:bg-slate-200"
                          }`}
                        >
                          <MapPin className="h-4 w-4" />
                        </span>
                        <span className="px-0.5 text-[10px] leading-tight line-clamp-2">
                          {isEn ? (z.nameEn ?? z.name) : z.name}
                        </span>
                        <span
                          className={`rounded-full px-1 py-0.5 text-[9px] font-bold tabular-nums ${
                            zActive ? "bg-white/80 text-violet-800" : "bg-slate-100 text-slate-500"
                          }`}
                          dir="ltr"
                        >
                          {z.fee.toFixed(3)} {t("currencyBHD")}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
            {/* الاقتراح التلقائي حسب موقع العميل */}
            <div className="rounded-xl border border-dashed border-emerald-200 bg-emerald-50/60 p-2.5 space-y-2">
              {suggestedZone ? (
                <div className="flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                  <div className="flex-1 space-y-0.5">
                    <p className="text-[12px] font-semibold text-emerald-800">
                      {zoneAutoState.exact ? t("zoneAutoSuggested") : t("zoneAutoNearest")}:{" "}
                      {isEn ? (suggestedZone.nameEn ?? suggestedZone.name) : suggestedZone.name}
                    </p>
                    {zoneAutoState.distanceKm != null && (
                      <p className="text-[11px] text-emerald-700" dir="ltr">
                        {formatDistance(zoneAutoState.distanceKm, isEn ? "en" : "ar")}
                      </p>
                    )}
                    {zoneDraft !== String(suggestedZone.id) && (
                      <button
                        type="button"
                        className="text-[11px] font-semibold text-emerald-700 hover:underline"
                        onClick={() => setZoneDraft(String(suggestedZone.id))}
                      >
                        {t("zoneAutoSuggestedBadge")}
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-muted-foreground">{t("zoneAutoNoMatch")}</p>
              )}
              <button
                type="button"
                disabled={gpsLoading}
                onClick={detectZoneFromGps}
                className="w-full flex items-center justify-center gap-1.5 rounded-lg border border-emerald-300 bg-white/70 px-2 py-1.5 text-[11px] font-semibold text-emerald-700 disabled:opacity-60"
              >
                {gpsLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <MapPin className="w-3.5 h-3.5" />
                )}
                {t("zoneAutoRecheck")}
              </button>
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1 border-gray-300"
                onClick={() => {
                  setOtherDeliveryOpen(false);
                  if (!selectedZoneId) setDeliveryOption("local");
                }}
              >
                {t("reviewBack")}
              </Button>
              <Button
                className="flex-1 bg-violet-600 hover:bg-violet-700"
                disabled={!zoneDraft}
                onClick={() => {
                  if (!zoneDraft) {
                    toast.error(t("otherDeliveryZoneRequired"));
                    return;
                  }
                  setSelectedZoneId(Number(zoneDraft));
                  setDeliveryOption("paid_zone");
                  setOtherDeliveryOpen(false);
                }}
              >
                {t("otherDeliveryConfirm")}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* نافذة الدفع عبر بنفت — رقم الحساب + نسخ + رفع إيصال الدفع */}
      <Dialog open={benefitOpen} onOpenChange={setBenefitOpen}>
        <DialogContent className="max-w-sm max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Phone className="w-5 h-5 text-rose-600" />
              {t("benefitTitle")}
            </DialogTitle>
            <DialogDescription>{t("benefitHint")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {/* رقم حساب البنفت مع زر النسخ */}
            {checkoutOptions?.benefitAccount ? (
              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-muted-foreground">{t("benefitAccountLabel")}</Label>
                <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50/70 px-3 py-2.5">
                  <span className="flex-1 text-sm font-bold text-rose-800 tracking-wide" dir="ltr">
                    {checkoutOptions.benefitAccount}
                  </span>
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    className="h-8 w-8 shrink-0 border-rose-300 text-rose-700"
                    title={t("benefitCopy")}
                    aria-label={t("benefitCopy")}
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(checkoutOptions.benefitAccount);
                        toast.success(t("benefitCopied"));
                      } catch {
                        toast.error(t("error"));
                      }
                    }}
                  >
                    <Copy className="w-4 h-4" />
                  </Button>
                </div>
                {checkoutOptions.benefitNote && (
                  <p className="text-[11px] text-muted-foreground">{checkoutOptions.benefitNote}</p>
                )}
              </div>
            ) : (
              <p className="text-xs text-amber-800 bg-amber-50 border border-amber-100 rounded-lg px-2.5 py-2">
                {t("benefitNoAccount")}
              </p>
            )}

            {/* المبلغ المستحق */}
            <div className="flex items-center justify-between rounded-xl bg-violet-50 border border-violet-100 px-3 py-2">
              <span className="text-sm font-bold">{t("reviewGrandTotal")}</span>
              <span className="text-base font-bold text-violet-700" dir="ltr">
                {grandTotal.toFixed(3)} {t("currencyBHD")}
              </span>
            </div>

            {/* رفع إيصال الدفع */}
            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-muted-foreground">
                {t("benefitReceiptLabel")} <span className="text-rose-600">*</span>
              </Label>
              <input
                ref={receiptInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,application/pdf"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onReceiptPicked(f);
                  e.target.value = "";
                }}
              />
              <input
                ref={receiptCameraInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onReceiptPicked(f);
                  e.target.value = "";
                }}
              />
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Button
                  type="button"
                  className="bg-violet-600 hover:bg-violet-700"
                  onClick={() => receiptCameraInputRef.current?.click()}
                  disabled={receiptProcessing}
                >
                  <Camera className="w-4 h-4 me-1.5" />
                  {t("benefitReceiptCapture")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="border-dashed border-violet-300 text-violet-700"
                  onClick={() => receiptInputRef.current?.click()}
                  disabled={receiptProcessing}
                >
                  <Upload className="w-4 h-4 me-1.5" />
                  {t("benefitReceiptPick")}
                </Button>
              </div>
              <p className="text-[11px] leading-relaxed text-muted-foreground">{t("benefitReceiptCameraHint")}</p>
              {receiptProcessing && <div role="status" className="flex items-center gap-2 rounded-lg border border-violet-100 bg-violet-50 px-2.5 py-2 text-xs font-semibold text-violet-800"><Loader2 className="h-4 w-4 animate-spin" />{t("storeImageCompressing")}</div>}
              {receiptFile && (
                <div className="flex items-center gap-2 rounded-lg bg-green-50 border border-green-200 px-2.5 py-1.5">
                  <CheckCircle2 className="w-4 h-4 text-green-600 shrink-0" />
                  <span className="text-xs text-green-800 line-clamp-1 flex-1">{receiptFile.name}</span>
                  <button
                    type="button"
                    className="text-[11px] text-rose-600 hover:underline shrink-0"
                    onClick={() => setReceiptFile(null)}
                  >
                    {t("reviewCouponRemove")}
                  </button>
                </div>
              )}
            </div>

            <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-100 rounded-lg px-2.5 py-1.5">
              {t("benefitApprovalNote")}
            </p>

            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1 border-gray-300"
                onClick={() => setBenefitOpen(false)}
                disabled={createMutation.isPending}
              >
                {t("reviewBack")}
              </Button>
              <Button
                className="flex-1 bg-rose-600 hover:bg-rose-700"
                disabled={createMutation.isPending || !receiptFile}
                onClick={() => {
                  if (!receiptFile) {
                    toast.error(t("benefitReceiptRequired"));
                    return;
                  }
                  submitOrder({ base64: receiptFile.base64, mimeType: receiptFile.mimeType });
                }}
              >
                {createMutation.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  t("benefitSendOrder")
                )}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// شارة طريقة الدفع في سجل الطلبات (المحتوى الفعلي)
function PaymentMethodBadgeInner({ method }: { method: string }) {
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

// ==================== سجل الطلبات مع نافذة تفاصيل الطلب السابق ====================
type HistoryOrder = {
  id: number;
  orderNumber: string | null;
  products: string | null;
  deliveryAddress: string | null;
  status: string;
  fulfillmentType: string | null;
  invoiceNumber: string | null;
  paymentMethod: string | null;
  invoicePdfUrl: string | null;
  notes: string | null;
  createdAt: Date | string | null;
  acceptedAt: Date | string | null;
  pickedUpAt: Date | string | null;
  deliveredAt: Date | string | null;
  driverName: string | null;
};

// خط زمني مرئي لمراحل تقدم الطلب داخل نافذة التفاصيل — بألوان الهوية السماوية
function OrderProgressTimeline({ order }: { order: HistoryOrder }) {
  const { t } = useLanguage();
  const cancelled = order.status === "cancelled";
  const steps = [
    { key: "new", label: t("statusNew"), icon: Package, at: order.createdAt },
    { key: "accepted", label: t("statusAccepted"), icon: CheckCircle2, at: order.acceptedAt },
    { key: "in_delivery", label: t("statusInDelivery"), icon: Truck, at: order.pickedUpAt },
    { key: "delivered", label: t("statusDelivered"), icon: PackageCheck, at: order.deliveredAt },
  ];
  const statusIndex = ["new", "accepted", "in_delivery", "delivered"].indexOf(order.status);
  const currentIndex = cancelled ? 0 : statusIndex;
  const fmtTime = (v: Date | string | null) =>
    v ? new Date(v).toLocaleString(undefined, { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) : null;

  return (
    <div className="rounded-lg border border-violet-100 bg-gradient-to-b from-violet-50/60 to-transparent p-3">
      <p className="text-xs font-semibold text-muted-foreground mb-3 flex items-center gap-1">
        <Timer className="w-3.5 h-3.5 text-violet-500" />
        {t("orderProgress")}
      </p>
      <div className="flex items-start">
        {steps.map((step, i) => {
          const Icon = step.icon;
          const done = i <= currentIndex;
          const isCurrent = i === currentIndex && !cancelled && order.status !== "delivered";
          const time = fmtTime(step.at);
          return (
            <div key={step.key} className="flex-1 flex flex-col items-center relative">
              {i > 0 && (
                <div
                  className={`absolute top-4 h-0.5 w-full ${
                    i <= currentIndex && !cancelled ? "bg-violet-500" : "bg-violet-100"
                  }`}
                  style={{ insetInlineStart: "-50%" }}
                />
              )}
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center z-10 transition-colors ${
                  cancelled && i > 0
                    ? "bg-gray-100 text-gray-300"
                    : done
                      ? "bg-violet-500 text-white shadow-sm shadow-violet-200"
                      : "bg-violet-100 text-violet-400"
                } ${isCurrent ? "ring-2 ring-violet-300 ring-offset-2" : ""}`}
              >
                <Icon className="w-4 h-4" />
              </div>
              <span
                className={`text-[10px] mt-1 text-center leading-tight ${
                  done && !cancelled ? "text-violet-700 font-medium" : "text-muted-foreground"
                }`}
              >
                {step.label}
              </span>
              {time && (!cancelled || i === 0) && i <= currentIndex && (
                <span className="text-[9px] text-muted-foreground/80 mt-0.5 text-center" dir="ltr">
                  {time}
                </span>
              )}
            </div>
          );
        })}
      </div>
      {cancelled && (
        <div className="mt-3 flex items-center gap-1.5 rounded-lg bg-red-50 px-2.5 py-1.5 text-[11px] text-red-600">
          <Ban className="w-3.5 h-3.5" />
          {t("statusCancelled")}
        </div>
      )}
    </div>
  );
}

function OrdersHistoryCard({ history }: { history: HistoryOrder[] }) {
  const { t } = useLanguage();
  const [selected, setSelected] = useState<HistoryOrder | null>(null);
  return (
    <Card className="border-0 shadow-sm">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm flex items-center gap-2">
          <History className="w-4 h-4 text-violet-500" />
          {t("myOrdersHistory")}
        </CardTitle>
        <p className="text-[11px] text-muted-foreground">{t("tapOrderNumberForDetails")}</p>
      </CardHeader>
      <CardContent className="space-y-2">
        {history.slice(0, 10).map((o) => (
          <div key={o.id} className="text-sm border-b border-violet-50 pb-2 last:border-0 last:pb-0 space-y-1">
            <div className="flex items-center justify-between">
              <div>
                {/* الضغط على رقم الطلب يعرض تفاصيل الطلب السابق */}
                <button
                  type="button"
                  onClick={() => setSelected(o)}
                  className="inline-flex items-center gap-1 font-medium text-violet-700 underline decoration-violet-300 decoration-dotted underline-offset-4 transition-colors hover:text-violet-900 active:scale-[0.97]"
                >
                  {o.orderNumber}
                  <Eye className="w-3.5 h-3.5 opacity-60" />
                </button>
                <p className="text-xs text-muted-foreground">
                  {o.createdAt ? new Date(o.createdAt).toLocaleString() : ""}
                </p>
              </div>
              <StatusBadge status={o.status} />
            </div>
            {/* رقم الفاتورة وطريقة الدفع للطلبات المسلّمة - للشفافية */}
            {o.status === "delivered" && (o.invoiceNumber || o.paymentMethod) && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground bg-violet-50/70 rounded-lg px-2.5 py-1.5">
                {o.invoiceNumber && (
                  <span className="inline-flex items-center gap-1">
                    <Receipt className="w-3.5 h-3.5 text-violet-500" />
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
            {/* زر عرض فاتورة PDF لطلبات المتجر التي وُلّدت لها فاتورة */}
            {o.invoicePdfUrl && (
              <button
                type="button"
                onClick={() => window.open(o.invoicePdfUrl!, "_blank", "noopener")}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-700 bg-violet-50 hover:bg-violet-100 rounded-lg px-2.5 py-1.5 transition-colors active:scale-[0.97]"
              >
                <FileText className="w-3.5 h-3.5" />
                {t("viewInvoicePdf")}
              </button>
            )}
          </div>
        ))}
      </CardContent>

      {/* نافذة تفاصيل الطلب السابق */}
      <Dialog open={!!selected} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <Receipt className="w-4 h-4 text-violet-500" />
              {t("orderDetails")} <span dir="ltr" className="text-violet-600">{selected?.orderNumber}</span>
            </DialogTitle>
          </DialogHeader>
          {selected && (
            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between rounded-lg bg-violet-50/70 px-3 py-2">
                <span className="text-muted-foreground text-xs">{t("status")}</span>
                <StatusBadge status={selected.status} />
              </div>
              {/* الخط الزمني لمراحل تقدم الطلب */}
              <OrderProgressTimeline order={selected} />
              {selected.invoicePdfUrl && (
                <Button
                  variant="outline"
                  className="w-full border-violet-200 bg-violet-50/60 text-violet-700 hover:bg-violet-100"
                  onClick={() => window.open(selected.invoicePdfUrl!, "_blank", "noopener")}
                >
                  <FileText className="w-4 h-4" />
                  {t("viewInvoicePdf")}
                </Button>
              )}
              <div className="rounded-lg border border-violet-100 p-3 space-y-1">
                <p className="text-xs font-semibold text-muted-foreground flex items-center gap-1">
                  <Package className="w-3.5 h-3.5 text-violet-500" />
                  {t("productsLabel")}
                </p>
                <p className="whitespace-pre-wrap leading-relaxed">{selected.products || "—"}</p>
              </div>
              {selected.deliveryAddress && (
                <div className="rounded-lg border border-violet-100 p-3 space-y-1">
                  <p className="text-xs font-semibold text-muted-foreground flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-emerald-500" />
                    {t("deliveryAddress")}
                  </p>
                  <p className="leading-relaxed">{selected.deliveryAddress}</p>
                </div>
              )}
              {selected.notes && (
                <div className="rounded-lg border border-amber-100 bg-amber-50/50 p-3 space-y-1">
                  <p className="text-xs font-semibold text-muted-foreground">{t("notes")}</p>
                  <p className="leading-relaxed">{selected.notes}</p>
                </div>
              )}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg bg-muted/50 px-3 py-2 space-y-0.5">
                  <p className="text-muted-foreground">{t("orderDate")}</p>
                  <p className="font-medium">
                    {selected.createdAt ? new Date(selected.createdAt).toLocaleString() : "—"}
                  </p>
                </div>
                <div className="rounded-lg bg-muted/50 px-3 py-2 space-y-0.5">
                  <p className="text-muted-foreground">{t("deliveredAtLabel")}</p>
                  <p className="font-medium">
                    {selected.deliveredAt ? new Date(selected.deliveredAt).toLocaleString() : "—"}
                  </p>
                </div>
                {selected.driverName && (
                  <div className="rounded-lg bg-muted/50 px-3 py-2 space-y-0.5">
                    <p className="text-muted-foreground">{t("driver")}</p>
                    <p className="font-medium">{selected.driverName}</p>
                  </div>
                )}
                {selected.invoiceNumber && (
                  <div className="rounded-lg bg-muted/50 px-3 py-2 space-y-0.5">
                    <p className="text-muted-foreground">{t("invoiceNumber")}</p>
                    <p className="font-medium" dir="ltr">{selected.invoiceNumber}</p>
                  </div>
                )}
                {selected.paymentMethod && (
                  <div className="rounded-lg bg-muted/50 px-3 py-2 space-y-0.5">
                    <p className="text-muted-foreground">{t("paymentMethod")}</p>
                    <PaymentMethodBadge method={selected.paymentMethod} />
                  </div>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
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
        <Loader2 className="w-6 h-6 animate-spin text-violet-500" />
      </div>
    );
  }

  const selectedCountry = COUNTRIES.find((c) => c.code === country);

  return (
    <Card className="border-0 shadow-sm">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm flex items-center gap-2">
          <MapPin className="w-4 h-4 text-violet-500" />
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
          <Button type="submit" className="w-full portal-btn" disabled={updateMutation.isPending}>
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
                    <Truck className="w-4 h-4 text-violet-500" />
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
            <div className="rounded-xl border bg-violet-50/60 p-3 space-y-1">
              <div className="flex items-center gap-1.5 text-sm font-medium text-violet-800">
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
                  className="h-4 w-4 accent-violet-500"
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
          <Button type="submit" className="w-full portal-btn" disabled={createMutation.isPending}>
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
  const [mapReady, setMapReady] = useState(false);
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
        content: pin,
      });
    }
    updateRoute(map);
  }, [driverPos.lat, driverPos.lng, customerPos?.lat, customerPos?.lng, driverName, mapReady]);

  const distKm = customerPos
    ? haversineKm(driverPos.lat, driverPos.lng, customerPos.lat, customerPos.lng)
    : null;

  return (
    <div>
      <p className="text-xs font-medium text-muted-foreground mb-2 flex items-center gap-1.5">
        <Truck className="w-3.5 h-3.5 text-violet-500" />
        {t("driverLiveLocation")}
      </p>
      <MapView
        className="h-56 rounded-xl border overflow-hidden"
        initialCenter={driverPos}
        initialZoom={13}
        onMapReady={(map: google.maps.Map) => {
          mapRef.current = map;
          setMapReady(true);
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
          <CardTitle className="text-base text-violet-700">{order.orderNumber}</CardTitle>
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
                      className={`absolute top-4 h-0.5 w-full ${i <= currentIndex ? "bg-violet-500" : "bg-violet-100"}`}
                      style={{ insetInlineStart: "-50%" }}
                    />
                  )}
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center z-10 ${
                      done ? "bg-violet-500 text-white" : "bg-violet-100 text-violet-400"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className={`text-[10px] mt-1 text-center ${done ? "text-violet-700 font-medium" : "text-muted-foreground"}`}>
                    {stepLabels[step]}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* العداد */}
        {order.status === "new" ? (
          <div className="flex items-center gap-2 bg-violet-50 rounded-xl p-3 text-sm text-violet-700">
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
            <MapPin className="w-3.5 h-3.5 text-violet-500" />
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
          <div className="bg-violet-50 rounded-xl p-3 space-y-2.5">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-violet-500 flex items-center justify-center text-white text-xs font-bold">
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
    <div className="flex items-center justify-between bg-violet-50 rounded-xl p-3">
      <div className="flex items-center gap-2 text-sm text-violet-700">
        <Timer className="w-4 h-4" />
        {t("elapsedTime")}
      </div>
      <span className="font-mono font-bold text-violet-800 text-lg" dir="ltr">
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
function RatingDialog({
  token,
  pending,
  onDone,
  onSkip,
}: {
  token: string;
  pending: {
    orderId: number;
    orderNumber: string;
    products: string;
    driverName: string;
  };
  onDone: () => void;
  onSkip: () => void;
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
    <Dialog
      open
      onOpenChange={(o) => {
        if (!o) onSkip();
      }}
    >
      <DialogContent className="max-w-sm p-0 overflow-hidden gap-0">
        {/* رأس متدرّج */}
        <div className="bg-gradient-to-br from-amber-400 via-amber-500 to-orange-500 px-5 pt-5 pb-6 text-white">
          <DialogHeader className="space-y-1.5 text-start">
            <DialogTitle className="text-base font-bold flex items-center gap-2 text-white">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm">
                <Star className="h-4 w-4 fill-white text-white" />
              </span>
              {t("rateYourDriver")}
            </DialogTitle>
            <DialogDescription className="text-xs text-amber-50/90">
              {t("ratingDialogHint")}
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="space-y-3 px-5 pb-5 pt-4">
          <div className="rounded-xl bg-amber-50/60 ring-1 ring-amber-100 px-3 py-2 text-xs text-muted-foreground">
            {t("ratingOrderInfo")}{" "}
            <span className="font-semibold text-foreground">{pending.orderNumber}</span>
            {" — "}
            <span className="font-semibold text-foreground">{pending.driverName}</span>
          </div>

          {/* النجوم */}
          <div className="flex items-center justify-center gap-1 py-1" dir="ltr">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                aria-label={`${n}`}
                className="p-1 transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:scale-110 active:scale-95"
                onMouseEnter={() => setHovered(n)}
                onMouseLeave={() => setHovered(0)}
                onClick={() => setStars(n)}
              >
                <Star
                  className={`w-9 h-9 transition-colors ${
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

          <div className="grid grid-cols-3 gap-2">
            <Button
              variant="outline"
              className="bg-white"
              onClick={onSkip}
              disabled={submitMutation.isPending}
            >
              {t("ratingSkip")}
            </Button>
            <Button
              className="col-span-2 bg-amber-500 hover:bg-amber-600 text-white shadow-sm shadow-amber-300/50"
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
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// helper نوع الطلب النشط (للاستدلال فقط)
function useActiveOrderType() {
  return trpc.orders.customerActiveOrder.useQuery({ token: "" }, { enabled: false }).data;
}

import AdminLayout from "@/components/AdminLayout";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { LocationPicker } from "@/components/LocationPicker";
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
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useLanguage } from "@/contexts/LanguageContext";
import { trpc } from "@/lib/trpc";
import { Archive, Bell, ImagePlus, KeyRound, Loader2, MapPin, Pencil, Phone, Plus, Share2, ShieldAlert, ShieldCheck, Smartphone, Store, Timer, Trash2, Truck, UserCog } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { PushToggle } from "@/components/PushToggle";
import { PushTestButton } from "@/components/PushTestButton";
import { NotificationPrefsCard } from "@/components/NotificationPrefsCard";
import {
  WhatsAppIcon,
  InstagramIcon,
  TikTokIcon,
  SnapchatIcon,
  XIcon,
} from "@/components/SocialLinksCards";
import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";

const SOUND_KEY = "notification_sound";

function getSoundPref(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) !== "off";
  } catch {
    return true;
  }
}

export default function AdminSettings() {
  const { isAuthenticated, loading } = useAdminAuth();
  const [, navigate] = useLocation();

  useEffect(() => {
    if (!loading && !isAuthenticated) navigate("/admin");
  }, [isAuthenticated, loading, navigate]);

  return (
    <AdminLayout>
      <SettingsContent />
    </AdminLayout>
  );
}

function SettingsContent() {
  const { t } = useLanguage();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [soundEnabled, setSoundEnabled] = useState<boolean>(getSoundPref);

  const changePasswordMutation = trpc.auth.adminChangePassword.useMutation({
    onSuccess: () => {
      toast.success(t("passwordChanged"));
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    },
    onError: (err) => {
      toast.error(err.message === "كلمة المرور الحالية غير صحيحة" ? t("wrongCurrentPassword") : err.message);
    },
  });

  const handleChangePassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword || !newPassword) {
      toast.error(t("fillAllFields"));
      return;
    }
    if (newPassword.length < 6) {
      toast.error(t("passwordTooShort"));
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error(t("passwordsDontMatch"));
      return;
    }
    changePasswordMutation.mutate({ currentPassword, newPassword });
  };

  const toggleSound = (checked: boolean) => {
    setSoundEnabled(checked);
    try {
      localStorage.setItem(SOUND_KEY, checked ? "on" : "off");
    } catch {}
    toast.success(checked ? t("soundOn") : t("soundOff"));
  };

  return (
    <div className="p-6 max-w-2xl space-y-6">
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-l from-blue-700 via-blue-600 to-sky-500 p-6 text-white shadow-lg shadow-blue-200/60">
        <div className="absolute -top-10 -start-10 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
        <h1 className="relative text-2xl font-bold">{t("settings")}</h1>
        <p className="relative text-sm mt-1 text-blue-100">{t("settingsDescription")}</p>
      </div>

      {/* تغيير كلمة المرور */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <KeyRound className="w-4 h-4 text-sky-500" />
            {t("changePassword")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleChangePassword} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="current">{t("currentPassword")}</Label>
              <Input
                id="current"
                type="password"
                placeholder={t("enterCurrentPassword")}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                autoComplete="current-password"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="new">{t("newPassword")}</Label>
              <Input
                id="new"
                type="password"
                placeholder={t("enterNewPassword")}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                autoComplete="new-password"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirm">{t("confirmNewPassword")}</Label>
              <Input
                id="confirm"
                type="password"
                placeholder={t("confirmNewPassword")}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
              />
            </div>
            <Button
              type="submit"
              className="bg-sky-500 hover:bg-sky-600 text-white"
              disabled={changePasswordMutation.isPending}
            >
              {changePasswordMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin me-2" />
                  {t("changing")}
                </>
              ) : (
                t("changePassword")
              )}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* إعدادات الإشعارات */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Bell className="w-4 h-4 text-sky-500" />
            {t("notificationSettings")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">{t("notificationSound")}</p>
              <CardDescription className="text-xs mt-0.5">{t("notificationSoundDesc")}</CardDescription>
            </div>
            <Switch checked={soundEnabled} onCheckedChange={toggleSound} />
          </div>
        </CardContent>
      </Card>

      {/* إشعارات الشاشة الرئيسية (Web Push) */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Smartphone className="w-4 h-4 text-sky-500" />
            {t("pushSettingsTitle")}
          </CardTitle>
          <CardDescription className="text-xs mt-1 leading-relaxed">
            {t("pushSettingsDesc")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap items-center gap-3">
            <PushToggle role="admin" />
            <PushTestButton role="admin" />
          </div>
          <div className="mt-4 border-t pt-4">
            <NotificationPrefsCard role="admin" />
          </div>
        </CardContent>
      </Card>

      {/* الفروع */}
      <BranchesCard />

      {/* شعار النظام المخصص */}
      <AppLogoSettingsCard />

      {/* بنر بوابة المندوب (سلايد متحرك) */}
      <BannerSettingsCard audience="driver" />
      <BannerSettingsCard audience="customer" />

      {/* إدارة مستخدمي النظام والصلاحيات — للمدير العام فقط */}
      <SystemUsersCard />

      {/* مدة التأخر المسموح بها */}
      <DelayThresholdCard />

      {/* روابط التواصل الاجتماعي */}
      <SocialLinksSettingsCard />

      {/* الأرشفة التلقائية */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Archive className="w-4 h-4 text-sky-500" />
            {t("autoArchiveTitle")}
          </CardTitle>
          <CardDescription className="text-xs mt-1">{t("autoArchiveDesc")}</CardDescription>
        </CardHeader>
        <CardContent>
          <Badge className="bg-green-100 text-green-700 hover:bg-green-100">
            {t("autoArchiveEnabled")}
          </Badge>
        </CardContent>
      </Card>

      {/* منطقة الخطر — حذف البيانات التجريبية */}
      <DangerZoneCard />
    </div>
  );
}

// ==================== إعدادات روابط التواصل الاجتماعي ====================

// ==================== شعار النظام المخصص ====================
const LOGO_MIME_TYPES = ["image/png", "image/jpeg", "image/webp", "image/svg+xml"] as const;
type LogoMime = (typeof LOGO_MIME_TYPES)[number];

// ==================== البنر الإعلاني المتحرك (مندوب + عميل) ====================
const BANNER_MIME_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
type BannerMime = (typeof BANNER_MIME_TYPES)[number];
type BannerSlide = {
  id?: number;
  imageUrl: string;
  title: string;
  text: string;
  linkUrl: string;
  enabled: boolean;
  startAt: number | null;
  endAt: number | null;
  views?: number;
  clicks?: number;
};

/** تحويل timestamp إلى قيمة حقل datetime-local بالمنطقة المحلية */
function tsToLocalInput(ts: number | null): string {
  if (!ts) return "";
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function localInputToTs(v: string): number | null {
  if (!v) return null;
  const t = new Date(v).getTime();
  return Number.isFinite(t) ? t : null;
}

function BannerSettingsCard({ audience }: { audience: "driver" | "customer" }) {
  const { language } = useLanguage();
  const ar = language === "ar";
  const utils = trpc.useUtils();
  const { data, isLoading } = trpc.settings.adminListBanner.useQuery({ audience });
  const [slides, setSlides] = useState<BannerSlide[]>([]);
  const [initialized, setInitialized] = useState(false);
  const [autoNotify, setAutoNotify] = useState(true);
  const [uploadingIndex, setUploadingIndex] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadTargetRef = useRef<number>(0);

  useEffect(() => {
    if (!isLoading && !initialized && data) {
      setSlides(
        data.map((s) => ({
          id: s.id,
          imageUrl: s.imageUrl,
          title: s.title,
          text: s.text,
          linkUrl: s.linkUrl,
          enabled: s.enabled === 1,
          startAt: s.startAt,
          endAt: s.endAt,
          views: s.views,
          clicks: s.clicks,
        })),
      );
      setInitialized(true);
    }
  }, [isLoading, initialized, data]);

  const saveMutation = trpc.settings.setBanner.useMutation({
    onSuccess: (res) => {
      if (res && typeof res.notified === "number" && res.notified > 0) {
        toast.success(
          ar
            ? `تم حفظ البنر وإرسال ${res.notified} إشعار تلقائي`
            : `Banner saved — ${res.notified} auto-notification(s) sent`,
        );
      } else {
        toast.success(ar ? "تم حفظ إعدادات البنر" : "Banner settings saved");
      }
      utils.settings.adminListBanner.invalidate();
      utils.settings.banner.invalidate();
    },
    onError: (err) => toast.error(err.message),
  });
  const uploadMutation = trpc.settings.uploadBannerImage.useMutation({
    onError: (err) => toast.error(err.message),
  });

  const handleFile = (file: File | undefined) => {
    const idx = uploadTargetRef.current;
    if (!file) return;
    if (!BANNER_MIME_TYPES.includes(file.type as BannerMime)) {
      toast.error(ar ? "صيغة الصورة غير مدعومة (PNG/JPG/WebP)" : "Unsupported image format (PNG/JPG/WebP)");
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      toast.error(ar ? "حجم الصورة يتجاوز 3 ميغابايت" : "Image exceeds 3 MB");
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = (reader.result as string).split(",")[1];
      if (!base64) return;
      setUploadingIndex(idx);
      try {
        const res = await uploadMutation.mutateAsync({ base64, mimeType: file.type as BannerMime });
        setSlides((prev) => prev.map((s, i) => (i === idx ? { ...s, imageUrl: res.url } : s)));
        toast.success(ar ? "تم رفع الصورة" : "Image uploaded");
      } finally {
        setUploadingIndex(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const updateSlide = (idx: number, patch: Partial<BannerSlide>) => {
    setSlides((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ImagePlus className="w-4 h-4 text-amber-500" />
          {audience === "driver"
            ? ar ? "بنر بوابة المندوب (سلايد متحرك)" : "Driver Portal Banner (Carousel)"
            : ar ? "بنر بوابة العملاء (سلايد متحرك)" : "Customer Portal Banner (Carousel)"}
        </CardTitle>
        <CardDescription className="text-xs">
          {ar
            ? `حتى 5 شرائح تظهر أعلى ${audience === "driver" ? "بوابة المندوب" : "بوابة العملاء"} وتتحرك تلقائياً. لكل شريحة صورة وعنوان ونص ورابط اختياري وجدولة زمنية.`
            : `Up to 5 slides shown at the top of the ${audience === "driver" ? "driver" : "customer"} portal, auto-rotating. Each slide supports an image, title, text, optional link, and scheduling.`}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading ? (
          <div className="flex justify-center py-6">
            <Loader2 className="w-5 h-5 animate-spin text-sky-400" />
          </div>
        ) : (
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept={BANNER_MIME_TYPES.join(",")}
              className="hidden"
              onChange={(e) => {
                handleFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <div className="space-y-3">
              {slides.map((slide, idx) => (
                <div key={idx} className="rounded-lg border p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <p className="text-sm font-semibold">
                        {ar ? `الشريحة ${idx + 1}` : `Slide ${idx + 1}`}
                      </p>
                      {slide.id ? (
                        <span className="text-[11px] text-muted-foreground bg-muted rounded-full px-2 py-0.5">
                          {ar
                            ? `${slide.views ?? 0} مشاهدة · ${slide.clicks ?? 0} نقرة`
                            : `${slide.views ?? 0} views · ${slide.clicks ?? 0} clicks`}
                        </span>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-2">
                      <Switch
                        checked={slide.enabled}
                        onCheckedChange={(v) => updateSlide(idx, { enabled: v })}
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-red-600 hover:bg-red-50"
                        onClick={() => setSlides((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="w-28 h-16 rounded-lg border border-dashed bg-muted/40 flex items-center justify-center overflow-hidden shrink-0">
                      {uploadingIndex === idx ? (
                        <Loader2 className="w-4 h-4 animate-spin text-sky-400" />
                      ) : slide.imageUrl ? (
                        <img src={slide.imageUrl} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <ImagePlus className="w-5 h-5 text-muted-foreground" />
                      )}
                    </div>
                    <div className="flex flex-col gap-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={uploadingIndex !== null}
                        onClick={() => {
                          uploadTargetRef.current = idx;
                          fileInputRef.current?.click();
                        }}
                      >
                        <ImagePlus className="w-4 h-4 me-1" />
                        {ar ? "رفع صورة" : "Upload image"}
                      </Button>
                      {slide.imageUrl && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="text-red-600"
                          onClick={() => updateSlide(idx, { imageUrl: "" })}
                        >
                          {ar ? "إزالة الصورة" : "Remove image"}
                        </Button>
                      )}
                    </div>
                  </div>
                  <Input
                    placeholder={ar ? "عنوان الشريحة (اختياري)" : "Slide title (optional)"}
                    value={slide.title}
                    maxLength={100}
                    onChange={(e) => updateSlide(idx, { title: e.target.value })}
                  />
                  <Input
                    placeholder={ar ? "نص الشريحة (اختياري)" : "Slide text (optional)"}
                    value={slide.text}
                    maxLength={300}
                    onChange={(e) => updateSlide(idx, { text: e.target.value })}
                  />
                  <Input
                    placeholder={ar ? "رابط عند النقر (اختياري) https://..." : "Link on click (optional) https://..."}
                    value={slide.linkUrl}
                    maxLength={800}
                    dir="ltr"
                    onChange={(e) => updateSlide(idx, { linkUrl: e.target.value })}
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="text-[11px] text-muted-foreground block mb-1">
                        {ar ? "بداية الظهور (اختياري)" : "Show from (optional)"}
                      </label>
                      <Input
                        type="datetime-local"
                        value={tsToLocalInput(slide.startAt)}
                        onChange={(e) => updateSlide(idx, { startAt: localInputToTs(e.target.value) })}
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-muted-foreground block mb-1">
                        {ar ? "نهاية الظهور (اختياري)" : "Show until (optional)"}
                      </label>
                      <Input
                        type="datetime-local"
                        value={tsToLocalInput(slide.endAt)}
                        onChange={(e) => updateSlide(idx, { endAt: localInputToTs(e.target.value) })}
                      />
                    </div>
                  </div>
                </div>
              ))}
              {slides.length < 5 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full border-dashed"
                  onClick={() =>
                    setSlides((prev) => [
                      ...prev,
                      { imageUrl: "", title: "", text: "", linkUrl: "", enabled: true, startAt: null, endAt: null },
                    ])
                  }
                >
                  + {ar ? "إضافة شريحة" : "Add slide"} ({slides.length}/5)
                </Button>
              )}
            </div>
            {/* إشعار تلقائي عند تفعيل شريحة جديدة */}
            <div className="flex items-center justify-between rounded-lg border p-3 gap-3">
              <div className="space-y-0.5">
                <p className="text-sm font-medium flex items-center gap-1.5">
                  <Bell className="w-3.5 h-3.5 text-sky-500" />
                  {ar ? "إشعار تلقائي عند تفعيل شريحة جديدة" : "Auto-notify on new slide activation"}
                </p>
                <p className="text-[11px] text-muted-foreground leading-relaxed">
                  {ar
                    ? `عند الحفظ، يُرسل إشعار جماعي لجميع ${audience === "driver" ? "المناديب" : "العملاء"} المشتركين عن كل شريحة جديدة مفعّلة (مرة واحدة فقط لكل شريحة، وتحتاج الشريحة عنواناً أو نصاً).`
                    : `On save, a broadcast push is sent to all subscribed ${audience === "driver" ? "drivers" : "customers"} for each newly activated slide (once per slide; the slide needs a title or text).`}
                </p>
              </div>
              <Switch checked={autoNotify} onCheckedChange={setAutoNotify} />
            </div>
            <Button
              type="button"
              className="bg-sky-500 hover:bg-sky-600 text-white"
              disabled={saveMutation.isPending}
              onClick={() =>
                saveMutation.mutate({
                  audience,
                  autoNotify,
                  slides: slides.map((s) => ({
                    id: s.id,
                    imageUrl: s.imageUrl,
                    title: s.title,
                    text: s.text,
                    linkUrl: s.linkUrl,
                    enabled: s.enabled,
                    startAt: s.startAt,
                    endAt: s.endAt,
                  })),
                })
              }
            >
              {saveMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin me-2" /> : null}
              {ar ? "حفظ البنر" : "Save banner"}
            </Button>
            {/* ملاحظة مقاسات وأبعاد البنر */}
            <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800 leading-relaxed">
              <p className="font-semibold mb-1">{ar ? "مقاسات البنر الموصى بها:" : "Recommended banner dimensions:"}</p>
              <p>
                {ar
                  ? "الأبعاد المثالية للصورة: 800 × 320 بكسل (نسبة عرض إلى ارتفاع 2.5:1). الحد الأدنى: 640 × 256 بكسل. الصيغ المدعومة: PNG أو JPG أو WebP بحد أقصى 3 ميغابايت. تُعرض الصورة بملء عرض البنر مع اقتصاص تلقائي للحواف الزائدة، لذا يُفضّل إبقاء المحتوى المهم في منتصف الصورة."
                  : "Ideal image size: 800 × 320 px (2.5:1 aspect ratio). Minimum: 640 × 256 px. Supported formats: PNG, JPG, or WebP up to 3 MB. The image fills the banner width with automatic edge cropping, so keep important content centered."}
              </p>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

// نطاقات الشعار: النظام (الإدارة/العام) / بوابة المناديب / بوابة العملاء
const LOGO_SCOPES = ["system", "driver", "customer"] as const;
type LogoScope = (typeof LOGO_SCOPES)[number];

function LogoScopeRow({ scope }: { scope: LogoScope }) {
  const { t } = useLanguage();
  const { language } = useLanguage();
  const ar = language === "ar";
  const utils = trpc.useUtils();
  const { data: logoData, isLoading } = trpc.settings.logo.useQuery({ scope });
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const setLogoMutation = trpc.settings.setLogo.useMutation({
    onSuccess: () => {
      toast.success(t("logoSaved"));
      utils.settings.logo.invalidate();
    },
    onError: (err) => toast.error(err.message || t("logoInvalid")),
  });
  const removeLogoMutation = trpc.settings.removeLogo.useMutation({
    onSuccess: () => {
      toast.success(t("logoRemoved"));
      utils.settings.logo.invalidate();
    },
    onError: (err) => toast.error(err.message),
  });

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    if (!LOGO_MIME_TYPES.includes(file.type as LogoMime)) {
      toast.error(t("logoInvalid"));
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error(t("logoTooLarge"));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      const base64 = result.split(",")[1];
      if (!base64) {
        toast.error(t("logoInvalid"));
        return;
      }
      setLogoMutation.mutate({ base64, mimeType: file.type as LogoMime, scope });
    };
    reader.readAsDataURL(file);
  };

  const pending = setLogoMutation.isPending || removeLogoMutation.isPending;

  const scopeLabel =
    scope === "system"
      ? ar ? "شعار النظام (الإدارة والصفحات العامة)" : "System logo (admin & public pages)"
      : scope === "driver"
        ? ar ? "شعار بوابة المناديب" : "Drivers portal logo"
        : ar ? "شعار بوابة العملاء" : "Customers portal logo";
  const scopeHint =
    scope === "system"
      ? ar ? "يُستخدم افتراضياً في كل البوابات ما لم يُحدَّد شعار خاص بها" : "Used everywhere unless a portal-specific logo is set"
      : ar ? "إن لم يُرفع شعار خاص، يُعرض شعار النظام تلقائياً" : "Falls back to the system logo if not set";

  return (
    <div className="rounded-xl border p-4">
      <p className="text-sm font-semibold mb-0.5">{scopeLabel}</p>
      <p className="text-xs text-muted-foreground mb-3">{scopeHint}</p>
      <div className="flex flex-wrap items-center gap-4">
          {/* المعاينة الحالية */}
          <div className="w-20 h-20 rounded-2xl border border-dashed border-sky-300 bg-sky-50/60 flex items-center justify-center overflow-hidden">
            {isLoading ? (
              <Loader2 className="w-5 h-5 animate-spin text-sky-400" />
            ) : logoData?.url ? (
              <img src={logoData.url} alt="Logo" className="max-w-full max-h-full object-contain" />
            ) : (
              <div className="w-12 h-12 rounded-xl bg-sky-500 flex items-center justify-center">
                <Truck className="w-6 h-6 text-white" />
              </div>
            )}
          </div>
          <div className="flex flex-col gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept={LOGO_MIME_TYPES.join(",")}
              className="hidden"
              onChange={(e) => {
                handleFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                className="bg-sky-500 hover:bg-sky-600 text-white"
                disabled={pending}
                onClick={() => fileInputRef.current?.click()}
              >
                {setLogoMutation.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin me-2" />
                ) : (
                  <ImagePlus className="w-4 h-4 me-2" />
                )}
                {t("logoUploadBtn")}
              </Button>
              {logoData?.url ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="text-red-600 border-red-200 hover:bg-red-50"
                  disabled={pending}
                  onClick={() => removeLogoMutation.mutate({ scope })}
                >
                  {removeLogoMutation.isPending ? (
                    <Loader2 className="w-4 h-4 animate-spin me-2" />
                  ) : (
                    <Trash2 className="w-4 h-4 me-2" />
                  )}
                  {t("logoRemoveBtn")}
                </Button>
              ) : null}
            </div>
            <p className="text-xs text-muted-foreground">{t("logoHint")}</p>
          </div>
      </div>
    </div>
  );
}

function AppLogoSettingsCard() {
  const { t } = useLanguage();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ImagePlus className="w-4 h-4 text-sky-500" />
          {t("logoSettingsTitle")}
        </CardTitle>
        <CardDescription className="text-xs">{t("logoSettingsDesc")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {LOGO_SCOPES.map((s) => (
          <LogoScopeRow key={s} scope={s} />
        ))}
      </CardContent>
    </Card>
  );
}

function SocialLinksSettingsCard() {
  const { t } = useLanguage();
  const utils = trpc.useUtils();
  const { data, isLoading } = trpc.settings.socialLinks.useQuery();
  const [whatsapp, setWhatsapp] = useState("");
  const [instagram, setInstagram] = useState("");
  const [tiktok, setTiktok] = useState("");
  const [snapchat, setSnapchat] = useState("");
  const [xLink, setXLink] = useState("");
  const [supportPhone, setSupportPhone] = useState("");
  const [initialized, setInitialized] = useState(false);
  useEffect(() => {
    if (!isLoading && !initialized && data) {
      setWhatsapp(data.whatsapp);
      setInstagram(data.instagram);
      setTiktok(data.tiktok);
      setSnapchat((data as { snapchat?: string }).snapchat ?? "");
      setXLink((data as { x?: string }).x ?? "");
      setSupportPhone((data as { supportPhone?: string }).supportPhone ?? "");
      setInitialized(true);
    }
  }, [isLoading, data, initialized]);
  const saveMutation = trpc.settings.setSocialLinks.useMutation({
    onSuccess: () => {
      toast.success(t("socialLinksSaved"));
      utils.settings.socialLinks.invalidate();
    },
    onError: () => toast.error(t("socialLinksInvalid")),
  });
  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const isUrl = (v: string) => /^https?:\/\/.+\..+/.test(v.trim());
    if (!isUrl(whatsapp) || !isUrl(instagram) || !isUrl(tiktok)) {
      toast.error(t("socialLinksInvalid"));
      return;
    }
    // سناب شات وX اختياريان — إن مُلئا يجب أن يكونا روابط صحيحة
    if ((snapchat.trim() && !isUrl(snapchat)) || (xLink.trim() && !isUrl(xLink))) {
      toast.error(t("socialLinksInvalid"));
      return;
    }
    // رقم هاتف الدعم اختياري — إن مُلئ يجب أن يكون رقماً صحيحاً
    if (supportPhone.trim() && !/^\+?[0-9\s-]{7,20}$/.test(supportPhone.trim())) {
      toast.error(t("socialLinksInvalid"));
      return;
    }
    saveMutation.mutate({
      whatsapp: whatsapp.trim(),
      instagram: instagram.trim(),
      tiktok: tiktok.trim(),
      snapchat: snapchat.trim(),
      x: xLink.trim(),
      supportPhone: supportPhone.trim(),
    });
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Share2 className="w-4 h-4 text-sky-500" />
          {t("socialLinksTitle")}
        </CardTitle>
        <CardDescription className="text-xs">{t("socialLinksDesc")}</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="socialWhatsapp" className="flex items-center gap-2">
              <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-gradient-to-br from-emerald-600 to-green-400 shrink-0">
                <WhatsAppIcon className="w-3.5 h-3.5 fill-white" />
              </span>
              {t("socialWhatsappLabel")}
            </Label>
            <Input
              id="socialWhatsapp"
              dir="ltr"
              placeholder="https://chat.whatsapp.com/..."
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="socialInstagram" className="flex items-center gap-2">
              <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-gradient-to-br from-fuchsia-600 via-pink-500 to-orange-400 shrink-0">
                <InstagramIcon className="w-3.5 h-3.5 fill-white" />
              </span>
              {t("socialInstagramLabel")}
            </Label>
            <Input
              id="socialInstagram"
              dir="ltr"
              placeholder="https://www.instagram.com/..."
              value={instagram}
              onChange={(e) => setInstagram(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="socialTiktok" className="flex items-center gap-2">
              <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-slate-900 shrink-0">
                <TikTokIcon className="w-3.5 h-3.5 fill-white" />
              </span>
              {t("socialTiktokLabel")}
            </Label>
            <Input
              id="socialTiktok"
              dir="ltr"
              placeholder="https://www.tiktok.com/@..."
              value={tiktok}
              onChange={(e) => setTiktok(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="socialSnapchat" className="flex items-center gap-2">
              <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-yellow-400 shrink-0">
                <SnapchatIcon className="w-3.5 h-3.5 fill-white" />
              </span>
              {t("socialSnapchatLabel")}
            </Label>
            <Input
              id="socialSnapchat"
              dir="ltr"
              placeholder="https://www.snapchat.com/add/..."
              value={snapchat}
              onChange={(e) => setSnapchat(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="socialX" className="flex items-center gap-2">
              <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-black shrink-0">
                <XIcon className="w-3 h-3 fill-white" />
              </span>
              {t("socialXLabel")}
            </Label>
            <Input
              id="socialX"
              dir="ltr"
              placeholder="https://x.com/..."
              value={xLink}
              onChange={(e) => setXLink(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="socialSupportPhone" className="flex items-center gap-2">
              <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-sky-500 shrink-0">
                <Phone className="w-3.5 h-3.5 text-white" />
              </span>
              {t("socialSupportPhoneLabel")}
            </Label>
            <Input
              id="socialSupportPhone"
              dir="ltr"
              type="tel"
              placeholder="+97333030137"
              value={supportPhone}
              onChange={(e) => setSupportPhone(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">{t("socialSupportPhoneHint")}</p>
          </div>
          <Button
            type="submit"
            className="bg-sky-500 hover:bg-sky-600 text-white"
            disabled={saveMutation.isPending}
          >
            {saveMutation.isPending ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin me-2" />
                {t("saving")}
              </>
            ) : (
              t("save")
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

// بطاقة منطقة الخطر: حذف بيانات الطلبات التجريبية بتأكيد كلمة مرور المدير
function DangerZoneCard() {
  // (كما هي)
  const { t } = useLanguage();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [purgePassword, setPurgePassword] = useState("");
  const purgeMutation = trpc.settings.purgeTestData.useMutation({
    onSuccess: (res) => {
      toast.success(t("purgeSuccess").replace("{count}", String(res.deletedOrders)));
      setConfirmOpen(false);
      setPurgePassword("");
    },
    onError: (e) => toast.error(e.message),
  });

  const handlePurge = () => {
    if (!purgePassword.trim()) {
      toast.error(t("purgePasswordRequired"));
      return;
    }
    purgeMutation.mutate({ password: purgePassword });
  };

  return (
    <Card className="border-red-200 bg-red-50/40">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base text-red-700">
          <ShieldAlert className="w-4 h-4" />
          {t("dangerZone")}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="rounded-lg border border-red-200 bg-white p-4 space-y-3">
          <div>
            <p className="text-sm font-semibold text-red-700">{t("purgeTestDataTitle")}</p>
            <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{t("purgeTestDataDesc")}</p>
          </div>
          <Button
            variant="outline"
            className="border-red-300 text-red-600 hover:bg-red-50 hover:text-red-700"
            onClick={() => setConfirmOpen(true)}
          >
            <Trash2 className="w-4 h-4 me-2" />
            {t("purgeTestDataBtn")}
          </Button>
        </div>

        <AlertDialog open={confirmOpen} onOpenChange={(o) => { setConfirmOpen(o); if (!o) setPurgePassword(""); }}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle className="text-red-700">{t("purgeConfirmTitle")}</AlertDialogTitle>
              <AlertDialogDescription>{t("purgeConfirmDesc")}</AlertDialogDescription>
            </AlertDialogHeader>
            <div className="space-y-2">
              <Label htmlFor="purge-password">{t("purgePasswordLabel")}</Label>
              <Input
                id="purge-password"
                type="password"
                value={purgePassword}
                onChange={(e) => setPurgePassword(e.target.value)}
                placeholder={t("purgePasswordPlaceholder")}
                autoComplete="current-password"
              />
            </div>
            <AlertDialogFooter>
              <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
              <AlertDialogAction
                className="bg-red-600 hover:bg-red-700 text-white"
                disabled={purgeMutation.isPending}
                onClick={(e) => {
                  e.preventDefault();
                  handlePurge();
                }}
              >
                {purgeMutation.isPending ? t("purgeExecuting") : t("purgeTestDataBtn")}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </CardContent>
    </Card>
  );
}

type BranchRow = {
  id: number;
  name: string;
  address: string;
  lat: string | null;
  lng: string | null;
  phone: string | null;
  isMain: boolean;
};

function BranchesCard() {
  const { t } = useLanguage();
  const utils = trpc.useUtils();
  const { data: branches, isLoading } = trpc.branches.list.useQuery();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<BranchRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BranchRow | null>(null);

  const deleteMutation = trpc.branches.delete.useMutation({
    onSuccess: () => {
      toast.success(t("branchDeleted"));
      utils.branches.invalidate();
      setDeleteTarget(null);
    },
    onError: (err) => {
      toast.error(err.message);
      setDeleteTarget(null);
    },
  });

  const openAdd = () => {
    setEditingBranch(null);
    setDialogOpen(true);
  };

  const openEdit = (b: BranchRow) => {
    setEditingBranch(b);
    setDialogOpen(true);
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Store className="w-4 h-4 text-sky-500" />
              {t("branchesTitle")}
            </CardTitle>
            <CardDescription className="text-xs mt-1">{t("branchesDesc")}</CardDescription>
          </div>
          <Button size="sm" className="bg-sky-500 hover:bg-sky-600 text-white" onClick={openAdd}>
            <Plus className="w-4 h-4 me-1" />
            {t("addBranch")}
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {isLoading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground py-4">
            <Loader2 className="w-4 h-4 animate-spin" />
            {t("loading")}
          </div>
        ) : !branches || branches.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4">{t("noBranches")}</p>
        ) : (
          branches.map((b) => (
            <div key={b.id} className="rounded-lg border p-3 flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="font-medium text-sm">{b.name}</p>
                  {b.isMain && (
                    <Badge className="bg-sky-100 text-sky-700 hover:bg-sky-100 text-[10px]">{t("mainBranch")}</Badge>
                  )}
                </div>
                <p className="text-xs text-muted-foreground flex items-start gap-1">
                  <MapPin className="w-3 h-3 mt-0.5 shrink-0" />
                  <span className="break-words">{b.address}</span>
                </p>
                {b.phone && (
                  <p className="text-xs text-muted-foreground flex items-center gap-1">
                    <Phone className="w-3 h-3 shrink-0" />
                    <span dir="ltr">{b.phone}</span>
                  </p>
                )}
                {b.lat && b.lng && (
                  <p className="text-[11px] text-muted-foreground/70" dir="ltr">
                    {Number(b.lat).toFixed(5)}, {Number(b.lng).toFixed(5)}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-sky-600 hover:text-sky-700 hover:bg-sky-50"
                  title={t("editBranch")}
                  onClick={() => openEdit(b as BranchRow)}
                >
                  <Pencil className="w-4 h-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-red-500 hover:text-red-600 hover:bg-red-50"
                  title={t("deleteBranch")}
                  onClick={() => setDeleteTarget(b as BranchRow)}
                >
                  <Trash2 className="w-4 h-4" />
                </Button>
              </div>
            </div>
          ))
        )}
      </CardContent>

      {/* نافذة إضافة / تعديل فرع */}
      <BranchFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        branch={editingBranch}
      />

      {/* تأكيد الحذف */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("deleteBranchConfirmTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("deleteBranchConfirmDesc")} «{deleteTarget?.name}»
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-500 hover:bg-red-600 text-white"
              onClick={() => deleteTarget && deleteMutation.mutate({ id: deleteTarget.id })}
            >
              {t("confirmDelete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

function BranchFormDialog({
  open,
  onOpenChange,
  branch,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  branch: BranchRow | null;
}) {
  const { t } = useLanguage();
  const utils = trpc.useUtils();
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [isMain, setIsMain] = useState(false);
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null);

  // تعبئة النموذج عند فتح النافذة
  useEffect(() => {
    if (open) {
      if (branch) {
        setName(branch.name);
        setAddress(branch.address);
        setPhone(branch.phone ?? "");
        setIsMain(branch.isMain);
        setLocation(
          branch.lat && branch.lng ? { lat: Number(branch.lat), lng: Number(branch.lng) } : null
        );
      } else {
        setName("");
        setAddress("");
        setPhone("");
        setIsMain(false);
        setLocation(null);
      }
    }
  }, [open, branch]);

  const createMutation = trpc.branches.create.useMutation({
    onSuccess: () => {
      toast.success(t("branchSaved"));
      utils.branches.invalidate();
      onOpenChange(false);
    },
    onError: (err) => toast.error(err.message),
  });

  const updateMutation = trpc.branches.update.useMutation({
    onSuccess: () => {
      toast.success(t("branchSaved"));
      utils.branches.invalidate();
      onOpenChange(false);
    },
    onError: (err) => toast.error(err.message),
  });

  const isPending = createMutation.isPending || updateMutation.isPending;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error(t("branchNameRequired"));
      return;
    }
    if (!address.trim()) {
      toast.error(t("branchAddressRequired"));
      return;
    }
    if (!location) {
      toast.error(t("pickStoreLocation"));
      return;
    }
    const payload = {
      name: name.trim(),
      address: address.trim(),
      lat: location.lat,
      lng: location.lng,
      phone: phone.trim() || undefined,
      isMain,
    };
    if (branch) {
      updateMutation.mutate({ id: branch.id, ...payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{branch ? t("editBranch") : t("addBranch")}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="branchName">{t("branchName")}</Label>
            <Input
              id="branchName"
              placeholder={t("branchNamePlaceholder")}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="branchAddress">{t("branchAddress")}</Label>
            <Input
              id="branchAddress"
              placeholder={t("storeAddressPlaceholder")}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="branchPhone">{t("branchPhone")}</Label>
            <Input
              id="branchPhone"
              placeholder={t("branchPhonePlaceholder")}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              dir="ltr"
            />
          </div>
          <div className="flex items-center justify-between rounded-lg border p-3">
            <div>
              <p className="text-sm font-medium">{t("mainBranch")}</p>
              <p className="text-xs text-muted-foreground">{t("mainBranchDesc")}</p>
            </div>
            <Switch checked={isMain} onCheckedChange={setIsMain} />
          </div>
          <div className="space-y-2">
            <Label>{t("storeLocation")}</Label>
            <LocationPicker value={location} onChange={setLocation} hint={t("tapMapToPick")} />
          </div>
          <div className="flex gap-2 justify-end">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t("cancel")}
            </Button>
            <Button
              type="submit"
              className="bg-sky-500 hover:bg-sky-600 text-white"
              disabled={isPending}
            >
              {isPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin me-2" />
                  {t("saving")}
                </>
              ) : (
                t("save")
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DelayThresholdCard() {
  const { t } = useLanguage();
  const utils = trpc.useUtils();
  const { data, isLoading } = trpc.settings.delayThreshold.useQuery();
  const [minutes, setMinutes] = useState("");
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    if (!isLoading && !initialized && data) {
      setMinutes(String(data.minutes));
      setInitialized(true);
    }
  }, [isLoading, data, initialized]);

  const saveMutation = trpc.settings.setDelayThreshold.useMutation({
    onSuccess: () => {
      toast.success(t("delayThresholdSaved"));
      utils.settings.delayThreshold.invalidate();
      utils.orders.delayedOrders.invalidate();
    },
    onError: (err) => toast.error(err.message),
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const n = parseInt(minutes, 10);
    if (!Number.isFinite(n) || n < 1 || n > 180) {
      toast.error(t("delayThresholdInvalid"));
      return;
    }
    saveMutation.mutate({ minutes: n });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Timer className="w-4 h-4 text-sky-500" />
          {t("delayThresholdTitle")}
        </CardTitle>
        <CardDescription className="text-xs">{t("delayThresholdDesc")}</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="delayMinutes">{t("delayThresholdLabel")}</Label>
            <Input
              id="delayMinutes"
              type="number"
              min={1}
              max={180}
              className="w-40"
              value={minutes}
              onChange={(e) => setMinutes(e.target.value)}
            />
          </div>
          <Button
            type="submit"
            className="bg-sky-500 hover:bg-sky-600 text-white"
            disabled={saveMutation.isPending}
          >
            {saveMutation.isPending ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin me-2" />
                {t("saving")}
              </>
            ) : (
              t("save")
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

// ==================== إدارة مستخدمي النظام والصلاحيات (superadmin فقط) ====================
const PERMISSION_KEYS = ["dashboard", "orders", "drivers", "customers", "map", "stats", "archive", "settings"] as const;
type PermissionKey = (typeof PERMISSION_KEYS)[number];

function SystemUsersCard() {
  const { t } = useLanguage();
  const { admin } = useAdminAuth();
  const utils = trpc.useUtils();
  const isSuperadmin = (admin as { role?: string } | null)?.role === "superadmin";

  const { data: users, isLoading } = trpc.users.list.useQuery(undefined, { enabled: isSuperadmin });

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [uName, setUName] = useState("");
  const [uUsername, setUUsername] = useState("");
  const [uPassword, setUPassword] = useState("");
  const [uPerms, setUPerms] = useState<PermissionKey[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setUName("");
    setUUsername("");
    setUPassword("");
    setUPerms([]);
  };

  const createMutation = trpc.users.create.useMutation({
    onSuccess: () => {
      toast.success(t("userCreated"));
      utils.users.list.invalidate();
      setFormOpen(false);
      resetForm();
    },
    onError: (e) => toast.error(e.message),
  });
  const updateMutation = trpc.users.update.useMutation({
    onSuccess: () => {
      toast.success(t("userUpdated"));
      utils.users.list.invalidate();
      setFormOpen(false);
      resetForm();
    },
    onError: (e) => toast.error(e.message),
  });
  const removeMutation = trpc.users.remove.useMutation({
    onSuccess: () => {
      toast.success(t("userDeleted"));
      utils.users.list.invalidate();
      setDeleteTarget(null);
    },
    onError: (e) => toast.error(e.message),
  });

  if (!isSuperadmin) return null;

  const openCreate = () => {
    resetForm();
    setFormOpen(true);
  };

  const openEdit = (u: { id: number; name: string; username: string; permissions: string[] | null }) => {
    setEditingId(u.id);
    setUName(u.name);
    setUUsername(u.username);
    setUPassword("");
    setUPerms((u.permissions ?? []) as PermissionKey[]);
    setFormOpen(true);
  };

  const togglePerm = (p: PermissionKey, checked: boolean) => {
    setUPerms((prev) => (checked ? [...prev, p] : prev.filter((x) => x !== p)));
  };

  const handleSubmit = () => {
    if (!uName.trim()) {
      toast.error(t("fillAllFields"));
      return;
    }
    if (editingId === null) {
      if (uUsername.trim().length < 3 || uPassword.length < 6) {
        toast.error(t("userFormInvalid"));
        return;
      }
      createMutation.mutate({ name: uName.trim(), username: uUsername.trim(), password: uPassword, permissions: uPerms });
    } else {
      updateMutation.mutate({
        id: editingId,
        name: uName.trim(),
        permissions: uPerms,
        ...(uPassword ? { password: uPassword } : {}),
      });
    }
  };

  const permLabel = (p: PermissionKey) => t(p === "archive" ? "ordersArchive" : (p as PermissionKey & Parameters<typeof t>[0]));

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <UserCog className="w-4 h-4 text-sky-500" />
              {t("systemUsersTitle")}
            </CardTitle>
            <CardDescription className="text-xs mt-1">{t("systemUsersDesc")}</CardDescription>
          </div>
          <Button size="sm" onClick={openCreate}>
            <Plus className="w-4 h-4 me-1" />
            {t("addSystemUser")}
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex justify-center py-6">
            <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="space-y-2">
            {(users ?? []).map((u) => (
              <div key={u.id} className="flex items-center justify-between gap-2 rounded-lg border p-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-medium text-sm">{u.name}</span>
                    <span className="text-xs text-muted-foreground" dir="ltr">@{u.username}</span>
                    {u.role === "superadmin" ? (
                      <Badge className="bg-blue-100 text-blue-700 hover:bg-blue-100 text-[10px]">
                        <ShieldCheck className="w-3 h-3 me-0.5" />
                        {t("superadminRole")}
                      </Badge>
                    ) : (
                      <Badge variant="secondary" className="text-[10px]">{t("staffRole")}</Badge>
                    )}
                    {!u.isActive && <Badge variant="destructive" className="text-[10px]">{t("inactive")}</Badge>}
                  </div>
                  {u.role !== "superadmin" && (
                    <p className="text-xs text-muted-foreground mt-1 truncate">
                      {(u.permissions ?? []).length > 0
                        ? (u.permissions ?? []).map((p) => permLabel(p as PermissionKey)).join("، ")
                        : t("noPermissions")}
                    </p>
                  )}
                </div>
                {u.role !== "superadmin" && (
                  <div className="flex items-center gap-1 shrink-0">
                    <Switch
                      checked={!!u.isActive}
                      onCheckedChange={(checked) => updateMutation.mutate({ id: u.id, isActive: checked })}
                    />
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(u)}>
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-red-600 hover:text-red-700"
                      onClick={() => setDeleteTarget({ id: u.id, name: u.name })}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>

      {/* نافذة إنشاء/تعديل مستخدم */}
      <Dialog open={formOpen} onOpenChange={(o) => { setFormOpen(o); if (!o) resetForm(); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingId === null ? t("addSystemUser") : t("editSystemUser")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>{t("fullName")} *</Label>
              <Input value={uName} onChange={(e) => setUName(e.target.value)} />
            </div>
            {editingId === null && (
              <div className="space-y-1.5">
                <Label>{t("username")} *</Label>
                <Input value={uUsername} onChange={(e) => setUUsername(e.target.value)} dir="ltr" />
              </div>
            )}
            <div className="space-y-1.5">
              <Label>{editingId === null ? `${t("password")} *` : t("newPasswordOptional")}</Label>
              <Input type="password" value={uPassword} onChange={(e) => setUPassword(e.target.value)} dir="ltr" />
            </div>
            <div className="space-y-1.5">
              <Label>{t("permissionsLabel")}</Label>
              <div className="grid grid-cols-2 gap-2">
                {PERMISSION_KEYS.map((p) => (
                  <label key={p} className="flex items-center gap-2 rounded-md border p-2 text-sm cursor-pointer hover:bg-muted/50">
                    <Checkbox checked={uPerms.includes(p)} onCheckedChange={(c) => togglePerm(p, c === true)} />
                    {permLabel(p)}
                  </label>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">{t("permissionsHint")}</p>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="outline" onClick={() => setFormOpen(false)}>{t("cancel")}</Button>
              <Button onClick={handleSubmit} disabled={createMutation.isPending || updateMutation.isPending}>
                {(createMutation.isPending || updateMutation.isPending) && <Loader2 className="w-4 h-4 me-1 animate-spin" />}
                {t("save")}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* تأكيد الحذف */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("deleteSystemUserTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("deleteSystemUserDesc")} <strong>{deleteTarget?.name}</strong>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700"
              onClick={() => deleteTarget && removeMutation.mutate({ id: deleteTarget.id })}
            >
              {t("confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

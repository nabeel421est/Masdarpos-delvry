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
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useLanguage } from "@/contexts/LanguageContext";
import { trpc } from "@/lib/trpc";
import { Activity, Archive, BarChart3, Bell, Calculator, CheckCircle2, Copy, ImagePlus, KeyRound, Loader2, MapPin, Palette, Pencil, Phone, Plus, PlugZap, Search, Share2, ShieldAlert, ShieldCheck, Smartphone, Store, Timer, Trash2, Truck, UserCog, XCircle } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import {
  ACTIVE_SIDEBAR_COLOR_STORAGE_KEY,
  ACTIVE_SIDEBAR_WARNING_BADGE_COLOR_STORAGE_KEY,
  DEFAULT_SIDEBAR_ACTIVE_COLOR,
  DEFAULT_SIDEBAR_WARNING_BADGE_COLOR,
  SIDEBAR_COUNT_BADGE_CLASS,
  SIDEBAR_WARNING_BADGE_CLASS,
} from "@/components/AdminLayout";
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
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";
import { Area, AreaChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const SOUND_KEY = "notification_sound";

function getSoundPref(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) !== "off";
  } catch {
    return true;
  }
}

function dateInputValue(date: Date) {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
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
      <div style={{ ["--section-grad" as string]: "var(--grad-settings)" }} className="section-hero p-6 shadow-lg shadow-slate-200/60">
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

      {/* الإنشاء التلقائي لطلبات الشراء */}
      <AutoPurchaseOrdersSettingsCard />

      {/* شعار النظام المخصص */}
      <AppLogoSettingsCard />

      {/* هوية MPos في الفواتير والتقارير المطبوعة */}
      <MposPrintBrandingSettingsCard />

      {/* هوية القائمة الجانبية ولون العنصر النشط */}
      <SidebarIdentitySettingsCard />

      {/* شاشة البداية لكل بوابة (لون + شعار) */}
      <PortalSplashSettingsCard />

      {/* بنر بوابة المندوب (سلايد متحرك) */}
      <BannerSettingsCard audience="driver" />
      <BannerSettingsCard audience="customer" />

      {/* إدارة مستخدمي النظام والصلاحيات — للمدير العام فقط */}
      <SystemUsersCard />

      {/* تكاملات API — للمدير العام فقط */}
      <IntegrationApiCard />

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

function IntegrationApiCard() {
  const { language } = useLanguage();
  const isArabic = language === "ar";
  const { admin } = useAdminAuth();
  const utils = trpc.useUtils();
  const integrationScopes = ["read:customers", "read:products", "read:inventory", "read:sales", "read:purchases", "read:suppliers", "read:promotions", "read:rewards", "read:analytics", "write:sales", "write:purchases", "write:customers", "write:suppliers", "write:products", "write:inventory"] as const;
  type IntegrationScope = (typeof integrationScopes)[number];
  const [name, setName] = useState("");
  const [selectedScopes, setSelectedScopes] = useState<IntegrationScope[]>(["read:customers", "read:products", "read:inventory", "read:sales", "read:analytics"]);
  const [newKey, setNewKey] = useState<string | null>(null);
  const [logSearch, setLogSearch] = useState("");
  const [logStatus, setLogStatus] = useState("all");
  const [rangeStart, setRangeStart] = useState(() => dateInputValue(new Date(Date.now() - 29 * 24 * 60 * 60 * 1000)));
  const [rangeEnd, setRangeEnd] = useState(() => dateInputValue(new Date()));
  const apiRange = useMemo(() => ({ startAt: new Date(`${rangeStart}T00:00:00`).getTime(), endAt: new Date(`${rangeEnd}T23:59:59.999`).getTime() }), [rangeStart, rangeEnd]);
  const oauthBaseUrl = typeof window === "undefined" ? "" : window.location.origin;
  const oauthUrls = useMemo(() => ({
    mcp: `${oauthBaseUrl}/api/mcp`,
    protectedResource: `${oauthBaseUrl}/.well-known/oauth-protected-resource`,
    authorizationServer: `${oauthBaseUrl}/.well-known/oauth-authorization-server`,
    authorization: `${oauthBaseUrl}/oauth/authorize`,
    token: `${oauthBaseUrl}/oauth/token`,
  }), [oauthBaseUrl]);
  const { data: keys = [], isLoading } = trpc.integration.listApiKeys.useQuery(undefined, { enabled: admin?.role === "superadmin" });
  const { data: apiStats } = trpc.integration.apiStats.useQuery({ days: 30, range: apiRange }, { enabled: admin?.role === "superadmin" && apiRange.endAt > apiRange.startAt, refetchInterval: 30000 });
  const { data: dailyStats = [], isLoading: dailyLoading } = trpc.integration.apiDailyStats.useQuery(apiRange, { enabled: admin?.role === "superadmin" && apiRange.endAt > apiRange.startAt, refetchInterval: 30000 });
  const { data: apiLogs = [], isLoading: logsLoading } = trpc.integration.apiLogs.useQuery({ search: logSearch.trim() || undefined, statusCode: logStatus === "all" ? undefined : Number(logStatus), startAt: apiRange.startAt, endAt: apiRange.endAt, limit: 100 }, { enabled: admin?.role === "superadmin" && apiRange.endAt > apiRange.startAt, refetchInterval: 30000 });
  const { data: mcpLogs = [], isLoading: mcpLogsLoading } = trpc.integration.mcpLogs.useQuery({ startAt: apiRange.startAt, endAt: apiRange.endAt, limit: 100 }, { enabled: admin?.role === "superadmin" && apiRange.endAt > apiRange.startAt, refetchInterval: 15000 });
  const { data: mcpWriteRequests = [], isLoading: mcpRequestsLoading } = trpc.integration.mcpWriteRequests.useQuery({ status: "pending", limit: 100 }, { enabled: admin?.role === "superadmin", refetchInterval: 10000 });
  const { data: scopeData } = trpc.integration.scopes.useQuery();
  const createMutation = trpc.integration.createApiKey.useMutation({
    onSuccess: result => { setNewKey(result.key); setName(""); void utils.integration.listApiKeys.invalidate(); toast.success(isArabic ? "تم إنشاء مفتاح API. احفظه الآن." : "API key created. Save it now."); },
    onError: error => toast.error(error.message),
  });
  const revokeMutation = trpc.integration.revokeApiKey.useMutation({
    onSuccess: () => { void utils.integration.listApiKeys.invalidate(); toast.success(isArabic ? "تم إبطال المفتاح." : "API key revoked."); },
    onError: error => toast.error(error.message),
  });
  const decideMcpMutation = trpc.integration.decideMcpWriteRequest.useMutation({
    onSuccess: () => { void utils.integration.mcpWriteRequests.invalidate(); toast.success(isArabic ? "تم تحديث طلب MCP" : "MCP request updated"); },
    onError: error => toast.error(error.message),
  });
  if (admin?.role !== "superadmin") return null;
  const scopeLabels: Record<string, string> = {
    "read:customers": isArabic ? "قراءة العملاء" : "Read customers",
    "read:products": isArabic ? "قراءة الأصناف" : "Read products",
    "read:inventory": isArabic ? "قراءة أرصدة المخزون" : "Read inventory",
    "read:sales": isArabic ? "قراءة المبيعات" : "Read sales",
    "read:purchases": isArabic ? "قراءة المشتريات" : "Read purchases",
    "read:suppliers": isArabic ? "قراءة الموردين" : "Read suppliers",
    "read:promotions": isArabic ? "قراءة العروض" : "Read promotions",
    "read:rewards": isArabic ? "قراءة المكافآت" : "Read rewards",
    "read:analytics": isArabic ? "التقارير والتحليلات" : "Reports & analytics",
    "write:sales": isArabic ? "إنشاء المبيعات" : "Create sales",
    "write:purchases": isArabic ? "إنشاء المشتريات" : "Create purchases",
    "write:customers": isArabic ? "مزامنة العملاء" : "Sync customers",
    "write:suppliers": isArabic ? "مزامنة الموردين" : "Sync suppliers",
    "write:products": isArabic ? "مزامنة الأصناف" : "Sync products",
    "write:inventory": isArabic ? "تحديث المخزون" : "Sync inventory",
  };
  const createKey = () => {
    if (!name.trim() || selectedScopes.length === 0) { toast.error(isArabic ? "أدخل اسم التكامل وحدد نطاقاً واحداً على الأقل." : "Enter a name and select at least one scope."); return; }
    createMutation.mutate({ name: name.trim(), scopes: selectedScopes });
  };
  const applyPreset = (days: number) => { const end = new Date(); const start = new Date(end.getTime() - (days - 1) * 24 * 60 * 60 * 1000); setRangeStart(dateInputValue(start)); setRangeEnd(dateInputValue(end)); };
  const monitoringCards: Array<{ arLabel: string; enLabel: string; value: string | number; icon: LucideIcon; color: string }> = [
    { arLabel: "الطلبات", enLabel: "Requests", value: apiStats?.totalRequests ?? 0, icon: Activity, color: "text-indigo-600" },
    { arLabel: "ناجحة", enLabel: "Successful", value: apiStats?.successfulRequests ?? 0, icon: CheckCircle2, color: "text-emerald-600" },
    { arLabel: "فاشلة", enLabel: "Failed", value: apiStats?.failedRequests ?? 0, icon: XCircle, color: "text-rose-600" },
    { arLabel: "طلبات v2", enLabel: "v2 requests", value: apiStats?.v2Requests ?? 0, icon: BarChart3, color: "text-sky-600" },
    { arLabel: "معدل النجاح", enLabel: "Success rate", value: `${apiStats?.successRate ?? 0}%`, icon: ShieldCheck, color: "text-teal-600" },
  ];
  return (
    <Card className="overflow-hidden border-indigo-100 shadow-sm">
      <CardHeader className="border-b border-indigo-100 bg-[linear-gradient(135deg,#eef2ff_0%,#ffffff_62%,#e0e7ff_100%)]">
        <CardTitle className="flex items-center gap-2 text-base"><PlugZap className="h-4 w-4 text-indigo-600" />{isArabic ? "تكاملات API الخارجية" : "External API integrations"}</CardTitle>
        <CardDescription className="text-xs leading-relaxed">{isArabic ? "أنشئ مفاتيح محدودة الصلاحيات لربط ERP أو المحاسبة أو برنامج آخر بمصدر عبر REST API v2. يبقى v1 متاحاً للتوافق، ولا يتم حفظ المفتاح الخام." : "Create least-privilege keys to connect ERP, accounting or another program to Masdar REST API v2. v1 remains available for compatibility, and raw keys are never stored."}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 pt-5">
        {newKey && <div className="rounded-xl border border-amber-300 bg-amber-50 p-4"><p className="text-sm font-bold text-amber-900">{isArabic ? "احفظ هذا المفتاح الآن — لن يظهر مرة أخرى:" : "Save this key now — it will not be shown again:"}</p><div className="mt-2 flex items-center gap-2"><code className="min-w-0 flex-1 break-all rounded-lg bg-white px-3 py-2 text-xs" dir="ltr">{newKey}</code><Button type="button" size="sm" variant="outline" onClick={() => { void navigator.clipboard?.writeText(newKey); toast.success(isArabic ? "تم النسخ" : "Copied"); }}><Copy className="h-4 w-4" /></Button></div></div>}
        <div className="grid gap-3 md:grid-cols-[1fr_auto] md:items-end"><div className="space-y-2"><Label>{isArabic ? "اسم النظام المرتبط" : "Connected system name"}</Label><Input value={name} onChange={event => setName(event.target.value)} placeholder={isArabic ? "مثال: نظام المحاسبة" : "e.g. Accounting system"} /></div><Button type="button" className="bg-indigo-600 hover:bg-indigo-700" disabled={createMutation.isPending} onClick={createKey}>{createMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}{isArabic ? "إنشاء مفتاح" : "Create key"}</Button></div>
        <div className="grid gap-2 sm:grid-cols-2">{(scopeData?.scopes ?? integrationScopes).map(scope => <label key={scope} className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm hover:bg-indigo-50"><Checkbox checked={selectedScopes.includes(scope)} onCheckedChange={checked => setSelectedScopes(previous => checked ? Array.from(new Set([...previous, scope])) : previous.filter(item => item !== scope))} /><span>{scopeLabels[scope] ?? scope}</span></label>)}</div>
        <div className="rounded-lg bg-slate-50 p-3 text-xs text-muted-foreground" dir="ltr">GET /api/v2/openapi.json<br />GET /api/v2/customers?updatedSince=2026-01-01T00:00:00.000Z<br /><span className="text-slate-400">Legacy: /api/v1</span></div>
        <div className="rounded-xl border border-cyan-100 bg-gradient-to-br from-cyan-50/80 via-white to-indigo-50/70 p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="flex items-center gap-2 font-bold text-cyan-950"><PlugZap className="h-4 w-4 text-cyan-600" />{isArabic ? "خادم MCP للذكاء الاصطناعي" : "AI MCP server"}</h3><p className="mt-1 text-xs leading-relaxed text-muted-foreground">{isArabic ? "اربط Claude أو Cursor أو أي عميل MCP متوافق لقراءة وتحليل بيانات النظام. طلبات الكتابة اختيارية ومعلّقة حتى اعتماد المدير." : "Connect Claude, Cursor, or any MCP-compatible client to read and analyze Masdar data. Optional writes stay pending until a manager approves them."}</p></div><Badge className="border border-cyan-200 bg-white text-cyan-700 hover:bg-white">{isArabic ? "قراءة + موافقة كتابة" : "Read + approved write"}</Badge></div><div className="mt-3 space-y-2"><Label>{isArabic ? "عنوان خادم MCP" : "MCP server URL"}</Label><div className="flex gap-2"><Input readOnly value={`${window.location.origin}/api/mcp`} dir="ltr" /><Button type="button" size="sm" variant="outline" onClick={() => { void navigator.clipboard?.writeText(`${window.location.origin}/api/mcp`); toast.success(isArabic ? "تم نسخ العنوان" : "URL copied"); }}><Copy className="h-4 w-4" /></Button></div><p className="text-[11px] text-muted-foreground">{isArabic ? "استخدم نطاقات read:* للتقارير، وأضف write:* فقط إذا أردت إرسال طلبات تحتاج موافقة المدير." : "Use read:* scopes for reports; add write:* only when you need manager-approved requests."}</p><pre className="overflow-x-auto rounded-lg bg-slate-950 p-3 text-[11px] text-cyan-100" dir="ltr">{`{\n  "mcpServers": {\n    "masdar": {\n      "url": "${window.location.origin}/api/mcp",\n      "headers": { "Authorization": "Bearer msk_live_YOUR_KEY" }\n    }\n  }\n}`}</pre></div></div>
        <div className="rounded-2xl border border-violet-200 bg-gradient-to-br from-violet-50/90 via-white to-indigo-50/70 p-4 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 font-bold text-violet-950"><KeyRound className="h-4 w-4 text-violet-600" />{isArabic ? "إعدادات OAuth لخادم MCP" : "MCP OAuth settings"}</h3>
              <p className="mt-1 max-w-3xl text-xs leading-relaxed text-muted-foreground">{isArabic ? "استخدم OAuth عند ربط ChatGPT أو أي عميل MCP خارجي. يتم اكتشاف نقاط التفويض تلقائياً، وتبقى صلاحيات كل اتصال مرتبطة بمفتاح API محدد." : "Use OAuth when connecting ChatGPT or another external MCP client. Discovery endpoints are automatic, and each connection keeps the scopes of its selected API key."}</p>
            </div>
            <Badge className="border border-violet-200 bg-white text-violet-700 hover:bg-white">OAuth 2.1 · PKCE S256</Badge>
          </div>
          <div className="mt-4 grid gap-3 lg:grid-cols-2">
            {[{ label: isArabic ? "عنوان خادم MCP" : "MCP server URL", value: oauthUrls.mcp }, { label: isArabic ? "ملف اكتشاف المورد المحمي" : "Protected resource discovery", value: oauthUrls.protectedResource }, { label: isArabic ? "ملف اكتشاف خادم التفويض" : "Authorization server discovery", value: oauthUrls.authorizationServer }, { label: isArabic ? "نقطة التفويض" : "Authorization endpoint", value: oauthUrls.authorization }, { label: isArabic ? "نقطة إصدار الرموز" : "Token endpoint", value: oauthUrls.token }].map(item => <div key={item.label} className="space-y-1.5"><Label className="text-xs font-semibold text-violet-950">{item.label}</Label><div className="flex gap-2"><Input readOnly value={item.value} dir="ltr" className="bg-white text-xs" /><Button type="button" size="sm" variant="outline" aria-label={isArabic ? `نسخ ${item.label}` : `Copy ${item.label}`} onClick={() => { void navigator.clipboard?.writeText(item.value); toast.success(isArabic ? "تم نسخ الرابط" : "URL copied"); }}><Copy className="h-4 w-4" /></Button></div></div>)}
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            <div className="rounded-xl border border-emerald-100 bg-emerald-50/70 p-3"><p className="text-xs font-bold text-emerald-900">{isArabic ? "المصادقة" : "Authentication"}</p><p className="mt-1 text-xs text-emerald-800">{isArabic ? "OAuth Authorization Code" : "OAuth Authorization Code"}</p></div>
            <div className="rounded-xl border border-sky-100 bg-sky-50/70 p-3"><p className="text-xs font-bold text-sky-900">{isArabic ? "الحماية" : "Protection"}</p><p className="mt-1 text-xs text-sky-800">{isArabic ? "PKCE مع S256" : "PKCE with S256"}</p></div>
            <div className="rounded-xl border border-amber-100 bg-amber-50/70 p-3"><p className="text-xs font-bold text-amber-900">{isArabic ? "الصلاحيات" : "Permissions"}</p><p className="mt-1 text-xs text-amber-800">{isArabic ? "مرتبطة بنطاقات مفتاح API" : "Bound to API key scopes"}</p></div>
          </div>
          <div className="mt-4 rounded-xl border border-violet-100 bg-white/80 p-3 text-xs leading-relaxed text-slate-600">
            <p className="font-bold text-violet-950">{isArabic ? "طريقة الربط في ChatGPT" : "Connect in ChatGPT"}</p>
            <ol className="mt-2 list-inside list-decimal space-y-1">
              <li>{isArabic ? "أنشئ مفتاح API بصلاحيات القراءة المطلوبة من القسم أعلاه." : "Create an API key with the required read scopes above."}</li>
              <li>{isArabic ? "أضف عنوان خادم MCP في ChatGPT واختر OAuth عند ظهور شاشة المصادقة." : "Add the MCP server URL in ChatGPT and choose OAuth when prompted."}</li>
              <li>{isArabic ? "أدخل مفتاح API مرة واحدة في صفحة التفويض؛ لا يتم عرضه أو تخزينه كنص صريح." : "Enter the API key once on the authorization page; it is not displayed or stored in plaintext."}</li>
            </ol>
          </div>
        </div>
        <div className="rounded-2xl border border-cyan-100 bg-gradient-to-br from-cyan-50/70 via-white to-sky-50/70 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><div><h3 className="flex items-center gap-2 font-bold text-cyan-950"><Activity className="h-4 w-4 text-cyan-600" />{isArabic ? "مراقبة خادم MCP" : "MCP server monitoring"}</h3><p className="text-xs text-muted-foreground">{isArabic ? "سجل استخدام أدوات الذكاء الاصطناعي وطلبات الكتابة التي تنتظر موافقة المدير." : "AI tool usage logs and write requests waiting for manager approval."}</p></div><Badge className="border border-cyan-200 bg-white text-cyan-700 hover:bg-white">{mcpLogs.length} {isArabic ? "طلب MCP" : "MCP requests"}</Badge></div>
          <div className="max-h-72 overflow-auto rounded-xl border bg-white"><table className="w-full min-w-[720px] text-xs"><thead className="sticky top-0 bg-cyan-50 text-cyan-900"><tr><th className="px-3 py-2 text-start">{isArabic ? "الوقت" : "Time"}</th><th className="px-3 py-2 text-start">{isArabic ? "المفتاح" : "API key"}</th><th className="px-3 py-2 text-start">{isArabic ? "الطريقة" : "Method"}</th><th className="px-3 py-2 text-center">{isArabic ? "الحالة" : "Status"}</th><th className="px-3 py-2 text-start">{isArabic ? "المعرّف" : "Request ID"}</th></tr></thead><tbody>{mcpLogsLoading ? <tr><td colSpan={5} className="p-5 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-cyan-600" /></td></tr> : mcpLogs.length === 0 ? <tr><td colSpan={5} className="p-5 text-center text-muted-foreground">{isArabic ? "لا توجد طلبات MCP ضمن الفترة" : "No MCP requests in this period"}</td></tr> : mcpLogs.map(log => <tr key={log.id} className="border-t hover:bg-cyan-50/40"><td className="whitespace-nowrap px-3 py-2 text-muted-foreground">{new Date(log.createdAt).toLocaleString(isArabic ? "ar-BH" : "en-GB")}</td><td className="px-3 py-2 font-semibold">{log.apiKeyName || `#${log.apiKeyId ?? "—"}`}</td><td className="px-3 py-2 font-mono" dir="ltr">{log.method} {log.route}</td><td className="px-3 py-2 text-center"><Badge className={log.statusCode < 400 ? "bg-emerald-100 text-emerald-700 hover:bg-emerald-100" : "bg-rose-100 text-rose-700 hover:bg-rose-100"}>{log.statusCode}</Badge></td><td className="px-3 py-2 font-mono text-[10px]">{log.requestId}</td></tr>)}</tbody></table></div>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50/80 via-white to-orange-50/60 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><div><h3 className="flex items-center gap-2 font-bold text-amber-950"><ShieldAlert className="h-4 w-4 text-amber-600" />{isArabic ? "طلبات الكتابة بانتظار التأكيد" : "Write requests awaiting approval"}</h3><p className="text-xs text-muted-foreground">{isArabic ? "لا يتم تعديل المخزون أو الأصناف حتى تضغط موافقة صريحة." : "Inventory and product data are never changed until you explicitly approve."}</p></div><Badge className="border border-amber-200 bg-white text-amber-700 hover:bg-white">{mcpWriteRequests.length} {isArabic ? "معلقة" : "pending"}</Badge></div>
          {mcpRequestsLoading ? <div className="grid place-items-center py-6"><Loader2 className="h-5 w-5 animate-spin text-amber-600" /></div> : mcpWriteRequests.length === 0 ? <div className="rounded-xl border border-dashed border-amber-200 bg-white/70 p-5 text-center text-sm text-muted-foreground">{isArabic ? "لا توجد عمليات كتابة معلقة" : "No pending write operations"}</div> : <div className="space-y-3">{mcpWriteRequests.map(request => { let payload: Record<string, unknown> = {}; try { payload = JSON.parse(request.payload) as Record<string, unknown>; } catch {} return <div key={request.id} className="rounded-xl border border-amber-200 bg-white p-3 shadow-sm"><div className="flex flex-wrap items-start justify-between gap-3"><div><div className="flex flex-wrap items-center gap-2"><Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100">{request.operation}</Badge><span className="text-xs text-muted-foreground">{request.apiKeyName || `#${request.apiKeyId}`}</span></div><p className="mt-2 font-mono text-xs text-slate-700" dir="ltr">{JSON.stringify(payload)}</p><p className="mt-1 text-[11px] text-muted-foreground">{new Date(request.createdAt).toLocaleString(isArabic ? "ar-BH" : "en-GB")} · {isArabic ? "ينتهي" : "Expires"} {new Date(request.expiresAt).toLocaleString(isArabic ? "ar-BH" : "en-GB")}</p></div><div className="flex shrink-0 gap-2"><Button type="button" size="sm" className="bg-emerald-600 text-white hover:bg-emerald-700" disabled={decideMcpMutation.isPending} onClick={() => decideMcpMutation.mutate({ id: request.id, decision: "approve" })}><CheckCircle2 className="me-1 h-4 w-4" />{isArabic ? "موافقة" : "Approve"}</Button><Button type="button" size="sm" variant="outline" className="text-rose-600" disabled={decideMcpMutation.isPending} onClick={() => decideMcpMutation.mutate({ id: request.id, decision: "reject" })}><XCircle className="me-1 h-4 w-4" />{isArabic ? "رفض" : "Reject"}</Button></div></div></div>; })}</div>}
        </div>
        <div className="overflow-x-auto rounded-xl border"><table className="w-full min-w-[680px] text-sm"><thead className="bg-indigo-50/70"><tr><th className="px-3 py-2 text-start">{isArabic ? "النظام" : "System"}</th><th className="px-3 py-2 text-start">{isArabic ? "البادئة" : "Prefix"}</th><th className="px-3 py-2 text-start">{isArabic ? "الحالة" : "Status"}</th><th className="px-3 py-2 text-start">{isArabic ? "آخر استخدام" : "Last used"}</th><th className="px-3 py-2 text-end">{isArabic ? "إجراء" : "Action"}</th></tr></thead><tbody>{isLoading ? <tr><td colSpan={5} className="p-6 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-indigo-600" /></td></tr> : keys.length === 0 ? <tr><td colSpan={5} className="p-6 text-center text-muted-foreground">{isArabic ? "لا توجد مفاتيح بعد" : "No keys yet"}</td></tr> : keys.map(key => <tr key={key.id} className="border-t"><td className="px-3 py-2 font-semibold">{key.name}</td><td className="px-3 py-2 font-mono text-xs">{key.keyPrefix}…</td><td className="px-3 py-2">{key.isActive ? <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100">{isArabic ? "نشط" : "Active"}</Badge> : <Badge variant="secondary">{isArabic ? "مبطل" : "Revoked"}</Badge>}</td><td className="px-3 py-2 text-xs text-muted-foreground">{key.lastUsedAt ? new Date(key.lastUsedAt).toLocaleString() : "—"}</td><td className="px-3 py-2 text-end">{key.isActive && <Button type="button" size="sm" variant="outline" className="text-rose-600" disabled={revokeMutation.isPending} onClick={() => revokeMutation.mutate({ id: key.id })}>{isArabic ? "إبطال" : "Revoke"}</Button>}</td></tr>)}</tbody></table></div>
        <div className="rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50/80 via-white to-sky-50/60 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><div><h3 className="flex items-center gap-2 font-bold text-indigo-950"><BarChart3 className="h-4 w-4 text-indigo-600" />{isArabic ? "مراقبة API v2" : "API v2 monitoring"}</h3><p className="text-xs text-muted-foreground">{isArabic ? "إحصائيات آخر 30 يوماً وتتبع الطلبات لحظياً." : "Last 30-day statistics and live request tracking."}</p></div><Badge className="border border-indigo-200 bg-white text-indigo-700 hover:bg-white">{isArabic ? "تحديث كل 30 ثانية" : "Refreshes every 30s"}</Badge></div>
          <div className="mb-4 rounded-xl border border-indigo-100 bg-white/80 p-3"><div className="mb-2 flex flex-wrap items-center justify-between gap-2"><Label className="font-bold text-indigo-950">{isArabic ? "النطاق الزمني" : "Date range"}</Label><div className="flex gap-1"><Button type="button" size="sm" variant="outline" onClick={() => applyPreset(7)}>{isArabic ? "7 أيام" : "7 days"}</Button><Button type="button" size="sm" variant="outline" onClick={() => applyPreset(30)}>{isArabic ? "30 يوماً" : "30 days"}</Button><Button type="button" size="sm" variant="outline" onClick={() => applyPreset(90)}>{isArabic ? "90 يوماً" : "90 days"}</Button></div></div><div className="grid gap-2 sm:grid-cols-2"><div className="space-y-1"><Label className="text-xs text-muted-foreground">{isArabic ? "من" : "From"}</Label><Input type="date" value={rangeStart} max={rangeEnd} onChange={event => setRangeStart(event.target.value)} /></div><div className="space-y-1"><Label className="text-xs text-muted-foreground">{isArabic ? "إلى" : "To"}</Label><Input type="date" value={rangeEnd} min={rangeStart} onChange={event => setRangeEnd(event.target.value)} /></div></div></div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {monitoringCards.map(({ arLabel, enLabel, value, icon: Icon, color }) => <div key={enLabel} className="rounded-xl border border-white bg-white/90 p-3 shadow-sm"><div className="flex items-center justify-between"><span className="text-xs text-muted-foreground">{isArabic ? arLabel : enLabel}</span><Icon className={`h-4 w-4 ${color}`} /></div><p className="mt-1 text-xl font-black text-slate-900">{value}</p></div>)}
          </div>
          <div className="mt-4 rounded-xl border border-white bg-white/90 p-3"><div className="mb-2 flex items-center justify-between"><div><h4 className="font-bold text-slate-900">{isArabic ? "الاستخدام اليومي" : "Daily usage"}</h4><p className="text-xs text-muted-foreground">{isArabic ? "مقارنة الطلبات الناجحة والفاشلة وطلبات v2 عبر الزمن." : "Successful, failed, and v2 requests over time."}</p></div><Activity className="h-4 w-4 text-indigo-500" /></div>{dailyLoading ? <div className="grid h-56 place-items-center"><Loader2 className="h-6 w-6 animate-spin text-indigo-600" /></div> : dailyStats.length === 0 ? <div className="grid h-56 place-items-center text-sm text-muted-foreground">{isArabic ? "لا توجد بيانات ضمن النطاق المحدد" : "No data for the selected range"}</div> : <ResponsiveContainer width="100%" height={240}><AreaChart data={dailyStats} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}><defs><linearGradient id="apiTotalFill" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#4f46e5" stopOpacity={0.28} /><stop offset="95%" stopColor="#4f46e5" stopOpacity={0.02} /></linearGradient></defs><CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" /><XAxis dataKey="date" tick={{ fontSize: 10 }} tickFormatter={value => String(value).slice(5)} /><YAxis allowDecimals={false} tick={{ fontSize: 10 }} /><Tooltip labelFormatter={value => `${isArabic ? "التاريخ" : "Date"}: ${value}`} /><Legend formatter={value => ({ totalRequests: isArabic ? "الإجمالي" : "Total", successfulRequests: isArabic ? "ناجحة" : "Successful", failedRequests: isArabic ? "فاشلة" : "Failed", v2Requests: isArabic ? "v2" : "v2" }[String(value)] ?? value)} /><Area type="monotone" dataKey="totalRequests" name="totalRequests" stroke="#4f46e5" fill="url(#apiTotalFill)" strokeWidth={2} /><Area type="monotone" dataKey="successfulRequests" name="successfulRequests" stroke="#059669" fill="none" strokeWidth={2} /><Area type="monotone" dataKey="failedRequests" name="failedRequests" stroke="#e11d48" fill="none" strokeWidth={2} /><Area type="monotone" dataKey="v2Requests" name="v2Requests" stroke="#0284c7" fill="none" strokeWidth={2} /></AreaChart></ResponsiveContainer>}</div>
        </div>
        <div className="space-y-3 rounded-2xl border border-slate-200 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="flex items-center gap-2 font-bold text-slate-900"><Activity className="h-4 w-4 text-indigo-600" />{isArabic ? "سجل طلبات API v2" : "API v2 request log"}</h3><p className="text-xs text-muted-foreground">{isArabic ? "المسار الكامل ورقم الطلب وحالة الاستجابة محفوظة للتدقيق." : "Full route, request ID, and response status are retained for auditing."}</p></div><Badge variant="secondary">{apiLogs.length} {isArabic ? "طلب" : "requests"}</Badge></div>
          <div className="grid gap-2 md:grid-cols-[1fr_180px]"><div className="relative"><Search className="absolute start-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input value={logSearch} onChange={event => setLogSearch(event.target.value)} className="ps-9" placeholder={isArabic ? "بحث بالمسار أو اسم النظام أو رقم الطلب..." : "Search route, system or request ID..."} /></div><Select value={logStatus} onValueChange={setLogStatus}><SelectTrigger><SelectValue placeholder={isArabic ? "كل الحالات" : "All statuses"} /></SelectTrigger><SelectContent><SelectItem value="all">{isArabic ? "كل الحالات" : "All statuses"}</SelectItem><SelectItem value="200">200</SelectItem><SelectItem value="201">201</SelectItem><SelectItem value="400">400</SelectItem><SelectItem value="401">401</SelectItem><SelectItem value="403">403</SelectItem><SelectItem value="409">409</SelectItem></SelectContent></Select></div>
          <div className="max-h-80 overflow-auto rounded-xl border"><table className="w-full min-w-[760px] text-xs"><thead className="sticky top-0 bg-slate-50 text-slate-600"><tr><th className="px-3 py-2 text-start">{isArabic ? "الوقت" : "Time"}</th><th className="px-3 py-2 text-start">{isArabic ? "النظام" : "System"}</th><th className="px-3 py-2 text-start">{isArabic ? "المسار" : "Route"}</th><th className="px-3 py-2 text-center">{isArabic ? "الحالة" : "Status"}</th><th className="px-3 py-2 text-start">{isArabic ? "رقم الطلب" : "Request ID"}</th></tr></thead><tbody>{logsLoading ? <tr><td colSpan={5} className="p-6 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-indigo-600" /></td></tr> : apiLogs.length === 0 ? <tr><td colSpan={5} className="p-6 text-center text-muted-foreground">{isArabic ? "لا توجد طلبات مسجلة" : "No requests logged"}</td></tr> : apiLogs.map(log => <tr key={log.id} className="border-t hover:bg-indigo-50/40"><td className="whitespace-nowrap px-3 py-2 text-muted-foreground">{new Date(log.createdAt).toLocaleString(isArabic ? "ar-BH" : "en-GB")}</td><td className="px-3 py-2 font-semibold">{log.apiKeyName || `#${log.apiKeyId ?? "—"}`}</td><td className="px-3 py-2 font-mono" dir="ltr">{log.method} {log.route}</td><td className="px-3 py-2 text-center"><Badge className={log.statusCode < 400 ? "bg-emerald-100 text-emerald-700 hover:bg-emerald-100" : "bg-rose-100 text-rose-700 hover:bg-rose-100"}>{log.statusCode}</Badge></td><td className="px-3 py-2 font-mono text-[10px]">{log.requestId}</td></tr>)}</tbody></table></div>
        </div>
      </CardContent>
    </Card>
  );
}

function AutoPurchaseOrdersSettingsCard() {
  const { language } = useLanguage();
  const isArabic = language === "ar";
  const utils = trpc.useUtils();
  const { data, isLoading } = trpc.settings.autoPurchaseOrders.useQuery();
  const [enabled, setEnabled] = useState(true);
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    if (data && !initialized) {
      setEnabled(data.enabled);
      setInitialized(true);
    }
  }, [data, initialized]);

  const saveMutation = trpc.settings.setAutoPurchaseOrders.useMutation({
    onSuccess: async saved => {
      setEnabled(saved.enabled);
      await utils.settings.autoPurchaseOrders.invalidate();
      toast.success(
        isArabic
          ? "تم حفظ إعداد طلبات الشراء التلقائية."
          : "Automatic purchase order setting saved."
      );
    },
    onError: error => toast.error(error.message),
  });
  const hasUnsavedChange = data ? enabled !== data.enabled : false;

  return (
    <Card className="overflow-hidden border-amber-100 shadow-sm">
      <CardHeader className="border-b border-amber-100 bg-[linear-gradient(135deg,#fffbeb_0%,#ffffff_62%,#fef3c7_100%)]">
        <CardTitle className="flex items-center gap-2 text-base">
          <Store className="h-4 w-4 text-amber-600" />
          {isArabic ? "طلبات الشراء التلقائية" : "Automatic purchase orders"}
        </CardTitle>
        <CardDescription className="text-xs leading-relaxed">
          {isArabic
            ? "عند انخفاض رصيد صنف إلى حد إعادة الطلب، يمكن للنظام إنشاء طلب توريد تلقائياً حسب المورد الأساسي وكمية التوريد المحفوظة لهذا المتجر."
            : "When an item's stock reaches its reorder point, the system can create a purchase order using its primary supplier and saved order quantity for this store."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 pt-5">
        <div className={`flex items-center justify-between gap-4 rounded-xl border p-4 transition-colors ${enabled ? "border-emerald-200 bg-emerald-50/60" : "border-slate-200 bg-slate-50"}`}>
          <div>
            <p className="text-sm font-semibold text-slate-800">
              {isArabic ? "تفعيل إنشاء طلبات إعادة التوريد" : "Enable automatic reorder creation"}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {enabled
                ? (isArabic ? "مفعّل — ستُنشأ الطلبات تلقائياً عند تحقق شرط الحد الأدنى." : "Enabled — orders will be created when the reorder condition is met.")
                : (isArabic ? "متوقف — لن تُنشأ طلبات تلقائية، مع بقاء الإنشاء اليدوي متاحاً." : "Disabled — automatic orders are paused; manual creation remains available.")}
            </p>
          </div>
          <Switch
            checked={enabled}
            disabled={isLoading || saveMutation.isPending}
            onCheckedChange={value => setEnabled(value)}
            aria-label={isArabic ? "تفعيل طلبات الشراء التلقائية" : "Enable automatic purchase orders"}
          />
        </div>
        <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
          <Button
            type="button"
            onClick={() => saveMutation.mutate({ enabled })}
            disabled={isLoading || saveMutation.isPending || !hasUnsavedChange}
            className="bg-amber-600 text-white hover:bg-amber-700"
          >
            {saveMutation.isPending
              ? (isArabic ? "جارٍ الحفظ..." : "Saving...")
              : (isArabic ? "حفظ إعداد الطلبات التلقائية" : "Save automatic order setting")}
          </Button>
          {hasUnsavedChange ? <span className="text-xs font-medium text-amber-700">{isArabic ? "توجد تغييرات غير محفوظة" : "Unsaved changes"}</span> : null}
        </div>
      </CardContent>
    </Card>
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
                        <img src={slide.imageUrl} alt="" className="h-full w-full object-contain bg-white p-1" />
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

const MPOS_LOGO_URL = "/manus-storage/mpos-logo_95975785.png";

function MposPrintBrandingSettingsCard() {
  const { language } = useLanguage();
  const isArabic = language === "ar";
  const utils = trpc.useUtils();
  const { data, isLoading } = trpc.settings.mposPrintBranding.useQuery();
  const { data: storeLogoData } = trpc.settings.logo.useQuery({ scope: "system" });
  const [size, setSize] = useState(44);
  const [position, setPosition] = useState<"left" | "center" | "right">("left");
  const [invoiceFontSize, setInvoiceFontSize] = useState(8.5);
  const [invoiceLogo, setInvoiceLogo] = useState<"store" | "mpos">("store");
  const [showTaxNumber, setShowTaxNumber] = useState(true);
  const [showContactInfo, setShowContactInfo] = useState(true);
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    if (data && !initialized) {
      setSize(data.size);
      setPosition(data.position);
      setInvoiceFontSize(data.invoiceFontSize);
      setInvoiceLogo(data.invoiceLogo);
      setShowTaxNumber(data.showTaxNumber);
      setShowContactInfo(data.showContactInfo);
      setInitialized(true);
    }
  }, [data, initialized]);

  const saveMutation = trpc.settings.setMposPrintBranding.useMutation({
    onSuccess: async (saved) => {
      setSize(saved.size);
      setPosition(saved.position);
      setInvoiceFontSize(saved.invoiceFontSize);
      setInvoiceLogo(saved.invoiceLogo);
      setShowTaxNumber(saved.showTaxNumber);
      setShowContactInfo(saved.showContactInfo);
      toast.success(isArabic ? "تم حفظ إعدادات شعار MPos للمستندات." : "MPos document branding settings saved.");
      await utils.settings.mposPrintBranding.invalidate();
    },
    onError: (error) => toast.error(error.message),
  });
  const safeSize = Math.min(76, Math.max(28, Number(size) || 44));
  const safeInvoiceFontSize = Math.min(12, Math.max(7, Number(invoiceFontSize) || 8.5));
  const hasUnsavedChange = data ? safeSize !== data.size || position !== data.position || safeInvoiceFontSize !== data.invoiceFontSize || invoiceLogo !== data.invoiceLogo || showTaxNumber !== data.showTaxNumber || showContactInfo !== data.showContactInfo : false;
  const positionOptions: Array<{ id: "left" | "center" | "right"; label: string }> = [
    { id: "left", label: isArabic ? "اليسار" : "Left" },
    { id: "center", label: isArabic ? "الوسط" : "Center" },
    { id: "right", label: isArabic ? "اليمين" : "Right" },
  ];

  return (
    <Card className="overflow-hidden border-blue-100 shadow-sm">
      <CardHeader className="border-b border-blue-100 bg-[linear-gradient(135deg,#eff6ff_0%,#ffffff_62%,#e0f2fe_100%)]">
        <CardTitle className="flex items-center gap-2 text-base">
          <ImagePlus className="h-4 w-4 text-blue-700" />
          {isArabic ? "هوية MPos للمستندات المطبوعة" : "MPos printed document branding"}
        </CardTitle>
        <CardDescription className="text-xs leading-relaxed">
          {isArabic
            ? "يتحكم هذا الإعداد في فاتورة الدفع PDF وتقرير إغلاق الوردية والإيصال الحراري، من دون تغيير أي بيانات مالية."
            : "This controls the payment PDF, shift-closing report, and thermal receipt without changing financial data."}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5 pt-5 lg:grid-cols-[minmax(0,1fr)_260px]">
        <div className="space-y-5">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="mpos-print-size" className="text-sm font-semibold">
                {isArabic ? "حجم الشعار" : "Logo size"}
              </Label>
              <span className="rounded-md bg-blue-50 px-2 py-1 font-mono text-xs font-bold text-blue-700" dir="ltr">{safeSize}px</span>
            </div>
            <div className="flex items-center gap-3">
              <Input
                id="mpos-print-size"
                type="range"
                min={28}
                max={76}
                step={2}
                value={safeSize}
                onChange={(event) => setSize(Number(event.target.value))}
                className="h-2 flex-1 cursor-pointer border-0 bg-transparent px-0 shadow-none"
                aria-describedby="mpos-print-size-hint"
              />
              <Input
                type="number"
                min={28}
                max={76}
                step={2}
                value={safeSize}
                onChange={(event) => setSize(Number(event.target.value))}
                className="h-9 w-20 font-mono text-sm"
                dir="ltr"
                aria-label={isArabic ? "قيمة حجم شعار MPos بالبكسل" : "MPos logo size in pixels"}
              />
            </div>
            <p id="mpos-print-size-hint" className="text-xs text-muted-foreground">
              {isArabic ? "النطاق المسموح به من 28 إلى 76 بكسل لضمان وضوح الشعار في الطباعة." : "Allowed range: 28–76 px for clear printing."}
            </p>
          </div>

          <div className="space-y-2">
            <Label className="text-sm font-semibold">{isArabic ? "موضع الشعار" : "Logo position"}</Label>
            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={isArabic ? "موضع شعار MPos" : "MPos logo position"}>
              {positionOptions.map((option) => {
                const selected = position === option.id;
                return (
                  <Button
                    key={option.id}
                    type="button"
                    variant="outline"
                    size="sm"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setPosition(option.id)}
                    className={`h-10 text-xs ${selected ? "border-blue-600 bg-blue-50 font-bold text-blue-800" : "border-slate-200 bg-white"}`}
                  >
                    {option.label}
                  </Button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2 rounded-xl border border-emerald-100 bg-emerald-50/50 p-3">
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="mpos-invoice-font-size" className="text-sm font-semibold">{isArabic ? "حجم خط الفاتورة" : "Invoice font size"}</Label>
              <span className="rounded-md bg-white px-2 py-1 font-mono text-xs font-bold text-emerald-700" dir="ltr">{safeInvoiceFontSize.toFixed(1)}pt</span>
            </div>
            <Input id="mpos-invoice-font-size" type="range" min={7} max={12} step={0.5} value={safeInvoiceFontSize} onChange={(event) => setInvoiceFontSize(Number(event.target.value))} className="h-2 cursor-pointer border-0 bg-transparent px-0 shadow-none" />
            <p className="text-xs text-muted-foreground">{isArabic ? "يتحكم في حجم نصوص الأصناف والأرقام داخل فاتورة العميل." : "Controls item and amount text inside the customer invoice."}</p>
          </div>

          <div className="space-y-2">
            <Label className="text-sm font-semibold">{isArabic ? "شعار فاتورة العميل" : "Customer invoice logo"}</Label>
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={isArabic ? "اختيار شعار الفاتورة" : "Invoice logo selection"}>
              {[
                { id: "store" as const, label: isArabic ? "شعار المتجر" : "Store logo", image: storeLogoData?.url },
                { id: "mpos" as const, label: isArabic ? "شعار MPos" : "MPos logo", image: MPOS_LOGO_URL },
              ].map((option) => {
                const selected = invoiceLogo === option.id;
                return <Button key={option.id} type="button" variant="outline" role="radio" aria-checked={selected} onClick={() => setInvoiceLogo(option.id)} className={`h-auto justify-start gap-2 p-2 text-xs ${selected ? "border-emerald-600 bg-emerald-50 font-bold text-emerald-800" : "border-slate-200 bg-white"}`}><img src={option.image || MPOS_LOGO_URL} alt="" className="h-8 w-8 rounded-md object-contain" />{option.label}</Button>;
              })}
            </div>
            <p className="text-xs text-muted-foreground">{isArabic ? "اختر شعار المتجر المرفوع أو شعار MPos للفواتير الجديدة." : "Choose the uploaded store logo or the MPos logo for new invoices."}</p>
          </div>

          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3">
            <p className="text-sm font-semibold text-slate-800">{isArabic ? "عناصر بيانات الفاتورة" : "Invoice information elements"}</p>
            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg bg-white p-2.5 ring-1 ring-slate-200">
              <span><span className="block text-sm font-medium">{isArabic ? "إظهار الرقم الضريبي" : "Show tax number"}</span><span className="block text-xs text-muted-foreground">{isArabic ? "عرض رقم VAT أعلى الفاتورة." : "Display the VAT number in the invoice header."}</span></span>
              <Checkbox checked={showTaxNumber} onCheckedChange={(checked) => setShowTaxNumber(checked === true)} aria-label={isArabic ? "إظهار الرقم الضريبي" : "Show tax number"} />
            </label>
            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg bg-white p-2.5 ring-1 ring-slate-200">
              <span><span className="block text-sm font-medium">{isArabic ? "إظهار معلومات التواصل" : "Show contact information"}</span><span className="block text-xs text-muted-foreground">{isArabic ? "عرض العنوان ورقم الهاتف في رأس الفاتورة." : "Display the address and phone in the invoice header."}</span></span>
              <Checkbox checked={showContactInfo} onCheckedChange={(checked) => setShowContactInfo(checked === true)} aria-label={isArabic ? "إظهار معلومات التواصل" : "Show contact information"} />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
            <Button
              type="button"
              onClick={() => saveMutation.mutate({ size: safeSize, position, invoiceFontSize: safeInvoiceFontSize, invoiceLogo, showTaxNumber, showContactInfo })}
              disabled={isLoading || saveMutation.isPending || !hasUnsavedChange}
              className="bg-blue-700 hover:bg-blue-800"
            >
              {saveMutation.isPending ? (isArabic ? "جارٍ الحفظ..." : "Saving...") : (isArabic ? "حفظ إعدادات الطباعة" : "Save print settings")}
            </Button>
            {hasUnsavedChange ? <span className="text-xs font-medium text-amber-700">{isArabic ? "توجد تغييرات غير محفوظة" : "Unsaved changes"}</span> : null}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 shadow-inner">
          <p className="mb-2 text-xs font-bold text-slate-700">{isArabic ? "معاينة فورية" : "Live preview"}</p>
          <div className="min-h-52 rounded-lg bg-white p-4 shadow-sm ring-1 ring-slate-200">
            <div
              className="flex flex-col gap-1"
              style={{ alignItems: position === "left" ? "flex-start" : position === "right" ? "flex-end" : "center", textAlign: position }}
            >
              <img src={MPOS_LOGO_URL} alt="MPos" style={{ width: safeSize, height: safeSize }} className="rounded-lg object-cover shadow-sm" />
              <span className="text-[10px] font-extrabold tracking-wide text-blue-900">MPos</span>
              <span className="text-[8px] tracking-wider text-slate-500">POINT OF SALE</span>
            </div>
            <div className="my-3 h-px bg-blue-200" />
            <p className="text-right text-xs font-bold text-slate-800">{isArabic ? "نموذج مستند مطبوع" : "Printed document sample"}</p>
            <p className="mt-1 text-right text-[10px] text-slate-500">{isArabic ? "تنعكس هذه الهوية في الفاتورة والتقرير والإيصال." : "Applied to invoice, report, and receipt."}</p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// ==================== شاشة البداية لكل بوابة (لون + شعار) ====================
const SPLASH_PORTALS = ["customer", "driver", "admin", "masdarpos"] as const;
type SplashPortal = (typeof SPLASH_PORTALS)[number];

/** يفتّح لوناً hex بنسبة معيّنة — نسخة واجهة مطابقة لمنطق الخادم */
function lightenHex(hex: string, amount: number): string {
  const clean = hex.replace("#", "");
  const full =
    clean.length === 3
      ? clean.split("").map((c) => c + c).join("")
      : clean;
  if (full.length !== 6) return hex;
  const parts = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
  return `#${parts
    .map((v) => {
      const mixed = amount >= 0 ? v + (255 - v) * amount : v * (1 + amount);
      return Math.max(0, Math.min(255, Math.round(mixed)))
        .toString(16)
        .padStart(2, "0");
    })
    .join("")}`;
}

const HEX_PATTERN = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const SIDEBAR_IDENTITY_PRESETS = [
  { id: "masdar", activeColor: "#246b9f", warningBadgeColor: "#f59e0b" },
  { id: "customer", activeColor: "#7c3aed", warningBadgeColor: "#f97316" },
  { id: "driver", activeColor: "#ea580c", warningBadgeColor: "#facc15" },
  { id: "evergreen", activeColor: "#047857", warningBadgeColor: "#fb923c" },
] as const;

function SidebarIdentitySettingsCard() {
  const { t } = useLanguage();
  const utils = trpc.useUtils();
  const { data, isLoading } = trpc.settings.sidebarIdentity.useQuery();
  const [activeColor, setActiveColor] = useState(DEFAULT_SIDEBAR_ACTIVE_COLOR);
  const [warningBadgeColor, setWarningBadgeColor] = useState(DEFAULT_SIDEBAR_WARNING_BADGE_COLOR);
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    if (data && !initialized) {
      setActiveColor(data.activeColor);
      setWarningBadgeColor(data.warningBadgeColor);
      setInitialized(true);
    }
  }, [data, initialized]);

  const syncSidebarIdentityLocally = (identity: { activeColor: string; warningBadgeColor: string }) => {
    try {
      localStorage.setItem(ACTIVE_SIDEBAR_COLOR_STORAGE_KEY, identity.activeColor);
      localStorage.setItem(ACTIVE_SIDEBAR_WARNING_BADGE_COLOR_STORAGE_KEY, identity.warningBadgeColor);
    } catch {
      /* يعاد تطبيق اللون من الإعداد المحفوظ عند تعذر التخزين المحلي */
    }
    window.dispatchEvent(new CustomEvent("admin-sidebar-identity-change", { detail: identity }));
  };
  const saveMutation = trpc.settings.setSidebarIdentity.useMutation({
    onSuccess: async ({ activeColor: savedColor, warningBadgeColor: savedWarningColor }) => {
      syncSidebarIdentityLocally({ activeColor: savedColor, warningBadgeColor: savedWarningColor });
      toast.success(t("sidebarIdentitySaved"));
      await utils.settings.sidebarIdentity.invalidate();
    },
    onError: (err) => toast.error(err.message),
  });
  const validColor = /^#[0-9a-fA-F]{6}$/.test(activeColor);
  const validWarningBadgeColor = /^#[0-9a-fA-F]{6}$/.test(warningBadgeColor);
  const previewColor = validColor ? activeColor : DEFAULT_SIDEBAR_ACTIVE_COLOR;
  const previewWarningBadgeColor = validWarningBadgeColor ? warningBadgeColor : DEFAULT_SIDEBAR_WARNING_BADGE_COLOR;
  const hasUnsavedChange = data !== undefined && (
    activeColor.toLowerCase() !== data.activeColor.toLowerCase()
    || warningBadgeColor.toLowerCase() !== data.warningBadgeColor.toLowerCase()
  );

  const saveIdentity = (
    nextActiveColor = activeColor,
    nextWarningBadgeColor = warningBadgeColor,
  ) => {
    if (!/^#[0-9a-fA-F]{6}$/.test(nextActiveColor) || !/^#[0-9a-fA-F]{6}$/.test(nextWarningBadgeColor)) {
      toast.error(t("sidebarIdentityColorInvalid"));
      return;
    }
    saveMutation.mutate({ activeColor: nextActiveColor, warningBadgeColor: nextWarningBadgeColor });
  };

  return (
    <Card className="overflow-hidden border-sky-100 shadow-sm">
      <CardHeader className="border-b border-sky-100 bg-[linear-gradient(135deg,#f0f9ff_0%,#ffffff_62%,#eff6ff_100%)]">
        <CardTitle className="flex items-center gap-2 text-base">
          <Palette className="h-4 w-4 text-sky-600" />
          {t("sidebarIdentityTitle")}
        </CardTitle>
        <CardDescription className="text-xs leading-relaxed">{t("sidebarIdentityDescription")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 pt-5">
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_220px]">
          <div className="space-y-3">
            <div className="space-y-2 rounded-xl border border-sky-100 bg-sky-50/60 p-3">
              <p className="text-sm font-semibold text-slate-800">{t("sidebarIdentityPresetsTitle")}</p>
              <p className="text-xs text-muted-foreground">{t("sidebarIdentityPresetsDescription")}</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {SIDEBAR_IDENTITY_PRESETS.map((preset) => {
                  const selected = activeColor.toLowerCase() === preset.activeColor.toLowerCase()
                    && warningBadgeColor.toLowerCase() === preset.warningBadgeColor.toLowerCase();
                  return (
                    <Button
                      key={preset.id}
                      type="button"
                      variant="outline"
                      size="sm"
                      aria-pressed={selected}
                      onClick={() => {
                        setActiveColor(preset.activeColor);
                        setWarningBadgeColor(preset.warningBadgeColor);
                      }}
                      className={`h-auto min-h-16 flex-col gap-1.5 px-2 py-2 text-xs ${selected ? "border-sky-500 bg-white shadow-sm" : "border-slate-200 bg-white/70"}`}
                    >
                      <span className="flex items-center gap-1" aria-hidden="true">
                        <span className="h-3.5 w-3.5 rounded-full ring-1 ring-slate-900/10" style={{ backgroundColor: preset.activeColor }} />
                        <span className="h-3.5 w-3.5 rounded-full ring-1 ring-slate-900/10" style={{ backgroundColor: preset.warningBadgeColor }} />
                      </span>
                      <span>{t(`sidebarIdentityPreset${preset.id.charAt(0).toUpperCase()}${preset.id.slice(1)}` as "sidebarIdentityPresetMasdar")}</span>
                    </Button>
                  );
                })}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sidebar-active-color" className="text-sm font-semibold">
                {t("sidebarIdentityColorLabel")}
              </Label>
              <div className="flex items-center gap-2">
                <input
                  id="sidebar-active-color"
                  type="color"
                  value={validColor ? activeColor : DEFAULT_SIDEBAR_ACTIVE_COLOR}
                  onChange={(event) => setActiveColor(event.target.value)}
                  className="h-10 w-11 cursor-pointer rounded-lg border border-slate-200 bg-transparent p-1 shadow-sm"
                  aria-label={t("sidebarIdentityColorLabel")}
                />
                <Input
                  value={activeColor}
                  onChange={(event) => setActiveColor(event.target.value.trim())}
                  className="h-10 max-w-44 font-mono text-sm"
                  dir="ltr"
                  placeholder={DEFAULT_SIDEBAR_ACTIVE_COLOR}
                  aria-describedby="sidebar-active-color-hint"
                />
              </div>
              <p id="sidebar-active-color-hint" className="text-xs text-muted-foreground">
                {t("sidebarIdentityColorHint")}
              </p>
            </div>
            <div className="space-y-1.5 border-t border-slate-100 pt-3">
              <Label htmlFor="sidebar-warning-badge-color" className="text-sm font-semibold">
                {t("sidebarIdentityWarningBadgeColorLabel")}
              </Label>
              <div className="flex items-center gap-2">
                <input
                  id="sidebar-warning-badge-color"
                  type="color"
                  value={validWarningBadgeColor ? warningBadgeColor : DEFAULT_SIDEBAR_WARNING_BADGE_COLOR}
                  onChange={(event) => setWarningBadgeColor(event.target.value)}
                  className="h-10 w-11 cursor-pointer rounded-lg border border-slate-200 bg-transparent p-1 shadow-sm"
                  aria-label={t("sidebarIdentityWarningBadgeColorLabel")}
                />
                <Input
                  value={warningBadgeColor}
                  onChange={(event) => setWarningBadgeColor(event.target.value.trim())}
                  className="h-10 max-w-44 font-mono text-sm"
                  dir="ltr"
                  placeholder={DEFAULT_SIDEBAR_WARNING_BADGE_COLOR}
                  aria-describedby="sidebar-warning-badge-color-hint"
                />
              </div>
              <p id="sidebar-warning-badge-color-hint" className="text-xs text-muted-foreground">
                {t("sidebarIdentityWarningBadgeColorHint")}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                className="bg-sky-600 text-white hover:bg-sky-700"
                disabled={!validColor || !validWarningBadgeColor || !hasUnsavedChange || saveMutation.isPending || isLoading}
                onClick={() => saveIdentity()}
              >
                {saveMutation.isPending ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : <Palette className="me-2 h-4 w-4" />}
                {t("sidebarIdentitySave")}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={saveMutation.isPending || isLoading}
                onClick={() => {
                  setActiveColor(DEFAULT_SIDEBAR_ACTIVE_COLOR);
                  setWarningBadgeColor(DEFAULT_SIDEBAR_WARNING_BADGE_COLOR);
                  saveIdentity(DEFAULT_SIDEBAR_ACTIVE_COLOR, DEFAULT_SIDEBAR_WARNING_BADGE_COLOR);
                }}
              >
                {t("sidebarIdentityReset")}
              </Button>
              {hasUnsavedChange ? (
                <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-800">
                  {t("sidebarIdentityUnsaved")}
                </Badge>
              ) : null}
            </div>
          </div>

          <div
            className="overflow-hidden rounded-xl border border-slate-200 bg-[linear-gradient(180deg,#103a58_0%,#08293f_100%)] p-2 shadow-inner"
            style={{
              ["--sidebar-active-color" as string]: previewColor,
              ["--sidebar-warning-badge-color" as string]: previewWarningBadgeColor,
            }}
            aria-label={t("sidebarIdentityPreview")}
          >
            <p className="mb-2 px-2 text-[11px] font-semibold text-sky-100">{t("sidebarIdentityPreview")}</p>
            <div className="sidebar-active-surface flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold">
              <Palette className="h-4 w-4" />
              <span className="flex-1">{t("sidebarIdentityPreviewActive")}</span>
              <span className={SIDEBAR_WARNING_BADGE_CLASS}>4</span>
            </div>
            <div className="mt-1 flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm text-slate-100/90">
              <Bell className="h-4 w-4" />
              <span>{t("sidebarIdentityPreviewIdle")}</span>
            </div>
            <div className="mt-1 border-t border-sky-200/10 px-3 py-2 text-xs text-slate-300">
              {t("sidebarIdentityPreviewSection")}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function PortalSplashRow({ portal }: { portal: SplashPortal }) {
  const { t } = useLanguage();
  const utils = trpc.useUtils();
  const { data, isLoading } = trpc.settings.portalSplash.useQuery({ portal });
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [color, setColor] = useState("#7c3aed");
  const [bgColor, setBgColor] = useState("#faf5ff");
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    if (data && !initialized) {
      setColor(data.color);
      setBgColor(data.backgroundColor);
      setInitialized(true);
    }
  }, [data, initialized]);

  const saveMutation = trpc.settings.setPortalSplash.useMutation({
    onSuccess: () => {
      toast.success(t("splashSaved"));
      utils.settings.portalSplash.invalidate({ portal });
    },
    onError: (err) => toast.error(err.message),
  });
  const resetMutation = trpc.settings.resetPortalSplash.useMutation({
    onSuccess: async () => {
      toast.success(t("splashResetDone"));
      setInitialized(false);
      await utils.settings.portalSplash.invalidate({ portal });
    },
    onError: (err) => toast.error(err.message),
  });

  const pending = saveMutation.isPending || resetMutation.isPending;

  const handleSave = () => {
    if (!HEX_PATTERN.test(color) || !HEX_PATTERN.test(bgColor)) {
      toast.error(t("splashColorInvalid"));
      return;
    }
    saveMutation.mutate({ portal, color, backgroundColor: bgColor });
  };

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
      const base64 = (reader.result as string).split(",")[1];
      if (!base64) {
        toast.error(t("logoInvalid"));
        return;
      }
      saveMutation.mutate({
        portal,
        color,
        backgroundColor: bgColor,
        logoBase64: base64,
        logoMimeType: file.type as LogoMime,
      });
    };
    reader.readAsDataURL(file);
  };

  const portalLabel =
    portal === "customer"
      ? t("splashPortalCustomer")
      : portal === "driver"
        ? t("splashPortalDriver")
        : portal === "masdarpos"
          ? t("splashPortalMasdarPos")
          : t("splashPortalAdmin");
  const portalTitle =
    portal === "customer"
      ? t("splashCustomerPortal")
      : portal === "driver"
        ? t("splashDriverPortal")
        : portal === "masdarpos"
          ? t("splashMasdarPosPortal")
          : t("splashAdminPortal");
  const PortalIcon = portal === "customer" ? Store : portal === "driver" ? Truck : portal === "masdarpos" ? Calculator : ShieldCheck;

  return (
    <div className="rounded-xl border p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <PortalIcon className="h-4 w-4 text-sky-500" />
          {portalLabel}
        </p>
        <Badge
          variant="outline"
          className={
            data?.custom
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : "border-slate-200 bg-slate-50 text-slate-600"
          }
        >
          {data?.custom ? t("splashCustomBadge") : t("splashDefaultBadge")}
        </Badge>
      </div>

      <div className="flex flex-wrap items-start gap-4">
        {/* معاينة مباشرة لشاشة البداية */}
        <div
          className="flex h-40 w-24 shrink-0 flex-col items-center justify-center gap-2 rounded-2xl border shadow-inner"
          style={{
            background: `linear-gradient(135deg, ${lightenHex(color, -0.3)} 0%, ${color} 55%, ${lightenHex(color, 0.25)} 100%)`,
          }}
          aria-label={t("splashPreviewLabel")}
        >
          <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-xl bg-white/95">
            {isLoading ? (
              <Loader2 className="h-4 w-4 animate-spin text-sky-400" />
            ) : data?.logoUrl ? (
              <img src={data.logoUrl} alt="" className="h-full w-full object-contain p-1" />
            ) : (
              <PortalIcon className="h-6 w-6 text-sky-600" />
            )}
          </div>
          <p className="px-1 text-center text-[10px] font-bold leading-tight text-white">
            {portalTitle}
          </p>
          <div className="h-1 w-12 overflow-hidden rounded-full bg-white/30">
            <div className="h-full w-1/2 rounded-full bg-white" />
          </div>
        </div>

        <div className="flex min-w-[220px] flex-1 flex-col gap-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs">{t("splashColorLabel")}</Label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={HEX_PATTERN.test(color) ? color : "#7c3aed"}
                  onChange={(e) => {
                    setColor(e.target.value);
                    // لون خلفية الإقلاع يتبع اللون الأساسي تلقائياً ما لم يُعدّل يدوياً
                    setBgColor(lightenHex(e.target.value, 0.9));
                  }}
                  className="h-9 w-10 cursor-pointer rounded border bg-transparent p-0.5"
                  aria-label={t("splashColorLabel")}
                />
                <Input
                  value={color}
                  onChange={(e) => setColor(e.target.value.trim())}
                  className="h-9 font-mono text-xs"
                  dir="ltr"
                  placeholder="#7c3aed"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">{t("splashBgColorLabel")}</Label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={HEX_PATTERN.test(bgColor) ? bgColor : "#faf5ff"}
                  onChange={(e) => setBgColor(e.target.value)}
                  className="h-9 w-10 cursor-pointer rounded border bg-transparent p-0.5"
                  aria-label={t("splashBgColorLabel")}
                />
                <Input
                  value={bgColor}
                  onChange={(e) => setBgColor(e.target.value.trim())}
                  className="h-9 font-mono text-xs"
                  dir="ltr"
                  placeholder="#faf5ff"
                />
              </div>
            </div>
          </div>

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
              className="bg-sky-500 text-white hover:bg-sky-600"
              disabled={pending}
              onClick={handleSave}
            >
              {saveMutation.isPending ? (
                <Loader2 className="me-2 h-4 w-4 animate-spin" />
              ) : null}
              {t("splashSaveBtn")}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={pending}
              onClick={() => fileInputRef.current?.click()}
            >
              <ImagePlus className="me-2 h-4 w-4" />
              {t("splashLogoLabel")}
            </Button>
            {data?.logoUrl ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="border-red-200 text-red-600 hover:bg-red-50"
                disabled={pending}
                onClick={() =>
                  saveMutation.mutate({ portal, color, backgroundColor: bgColor, clearLogo: true })
                }
              >
                <Trash2 className="me-2 h-4 w-4" />
                {t("logoRemoveBtn")}
              </Button>
            ) : null}
            {data?.custom ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={pending}
                onClick={() => resetMutation.mutate({ portal })}
              >
                {resetMutation.isPending ? (
                  <Loader2 className="me-2 h-4 w-4 animate-spin" />
                ) : null}
                {t("splashResetBtn")}
              </Button>
            ) : null}
          </div>
          <p className="text-xs text-muted-foreground">{t("splashLogoHint")}</p>
        </div>
      </div>
    </div>
  );
}

function PortalSplashSettingsCard() {
  const { t } = useLanguage();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Smartphone className="h-4 w-4 text-sky-500" />
          {t("splashSettingsTitle")}
        </CardTitle>
        <CardDescription className="text-xs">{t("splashSettingsDesc")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {SPLASH_PORTALS.map((p) => (
          <PortalSplashRow key={p} portal={p} />
        ))}
        <p className="rounded-lg bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">
          {t("splashIosNote")}
        </p>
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
  const [testConfirmOpen, setTestConfirmOpen] = useState(false);
  const [testPassword, setTestPassword] = useState("");
  const utils = trpc.useUtils();
  const { data: preview, isLoading: previewLoading } = trpc.settings.previewTestData.useQuery();
  const purgeMutation = trpc.settings.purgeTestData.useMutation({
    onSuccess: (res) => {
      toast.success(t("purgeSuccess").replace("{count}", String(res.deletedOrders)));
      setConfirmOpen(false);
      setPurgePassword("");
    },
    onError: (e) => toast.error(e.message),
  });
  const purgeTestOnlyMutation = trpc.settings.purgeTestDataOnly.useMutation({
    onSuccess: (res) => {
      toast.success(
        t("purgeTestOnlySuccess")
          .replace("{orders}", String(res.deletedOrders))
          .replace("{customers}", String(res.deletedCustomers))
          .replace("{drivers}", String(res.deletedDrivers ?? 0))
          .replace("{accounts}", String((res.deletedAdmins ?? 0) + (res.deletedUsers ?? 0))),
      );
      setTestConfirmOpen(false);
      setTestPassword("");
      utils.settings.previewTestData.invalidate();
      utils.orders.invalidate();
      utils.customers.invalidate();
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

  const handlePurgeTestOnly = () => {
    if (!testPassword.trim()) {
      toast.error(t("purgePasswordRequired"));
      return;
    }
    purgeTestOnlyMutation.mutate({ password: testPassword });
  };

  const nothingToPurge =
    !previewLoading &&
    (preview?.testOrders ?? 0) === 0 &&
    (preview?.testCustomers ?? 0) === 0 &&
    (preview?.testDrivers ?? 0) === 0 &&
    (preview?.testAdmins ?? 0) === 0 &&
    (preview?.testUsers ?? 0) === 0;

  return (
    <Card className="border-red-200 bg-red-50/40">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base text-red-700">
          <ShieldAlert className="w-4 h-4" />
          {t("dangerZone")}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* تنظيف البيانات التجريبية فقط (آمن على البيانات الحقيقية) */}
        <div className="rounded-lg border border-amber-200 bg-white p-4 space-y-3">
          <div>
            <p className="text-sm font-semibold text-amber-700">{t("purgeTestOnlyTitle")}</p>
            <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{t("purgeTestOnlyDesc")}</p>
          </div>

          {previewLoading ? (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-16 rounded-lg" />
              ))}
            </div>
          ) : (
            <>
              <p className="text-xs font-medium text-slate-600">{t("purgePreviewTitle")}</p>
              <div className="grid grid-cols-2 lg:grid-cols-7 gap-2">
                <div className="rounded-lg border border-amber-200/70 bg-gradient-to-br from-amber-50 to-yellow-50 p-2.5">
                  <p className="text-[11px] text-amber-700">{t("purgePreviewTestOrders")}</p>
                  <p className="text-xl font-bold tabular-nums text-amber-800">{preview?.testOrders ?? 0}</p>
                </div>
                <div className="rounded-lg border border-violet-200/70 bg-gradient-to-br from-violet-50 to-fuchsia-50 p-2.5">
                  <p className="text-[11px] text-violet-700">{t("purgePreviewStoreOrders")}</p>
                  <p className="text-xl font-bold tabular-nums text-violet-800">
                    {preview?.storeTestOrders ?? 0}
                  </p>
                </div>
                <div className="rounded-lg border border-red-200/70 bg-gradient-to-br from-red-50 to-rose-50 p-2.5">
                  <p className="text-[11px] text-red-700">{t("purgePreviewTestCustomers")}</p>
                  <p className="text-xl font-bold tabular-nums text-red-800">{preview?.testCustomers ?? 0}</p>
                </div>
                <div className="rounded-lg border border-orange-200/70 bg-gradient-to-br from-orange-50 to-amber-50 p-2.5">
                  <p className="text-[11px] text-orange-700">{t("purgePreviewTestDrivers")}</p>
                  <p className="text-xl font-bold tabular-nums text-orange-800">{preview?.testDrivers ?? 0}</p>
                </div>
                <div className="rounded-lg border border-lime-200/70 bg-gradient-to-br from-lime-50 to-green-50 p-2.5">
                  <p className="text-[11px] text-lime-700">{t("purgePreviewProtectedDrivers")}</p>
                  <p className="text-xl font-bold tabular-nums text-lime-800">{preview?.protectedDrivers ?? 0}</p>
                </div>
                <div className="rounded-lg border border-fuchsia-200/70 bg-gradient-to-br from-fuchsia-50 to-pink-50 p-2.5">
                  <p className="text-[11px] text-fuchsia-700">{t("purgePreviewTestAdmins")}</p>
                  <p className="text-xl font-bold tabular-nums text-fuchsia-800">{preview?.testAdmins ?? 0}</p>
                </div>
                <div className="rounded-lg border border-sky-200/70 bg-gradient-to-br from-sky-50 to-cyan-50 p-2.5">
                  <p className="text-[11px] text-sky-700">{t("purgePreviewTestUsers")}</p>
                  <p className="text-xl font-bold tabular-nums text-sky-800">{preview?.testUsers ?? 0}</p>
                </div>
                <div className="rounded-lg border border-emerald-200/70 bg-gradient-to-br from-emerald-50 to-teal-50 p-2.5">
                  <p className="text-[11px] text-emerald-700">{t("purgePreviewProtected")}</p>
                  <p className="text-xl font-bold tabular-nums text-emerald-800">
                    {preview?.protectedCustomers ?? 0}
                  </p>
                </div>
              </div>

              {(preview?.sampleProtectedCustomers.length ?? 0) > 0 && (
                <div className="rounded-lg border border-emerald-100 bg-emerald-50/50 p-2.5">
                  <p className="text-[11px] font-medium text-emerald-800">
                    {t("purgePreviewSampleProtected")}
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {preview?.sampleProtectedCustomers.slice(0, 8).map((c) => (
                      <span
                        key={c.id}
                        className="rounded-full border border-emerald-200 bg-white px-2 py-0.5 text-[11px] text-emerald-700"
                      >
                        {c.name}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {(preview?.sampleTestDrivers.length ?? 0) > 0 && (
                <div className="rounded-lg border border-orange-100 bg-orange-50/50 p-2.5">
                  <p className="text-[11px] font-medium text-orange-800">{t("purgePreviewSampleTestDrivers")}</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {preview?.sampleTestDrivers.slice(0, 10).map((driver) => (
                      <span key={driver.id} className="rounded-full border border-orange-200 bg-white px-2 py-0.5 text-[11px] text-orange-700">
                        {driver.name} · {driver.username}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {(preview?.sampleProtectedDrivers.length ?? 0) > 0 && (
                <div className="rounded-lg border border-lime-100 bg-lime-50/50 p-2.5">
                  <p className="text-[11px] font-medium text-lime-800">{t("purgePreviewSampleProtectedDrivers")}</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {preview?.sampleProtectedDrivers.slice(0, 10).map((driver) => (
                      <span key={driver.id} className="rounded-full border border-lime-200 bg-white px-2 py-0.5 text-[11px] text-lime-700">
                        {driver.name} · {driver.username}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {(preview?.sampleTestCustomers.length ?? 0) > 0 && (
                <div className="rounded-lg border border-red-100 bg-red-50/50 p-2.5">
                  <p className="text-[11px] font-medium text-red-800">{t("purgePreviewSampleTest")}</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {preview?.sampleTestCustomers.slice(0, 8).map((c) => (
                      <span
                        key={c.id}
                        className="rounded-full border border-red-200 bg-white px-2 py-0.5 text-[11px] text-red-700"
                        title={
                          c.reason === "test_name"
                            ? t("purgePreviewReasonName")
                            : t("purgePreviewReasonPhone")
                        }
                      >
                        {c.name}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {nothingToPurge && (
                <p className="rounded-lg border border-dashed border-slate-200 py-3 text-center text-xs text-muted-foreground">
                  {t("purgePreviewEmpty")}
                </p>
              )}
            </>
          )}

          <Button
            variant="outline"
            className="border-amber-300 text-amber-700 hover:bg-amber-50 hover:text-amber-800"
            disabled={nothingToPurge}
            onClick={() => setTestConfirmOpen(true)}
          >
            <Trash2 className="w-4 h-4 me-2" />
            {t("purgeTestOnlyBtn")}
          </Button>
        </div>

        <div className="rounded-lg border border-red-200 bg-white p-4 space-y-3">
          <div>
            <p className="text-sm font-semibold text-red-700">{t("purgeAllOrdersTitle")}</p>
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

        {/* حوار تأكيد تنظيف البيانات التجريبية فقط */}
        <AlertDialog
          open={testConfirmOpen}
          onOpenChange={(o) => {
            setTestConfirmOpen(o);
            if (!o) setTestPassword("");
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle className="text-amber-700">{t("purgeTestOnlyTitle")}</AlertDialogTitle>
              <AlertDialogDescription>{t("purgeTestOnlyDesc")}</AlertDialogDescription>
            </AlertDialogHeader>
            <div className="space-y-2">
              <Label htmlFor="purge-test-password">{t("purgePasswordLabel")}</Label>
              <Input
                id="purge-test-password"
                type="password"
                value={testPassword}
                onChange={(e) => setTestPassword(e.target.value)}
                placeholder={t("purgePasswordPlaceholder")}
                autoComplete="current-password"
              />
            </div>
            <AlertDialogFooter>
              <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
              <AlertDialogAction
                className="bg-amber-600 hover:bg-amber-700 text-white"
                disabled={purgeTestOnlyMutation.isPending}
                onClick={(e) => {
                  e.preventDefault();
                  handlePurgeTestOnly();
                }}
              >
                {purgeTestOnlyMutation.isPending ? t("purgeExecuting") : t("purgeTestOnlyBtn")}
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
const PERMISSION_KEYS = ["dashboard", "orders", "drivers", "customers", "map", "stats", "archive", "settings", "pos_shift_review", "pos_sell_negative_stock"] as const;
type PermissionKey = (typeof PERMISSION_KEYS)[number];

function SystemUsersCard() {
  const { t, language } = useLanguage();
  const { admin } = useAdminAuth();
  const utils = trpc.useUtils();
  const isSuperadmin = (admin as { role?: string } | null)?.role === "superadmin";

  const { data: users, isLoading } = trpc.users.list.useQuery(undefined, { enabled: isSuperadmin });
  const { data: branches = [] } = trpc.branches.list.useQuery(undefined, { enabled: isSuperadmin });

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [uName, setUName] = useState("");
  const [uUsername, setUUsername] = useState("");
  const [uPassword, setUPassword] = useState("");
  const [uPerms, setUPerms] = useState<PermissionKey[]>([]);
  const [uReviewBranches, setUReviewBranches] = useState<number[]>([]);
  const [uPosCashierBranchId, setUPosCashierBranchId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setUName("");
    setUUsername("");
    setUPassword("");
    setUPerms([]);
    setUReviewBranches([]);
    setUPosCashierBranchId(null);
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

  const openEdit = (u: { id: number; name: string; username: string; permissions: string[] | null; posShiftApprovalBranchIds?: number[]; posCashierBranchId?: number | null }) => {
    setEditingId(u.id);
    setUName(u.name);
    setUUsername(u.username);
    setUPassword("");
    setUPerms((u.permissions ?? []) as PermissionKey[]);
    setUReviewBranches(u.posShiftApprovalBranchIds ?? []);
    setUPosCashierBranchId(u.posCashierBranchId ?? null);
    setFormOpen(true);
  };

  const togglePerm = (p: PermissionKey, checked: boolean) => {
    setUPerms((prev) => (checked ? [...prev, p] : prev.filter((x) => x !== p)));
  };
  const toggleReviewBranch = (branchId: number, checked: boolean) => {
    setUReviewBranches((prev) => (checked ? Array.from(new Set([...prev, branchId])) : prev.filter((id) => id !== branchId)));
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
      createMutation.mutate({ name: uName.trim(), username: uUsername.trim(), password: uPassword, permissions: uPerms, posShiftApprovalBranchIds: uPerms.includes("pos_shift_review") ? uReviewBranches : [], posCashierBranchId: uPosCashierBranchId });
    } else {
      updateMutation.mutate({
        id: editingId,
        name: uName.trim(),
        permissions: uPerms,
        posShiftApprovalBranchIds: uPerms.includes("pos_shift_review") ? uReviewBranches : [],
        posCashierBranchId: uPosCashierBranchId,
        ...(uPassword ? { password: uPassword } : {}),
      });
    }
  };

  const permLabel = (p: PermissionKey) => p === "pos_shift_review"
    ? (language === "ar" ? "مراجعة تقارير ورديات نقاط البيع" : "POS shift closeout review")
    : p === "pos_sell_negative_stock"
      ? (language === "ar" ? "البيع عند نفاد المخزون" : "Sell with negative stock")
    : t(p === "archive" ? "ordersArchive" : (p as PermissionKey & Parameters<typeof t>[0]));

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
                    <div className="mt-1 space-y-1">
                      <p className="text-xs text-muted-foreground truncate">
                        {(u.permissions ?? []).length > 0
                          ? (u.permissions ?? []).map((p) => permLabel(p as PermissionKey)).join("، ")
                          : t("noPermissions")}
                      </p>
                      {(u.permissions ?? []).includes("pos_shift_review") && (
                        <p className="text-[11px] font-medium text-sky-700 dark:text-sky-300">
                          {language === "ar" ? `نطاق اعتماد الورديات: ${(u.posShiftApprovalBranchIds ?? []).length ? `${(u.posShiftApprovalBranchIds ?? []).length} فرع` : "لم يُحدّد"}` : `Shift review scope: ${(u.posShiftApprovalBranchIds ?? []).length ? `${(u.posShiftApprovalBranchIds ?? []).length} branch(es)` : "not assigned"}`}
                        </p>
                      )}
                      {u.posCashierBranchId && (
                        <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                          {language === "ar" ? `نطاق تشغيل الكاشير: ${(branches.find((branch) => branch.id === u.posCashierBranchId)?.name) ?? "فرع محدد"}` : `Cashier operating scope: ${(branches.find((branch) => branch.id === u.posCashierBranchId)?.name) ?? "assigned branch"}`}
                        </p>
                      )}
                    </div>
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
            {uPerms.includes("pos_shift_review") && (
              <div className="space-y-2 rounded-xl border border-sky-200 bg-sky-50/60 p-3 dark:border-sky-900 dark:bg-sky-950/25">
                <div>
                  <Label className="text-sky-950 dark:text-sky-100">{language === "ar" ? "فروع اعتماد تقارير الورديات" : "Shift-closeout approval branches"}</Label>
                  <p className="mt-1 text-xs text-sky-700 dark:text-sky-300">{language === "ar" ? "لن يستطيع هذا المدير اعتماد إلا تقارير محطات الفروع المحددة أدناه." : "This manager can approve reports only for terminals in the selected branches."}</p>
                </div>
                {branches.length ? (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {branches.map((branch) => (
                      <label key={branch.id} className="flex cursor-pointer items-center gap-2 rounded-lg border border-sky-100 bg-background/80 p-2 text-sm hover:bg-white dark:border-sky-900 dark:hover:bg-sky-950/50">
                        <Checkbox checked={uReviewBranches.includes(branch.id)} onCheckedChange={(checked) => toggleReviewBranch(branch.id, checked === true)} />
                        <span className="min-w-0 truncate">{branch.name}</span>
                      </label>
                    ))}
                  </div>
                ) : (
                  <p className="rounded-lg border border-dashed border-sky-200 p-2 text-xs text-sky-700 dark:border-sky-900 dark:text-sky-300">{language === "ar" ? "أضف فرعاً واحداً على الأقل قبل تحديد نطاق الاعتماد." : "Add at least one branch before assigning an approval scope."}</p>
                )}
              </div>
            )}
            <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 dark:border-emerald-900 dark:bg-emerald-950/25">
              <div>
                <Label className="text-emerald-950 dark:text-emerald-100">{language === "ar" ? "فرع تشغيل كاشير masdarPos" : "masdarPos cashier branch"}</Label>
                <p className="mt-1 text-xs text-emerald-700 dark:text-emerald-300">{language === "ar" ? "عيّن فرعاً ليُسمح للكاشير بتشغيل محطاته فقط. اتركه فارغاً عند تعيينه بمحطة مبيعات محددة من إعدادات المحطات." : "Choose a branch to allow this cashier only its terminals. Leave blank when the cashier is assigned directly to a terminal."}</p>
              </div>
              <Select value={uPosCashierBranchId ? String(uPosCashierBranchId) : "none"} onValueChange={(value) => setUPosCashierBranchId(value === "none" ? null : Number(value))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{language === "ar" ? "محطة مبيعات معيّنة فقط" : "Direct terminal assignment only"}</SelectItem>
                  {branches.map((branch) => <SelectItem key={branch.id} value={String(branch.id)}>{branch.name}</SelectItem>)}
                </SelectContent>
              </Select>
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

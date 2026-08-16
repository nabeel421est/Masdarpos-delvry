import { useAdminAuth } from "@/hooks/useAdminAuth";
import AdminLayout from "@/components/AdminLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { useLanguage } from "@/contexts/LanguageContext";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  BellRing,
  CheckCircle2,
  Clock3,
  FileText,
  Gauge,
  MapPin,
  MessageSquareText,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Route,
  Send,
  TimerReset,
  Trash2,
  Truck,
  UsersRound,
  Wifi,
  WifiOff,
  Zap,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useLocation } from "wouter";
import { toast } from "sonner";

const WINDOWS = [6, 24, 168] as const;
const DEFAULT_DELAY_ALERT_TEMPLATE = "تنبيه متابعة عاجل\nالطلب: {{orderNumber}}\nالحالة المطلوبة: {{stage}}\nمضى على المرحلة الحالية: {{elapsedMinutes}} دقيقة\nيرجى تحديث حالة الطلب فوراً أو التواصل مع الإدارة.";

function averageLabel(value: number | null | undefined, language: string) {
  if (value === null || value === undefined) return "—";
  return language === "ar" ? `${value} د` : `${value}m`;
}

function elapsedLabel(value: number, language: string) {
  if (value < 60) return language === "ar" ? `${value} دقيقة` : `${value} min`;
  const hours = Math.floor(value / 60);
  const minutes = value % 60;
  return language === "ar" ? `${hours} س ${minutes} د` : `${hours}h ${minutes}m`;
}

function attentionStyle(attention: string) {
  if (attention === "critical") return "bg-rose-100 text-rose-700";
  if (attention === "watch") return "bg-amber-100 text-amber-700";
  if (attention === "excellent") return "bg-emerald-100 text-emerald-700";
  return "bg-slate-100 text-slate-600";
}

function attentionLabel(attention: string, language: string) {
  const ar: Record<string, string> = {
    critical: "تدخل عاجل",
    watch: "يحتاج متابعة",
    excellent: "استجابة ممتازة",
    normal: "ضمن المعدل",
    idle: "لا بيانات حديثة",
  };
  const en: Record<string, string> = {
    critical: "Urgent attention",
    watch: "Needs monitoring",
    excellent: "Excellent response",
    normal: "On target",
    idle: "No recent data",
  };
  return (language === "ar" ? ar : en)[attention] ?? attention;
}

function chartDayLabel(value: unknown) {
  const raw = String(value ?? "");
  return raw.length >= 10 ? raw.slice(5, 10) : raw;
}

export default function AdminDeliveryResponseMonitor() {
  const { isAuthenticated, loading } = useAdminAuth();
  const [, navigate] = useLocation();
  const { language, dir } = useLanguage();
  const [windowHours, setWindowHours] = useState<(typeof WINDOWS)[number]>(24);
  const [branchId, setBranchId] = useState<string>("");
  const [area, setArea] = useState<string>("");
  const [notifyingOrderId, setNotifyingOrderId] = useState<number | null>(null);
  const [messageDraft, setMessageDraft] = useState(DEFAULT_DELAY_ALERT_TEMPLATE);
  const [preparedTemplateContent, setPreparedTemplateContent] = useState<string | null>(null);
  const [messageDialog, setMessageDialog] = useState<{ scope: "single"; orderId: number; orderNumber: string } | { scope: "bulk" } | null>(null);
  const [templateDialog, setTemplateDialog] = useState<{ mode: "create" } | { mode: "edit"; id: number } | null>(null);
  const [templateForm, setTemplateForm] = useState({ name: "", content: DEFAULT_DELAY_ALERT_TEMPLATE, category: "late_delivery" as "late_delivery" | "reminder" | "general", isActive: true });
  const previousDelayedRef = useRef<Set<number>>(new Set());
  const initialLoadRef = useRef(true);
  const queryInput = useMemo(
    () => ({
      hours: windowHours,
      ...(branchId ? { branchId: Number(branchId) } : {}),
      ...(area ? { area } : {}),
    }),
    [area, branchId, windowHours]
  );
  const { data, isLoading, isFetching, refetch } = trpc.orders.responseMonitoring.useQuery(queryInput, {
    enabled: isAuthenticated,
    refetchInterval: 5000,
    refetchIntervalInBackground: true,
  });
  const alertHistoryQuery = trpc.orders.delayAlertHistory.useQuery(undefined, {
    enabled: isAuthenticated,
    refetchInterval: 10000,
    refetchIntervalInBackground: true,
  });
  const analyticsInput = useMemo(() => ({ days: 14 }), []);
  const templatesQuery = trpc.orders.delayAlertTemplates.useQuery(undefined, { enabled: isAuthenticated });
  const alertStatsQuery = trpc.orders.delayAlertDailyStats.useQuery(analyticsInput, { enabled: isAuthenticated, refetchInterval: 30000, refetchIntervalInBackground: true });
  const responseStatsQuery = trpc.orders.driverResponseDailyStats.useQuery(analyticsInput, { enabled: isAuthenticated, refetchInterval: 30000, refetchIntervalInBackground: true });
  const notifyDriverMutation = trpc.orders.notifyDelayedDriver.useMutation({
    onSuccess: (result) => {
      setNotifyingOrderId(null);
      setMessageDialog(null);
      alertHistoryQuery.refetch();
      if (result.sent) {
        toast.success(language === "ar" ? `تم إرسال تنبيه واتساب للمندوب بخصوص ${result.orderNumber}` : `WhatsApp alert sent for ${result.orderNumber}`);
        refetch();
        return;
      }
      const messages: Record<string, string> = {
        no_assigned_driver: language === "ar" ? "لا يوجد مندوب معيّن لهذا الطلب." : "No driver is assigned to this order.",
        no_driver_phone: language === "ar" ? "رقم واتساب المندوب غير متاح." : "The driver's WhatsApp number is unavailable.",
        not_delayed: language === "ar" ? "لم يعد الطلب متأخراً عند الإرسال." : "This order is no longer delayed.",
        not_active: language === "ar" ? "الطلب لم يعد نشطاً." : "This order is no longer active.",
        missing_stage_time: language === "ar" ? "وقت المرحلة الحالية غير متاح." : "The current stage time is unavailable.",
        send_failed: language === "ar" ? "تعذّر إرسال تنبيه واتساب. أعد المحاولة لاحقاً." : "WhatsApp alert could not be sent. Try again later.",
      };
      toast.error(messages[result.reason ?? "send_failed"] ?? (language === "ar" ? "تعذّر إرسال التنبيه." : "Alert could not be sent."));
    },
    onError: () => {
      setNotifyingOrderId(null);
      toast.error(language === "ar" ? "تعذّر إرسال تنبيه واتساب للمندوب." : "Unable to send the driver's WhatsApp alert.");
    },
  });
  const notifyDriversBulkMutation = trpc.orders.notifyDelayedDriversBulk.useMutation({
    onSuccess: (result) => {
      setMessageDialog(null);
      alertHistoryQuery.refetch();
      refetch();
      if (result.sent) {
        toast.success(language === "ar" ? `تم إرسال ${result.sent} تنبيه من أصل ${result.total}.` : `${result.sent} of ${result.total} alerts were sent.`);
      } else {
        toast.error(language === "ar" ? "لم يُرسل أي تنبيه؛ ربما لم تعد الطلبات متأخرة أو لا توجد أرقام للمندوبين." : "No alert was sent; orders may no longer be delayed or drivers have no phone numbers.");
      }
    },
    onError: () => toast.error(language === "ar" ? "تعذّر تنفيذ الإرسال الجماعي عبر واتساب." : "Bulk WhatsApp delivery could not be completed."),
  });
  const retryAlertMutation = trpc.orders.retryDelayedDriverAlert.useMutation({
    onSuccess: (result) => {
      alertHistoryQuery.refetch();
      alertStatsQuery.refetch();
      if (result.sent) {
        toast.success(language === "ar" ? `أعيد إرسال التنبيه للطلب ${result.orderNumber ?? ""} بنجاح.` : `Alert for ${result.orderNumber ?? "the order"} was resent.`);
      } else {
        toast.error(language === "ar" ? "تعذرت إعادة الإرسال؛ بيانات المندوب أو خدمة واتساب غير متاحة." : "Retry failed; driver data or WhatsApp service is unavailable.");
      }
    },
    onError: () => toast.error(language === "ar" ? "تعذرت إعادة محاولة التنبيه." : "Unable to retry this alert."),
  });
  const createTemplateMutation = trpc.orders.createDelayAlertTemplate.useMutation({
    onSuccess: () => {
      templatesQuery.refetch();
      setTemplateDialog(null);
      toast.success(language === "ar" ? "تم إنشاء قالب الرسالة." : "Message template created.");
    },
    onError: () => toast.error(language === "ar" ? "تعذر إنشاء القالب." : "Unable to create template."),
  });
  const updateTemplateMutation = trpc.orders.updateDelayAlertTemplate.useMutation({
    onSuccess: () => {
      templatesQuery.refetch();
      setTemplateDialog(null);
      toast.success(language === "ar" ? "تم تحديث قالب الرسالة." : "Message template updated.");
    },
    onError: () => toast.error(language === "ar" ? "تعذر تحديث القالب." : "Unable to update template."),
  });
  const deleteTemplateMutation = trpc.orders.deleteDelayAlertTemplate.useMutation({
    onSuccess: () => {
      templatesQuery.refetch();
      toast.success(language === "ar" ? "تم حذف القالب." : "Template deleted.");
    },
    onError: () => toast.error(language === "ar" ? "تعذر حذف القالب." : "Unable to delete template."),
  });

  useEffect(() => {
    if (!loading && !isAuthenticated) navigate("/admin");
  }, [isAuthenticated, loading, navigate]);

  useEffect(() => {
    if (!data) return;
    const delayedIds = new Set(data.delayedOrders.map((order) => order.id));
    if (!initialLoadRef.current) {
      const justLate = data.delayedOrders.filter((order) => !previousDelayedRef.current.has(order.id));
      justLate.slice(0, 3).forEach((order) => {
        toast.error(
          language === "ar"
            ? `تنبيه تأخر: الطلب ${order.orderNumber} يحتاج متابعة فورية`
            : `Delay alert: order ${order.orderNumber} needs immediate attention`,
          { duration: 8000 }
        );
      });
    }
    previousDelayedRef.current = delayedIds;
    initialLoadRef.current = false;
  }, [data, language]);

  const drivers = useMemo(
    () => [...(data?.drivers ?? [])].sort((a, b) => b.delayedOrders - a.delayedOrders || (b.avgResponseMinutes ?? -1) - (a.avgResponseMinutes ?? -1)),
    [data?.drivers]
  );
  const summary = data?.summary;
  const generatedAt = data?.generatedAt
    ? new Intl.DateTimeFormat(language === "ar" ? "ar-BH" : "en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(new Date(data.generatedAt))
    : null;

  if (loading) return null;

  const periodLabel = (hours: number) =>
    hours === 168 ? (language === "ar" ? "7 أيام" : "7 days") : language === "ar" ? `${hours} ساعات` : `${hours} hours`;
  const openMessageComposer = (scope: "single" | "bulk", order?: { id: number; orderNumber: string }) => {
    setMessageDraft(preparedTemplateContent ?? DEFAULT_DELAY_ALERT_TEMPLATE);
    setMessageDialog(scope === "single" && order ? { scope, orderId: order.id, orderNumber: order.orderNumber } : { scope: "bulk" });
  };
  const openTemplateDialog = (template?: NonNullable<typeof templatesQuery.data>[number]) => {
    if (template) {
      setTemplateForm({ name: template.name, content: template.content, category: template.category, isActive: template.isActive });
      setTemplateDialog({ mode: "edit", id: template.id });
      return;
    }
    setTemplateForm({ name: "", content: DEFAULT_DELAY_ALERT_TEMPLATE, category: "late_delivery", isActive: true });
    setTemplateDialog({ mode: "create" });
  };
  const saveTemplate = () => {
    if (!templateDialog) return;
    if (templateDialog.mode === "create") {
      createTemplateMutation.mutate(templateForm);
      return;
    }
    updateTemplateMutation.mutate({ id: templateDialog.id, ...templateForm });
  };
  const prepareTemplate = (content: string) => {
    setPreparedTemplateContent(content);
    setMessageDraft(content);
    toast.success(language === "ar" ? "تم تجهيز القالب لمحرر الرسالة؛ افتح تنبيهاً فردياً أو جماعياً لاستخدامه." : "Template is ready in the message composer.");
  };
  const sendComposedAlert = () => {
    if (!messageDialog) return;
    const message = messageDraft.trim() || undefined;
    if (messageDialog.scope === "single") {
      setNotifyingOrderId(messageDialog.orderId);
      notifyDriverMutation.mutate({ orderId: messageDialog.orderId, message });
      return;
    }
    const orderIds = data?.delayedOrders.map((order) => order.id) ?? [];
    if (!orderIds.length) {
      toast.error(language === "ar" ? "لا توجد طلبات متأخرة مطابقة للفلاتر الحالية." : "There are no delayed orders matching the current filters.");
      return;
    }
    notifyDriversBulkMutation.mutate({ orderIds, message });
  };

  return (
    <AdminLayout>
      <main className="min-h-full space-y-6 p-4 md:p-6" dir={dir}>
        <section className="section-hero relative overflow-hidden p-6 shadow-lg shadow-cyan-200/60" style={{ ["--section-grad" as string]: "linear-gradient(135deg,#0f4c6e 0%,#0284c7 48%,#14b8a6 100%)" }}>
          <div className="absolute -start-12 -top-12 h-44 w-44 rounded-full bg-white/10 blur-3xl" />
          <div className="absolute -bottom-16 -end-8 h-52 w-52 rounded-full bg-emerald-300/15 blur-3xl" />
          <div className="relative flex flex-wrap items-start justify-between gap-5">
            <div>
              <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/15 px-3 py-1 text-xs font-medium text-white">
                <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-200 opacity-80" /><span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-300" /></span>
                {language === "ar" ? "مراقبة حية — تحديث كل 5 ثوانٍ" : "Live monitor — refreshes every 5 seconds"}
              </div>
              <h1 className="flex items-center gap-2 text-2xl font-extrabold tracking-tight text-white md:text-3xl"><Gauge className="h-7 w-7" />{language === "ar" ? "مراقبة الاستجابة والتأخير" : "Response & Delay Monitor"}</h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-cyan-50/90">{language === "ar" ? "قياس قبول الطلبات واستلامها وتسليمها، وترتيب الأولويات المتأخرة حسب حالتها الفعلية." : "Measure order acceptance, pickup, and delivery performance while prioritising real active delays."}</p>
            </div>
            <div className="flex flex-col items-start gap-2 rounded-2xl border border-white/15 bg-slate-950/15 p-3 text-white backdrop-blur-sm sm:items-end">
              <span className="text-xs text-cyan-100">{language === "ar" ? "آخر تحديث" : "Last update"}</span>
              <strong className="font-mono text-lg tabular-nums">{generatedAt ?? "—"}</strong>
              <Button variant="ghost" size="sm" onClick={() => refetch()} disabled={isFetching} className="h-8 bg-white/10 text-white hover:bg-white/20 hover:text-white">{isFetching ? (language === "ar" ? "جارٍ التحديث" : "Refreshing") : language === "ar" ? "تحديث الآن" : "Refresh now"}</Button>
            </div>
          </div>
        </section>

        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-700"><TimerReset className="h-4 w-4 text-cyan-600" />{language === "ar" ? "نافذة قياس الأداء" : "Performance window"}</div>
          <div className="flex rounded-xl bg-slate-100 p-1" role="group" aria-label={language === "ar" ? "نافذة القياس" : "Measurement window"}>
            {WINDOWS.map((hours) => <button key={hours} type="button" onClick={() => setWindowHours(hours)} className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${windowHours === hours ? "bg-white text-cyan-700 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}>{periodLabel(hours)}</button>)}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select value={branchId} onChange={(event) => setBranchId(event.target.value)} aria-label={language === "ar" ? "فلترة حسب الفرع" : "Filter by branch"} className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 outline-none transition focus:border-cyan-500 focus:ring-2 focus:ring-cyan-100">
              <option value="">{language === "ar" ? "كل الفروع" : "All branches"}</option>
              {(data?.filterOptions.branches ?? []).map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
            </select>
            <select value={area} onChange={(event) => setArea(event.target.value)} aria-label={language === "ar" ? "فلترة حسب المنطقة" : "Filter by area"} className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 outline-none transition focus:border-cyan-500 focus:ring-2 focus:ring-cyan-100">
              <option value="">{language === "ar" ? "كل المناطق" : "All areas"}</option>
              {(data?.filterOptions.areas ?? []).map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
            {(branchId || area) && <Button variant="ghost" size="sm" className="h-9 text-xs text-slate-500 hover:text-rose-600" onClick={() => { setBranchId(""); setArea(""); }}>{language === "ar" ? "مسح الفلاتر" : "Clear filters"}</Button>}
          </div>
          <Badge className="border-0 bg-amber-100 text-amber-800">{language === "ar" ? `عتبة التنبيه: ${data?.thresholdMinutes ?? 15} دقيقة` : `Delay threshold: ${data?.thresholdMinutes ?? 15} min`}</Badge>
        </section>

        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            { label: language === "ar" ? "طلبات نشطة" : "Active orders", value: summary?.activeOrders, icon: Activity, surface: "bg-blue-50 text-blue-700" },
            { label: language === "ar" ? "متأخرة الآن" : "Delayed now", value: summary?.delayedOrders, icon: AlertTriangle, surface: "bg-rose-50 text-rose-700", urgent: Boolean(summary?.delayedOrders) },
            { label: language === "ar" ? "متوسط القبول" : "Avg. acceptance", value: averageLabel(summary?.avgResponseMinutes, language), icon: Zap, surface: "bg-amber-50 text-amber-700" },
            { label: language === "ar" ? "متوسط التسليم" : "Avg. delivery", value: averageLabel(summary?.avgDeliveryMinutes, language), icon: Route, surface: "bg-emerald-50 text-emerald-700" },
          ].map(({ label, value, icon: Icon, surface, urgent }) => <Card key={label} className={`border-0 shadow-sm ${urgent ? "ring-1 ring-rose-200" : ""}`}><CardContent className="flex items-center gap-3 p-4"><div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${surface}`}><Icon className="h-5 w-5" /></div><div className="min-w-0"><p className="text-2xl font-extrabold tabular-nums text-slate-900">{value ?? "—"}</p><p className="mt-0.5 text-xs text-slate-500">{label}</p></div></CardContent></Card>)}
        </section>

        <section className="grid gap-6 xl:grid-cols-[1.35fr_0.9fr]">
          <Card className="border-0 shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div><CardTitle className="flex items-center gap-2 text-base"><AlertTriangle className="h-5 w-5 text-rose-600" />{language === "ar" ? "أولوية التدخل: الطلبات المتأخرة" : "Intervention priority: delayed orders"}</CardTitle><p className="mt-1 text-xs text-slate-500">{language === "ar" ? "يُحسب التأخر وفق مرحلة الطلب ووقت التقدير المعيّن له." : "Delay is evaluated by the current order stage and its assigned timing target."}</p></div>
              <div className="flex items-center gap-2"><Badge className="border-0 bg-rose-100 text-rose-700">{data?.delayedOrders.length ?? 0}</Badge><Button size="sm" disabled={!data?.delayedOrders.length || notifyDriversBulkMutation.isPending} onClick={() => openMessageComposer("bulk")} className="h-9 gap-1.5 bg-slate-900 text-xs text-white hover:bg-slate-800"><UsersRound className="h-3.5 w-3.5" />{language === "ar" ? "تنبيه الكل" : "Alert all"}</Button></div>
            </CardHeader>
            <CardContent className="p-0">
              {isLoading ? <div className="space-y-3 p-5"><Skeleton className="h-16 w-full" /><Skeleton className="h-16 w-full" /></div> : !data?.delayedOrders.length ? <div className="flex min-h-48 flex-col items-center justify-center p-7 text-center"><CheckCircle2 className="mb-3 h-10 w-10 text-emerald-500" /><p className="font-semibold text-slate-800">{language === "ar" ? "لا توجد طلبات متأخرة حالياً" : "No delayed orders right now"}</p><p className="mt-1 text-xs text-slate-500">{language === "ar" ? "ستظهر الحالات التي تحتاج تدخلاً هنا فوراً." : "Orders needing attention will appear here immediately."}</p></div> : <div className="divide-y divide-slate-100">{data.delayedOrders.map((order) => <article key={order.id} className="flex flex-wrap items-center justify-between gap-4 p-4 transition hover:bg-rose-50/30"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><span className="font-bold text-slate-900">{order.orderNumber}</span><Badge className="border-0 bg-rose-100 text-rose-700">{order.stage === "awaiting_pickup" ? (language === "ar" ? "بانتظار الاستلام" : "Awaiting pickup") : language === "ar" ? "في الطريق" : "On route"}</Badge></div><p className="mt-1 text-sm text-slate-700">{order.driverName ?? (language === "ar" ? "لم يُعيّن مندوب" : "No driver assigned")} <span className="text-slate-400">·</span> {order.customerName ?? "—"}</p>{order.customerArea && <p className="mt-1 flex items-center gap-1 text-xs text-slate-500"><MapPin className="h-3 w-3" />{order.customerArea}</p>}{order.driverBranchName && <p className="mt-1 text-xs text-slate-500">{language === "ar" ? `الفرع: ${order.driverBranchName}` : `Branch: ${order.driverBranchName}`}</p>}</div><div className="flex items-center gap-3"><div className="text-end"><p className="font-mono text-lg font-bold tabular-nums text-rose-700">{elapsedLabel(order.stage === "awaiting_pickup" ? order.acceptedElapsedMinutes : order.deliveryElapsedMinutes ?? 0, language)}</p><p className="text-xs text-slate-500">{language === "ar" ? "منذ المرحلة الحالية" : "in current stage"}</p></div><Button size="sm" disabled={!order.driverId || notifyDriverMutation.isPending} onClick={() => openMessageComposer("single", order)} className="h-9 gap-1.5 bg-emerald-600 text-xs text-white hover:bg-emerald-700"><BellRing className="h-3.5 w-3.5" />{notifyingOrderId === order.id && notifyDriverMutation.isPending ? (language === "ar" ? "جارٍ الإرسال" : "Sending") : language === "ar" ? "تخصيص وتنبيه" : "Customize & alert"}</Button></div></article>)}</div>}
            </CardContent>
          </Card>

          <Card className="border-0 shadow-sm">
            <CardHeader className="border-b border-slate-100 pb-4"><CardTitle className="flex items-center gap-2 text-base"><Package className="h-5 w-5 text-cyan-600" />{language === "ar" ? "حالة سير الطلبات" : "Live order flow"}</CardTitle></CardHeader>
            <CardContent className="space-y-4 p-5">
              <div className="rounded-xl bg-cyan-50 p-4"><div className="flex items-center justify-between text-sm"><span className="font-semibold text-cyan-900">{language === "ar" ? "بانتظار الاستلام" : "Awaiting pickup"}</span><strong className="text-xl tabular-nums text-cyan-700">{summary?.awaitingPickupOrders ?? 0}</strong></div><div className="mt-3 h-2 overflow-hidden rounded-full bg-cyan-100"><div className="h-full rounded-full bg-cyan-500" style={{ width: `${summary?.activeOrders ? Math.round(((summary.awaitingPickupOrders ?? 0) / summary.activeOrders) * 100) : 0}%` }} /></div></div>
              <div className="rounded-xl bg-violet-50 p-4"><div className="flex items-center justify-between text-sm"><span className="font-semibold text-violet-900">{language === "ar" ? "جاري التوصيل" : "On route"}</span><strong className="text-xl tabular-nums text-violet-700">{summary?.onRouteOrders ?? 0}</strong></div><div className="mt-3 h-2 overflow-hidden rounded-full bg-violet-100"><div className="h-full rounded-full bg-violet-500" style={{ width: `${summary?.activeOrders ? Math.round(((summary.onRouteOrders ?? 0) / summary.activeOrders) * 100) : 0}%` }} /></div></div>
              <div className="grid grid-cols-2 gap-3 pt-1"><div className="rounded-xl border border-slate-100 p-3"><p className="text-xs text-slate-500">{language === "ar" ? "متوسط الاستلام" : "Avg. pickup"}</p><p className="mt-1 text-lg font-bold text-slate-800">{averageLabel(summary?.avgPickupMinutes, language)}</p></div><div className="rounded-xl border border-slate-100 p-3"><p className="text-xs text-slate-500">{language === "ar" ? "مكتملة بالفترة" : "Completed in window"}</p><p className="mt-1 text-lg font-bold text-slate-800">{summary?.completedOrders ?? 0}</p></div></div>
            </CardContent>
          </Card>
        </section>

        <section className="grid gap-6 xl:grid-cols-2">
          <Card className="border-0 shadow-sm">
            <CardHeader className="border-b border-slate-100 pb-4"><div className="flex items-start justify-between gap-3"><div><CardTitle className="flex items-center gap-2 text-base"><BarChart3 className="h-5 w-5 text-emerald-600" />{language === "ar" ? "نجاح تنبيهات واتساب يومياً" : "Daily WhatsApp alert success"}</CardTitle><p className="mt-1 text-xs text-slate-500">{language === "ar" ? "آخر 14 يوماً — نجاح مقابل فشل محاولات الإرسال." : "Last 14 days — sent versus failed delivery attempts."}</p></div><Badge className="border-0 bg-emerald-50 text-emerald-700">{language === "ar" ? "نسبة النجاح" : "Success rate"}</Badge></div></CardHeader>
            <CardContent className="p-4">
              {alertStatsQuery.isLoading ? <Skeleton className="h-64 w-full" /> : !alertStatsQuery.data?.length ? <div className="grid h-64 place-items-center text-center text-sm text-slate-500">{language === "ar" ? "لا توجد محاولات إرسال كافية لعرض الرسم بعد." : "No delivery attempts are available for this chart yet."}</div> : <div className="h-64" dir="ltr"><ResponsiveContainer width="100%" height="100%"><LineChart data={alertStatsQuery.data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}><CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" /><XAxis dataKey="day" tickFormatter={chartDayLabel} tick={{ fill: "#64748b", fontSize: 11 }} /><YAxis tick={{ fill: "#64748b", fontSize: 11 }} allowDecimals={false} /><Tooltip labelFormatter={chartDayLabel} formatter={(value: number, name: string) => [value, name === "sent" ? (language === "ar" ? "ناجح" : "Sent") : language === "ar" ? "فاشل" : "Failed"]} /><Legend formatter={(value) => value === "sent" ? (language === "ar" ? "تم الإرسال" : "Sent") : language === "ar" ? "فشل" : "Failed"} /><Line type="monotone" dataKey="sent" stroke="#10b981" strokeWidth={3} dot={{ r: 3 }} activeDot={{ r: 5 }} /><Line type="monotone" dataKey="failed" stroke="#f43f5e" strokeWidth={3} dot={{ r: 3 }} activeDot={{ r: 5 }} /></LineChart></ResponsiveContainer></div>}
            </CardContent>
          </Card>
          <Card className="border-0 shadow-sm">
            <CardHeader className="border-b border-slate-100 pb-4"><div className="flex items-start justify-between gap-3"><div><CardTitle className="flex items-center gap-2 text-base"><Clock3 className="h-5 w-5 text-cyan-600" />{language === "ar" ? "متوسط زمن قبول الطلب يومياً" : "Daily order acceptance time"}</CardTitle><p className="mt-1 text-xs text-slate-500">{language === "ar" ? "من إنشاء الطلب حتى قبوله من المندوب، بالدقائق." : "From order creation until driver acceptance, in minutes."}</p></div><Badge className="border-0 bg-cyan-50 text-cyan-700">{language === "ar" ? "دقائق" : "Minutes"}</Badge></div></CardHeader>
            <CardContent className="p-4">
              {responseStatsQuery.isLoading ? <Skeleton className="h-64 w-full" /> : !responseStatsQuery.data?.length ? <div className="grid h-64 place-items-center text-center text-sm text-slate-500">{language === "ar" ? "لا تتوفر بيانات قبول طلبات كافية لعرض الرسم بعد." : "No accepted-order data is available for this chart yet."}</div> : <div className="h-64" dir="ltr"><ResponsiveContainer width="100%" height="100%"><BarChart data={responseStatsQuery.data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}><CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" /><XAxis dataKey="day" tickFormatter={chartDayLabel} tick={{ fill: "#64748b", fontSize: 11 }} /><YAxis tick={{ fill: "#64748b", fontSize: 11 }} /><Tooltip labelFormatter={chartDayLabel} formatter={(value: number) => [language === "ar" ? `${value} دقيقة` : `${value} min`, language === "ar" ? "متوسط الاستجابة" : "Avg. response"]} /><Bar dataKey="averageResponseMinutes" fill="#0ea5e9" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div>}
            </CardContent>
          </Card>
        </section>

        <Card className="border-0 shadow-sm">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4"><div><CardTitle className="flex items-center gap-2 text-base"><Truck className="h-5 w-5 text-orange-600" />{language === "ar" ? "أداء المناديب" : "Driver performance"}</CardTitle><p className="mt-1 text-xs text-slate-500">{language === "ar" ? "ترتيب حي حسب حالات التأخر ثم متوسط وقت قبول الطلب." : "Live ranking by active delays, then average acceptance time."}</p></div><Badge variant="secondary">{drivers.length}</Badge></CardHeader>
          <CardContent className="p-0">
            {isLoading ? <div className="space-y-3 p-5"><Skeleton className="h-14 w-full" /><Skeleton className="h-14 w-full" /></div> : drivers.length === 0 ? <div className="p-10 text-center text-sm text-slate-500">{language === "ar" ? "لا يوجد مناديب نشطون للعرض." : "No active drivers to display."}</div> : <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-sm"><thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-5 py-3 text-start font-semibold">{language === "ar" ? "المندوب" : "Driver"}</th><th className="px-4 py-3 text-center font-semibold">{language === "ar" ? "الحالة" : "Status"}</th><th className="px-4 py-3 text-center font-semibold">{language === "ar" ? "متوسط القبول" : "Avg. acceptance"}</th><th className="px-4 py-3 text-center font-semibold">{language === "ar" ? "متوسط الاستلام" : "Avg. pickup"}</th><th className="px-4 py-3 text-center font-semibold">{language === "ar" ? "قيد التنفيذ" : "Active"}</th><th className="px-4 py-3 text-center font-semibold">{language === "ar" ? "متأخر" : "Delayed"}</th></tr></thead><tbody className="divide-y divide-slate-100">{drivers.map((driver) => <tr key={driver.id} className="transition hover:bg-slate-50"><td className="px-5 py-3.5"><div className="flex items-center gap-2"><span className="grid h-8 w-8 place-items-center rounded-full bg-orange-100 font-bold text-orange-700">{driver.name.charAt(0)}</span><div><p className="font-semibold text-slate-800">{driver.name}</p><p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">{driver.isOnline ? <Wifi className="h-3 w-3 text-emerald-500" /> : <WifiOff className="h-3 w-3 text-slate-400" />}{driver.isOnline ? (language === "ar" ? "متصل" : "Online") : language === "ar" ? "غير متصل" : "Offline"}</p></div></div></td><td className="px-4 py-3.5 text-center"><Badge className={`border-0 ${attentionStyle(driver.attention)}`}>{attentionLabel(driver.attention, language)}</Badge></td><td className="px-4 py-3.5 text-center font-mono font-semibold tabular-nums text-slate-700">{averageLabel(driver.avgResponseMinutes, language)}</td><td className="px-4 py-3.5 text-center font-mono font-semibold tabular-nums text-slate-700">{averageLabel(driver.avgPickupMinutes, language)}</td><td className="px-4 py-3.5 text-center"><span className="rounded-lg bg-cyan-50 px-2.5 py-1 font-bold tabular-nums text-cyan-700">{driver.activeOrders}</span></td><td className="px-4 py-3.5 text-center"><span className={`rounded-lg px-2.5 py-1 font-bold tabular-nums ${driver.delayedOrders ? "bg-rose-100 text-rose-700" : "bg-slate-100 text-slate-500"}`}>{driver.delayedOrders}</span></td></tr>)}</tbody></table></div>}
          </CardContent>
        </Card>

        <Card className="border-0 shadow-sm">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4"><div><CardTitle className="flex items-center gap-2 text-base"><MessageSquareText className="h-5 w-5 text-indigo-600" />{language === "ar" ? "قوالب تنبيهات واتساب" : "WhatsApp alert templates"}</CardTitle><p className="mt-1 text-xs text-slate-500">{language === "ar" ? "أنشئ قوالب متكررة، ثم اختر «استخدام» لتجهيزها في محرر التنبيه." : "Create reusable copy, then select Use to prepare it in the alert editor."}</p></div><Button size="sm" onClick={() => openTemplateDialog()} className="h-9 gap-1.5 bg-indigo-600 text-xs text-white hover:bg-indigo-700"><Plus className="h-3.5 w-3.5" />{language === "ar" ? "قالب جديد" : "New template"}</Button></CardHeader>
          <CardContent className="p-4">
            {templatesQuery.isLoading ? <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3"><Skeleton className="h-32 w-full" /><Skeleton className="h-32 w-full" /><Skeleton className="h-32 w-full" /></div> : !templatesQuery.data?.length ? <div className="rounded-xl border border-dashed border-indigo-200 bg-indigo-50/40 p-8 text-center text-sm text-slate-500">{language === "ar" ? "لا توجد قوالب بعد. ابدأ بقالب للتنبيه على التأخير أو التذكير." : "No templates yet. Start with a delay alert or reminder."}</div> : <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{templatesQuery.data.map((template) => <article key={template.id} className={`rounded-xl border p-4 transition hover:-translate-y-0.5 hover:shadow-sm ${template.isActive ? "border-indigo-100 bg-white" : "border-slate-200 bg-slate-50 opacity-70"}`}><div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="truncate font-bold text-slate-900">{template.name}</p><div className="mt-1 flex flex-wrap gap-1"><Badge className={`border-0 text-[10px] ${template.category === "late_delivery" ? "bg-rose-100 text-rose-700" : template.category === "reminder" ? "bg-amber-100 text-amber-700" : "bg-slate-100 text-slate-600"}`}>{template.category === "late_delivery" ? (language === "ar" ? "تأخير" : "Delay") : template.category === "reminder" ? (language === "ar" ? "تذكير" : "Reminder") : language === "ar" ? "عام" : "General"}</Badge><Badge className={`border-0 text-[10px] ${template.isActive ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-600"}`}>{template.isActive ? (language === "ar" ? "مفعّل" : "Active") : language === "ar" ? "موقوف" : "Inactive"}</Badge></div></div><div className="flex gap-1"><Button variant="ghost" size="icon" className="h-7 w-7 text-slate-500 hover:text-indigo-700" onClick={() => openTemplateDialog(template)} aria-label={language === "ar" ? "تعديل القالب" : "Edit template"}><Pencil className="h-3.5 w-3.5" /></Button><Button variant="ghost" size="icon" className="h-7 w-7 text-slate-500 hover:text-rose-700" onClick={() => { if (window.confirm(language === "ar" ? `حذف قالب «${template.name}»؟` : `Delete “${template.name}”?`)) deleteTemplateMutation.mutate({ id: template.id }); }} disabled={deleteTemplateMutation.isPending} aria-label={language === "ar" ? "حذف القالب" : "Delete template"}><Trash2 className="h-3.5 w-3.5" /></Button></div></div><p className="mt-3 min-h-10 line-clamp-2 whitespace-pre-line text-xs leading-5 text-slate-500">{template.content}</p><Button size="sm" variant="outline" disabled={!template.isActive} onClick={() => prepareTemplate(template.content)} className="mt-3 h-8 w-full gap-1.5 border-indigo-200 text-xs text-indigo-700 hover:bg-indigo-50"><Send className="h-3.5 w-3.5" />{language === "ar" ? "استخدام في المحرر" : "Use in editor"}</Button></article>)}</div>}
          </CardContent>
        </Card>

        <Card className="border-0 shadow-sm">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4"><div><CardTitle className="flex items-center gap-2 text-base"><FileText className="h-5 w-5 text-violet-600" />{language === "ar" ? "سجل تتبع تنبيهات واتساب" : "WhatsApp alert delivery log"}</CardTitle><p className="mt-1 text-xs text-slate-500">{language === "ar" ? "يوثق الطلب والمندوب ونص الرسالة ونتيجة الإرسال لكل تنبيه فردي أو جماعي." : "Documents each alert's order, driver, message, and delivery result."}</p></div><Button variant="outline" size="sm" onClick={() => alertHistoryQuery.refetch()} disabled={alertHistoryQuery.isFetching} className="h-8 text-xs">{language === "ar" ? "تحديث السجل" : "Refresh log"}</Button></CardHeader>
          <CardContent className="p-0">
            {alertHistoryQuery.isLoading ? <div className="space-y-3 p-5"><Skeleton className="h-14 w-full" /><Skeleton className="h-14 w-full" /></div> : !alertHistoryQuery.data?.length ? <div className="p-10 text-center text-sm text-slate-500">{language === "ar" ? "لا توجد تنبيهات مرسلة بعد." : "No alerts have been sent yet."}</div> : <div className="divide-y divide-slate-100">{alertHistoryQuery.data.map((entry) => <article key={entry.id} className="flex flex-wrap items-start justify-between gap-3 p-4"><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><span className="font-bold text-slate-900">{entry.orderNumber}</span><span className="text-sm font-medium text-slate-700">{entry.driverName}</span><Badge className={`border-0 ${entry.deliveryStatus === "sent" ? "bg-emerald-100 text-emerald-700" : entry.deliveryStatus === "failed" ? "bg-rose-100 text-rose-700" : "bg-amber-100 text-amber-700"}`}>{entry.deliveryStatus === "sent" ? (language === "ar" ? "تم الإرسال" : "Sent") : entry.deliveryStatus === "failed" ? (language === "ar" ? "فشل الإرسال" : "Failed") : language === "ar" ? "تم التخطي" : "Skipped"}</Badge>{entry.isBulk && <Badge variant="secondary">{language === "ar" ? "جماعي" : "Bulk"}</Badge>}{entry.batchId?.startsWith("retry-") && <Badge className="border-0 bg-cyan-100 text-cyan-700">{language === "ar" ? "إعادة إرسال" : "Retry"}</Badge>}</div><p className="mt-1 line-clamp-2 whitespace-pre-line text-xs leading-5 text-slate-500">{entry.message}</p>{entry.failureReason && <p className="mt-1 text-xs text-rose-600">{entry.failureReason}</p>}</div><div className="flex shrink-0 items-center gap-2">{entry.deliveryStatus === "failed" && <Button size="sm" variant="outline" disabled={retryAlertMutation.isPending} onClick={() => retryAlertMutation.mutate({ alertId: entry.id })} className="h-8 gap-1.5 border-rose-200 text-xs text-rose-700 hover:bg-rose-50"><RefreshCw className={`h-3.5 w-3.5 ${retryAlertMutation.isPending ? "animate-spin" : ""}`} />{language === "ar" ? "إعادة إرسال" : "Retry"}</Button>}<time className="text-xs text-slate-400">{new Intl.DateTimeFormat(language === "ar" ? "ar-BH" : "en-GB", { dateStyle: "short", timeStyle: "short" }).format(new Date(entry.createdAt))}</time></div></article>)}</div>}
          </CardContent>
        </Card>

        <Dialog open={Boolean(messageDialog)} onOpenChange={(open) => { if (!open && !notifyDriverMutation.isPending && !notifyDriversBulkMutation.isPending) setMessageDialog(null); }}>
          <DialogContent className="max-w-xl" dir={dir}>
            <DialogHeader><DialogTitle className="flex items-center gap-2"><BellRing className="h-5 w-5 text-emerald-600" />{messageDialog?.scope === "bulk" ? (language === "ar" ? "تنبيه واتساب جماعي" : "Bulk WhatsApp alert") : language === "ar" ? `تنبيه الطلب ${messageDialog?.orderNumber ?? ""}` : `Alert order ${messageDialog?.orderNumber ?? ""}`}</DialogTitle><DialogDescription>{messageDialog?.scope === "bulk" ? (language === "ar" ? `سيُعاد التحقق من جميع الطلبات المتأخرة الظاهرة في الفلاتر الحالية قبل الإرسال (${data?.delayedOrders.length ?? 0} طلب).` : `All delayed orders shown by the current filters will be re-validated before delivery (${data?.delayedOrders.length ?? 0} orders).`) : language === "ar" ? "يمكنك تعديل النص قبل إرساله للمندوب المعين، وتُستبدل المتغيرات تلقائياً." : "Edit the message before it is sent to the assigned driver; placeholders are replaced automatically."}</DialogDescription></DialogHeader>
            <div className="space-y-2"><label className="text-sm font-semibold text-slate-700">{language === "ar" ? "قوالب جاهزة" : "Ready templates"}</label><div className="flex flex-wrap gap-2">{templatesQuery.data?.filter((template) => template.isActive).map((template) => <Button key={template.id} type="button" variant="outline" size="sm" className="h-8 border-indigo-200 text-xs text-indigo-700 hover:bg-indigo-50" onClick={() => { setPreparedTemplateContent(template.content); setMessageDraft(template.content); }}>{template.name}</Button>)}{!templatesQuery.data?.some((template) => template.isActive) && <span className="text-xs text-slate-400">{language === "ar" ? "لا توجد قوالب مفعّلة." : "No active templates."}</span>}</div></div>
            <div className="space-y-2"><label className="text-sm font-semibold text-slate-700">{language === "ar" ? "نص الرسالة" : "Message"}</label><Textarea value={messageDraft} onChange={(event) => setMessageDraft(event.target.value)} maxLength={1500} rows={8} className="resize-y leading-6" /><p className="text-xs text-slate-500">{language === "ar" ? "المتغيرات المتاحة: {{orderNumber}}، {{stage}}، {{elapsedMinutes}}." : "Available placeholders: {{orderNumber}}, {{stage}}, {{elapsedMinutes}}."}</p></div>
            <DialogFooter><Button variant="outline" onClick={() => setMessageDialog(null)} disabled={notifyDriverMutation.isPending || notifyDriversBulkMutation.isPending}>{language === "ar" ? "إلغاء" : "Cancel"}</Button><Button onClick={sendComposedAlert} disabled={notifyDriverMutation.isPending || notifyDriversBulkMutation.isPending} className="gap-2 bg-emerald-600 text-white hover:bg-emerald-700"><Send className="h-4 w-4" />{notifyDriverMutation.isPending || notifyDriversBulkMutation.isPending ? (language === "ar" ? "جارٍ الإرسال" : "Sending") : messageDialog?.scope === "bulk" ? (language === "ar" ? "تأكيد إرسال الكل" : "Send all") : language === "ar" ? "إرسال التنبيه" : "Send alert"}</Button></DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={Boolean(templateDialog)} onOpenChange={(open) => { if (!open && !createTemplateMutation.isPending && !updateTemplateMutation.isPending) setTemplateDialog(null); }}>
          <DialogContent className="max-w-xl" dir={dir}>
            <DialogHeader><DialogTitle className="flex items-center gap-2"><MessageSquareText className="h-5 w-5 text-indigo-600" />{templateDialog?.mode === "edit" ? (language === "ar" ? "تعديل قالب واتساب" : "Edit WhatsApp template") : language === "ar" ? "قالب واتساب جديد" : "New WhatsApp template"}</DialogTitle><DialogDescription>{language === "ar" ? "استخدم المتغيرات {{orderNumber}} و{{stage}} و{{elapsedMinutes}} لتخصيص النص تلقائياً عند الإرسال." : "Use {{orderNumber}}, {{stage}}, and {{elapsedMinutes}} to personalise the message at send time."}</DialogDescription></DialogHeader>
            <div className="grid gap-4">
              <div className="space-y-2"><label className="text-sm font-semibold text-slate-700">{language === "ar" ? "اسم القالب" : "Template name"}</label><Input value={templateForm.name} onChange={(event) => setTemplateForm((current) => ({ ...current, name: event.target.value }))} maxLength={100} placeholder={language === "ar" ? "مثال: تذكير سريع بالتوصيل" : "e.g. Quick delivery reminder"} /></div>
              <div className="space-y-2"><label className="text-sm font-semibold text-slate-700">{language === "ar" ? "الفئة" : "Category"}</label><select value={templateForm.category} onChange={(event) => setTemplateForm((current) => ({ ...current, category: event.target.value as typeof current.category }))} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"><option value="late_delivery">{language === "ar" ? "تأخر التوصيل" : "Late delivery"}</option><option value="reminder">{language === "ar" ? "تذكير" : "Reminder"}</option><option value="general">{language === "ar" ? "عام" : "General"}</option></select></div>
              <div className="space-y-2"><label className="text-sm font-semibold text-slate-700">{language === "ar" ? "نص القالب" : "Template content"}</label><Textarea value={templateForm.content} onChange={(event) => setTemplateForm((current) => ({ ...current, content: event.target.value }))} maxLength={1500} rows={7} className="resize-y leading-6" /></div>
              <div className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3"><div><p className="text-sm font-semibold text-slate-700">{language === "ar" ? "القالب مفعّل" : "Template active"}</p><p className="text-xs text-slate-500">{language === "ar" ? "تظهر القوالب المفعّلة فقط في محرر الرسالة." : "Only active templates appear in the message editor."}</p></div><Switch checked={templateForm.isActive} onCheckedChange={(isActive) => setTemplateForm((current) => ({ ...current, isActive }))} /></div>
            </div>
            <DialogFooter><Button variant="outline" onClick={() => setTemplateDialog(null)} disabled={createTemplateMutation.isPending || updateTemplateMutation.isPending}>{language === "ar" ? "إلغاء" : "Cancel"}</Button><Button onClick={saveTemplate} disabled={templateForm.name.trim().length < 2 || !templateForm.content.trim() || createTemplateMutation.isPending || updateTemplateMutation.isPending} className="gap-2 bg-indigo-600 text-white hover:bg-indigo-700"><CheckCircle2 className="h-4 w-4" />{createTemplateMutation.isPending || updateTemplateMutation.isPending ? (language === "ar" ? "جارٍ الحفظ" : "Saving") : language === "ar" ? "حفظ القالب" : "Save template"}</Button></DialogFooter>
          </DialogContent>
        </Dialog>
      </main>
    </AdminLayout>
  );
}

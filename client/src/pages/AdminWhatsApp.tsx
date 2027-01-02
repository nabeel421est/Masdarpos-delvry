// صفحة إعدادات واتساب — ربط مباشر عبر QR + رسائل تذكيرية + سجل الإرسال
import AdminLayout from "@/components/AdminLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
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
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useLanguage } from "@/contexts/LanguageContext";
import { trpc } from "@/lib/trpc";
import WaTemplatesPanel from "@/components/WaTemplatesPanel";
import {
  Activity,
  AlertTriangle,
  Paintbrush,
  CheckCircle2,
  FileText,
  Loader2,
  MessageCircle,
  Power,
  QrCode,
  RefreshCw,
  Send,
  Signal,
  Smartphone,
  Unplug,
  Users,
  Wifi,
  WifiOff,
  XCircle,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";

export default function AdminWhatsApp() {
  const { isAuthenticated, loading } = useAdminAuth();
  const [, navigate] = useLocation();
  const { language } = useLanguage();
  const ar = language === "ar";

  const friendlyWhatsAppError = (error?: string | null) => {
    if (!error) return null;
    const normalized = error.toLowerCase();
    if (normalized.includes("unreachable") || normalized.includes("fetch failed") || normalized.includes("timed out")) {
      return ar
        ? "خدمة واتساب داخل خادم مصدر غير متاحة مؤقتاً. اضغط إعادة المحاولة؛ سيستمر النظام بإعادة الاتصال وتوليد QR تلقائياً."
        : "The WhatsApp service inside Masdar is temporarily unavailable. Retry; the system will reconnect and generate a QR code automatically.";
    }
    if (normalized.includes("not configured") || normalized.includes("credentials are missing") || normalized.includes("غير مهيأة")) {
      return ar
        ? "لم يُربط النظام بخادم واتساب بعد. إلى أن يتم ذلك تظهر رموز التحقق في إشعارات الإدارة، ويسجل العملاء الجدد دون رمز."
        : "Masdar is not connected to its WhatsApp server yet. Until then, codes appear in the admin notifications and new customers sign up without a code.";
    }
    return error;
  };

  const [disconnectOpen, setDisconnectOpen] = useState(false);
  const [testPhone, setTestPhone] = useState("");
  const [testMessage, setTestMessage] = useState("");
  const [reminderMessage, setReminderMessage] = useState("");
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [sendToAll, setSendToAll] = useState(true);
  const [invoiceLogSearch, setInvoiceLogSearch] = useState("");
  const [invoiceLogFrom, setInvoiceLogFrom] = useState("");
  const [invoiceLogTo, setInvoiceLogTo] = useState("");
  const autoReconnectRef = useRef({ attempts: 0, lastAttemptAt: 0 });
  const silentReconnectRef = useRef(false);

  useEffect(() => {
    if (!loading && !isAuthenticated) navigate("/admin");
  }, [isAuthenticated, loading, navigate]);

  const utils = trpc.useUtils();
  const { data: status, isLoading: statusLoading } = trpc.whatsapp.status.useQuery(undefined, {
    refetchInterval: 5000,
  });
  const connected = status?.status === "connected";
  // جلب QR فقط عندما تكون الحالة غير متصلة
  const { data: qrData } = trpc.whatsapp.qr.useQuery(undefined, {
    refetchInterval: connected ? false : 4000,
    enabled: !!status && !connected,
  });
  const { data: log } = trpc.whatsapp.log.useQuery(undefined, { refetchInterval: 15000 });
  const { data: invoiceSendLogs } = trpc.whatsapp.invoiceSendLogs.useQuery(undefined, { refetchInterval: 15000 });
  const { data: customers } = trpc.customers.list.useQuery();
  const { data: healthData } = trpc.whatsapp.health.useQuery(undefined, { refetchInterval: 15000 });
  const health = healthData?.available ? healthData.health : null;
  const healthError = healthData?.available ? null : healthData?.error;
  const filteredInvoiceSendLogs = (invoiceSendLogs ?? []).filter((entry) => {
    const searchTerm = invoiceLogSearch.trim().toLocaleLowerCase();
    const matchesText = !searchTerm || entry.invoiceNumber.toLocaleLowerCase().includes(searchTerm) || (entry.customerName ?? "").toLocaleLowerCase().includes(searchTerm);
    const date = new Date(entry.sentAt).toISOString().slice(0, 10);
    return matchesText && (!invoiceLogFrom || date >= invoiceLogFrom) && (!invoiceLogTo || date <= invoiceLogTo);
  });

  const connectMutation = trpc.whatsapp.connect.useMutation({
    onSuccess: () => {
      if (!silentReconnectRef.current) {
        toast.success(ar ? "جاري إعادة الاتصال..." : "Reconnecting...");
      }
      silentReconnectRef.current = false;
      utils.whatsapp.qr.invalidate();
      utils.whatsapp.status.invalidate();
    },
    onError: (e) => {
      const silent = silentReconnectRef.current;
      silentReconnectRef.current = false;
      if (!silent) toast.error(e.message);
    },
  });
  const disconnectMutation = trpc.whatsapp.disconnect.useMutation({
    onSuccess: () => {
      toast.success(ar ? "تم فصل الجلسة" : "Session disconnected");
      setDisconnectOpen(false);
      utils.whatsapp.status.invalidate();
      utils.whatsapp.qr.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });
  const sendTestMutation = trpc.whatsapp.sendTest.useMutation({
    onSuccess: () => {
      toast.success(ar ? "تم إرسال الرسالة بنجاح" : "Message sent successfully");
      setTestMessage("");
      utils.whatsapp.log.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });
  const reminderMutation = trpc.whatsapp.sendReminder.useMutation({
    onSuccess: (r) => {
      toast.success(
        ar ? `تمت جدولة ${r.queued} رسالة للإرسال` : `${r.queued} messages queued for sending`
      );
      setReminderMessage("");
      setSelectedIds([]);
      utils.whatsapp.log.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });
  const cleanupMutation = trpc.whatsapp.cleanupNow.useMutation({
    onSuccess: (r) => {
      toast.success(
        ar
          ? `تم التنظيف: حُذف ${r.removed} ملفاً قديماً من أصل ${r.total}`
          : `Cleanup done: removed ${r.removed} of ${r.total} files`
      );
      utils.whatsapp.health.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });

  useEffect(() => {
    if (status?.status === "connected") {
      autoReconnectRef.current = { attempts: 0, lastAttemptAt: 0 };
      return;
    }
    if (!status?.configured || status.status !== "disconnected" || connectMutation.isPending || status.retryable === false) return;
    if (autoReconnectRef.current.attempts >= 3) return;
    const elapsed = Date.now() - autoReconnectRef.current.lastAttemptAt;
    const delay = Math.max(250, 30_000 - elapsed);
    const timer = window.setTimeout(() => {
      if (autoReconnectRef.current.attempts >= 3) return;
      autoReconnectRef.current.attempts += 1;
      autoReconnectRef.current.lastAttemptAt = Date.now();
      silentReconnectRef.current = true;
      connectMutation.mutate();
    }, delay);
    return () => window.clearTimeout(timer);
  }, [status?.configured, status?.status, connectMutation.isPending]);

  const retryConnection = () => {
    autoReconnectRef.current = { attempts: 0, lastAttemptAt: 0 };
    silentReconnectRef.current = false;
    connectMutation.mutate();
  };

  // تنسيق وقت نسبي مختصر للمؤشرات
  const timeAgo = (ts: number | null | undefined) => {
    if (!ts) return ar ? "—" : "—";
    const diff = Date.now() - ts;
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return ar ? "الآن" : "now";
    if (mins < 60) return ar ? `قبل ${mins} د` : `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return ar ? `قبل ${hrs} س` : `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    return ar ? `قبل ${days} يوم` : `${days}d ago`;
  };

  const liveConnectionStatus = health?.status ?? status?.status ?? "disconnected";
  const connectionPenalty = health
    ? Math.min(25, health.failed24h * 5 + Math.min(10, health.reconnectCount))
    : 0;
  const connectionScore = Math.max(
    0,
    Math.round(
      liveConnectionStatus === "connected"
        ? 100 - connectionPenalty
        : liveConnectionStatus === "connecting"
          ? 65
          : liveConnectionStatus === "qr"
            ? 45
            : 10
    )
  );
  const connectionTone = connectionScore >= 80
    ? { bar: "bg-emerald-500", text: "text-emerald-700", surface: "bg-emerald-50 border-emerald-100" }
    : connectionScore >= 50
      ? { bar: "bg-amber-500", text: "text-amber-700", surface: "bg-amber-50 border-amber-100" }
      : { bar: "bg-rose-500", text: "text-rose-700", surface: "bg-rose-50 border-rose-100" };
  const connectionLabel = liveConnectionStatus === "connected"
    ? (ar ? "اتصال مستقر" : "Stable connection")
    : liveConnectionStatus === "connecting"
      ? (ar ? "جاري تثبيت الاتصال" : "Stabilizing connection")
      : liveConnectionStatus === "qr"
        ? (ar ? "بانتظار مسح QR" : "Waiting for QR scan")
        : (ar ? "يحتاج إلى إعادة اتصال" : "Reconnect required");

  const statusBadge = () => {
    const s = status?.status;
    if (s === "connected")
      return (
        <Badge className="bg-green-600 text-white gap-1">
          <CheckCircle2 className="h-3.5 w-3.5" />
          {ar ? "متصل" : "Connected"}
        </Badge>
      );
    if (s === "qr")
      return (
        <Badge className="bg-amber-500 text-white gap-1">
          <QrCode className="h-3.5 w-3.5" />
          {ar ? "بانتظار المسح" : "Awaiting scan"}
        </Badge>
      );
    if (s === "connecting")
      return (
        <Badge className="bg-sky-500 text-white gap-1">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          {ar ? "جاري الاتصال" : "Connecting"}
        </Badge>
      );
    return (
      <Badge variant="secondary" className="gap-1">
        <XCircle className="h-3.5 w-3.5" />
        {ar ? "غير متصل" : "Disconnected"}
      </Badge>
    );
  };

  const toggleCustomer = (id: number) =>
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  return (
    <AdminLayout>
      <div className="p-6 space-y-6">
        {/* الترويسة */}
        <div style={{ ["--section-grad" as string]: "var(--grad-whatsapp)" }} className="section-hero p-6 shadow-lg shadow-emerald-200/60">
          <div className="absolute -top-10 -start-10 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
          <div className="relative flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-2xl font-bold flex items-center gap-2">
                <MessageCircle className="h-6 w-6" />
                {ar ? "ربط واتساب" : "WhatsApp Connection"}
              </h2>
              <p className="text-sm mt-1 text-emerald-100">
                {ar
                  ? "اربط واتساب هاتفك عبر رمز QR لإرسال رموز التحقق والرسائل التذكيرية تلقائياً"
                  : "Link your phone's WhatsApp via QR to send verification codes and reminders automatically"}
              </p>
            </div>
            {statusBadge()}
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* بطاقة الاتصال / QR */}
          <Card className="border-0 shadow-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Smartphone className="h-5 w-5 text-emerald-600" />
                {ar ? "حالة الاتصال" : "Connection"}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {statusLoading ? (
                <Skeleton className="h-40 rounded-xl" />
              ) : connected ? (
                <div className="text-center space-y-3 py-6">
                  <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
                    <CheckCircle2 className="h-8 w-8 text-green-600" />
                  </div>
                  <p className="font-semibold text-lg">
                    {ar ? "واتساب متصل" : "WhatsApp connected"}
                  </p>
                  <p className="text-sm text-muted-foreground" dir="ltr">
                    {status?.name ? `${status.name} — ` : ""}+{status?.number}
                  </p>
                  <Button
                    variant="outline"
                    className="text-red-600 border-red-200 hover:bg-red-50 gap-1.5"
                    onClick={() => setDisconnectOpen(true)}
                  >
                    <Unplug className="h-4 w-4" />
                    {ar ? "فصل الجلسة" : "Disconnect"}
                  </Button>
                </div>
              ) : qrData?.qr ? (
                <div className="text-center space-y-3 py-2">
                  <img
                    src={qrData.qr}
                    alt="WhatsApp QR"
                    className="mx-auto h-64 w-64 rounded-xl border shadow-sm bg-white"
                  />
                  <p className="text-sm text-muted-foreground max-w-xs mx-auto">
                    {ar
                      ? "افتح واتساب في هاتفك ← الإعدادات ← الأجهزة المرتبطة ← ربط جهاز، ثم امسح الرمز"
                      : "Open WhatsApp on your phone → Settings → Linked Devices → Link a Device, then scan"}
                  </p>
                  <p className="text-xs text-amber-600">
                    {ar ? "الرمز يتجدد تلقائياً كل بضع ثوانٍ" : "QR refreshes automatically"}
                  </p>
                </div>
              ) : (
                <div className="text-center space-y-4 py-8">
                  <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-muted">
                    <QrCode className="h-8 w-8 text-muted-foreground" />
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {qrData?.error || status?.error
                      ? friendlyWhatsAppError(qrData?.error || status?.error)
                      : !status?.configured
                        ? ar
                          ? "لم يُربط النظام بخادم واتساب بعد. إلى أن يتم ذلك تظهر رموز التحقق في إشعارات الإدارة، ويسجل العملاء الجدد دون رمز."
                          : "Masdar is not connected to its WhatsApp server yet. Until then, codes appear in the admin notifications and new customers sign up without a code."
                      : ar
                        ? "اضغط الزر لبدء الربط وتوليد رمز QR"
                        : "Click to start linking and generate a QR code"}
                  </p>
                  {(qrData?.error || status?.error) && (
                    <div className="mx-auto max-w-md rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs leading-5 text-rose-800" role="alert">
                      {friendlyWhatsAppError(qrData?.error || status?.error)}
                    </div>
                  )}
                  <Button
                    className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
                    disabled={!status?.configured || connectMutation.isPending || status?.status === "connecting"}
                    onClick={retryConnection}
                  >
                    {connectMutation.isPending || status?.status === "connecting" ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Power className="h-4 w-4" />
                    )}
                    {ar ? "إعادة المحاولة" : "Retry connection"}
                  </Button>
                  {!status?.configured && (
                    <p className="text-xs text-amber-700">
                      {ar
                        ? "لا يمكن توليد QR قبل تشغيل خدمة واتساب وربط عنوانها ومفتاحها السري بالخادم."
                        : "A QR code cannot be generated until the WhatsApp service URL and API key are configured on the server."}
                    </p>
                  )}
                  {autoReconnectRef.current.attempts > 0 && autoReconnectRef.current.attempts < 3 ? (
                    <p className="text-xs text-sky-600">
                      {ar ? `ستتم إعادة المحاولة تلقائياً (${autoReconnectRef.current.attempts}/3)` : `Automatic retry scheduled (${autoReconnectRef.current.attempts}/3)`}
                    </p>
                  ) : autoReconnectRef.current.attempts >= 3 ? (
                    <p className="text-xs text-amber-600">
                      {ar ? "توقفت المحاولات التلقائية مؤقتاً. اضغط لإعادة المحاولة." : "Automatic retries are paused. Press to retry."}
                    </p>
                  ) : null}
                </div>
              )}
              <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800">
                {ar
                  ? "تنبيه: يعتمد الربط على بروتوكول واتساب ويب. تجنب الإرسال الجماعي المكثف لأرقام غير معروفة لتفادي حظر الرقم، ويُفضّل استخدام رقم مخصص للنظام."
                  : "Note: This uses the WhatsApp Web protocol. Avoid heavy bulk messaging to unknown numbers to prevent your number being banned; a dedicated number is recommended."}
              </div>
            </CardContent>
          </Card>

          {/* مؤشر صحة الإرسال */}
          <Card className="border-0 shadow-sm">
            <CardHeader>
              <CardTitle className="flex items-center justify-between text-base">
                <span className="flex items-center gap-2">
                  <Activity className="h-5 w-5 text-emerald-600" />
                  {ar ? "صحة الإرسال" : "Sending health"}
                </span>
                {health && health.failed24h >= 3 && (
                  <Badge className="bg-red-100 text-red-700 gap-1">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    {ar ? "فشل متكرر" : "Repeated failures"}
                  </Badge>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {!health ? (
                <div className="space-y-2 py-6 text-center">
                  <p className="text-sm text-muted-foreground">
                    {ar ? "تعذر جلب مقاييس الصحة من الخدمة" : "Health metrics unavailable"}
                  </p>
                  {healthError && <p className="text-xs leading-5 text-rose-700" role="alert">{friendlyWhatsAppError(healthError)}</p>}
                </div>
              ) : (
                <div className="space-y-4">
                  <div className={`rounded-2xl border p-4 ${connectionTone.surface}`} role="status" aria-live="polite">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className={`relative grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-white shadow-sm ${connectionTone.text}`}>
                          {liveConnectionStatus === "connected" ? <Wifi className="h-5 w-5" /> : <WifiOff className="h-5 w-5" />}
                          {liveConnectionStatus === "connected" && <span className="absolute -end-0.5 -top-0.5 h-3 w-3 animate-pulse rounded-full border-2 border-white bg-emerald-500" />}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className={`font-bold ${connectionTone.text}`}>{ar ? "جودة الاتصال" : "Connection quality"}</p>
                            <Badge variant="outline" className={`${connectionTone.text} border-current/20 bg-white/70`}>{connectionLabel}</Badge>
                          </div>
                          <p className="mt-1 text-xs text-muted-foreground">{ar ? "تتحدث تلقائياً كل 5 ثوانٍ" : "Updates automatically every 5 seconds"}</p>
                        </div>
                      </div>
                      <div className={`flex shrink-0 items-center gap-1 font-black ${connectionTone.text}`}>
                        <Signal className="h-4 w-4" />
                        <span className="text-2xl leading-none">{connectionScore}</span>
                        <span className="text-xs font-bold">%</span>
                      </div>
                    </div>
                    <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-white/80" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={connectionScore} aria-label={ar ? "نسبة جودة اتصال واتساب" : "WhatsApp connection quality percentage"}>
                      <div className={`h-full rounded-full transition-[width,background-color] duration-700 ${connectionTone.bar}`} style={{ width: `${connectionScore}%` }} />
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                      <div className="rounded-lg bg-white/70 p-2"><span className="block text-muted-foreground">{ar ? "الحالة" : "Status"}</span><b className="mt-0.5 block">{connectionLabel}</b></div>
                      <div className="rounded-lg bg-white/70 p-2"><span className="block text-muted-foreground">{ar ? "آخر اتصال" : "Last connected"}</span><b className="mt-0.5 block">{timeAgo(health.lastConnectedAt)}</b></div>
                      <div className="rounded-lg bg-white/70 p-2"><span className="block text-muted-foreground">{ar ? "إعادات الاتصال" : "Reconnects"}</span><b className="mt-0.5 block">{health.reconnectCount}</b></div>
                      <div className="rounded-lg bg-white/70 p-2"><span className="block text-muted-foreground">{ar ? "آخر فصل" : "Last disconnect"}</span><b className="mt-0.5 block">{timeAgo(health.lastDisconnectAt)}</b></div>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-xl bg-green-50 border border-green-100 p-3 text-center">
                      <p className="text-2xl font-bold text-green-700">{health.sent24h}</p>
                      <p className="text-[11px] text-green-800 mt-0.5">
                        {ar ? "ناجحة (24 س)" : "Sent (24h)"}
                      </p>
                    </div>
                    <div
                      className={`rounded-xl border p-3 text-center ${
                        health.failed24h > 0
                          ? "bg-red-50 border-red-100"
                          : "bg-muted/40 border-transparent"
                      }`}
                    >
                      <p
                        className={`text-2xl font-bold ${
                          health.failed24h > 0 ? "text-red-600" : "text-muted-foreground"
                        }`}
                      >
                        {health.failed24h}
                      </p>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        {ar ? "فاشلة (24 س)" : "Failed (24h)"}
                      </p>
                    </div>
                    <div className="rounded-xl bg-muted/40 p-3 text-center">
                      <p className="text-2xl font-bold">{health.queueLength}</p>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        {ar ? "في الطابور" : "Queued"}
                      </p>
                    </div>
                    <div className="rounded-xl bg-muted/40 p-3 text-center">
                      <p className="text-2xl font-bold">{health.authFileCount.toLocaleString()}</p>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        {ar ? "ملفات الجلسة" : "Session files"}
                      </p>
                    </div>
                  </div>
                  <div className="rounded-lg border divide-y text-sm">
                    <div className="flex items-center justify-between p-2.5">
                      <span className="text-muted-foreground">
                        {ar ? "آخر رسالة ناجحة" : "Last successful send"}
                      </span>
                      <span className="font-medium">{timeAgo(health.lastSentAt)}</span>
                    </div>
                    <div className="flex items-center justify-between p-2.5">
                      <span className="text-muted-foreground">
                        {ar ? "آخر رسالة فاشلة" : "Last failed send"}
                      </span>
                      <span className={`font-medium ${health.lastFailedAt && (!health.lastSentAt || health.lastFailedAt > health.lastSentAt) ? "text-red-600" : ""}`}>
                        {timeAgo(health.lastFailedAt)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between p-2.5">
                      <span className="text-muted-foreground">
                        {ar ? "متصل منذ" : "Connected since"}
                      </span>
                      <span className="font-medium">{timeAgo(health.lastConnectedAt)}</span>
                    </div>
                    <div className="flex items-center justify-between p-2.5">
                      <span className="text-muted-foreground">
                        {ar ? "إعادة اتصال تلقائية (معالجة جلسة معلقة)" : "Auto force-reconnects"}
                      </span>
                      <span className="font-medium">
                        {health.forceReconnectCount}
                        {health.lastForceReconnectAt ? ` — ${timeAgo(health.lastForceReconnectAt)}` : ""}
                      </span>
                    </div>
                    <div className="flex items-center justify-between p-2.5">
                      <span className="text-muted-foreground">
                        {ar ? "آخر تنظيف للجلسة" : "Last session cleanup"}
                      </span>
                      <span className="font-medium">
                        {timeAgo(health.lastCleanupAt)}
                        {health.lastCleanupAt ? ` (${health.lastCleanupRemoved})` : ""}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-3 rounded-lg bg-muted/30 p-3">
                    <p className="text-xs text-muted-foreground">
                      {ar
                        ? "يعمل تنظيف تلقائي يومياً (3:30 فجراً UTC) لملفات الجلسة الأقدم من 14 يوماً، ويمكنك تنفيذه فوراً"
                        : "Automatic daily cleanup (03:30 UTC) removes session files older than 14 days; you can also run it now"}
                    </p>
                    <Button
                      variant="outline"
                      size="sm"
                      className="shrink-0 gap-1.5"
                      disabled={cleanupMutation.isPending}
                      onClick={() => cleanupMutation.mutate()}
                    >
                      {cleanupMutation.isPending ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Paintbrush className="h-4 w-4" />
                      )}
                      {ar ? "تنظيف الآن" : "Clean now"}
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* رسالة اختبار */}
          <Card className="border-0 shadow-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Send className="h-5 w-5 text-emerald-600" />
                {ar ? "رسالة اختبار" : "Test message"}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-2">
                <Label>{ar ? "رقم الهاتف (بالصيغة الدولية)" : "Phone (international format)"}</Label>
                <Input
                  dir="ltr"
                  placeholder="+97333xxxxxx"
                  value={testPhone}
                  onChange={(e) => setTestPhone(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>{ar ? "نص الرسالة" : "Message"}</Label>
                <Textarea
                  rows={3}
                  placeholder={ar ? "اكتب رسالة الاختبار..." : "Write a test message..."}
                  value={testMessage}
                  onChange={(e) => setTestMessage(e.target.value)}
                />
              </div>
              <Button
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
                disabled={!connected || !testPhone.trim() || !testMessage.trim() || sendTestMutation.isPending}
                onClick={() => sendTestMutation.mutate({ phone: testPhone.trim(), message: testMessage.trim() })}
              >
                {sendTestMutation.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {ar ? "جاري الإرسال..." : "Sending..."}
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" />
                    {ar ? "إرسال" : "Send"}
                  </>
                )}
              </Button>
              {!connected && (
                <p className="text-xs text-muted-foreground text-center">
                  {ar ? "يجب ربط واتساب أولاً" : "Connect WhatsApp first"}
                </p>
              )}
            </CardContent>
          </Card>
        </div>

        {/* الرسائل التذكيرية */}
        <Card className="border-0 shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Users className="h-5 w-5 text-emerald-600" />
              {ar ? "رسالة تذكيرية للعملاء" : "Customer reminder message"}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>
                {ar ? "نص الرسالة — استخدم {name} لإدراج اسم العميل" : "Message — use {name} for customer name"}
              </Label>
              <Textarea
                rows={3}
                placeholder={
                  ar ? "مرحباً {name}، نذكّرك بعروضنا الجديدة..." : "Hi {name}, check our new offers..."
                }
                value={reminderMessage}
                onChange={(e) => setReminderMessage(e.target.value)}
              />
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                id="send-all"
                checked={sendToAll}
                onCheckedChange={(v) => {
                  setSendToAll(v === true);
                  if (v === true) setSelectedIds([]);
                }}
              />
              <Label htmlFor="send-all" className="cursor-pointer">
                {ar ? `إرسال لجميع العملاء (${customers?.length ?? 0})` : `Send to all customers (${customers?.length ?? 0})`}
              </Label>
            </div>
            {!sendToAll && (
              <div className="max-h-48 overflow-y-auto rounded-lg border divide-y">
                {(customers ?? []).map((c) => (
                  <label
                    key={c.id}
                    className="flex items-center gap-3 p-2.5 text-sm cursor-pointer hover:bg-muted/50"
                  >
                    <Checkbox
                      checked={selectedIds.includes(c.id)}
                      onCheckedChange={() => toggleCustomer(c.id)}
                    />
                    <span className="font-medium">{c.name}</span>
                    <span className="text-xs text-muted-foreground" dir="ltr">
                      {c.phone}
                    </span>
                  </label>
                ))}
              </div>
            )}
            <Button
              className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
              disabled={
                !connected ||
                !reminderMessage.trim() ||
                reminderMutation.isPending ||
                (!sendToAll && selectedIds.length === 0)
              }
              onClick={() =>
                reminderMutation.mutate({
                  message: reminderMessage.trim(),
                  customerIds: sendToAll ? undefined : selectedIds,
                })
              }
            >
              {reminderMutation.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {ar ? "جاري الجدولة..." : "Queueing..."}
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  {ar
                    ? `إرسال التذكير${!sendToAll && selectedIds.length ? ` (${selectedIds.length})` : ""}`
                    : `Send reminder${!sendToAll && selectedIds.length ? ` (${selectedIds.length})` : ""}`}
                </>
              )}
            </Button>
          </CardContent>
        </Card>

        {/* سجل الإرسال */}
        <Card className="border-0 shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center justify-between text-base">
              <span className="flex items-center gap-2">
                <RefreshCw className="h-5 w-5 text-emerald-600" />
                {ar ? "سجل الرسائل المرسلة" : "Sent messages log"}
              </span>
              <Badge variant="outline">{log?.length ?? 0}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {!log || log.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-6">
                {ar ? "لا توجد رسائل مرسلة بعد" : "No messages sent yet"}
              </p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {log.map((entry, i) => (
                  <div key={i} className="flex flex-wrap items-center gap-2 rounded-lg border p-2.5 text-sm">
                    {entry.status === "sent" ? (
                      <CheckCircle2 className="h-4 w-4 text-green-600 shrink-0" />
                    ) : (
                      <XCircle className="h-4 w-4 text-red-500 shrink-0" />
                    )}
                    <span dir="ltr" className="font-medium">
                      {entry.phone}
                    </span>
                    <span className="text-muted-foreground truncate max-w-[280px]">{entry.message}</span>
                    <Badge variant="outline" className="text-[10px]">
                      {entry.type || "manual"}
                    </Badge>
                    <span className="ms-auto text-[11px] text-muted-foreground">
                      {new Date(entry.at).toLocaleString(ar ? "ar" : "en", {
                        month: "short",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-0 shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center justify-between text-base">
              <span className="flex items-center gap-2"><FileText className="h-5 w-5 text-sky-600" />{ar ? "سجل فواتير واتساب" : "WhatsApp invoice log"}</span>
              <Badge variant="outline">{filteredInvoiceSendLogs.length}/{invoiceSendLogs?.length ?? 0}</Badge>
            </CardTitle>
            <p className="text-xs text-muted-foreground">{ar ? "يعرض تاريخ ووقت بدء مشاركة كل فاتورة عبر واتساب." : "Shows the date and time each invoice share was initiated."}</p>
          </CardHeader>
          <CardContent>
            <div className="mb-4 grid gap-3 rounded-xl border border-sky-100 bg-sky-50/50 p-3 md:grid-cols-[1.4fr_1fr_1fr_auto] md:items-end">
              <div className="space-y-1.5">
                <Label htmlFor="invoice-log-search">{ar ? "بحث برقم الفاتورة أو اسم العميل" : "Search invoice number or customer"}</Label>
                <Input id="invoice-log-search" value={invoiceLogSearch} onChange={(event) => setInvoiceLogSearch(event.target.value)} placeholder={ar ? "مثال: POS-0001 أو أحمد" : "e.g. POS-0001 or Ahmed"} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="invoice-log-from">{ar ? "من تاريخ" : "From date"}</Label>
                <Input id="invoice-log-from" type="date" value={invoiceLogFrom} onChange={(event) => setInvoiceLogFrom(event.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="invoice-log-to">{ar ? "إلى تاريخ" : "To date"}</Label>
                <Input id="invoice-log-to" type="date" value={invoiceLogTo} onChange={(event) => setInvoiceLogTo(event.target.value)} />
              </div>
              <Button type="button" variant="outline" onClick={() => { setInvoiceLogSearch(""); setInvoiceLogFrom(""); setInvoiceLogTo(""); }}>
                {ar ? "مسح التصفية" : "Clear filters"}
              </Button>
            </div>
            {!invoiceSendLogs?.length ? (
              <p className="py-6 text-center text-sm text-muted-foreground">{ar ? "لا توجد فواتير مرسلة بعد" : "No invoice sends yet"}</p>
            ) : !filteredInvoiceSendLogs.length ? (
              <p className="py-6 text-center text-sm text-muted-foreground">{ar ? "لا توجد نتائج مطابقة" : "No matching invoices"}</p>
            ) : (
              <div className="max-h-80 space-y-2 overflow-y-auto">
                {filteredInvoiceSendLogs.map((entry) => (
                  <div key={entry.id} className="flex flex-wrap items-center gap-2 rounded-lg border p-2.5 text-sm">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-green-600" />
                    <span className="font-semibold">{entry.invoiceNumber}</span>
                    <span className="text-muted-foreground">{entry.customerName || entry.customerPhone || (ar ? "عميل غير محدد" : "Unknown customer")}</span>
                    <Badge variant="outline" className="text-[10px]">{entry.channel === "direct_link" ? (ar ? "فتح واتساب" : "WhatsApp link") : (ar ? "مشاركة ملف" : "File share")}</Badge>
                    <span className="ms-auto text-[11px] text-muted-foreground" dir="ltr">{new Date(entry.sentAt).toLocaleString(ar ? "ar" : "en", { dateStyle: "medium", timeStyle: "short" })}</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* قوالب رسائل واتساب لمراحل الطلب */}
        <WaTemplatesPanel />

        {/* تأكيد فصل الجلسة */}
        <AlertDialog open={disconnectOpen} onOpenChange={setDisconnectOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{ar ? "فصل جلسة واتساب؟" : "Disconnect WhatsApp?"}</AlertDialogTitle>
              <AlertDialogDescription>
                {ar
                  ? "سيتم تسجيل الخروج ومسح بيانات الجلسة. ستحتاج لمسح رمز QR جديد لإعادة الربط."
                  : "This will log out and clear the session. You'll need to scan a new QR to reconnect."}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{ar ? "إلغاء" : "Cancel"}</AlertDialogCancel>
              <AlertDialogAction
                className="bg-red-600 hover:bg-red-700"
                onClick={() => disconnectMutation.mutate()}
              >
                {disconnectMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : ar ? (
                  "فصل"
                ) : (
                  "Disconnect"
                )}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </AdminLayout>
  );
}

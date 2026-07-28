// صفحة سجل الإشعارات المرسلة + إرسال إشعار جماعي مخصص للعملاء أو المناديب
import AdminLayout from "@/components/AdminLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useLanguage } from "@/contexts/LanguageContext";
import { trpc } from "@/lib/trpc";
import {
  Bell,
  Bike,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  ChevronLeft,
  Globe,
  History,
  Loader2,
  Megaphone,
  Send,
  Timer,
  Trash2,
  Users,
  XCircle,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";

const PAGE_SIZE = 20;

function targetBadge(targetType: string, t: (k: never) => string) {
  const map: Record<string, { key: string; cls: string }> = {
    user: { key: "pushLogTargetUser", cls: "bg-slate-100 text-slate-700 hover:bg-slate-100" },
    all_admins: { key: "pushLogTargetAdmins", cls: "bg-sky-100 text-sky-700 hover:bg-sky-100" },
    all_drivers: { key: "pushLogTargetDrivers", cls: "bg-emerald-100 text-emerald-700 hover:bg-emerald-100" },
    all_customers: { key: "pushLogTargetCustomers", cls: "bg-violet-100 text-violet-700 hover:bg-violet-100" },
    broadcast_all: { key: "pushLogTargetAll", cls: "bg-amber-100 text-amber-700 hover:bg-amber-100" },
  };
  const item = map[targetType] ?? map.user;
  return <Badge className={item.cls}>{t(item.key as never)}</Badge>;
}

export default function AdminPushLogs() {
  const { t, language } = useLanguage();
  const utils = trpc.useUtils();
  const [page, setPage] = useState(1);
  const [audience, setAudience] = useState<"customers" | "drivers" | "all">("customers");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [scheduleMode, setScheduleMode] = useState(false);
  const [scheduleAt, setScheduleAt] = useState("");
  const [schedPage, setSchedPage] = useState(1);

  const { data, isLoading } = trpc.push.adminListPushLogs.useQuery(
    { page, pageSize: PAGE_SIZE },
    { refetchInterval: 30_000 },
  );

  const { data: schedData, isLoading: schedLoading } = trpc.push.adminListScheduled.useQuery(
    { page: schedPage, pageSize: 10 },
    { refetchInterval: 30_000 },
  );

  const broadcastMutation = trpc.push.adminBroadcast.useMutation({
    onSuccess: (res) => {
      toast.success(
        `${t("pushBroadcastSuccess")} — ${t("pushLogSent")}: ${res.sent} / ${t("pushLogFailed")}: ${res.failed}`,
      );
      setTitle("");
      setBody("");
      utils.push.adminListPushLogs.invalidate();
    },
    onError: (err) => {
      toast.error(err.message || t("error"));
    },
  });

  const scheduleMutation = trpc.push.adminScheduleBroadcast.useMutation({
    onSuccess: () => {
      toast.success(t("pushScheduleSuccess"));
      setTitle("");
      setBody("");
      setScheduleAt("");
      utils.push.adminListScheduled.invalidate();
    },
    onError: (err) => {
      toast.error(err.message || t("error"));
    },
  });

  const cancelMutation = trpc.push.adminCancelScheduled.useMutation({
    onSuccess: () => {
      toast.success(t("pushScheduleCanceled"));
      utils.push.adminListScheduled.invalidate();
    },
    onError: (err) => {
      toast.error(err.message || t("error"));
    },
  });

  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE_SIZE));
  const scheduleTime = scheduleAt ? new Date(scheduleAt).getTime() : NaN;
  const scheduleValid = Number.isFinite(scheduleTime) && scheduleTime > Date.now() + 60_000;
  const canSend =
    title.trim().length > 0 &&
    body.trim().length > 0 &&
    !broadcastMutation.isPending &&
    !scheduleMutation.isPending &&
    (!scheduleMode || scheduleValid);

  const handleSubmit = () => {
    if (scheduleMode) {
      scheduleMutation.mutate({
        audience,
        title: title.trim(),
        body: body.trim(),
        scheduledAt: scheduleTime,
      });
    } else {
      broadcastMutation.mutate({ audience, title: title.trim(), body: body.trim() });
    }
  };

  // أدنى قيمة لحقل التاريخ: بعد دقيقتين من الآن بصيغة datetime-local المحلية
  const minScheduleValue = (() => {
    const d = new Date(Date.now() + 2 * 60_000);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  })();

  const ar = language === "ar";
  const audienceOptions = [
    {
      value: "customers" as const,
      icon: Users,
      label: t("pushBroadcastCustomers"),
      desc: ar ? "جميع العملاء المشتركين" : "All subscribed customers",
      activeCls: "border-violet-400 bg-violet-50 text-violet-700 shadow-md shadow-violet-100",
      iconCls: "bg-violet-100 text-violet-600",
    },
    {
      value: "drivers" as const,
      icon: Bike,
      label: t("pushBroadcastDrivers"),
      desc: ar ? "جميع المناديب المشتركين" : "All subscribed drivers",
      activeCls: "border-emerald-400 bg-emerald-50 text-emerald-700 shadow-md shadow-emerald-100",
      iconCls: "bg-emerald-100 text-emerald-600",
    },
    {
      value: "all" as const,
      icon: Globe,
      label: t("pushBroadcastAll"),
      desc: ar ? "العملاء والمناديب معاً" : "Customers and drivers together",
      activeCls: "border-amber-400 bg-amber-50 text-amber-700 shadow-md shadow-amber-100",
      iconCls: "bg-amber-100 text-amber-600",
    },
  ];

  return (
    <AdminLayout>
      <div className="space-y-6">
        {/* بطاقة إرسال إشعار جماعي — تصميم مميز برأس متدرج ومعاينة حية */}
        <Card className="overflow-hidden border-0 shadow-lg">
          <div className="bg-gradient-to-l from-sky-600 via-blue-600 to-indigo-600 px-6 py-5 text-white relative">
            <div className="absolute inset-0 opacity-10" aria-hidden>
              <Megaphone className="absolute -top-4 -start-4 w-28 h-28 rotate-12" />
              <Bell className="absolute bottom-2 end-8 w-16 h-16 -rotate-12" />
            </div>
            <div className="relative flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-white/15 backdrop-blur flex items-center justify-center shrink-0">
                <Megaphone className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-bold text-lg leading-tight">{t("pushBroadcastTitle")}</h2>
                <p className="text-xs text-white/80 mt-0.5">{t("pushBroadcastDesc")}</p>
              </div>
            </div>
          </div>
          <CardContent className="p-6 space-y-5">
            {/* اختيار الجمهور — بطاقات تفاعلية */}
            <div className="space-y-2">
              <Label className="text-xs font-semibold">{t("pushBroadcastAudience")}</Label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {audienceOptions.map((opt) => {
                  const Icon = opt.icon;
                  const active = audience === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setAudience(opt.value)}
                      className={`rounded-xl border-2 p-3.5 text-start transition-all duration-200 active:scale-[0.97] ${
                        active
                          ? opt.activeCls
                          : "border-border bg-card hover:border-muted-foreground/30"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${active ? opt.iconCls : "bg-muted text-muted-foreground"}`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate">{opt.label}</p>
                          <p className="text-[11px] text-muted-foreground truncate">{opt.desc}</p>
                        </div>
                        {active && <CheckCircle2 className="w-4 h-4 ms-auto shrink-0" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid gap-5 lg:grid-cols-2">
              {/* حقول الإدخال */}
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-semibold">{t("pushBroadcastTitleField")}</Label>
                    <span className="text-[10px] text-muted-foreground tabular-nums">{title.length}/100</span>
                  </div>
                  <Input
                    value={title}
                    maxLength={100}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={t("pushBroadcastTitlePlaceholder")}
                  />
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-semibold">{t("pushBroadcastBodyField")}</Label>
                    <span className="text-[10px] text-muted-foreground tabular-nums">{body.length}/500</span>
                  </div>
                  <Textarea
                    value={body}
                    maxLength={500}
                    rows={4}
                    onChange={(e) => setBody(e.target.value)}
                    placeholder={t("pushBroadcastBodyPlaceholder")}
                  />
                </div>
              </div>

              {/* معاينة حية للإشعار */}
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-muted-foreground">
                  {ar ? "معاينة الإشعار" : "Notification preview"}
                </Label>
                <div className="rounded-2xl bg-gradient-to-br from-slate-800 to-slate-900 p-4 h-[calc(100%-1.6rem)] min-h-[150px] flex items-center justify-center">
                  <div className="w-full max-w-sm rounded-xl bg-white/95 backdrop-blur shadow-2xl p-3.5">
                    <div className="flex items-start gap-3">
                      <div className="w-9 h-9 rounded-lg bg-sky-500 flex items-center justify-center shrink-0">
                        <Bell className="w-4 h-4 text-white" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-bold text-slate-900 truncate">
                            {title.trim() || (ar ? "عنوان الإشعار" : "Notification title")}
                          </p>
                          <span className="text-[10px] text-slate-400 shrink-0">{ar ? "الآن" : "now"}</span>
                        </div>
                        <p className="text-xs text-slate-600 mt-0.5 line-clamp-3 whitespace-pre-wrap">
                          {body.trim() || (ar ? "نص الإشعار سيظهر هنا كما سيراه المستلم على جهازه." : "Notification body will appear here as recipients will see it.")}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* الجدولة لوقت لاحق */}
            <div className="rounded-xl border bg-muted/40 p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
                    <CalendarClock className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold">{t("pushScheduleToggle")}</p>
                    <p className="text-[11px] text-muted-foreground">{t("pushScheduleToggleDesc")}</p>
                  </div>
                </div>
                <Switch checked={scheduleMode} onCheckedChange={setScheduleMode} />
              </div>
              {scheduleMode && (
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">{t("pushScheduleAtField")}</Label>
                  <Input
                    type="datetime-local"
                    value={scheduleAt}
                    min={minScheduleValue}
                    onChange={(e) => setScheduleAt(e.target.value)}
                    className="max-w-xs"
                  />
                  {scheduleAt && !scheduleValid && (
                    <p className="text-[11px] text-red-600">{t("pushScheduleInvalidTime")}</p>
                  )}
                  {scheduleValid && (
                    <p className="text-[11px] text-emerald-600">
                      {t("pushScheduleWillSendAt")}{" "}
                      <span dir="ltr">
                        {new Date(scheduleTime).toLocaleString(ar ? "ar" : "en", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                      </span>
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="flex justify-end pt-1">
              <Button
                size="lg"
                className="gap-2 bg-gradient-to-l from-sky-600 to-indigo-600 hover:from-sky-700 hover:to-indigo-700 text-white shadow-lg shadow-sky-200 px-8"
                disabled={!canSend}
                onClick={handleSubmit}
              >
                {broadcastMutation.isPending || scheduleMutation.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : scheduleMode ? (
                  <CalendarClock className="w-4 h-4" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                {scheduleMode ? t("pushScheduleSubmit") : t("pushBroadcastSend")}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* بطاقة الإشعارات المجدولة */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Timer className="w-4 h-4 text-indigo-500" />
              {t("pushScheduledListTitle")}
            </CardTitle>
            <CardDescription className="text-xs mt-1">{t("pushScheduledListDesc")}</CardDescription>
          </CardHeader>
          <CardContent>
            {schedLoading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="w-6 h-6 animate-spin text-indigo-500" />
              </div>
            ) : !schedData || schedData.items.length === 0 ? (
              <div className="text-center py-8 text-sm text-muted-foreground">
                {t("pushScheduledListEmpty")}
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="text-start">{t("pushLogContent")}</TableHead>
                        <TableHead className="text-start">{t("pushLogTarget")}</TableHead>
                        <TableHead className="text-start">{t("pushScheduleAtField")}</TableHead>
                        <TableHead className="text-start">{t("pushScheduledStatus")}</TableHead>
                        <TableHead className="text-start">{t("pushLogResult")}</TableHead>
                        <TableHead className="text-start"></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {schedData.items.map((item) => {
                        const statusMap: Record<string, { label: string; cls: string }> = {
                          pending: { label: t("pushScheduledPending"), cls: "bg-amber-100 text-amber-700 hover:bg-amber-100" },
                          sending: { label: t("pushScheduledSending"), cls: "bg-sky-100 text-sky-700 hover:bg-sky-100" },
                          sent: { label: t("pushScheduledSent"), cls: "bg-emerald-100 text-emerald-700 hover:bg-emerald-100" },
                          canceled: { label: t("pushScheduledCanceledStatus"), cls: "bg-slate-100 text-slate-600 hover:bg-slate-100" },
                          failed: { label: t("pushScheduledFailed"), cls: "bg-red-100 text-red-700 hover:bg-red-100" },
                        };
                        const st = statusMap[item.status] ?? statusMap.pending;
                        const audienceType =
                          item.audience === "customers"
                            ? "all_customers"
                            : item.audience === "drivers"
                              ? "all_drivers"
                              : "broadcast_all";
                        return (
                          <TableRow key={item.id}>
                            <TableCell className="max-w-[280px]">
                              <div className="font-medium text-sm truncate">{item.title}</div>
                              <div className="text-xs text-muted-foreground truncate">{item.body}</div>
                            </TableCell>
                            <TableCell>{targetBadge(audienceType, t as never)}</TableCell>
                            <TableCell className="text-xs whitespace-nowrap" dir="ltr">
                              {new Date(item.scheduledAt).toLocaleString(ar ? "ar" : "en", {
                                dateStyle: "medium",
                                timeStyle: "short",
                              })}
                            </TableCell>
                            <TableCell>
                              <Badge className={st.cls}>{st.label}</Badge>
                            </TableCell>
                            <TableCell>
                              {item.status === "sent" ? (
                                <div className="flex items-center gap-2 text-xs whitespace-nowrap">
                                  <span className="flex items-center gap-1 text-emerald-600">
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    {item.successCount}
                                  </span>
                                  <span className={`flex items-center gap-1 ${item.failedCount > 0 ? "text-red-600" : "text-muted-foreground"}`}>
                                    <XCircle className="w-3.5 h-3.5" />
                                    {item.failedCount}
                                  </span>
                                </div>
                              ) : item.status === "failed" && item.errorMessage ? (
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <span className="text-xs text-red-600 cursor-default">!</span>
                                  </TooltipTrigger>
                                  <TooltipContent className="max-w-[260px] text-xs">{item.errorMessage}</TooltipContent>
                                </Tooltip>
                              ) : (
                                <span className="text-xs text-muted-foreground">—</span>
                              )}
                            </TableCell>
                            <TableCell>
                              {item.status === "pending" && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="text-red-600 hover:text-red-700 hover:bg-red-50 gap-1.5"
                                  disabled={cancelMutation.isPending}
                                  onClick={() => cancelMutation.mutate({ id: item.id })}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  {t("pushScheduleCancel")}
                                </Button>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
                {Math.ceil((schedData.total ?? 0) / 10) > 1 && (
                  <div className="flex items-center justify-center gap-3 mt-4">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={schedPage <= 1}
                      onClick={() => setSchedPage((p) => Math.max(1, p - 1))}
                    >
                      {ar ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
                    </Button>
                    <span className="text-xs text-muted-foreground">
                      {schedPage} / {Math.ceil((schedData.total ?? 0) / 10)}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={schedPage >= Math.ceil((schedData.total ?? 0) / 10)}
                      onClick={() => setSchedPage((p) => p + 1)}
                    >
                      {ar ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                    </Button>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>

        {/* بطاقة سجل الإشعارات */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <History className="w-4 h-4 text-sky-500" />
              {t("pushLogsTitle")}
            </CardTitle>
            <CardDescription className="text-xs mt-1">{t("pushLogsDesc")}</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="flex items-center justify-center py-10">
                <Loader2 className="w-6 h-6 animate-spin text-sky-500" />
              </div>
            ) : !data || data.logs.length === 0 ? (
              <div className="text-center py-10 text-sm text-muted-foreground">
                {t("pushLogsEmpty")}
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="text-start">{t("pushLogContent")}</TableHead>
                        <TableHead className="text-start">{t("pushLogTarget")}</TableHead>
                        <TableHead className="text-start">{t("pushLogRecipients")}</TableHead>
                        <TableHead className="text-start">{t("pushLogResult")}</TableHead>
                        <TableHead className="text-start">{t("pushLogDate")}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.logs.map((log) => {
                        const names = log.recipients.map((r) => r.name);
                        const shown = names.slice(0, 3).join(language === "ar" ? "، " : ", ");
                        const extra = names.length - 3;
                        return (
                          <TableRow key={log.id}>
                            <TableCell className="max-w-[280px]">
                              <div className="font-medium text-sm truncate">{log.title}</div>
                              <div className="text-xs text-muted-foreground truncate">{log.body}</div>
                            </TableCell>
                            <TableCell>{targetBadge(log.targetType, t as never)}</TableCell>
                            <TableCell className="max-w-[220px]">
                              {names.length === 0 ? (
                                <span className="text-xs text-muted-foreground">—</span>
                              ) : (
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <span className="text-xs cursor-default">
                                      {shown}
                                      {extra > 0 && (
                                        <span className="text-muted-foreground"> +{extra}</span>
                                      )}
                                    </span>
                                  </TooltipTrigger>
                                  <TooltipContent className="max-w-[260px] text-xs">
                                    {names.join(language === "ar" ? "، " : ", ")}
                                    {log.recipientCount > names.length &&
                                      ` (+${log.recipientCount - names.length})`}
                                  </TooltipContent>
                                </Tooltip>
                              )}
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center gap-2 text-xs whitespace-nowrap">
                                <span className="flex items-center gap-1 text-emerald-600">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  {log.sentCount}
                                </span>
                                <span
                                  className={`flex items-center gap-1 ${log.failedCount > 0 ? "text-red-600" : "text-muted-foreground"}`}
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  {log.failedCount}
                                </span>
                              </div>
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground whitespace-nowrap" dir="ltr">
                              {log.createdAt
                                ? new Date(log.createdAt).toLocaleString(
                                    language === "ar" ? "ar" : "en",
                                    { dateStyle: "medium", timeStyle: "short" },
                                  )
                                : "—"}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
                {totalPages > 1 && (
                  <div className="flex items-center justify-center gap-3 mt-4">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      {language === "ar" ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
                    </Button>
                    <span className="text-xs text-muted-foreground">
                      {page} / {totalPages}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={page >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    >
                      {language === "ar" ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                    </Button>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </AdminLayout>
  );
}

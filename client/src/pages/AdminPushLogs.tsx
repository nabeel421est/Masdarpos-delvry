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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { CheckCircle2, ChevronRight, ChevronLeft, History, Loader2, Megaphone, Send, XCircle } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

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

  const { data, isLoading } = trpc.push.adminListPushLogs.useQuery(
    { page, pageSize: PAGE_SIZE },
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

  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE_SIZE));
  const canSend = title.trim().length > 0 && body.trim().length > 0 && !broadcastMutation.isPending;

  return (
    <AdminLayout>
      <div className="space-y-6">
        {/* بطاقة إرسال إشعار جماعي */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Megaphone className="w-4 h-4 text-sky-500" />
              {t("pushBroadcastTitle")}
            </CardTitle>
            <CardDescription className="text-xs mt-1">{t("pushBroadcastDesc")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs">{t("pushBroadcastAudience")}</Label>
                <Select value={audience} onValueChange={(v) => setAudience(v as typeof audience)}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="customers">{t("pushBroadcastCustomers")}</SelectItem>
                    <SelectItem value="drivers">{t("pushBroadcastDrivers")}</SelectItem>
                    <SelectItem value="all">{t("pushBroadcastAll")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">{t("pushBroadcastTitleField")}</Label>
                <Input
                  value={title}
                  maxLength={100}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={t("pushBroadcastTitlePlaceholder")}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">{t("pushBroadcastBodyField")}</Label>
              <Textarea
                value={body}
                maxLength={500}
                rows={3}
                onChange={(e) => setBody(e.target.value)}
                placeholder={t("pushBroadcastBodyPlaceholder")}
              />
            </div>
            <div className="flex justify-end">
              <Button className="gap-2" disabled={!canSend} onClick={() => broadcastMutation.mutate({ audience, title: title.trim(), body: body.trim() })}>
                {broadcastMutation.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                {t("pushBroadcastSend")}
              </Button>
            </div>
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

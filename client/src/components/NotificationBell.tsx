import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useLanguage } from "@/contexts/LanguageContext";
import { trpc } from "@/lib/trpc";
import { playNewOrderTone } from "@/lib/newOrderSound";
import { Bell, BellRing, Check, ClipboardCheck, Package, Volume2, VolumeX } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import { toast } from "sonner";

// صوت الإشعارات: نغمة "طلب جديد" المرفوعة من المالك (fallback داخل playNewOrderTone)
function playNotificationSound() {
  playNewOrderTone();
}

function getSoundPref(): boolean {
  try {
    return localStorage.getItem("notification_sound") !== "off";
  } catch {
    return true;
  }
}

// تنسيق الوقت النسبي
function useRelativeTime() {
  const { t } = useLanguage();
  return useCallback(
    (date: Date | string) => {
      const d = typeof date === "string" ? new Date(date) : date;
      const diffMs = Date.now() - d.getTime();
      const mins = Math.floor(diffMs / 60000);
      if (mins < 1) return t("justNow");
      if (mins < 60) return t("minutesAgo", { n: mins });
      const hours = Math.floor(mins / 60);
      if (hours < 24) return t("hoursAgo", { n: hours });
      return t("daysAgo", { n: Math.floor(hours / 24) });
    },
    [t]
  );
}

export function NotificationBell() {
  const { t, dir } = useLanguage();
  const relTime = useRelativeTime();
  const utils = trpc.useUtils();
  const [soundEnabled, setSoundEnabled] = useState(getSoundPref);
  const lastSeenIdRef = useRef<number | null>(null);
  const isFirstLoadRef = useRef(true);

  // جلب الإشعارات كل 10 ثوانٍ
  const { data: notifications } = trpc.notifications.listAdmin.useQuery(undefined, {
    refetchInterval: 10000,
    refetchIntervalInBackground: true,
  });

  // عدد الطلبات المعلّقة بانتظار الموافقة (شارة كهرمانية على الجرس)
  const { data: pendingApprovals } = trpc.orders.pendingApprovalsCount.useQuery(undefined, {
    refetchInterval: 15000,
    refetchIntervalInBackground: true,
  });
  const pendingCount = pendingApprovals?.count ?? 0;

  const markReadMutation = trpc.notifications.markRead.useMutation({
    onSuccess: () => utils.notifications.listAdmin.invalidate(),
  });

  const unread = (notifications ?? []).filter((n) => !n.isRead);

  // رصد الإشعارات الجديدة: toast + صوت
  useEffect(() => {
    if (!notifications || notifications.length === 0) return;
    const newestId = Math.max(...notifications.map((n) => n.id));

    if (isFirstLoadRef.current) {
      // أول تحميل: لا تنبيه، فقط حفظ المرجع
      isFirstLoadRef.current = false;
      lastSeenIdRef.current = newestId;
      return;
    }

    if (lastSeenIdRef.current !== null && newestId > lastSeenIdRef.current) {
      // إشعارات جديدة وصلت
      const newOnes = notifications.filter((n) => n.id > (lastSeenIdRef.current ?? 0));
      for (const n of newOnes.slice(0, 3)) {
        toast.info(n.title, {
          description: n.body,
          duration: 6000,
          icon: <Package className="h-5 w-5" />,
        });
      }
      if (getSoundPref()) playNotificationSound();
      lastSeenIdRef.current = newestId;
    }
  }, [notifications]);

  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    try {
      localStorage.setItem("notification_sound", next ? "on" : "off");
    } catch {}
    if (next) playNotificationSound();
  };

  const markAllRead = () => {
    for (const n of unread) {
      markReadMutation.mutate({ id: n.id });
    }
  };

  return (
    <DropdownMenu dir={dir}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="relative min-h-10 min-w-10" aria-label={`${t("notifications")}${unread.length ? ` (${unread.length})` : ""}`}>
          {unread.length > 0 || pendingCount > 0 ? (
            <BellRing className="h-5 w-5 text-indigo-600 animate-pulse" />
          ) : (
            <Bell className="h-5 w-5" />
          )}
          {unread.length > 0 ? (
            <span className="absolute -top-0.5 -end-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
              {unread.length > 99 ? "99+" : unread.length}
            </span>
          ) : pendingCount > 0 ? (
            <span
              className="absolute -top-0.5 -end-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-white"
              title={t("pendingApprovalsBadge")}
            >
              {pendingCount > 99 ? "99+" : pendingCount}
            </span>
          ) : null}
          {unread.length > 0 && pendingCount > 0 && (
            <span className="absolute -bottom-0.5 -start-0.5 h-2.5 w-2.5 rounded-full bg-amber-500 ring-2 ring-white" />
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[calc(100vw-1rem)] max-w-80 p-0">
        {/* رأس القائمة */}
        <div className="flex items-center justify-between border-b px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-sm">{t("notifications")}</span>
            {unread.length > 0 && (
              <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                {unread.length} {t("unreadNotifications")}
              </span>
            )}
          </div>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={toggleSound}
              title={soundEnabled ? t("soundOn") : t("soundOff")}
              aria-label={soundEnabled ? t("soundOn") : t("soundOff")}
          >
            {soundEnabled ? (
              <Volume2 className="h-4 w-4 text-indigo-600" />
            ) : (
              <VolumeX className="h-4 w-4 text-muted-foreground" />
            )}
          </Button>
        </div>

        {/* تنبيه الطلبات المعلّقة بانتظار الموافقة */}
        {pendingCount > 0 && (
          <Link href="/delivery-payments">
            <div className="flex cursor-pointer items-center gap-3 border-b bg-amber-50 px-4 py-3 transition-colors hover:bg-amber-100">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                <ClipboardCheck className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-amber-900">{t("pendingApprovalsBadge")}</p>
                <p className="text-xs text-amber-700">
                  {pendingCount} {t("pendingApprovalsCountSuffix")}
                </p>
              </div>
              <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-amber-500 px-1.5 text-[11px] font-bold text-white">
                {pendingCount > 99 ? "99+" : pendingCount}
              </span>
            </div>
          </Link>
        )}

        {/* قائمة الإشعارات */}
        <ScrollArea className="ui-list-content max-h-80">
          {!notifications || notifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-10 text-muted-foreground">
              <Bell className="h-8 w-8 opacity-30" />
              <p className="text-sm">{t("noNotifications")}</p>
            </div>
          ) : (
            <div className="divide-y">
              {notifications.slice(0, 20).map((n) => (
                <button
                  key={n.id}
                  className={`flex w-full items-start gap-3 px-4 py-3 text-start transition-colors hover:bg-indigo-50 ${
                    !n.isRead ? "bg-indigo-50/60" : ""
                  }`}
                  onClick={() => {
                    if (!n.isRead) markReadMutation.mutate({ id: n.id });
                  }}
                >
                  <div
                    className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                      !n.isRead ? "bg-indigo-100 text-indigo-600" : "bg-muted text-muted-foreground"
                    }`}
                  >
                    <Package className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className={`text-sm ${!n.isRead ? "font-semibold" : "font-medium"}`}>
                      {n.title}
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{n.body}</p>
                    <p className="mt-1 text-[11px] text-muted-foreground/70">
                      {relTime(n.createdAt)}
                    </p>
                  </div>
                  {!n.isRead && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-indigo-500" />}
                </button>
              ))}
            </div>
          )}
        </ScrollArea>

        {/* تذييل القائمة */}
        {unread.length > 0 && (
          <div className="border-t p-2">
            <Button
              variant="ghost"
              size="sm"
              className="w-full text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50"
              onClick={markAllRead}
              disabled={markReadMutation.isPending}
            >
              <Check className="h-4 w-4 me-2" />
              {t("markAllRead")}
            </Button>
          </div>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// مفتاح تفعيل إشعارات الشاشة الرئيسية (Web Push) — يُستخدم في لوحة الإدارة وبوابة المندوب
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { usePushNotifications } from "@/hooks/usePushNotifications";
import { useLanguage } from "@/contexts/LanguageContext";
import { Bell, BellOff, BellRing, Loader2 } from "lucide-react";
import { toast } from "sonner";

export function PushToggle({
  role,
  token,
  enabled = true,
  compact = false,
  asSwitch = false,
}: {
  role: "admin" | "driver" | "customer";
  token?: string | null;
  enabled?: boolean;
  compact?: boolean;
  /** مفتاح تشغيل وإيقاف بدل الزر */
  asSwitch?: boolean;
}) {
  const { t } = useLanguage();
  const { status, enable, disable, supported } = usePushNotifications(role, token, enabled);

  if (!supported || !enabled) return null;

  const handleClick = async () => {
    if (status === "on") {
      await disable();
      toast.info(t("pushDisabled"));
    } else if (status === "denied") {
      toast.error(t("pushPermissionDenied"));
    } else {
      const ok = await enable();
      if (ok) toast.success(t("pushEnabled"));
      else if (getPermission() === "denied") toast.error(t("pushPermissionDenied"));
      else toast.error(t("pushEnableFailed"));
    }
  };

  function getPermission() {
    try {
      return Notification.permission;
    } catch {
      return "default";
    }
  }

  if (asSwitch) {
    return (
      <Switch
        checked={status === "on"}
        disabled={status === "loading"}
        onCheckedChange={handleClick}
        aria-label={status === "on" ? t("pushToggleOnTitle") : t("pushToggleOffTitle")}
      />
    );
  }

  const icon =
    status === "loading" ? (
      <Loader2 className="h-4 w-4 animate-spin" />
    ) : status === "on" ? (
      <BellRing className="h-4 w-4 text-emerald-600" />
    ) : status === "denied" ? (
      <BellOff className="h-4 w-4 text-red-500" />
    ) : (
      <Bell className="h-4 w-4" />
    );

  if (compact) {
    return (
      <Button
        variant="outline"
        size="icon"
        onClick={handleClick}
        title={status === "on" ? t("pushToggleOnTitle") : t("pushToggleOffTitle")}
        className="relative"
      >
        {icon}
      </Button>
    );
  }

  return (
    <Button variant="outline" size="sm" onClick={handleClick} className="gap-2">
      {icon}
      <span>{status === "on" ? t("pushToggleOnTitle") : t("pushToggleOffTitle")}</span>
    </Button>
  );
}

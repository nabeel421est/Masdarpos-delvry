// بطاقة تفضيلات الإشعارات — اختيار أنواع الأحداث التي يرغب المستخدم بتلقي إشعارات push لها
// تعمل لدور الإدارة (جلسة كوكي) ودور المندوب/المشرف (token)
import { useEffect, useState } from "react";
import { trpc } from "@/lib/trpc";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "sonner";
import { Package, MessageSquare, ClipboardList, Bell } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";

type Prefs = { order: boolean; message: boolean; instruction: boolean; general: boolean };

const DEFAULT_PREFS: Prefs = { order: true, message: true, instruction: true, general: true };

export function NotificationPrefsCard({
  role,
  token,
}: {
  role: "admin" | "driver";
  token?: string;
}) {
  const { t } = useLanguage();
  const utils = trpc.useUtils();
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);

  const adminQuery = trpc.push.adminGetPreferences.useQuery(undefined, {
    enabled: role === "admin",
  });
  const driverQuery = trpc.push.driverGetPreferences.useQuery(
    { token: token ?? "" },
    { enabled: role === "driver" && !!token },
  );
  const query = role === "admin" ? adminQuery : driverQuery;

  useEffect(() => {
    if (query.data) setPrefs(query.data);
  }, [query.data]);

  const adminSet = trpc.push.adminSetPreferences.useMutation({
    onSuccess: () => {
      utils.push.adminGetPreferences.invalidate();
      toast.success(t("notifPrefsSaved"));
    },
    onError: () => toast.error(t("notifPrefsSaveFailed")),
  });
  const driverSet = trpc.push.driverSetPreferences.useMutation({
    onSuccess: () => {
      utils.push.driverGetPreferences.invalidate();
      toast.success(t("notifPrefsSaved"));
    },
    onError: () => toast.error(t("notifPrefsSaveFailed")),
  });

  const toggle = (key: keyof Prefs, value: boolean) => {
    const next = { ...prefs, [key]: value };
    setPrefs(next); // تحديث تفاؤلي فوري
    if (role === "admin") {
      adminSet.mutate(next);
    } else if (token) {
      driverSet.mutate({ token, ...next });
    }
  };

  const items: { key: keyof Prefs; icon: typeof Package; label: string; desc: string }[] = [
    { key: "order", icon: Package, label: t("notifPrefOrder"), desc: t("notifPrefOrderDesc") },
    { key: "message", icon: MessageSquare, label: t("notifPrefMessage"), desc: t("notifPrefMessageDesc") },
    { key: "instruction", icon: ClipboardList, label: t("notifPrefInstruction"), desc: t("notifPrefInstructionDesc") },
    { key: "general", icon: Bell, label: t("notifPrefGeneral"), desc: t("notifPrefGeneralDesc") },
  ];

  if (query.isLoading) {
    return (
      <div className="flex items-center justify-center py-6">
        <Spinner className="size-5" />
      </div>
    );
  }

  return (
    <div className="space-y-1">
      <p className="text-sm font-medium">{t("notifPrefsTitle")}</p>
      <p className="text-xs text-muted-foreground mb-3">{t("notifPrefsDesc")}</p>
      <div className="space-y-3">
        {items.map(({ key, icon: Icon, label, desc }) => (
          <div key={key} className="flex items-center justify-between gap-3 rounded-lg border p-3">
            <div className="flex items-center gap-3 min-w-0">
              <Icon className="size-4 shrink-0 text-primary" />
              <div className="min-w-0">
                <Label className="text-sm">{label}</Label>
                <p className="text-xs text-muted-foreground truncate">{desc}</p>
              </div>
            </div>
            <Switch
              checked={prefs[key]}
              onCheckedChange={(v) => toggle(key, v)}
              aria-label={label}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

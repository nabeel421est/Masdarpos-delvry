// زر إرسال إشعار تجريبي للتحقق من عمل الإشعارات على جهاز المستخدم فوراً
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/contexts/LanguageContext";
import { trpc } from "@/lib/trpc";
import { Loader2, Send } from "lucide-react";
import { toast } from "sonner";

export function PushTestButton({
  role,
  token,
  compact = false,
}: {
  role: "admin" | "driver" | "customer";
  token?: string | null;
  compact?: boolean;
}) {
  const { t } = useLanguage();
  const adminTest = trpc.push.adminSendTest.useMutation({
    onSuccess: (r) => toast.success(t("pushTestSent").replace("{n}", String(r.devices))),
    onError: () => toast.error(t("pushTestNoDevices")),
  });
  const driverTest = trpc.push.driverSendTest.useMutation({
    onSuccess: (r) => toast.success(t("pushTestSent").replace("{n}", String(r.devices))),
    onError: () => toast.error(t("pushTestNoDevices")),
  });
  const customerTest = trpc.push.customerSendTest.useMutation({
    onSuccess: (r) => toast.success(t("pushTestSent").replace("{n}", String(r.devices))),
    onError: () => toast.error(t("pushTestNoDevices")),
  });
  const pending = adminTest.isPending || driverTest.isPending || customerTest.isPending;
  const handleClick = () => {
    if (role === "admin") adminTest.mutate();
    else if (role === "customer" && token) customerTest.mutate({ token });
    else if (token) driverTest.mutate({ token });
  };
  if (compact) {
    return (
      <Button
        variant="outline"
        size="icon"
        onClick={handleClick}
        disabled={pending}
        title={t("pushTestButton")}
      >
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
      </Button>
    );
  }
  return (
    <Button variant="outline" size="sm" onClick={handleClick} disabled={pending} className="gap-2">
      {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
      <span>{t("pushTestButton")}</span>
    </Button>
  );
}

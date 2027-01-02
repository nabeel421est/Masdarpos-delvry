// صفحة إدارة أجهزة إشعارات Web Push: عرض جميع الأجهزة المشتركة مع إمكانية إلغاء اشتراك أي جهاز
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useLanguage } from "@/contexts/LanguageContext";
import { trpc } from "@/lib/trpc";
import { Apple, Laptop, Loader2, Monitor, Smartphone, Trash2 } from "lucide-react";
import { toast } from "sonner";

// استنتاج نوع الجهاز/النظام من user agent المتصفح
function detectDevice(ua: string | null | undefined): {
  key: string;
  labelAr: string;
  labelEn: string;
  icon: "apple" | "android" | "huawei" | "windows" | "mac" | "linux" | "unknown";
} {
  const s = (ua || "").toLowerCase();
  if (!s) return { key: "unknown", labelAr: "غير معروف", labelEn: "Unknown", icon: "unknown" };
  if (/huawei|honor|harmonyos|hmscore/.test(s))
    return { key: "huawei", labelAr: "هواوي", labelEn: "Huawei", icon: "huawei" };
  if (/iphone/.test(s)) return { key: "iphone", labelAr: "آيفون", labelEn: "iPhone", icon: "apple" };
  if (/ipad/.test(s)) return { key: "ipad", labelAr: "آيباد", labelEn: "iPad", icon: "apple" };
  if (/android/.test(s)) return { key: "android", labelAr: "أندرويد", labelEn: "Android", icon: "android" };
  if (/macintosh|mac os x/.test(s)) return { key: "mac", labelAr: "ماك", labelEn: "Mac", icon: "mac" };
  if (/windows/.test(s)) return { key: "windows", labelAr: "ويندوز", labelEn: "Windows", icon: "windows" };
  if (/linux/.test(s)) return { key: "linux", labelAr: "لينكس", labelEn: "Linux", icon: "linux" };
  return { key: "unknown", labelAr: "غير معروف", labelEn: "Unknown", icon: "unknown" };
}

// أيقونة أندرويد الرسمية (غير متوفرة في lucide) — SVG مضمّن
function AndroidIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden>
      <path d="M17.6 9.48l1.84-3.18c.16-.31.04-.69-.26-.85-.29-.15-.65-.06-.83.22l-1.88 3.24a11.46 11.46 0 0 0-8.94 0L5.65 5.67c-.19-.29-.58-.38-.87-.2-.28.18-.37.54-.22.83L6.4 9.48A10.81 10.81 0 0 0 1 18h22a10.81 10.81 0 0 0-5.4-8.52zM7 15.25a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5zm10 0a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5z" />
    </svg>
  );
}

// أيقونة هواوي — زهرة مبسطة (SVG مضمّن)
function HuaweiIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden>
      <path d="M12 2c1.8 2.4 2.8 5.2 2.8 8.2 0 .6 0 1.2-.1 1.8h-5.4c-.1-.6-.1-1.2-.1-1.8C9.2 7.2 10.2 4.4 12 2zM4.5 5.5c2.6 1 4.8 2.9 6.2 5.3.3.5.5 1 .7 1.5L6.2 13c-.4-.4-.8-.9-1.1-1.4-1.2-2-1.4-4.2-.6-6.1zm15 0c.8 1.9.6 4.1-.6 6.1-.3.5-.7 1-1.1 1.4l-5.2-.7c.2-.5.4-1 .7-1.5 1.4-2.4 3.6-4.3 6.2-5.3zM3 14.6l5.6.8c-.1.5-.3 1-.5 1.5-.9 2-2.5 3.5-4.5 4.3-.9-2-1-4.3-.6-6.6zm18 0c.4 2.3.3 4.6-.6 6.6-2-.8-3.6-2.3-4.5-4.3-.2-.5-.4-1-.5-1.5l5.6-.8zM12 15.5c.8 0 1.6.1 2.4.2-.3 2.4-1.1 4.6-2.4 6.3-1.3-1.7-2.1-3.9-2.4-6.3.8-.1 1.6-.2 2.4-.2z" />
    </svg>
  );
}

function DeviceBadge({ ua, ar }: { ua: string | null | undefined; ar: boolean }) {
  const d = detectDevice(ua);
  const label = ar ? d.labelAr : d.labelEn;
  const cls: Record<string, string> = {
    apple: "bg-slate-100 text-slate-800",
    android: "bg-green-100 text-green-700",
    huawei: "bg-red-100 text-red-700",
    windows: "bg-blue-100 text-blue-700",
    mac: "bg-slate-100 text-slate-800",
    linux: "bg-orange-100 text-orange-700",
    unknown: "bg-muted text-muted-foreground",
  };
  const icon =
    d.icon === "apple" || d.icon === "mac" ? (
      <Apple className="w-3.5 h-3.5" />
    ) : d.icon === "android" ? (
      <AndroidIcon className="w-3.5 h-3.5" />
    ) : d.icon === "huawei" ? (
      <HuaweiIcon className="w-3.5 h-3.5" />
    ) : d.icon === "windows" ? (
      <Monitor className="w-3.5 h-3.5" />
    ) : d.icon === "linux" ? (
      <Laptop className="w-3.5 h-3.5" />
    ) : (
      <Smartphone className="w-3.5 h-3.5" />
    );
  return (
    <Badge className={`gap-1.5 font-normal hover:${cls[d.icon]} ${cls[d.icon]}`}>
      {icon}
      {label}
    </Badge>
  );
}

function roleBadge(role: "admin" | "supervisor" | "driver" | "customer", t: (k: never) => string) {
  if (role === "admin")
    return <Badge className="bg-sky-100 text-sky-700 hover:bg-sky-100">{t("pushRoleAdmin" as never)}</Badge>;
  if (role === "supervisor")
    return (
      <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100">
        {t("pushRoleSupervisor" as never)}
      </Badge>
    );
  if (role === "customer")
    return (
      <Badge className="bg-violet-100 text-violet-700 hover:bg-violet-100">
        {t("pushRoleCustomer" as never)}
      </Badge>
    );
  return (
    <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100">
      {t("pushRoleDriver" as never)}
    </Badge>
  );
}

export default function AdminPushDevices() {
  const { t, language } = useLanguage();
  const utils = trpc.useUtils();
  const { data: devices, isLoading } = trpc.push.adminListSubscriptions.useQuery(undefined, {
    refetchInterval: 30_000,
  });
  const removeMutation = trpc.push.adminRemoveSubscription.useMutation({
    onSuccess: () => {
      toast.success(t("pushDeviceRemoved"));
      utils.push.adminListSubscriptions.invalidate();
    },
    onError: () => toast.error(t("error")),
  });

  return (
    <AdminLayout>
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Smartphone className="w-4 h-4 text-sky-500" />
              {t("pushDevicesTitle")}
            </CardTitle>
            <CardDescription className="text-xs mt-1">{t("pushDevicesDesc")}</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="flex items-center justify-center py-10">
                <Loader2 className="w-6 h-6 animate-spin text-sky-500" />
              </div>
            ) : !devices || devices.length === 0 ? (
              <div className="text-center py-10 text-sm text-muted-foreground">
                {t("pushDevicesEmpty")}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-start">{t("pushDeviceOwner")}</TableHead>
                      <TableHead className="text-start">{t("pushDeviceRole")}</TableHead>
                      <TableHead className="text-start">{language === "ar" ? "نوع الجهاز" : "Device"}</TableHead>
                      <TableHead className="text-start">{t("pushDeviceRegisteredAt")}</TableHead>
                      <TableHead className="text-start">{language === "ar" ? "آخر إشعار ظهر على الجهاز" : "Last shown on device"}</TableHead>
                      <TableHead className="text-start">{t("actions")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {devices.map((d) => (
                      <TableRow key={d.id}>
                        <TableCell className="font-medium">{d.ownerName}</TableCell>
                        <TableCell>{roleBadge(d.ownerRole, t as never)}</TableCell>
                        <TableCell>
                          <DeviceBadge ua={d.userAgent} ar={language === "ar"} />
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground" dir="ltr">
                          {d.createdAt
                            ? new Date(d.createdAt).toLocaleString(language === "ar" ? "ar" : "en", {
                                dateStyle: "medium",
                                timeStyle: "short",
                              })
                            : "—"}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground" dir="ltr">
                          {d.lastShownAt
                            ? new Date(d.lastShownAt).toLocaleString(language === "ar" ? "ar" : "en", { dateStyle: "medium", timeStyle: "short" })
                            : "—"}
                        </TableCell>
                        <TableCell>
                          <Button
                            variant="outline"
                            size="sm"
                            className="gap-1.5 text-red-600 hover:text-red-700 hover:bg-red-50"
                            disabled={removeMutation.isPending}
                            onClick={() => removeMutation.mutate({ endpoint: d.endpoint })}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            {t("pushDeviceRemove")}
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </AdminLayout>
  );
}

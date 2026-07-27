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
import { Loader2, Smartphone, Trash2 } from "lucide-react";
import { toast } from "sonner";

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
                      <TableHead className="text-start">{t("pushDeviceRegisteredAt")}</TableHead>
                      <TableHead className="text-start">{t("actions")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {devices.map((d) => (
                      <TableRow key={d.id}>
                        <TableCell className="font-medium">{d.ownerName}</TableCell>
                        <TableCell>{roleBadge(d.ownerRole, t as never)}</TableCell>
                        <TableCell className="text-xs text-muted-foreground" dir="ltr">
                          {d.createdAt
                            ? new Date(d.createdAt).toLocaleString(language === "ar" ? "ar" : "en", {
                                dateStyle: "medium",
                                timeStyle: "short",
                              })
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

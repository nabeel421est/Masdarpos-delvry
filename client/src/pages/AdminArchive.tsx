import { useAdminAuth } from "@/hooks/useAdminAuth";
import AdminLayout from "@/components/AdminLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { trpc } from "@/lib/trpc";
import { Archive, Download, FilterX, Loader2, Timer, Truck } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";
import { useLanguage } from "@/contexts/LanguageContext";
import type { TranslationKey } from "@/i18n/translations";

const statusMap: Record<string, { labelKey: TranslationKey; color: string }> = {
  new: { labelKey: "statusNew", color: "bg-blue-100 text-blue-700 border-blue-200" },
  accepted: { labelKey: "statusAccepted", color: "bg-yellow-100 text-yellow-700 border-yellow-200" },
  in_delivery: { labelKey: "statusInDelivery", color: "bg-orange-100 text-orange-700 border-orange-200" },
  delivered: { labelKey: "statusDelivered", color: "bg-green-100 text-green-700 border-green-200" },
  cancelled: { labelKey: "statusCancelled", color: "bg-red-100 text-red-700 border-red-200" },
};

const paymentKeyMap: Record<string, TranslationKey> = {
  deferred: "payDeferred",
  card: "payCard",
  benefit: "payBenefit",
  cash: "payCash",
};

// مؤقت حي: يعيد نصاً بصيغة "ساعة:دقيقة:ثانية" منذ وقت معين ويتحدث كل ثانية عبر now الخارجي
function formatElapsed(sinceMs: number, nowMs: number) {
  const diff = Math.max(0, nowMs - sinceMs);
  const totalSec = Math.floor(diff / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

function ActiveOrdersTab() {
  const { t, language } = useLanguage();
  const [driverFilter, setDriverFilter] = useState<string>("all");
  const { data: drivers } = trpc.drivers.list.useQuery();
  const queryInput = useMemo(
    () => ({ driverId: driverFilter !== "all" ? Number(driverFilter) : undefined }),
    [driverFilter]
  );
  const { data: activeOrders, isLoading } = trpc.orders.activeOrdersReport.useQuery(queryInput, {
    refetchInterval: 15000,
  });
  // مؤقت حي يتحدث كل ثانية
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="pt-4">
          <div className="flex items-end justify-between flex-wrap gap-3">
            <div className="space-y-1 w-full sm:w-64">
              <Label className="text-xs">{t("driver")}</Label>
              <Select value={driverFilter} onValueChange={setDriverFilter}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("allDrivers")}</SelectItem>
                  {(drivers ?? []).map((d) => (
                    <SelectItem key={d.id} value={String(d.id)}>
                      {d.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <p className="text-sm text-muted-foreground">
              {t("resultsCount")}: <span className="font-bold text-foreground">{activeOrders?.length ?? 0}</span>
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <Timer className="w-4 h-4 text-primary" />
            {t("activeOrdersReportTitle")}
          </CardTitle>
          <p className="text-xs text-muted-foreground">{t("activeOrdersReportDesc")}</p>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">
              {[...Array(4)].map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : !activeOrders || activeOrders.length === 0 ? (
            <div className="py-12 text-center text-muted-foreground">
              <Truck className="w-10 h-10 mx-auto mb-3 opacity-40" />
              <p className="text-sm">{t("noActiveOrders")}</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-muted-foreground text-xs">
                    <th className="py-2 px-2 text-start font-medium">{t("orderNumber")}</th>
                    <th className="py-2 px-2 text-start font-medium">{t("customer")}</th>
                    <th className="py-2 px-2 text-start font-medium">{t("driver")}</th>
                    <th className="py-2 px-2 text-start font-medium">{t("status")}</th>
                    <th className="py-2 px-2 text-start font-medium">{t("orderDate")}</th>
                    <th className="py-2 px-2 text-start font-medium">{t("sinceAccepted")}</th>
                  </tr>
                </thead>
                <tbody>
                  {activeOrders.map((o) => {
                    const acceptedMs = o.acceptedAt ? new Date(o.acceptedAt).getTime() : null;
                    return (
                      <tr key={o.id} className="border-b last:border-0 hover:bg-muted/40">
                        <td className="py-2 px-2 font-medium text-primary whitespace-nowrap">{o.orderNumber}</td>
                        <td className="py-2 px-2">{o.customerName ?? "-"}</td>
                        <td className="py-2 px-2">{o.driverName ?? "-"}</td>
                        <td className="py-2 px-2">
                          <Badge variant="outline" className={statusMap[o.status]?.color ?? ""}>
                            {t(statusMap[o.status]?.labelKey ?? "status")}
                          </Badge>
                        </td>
                        <td className="py-2 px-2 text-xs whitespace-nowrap">
                          {o.createdAt ? new Date(o.createdAt).toLocaleString(language === "ar" ? "ar-EG" : "en-US") : "-"}
                        </td>
                        <td className="py-2 px-2">
                          {acceptedMs ? (
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 font-mono font-medium text-xs" dir="ltr">
                              <Timer className="w-3.5 h-3.5" />
                              {formatElapsed(acceptedMs, now)}
                            </span>
                          ) : (
                            "-"
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function AdminArchive() {
  const { isAuthenticated, loading } = useAdminAuth();
  const [, navigate] = useLocation();
  const { t, dir, language } = useLanguage();

  useEffect(() => {
    if (!loading && !isAuthenticated) navigate("/admin");
  }, [isAuthenticated, loading, navigate]);

  // فلاتر الأرشيف
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [driverFilter, setDriverFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [exporting, setExporting] = useState(false);

  const { data: drivers } = trpc.drivers.list.useQuery();

  const queryInput = useMemo(
    () => ({
      from: from || undefined,
      to: to || undefined,
      driverId: driverFilter !== "all" ? Number(driverFilter) : undefined,
      status: statusFilter !== "all" ? (statusFilter as any) : undefined,
      fulfillmentType: typeFilter !== "all" ? (typeFilter as any) : undefined,
    }),
    [from, to, driverFilter, statusFilter, typeFilter]
  );

  const { data: results, isLoading } = trpc.orders.archive.useQuery(queryInput);

  const hasFilters = from || to || driverFilter !== "all" || statusFilter !== "all" || typeFilter !== "all";

  const clearFilters = () => {
    setFrom("");
    setTo("");
    setDriverFilter("all");
    setStatusFilter("all");
    setTypeFilter("all");
  };

  const fulfillmentLabel = (type: string | null) =>
    type === "pickup" ? t("pickupFromStore") : t("deliverOrder");

  // تصدير النتائج المفلترة كملف إكسيل
  const exportExcel = async () => {
    if (!results || results.length === 0) return;
    setExporting(true);
    try {
      const XLSX = await import("xlsx");
      const rows = results.map((o) => ({
        [t("orderNumber")]: o.orderNumber,
        [t("customer")]: o.customerName ?? "-",
        [t("phone")]: o.customerPhone ?? "-",
        [t("items")]: o.products,
        [t("deliveryAddress")]: o.fulfillmentType === "pickup" ? t("pickupFromStore") : (o.deliveryAddress ?? "-"),
        [t("fulfillmentType")]: fulfillmentLabel(o.fulfillmentType),
        [t("status")]: t(statusMap[o.status]?.labelKey ?? "status"),
        [t("driver")]: o.driverName ?? "-",
        [t("invoiceNumber")]: o.invoiceNumber ?? "-",
        [t("paymentMethod")]: o.paymentMethod ? t(paymentKeyMap[o.paymentMethod] ?? "payUnspecified") : "-",
        [t("orderDate")]: o.createdAt ? new Date(o.createdAt).toLocaleString(language === "ar" ? "ar-EG" : "en-US") : "-",
        [t("deliveredDate")]: o.deliveredAt ? new Date(o.deliveredAt).toLocaleString(language === "ar" ? "ar-EG" : "en-US") : "-",
        [t("notes")]: o.notes ?? "-",
      }));
      const ws = XLSX.utils.json_to_sheet(rows);
      // عرض أعمدة مناسب
      ws["!cols"] = Object.keys(rows[0]).map(() => ({ wch: 20 }));
      const wb = XLSX.utils.book_new();
      if (language === "ar") wb.Workbook = { Views: [{ RTL: true }] };
      XLSX.utils.book_append_sheet(wb, ws, t("ordersArchive").slice(0, 30));
      const today = new Date().toISOString().slice(0, 10);
      XLSX.writeFile(wb, `orders-archive-${today}.xlsx`);
    } catch {
      toast.error(t("error"));
    } finally {
      setExporting(false);
    }
  };

  if (loading) {
    return (
      <AdminLayout>
        <Skeleton className="h-64 w-full" />
      </AdminLayout>
    );
  }
  if (!isAuthenticated) return null;

  return (
    <AdminLayout>
      <div className="p-6 space-y-4" dir={dir}>
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-l from-blue-700 via-blue-600 to-sky-500 p-6 text-white shadow-lg shadow-blue-200/60 flex items-center justify-between flex-wrap gap-2">
          <div className="absolute -top-10 -start-10 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
          <div className="relative">
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Archive className="w-6 h-6" />
              {t("ordersArchive")}
            </h1>
            <p className="text-sm mt-1 text-blue-100">{t("archiveDesc")}</p>
          </div>
        </div>
        <Tabs defaultValue="archive" className="space-y-4">
          <TabsList>
            <TabsTrigger value="archive" className="gap-1.5">
              <Archive className="w-4 h-4" />
              {t("ordersArchive")}
            </TabsTrigger>
            <TabsTrigger value="active" className="gap-1.5">
              <Timer className="w-4 h-4" />
              {t("activeOrdersReportTitle")}
            </TabsTrigger>
          </TabsList>
          <TabsContent value="archive" className="space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div />
          <Button
            onClick={exportExcel}
            disabled={exporting || !results || results.length === 0}
            className="gap-2"
          >
            {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            {t("exportExcel")}
          </Button>
        </div>

        {/* الفلاتر */}
        <Card>
          <CardContent className="pt-4">
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3 items-end">
              <div className="space-y-1">
                <Label className="text-xs">{t("dateFrom")}</Label>
                <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{t("dateTo")}</Label>
                <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{t("driver")}</Label>
                <Select value={driverFilter} onValueChange={setDriverFilter}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t("allDrivers")}</SelectItem>
                    {(drivers ?? []).map((d) => (
                      <SelectItem key={d.id} value={String(d.id)}>
                        {d.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{t("status")}</Label>
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t("allStatuses")}</SelectItem>
                    {Object.entries(statusMap).map(([key, v]) => (
                      <SelectItem key={key} value={key}>
                        {t(v.labelKey)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{t("fulfillmentType")}</Label>
                <Select value={typeFilter} onValueChange={setTypeFilter}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t("allTypes")}</SelectItem>
                    <SelectItem value="delivery">{t("deliverOrder")}</SelectItem>
                    <SelectItem value="pickup">{t("pickupFromStore")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex items-center justify-between mt-3">
              <p className="text-sm text-muted-foreground">
                {t("resultsCount")}: <span className="font-bold text-foreground">{results?.length ?? 0}</span>
              </p>
              {hasFilters && (
                <Button variant="ghost" size="sm" onClick={clearFilters} className="gap-1 text-muted-foreground">
                  <FilterX className="w-4 h-4" />
                  {t("clearFilters")}
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        {/* جدول النتائج */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">{t("orders")}</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="space-y-2">
                {[...Array(5)].map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </div>
            ) : !results || results.length === 0 ? (
              <div className="py-12 text-center text-muted-foreground">
                <Archive className="w-10 h-10 mx-auto mb-3 opacity-40" />
                <p className="text-sm">{t("noArchiveResults")}</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-muted-foreground text-xs">
                      <th className="py-2 px-2 text-start font-medium">{t("orderNumber")}</th>
                      <th className="py-2 px-2 text-start font-medium">{t("customer")}</th>
                      <th className="py-2 px-2 text-start font-medium">{t("driver")}</th>
                      <th className="py-2 px-2 text-start font-medium">{t("fulfillmentType")}</th>
                      <th className="py-2 px-2 text-start font-medium">{t("status")}</th>
                      <th className="py-2 px-2 text-start font-medium">{t("invoiceNumber")}</th>
                      <th className="py-2 px-2 text-start font-medium">{t("paymentMethod")}</th>
                      <th className="py-2 px-2 text-start font-medium">{t("orderDate")}</th>
                      <th className="py-2 px-2 text-start font-medium">{t("deliveredDate")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {results.map((o) => (
                      <tr key={o.id} className="border-b last:border-0 hover:bg-muted/40">
                        <td className="py-2 px-2 font-medium text-primary whitespace-nowrap">{o.orderNumber}</td>
                        <td className="py-2 px-2">
                          <p className="font-medium">{o.customerName ?? "-"}</p>
                          <p className="text-xs text-muted-foreground" dir="ltr">{o.customerPhone ?? ""}</p>
                        </td>
                        <td className="py-2 px-2">{o.driverName ?? "-"}</td>
                        <td className="py-2 px-2 whitespace-nowrap">{fulfillmentLabel(o.fulfillmentType)}</td>
                        <td className="py-2 px-2">
                          <Badge variant="outline" className={statusMap[o.status]?.color ?? ""}>
                            {t(statusMap[o.status]?.labelKey ?? "status")}
                          </Badge>
                        </td>
                        <td className="py-2 px-2" dir="ltr">{o.invoiceNumber ?? "-"}</td>
                        <td className="py-2 px-2 whitespace-nowrap">
                          {o.paymentMethod ? t(paymentKeyMap[o.paymentMethod] ?? "payUnspecified") : "-"}
                        </td>
                        <td className="py-2 px-2 text-xs whitespace-nowrap">
                          {o.createdAt ? new Date(o.createdAt).toLocaleString() : "-"}
                        </td>
                        <td className="py-2 px-2 text-xs whitespace-nowrap">
                          {o.deliveredAt ? new Date(o.deliveredAt).toLocaleString() : "-"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
          </TabsContent>
          <TabsContent value="active">
            <ActiveOrdersTab />
          </TabsContent>
        </Tabs>
      </div>
    </AdminLayout>
  );
}

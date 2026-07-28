import { useAdminAuth } from "@/hooks/useAdminAuth";
import AdminLayout from "@/components/AdminLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { trpc } from "@/lib/trpc";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from "recharts";
import { CreditCard, Download, Medal, Package, Route, ShoppingBag, Star, Trophy } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { useLanguage } from "@/contexts/LanguageContext";

const COLORS = ["#3b82f6", "#f59e0b", "#f97316", "#22c55e", "#ef4444"];

// تنسيق اسم الشهر للعرض حسب اللغة
function formatMonthLabel(month: string, language: string) {
  const [year, m] = month.split("-");
  const date = new Date(Number(year), Number(m) - 1, 1);
  return date.toLocaleDateString(language === "ar" ? "ar-EG" : "en-US", { month: "long", year: "numeric" });
}

export default function AdminStats() {
  const { isAuthenticated, loading } = useAdminAuth();
  const [, navigate] = useLocation();
  const { t, language } = useLanguage();
  const [yearFilter, setYearFilter] = useState<string>("all");
  const [monthFilter, setMonthFilter] = useState<string>("all");
  const [distanceDays, setDistanceDays] = useState<number>(7);
  const [storeSalesDays, setStoreSalesDays] = useState<number>(0); // 0 = الكل

  useEffect(() => {
    if (!loading && !isAuthenticated) navigate("/admin");
  }, [isAuthenticated, loading, navigate]);

  const { data: stats } = trpc.orders.stats.useQuery(undefined, { refetchInterval: 30000 });
  const { data: orders } = trpc.orders.listAll.useQuery(undefined, { refetchInterval: 30000 });
  const { data: drivers } = trpc.drivers.list.useQuery();
  const { data: topDrivers } = trpc.ratings.topDrivers.useQuery(undefined, { refetchInterval: 30000 });
  const { data: paymentReport } = trpc.orders.paymentReport.useQuery(undefined, { refetchInterval: 30000 });
  const { data: fulfillmentReport } = trpc.orders.fulfillmentReport.useQuery(undefined, { refetchInterval: 30000 });
  const storeSalesInput = useMemo(
    () =>
      storeSalesDays > 0
        ? { fromTs: Date.now() - storeSalesDays * 24 * 60 * 60 * 1000, toTs: null }
        : { fromTs: null, toTs: null },
    [storeSalesDays]
  );
  const { data: storeSales } = trpc.store.salesReport.useQuery(storeSalesInput, {
    refetchInterval: 60000,
  });
  const { data: distanceReport } = trpc.drivers.distanceReport.useQuery(
    { days: distanceDays },
    { refetchInterval: 60000 }
  );

  // إجمالي المسافة لكل مندوب عبر الفترة المختارة
  const distanceTotals = useMemo(() => {
    if (!distanceReport) return [];
    const totals = new Map<number, { driverName: string; distanceKm: number; days: number }>();
    for (const r of distanceReport) {
      const e = totals.get(r.driverId) ?? { driverName: r.driverName, distanceKm: 0, days: 0 };
      e.distanceKm += r.distanceKm;
      e.days += 1;
      totals.set(r.driverId, e);
    }
    return Array.from(totals.entries())
      .map(([driverId, e]) => ({ driverId, ...e, distanceKm: Math.round(e.distanceKm * 100) / 100 }))
      .sort((a, b) => b.distanceKm - a.distanceKm);
  }, [distanceReport]);

  // بيانات الرسم البياني: التوصيل مقابل الاستلام حسب الشهر (تصاعدياً للعرض)
  const fulfillmentChartData = useMemo(() => {
    if (!fulfillmentReport) return [];
    return [...fulfillmentReport]
      .sort((a, b) => (a.month > b.month ? 1 : -1))
      .map((r) => ({ ...r, label: formatMonthLabel(r.month, language) }));
  }, [fulfillmentReport, language]);

  // إجمالي التوصيل والاستلام لعرض النسبة في الدائرة
  const fulfillmentPieData = useMemo(() => {
    if (!fulfillmentReport) return [];
    const totals = fulfillmentReport.reduce(
      (acc, r) => ({ delivery: acc.delivery + r.delivery, pickup: acc.pickup + r.pickup }),
      { delivery: 0, pickup: 0 }
    );
    return [
      { name: t("deliveryOrders"), value: totals.delivery },
      { name: t("pickupOrders"), value: totals.pickup },
    ].filter((d) => d.value > 0);
  }, [fulfillmentReport, t]);

  // السنوات المتاحة من التقرير
  const availableYears = useMemo(() => {
    if (!paymentReport) return [] as string[];
    return Array.from(new Set(paymentReport.map((r) => r.month.split("-")[0]))).sort((a, b) => (a < b ? 1 : -1));
  }, [paymentReport]);

  // الصفوف بعد الفلترة بالسنة والشهر
  const filteredReport = useMemo(() => {
    if (!paymentReport) return [];
    return paymentReport.filter((r) => {
      const [y, m] = r.month.split("-");
      if (yearFilter !== "all" && y !== yearFilter) return false;
      if (monthFilter !== "all" && m !== monthFilter) return false;
      return true;
    });
  }, [paymentReport, yearFilter, monthFilter]);

  // إجماليات الصفوف المفلترة
  const reportTotals = useMemo(() => {
    return filteredReport.reduce(
      (acc, r) => ({
        deferred: acc.deferred + r.deferred,
        card: acc.card + r.card,
        benefit: acc.benefit + r.benefit,
        cash: acc.cash + r.cash,
        unspecified: acc.unspecified + r.unspecified,
        total: acc.total + r.total,
      }),
      { deferred: 0, card: 0, benefit: 0, cash: 0, unspecified: 0, total: 0 }
    );
  }, [filteredReport]);

  // تصدير CSV للتقرير المفلتر
  const exportCsv = () => {
    const header = [
      language === "ar" ? "الشهر" : "Month",
      t("payDeferred"),
      t("payCard"),
      t("payBenefit"),
      t("payCash"),
      language === "ar" ? "غير محدد" : "Unspecified",
      language === "ar" ? "الإجمالي" : "Total",
    ];
    const rows = filteredReport.map((r) => [r.month, r.deferred, r.card, r.benefit, r.cash, r.unspecified, r.total]);
    rows.push([
      language === "ar" ? "الإجمالي" : "Total",
      reportTotals.deferred,
      reportTotals.card,
      reportTotals.benefit,
      reportTotals.cash,
      reportTotals.unspecified,
      reportTotals.total,
    ]);
    const csv = "\uFEFF" + [header, ...rows].map((row) => row.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `payment-report-${yearFilter === "all" ? "all" : yearFilter}${monthFilter === "all" ? "" : `-${monthFilter}`}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const pieData = stats
    ? [
        { name: t("statusNew"), value: stats.new },
        { name: t("statusAccepted"), value: stats.accepted },
        { name: t("statusInDelivery"), value: stats.in_delivery },
        { name: t("statusDelivered"), value: stats.delivered },
        { name: t("statusCancelled"), value: stats.cancelled },
      ].filter((d) => d.value > 0)
    : [];

  // إحصائيات المندوبين
  const driverStats = drivers?.map((d) => ({
    name: d.name,
    orders: orders?.filter((o) => o.driverId === d.id).length ?? 0,
    delivered: orders?.filter((o) => o.driverId === d.id && o.status === "delivered").length ?? 0,
  })) ?? [];

  return (
    <AdminLayout>
      <div className="p-6 space-y-6">
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-l from-indigo-700 via-blue-600 to-sky-500 p-6 text-white shadow-lg shadow-blue-200/60">
          <div className="absolute -top-10 -start-10 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
          <div className="absolute -bottom-14 end-10 h-44 w-44 rounded-full bg-sky-300/20 blur-3xl" />
          <h2 className="relative text-2xl font-bold">{t("stats")}</h2>
          <p className="relative text-sm mt-1 text-blue-100">{t("statsDescription")}</p>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {stats && [
            { label: t("totalOrders"), value: stats.total, color: "text-blue-600", bg: "bg-gradient-to-br from-blue-50 to-sky-100", bar: "bg-blue-500" },
            { label: t("statusNew"), value: stats.new, color: "text-sky-600", bg: "bg-gradient-to-br from-sky-50 to-blue-100", bar: "bg-sky-500" },
            { label: t("statusInDelivery"), value: stats.in_delivery, color: "text-orange-600", bg: "bg-gradient-to-br from-orange-50 to-amber-100", bar: "bg-orange-500" },
            { label: t("statusDelivered"), value: stats.delivered, color: "text-emerald-600", bg: "bg-gradient-to-br from-emerald-50 to-green-100", bar: "bg-emerald-500" },
            { label: t("statusCancelled"), value: stats.cancelled, color: "text-red-600", bg: "bg-gradient-to-br from-red-50 to-rose-100", bar: "bg-red-500" },
          ].map(({ label, value, color, bg, bar }) => (
            <Card key={label} className={`relative border-0 shadow-md shadow-slate-200/50 rounded-2xl overflow-hidden ${bg} transition-transform hover:-translate-y-0.5`}>
              <div className={`absolute top-0 inset-x-0 h-1 ${bar}`} />
              <CardContent className="p-4 text-center">
                <p className={`text-3xl font-bold tabular-nums ${color}`}>{value}</p>
                <p className="text-xs text-muted-foreground mt-1">{label}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* أفضل المندوبين */}
        <Card className="border-0 shadow-md shadow-slate-200/60 rounded-2xl">
          <CardHeader>
            <CardTitle className="text-base inline-flex items-center gap-2">
              <span className="rounded-xl bg-gradient-to-br from-amber-400 to-orange-400 p-1.5 shadow-sm">
                <Trophy className="h-4 w-4 text-white" />
              </span>
              {language === "ar" ? "أفضل المندوبين" : "Top Drivers"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {!topDrivers || topDrivers.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">{t("noData")}</p>
            ) : (
              <div className="space-y-2">
                {topDrivers.slice(0, 10).map((d, index) => (
                  <div
                    key={d.driverId}
                    className={`flex items-center justify-between p-3 rounded-xl transition-colors ${
                      index === 0
                        ? "bg-gradient-to-l from-amber-50 to-yellow-50 border border-amber-200 shadow-sm"
                        : "border border-slate-100 bg-gradient-to-l from-slate-50 to-white hover:border-blue-200"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0
                        bg-white border">
                        {index < 3 ? (
                          <Medal
                            className={`h-4 w-4 ${
                              index === 0 ? "text-amber-500" : index === 1 ? "text-gray-400" : "text-orange-400"
                            }`}
                          />
                        ) : (
                          index + 1
                        )}
                      </span>
                      <div>
                        <p className="font-medium text-sm">{d.name}</p>
                        <p className="text-xs text-muted-foreground" dir="ltr">{d.phone}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4 text-sm">
                      <span className="inline-flex items-center gap-1 text-muted-foreground">
                        <Package className="h-3.5 w-3.5" />
                        {d.deliveredCount} {language === "ar" ? "مُسلَّم" : "delivered"}
                      </span>
                      {d.averageRating != null ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 font-semibold">
                          <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                          {d.averageRating.toFixed(1)}
                          <span className="font-normal text-xs">({d.ratingCount})</span>
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground">{t("noRatingsYet")}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Pie Chart */}
          <Card className="border-0 shadow-md shadow-slate-200/60 rounded-2xl">
            <CardHeader>
              <CardTitle className="text-base">{t("ordersByStatus")}</CardTitle>
            </CardHeader>
            <CardContent>
              {pieData.length === 0 ? (
                <p className="text-center text-muted-foreground py-12">{t("noData")}</p>
              ) : (
                <ResponsiveContainer width="100%" height={280}>
                  <PieChart>
                    <Pie data={pieData} cx="50%" cy="50%" outerRadius={100} dataKey="value" label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}>
                      {pieData.map((_, index) => (
                        <Cell key={index} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          {/* Driver Performance */}
          <Card className="border-0 shadow-md shadow-slate-200/60 rounded-2xl">
            <CardHeader>
              <CardTitle className="text-base">{t("driverPerformance")}</CardTitle>
            </CardHeader>
            <CardContent>
              {driverStats.length === 0 ? (
                <p className="text-center text-muted-foreground py-12">{t("noData")}</p>
              ) : (
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={driverStats} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis type="number" />
                    <YAxis type="category" dataKey="name" width={80} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="orders" name={t("totalOrders")} fill="#3b82f6" radius={[0, 4, 4, 0]} />
                    <Bar dataKey="delivered" name={t("statusDelivered")} fill="#22c55e" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
        </div>

        {/* تقرير طرق الدفع الشهري */}
        {/* رسم بياني: التوصيل مقابل الاستلام من المحل */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="border-0 shadow-md shadow-slate-200/60 rounded-2xl">
            <CardHeader>
              <CardTitle className="text-base inline-flex items-center gap-2">
                <span className="rounded-xl bg-gradient-to-br from-sky-400 to-blue-500 p-1.5 shadow-sm">
                  <Package className="h-4 w-4 text-white" />
                </span>
                {t("fulfillmentChart")}
              </CardTitle>
              <p className="text-xs text-muted-foreground">{t("fulfillmentChartDesc")}</p>
            </CardHeader>
            <CardContent>
              {fulfillmentChartData.length === 0 ? (
                <p className="text-center text-muted-foreground py-12">{t("noData")}</p>
              ) : (
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={fulfillmentChartData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="delivery" name={t("deliveryOrders")} fill="#3b82f6" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="pickup" name={t("pickupOrders")} fill="#f59e0b" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <Card className="border-0 shadow-md shadow-slate-200/60 rounded-2xl">
            <CardHeader>
              <CardTitle className="text-base">
                {language === "ar" ? "نسبة التوصيل مقابل الاستلام" : "Delivery vs Pickup Share"}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {fulfillmentPieData.length === 0 ? (
                <p className="text-center text-muted-foreground py-12">{t("noData")}</p>
              ) : (
                <ResponsiveContainer width="100%" height={280}>
                  <PieChart>
                    <Pie
                      data={fulfillmentPieData}
                      cx="50%"
                      cy="50%"
                      outerRadius={100}
                      dataKey="value"
                      label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                    >
                      <Cell fill="#3b82f6" />
                      <Cell fill="#f59e0b" />
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
        </div>

        <Card className="border-0 shadow-md shadow-slate-200/60 rounded-2xl">
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <CardTitle className="text-base inline-flex items-center gap-2">
              <span className="rounded-xl bg-gradient-to-br from-blue-500 to-indigo-500 p-1.5 shadow-sm">
                <CreditCard className="h-4 w-4 text-white" />
              </span>
              {language === "ar" ? "تقرير طرق الدفع الشهري" : "Monthly Payment Methods Report"}
            </CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              <Select value={yearFilter} onValueChange={(v) => setYearFilter(v)}>
                <SelectTrigger className="w-28 h-9" data-testid="payment-year-filter">
                  <SelectValue placeholder={language === "ar" ? "السنة" : "Year"} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{language === "ar" ? "كل السنوات" : "All years"}</SelectItem>
                  {availableYears.map((y) => (
                    <SelectItem key={y} value={y}>{y}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={monthFilter} onValueChange={(v) => setMonthFilter(v)}>
                <SelectTrigger className="w-32 h-9" data-testid="payment-month-filter">
                  <SelectValue placeholder={language === "ar" ? "الشهر" : "Month"} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{language === "ar" ? "كل الأشهر" : "All months"}</SelectItem>
                  {Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0")).map((m) => (
                    <SelectItem key={m} value={m}>
                      {new Date(2026, Number(m) - 1, 1).toLocaleDateString(language === "ar" ? "ar-EG" : "en-US", { month: "long" })}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button size="sm" variant="outline" className="h-9 gap-1.5" onClick={exportCsv} disabled={filteredReport.length === 0}>
                <Download className="h-4 w-4" />
                {language === "ar" ? "تصدير CSV" : "Export CSV"}
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {filteredReport.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">{t("noData")}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b bg-muted/40 text-muted-foreground">
                      <th className="p-2.5 text-start font-medium">{language === "ar" ? "الشهر" : "Month"}</th>
                      <th className="p-2.5 text-center font-medium">{t("payDeferred")}</th>
                      <th className="p-2.5 text-center font-medium">{t("payCard")}</th>
                      <th className="p-2.5 text-center font-medium">{t("payBenefit")}</th>
                      <th className="p-2.5 text-center font-medium">{t("payCash")}</th>
                      <th className="p-2.5 text-center font-medium">{language === "ar" ? "غير محدد" : "Unspecified"}</th>
                      <th className="p-2.5 text-center font-bold">{language === "ar" ? "الإجمالي" : "Total"}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredReport.map((r) => (
                      <tr key={r.month} className="border-b last:border-0 hover:bg-muted/30">
                        <td className="p-2.5 font-medium">{formatMonthLabel(r.month, language)}</td>
                        <td className="p-2.5 text-center">{r.deferred}</td>
                        <td className="p-2.5 text-center">{r.card}</td>
                        <td className="p-2.5 text-center">{r.benefit}</td>
                        <td className="p-2.5 text-center">{r.cash}</td>
                        <td className="p-2.5 text-center text-muted-foreground">{r.unspecified}</td>
                        <td className="p-2.5 text-center font-bold text-blue-600">{r.total}</td>
                      </tr>
                    ))}
                    {filteredReport.length > 1 && (
                      <tr className="bg-blue-50/60 font-bold">
                        <td className="p-2.5">{language === "ar" ? "الإجمالي" : "Total"}</td>
                        <td className="p-2.5 text-center">{reportTotals.deferred}</td>
                        <td className="p-2.5 text-center">{reportTotals.card}</td>
                        <td className="p-2.5 text-center">{reportTotals.benefit}</td>
                        <td className="p-2.5 text-center">{reportTotals.cash}</td>
                        <td className="p-2.5 text-center">{reportTotals.unspecified}</td>
                        <td className="p-2.5 text-center text-blue-600">{reportTotals.total}</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* تقرير المسافات اليومية للمندوبين */}
        {/* تقرير مبيعات المتجر الإلكتروني */}
        <Card className="border-0 shadow-md shadow-slate-200/60 rounded-2xl">
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base inline-flex items-center gap-2">
                <span className="rounded-xl bg-gradient-to-br from-sky-500 to-cyan-500 p-1.5 shadow-sm">
                  <ShoppingBag className="h-4 w-4 text-white" />
                </span>
                {t("storeSalesReport")}
              </CardTitle>
              <p className="text-xs text-muted-foreground mt-1">{t("storeSalesReportDesc")}</p>
            </div>
            <div className="flex items-center gap-1">
              {[
                { d: 0, label: language === "ar" ? "الكل" : "All" },
                { d: 7, label: t("last7Days") },
                { d: 30, label: t("last30Days") },
              ].map((opt) => (
                <Button
                  key={opt.d}
                  size="sm"
                  variant={storeSalesDays === opt.d ? "default" : "outline"}
                  className={`h-8 rounded-full px-3 text-xs ${
                    storeSalesDays === opt.d
                      ? "bg-gradient-to-l from-sky-600 to-cyan-600 text-white border-0"
                      : "border-sky-200 text-sky-700 hover:bg-sky-50"
                  }`}
                  onClick={() => setStoreSalesDays(opt.d)}
                >
                  {opt.label}
                </Button>
              ))}
            </div>
          </CardHeader>
          <CardContent>
            {!storeSales || storeSales.totalOrders === 0 ? (
              <p className="text-center text-muted-foreground py-8">{t("storeSalesEmpty")}</p>
            ) : (
              <div className="space-y-5">
                <div className="grid grid-cols-3 gap-3">
                  <div className="rounded-xl border border-sky-100 bg-gradient-to-br from-sky-50 to-cyan-50 p-3">
                    <p className="text-xs text-muted-foreground">{t("storeTotalRevenue")}</p>
                    <p className="text-xl font-bold text-sky-700 tabular-nums mt-0.5" dir="ltr">
                      {storeSales.totalRevenue.toFixed(3)} <span className="text-xs font-medium">{t("currencyBHD")}</span>
                    </p>
                  </div>
                  <div className="rounded-xl border border-sky-100 bg-gradient-to-br from-sky-50 to-cyan-50 p-3">
                    <p className="text-xs text-muted-foreground">{t("storeTotalOrders")}</p>
                    <p className="text-xl font-bold text-sky-700 tabular-nums mt-0.5">{storeSales.totalOrders}</p>
                  </div>
                  <div className="rounded-xl border border-sky-100 bg-gradient-to-br from-sky-50 to-cyan-50 p-3">
                    <p className="text-xs text-muted-foreground">{t("storeTotalItemsSold")}</p>
                    <p className="text-xl font-bold text-sky-700 tabular-nums mt-0.5">{storeSales.totalItems}</p>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b bg-muted/40 text-muted-foreground">
                        <th className="p-2.5 text-start font-medium">#</th>
                        <th className="p-2.5 text-start font-medium">{t("storeProductName")}</th>
                        <th className="p-2.5 text-center font-medium">{t("storeQtySold")}</th>
                        <th className="p-2.5 text-center font-medium">{t("storeOrdersCount")}</th>
                        <th className="p-2.5 text-center font-bold">{t("storeRevenue")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {storeSales.products.slice(0, 15).map((p, i) => (
                        <tr key={`${p.productId ?? p.name}-${i}`} className="border-b last:border-0 hover:bg-muted/30">
                          <td className="p-2.5 text-muted-foreground tabular-nums">
                            {i < 3 ? (
                              <Medal className={`h-4 w-4 ${i === 0 ? "text-amber-500" : i === 1 ? "text-slate-400" : "text-orange-400"}`} />
                            ) : (
                              i + 1
                            )}
                          </td>
                          <td className="p-2.5 font-medium">{p.name}</td>
                          <td className="p-2.5 text-center font-bold text-sky-700 tabular-nums">{p.qty}</td>
                          <td className="p-2.5 text-center text-muted-foreground tabular-nums">{p.ordersCount}</td>
                          <td className="p-2.5 text-center font-bold tabular-nums" dir="ltr">
                            {p.revenue.toFixed(3)} {t("currencyBHD")}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-0 shadow-md shadow-slate-200/60 rounded-2xl">
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base inline-flex items-center gap-2">
                <span className="rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500 p-1.5 shadow-sm">
                  <Route className="h-4 w-4 text-white" />
                </span>
                {t("distanceReportTitle")}
              </CardTitle>
              <p className="text-xs text-muted-foreground mt-1">{t("distanceReportDesc")}</p>
            </div>
            <div className="flex items-center gap-1">
              {[
                { d: 7, label: t("last7Days") },
                { d: 14, label: t("last14Days") },
                { d: 30, label: t("last30Days") },
              ].map((opt) => (
                <Button
                  key={opt.d}
                  size="sm"
                  variant={distanceDays === opt.d ? "default" : "outline"}
                  className={`h-8 rounded-full px-3 text-xs ${
                    distanceDays === opt.d
                      ? "bg-gradient-to-l from-violet-600 to-fuchsia-600 text-white border-0"
                      : "border-violet-200 text-violet-700 hover:bg-violet-50"
                  }`}
                  onClick={() => setDistanceDays(opt.d)}
                >
                  {opt.label}
                </Button>
              ))}
            </div>
          </CardHeader>
          <CardContent>
            {!distanceReport || distanceReport.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">{t("noDistanceData")}</p>
            ) : (
              <div className="space-y-5">
                {/* إجمالي لكل مندوب */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                  {distanceTotals.map((d) => (
                    <div
                      key={d.driverId}
                      className="rounded-xl border border-violet-100 bg-gradient-to-br from-violet-50 to-fuchsia-50 p-3"
                    >
                      <p className="text-xs font-semibold truncate">{d.driverName}</p>
                      <p className="text-xl font-bold text-violet-700 tabular-nums mt-0.5">
                        {d.distanceKm} <span className="text-xs font-medium">{t("kmUnit")}</span>
                      </p>
                      <p className="text-[10px] text-muted-foreground mt-0.5">
                        {t("totalDistance")} · {d.days} {language === "ar" ? "يوم" : "days"}
                      </p>
                    </div>
                  ))}
                </div>
                {/* تفصيل يومي */}
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b bg-muted/40 text-muted-foreground">
                        <th className="p-2.5 text-start font-medium">{t("dayLabel")}</th>
                        <th className="p-2.5 text-start font-medium">{t("driver")}</th>
                        <th className="p-2.5 text-center font-medium">{t("totalDistance")}</th>
                        <th className="p-2.5 text-center font-medium">{t("pathPoints")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {distanceReport.map((r) => (
                        <tr key={`${r.driverId}-${r.day}`} className="border-b last:border-0 hover:bg-muted/30">
                          <td className="p-2.5 font-medium tabular-nums" dir="ltr">
                            {new Date(r.day + "T00:00:00").toLocaleDateString(
                              language === "ar" ? "ar-EG" : "en-US",
                              { day: "numeric", month: "long" }
                            )}
                          </td>
                          <td className="p-2.5">{r.driverName}</td>
                          <td className="p-2.5 text-center font-bold text-violet-700 tabular-nums">
                            {r.distanceKm} {t("kmUnit")}
                          </td>
                          <td className="p-2.5 text-center text-muted-foreground tabular-nums">{r.points}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </AdminLayout>
  );
}

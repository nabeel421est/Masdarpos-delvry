import { useAdminAuth } from "@/hooks/useAdminAuth";
import AdminLayout from "@/components/AdminLayout";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { trpc } from "@/lib/trpc";
import {
  ArrowUpRight,
  CheckCircle,
  ClipboardCheck,
  Clock,
  Package,
  ShoppingBag,
  Store,
  Truck,
} from "lucide-react";
import { useEffect } from "react";
import { Link, useLocation } from "wouter";
import { useLanguage } from "@/contexts/LanguageContext";
import type { TranslationKey } from "@/i18n/translations";
import { AsyncState } from "@/components/AsyncState";
import { OperationsPulse } from "@/components/OperationsPulse";
import { DecisionAnalytics } from "@/components/DecisionAnalytics";
import { SmartActionCenter } from "@/components/SmartActionCenter";

const statusMap: Record<string, { labelKey: TranslationKey; color: string }> = {
  new: { labelKey: "statusNew", color: "bg-blue-100 text-blue-700" },
  accepted: { labelKey: "statusAccepted", color: "bg-yellow-100 text-yellow-700" },
  in_delivery: { labelKey: "statusInDelivery", color: "bg-orange-100 text-orange-700" },
  delivered: { labelKey: "statusDelivered", color: "bg-green-100 text-green-700" },
  cancelled: { labelKey: "statusCancelled", color: "bg-red-100 text-red-700" },
};

export default function AdminDashboard() {
  const { isAuthenticated, loading } = useAdminAuth();
  const [, navigate] = useLocation();
  const { t, language } = useLanguage();

  useEffect(() => {
    if (!loading && !isAuthenticated) navigate("/admin");
  }, [isAuthenticated, loading, navigate]);

  const { data: stats, isLoading: statsLoading } = trpc.orders.stats.useQuery(undefined, { refetchInterval: 10000 });
  const { data: orders, isLoading: ordersLoading, isError: ordersError, refetch: refetchOrders } = trpc.orders.listAll.useQuery(undefined, { refetchInterval: 10000 });
  const { data: drivers } = trpc.drivers.list.useQuery(undefined, { refetchInterval: 15000 });
  const { data: pendingApprovals } = trpc.orders.pendingApprovalsCount.useQuery(undefined, {
    refetchInterval: 15000,
  });
  const { data: lowStockSuggestions } = trpc.store.purchaseOrders.lowStockSuggestions.useQuery(undefined, {
    refetchInterval: 30000,
  });
  const { data: storeSummary, isLoading: storeLoading } = trpc.orders.storeSummary.useQuery(
    undefined,
    { refetchInterval: 15000 },
  );
  const pendingCount = pendingApprovals?.count ?? 0;

  const recentOrders = orders?.slice(0, 5) ?? [];
  const onlineDrivers = drivers?.filter((d) => d.isOnline).length ?? 0;

  const kpis = [
    {
      label: t("totalOrders"),
      value: stats?.total ?? 0,
      icon: Package,
      gradient: "from-blue-600 via-blue-500 to-sky-400",
      shadow: "shadow-blue-200",
    },
    {
      label: t("newOrders"),
      value: stats?.new ?? 0,
      icon: Clock,
      gradient: "from-amber-500 via-amber-400 to-yellow-300",
      shadow: "shadow-amber-200",
    },
    {
      label: t("inDelivery"),
      value: stats?.in_delivery ?? 0,
      icon: Truck,
      gradient: "from-orange-600 via-orange-500 to-amber-400",
      shadow: "shadow-orange-200",
    },
    {
      label: t("statusDelivered"),
      value: stats?.delivered ?? 0,
      icon: CheckCircle,
      gradient: "from-emerald-600 via-emerald-500 to-green-400",
      shadow: "shadow-emerald-200",
    },
  ];

  return (
    <AdminLayout>
      <div className="space-y-4 p-3 sm:space-y-6 sm:p-6">
        <div style={{ ["--section-grad" as string]: "var(--grad-dashboard)" }} className="section-hero p-6 shadow-lg shadow-indigo-200/60">
          <div className="absolute -top-10 -start-10 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
          <div className="absolute -bottom-14 end-10 h-44 w-44 rounded-full bg-sky-300/20 blur-3xl" />
          <h2 className="relative text-2xl font-bold">{t("dashboard")}</h2>
          <p className="relative text-sm mt-1 text-blue-100">{t("systemDescription")}</p>
        </div>

        <OperationsPulse
          totalOrders={stats?.total ?? 0}
          pendingOrders={stats?.new ?? 0}
          onlineDrivers={onlineDrivers}
          totalDrivers={drivers?.length ?? 0}
          pendingApprovals={pendingCount}
          lowStockItems={lowStockSuggestions?.length ?? 0}
        />

        <SmartActionCenter
          pendingApprovals={pendingCount}
          newOrders={stats?.new ?? 0}
          lowStockItems={lowStockSuggestions?.length ?? 0}
          onlineDrivers={onlineDrivers}
          totalDrivers={drivers?.length ?? 0}
          cancellationRate={stats?.total ? Math.round(((stats.cancelled ?? 0) / stats.total) * 100) : 0}
        />

        {/* بطاقة الطلبات بانتظار الموافقة الإدارية */}
        {pendingCount > 0 && (
          <Link href="/delivery-payments">
            <Card className="group cursor-pointer border-0 overflow-hidden rounded-2xl bg-gradient-to-l from-amber-500 via-amber-400 to-yellow-300 text-white shadow-lg shadow-amber-200/70 transition-transform hover:-translate-y-0.5">
              <CardContent className="relative p-5">
                <div className="absolute -top-8 -end-6 h-24 w-24 rounded-full bg-white/20 blur-xl" />
                <div className="relative flex items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="rounded-2xl bg-white/25 p-3 backdrop-blur-sm">
                      <ClipboardCheck className="h-7 w-7" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-white/90">
                        {t("pendingApprovalsBadge")}
                      </p>
                      <p className="mt-0.5 text-3xl font-bold tabular-nums">{pendingCount}</p>
                      <p className="mt-0.5 text-xs text-white/85">
                        {t("pendingApprovalsDashboardHint")}
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/25 px-3 py-1.5 text-xs font-semibold backdrop-blur-sm transition-colors group-hover:bg-white/35">
                    {t("reviewNow")}
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </CardContent>
            </Card>
          </Link>
        )}

        {/* Stats Cards */}
        <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4 lg:gap-4">
          {statsLoading ? (
            Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-xl" />)
          ) : (
            <>
              {kpis.map(({ label, value, icon: Icon, gradient, shadow }) => (
                <Card
                  key={label}
                  className={`relative border-0 overflow-hidden bg-gradient-to-br ${gradient} text-white shadow-lg ${shadow} transition-transform hover:-translate-y-0.5`}
                >
                  <div className="absolute -top-6 -end-6 h-24 w-24 rounded-full bg-white/15 blur-xl" />
                  <CardContent className="relative p-5">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-white/85">{label}</p>
                        <p className="text-3xl font-bold mt-1 tabular-nums">{value}</p>
                      </div>
                      <div className="rounded-2xl bg-white/20 p-2.5 backdrop-blur-sm">
                        <Icon className="h-7 w-7" />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </>
          )}
        </div>

        <DecisionAnalytics
          stats={stats}
          recentOrders={recentOrders}
        onlineDrivers={onlineDrivers}
        totalDrivers={drivers?.length ?? 0}
        pendingApprovals={pendingCount}
        lowStockItems={lowStockSuggestions ?? []}
        storeSummary={storeSummary}
      />

        {/* ملخص طلبات المتجر الجديدة */}
        <Card className="border-0 overflow-hidden rounded-2xl shadow-md shadow-violet-200/50">
          <CardHeader className="relative bg-gradient-to-l from-violet-700 via-violet-600 to-fuchsia-500 pb-4 text-white">
            <div className="absolute -top-10 -end-8 h-32 w-32 rounded-full bg-white/15 blur-2xl" />
            <CardTitle className="relative flex items-center justify-between gap-3 text-base font-semibold">
              <span className="flex items-center gap-2.5">
                <span className="rounded-xl bg-white/20 p-2 backdrop-blur-sm">
                  <Store className="h-5 w-5" />
                </span>
                <span className="flex flex-col">
                  {t("storeSummaryTitle")}
                  <span className="text-xs font-normal text-white/85">{t("storeSummaryDesc")}</span>
                </span>
              </span>
              <Link href="/store">
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/25 px-3 py-1.5 text-xs font-semibold backdrop-blur-sm transition-colors hover:bg-white/35 cursor-pointer">
                  {t("storeSummaryOpenOrders")}
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </span>
              </Link>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-5">
            {storeLoading ? (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-20 rounded-xl" />
                ))}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="rounded-xl border border-violet-200/70 bg-gradient-to-br from-violet-50 to-fuchsia-50 p-3.5">
                    <p className="text-xs font-medium text-violet-700">{t("storeSummaryNewCount")}</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums text-violet-800">
                      {storeSummary?.newCount ?? 0}
                    </p>
                  </div>
                  <div className="rounded-xl border border-emerald-200/70 bg-gradient-to-br from-emerald-50 to-teal-50 p-3.5">
                    <p className="text-xs font-medium text-emerald-700">{t("storeSummaryRevenue")}</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-800">
                      {(storeSummary?.newRevenue ?? 0).toFixed(3)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-sky-200/70 bg-gradient-to-br from-sky-50 to-blue-50 p-3.5">
                    <p className="text-xs font-medium text-sky-700">{t("storeSummaryItems")}</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums text-sky-800">
                      {storeSummary?.itemsCount ?? 0}
                    </p>
                  </div>
                  <div className="rounded-xl border border-amber-200/70 bg-gradient-to-br from-amber-50 to-yellow-50 p-3.5">
                    <p className="text-xs font-medium text-amber-700">{t("storeSummaryToday")}</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums text-amber-800">
                      {storeSummary?.todayCount ?? 0}
                    </p>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className="border-violet-200 bg-violet-50 text-violet-700">
                    {t("storeSummaryDelivery")}: {storeSummary?.deliveryCount ?? 0}
                  </Badge>
                  <Badge variant="outline" className="border-slate-200 bg-slate-50 text-slate-700">
                    {t("storeSummaryPickup")}: {storeSummary?.pickupCount ?? 0}
                  </Badge>
                  {(storeSummary?.pendingApprovalCount ?? 0) > 0 && (
                    <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-700">
                      {t("storeSummaryPendingApproval")}: {storeSummary?.pendingApprovalCount}
                    </Badge>
                  )}
                </div>

                {(storeSummary?.recent.length ?? 0) === 0 ? (
                  <p className="mt-4 rounded-xl border border-dashed border-slate-200 py-6 text-center text-sm text-muted-foreground">
                    {t("storeSummaryEmpty")}
                  </p>
                ) : (
                  <div className="mt-4 space-y-2">
                    {storeSummary?.recent.map((o) => (
                      <div
                        key={o.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-gradient-to-l from-violet-50/40 to-white p-3 transition-colors hover:border-violet-200"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="rounded-lg bg-violet-100 p-1.5 text-violet-700">
                            <ShoppingBag className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold">{o.orderNumber}</p>
                            <p className="truncate text-xs text-muted-foreground">
                              {o.customerName ?? "—"} · {o.itemsCount} {t("storeSummaryItemsShort")}
                            </p>
                          </div>
                        </div>
                        <div className="text-end shrink-0">
                          <p className="text-sm font-bold tabular-nums text-emerald-700">
                            {o.grandTotal.toFixed(3)}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {new Date(o.createdAt).toLocaleTimeString(language, {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Recent Orders */}
          <div className="lg:col-span-2">
            <Card className="border-0 shadow-md shadow-slate-200/60 rounded-2xl">
              <CardHeader className="pb-3">
                <CardTitle className="text-base font-semibold flex items-center justify-between">
                  {t("recentOrders")}
                  <Link href="/orders">
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline cursor-pointer">
                      {t("viewAll")}
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </span>
                  </Link>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <AsyncState loading={ordersLoading} error={ordersError} empty={!recentOrders.length} onRetry={() => void refetchOrders()} loadingLabel={language === "ar" ? "جارٍ تحميل الطلبات…" : "Loading orders…"} errorLabel={language === "ar" ? "تعذر تحميل الطلبات" : "Unable to load orders"} emptyLabel={t("noData")} retryLabel={language === "ar" ? "إعادة المحاولة" : "Retry"}>
                  <div className="ui-list-content space-y-3">
                    {recentOrders.map((order) => (
                      <div
                        key={order.id}
                        className="flex items-center justify-between p-3 rounded-xl border border-slate-100 bg-gradient-to-l from-slate-50 to-white hover:border-blue-200 transition-colors"
                      >
                        <div>
                          <p className="font-semibold text-sm">{order.orderNumber}</p>
                          <p className="text-xs text-muted-foreground">{order.customerName}</p>
                        </div>
                        <div className="text-left">
                          <span className={`text-xs px-2 py-1 rounded-full font-medium ${statusMap[order.status]?.color}`}>
                            {statusMap[order.status] ? t(statusMap[order.status].labelKey) : order.status}
                          </span>
                          <p className="text-xs text-muted-foreground mt-1">
                            {new Date(order.createdAt).toLocaleDateString(language)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </AsyncState>
              </CardContent>
            </Card>
          </div>

          {/* Drivers Status */}
          <div>
            <Card className="border-0 shadow-md shadow-slate-200/60 rounded-2xl">
              <CardHeader className="pb-3">
                <CardTitle className="text-base font-semibold">{t("drivers")}</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-3 py-2">
                  <div className="rounded-xl bg-gradient-to-br from-emerald-50 to-green-100 border border-emerald-200/60 p-3 text-center">
                    <div className="text-3xl font-bold text-emerald-600 tabular-nums">{onlineDrivers}</div>
                    <p className="text-xs text-emerald-700 mt-1 font-medium">{t("online")}</p>
                  </div>
                  <div className="rounded-xl bg-gradient-to-br from-slate-50 to-slate-100 border border-slate-200/60 p-3 text-center">
                    <div className="text-3xl font-bold text-slate-500 tabular-nums">{(drivers?.length ?? 0) - onlineDrivers}</div>
                    <p className="text-xs text-slate-600 mt-1 font-medium">{t("offline")}</p>
                  </div>
                </div>
                <div className="space-y-2 mt-4">
                  {drivers?.slice(0, 5).map((driver) => (
                    <div
                      key={driver.id}
                      className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-100 bg-gradient-to-l from-slate-50 to-white"
                    >
                      <div className={`w-2 h-2 rounded-full ${driver.isOnline ? "bg-green-500 animate-pulse" : "bg-gray-300"}`} />
                      <span className="text-sm flex-1">{driver.name}</span>
                      <span className={`text-xs ${driver.isActive ? "text-green-600" : "text-red-500"}`}>
                        {driver.isActive ? t("active") : t("inactive")}
                      </span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}

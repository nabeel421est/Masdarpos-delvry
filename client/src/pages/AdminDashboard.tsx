import { useAdminAuth } from "@/hooks/useAdminAuth";
import AdminLayout from "@/components/AdminLayout";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { trpc } from "@/lib/trpc";
import { ArrowUpRight, CheckCircle, ClipboardCheck, Clock, Package, Truck } from "lucide-react";
import { useEffect } from "react";
import { Link, useLocation } from "wouter";
import { useLanguage } from "@/contexts/LanguageContext";
import type { TranslationKey } from "@/i18n/translations";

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
  const { data: orders, isLoading: ordersLoading } = trpc.orders.listAll.useQuery(undefined, { refetchInterval: 10000 });
  const { data: drivers } = trpc.drivers.list.useQuery(undefined, { refetchInterval: 15000 });
  const { data: pendingApprovals } = trpc.orders.pendingApprovalsCount.useQuery(undefined, {
    refetchInterval: 15000,
  });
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
      <div className="p-6 space-y-6">
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-l from-blue-700 via-blue-600 to-sky-500 p-6 text-white shadow-lg shadow-blue-200/60">
          <div className="absolute -top-10 -start-10 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
          <div className="absolute -bottom-14 end-10 h-44 w-44 rounded-full bg-sky-300/20 blur-3xl" />
          <h2 className="relative text-2xl font-bold">{t("dashboard")}</h2>
          <p className="relative text-sm mt-1 text-blue-100">{t("systemDescription")}</p>
        </div>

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
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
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
                {ordersLoading ? (
                  <div className="space-y-3">
                    {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-14 rounded-lg" />)}
                  </div>
                ) : recentOrders.length === 0 ? (
                  <p className="text-center text-muted-foreground py-8">{t("noData")}</p>
                ) : (
                  <div className="space-y-3">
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
                )}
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

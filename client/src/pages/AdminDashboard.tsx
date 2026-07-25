import { useAdminAuth } from "@/hooks/useAdminAuth";
import AdminLayout from "@/components/AdminLayout";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { trpc } from "@/lib/trpc";
import { CheckCircle, Clock, Package, Truck, Users, XCircle } from "lucide-react";
import { useEffect } from "react";
import { useLocation } from "wouter";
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
    if (!loading && !isAuthenticated) navigate("/");
  }, [isAuthenticated, loading, navigate]);

  const { data: stats, isLoading: statsLoading } = trpc.orders.stats.useQuery(undefined, { refetchInterval: 10000 });
  const { data: orders, isLoading: ordersLoading } = trpc.orders.listAll.useQuery(undefined, { refetchInterval: 10000 });
  const { data: drivers } = trpc.drivers.list.useQuery(undefined, { refetchInterval: 15000 });

  const recentOrders = orders?.slice(0, 5) ?? [];
  const onlineDrivers = drivers?.filter((d) => d.isOnline).length ?? 0;

  return (
    <AdminLayout>
      <div className="p-6 space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-foreground">{t("dashboard")}</h2>
          <p className="text-muted-foreground text-sm mt-1">{t("systemDescription")}</p>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {statsLoading ? (
            Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-xl" />)
          ) : (
            <>
              <Card className="border-0 shadow-sm bg-blue-50">
                <CardContent className="p-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-blue-600 font-medium">{t("totalOrders")}</p>
                      <p className="text-3xl font-bold text-blue-700 mt-1">{stats?.total ?? 0}</p>
                    </div>
                    <Package className="h-10 w-10 text-blue-400" />
                  </div>
                </CardContent>
              </Card>
              <Card className="border-0 shadow-sm bg-yellow-50">
                <CardContent className="p-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-yellow-600 font-medium">{t("newOrders")}</p>
                      <p className="text-3xl font-bold text-yellow-700 mt-1">{stats?.new ?? 0}</p>
                    </div>
                    <Clock className="h-10 w-10 text-yellow-400" />
                  </div>
                </CardContent>
              </Card>
              <Card className="border-0 shadow-sm bg-orange-50">
                <CardContent className="p-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-orange-600 font-medium">{t("inDelivery")}</p>
                      <p className="text-3xl font-bold text-orange-700 mt-1">{stats?.in_delivery ?? 0}</p>
                    </div>
                    <Truck className="h-10 w-10 text-orange-400" />
                  </div>
                </CardContent>
              </Card>
              <Card className="border-0 shadow-sm bg-green-50">
                <CardContent className="p-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-green-600 font-medium">{t("statusDelivered")}</p>
                      <p className="text-3xl font-bold text-green-700 mt-1">{stats?.delivered ?? 0}</p>
                    </div>
                    <CheckCircle className="h-10 w-10 text-green-400" />
                  </div>
                </CardContent>
              </Card>
            </>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Recent Orders */}
          <div className="lg:col-span-2">
            <Card className="border-0 shadow-sm">
              <CardHeader className="pb-3">
                <CardTitle className="text-base font-semibold">{t("recentOrders")}</CardTitle>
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
                      <div key={order.id} className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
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
            <Card className="border-0 shadow-sm">
              <CardHeader className="pb-3">
                <CardTitle className="text-base font-semibold">{t("drivers")}</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-center py-4">
                  <div className="text-4xl font-bold text-primary">{onlineDrivers}</div>
                  <p className="text-sm text-muted-foreground mt-1">{t("online")}</p>
                  <div className="text-2xl font-bold text-muted-foreground mt-3">{(drivers?.length ?? 0) - onlineDrivers}</div>
                  <p className="text-sm text-muted-foreground mt-1">{t("offline")}</p>
                </div>
                <div className="space-y-2 mt-4">
                  {drivers?.slice(0, 5).map((driver) => (
                    <div key={driver.id} className="flex items-center gap-2 p-2 rounded-lg bg-muted/50">
                      <div className={`w-2 h-2 rounded-full ${driver.isOnline ? "bg-green-500" : "bg-gray-300"}`} />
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

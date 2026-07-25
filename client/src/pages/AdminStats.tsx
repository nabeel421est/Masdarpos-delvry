import { useAdminAuth } from "@/hooks/useAdminAuth";
import AdminLayout from "@/components/AdminLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { trpc } from "@/lib/trpc";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from "recharts";
import { Medal, Package, Star, Trophy } from "lucide-react";
import { useEffect } from "react";
import { useLocation } from "wouter";
import { useLanguage } from "@/contexts/LanguageContext";

const COLORS = ["#3b82f6", "#f59e0b", "#f97316", "#22c55e", "#ef4444"];

export default function AdminStats() {
  const { isAuthenticated, loading } = useAdminAuth();
  const [, navigate] = useLocation();
  const { t, language } = useLanguage();

  useEffect(() => {
    if (!loading && !isAuthenticated) navigate("/");
  }, [isAuthenticated, loading, navigate]);

  const { data: stats } = trpc.orders.stats.useQuery(undefined, { refetchInterval: 30000 });
  const { data: orders } = trpc.orders.listAll.useQuery(undefined, { refetchInterval: 30000 });
  const { data: drivers } = trpc.drivers.list.useQuery();
  const { data: topDrivers } = trpc.ratings.topDrivers.useQuery(undefined, { refetchInterval: 30000 });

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
        <div>
          <h2 className="text-2xl font-bold">{t("stats")}</h2>
          <p className="text-muted-foreground text-sm mt-1">{t("statsDescription")}</p>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {stats && [
            { label: t("totalOrders"), value: stats.total, color: "text-blue-600", bg: "bg-blue-50" },
            { label: t("statusNew"), value: stats.new, color: "text-blue-500", bg: "bg-blue-50" },
            { label: t("statusInDelivery"), value: stats.in_delivery, color: "text-orange-600", bg: "bg-orange-50" },
            { label: t("statusDelivered"), value: stats.delivered, color: "text-green-600", bg: "bg-green-50" },
            { label: t("statusCancelled"), value: stats.cancelled, color: "text-red-600", bg: "bg-red-50" },
          ].map(({ label, value, color, bg }) => (
            <Card key={label} className={`border-0 shadow-sm ${bg}`}>
              <CardContent className="p-4 text-center">
                <p className={`text-3xl font-bold ${color}`}>{value}</p>
                <p className="text-xs text-muted-foreground mt-1">{label}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* أفضل المندوبين */}
        <Card className="border-0 shadow-sm">
          <CardHeader>
            <CardTitle className="text-base inline-flex items-center gap-2">
              <Trophy className="h-4 w-4 text-amber-500" />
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
                    className={`flex items-center justify-between p-3 rounded-lg ${
                      index === 0 ? "bg-amber-50 border border-amber-200" : "bg-muted/40"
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
          <Card className="border-0 shadow-sm">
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
          <Card className="border-0 shadow-sm">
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
      </div>
    </AdminLayout>
  );
}

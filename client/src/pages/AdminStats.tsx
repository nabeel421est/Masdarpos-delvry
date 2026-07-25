import { useAdminAuth } from "@/hooks/useAdminAuth";
import AdminLayout from "@/components/AdminLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { trpc } from "@/lib/trpc";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from "recharts";
import { useEffect } from "react";
import { useLocation } from "wouter";

const COLORS = ["#3b82f6", "#f59e0b", "#f97316", "#22c55e", "#ef4444"];

export default function AdminStats() {
  const { isAuthenticated, loading } = useAdminAuth();
  const [, navigate] = useLocation();

  useEffect(() => {
    if (!loading && !isAuthenticated) navigate("/");
  }, [isAuthenticated, loading, navigate]);

  const { data: stats } = trpc.orders.stats.useQuery(undefined, { refetchInterval: 30000 });
  const { data: orders } = trpc.orders.listAll.useQuery(undefined, { refetchInterval: 30000 });
  const { data: drivers } = trpc.drivers.list.useQuery();

  const pieData = stats
    ? [
        { name: "جديد", value: stats.new },
        { name: "مقبول", value: stats.accepted },
        { name: "قيد التوصيل", value: stats.in_delivery },
        { name: "تم التسليم", value: stats.delivered },
        { name: "ملغي", value: stats.cancelled },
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
          <h2 className="text-2xl font-bold">الإحصائيات والتقارير</h2>
          <p className="text-muted-foreground text-sm mt-1">تحليل شامل لأداء النظام</p>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {stats && [
            { label: "الإجمالي", value: stats.total, color: "text-blue-600", bg: "bg-blue-50" },
            { label: "جديد", value: stats.new, color: "text-blue-500", bg: "bg-blue-50" },
            { label: "قيد التوصيل", value: stats.in_delivery, color: "text-orange-600", bg: "bg-orange-50" },
            { label: "تم التسليم", value: stats.delivered, color: "text-green-600", bg: "bg-green-50" },
            { label: "ملغي", value: stats.cancelled, color: "text-red-600", bg: "bg-red-50" },
          ].map(({ label, value, color, bg }) => (
            <Card key={label} className={`border-0 shadow-sm ${bg}`}>
              <CardContent className="p-4 text-center">
                <p className={`text-3xl font-bold ${color}`}>{value}</p>
                <p className="text-xs text-muted-foreground mt-1">{label}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Pie Chart */}
          <Card className="border-0 shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">توزيع حالات الطلبات</CardTitle>
            </CardHeader>
            <CardContent>
              {pieData.length === 0 ? (
                <p className="text-center text-muted-foreground py-12">لا توجد بيانات</p>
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
              <CardTitle className="text-base">أداء المندوبين</CardTitle>
            </CardHeader>
            <CardContent>
              {driverStats.length === 0 ? (
                <p className="text-center text-muted-foreground py-12">لا توجد بيانات</p>
              ) : (
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={driverStats} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis type="number" />
                    <YAxis type="category" dataKey="name" width={80} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="orders" name="إجمالي الطلبات" fill="#3b82f6" radius={[0, 4, 4, 0]} />
                    <Bar dataKey="delivered" name="تم التسليم" fill="#22c55e" radius={[0, 4, 4, 0]} />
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


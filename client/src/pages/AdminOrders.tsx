import { useAdminAuth } from "@/hooks/useAdminAuth";
import AdminLayout from "@/components/AdminLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { trpc } from "@/lib/trpc";
import { CheckCircle, Package, XCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";

const statusMap: Record<string, { label: string; color: string }> = {
  new: { label: "جديد", color: "bg-blue-100 text-blue-700 border-blue-200" },
  accepted: { label: "مقبول", color: "bg-yellow-100 text-yellow-700 border-yellow-200" },
  in_delivery: { label: "قيد التوصيل", color: "bg-orange-100 text-orange-700 border-orange-200" },
  delivered: { label: "تم التسليم", color: "bg-green-100 text-green-700 border-green-200" },
  cancelled: { label: "ملغي", color: "bg-red-100 text-red-700 border-red-200" },
};

export default function AdminOrders() {
  const { isAuthenticated, loading } = useAdminAuth();
  const [, navigate] = useLocation();
  const [selectedOrder, setSelectedOrder] = useState<any>(null);
  const [selectedDriverId, setSelectedDriverId] = useState<string>("");
  const [filterStatus, setFilterStatus] = useState<string>("all");

  useEffect(() => {
    if (!loading && !isAuthenticated) navigate("/");
  }, [isAuthenticated, loading, navigate]);

  const utils = trpc.useUtils();
  const { data: orders, isLoading } = trpc.orders.listAll.useQuery(undefined, { refetchInterval: 8000 });
  const { data: drivers } = trpc.drivers.list.useQuery();
  const acceptMutation = trpc.orders.adminAccept.useMutation({
    onSuccess: () => {
      toast.success("تم قبول الطلب بنجاح");
      utils.orders.listAll.invalidate();
      setSelectedOrder(null);
    },
    onError: (e) => toast.error(e.message),
  });
  const cancelMutation = trpc.orders.cancel.useMutation({
    onSuccess: () => {
      toast.success("تم إلغاء الطلب");
      utils.orders.listAll.invalidate();
      setSelectedOrder(null);
    },
    onError: (e) => toast.error(e.message),
  });

  const filtered = orders?.filter((o) => filterStatus === "all" || o.status === filterStatus) ?? [];
  const activeDrivers = drivers?.filter((d) => d.isActive) ?? [];

  return (
    <AdminLayout>
      <div className="p-6 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold">إدارة الطلبات</h2>
            <p className="text-muted-foreground text-sm mt-1">عرض وإدارة جميع الطلبات</p>
          </div>
          <Select value={filterStatus} onValueChange={setFilterStatus}>
            <SelectTrigger className="w-44">
              <SelectValue placeholder="تصفية حسب الحالة" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">جميع الطلبات</SelectItem>
              <SelectItem value="new">جديد</SelectItem>
              <SelectItem value="accepted">مقبول</SelectItem>
              <SelectItem value="in_delivery">قيد التوصيل</SelectItem>
              <SelectItem value="delivered">تم التسليم</SelectItem>
              <SelectItem value="cancelled">ملغي</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {isLoading ? (
          <div className="space-y-3">
            {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-20 rounded-xl" />)}
          </div>
        ) : filtered.length === 0 ? (
          <Card className="border-0 shadow-sm">
            <CardContent className="py-16 text-center">
              <Package className="h-12 w-12 text-muted-foreground mx-auto mb-3" />
              <p className="text-muted-foreground">لا توجد طلبات</p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {filtered.map((order) => (
              <Card
                key={order.id}
                className="border-0 shadow-sm cursor-pointer hover:shadow-md transition-shadow"
                onClick={() => setSelectedOrder(order)}
              >
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-bold text-primary">{order.orderNumber}</span>
                        <span className={`text-xs px-2 py-0.5 rounded-full border font-medium ${statusMap[order.status]?.color}`}>
                          {statusMap[order.status]?.label}
                        </span>
                      </div>
                      <p className="text-sm font-medium">{order.customerName} — {order.customerPhone}</p>
                      <p className="text-xs text-muted-foreground mt-1 truncate">📍 {order.deliveryAddress}</p>
                      {order.driverName && (
                        <p className="text-xs text-blue-600 mt-1">🚗 المندوب: {order.driverName}</p>
                      )}
                    </div>
                    <div className="text-left flex-shrink-0">
                      <p className="text-xs text-muted-foreground">
                        {new Date(order.createdAt).toLocaleDateString("ar")}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(order.createdAt).toLocaleTimeString("ar", { hour: "2-digit", minute: "2-digit" })}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Order Detail Dialog */}
      <Dialog open={!!selectedOrder} onOpenChange={() => setSelectedOrder(null)}>
        <DialogContent className="max-w-lg" dir="rtl">
          <DialogHeader>
            <DialogTitle>تفاصيل الطلب {selectedOrder?.orderNumber}</DialogTitle>
          </DialogHeader>
          {selectedOrder && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="bg-muted/50 rounded-lg p-3">
                  <p className="text-muted-foreground text-xs mb-1">العميل</p>
                  <p className="font-semibold">{selectedOrder.customerName}</p>
                  <p className="text-muted-foreground">{selectedOrder.customerPhone}</p>
                </div>
                <div className="bg-muted/50 rounded-lg p-3">
                  <p className="text-muted-foreground text-xs mb-1">الحالة</p>
                  <span className={`text-xs px-2 py-1 rounded-full border font-medium ${statusMap[selectedOrder.status]?.color}`}>
                    {statusMap[selectedOrder.status]?.label}
                  </span>
                </div>
                <div className="bg-muted/50 rounded-lg p-3 col-span-2">
                  <p className="text-muted-foreground text-xs mb-1">المنتجات</p>
                  <p className="font-medium">{selectedOrder.products}</p>
                </div>
                <div className="bg-muted/50 rounded-lg p-3">
                  <p className="text-muted-foreground text-xs mb-1">عنوان الاستلام</p>
                  <p className="font-medium">{selectedOrder.pickupAddress}</p>
                </div>
                <div className="bg-muted/50 rounded-lg p-3">
                  <p className="text-muted-foreground text-xs mb-1">عنوان التوصيل</p>
                  <p className="font-medium">{selectedOrder.deliveryAddress}</p>
                </div>
                {selectedOrder.notes && (
                  <div className="bg-muted/50 rounded-lg p-3 col-span-2">
                    <p className="text-muted-foreground text-xs mb-1">ملاحظات</p>
                    <p>{selectedOrder.notes}</p>
                  </div>
                )}
              </div>

              {selectedOrder.status === "new" && (
                <div className="space-y-3 pt-2 border-t">
                  <div>
                    <label className="text-sm font-medium mb-2 block">تعيين مندوب (اختياري)</label>
                    <Select value={selectedDriverId} onValueChange={setSelectedDriverId}>
                      <SelectTrigger>
                        <SelectValue placeholder="اختر مندوباً أو اتركه فارغاً" />
                      </SelectTrigger>
                      <SelectContent>
                        {activeDrivers.map((d) => (
                          <SelectItem key={d.id} value={String(d.id)}>
                            {d.name} — {d.isOnline ? "متصل ✓" : "غير متصل"}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      className="flex-1"
                      onClick={() =>
                        acceptMutation.mutate({
                          orderId: selectedOrder.id,
                          driverId: selectedDriverId ? Number(selectedDriverId) : undefined,
                        })
                      }
                      disabled={acceptMutation.isPending}
                    >
                      <CheckCircle className="h-4 w-4 ml-2" />
                      قبول الطلب
                    </Button>
                    <Button
                      variant="destructive"
                      onClick={() => cancelMutation.mutate({ orderId: selectedOrder.id })}
                      disabled={cancelMutation.isPending}
                    >
                      <XCircle className="h-4 w-4 ml-2" />
                      إلغاء
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}

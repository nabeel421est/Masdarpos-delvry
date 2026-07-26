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
import { buildWhatsAppUrl } from "@/lib/whatsapp";
import { AlertTriangle, ArrowLeftRight, CheckCircle, Clock, History, MessageCircle, Package, Phone, User, XCircle } from "lucide-react";
import { useEffect, useState } from "react";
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

export default function AdminOrders() {
  const { isAuthenticated, loading } = useAdminAuth();
  const [, navigate] = useLocation();
  const { t, dir, language } = useLanguage();
  const [selectedOrder, setSelectedOrder] = useState<any>(null);
  const [selectedDriverId, setSelectedDriverId] = useState<string>("");
  const [reassignDriverId, setReassignDriverId] = useState<string>("");
  const [reassignOpen, setReassignOpen] = useState(false);
  const [filterStatus, setFilterStatus] = useState<string>("all");

  useEffect(() => {
    if (!loading && !isAuthenticated) navigate("/");
  }, [isAuthenticated, loading, navigate]);

  const utils = trpc.useUtils();
  const { data: orders, isLoading } = trpc.orders.listAll.useQuery(undefined, { refetchInterval: 8000 });
  const { data: drivers } = trpc.drivers.list.useQuery();
  // الطلبات المقبولة المتأخرة عن بدء التوصيل (المدة من الإعدادات)
  const { data: delayedData } = trpc.orders.delayedOrders.useQuery(undefined, { refetchInterval: 60000 });
  const delayedOrders = delayedData?.orders;
  const delayThreshold = delayedData?.thresholdMinutes ?? 15;
  const delayedIds = new Set((delayedOrders ?? []).map((d) => d.id));
  // سجل تحويلات الطلب المفتوح
  const { data: reassignHistory } = trpc.orders.reassignmentHistory.useQuery(
    { orderId: selectedOrder?.id ?? 0 },
    { enabled: !!selectedOrder }
  );
  const acceptMutation = trpc.orders.adminAccept.useMutation({
    onSuccess: () => {
      toast.success(t("orderAccepted"));
      utils.orders.listAll.invalidate();
      setSelectedOrder(null);
    },
    onError: (e) => toast.error(e.message),
  });
  const cancelMutation = trpc.orders.cancel.useMutation({
    onSuccess: () => {
      toast.success(t("orderCancelled"));
      utils.orders.listAll.invalidate();
      setSelectedOrder(null);
    },
    onError: (e) => toast.error(e.message),
  });
  const reassignMutation = trpc.orders.reassign.useMutation({
    onSuccess: () => {
      toast.success(t("reassignSuccess"));
      utils.orders.listAll.invalidate();
      setReassignOpen(false);
      setReassignDriverId("");
      setSelectedOrder(null);
    },
    onError: (e) => toast.error(e.message),
  });

  const filtered = orders?.filter((o) => filterStatus === "all" || o.status === filterStatus) ?? [];
  const activeDrivers = drivers?.filter((d) => d.isActive) ?? [];

  return (
    <AdminLayout>
      <div className="p-6 space-y-6">
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-l from-blue-700 via-blue-600 to-sky-500 p-6 text-white shadow-lg shadow-blue-200/60 flex items-center justify-between flex-wrap gap-3">
          <div className="absolute -top-10 -start-10 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
          <div className="relative">
            <h2 className="text-2xl font-bold">{t("orders")}</h2>
            <p className="text-sm mt-1 text-blue-100">{t("ordersHistory")}</p>
          </div>
          <Select value={filterStatus} onValueChange={setFilterStatus}>
            <SelectTrigger className="relative w-44 bg-white/95 text-foreground border-0 shadow-sm">
              <SelectValue placeholder={t("allStatuses")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("allStatuses")}</SelectItem>
              <SelectItem value="new">{t("statusNew")}</SelectItem>
              <SelectItem value="accepted">{t("statusAccepted")}</SelectItem>
              <SelectItem value="in_delivery">{t("statusInDelivery")}</SelectItem>
              <SelectItem value="delivered">{t("statusDelivered")}</SelectItem>
              <SelectItem value="cancelled">{t("statusCancelled")}</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* تنبيه الطلبات المتأخرة عن بدء التوصيل */}
        {delayedOrders && delayedOrders.length > 0 && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-red-700 text-sm">
                {t("delayedOrdersAlertDynamic").replace("{minutes}", String(delayThreshold))} ({delayedOrders.length})
              </p>
              <div className="mt-2 space-y-1">
                {delayedOrders.map((d) => (
                  <p key={d.id} className="text-xs text-red-600">
                    <span className="font-bold">{d.orderNumber}</span>
                    {d.driverName ? ` — ${t("driver")}: ${d.driverName}` : ""}
                    {d.delayMinutes != null ? ` — ${t("delayedSince")} ${d.delayMinutes} ${t("minutesUnit")}` : ""}
                  </p>
                ))}
              </div>
            </div>
          </div>
        )}

        {isLoading ? (
          <div className="space-y-3">
            {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-20 rounded-xl" />)}
          </div>
        ) : filtered.length === 0 ? (
          <Card className="border-0 shadow-sm">
            <CardContent className="py-16 text-center">
              <Package className="h-12 w-12 text-muted-foreground mx-auto mb-3" />
              <p className="text-muted-foreground">{t("noData")}</p>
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
                          {statusMap[order.status] ? t(statusMap[order.status].labelKey) : order.status}
                        </span>
                        {delayedIds.has(order.id) && (
                          <span className="text-xs px-2 py-0.5 rounded-full border font-medium bg-red-100 text-red-700 border-red-200 inline-flex items-center gap-1 animate-pulse">
                            <Clock className="h-3 w-3" />
                            {t("delayedBadge")}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-medium flex items-center gap-1">
                          <User className="h-3.5 w-3.5 text-muted-foreground" />
                          {order.customerName}
                        </p>
                        {order.customerPhone && (
                          <a
                            href={`tel:${order.customerPhone}`}
                            dir="ltr"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-primary bg-primary/10 hover:bg-primary/20 rounded-full px-2 py-0.5 transition-colors"
                          >
                            <Phone className="h-3 w-3" />
                            {order.customerPhone}
                          </a>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground mt-1 truncate">
                        <span className={`inline-block rounded-full px-1.5 py-0.5 me-1 text-[10px] font-semibold ${order.fulfillmentType === "pickup" ? "bg-amber-100 text-amber-700" : "bg-sky-100 text-sky-700"}`}>
                          {order.fulfillmentType === "pickup" ? t("pickupFromStore") : t("deliverOrder")}
                        </span>
                        📍 {order.deliveryAddress}
                      </p>
                      {order.driverName && (
                        <p className="text-xs text-blue-600 mt-1">🚗 {t("driver")}: {order.driverName}</p>
                      )}
                    </div>
                    <div className="text-left flex-shrink-0">
                      <p className="text-xs text-muted-foreground">
                        {new Date(order.createdAt).toLocaleDateString(language)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(order.createdAt).toLocaleTimeString(language, { hour: "2-digit", minute: "2-digit" })}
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
        <DialogContent className="max-w-lg" dir={dir}>
          <DialogHeader>
            <DialogTitle>{t("orderDetails")} {selectedOrder?.orderNumber}</DialogTitle>
          </DialogHeader>
          {selectedOrder && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="bg-muted/50 rounded-lg p-3">
                  <p className="text-muted-foreground text-xs mb-1">{t("customer")}</p>
                  <p className="font-semibold">{selectedOrder.customerName}</p>
                  {selectedOrder.customerPhone ? (
                    <a
                      href={`tel:${selectedOrder.customerPhone}`}
                      dir="ltr"
                      className="inline-flex items-center gap-1 text-primary font-semibold hover:underline mt-1"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      {selectedOrder.customerPhone}
                    </a>
                  ) : (
                    <p className="text-muted-foreground">—</p>
                  )}
                </div>
                <div className="bg-muted/50 rounded-lg p-3">
                  <p className="text-muted-foreground text-xs mb-1">{t("status")}</p>
                  <span className={`text-xs px-2 py-1 rounded-full border font-medium ${statusMap[selectedOrder.status]?.color}`}>
                    {statusMap[selectedOrder.status] ? t(statusMap[selectedOrder.status].labelKey) : selectedOrder.status}
                  </span>
                </div>
                <div className="bg-muted/50 rounded-lg p-3 col-span-2">
                  <p className="text-muted-foreground text-xs mb-1">{t("items")}</p>
                  <p className="font-medium">{selectedOrder.products}</p>
                </div>
                <div className="bg-muted/50 rounded-lg p-3">
                  <p className="text-muted-foreground text-xs mb-1">{t("fulfillmentType")}</p>
                  <p className="font-medium">
                    {selectedOrder.fulfillmentType === "pickup" ? t("pickupFromStore") : t("deliverOrder")}
                  </p>
                </div>
                <div className="bg-muted/50 rounded-lg p-3">
                  <p className="text-muted-foreground text-xs mb-1">{t("pickupAddress")}</p>
                  <p className="font-medium">{selectedOrder.pickupAddress}</p>
                </div>
                <div className="bg-muted/50 rounded-lg p-3">
                  <p className="text-muted-foreground text-xs mb-1">{t("deliveryAddress")}</p>
                  <p className="font-medium">{selectedOrder.deliveryAddress}</p>
                </div>
                {selectedOrder.notes && (
                  <div className="bg-muted/50 rounded-lg p-3 col-span-2">
                    <p className="text-muted-foreground text-xs mb-1">{t("notes")}</p>
                    <p>{selectedOrder.notes}</p>
                  </div>
                )}
                {selectedOrder.customerAddress && (
                  <div className="bg-muted/50 rounded-lg p-3 col-span-2">
                    <p className="text-muted-foreground text-xs mb-1">{t("detailedAddress")}</p>
                    <p className="font-medium">{selectedOrder.customerAddress}</p>
                  </div>
                )}
                {selectedOrder.customerLat != null && selectedOrder.customerLng != null && (
                  <div className="bg-muted/50 rounded-lg p-3 col-span-2">
                    <p className="text-muted-foreground text-xs mb-1">{t("customerLocation")}</p>
                    <a
                      href={`https://www.google.com/maps?q=${selectedOrder.customerLat},${selectedOrder.customerLng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-primary font-semibold hover:underline"
                    >
                      📍 {t("openInMaps")}
                    </a>
                  </div>
                )}
                {selectedOrder.invoiceNumber && (
                  <div className="bg-muted/50 rounded-lg p-3">
                    <p className="text-muted-foreground text-xs mb-1">{t("invoiceNumber")}</p>
                    <p className="font-semibold" dir="ltr">{selectedOrder.invoiceNumber}</p>
                  </div>
                )}
                {selectedOrder.paymentMethod && (
                  <div className="bg-muted/50 rounded-lg p-3">
                    <p className="text-muted-foreground text-xs mb-1">{t("paymentMethod")}</p>
                    <p className="font-semibold">
                      {selectedOrder.paymentMethod === "deferred" && t("payDeferred")}
                      {selectedOrder.paymentMethod === "card" && t("payCard")}
                      {selectedOrder.paymentMethod === "benefit" && t("payBenefit")}
                      {selectedOrder.paymentMethod === "cash" && t("payCash")}
                    </p>
                  </div>
                )}
              </div>

              {/* أزرار تواصل واتساب السريع للإدارة مع العميل والمندوب */}
              {(selectedOrder.customerPhone || selectedOrder.driverPhone) && (
                <div className="pt-2 border-t space-y-2">
                  <p className="text-sm font-medium inline-flex items-center gap-2">
                    <MessageCircle className="h-4 w-4 text-green-600" />
                    {t("adminQuickContact")}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {selectedOrder.customerPhone && (
                      <a
                        href={buildWhatsAppUrl(
                          selectedOrder.customerPhone,
                          t("whatsappPrefillAdminCustomer").replace("{orderNumber}", selectedOrder.orderNumber)
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-w-0"
                      >
                        <Button
                          size="sm"
                          variant="outline"
                          className="w-full bg-green-50 border-green-300 text-green-700 hover:bg-green-100 hover:text-green-800"
                        >
                          <MessageCircle className="w-3.5 h-3.5 me-1 shrink-0" />
                          <span className="truncate text-xs">{t("whatsappContactCustomer")}</span>
                        </Button>
                      </a>
                    )}
                    {selectedOrder.driverPhone && (
                      <a
                        href={buildWhatsAppUrl(
                          selectedOrder.driverPhone,
                          t("whatsappPrefillAdminDriver").replace("{orderNumber}", selectedOrder.orderNumber)
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-w-0"
                      >
                        <Button
                          size="sm"
                          variant="outline"
                          className="w-full bg-green-50 border-green-300 text-green-700 hover:bg-green-100 hover:text-green-800"
                        >
                          <MessageCircle className="w-3.5 h-3.5 me-1 shrink-0" />
                          <span className="truncate text-xs">{t("whatsappContactDriver")}</span>
                        </Button>
                      </a>
                    )}
                  </div>
                </div>
              )}

              {/* سجل تحويلات الطلب بين المناديب */}
              {reassignHistory && reassignHistory.length > 0 && (
                <div className="pt-2 border-t">
                  <p className="text-sm font-medium inline-flex items-center gap-2 mb-2">
                    <History className="h-4 w-4 text-amber-600" />
                    {t("transferHistory")}
                  </p>
                  <div className="space-y-2">
                    {reassignHistory.map((r) => (
                      <div key={r.id} className="rounded-lg bg-amber-50 border border-amber-100 p-2.5 text-xs">
                        <p className="font-medium text-amber-800">
                          {r.fromDriverName ?? t("noDriver")} ← {r.toDriverName ?? "—"}
                        </p>
                        <p className="text-muted-foreground mt-0.5" dir="ltr" style={{ textAlign: dir === "rtl" ? "right" : "left" }}>
                          {new Date(r.createdAt).toLocaleString(language, {
                            year: "numeric",
                            month: "2-digit",
                            day: "2-digit",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {selectedOrder.status === "new" && (
                <div className="space-y-3 pt-2 border-t">
                  <div>
                    <label className="text-sm font-medium mb-2 block">{t("assignDriver")}</label>
                    <Select value={selectedDriverId} onValueChange={setSelectedDriverId}>
                      <SelectTrigger>
                        <SelectValue placeholder={t("selectDriver")} />
                      </SelectTrigger>
                      <SelectContent>
                        {activeDrivers.map((d) => (
                          <SelectItem key={d.id} value={String(d.id)}>
                            {d.name} — {d.isOnline ? `${t("online")} ✓` : t("offline")}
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
                      <CheckCircle className="h-4 w-4 me-2" />
                      {t("acceptOrder")}
                    </Button>
                    <Button
                      variant="destructive"
                      onClick={() => cancelMutation.mutate({ orderId: selectedOrder.id })}
                      disabled={cancelMutation.isPending}
                    >
                      <XCircle className="h-4 w-4 me-2" />
                      {t("cancel")}
                    </Button>
                  </div>
                </div>
              )}

              {/* إعادة إسناد الطلب لمندوب آخر (للطلبات المقبولة أو قيد التوصيل) */}
              {(selectedOrder.status === "accepted" || selectedOrder.status === "in_delivery") && (
                <div className="space-y-3 pt-2 border-t">
                  {!reassignOpen ? (
                    <Button
                      variant="outline"
                      className="w-full border-amber-300 text-amber-700 hover:bg-amber-50"
                      onClick={() => setReassignOpen(true)}
                    >
                      <ArrowLeftRight className="h-4 w-4 me-2" />
                      {t("reassignDriver")}
                    </Button>
                  ) : (
                    <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50/50 p-3">
                      <p className="text-sm font-medium inline-flex items-center gap-2">
                        <ArrowLeftRight className="h-4 w-4 text-amber-600" />
                        {t("reassignDriver")}
                      </p>
                      {selectedOrder.driverName && (
                        <p className="text-xs text-muted-foreground">
                          {t("currentDriver")}: <span className="font-semibold text-foreground">{selectedOrder.driverName}</span>
                        </p>
                      )}
                      <p className="text-xs text-muted-foreground">{t("reassignHint")}</p>
                      <Select value={reassignDriverId} onValueChange={setReassignDriverId}>
                        <SelectTrigger className="bg-white">
                          <SelectValue placeholder={t("selectDriver")} />
                        </SelectTrigger>
                        <SelectContent>
                          {activeDrivers
                            .filter((d) => d.id !== selectedOrder.driverId)
                            .map((d) => (
                              <SelectItem key={d.id} value={String(d.id)}>
                                {d.name} — {d.isOnline ? `${t("online")} ✓` : t("offline")}
                              </SelectItem>
                            ))}
                        </SelectContent>
                      </Select>
                      <div className="flex gap-2">
                        <Button
                          className="flex-1 bg-amber-600 hover:bg-amber-700 text-white"
                          disabled={!reassignDriverId || reassignMutation.isPending}
                          onClick={() =>
                            reassignMutation.mutate({
                              orderId: selectedOrder.id,
                              newDriverId: Number(reassignDriverId),
                            })
                          }
                        >
                          <CheckCircle className="h-4 w-4 me-2" />
                          {t("confirmReassign")}
                        </Button>
                        <Button
                          variant="outline"
                          onClick={() => {
                            setReassignOpen(false);
                            setReassignDriverId("");
                          }}
                        >
                          {t("cancel")}
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}

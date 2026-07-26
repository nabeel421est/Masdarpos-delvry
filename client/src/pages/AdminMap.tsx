import { useAdminAuth } from "@/hooks/useAdminAuth";
import AdminLayout from "@/components/AdminLayout";
import { MapView } from "@/components/Map";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { trpc } from "@/lib/trpc";
import { haversineKm, formatDistance } from "@/lib/geo";
import { useEffect, useRef } from "react";
import { useLocation } from "wouter";
import { useLanguage } from "@/contexts/LanguageContext";

export default function AdminMap() {
  const { isAuthenticated, loading } = useAdminAuth();
  const [, navigate] = useLocation();
  const { t } = useLanguage();
  const mapRef = useRef<google.maps.Map | null>(null);
  const markersRef = useRef<Map<number, google.maps.marker.AdvancedMarkerElement>>(new Map());
  const customerMarkersRef = useRef<Map<number, google.maps.marker.AdvancedMarkerElement>>(new Map());

  useEffect(() => {
    if (!loading && !isAuthenticated) navigate("/");
  }, [isAuthenticated, loading, navigate]);

  const { data: drivers } = trpc.drivers.getOnlineDrivers.useQuery(undefined, {
    refetchInterval: 5000,
  });
  const { data: orders } = trpc.orders.listAll.useQuery(undefined, {
    refetchInterval: 10000,
  });

  // تحديث markers المندوبين على الخريطة
  useEffect(() => {
    if (!mapRef.current || !drivers) return;
    const map = mapRef.current;

    // إزالة markers القديمة
    markersRef.current.forEach((marker) => {
      marker.map = null;
    });
    markersRef.current.clear();

    // إضافة markers جديدة
    drivers.forEach((driver) => {
      if (!driver.currentLat || !driver.currentLng) return;
      const lat = Number(driver.currentLat);
      const lng = Number(driver.currentLng);
      if (isNaN(lat) || isNaN(lng)) return;

      const el = document.createElement("div");
      el.innerHTML = `
        <div style="background:#1d4ed8;color:white;padding:6px 10px;border-radius:20px;font-size:12px;font-weight:600;box-shadow:0 2px 8px rgba(0,0,0,0.3);white-space:nowrap;font-family:Cairo,sans-serif">
          🚗 ${driver.name}
        </div>`;

      const marker = new google.maps.marker.AdvancedMarkerElement({
        map,
        position: { lat, lng },
        title: driver.name,
        content: el,
      });
      markersRef.current.set(driver.id, marker);
    });
  }, [drivers]);

  // markers مواقع العملاء أصحاب الطلبات النشطة (accepted / in_delivery / new)
  useEffect(() => {
    if (!mapRef.current || !orders) return;
    const map = mapRef.current;

    customerMarkersRef.current.forEach((marker) => {
      marker.map = null;
    });
    customerMarkersRef.current.clear();

    const activeStatuses = new Set(["new", "accepted", "in_delivery"]);
    orders.forEach((order) => {
      if (!activeStatuses.has(order.status)) return;
      const oLat = (order as { customerLat?: string | number | null }).customerLat;
      const oLng = (order as { customerLng?: string | number | null }).customerLng;
      if (oLat == null || oLng == null) return;
      const lat = Number(oLat);
      const lng = Number(oLng);
      if (isNaN(lat) || isNaN(lng)) return;

      const el = document.createElement("div");
      el.innerHTML = `
        <div style="background:#ea580c;color:white;padding:6px 10px;border-radius:20px;font-size:12px;font-weight:600;box-shadow:0 2px 8px rgba(0,0,0,0.3);white-space:nowrap;font-family:Cairo,sans-serif">
          🏠 ${order.customerName ?? ""} (${order.orderNumber})
        </div>`;

      const marker = new google.maps.marker.AdvancedMarkerElement({
        map,
        position: { lat, lng },
        title: order.customerName ?? order.orderNumber,
        content: el,
      });
      customerMarkersRef.current.set(order.id, marker);
    });
  }, [orders]);

  const activeOrders = orders?.filter((o) => o.status === "in_delivery") ?? [];

  // حساب المسافة بين مندوب الطلب وموقع العميل
  const orderDistance = (order: (typeof activeOrders)[number]): string | null => {
    const o = order as unknown as {
      customerLat?: string | number | null;
      customerLng?: string | number | null;
      driverId?: number | null;
    };
    if (o.customerLat == null || o.customerLng == null || !o.driverId || !drivers) return null;
    const driver = drivers.find((d) => d.id === o.driverId);
    if (!driver?.currentLat || !driver?.currentLng) return null;
    const km = haversineKm(
      Number(driver.currentLat),
      Number(driver.currentLng),
      Number(o.customerLat),
      Number(o.customerLng)
    );
    return formatDistance(km);
  };

  return (
    <AdminLayout>
      <div className="p-6 space-y-4">
        <div>
          <h2 className="text-2xl font-bold">{t("map")}</h2>
          <p className="text-muted-foreground text-sm mt-1">{t("liveTracking")}</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
          {/* Map */}
          <div className="lg:col-span-3">
            <Card className="border-0 shadow-sm overflow-hidden">
              <MapView
                className="h-[500px]"
                initialCenter={{ lat: 33.3152, lng: 44.3661 }}
                initialZoom={12}
                onMapReady={(map) => {
                  mapRef.current = map;
                }}
              />
            </Card>
          </div>

          {/* Sidebar */}
          <div className="space-y-4">
            <Card className="border-0 shadow-sm">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">{t("onlineDrivers")}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {!drivers || drivers.length === 0 ? (
                  <p className="text-xs text-muted-foreground text-center py-4">{t("noOnlineDrivers")}</p>
                ) : (
                  drivers.map((driver) => (
                    <div key={driver.id} className="flex items-center gap-2 p-2 bg-blue-50 rounded-lg">
                      <div className="w-2 h-2 rounded-full bg-green-500 flex-shrink-0" />
                      <span className="text-sm font-medium flex-1 truncate">{driver.name}</span>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card className="border-0 shadow-sm">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">{t("inDelivery")}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {activeOrders.length === 0 ? (
                  <p className="text-xs text-muted-foreground text-center py-4">{t("noData")}</p>
                ) : (
                  activeOrders.map((order) => (
                    <div key={order.id} className="p-2 bg-orange-50 rounded-lg">
                      <p className="text-xs font-bold text-orange-700">{order.orderNumber}</p>
                      <p className="text-xs text-muted-foreground">{order.customerName}</p>
                      {order.driverName && <p className="text-xs text-blue-600">🚗 {order.driverName}</p>}
                      {orderDistance(order) && (
                        <Badge className="mt-1 bg-sky-100 text-sky-700 border-0 text-[10px]">
                          📏 {orderDistance(order)}
                        </Badge>
                      )}
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}

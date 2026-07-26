import { useAdminAuth } from "@/hooks/useAdminAuth";
import AdminLayout from "@/components/AdminLayout";
import { MapView } from "@/components/Map";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { trpc } from "@/lib/trpc";
import { haversineKm, formatDistance } from "@/lib/geo";
import { buildWhatsAppUrl } from "@/lib/whatsapp";
import { MessageCircle, Phone, RadioTower, Route } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { useLanguage } from "@/contexts/LanguageContext";

// وصف حداثة آخر تحديث موقع للمندوب
function freshnessInfo(lastUpdate: Date | string | null | undefined): {
  minutes: number | null;
  live: boolean;
} {
  if (!lastUpdate) return { minutes: null, live: false };
  const diffMs = Date.now() - new Date(lastUpdate).getTime();
  const minutes = Math.floor(diffMs / 60000);
  return { minutes, live: diffMs < 2 * 60 * 1000 };
}

export default function AdminMap() {
  const { isAuthenticated, loading } = useAdminAuth();
  const [, navigate] = useLocation();
  const { t } = useLanguage();
  const mapRef = useRef<google.maps.Map | null>(null);
  const markersRef = useRef<Map<number, google.maps.marker.AdvancedMarkerElement>>(new Map());
  const customerMarkersRef = useRef<Map<number, google.maps.marker.AdvancedMarkerElement>>(new Map());
  const didFitRef = useRef(false);
  const [, forceTick] = useState(0);
  const [selectedDriverId, setSelectedDriverId] = useState<number | null>(null);
  const pathLineRef = useRef<google.maps.Polyline | null>(null);
  const pathStartMarkerRef = useRef<google.maps.marker.AdvancedMarkerElement | null>(null);

  // تحديث مؤشر الحداثة كل 30 ثانية
  useEffect(() => {
    const id = setInterval(() => forceTick((v) => v + 1), 30000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!loading && !isAuthenticated) navigate("/");
  }, [isAuthenticated, loading, navigate]);

  const { data: drivers } = trpc.drivers.getOnlineDrivers.useQuery(undefined, {
    refetchInterval: 5000,
  });
  const { data: orders } = trpc.orders.listAll.useQuery(undefined, {
    refetchInterval: 10000,
  });
  // مسار تحركات المندوب المحدد (آخر 8 ساعات) مع تحديث دوري
  const { data: driverPath } = trpc.drivers.getDriverPath.useQuery(
    { driverId: selectedDriverId ?? 0 },
    { enabled: selectedDriverId != null, refetchInterval: 15000 }
  );

  // رسم مسار المندوب كخط متصل على الخريطة
  useEffect(() => {
    if (!mapRef.current) return;
    const map = mapRef.current;

    // إزالة الخط والعلامة السابقين
    if (pathLineRef.current) {
      pathLineRef.current.setMap(null);
      pathLineRef.current = null;
    }
    if (pathStartMarkerRef.current) {
      pathStartMarkerRef.current.map = null;
      pathStartMarkerRef.current = null;
    }

    if (selectedDriverId == null || !driverPath || driverPath.length < 2) return;

    const coords = driverPath.map((p) => ({ lat: p.lat, lng: p.lng }));

    pathLineRef.current = new google.maps.Polyline({
      map,
      path: coords,
      geodesic: true,
      strokeColor: "#1d4ed8",
      strokeOpacity: 0.85,
      strokeWeight: 4,
      icons: [
        {
          icon: {
            path: google.maps.SymbolPath.FORWARD_CLOSED_ARROW,
            scale: 2.5,
            strokeColor: "#ffffff",
            strokeWeight: 1,
            fillColor: "#1d4ed8",
            fillOpacity: 1,
          },
          offset: "50%",
          repeat: "80px",
        },
      ],
    });

    // علامة بداية المسار
    const startEl = document.createElement("div");
    startEl.innerHTML = `
      <div style="display:flex;align-items:center;gap:4px;background:#0f766e;color:white;padding:3px 8px;border-radius:12px;font-size:10px;font-weight:700;box-shadow:0 2px 6px rgba(0,0,0,0.3);white-space:nowrap;font-family:Cairo,sans-serif;border:1.5px solid rgba(255,255,255,0.85)">
        ▶ ${new Date(driverPath[0].recordedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
      </div>`;
    pathStartMarkerRef.current = new google.maps.marker.AdvancedMarkerElement({
      map,
      position: coords[0],
      content: startEl,
    });

    // ملاءمة النطاق على المسار كاملاً
    const bounds = new google.maps.LatLngBounds();
    coords.forEach((c) => bounds.extend(c));
    map.fitBounds(bounds, 60);
  }, [driverPath, selectedDriverId]);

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

      const { live } = freshnessInfo(driver.lastLocationUpdate);
      const el = document.createElement("div");
      el.innerHTML = `
        <div style="display:flex;align-items:center;gap:5px;background:${live ? "linear-gradient(135deg,#1d4ed8,#0ea5e9)" : "#64748b"};color:white;padding:6px 12px;border-radius:20px;font-size:12px;font-weight:700;box-shadow:0 4px 14px rgba(29,78,216,0.35);white-space:nowrap;font-family:Cairo,sans-serif;border:2px solid rgba(255,255,255,0.85)">
          <span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${live ? "#4ade80" : "#cbd5e1"};box-shadow:${live ? "0 0 6px #4ade80" : "none"}"></span>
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

    // ملاءمة نطاق الخريطة تلقائياً على مواقع المناديب أول مرة
    if (!didFitRef.current && markersRef.current.size > 0) {
      const bounds = new google.maps.LatLngBounds();
      drivers.forEach((d) => {
        if (d.currentLat && d.currentLng) {
          bounds.extend({ lat: Number(d.currentLat), lng: Number(d.currentLng) });
        }
      });
      if (!bounds.isEmpty()) {
        map.fitBounds(bounds, 80);
        const listener = google.maps.event.addListenerOnce(map, "idle", () => {
          const z = map.getZoom();
          if (z != null && z > 15) map.setZoom(15);
        });
        void listener;
        didFitRef.current = true;
      }
    }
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
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-l from-blue-700 via-blue-600 to-sky-500 p-6 text-white shadow-lg shadow-blue-200/60">
          <div className="absolute -top-10 -start-10 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
          <h2 className="relative text-2xl font-bold">{t("map")}</h2>
          <p className="relative text-sm mt-1 text-blue-100">{t("liveTracking")}</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
          {/* Map */}
          <div className="lg:col-span-3">
            <Card className="border-0 shadow-sm overflow-hidden">
              <MapView
                className="h-[500px]"
                initialCenter={{ lat: 26.2285, lng: 50.586 }}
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
                <CardTitle className="text-sm flex items-center gap-2">
                  <RadioTower className="h-4 w-4 text-green-600" />
                  {t("onlineDrivers")}
                  {drivers && drivers.length > 0 && (
                    <Badge className="bg-green-100 text-green-700 border-0">{drivers.length}</Badge>
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {!drivers || drivers.length === 0 ? (
                  <p className="text-xs text-muted-foreground text-center py-4">{t("noOnlineDrivers")}</p>
                ) : (
                  drivers.map((driver) => {
                    const { minutes, live } = freshnessInfo(driver.lastLocationUpdate);
                    const isSelected = selectedDriverId === driver.id;
                    return (
                      <div
                        key={driver.id}
                        className={`p-2.5 rounded-xl border cursor-pointer transition-colors ${
                          isSelected
                            ? "bg-gradient-to-l from-blue-100 to-sky-100 border-blue-400 ring-1 ring-blue-300"
                            : "bg-gradient-to-l from-blue-50 to-sky-50 border-blue-100 hover:border-blue-300"
                        }`}
                        onClick={() => {
                          const willSelect = selectedDriverId !== driver.id;
                          setSelectedDriverId(willSelect ? driver.id : null);
                          if (willSelect && mapRef.current && driver.currentLat && driver.currentLng) {
                            mapRef.current.panTo({
                              lat: Number(driver.currentLat),
                              lng: Number(driver.currentLng),
                            });
                            mapRef.current.setZoom(15);
                          }
                        }}
                      >
                        <div className="flex items-center gap-2">
                          <div
                            className={`w-2 h-2 rounded-full flex-shrink-0 ${live ? "bg-green-500 animate-pulse" : "bg-slate-400"}`}
                          />
                          <span className="text-sm font-semibold flex-1 truncate">{driver.name}</span>
                          {isSelected && <Route className="h-3.5 w-3.5 text-blue-700 flex-shrink-0" />}
                        </div>
                        {isSelected && (
                          <p className="text-[10px] text-blue-700 mt-1 font-medium">
                            {driverPath && driverPath.length >= 2
                              ? t("driverPathShown").replace("{n}", String(driverPath.length))
                              : t("noPathData")}
                          </p>
                        )}
                        <div className="flex items-center justify-between mt-1.5">
                          <span className="text-[10px] text-muted-foreground">
                            {minutes == null
                              ? "—"
                              : minutes < 1
                                ? t("justNow")
                                : t("minutesAgo").replace("{n}", String(minutes))}
                          </span>
                          <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                            <a href={`tel:${driver.phone}`} title={driver.phone}>
                              <Phone className="h-3.5 w-3.5 text-blue-600 hover:text-blue-800" />
                            </a>
                            <a
                              href={buildWhatsAppUrl(driver.phone)}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              <MessageCircle className="h-3.5 w-3.5 text-green-600 hover:text-green-800" />
                            </a>
                          </div>
                        </div>
                      </div>
                    );
                  })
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

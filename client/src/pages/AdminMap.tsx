import { useAdminAuth } from "@/hooks/useAdminAuth";
import AdminLayout from "@/components/AdminLayout";
import { escapeHtml } from "@/lib/escapeHtml";
import { MapView } from "@/components/Map";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { trpc } from "@/lib/trpc";
import { haversineKm, formatDistance } from "@/lib/geo";
import { buildWhatsAppUrl } from "@/lib/whatsapp";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { MessageCircle, Pause, Phone, Play, RadioTower, Route, Square } from "lucide-react";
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
  // البيانات قد تصل قبل الخريطة، فتُرسم العلامات حين تجهز
  const [mapReady, setMapReady] = useState(false);
  const [, forceTick] = useState(0);
  const [selectedDriverId, setSelectedDriverId] = useState<number | null>(null);
  const pathLineRef = useRef<google.maps.Polyline | null>(null);
  const pathStartMarkerRef = useRef<google.maps.marker.AdvancedMarkerElement | null>(null);
  // علامات أحداث استلام/تسليم الطلبات على المسار ونافذة المعلومات المشتركة
  const orderEventMarkersRef = useRef<google.maps.marker.AdvancedMarkerElement[]>([]);
  const infoWindowRef = useRef<google.maps.InfoWindow | null>(null);
  // الفلتر الزمني لمدة المسار (بالساعات): 1 / 4 / 24
  const [pathHours, setPathHours] = useState<number>(8);
  // حالة إعادة عرض المسار (Playback)
  const [playing, setPlaying] = useState(false);
  const [playIndex, setPlayIndex] = useState(0);
  const [playSpeed, setPlaySpeed] = useState(1);
  const playMarkerRef = useRef<google.maps.marker.AdvancedMarkerElement | null>(null);
  const playTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // تحديث مؤشر الحداثة كل 30 ثانية
  useEffect(() => {
    const id = setInterval(() => forceTick((v) => v + 1), 30000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!loading && !isAuthenticated) navigate("/admin");
  }, [isAuthenticated, loading, navigate]);

  const { data: drivers } = trpc.drivers.getOnlineDrivers.useQuery(undefined, {
    refetchInterval: 5000,
  });
  const { data: orders } = trpc.orders.listAll.useQuery(undefined, {
    refetchInterval: 10000,
  });
  // مسار تحركات المندوب المحدد (آخر 8 ساعات) مع تحديث دوري
  const { data: driverPath } = trpc.drivers.getDriverPath.useQuery(
    { driverId: selectedDriverId ?? 0, sinceHours: pathHours },
    { enabled: selectedDriverId != null, refetchInterval: playing ? false : 15000 }
  );
  // أحداث استلام/تسليم طلبات المندوب المحدد خلال مدة المسار
  const { data: orderEvents } = trpc.drivers.getDriverOrderEvents.useQuery(
    { driverId: selectedDriverId ?? 0, sinceHours: pathHours },
    { enabled: selectedDriverId != null, refetchInterval: playing ? false : 30000 }
  );

  // إيقاف إعادة العرض وتنظيف العلامة والمؤقت
  const stopPlayback = () => {
    setPlaying(false);
    setPlayIndex(0);
    if (playTimerRef.current) {
      clearInterval(playTimerRef.current);
      playTimerRef.current = null;
    }
    if (playMarkerRef.current) {
      playMarkerRef.current.map = null;
      playMarkerRef.current = null;
    }
  };

  // إيقاف إعادة العرض عند تغيير المندوب أو المدة
  useEffect(() => {
    stopPlayback();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDriverId, pathHours]);

  // محرك إعادة العرض: تقدم متدرج على نقاط المسار
  useEffect(() => {
    if (!playing || !driverPath || driverPath.length < 2) return;
    playTimerRef.current = setInterval(() => {
      setPlayIndex((i) => {
        if (i >= driverPath.length - 1) {
          setPlaying(false);
          return i;
        }
        return i + 1;
      });
    }, 900 / playSpeed);
    return () => {
      if (playTimerRef.current) {
        clearInterval(playTimerRef.current);
        playTimerRef.current = null;
      }
    };
  }, [playing, playSpeed, driverPath]);

  // تحريك علامة إعادة العرض على الخريطة حسب المؤشر الحالي
  useEffect(() => {
    if (!mapRef.current || !driverPath || driverPath.length < 2) return;
    if (!playing && playIndex === 0) return;
    const map = mapRef.current;
    const p = driverPath[Math.min(playIndex, driverPath.length - 1)];
    const pos = { lat: p.lat, lng: p.lng };
    // حساب السرعة بين النقطة الحالية والسابقة (كم/س) وحالة الحركة
    let speedKmh: number | null = null;
    const idx = Math.min(playIndex, driverPath.length - 1);
    if (idx > 0) {
      const prev = driverPath[idx - 1];
      const distKm = haversineKm(prev.lat, prev.lng, p.lat, p.lng);
      const dtHours =
        (new Date(p.recordedAt).getTime() - new Date(prev.recordedAt).getTime()) / 3600000;
      if (dtHours > 0) speedKmh = distKm / dtHours;
    }
    const moving = speedKmh != null && speedKmh >= 3;
    const statusLabel =
      speedKmh == null ? t("playbackStart") : moving ? t("playbackMoving") : t("playbackStopped");
    const statusColor = speedKmh == null ? "#94a3b8" : moving ? "#22c55e" : "#f59e0b";
    const speedText =
      speedKmh == null ? "—" : `${Math.round(speedKmh)} ${t("kmPerHour")}`;
    if (!playMarkerRef.current) {
      const el = document.createElement("div");
      el.innerHTML = `
        <div style="display:flex;flex-direction:column;align-items:center;gap:3px;font-family:Cairo,sans-serif">
          <div class="play-info" style="display:flex;flex-direction:column;align-items:center;gap:2px;background:rgba(15,23,42,0.92);color:white;padding:6px 12px;border-radius:12px;font-size:11px;font-weight:700;box-shadow:0 6px 18px rgba(0,0,0,0.35);white-space:nowrap;border:1px solid rgba(255,255,255,0.15)">
            <div style="display:flex;align-items:center;gap:6px">
              <span class="play-speed" style="font-size:13px;font-weight:800"></span>
              <span class="play-status" style="padding:1px 8px;border-radius:9999px;font-size:10px;font-weight:800"></span>
            </div>
            <span class="play-time" style="opacity:0.8;font-size:10px"></span>
          </div>
          <div style="width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-top:7px solid rgba(15,23,42,0.92);margin-top:-1px"></div>
          <div style="display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,#7c3aed,#c026d3);color:white;width:30px;height:30px;border-radius:9999px;font-size:15px;box-shadow:0 4px 14px rgba(124,58,237,0.5);border:2px solid rgba(255,255,255,0.9)">🛵</div>
        </div>`;
      playMarkerRef.current = new google.maps.marker.AdvancedMarkerElement({
        map,
        position: pos,
        content: el,
        zIndex: 999,
      });
    } else {
      playMarkerRef.current.position = pos;
    }
    const rootEl = playMarkerRef.current.content as HTMLElement;
    const timeEl = rootEl?.querySelector(".play-time");
    if (timeEl) {
      timeEl.textContent = new Date(p.recordedAt).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      });
    }
    const speedEl = rootEl?.querySelector(".play-speed") as HTMLElement | null;
    if (speedEl) speedEl.textContent = speedText;
    const statusEl = rootEl?.querySelector(".play-status") as HTMLElement | null;
    if (statusEl) {
      statusEl.textContent = statusLabel;
      statusEl.style.background = statusColor;
      statusEl.style.color = "#0f172a";
    }
    map.panTo(pos);
  }, [playIndex, playing, driverPath, t]);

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
  }, [driverPath, selectedDriverId, mapReady]);

  // رسم أيقونات أحداث الاستلام/التسليم التفاعلية على مسار المندوب المحدد
  useEffect(() => {
    if (!mapRef.current) return;
    const map = mapRef.current;

    // إزالة علامات الأحداث السابقة وإغلاق نافذة المعلومات
    orderEventMarkersRef.current.forEach((m) => (m.map = null));
    orderEventMarkersRef.current = [];
    if (infoWindowRef.current) infoWindowRef.current.close();

    if (selectedDriverId == null || !orderEvents || orderEvents.length === 0) return;

    if (!infoWindowRef.current) {
      infoWindowRef.current = new google.maps.InfoWindow();
    }

    orderEvents.forEach((ev) => {
      const isPickup = ev.type === "pickup";
      const color = isPickup ? "#ea580c" : "#16a34a";
      const icon = isPickup ? "📦" : "✅";
      const el = document.createElement("div");
      el.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:9999px;background:${color};font-size:14px;box-shadow:0 3px 10px rgba(0,0,0,0.35);border:2px solid rgba(255,255,255,0.95);cursor:pointer">${icon}</div>`;
      const marker = new google.maps.marker.AdvancedMarkerElement({
        map,
        position: { lat: ev.lat, lng: ev.lng },
        content: el,
        zIndex: 500,
      });
      marker.addListener("click", () => {
        const timeStr = new Date(ev.at).toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        });
        const label = isPickup ? t("pickupEventLabel") : t("deliveryEventLabel");
        infoWindowRef.current!.setContent(`
          <div dir="rtl" style="font-family:Cairo,sans-serif;padding:4px 6px;min-width:170px">
            <div style="display:flex;align-items:center;gap:6px;font-weight:800;font-size:13px;color:${color};margin-bottom:6px">
              <span>${icon}</span><span>${label}</span>
            </div>
            <div style="font-size:12px;color:#334155;display:flex;flex-direction:column;gap:3px">
              <div><b>${t("eventOrderNumber")}:</b> ${escapeHtml(ev.orderNumber)}</div>
              ${ev.customerName ? `<div><b>${t("eventCustomer")}:</b> ${escapeHtml(ev.customerName)}</div>` : ""}
              <div><b>${t("eventTime")}:</b> ${timeStr}</div>
            </div>
          </div>`);
        infoWindowRef.current!.open({ map, anchor: marker });
      });
      orderEventMarkersRef.current.push(marker);
    });

    return () => {
      orderEventMarkersRef.current.forEach((m) => (m.map = null));
      orderEventMarkersRef.current = [];
    };
  }, [orderEvents, selectedDriverId, t, mapReady]);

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
          🚗 ${escapeHtml(driver.name)}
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
  }, [drivers, mapReady]);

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
          🏠 ${escapeHtml(order.customerName)} (${escapeHtml(order.orderNumber)})
        </div>`;

      const marker = new google.maps.marker.AdvancedMarkerElement({
        map,
        position: { lat, lng },
        title: order.customerName ?? order.orderNumber,
        content: el,
      });
      customerMarkersRef.current.set(order.id, marker);
    });
  }, [orders, mapReady]);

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
        <div style={{ ["--section-grad" as string]: "var(--grad-map)" }} className="section-hero p-6 shadow-lg shadow-cyan-200/60">
          <div className="absolute -top-10 -start-10 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
          <h2 className="relative text-2xl font-bold">{t("map")}</h2>
          <p className="relative text-sm mt-1 text-blue-100">{t("liveTracking")}</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
          {/* Map */}
          <div className="lg:col-span-3">
            {/* شريط أدوات المسار: فلتر زمني + إعادة عرض */}
            {selectedDriverId != null && (
              <div className="mb-3 flex flex-wrap items-center gap-3 rounded-xl border border-blue-100 bg-white/90 p-3 shadow-sm">
                <div className="flex items-center gap-1.5">
                  <Route className="h-4 w-4 text-blue-700" />
                  <span className="text-xs font-bold text-slate-700">{t("pathDuration")}</span>
                </div>
                <div className="flex items-center gap-1">
                  {[
                    { h: 1, label: t("lastHour") },
                    { h: 4, label: t("last4Hours") },
                    { h: 24, label: t("fullDay") },
                  ].map((opt) => (
                    <Button
                      key={opt.h}
                      size="sm"
                      variant={pathHours === opt.h ? "default" : "outline"}
                      className={`h-7 rounded-full px-3 text-xs ${
                        pathHours === opt.h
                          ? "bg-gradient-to-l from-blue-700 to-sky-500 text-white border-0"
                          : "border-blue-200 text-blue-700 hover:bg-blue-50"
                      }`}
                      onClick={() => setPathHours(opt.h)}
                    >
                      {opt.label}
                    </Button>
                  ))}
                </div>
                <div className="h-5 w-px bg-slate-200 hidden sm:block" />
                <div className="flex items-center gap-2 flex-1 min-w-[220px]">
                  {playing ? (
                    <Button
                      size="sm"
                      className="h-7 rounded-full bg-amber-500 hover:bg-amber-600 px-3 text-xs text-white"
                      onClick={() => setPlaying(false)}
                    >
                      <Pause className="h-3.5 w-3.5 me-1" /> {t("pausePlayback")}
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      className="h-7 rounded-full bg-gradient-to-l from-violet-600 to-fuchsia-600 px-3 text-xs text-white disabled:opacity-50"
                      disabled={!driverPath || driverPath.length < 2}
                      onClick={() => {
                        if (playIndex >= (driverPath?.length ?? 1) - 1) setPlayIndex(0);
                        setPlaying(true);
                      }}
                    >
                      <Play className="h-3.5 w-3.5 me-1" /> {t("playPath")}
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 rounded-full border-slate-300 px-2.5 text-xs"
                    disabled={!playing && playIndex === 0}
                    onClick={stopPlayback}
                  >
                    <Square className="h-3 w-3" />
                  </Button>
                  <div className="flex items-center gap-1.5 flex-1 min-w-[100px]">
                    <Slider
                      value={[playIndex]}
                      max={Math.max((driverPath?.length ?? 1) - 1, 1)}
                      step={1}
                      onValueChange={(v) => {
                        setPlaying(false);
                        setPlayIndex(v[0] ?? 0);
                      }}
                      className="flex-1"
                    />
                    <span className="text-[10px] text-muted-foreground whitespace-nowrap tabular-nums">
                      {driverPath && driverPath.length > 0
                        ? `${Math.min(playIndex + 1, driverPath.length)}/${driverPath.length}`
                        : "0/0"}
                    </span>
                  </div>
                  <div className="flex items-center gap-0.5">
                    {[1, 2, 4].map((s) => (
                      <button
                        key={s}
                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold transition-colors ${
                          playSpeed === s
                            ? "bg-violet-600 text-white"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                        onClick={() => setPlaySpeed(s)}
                      >
                        x{s}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
            <Card className="border-0 shadow-sm overflow-hidden">
              <MapView
                className="h-[500px]"
                initialCenter={{ lat: 26.2285, lng: 50.586 }}
                initialZoom={12}
                onMapReady={(map) => {
                  mapRef.current = map;
                  setMapReady(true);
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

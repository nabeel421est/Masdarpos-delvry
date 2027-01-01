// صفحة مشرف المناديب داخل لوحة الإدارة: متابعة الطلبات النشطة وحالة المناديب مع خريطة وتعيين وتوجيه
import { useAdminAuth } from "@/hooks/useAdminAuth";
import AdminLayout from "@/components/AdminLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { escapeHtml } from "@/lib/escapeHtml";
import { MapView } from "@/components/Map";
import ChatDialog from "@/components/ChatDialog";
import { trpc } from "@/lib/trpc";
import { useLanguage } from "@/contexts/LanguageContext";
import { playNewOrderTone } from "@/lib/newOrderSound";
import {
  notificationPermission,
  requestNotificationPermission,
  showBrowserNotification,
} from "@/lib/browserNotify";
import {
  CheckCheck,
  Clock3,
  ListChecks,
  Loader2,
  Map as MapIcon,
  MapPin,
  MessageSquare,
  Package,
  Search,
  ShieldCheck,
  Truck,
  UserCheck,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";

const STATUS_COLORS: Record<string, string> = {
  new: "bg-blue-100 text-blue-700",
  accepted: "bg-amber-100 text-amber-700",
  in_delivery: "bg-violet-100 text-violet-700",
};

// تفضيل صوت صفحة الإشراف (مفتاح مستقل حتى لا يتعارض مع جرس الإشعارات العام)
const SUP_SOUND_KEY = "supervision_sound";
function getSupSoundPref(): boolean {
  try {
    return localStorage.getItem(SUP_SOUND_KEY) !== "off";
  } catch {
    return true;
  }
}

export default function AdminSupervision() {
  const { isAuthenticated, loading } = useAdminAuth();
  const [, navigate] = useLocation();
  const { t, dir, language } = useLanguage();

  useEffect(() => {
    if (!loading && !isAuthenticated) navigate("/admin");
  }, [isAuthenticated, loading, navigate]);

  // فلتر المنطقة (يُطبق عند الضغط على زر التصفية)
  const [areaInput, setAreaInput] = useState("");
  const [appliedArea, setAppliedArea] = useState<string | undefined>(undefined);
  const queryInput = useMemo(
    () => (appliedArea ? { area: appliedArea } : undefined),
    [appliedArea]
  );
  const utils = trpc.useUtils();
  const { data, isLoading } = trpc.supervisor.adminOverview.useQuery(queryInput, {
    refetchInterval: 5000,
    refetchIntervalInBackground: true,
    enabled: isAuthenticated,
  });
  // سجل التعليمات المرسلة مع حالة القراءة (يُحدَّث كل 10 ثوانٍ)
  const { data: instructionsLog } = trpc.notifications.instructionsLog.useQuery(undefined, {
    refetchInterval: 10000,
    enabled: isAuthenticated,
  });

  // ==== التحديث اللحظي: تنبيه صوتي + toast فور دخول طلب جديد ضمن نطاق العرض ====
  const [soundEnabled, setSoundEnabled] = useState<boolean>(getSupSoundPref);
  const knownOrderIdsRef = useRef<Set<number> | null>(null);
  useEffect(() => {
    const list = data?.orders;
    if (!list) return;
    const currentIds = new Set(list.map((o) => o.id));
    if (knownOrderIdsRef.current === null) {
      // أول تحميل: حفظ المرجع فقط بدون تنبيه
      knownOrderIdsRef.current = currentIds;
      return;
    }
    const newOrders = list.filter((o) => !knownOrderIdsRef.current!.has(o.id));
    if (newOrders.length > 0) {
      if (getSupSoundPref()) playNewOrderTone();
      for (const o of newOrders.slice(0, 3)) {
        toast.info(t("supNewOrderArrived"), {
          description: `${o.orderNumber} — ${o.customerArea ?? o.customerName}`,
          duration: 10000,
          icon: <Package className="h-5 w-5" />,
        });
        showBrowserNotification(t("supNewOrderArrived"), {
          body: `${o.orderNumber} — ${o.customerArea ?? o.customerName}`,
          tag: `sup-order-${o.id}`,
        });
      }
    }
    knownOrderIdsRef.current = currentIds;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.orders]);
  // عند تغيير فلتر المنطقة يعاد ضبط المرجع لتفادي تنبيهات خاطئة
  useEffect(() => {
    knownOrderIdsRef.current = null;
  }, [appliedArea]);
  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    try {
      localStorage.setItem(SUP_SOUND_KEY, next ? "on" : "off");
    } catch {
      /* ignore */
    }
    if (next) void requestNotificationPermission();
    if (next) playNewOrderTone();
    toast.success(next ? t("soundOn") : t("soundOff"));
  };

  // طلب إذن إشعارات المتصفح عند أول تفاعل مع الصفحة (النقر في أي مكان)
  useEffect(() => {
    if (notificationPermission() !== "default") return;
    const ask = () => void requestNotificationPermission();
    window.addEventListener("pointerdown", ask, { once: true });
    return () => window.removeEventListener("pointerdown", ask);
  }, []);

  // تعيين مندوب لطلب
  const [assignSelections, setAssignSelections] = useState<Record<number, string>>({});
  const assignMutation = trpc.orders.adminAccept.useMutation({
    onSuccess: () => {
      toast.success(t("supAssignSuccess"));
      utils.supervisor.adminOverview.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });

  // إرسال تعليمات لمندوب
  // ==== المحادثة المستمرة مع المندوب ====
  const [chatTarget, setChatTarget] = useState<{ id: number; name: string } | null>(null);
  const [chatInput, setChatInput] = useState("");
  const { data: chatMessages, isLoading: chatLoading } = trpc.chat.adminMessages.useQuery(
    { driverId: chatTarget?.id ?? 0, markRead: true },
    { enabled: !!chatTarget, refetchInterval: 4000, refetchIntervalInBackground: true }
  );
  const chatSendMutation = trpc.chat.adminSend.useMutation({
    onSuccess: () => {
      setChatInput("");
      utils.chat.adminMessages.invalidate();
      utils.chat.adminSummaries.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });
  // ملخص المحادثات: شارة عدد الرسائل غير المقروءة من كل مندوب + تنبيه عند رسالة جديدة
  const { data: chatSummaries } = trpc.chat.adminSummaries.useQuery(undefined, {
    refetchInterval: 6000,
    refetchIntervalInBackground: true,
    enabled: isAuthenticated,
  });
  const unreadByDriver = useMemo(() => {
    const m = new Map<number, number>();
    (chatSummaries ?? []).forEach((s) => m.set(s.driverId, s.unreadFromDriver));
    return m;
  }, [chatSummaries]);
  const totalUnreadRef = useRef<number | null>(null);
  useEffect(() => {
    if (!chatSummaries) return;
    const total = chatSummaries.reduce((acc, s) => acc + s.unreadFromDriver, 0);
    if (totalUnreadRef.current !== null && total > totalUnreadRef.current) {
      if (getSupSoundPref()) playNewOrderTone();
      toast.info(t("chatNewMessage"), {
        icon: <MessageSquare className="h-5 w-5" />,
        duration: 8000,
      });
      showBrowserNotification(t("chatNewMessage"), { tag: "sup-chat" });
    }
    totalUnreadRef.current = total;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatSummaries]);

  const orders = data?.orders ?? [];
  const drivers = data?.drivers ?? [];
  const availableDrivers = drivers.filter((d) => d.isOnline);

  const statusLabel = (s: string) => {
    if (s === "new") return t("statusNew");
    if (s === "accepted") return t("statusAccepted");
    if (s === "in_delivery") return t("statusInDelivery");
    return s;
  };

  // ===== الخريطة =====
  const mapRef = useRef<google.maps.Map | null>(null);
  const markersRef = useRef<google.maps.Marker[]>([]);
  const infoRef = useRef<google.maps.InfoWindow | null>(null);
  // رقم الخريطة الحالية؛ يتغير عند كل فتح للتبويب فتُرسم العلامات عليها
  const [mapReady, setMapReady] = useState(0);

  useEffect(() => {
    if (!mapReady || !mapRef.current) return;
    // تنظيف العلامات السابقة
    markersRef.current.forEach((m) => m.setMap(null));
    markersRef.current = [];
    if (!infoRef.current) infoRef.current = new google.maps.InfoWindow();
    const bounds = new google.maps.LatLngBounds();
    let hasPoint = false;

    // علامات المناديب
    drivers.forEach((d) => {
      if (d.currentLat == null || d.currentLng == null) return;
      const pos = { lat: d.currentLat, lng: d.currentLng };
      const marker = new google.maps.Marker({
        map: mapRef.current!,
        position: pos,
        title: d.name,
        label: { text: "🛵", fontSize: "20px" },
        icon: {
          path: google.maps.SymbolPath.CIRCLE,
          scale: 16,
          fillColor: d.isOnline ? "#16a34a" : "#94a3b8",
          fillOpacity: 0.9,
          strokeColor: "#ffffff",
          strokeWeight: 2,
        },
      });
      marker.addListener("click", () => {
        infoRef.current?.setContent(
          `<div dir="${dir}" style="font-family:inherit;min-width:150px">
            <strong>${escapeHtml(d.name)}</strong><br/>
            ${d.isOnline ? t("supOnline") : t("supOffline")} · ${
              language === "ar" ? "طلبات نشطة" : "Active orders"
            }: ${d.activeOrdersCount}
            ${d.supervisorArea ? `<br/>${t("supervisorAreaLabel")}: ${escapeHtml(d.supervisorArea)}` : ""}
          </div>`
        );
        infoRef.current?.open({ map: mapRef.current!, anchor: marker });
      });
      markersRef.current.push(marker);
      bounds.extend(pos);
      hasPoint = true;
    });

    // علامات الطلبات النشطة (موقع العميل)
    orders.forEach((o) => {
      if (o.customerLat == null || o.customerLng == null) return;
      const pos = { lat: o.customerLat, lng: o.customerLng };
      const marker = new google.maps.Marker({
        map: mapRef.current!,
        position: pos,
        title: o.orderNumber,
        label: { text: "📦", fontSize: "18px" },
        icon: {
          path: google.maps.SymbolPath.CIRCLE,
          scale: 14,
          fillColor: o.status === "new" ? "#2563eb" : o.status === "accepted" ? "#d97706" : "#7c3aed",
          fillOpacity: 0.85,
          strokeColor: "#ffffff",
          strokeWeight: 2,
        },
      });
      marker.addListener("click", () => {
        infoRef.current?.setContent(
          `<div dir="${dir}" style="font-family:inherit;min-width:160px">
            <strong>${escapeHtml(o.orderNumber)}</strong> · ${statusLabel(o.status)}<br/>
            ${t("customer")}: ${escapeHtml(o.customerName)}<br/>
            ${t("driver")}: ${escapeHtml(o.driverName ?? t("supNoDriver"))}
          </div>`
        );
        infoRef.current?.open({ map: mapRef.current!, anchor: marker });
      });
      markersRef.current.push(marker);
      bounds.extend(pos);
      hasPoint = true;
    });

    if (hasPoint) {
      mapRef.current.fitBounds(bounds, 60);
      const listener = google.maps.event.addListenerOnce(mapRef.current, "bounds_changed", () => {
        if ((mapRef.current?.getZoom() ?? 0) > 15) mapRef.current?.setZoom(15);
      });
      return () => google.maps.event.removeListener(listener);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady, drivers, orders, dir, language]);

  if (loading || !isAuthenticated) {
    return (
      <AdminLayout>
        <div className="p-6 space-y-4">
          <Skeleton className="h-24 w-full rounded-2xl" />
          <Skeleton className="h-64 w-full rounded-2xl" />
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <div className="p-6 space-y-6">
        {/* البانر */}
        <div style={{ ["--section-grad" as string]: "var(--grad-supervision)" }} className="section-hero p-6 shadow-lg shadow-indigo-200/60 flex items-center justify-between flex-wrap gap-3">
          <div className="absolute -top-10 -start-10 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
          <div className="relative">
            <h2 className="text-2xl font-bold inline-flex items-center gap-2">
              <ShieldCheck className="h-6 w-6" />
              {t("supervision")}
            </h2>
            <p className="text-sm mt-1 text-amber-100">
              {language === "ar"
                ? "متابعة الطلبات النشطة وحالة المناديب وتوجيههم"
                : "Monitor active orders, driver status, and send instructions"}
            </p>
            <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-medium">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-300 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
              </span>
              {language === "ar" ? "تحديث لحظي كل 5 ثوانٍ" : "Live — refreshes every 5s"}
            </span>
          </div>
          {/* فلتر المنطقة */}
          <div className="relative flex items-center gap-2 flex-wrap">
            <Button
              variant="ghost"
              size="icon"
              className="h-9 w-9 bg-white/15 text-white hover:bg-white/25 hover:text-white"
              onClick={toggleSound}
              title={soundEnabled ? t("soundOn") : t("soundOff")}
            >
              {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </Button>
            <div className="relative">
              <Search className="absolute start-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-amber-700" />
              <Input
                className="h-9 w-56 ps-8 bg-white text-foreground"
                placeholder={t("supervisorAreaPlaceholder")}
                value={areaInput}
                onChange={(e) => setAreaInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") setAppliedArea(areaInput.trim() || undefined);
                }}
              />
            </div>
            <Button
              size="sm"
              className="h-9 bg-white text-amber-700 hover:bg-amber-50"
              onClick={() => setAppliedArea(areaInput.trim() || undefined)}
            >
              {t("search")}
            </Button>
            {appliedArea && (
              <Badge
                className="bg-amber-800/40 text-white border-0 cursor-pointer inline-flex items-center gap-1"
                onClick={() => {
                  setAppliedArea(undefined);
                  setAreaInput("");
                }}
              >
                <MapPin className="h-3 w-3" />
                {appliedArea}
                <X className="h-3 w-3" />
              </Badge>
            )}
          </div>
        </div>

        {/* بطاقات ملخص */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            {
              label: t("supActiveOrdersTitle"),
              value: orders.length,
              icon: Package,
              color: "text-blue-600 bg-blue-50",
            },
            {
              label: t("supOnline"),
              value: drivers.filter((d) => d.isOnline).length,
              icon: Wifi,
              color: "text-green-600 bg-green-50",
            },
            {
              label: language === "ar" ? "مناديب متاحون" : "Available drivers",
              value: drivers.filter((d) => d.isOnline && d.isAvailable).length,
              icon: UserCheck,
              color: "text-emerald-600 bg-emerald-50",
            },
            {
              label: language === "ar" ? "إجمالي المناديب" : "Total drivers",
              value: drivers.length,
              icon: Truck,
              color: "text-slate-600 bg-slate-100",
            },
          ].map(({ label, value, icon: Icon, color }) => (
            <Card key={label} className="border-0 shadow-sm">
              <CardContent className="p-4 flex items-center gap-3">
                <div className={`h-10 w-10 rounded-xl flex items-center justify-center ${color}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-2xl font-bold leading-none">{value}</p>
                  <p className="text-xs text-muted-foreground mt-1">{label}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        <Tabs defaultValue="list" dir={dir as "ltr" | "rtl"}>
          <TabsList>
            <TabsTrigger value="list" className="inline-flex items-center gap-1.5">
              <ListChecks className="h-4 w-4" />
              {language === "ar" ? "القائمة التفصيلية" : "Detailed List"}
            </TabsTrigger>
            <TabsTrigger value="map" className="inline-flex items-center gap-1.5">
              <MapIcon className="h-4 w-4" />
              {t("map")}
            </TabsTrigger>
          </TabsList>

          {/* ===== تبويب القائمة ===== */}
          <TabsContent value="list" className="mt-4 grid gap-6 lg:grid-cols-3">
            {/* الطلبات النشطة */}
            <div className="lg:col-span-2 space-y-3">
              <h3 className="font-semibold inline-flex items-center gap-2">
                <Package className="h-4 w-4 text-blue-600" />
                {t("supActiveOrdersTitle")}
                <Badge variant="secondary">{orders.length}</Badge>
              </h3>
              {isLoading ? (
                <Skeleton className="h-40 w-full rounded-xl" />
              ) : orders.length === 0 ? (
                <Card className="border-dashed">
                  <CardContent className="py-10 text-center text-sm text-muted-foreground">
                    {t("supNoActiveOrders")}
                  </CardContent>
                </Card>
              ) : (
                orders.map((o) => (
                  <Card key={o.id} className="border-0 shadow-sm">
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between flex-wrap gap-2">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold">{o.orderNumber}</span>
                            <Badge className={`${STATUS_COLORS[o.status] ?? "bg-slate-100 text-slate-700"} border-0`}>
                              {statusLabel(o.status)}
                            </Badge>
                            {(o.customerArea || o.customerCity) && (
                              <span className="text-xs text-muted-foreground inline-flex items-center gap-1">
                                <MapPin className="h-3 w-3" />
                                {[o.customerArea, o.customerCity].filter(Boolean).join("، ")}
                              </span>
                            )}
                          </div>
                          <p className="text-sm mt-1">
                            {t("customer")}: <span className="font-medium">{o.customerName}</span>
                            {o.customerPhone && (
                              <span className="text-muted-foreground ms-2" dir="ltr">{o.customerPhone}</span>
                            )}
                          </p>
                          <p className="text-sm text-muted-foreground">
                            {t("supCurrentDriver")}: {o.driverName ?? t("supNoDriver")}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Select
                            value={assignSelections[o.id] ?? ""}
                            onValueChange={(v) =>
                              setAssignSelections((prev) => ({ ...prev, [o.id]: v }))
                            }
                          >
                            <SelectTrigger className="h-8 w-40 text-xs">
                              <SelectValue placeholder={t("supSelectDriver")} />
                            </SelectTrigger>
                            <SelectContent>
                              {availableDrivers.length === 0 ? (
                                <SelectItem value="__none" disabled>
                                  {t("noOnlineDrivers")}
                                </SelectItem>
                              ) : (
                                availableDrivers.map((d) => (
                                  <SelectItem key={d.id} value={String(d.id)}>
                                    {d.name}
                                  </SelectItem>
                                ))
                              )}
                            </SelectContent>
                          </Select>
                          <Button
                            size="sm"
                            className="h-8"
                            disabled={
                              !assignSelections[o.id] ||
                              assignSelections[o.id] === "__none" ||
                              Number(assignSelections[o.id]) === o.driverId ||
                              assignMutation.isPending
                            }
                            onClick={() =>
                              assignMutation.mutate({
                                orderId: o.id,
                                driverId: Number(assignSelections[o.id]),
                              })
                            }
                          >
                            {assignMutation.isPending ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              t("supAssignToDriver")
                            )}
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))
              )}
            </div>

            {/* حالة المناديب */}
            <div className="space-y-3">
              <h3 className="font-semibold inline-flex items-center gap-2">
                <Truck className="h-4 w-4 text-amber-600" />
                {t("drivers")}
                <Badge variant="secondary">{drivers.length}</Badge>
              </h3>
              {isLoading ? (
                <Skeleton className="h-40 w-full rounded-xl" />
              ) : drivers.length === 0 ? (
                <Card className="border-dashed">
                  <CardContent className="py-10 text-center text-sm text-muted-foreground">
                    {t("noData")}
                  </CardContent>
                </Card>
              ) : (
                drivers.map((d) => (
                  <Card key={d.id} className="border-0 shadow-sm">
                    <CardContent className="p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-medium text-sm">{d.name}</span>
                            {d.isSupervisor && (
                              <ShieldCheck className="h-3.5 w-3.5 text-amber-600" />
                            )}
                            {d.isOnline ? (
                              <Badge className="bg-green-100 text-green-700 border-0 text-[10px] inline-flex items-center gap-1">
                                <Wifi className="h-3 w-3" />
                                {t("supOnline")}
                              </Badge>
                            ) : (
                              <Badge className="bg-slate-100 text-slate-600 border-0 text-[10px] inline-flex items-center gap-1">
                                <WifiOff className="h-3 w-3" />
                                {t("supOffline")}
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {d.isAvailable
                              ? language === "ar" ? "متاح" : "Available"
                              : language === "ar" ? "غير متاح" : "Unavailable"}
                            {" · "}
                            {language === "ar" ? "طلبات نشطة" : "Active orders"}: {d.activeOrdersCount}
                            {d.city ? ` · ${d.city}` : ""}
                          </p>
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-8 shrink-0 relative"
                          onClick={() => setChatTarget({ id: d.id, name: d.name })}
                        >
                          <MessageSquare className="h-3.5 w-3.5 me-1.5 text-amber-600" />
                          {t("chatOpenButton")}
                          {(unreadByDriver.get(d.id) ?? 0) > 0 && (
                            <span className="absolute -top-1.5 -end-1.5 h-4 min-w-4 px-1 rounded-full bg-red-500 text-white text-[10px] leading-4 text-center font-bold">
                              {unreadByDriver.get(d.id)}
                            </span>
                          )}
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))
              )}
            </div>
          </TabsContent>

          {/* ===== تبويب الخريطة ===== */}
          <TabsContent value="map" className="mt-4">
            <Card className="border-0 shadow-sm overflow-hidden">
              <MapView
                className="h-[560px]"
                initialCenter={{ lat: 26.2285, lng: 50.586 }}
                initialZoom={12}
                onMapReady={(map) => {
                  mapRef.current = map;
                  setMapReady((version) => version + 1);
                }}
              />
            </Card>
            <p className="text-xs text-muted-foreground mt-2">
              {language === "ar"
                ? "🛵 المناديب (أخضر = متصل) · 📦 الطلبات النشطة (أزرق = جديد، برتقالي = مقبول، بنفسجي = قيد التوصيل)"
                : "🛵 Drivers (green = online) · 📦 Active orders (blue = new, orange = accepted, purple = in delivery)"}
            </p>
          </TabsContent>
        </Tabs>

        {/* ===== سجل التعليمات المرسلة مع حالة القراءة ===== */}
        <Card className="border-0 shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <MessageSquare className="h-4 w-4 text-amber-600" />
              {t("instructionsLogTitle")}
              <span className="text-xs font-normal text-muted-foreground">
                — {t("instructionsLogDesc")}
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {!instructionsLog || instructionsLog.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-6">
                {t("noInstructionsYet")}
              </p>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto pe-1">
                {instructionsLog.map((n) => (
                  <div
                    key={n.id}
                    className="flex items-start justify-between gap-3 rounded-lg border p-3 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-medium truncate">
                        {n.driverName}
                        <span className="text-xs font-normal text-muted-foreground ms-2">
                          {n.title}
                        </span>
                      </p>
                      <p className="text-muted-foreground mt-0.5 whitespace-pre-wrap break-words">
                        {n.body}
                      </p>
                      {n.reply && (
                        <div className="mt-1.5 rounded-md bg-sky-50 border border-sky-200 px-2.5 py-1.5">
                          <p className="text-[11px] font-medium text-sky-700">
                            {t("instructionReplyLabel")}
                            {n.repliedAt && (
                              <span className="font-normal text-sky-500 ms-1.5">
                                {new Date(n.repliedAt).toLocaleString(language === "ar" ? "ar" : "en", {
                                  dateStyle: "short",
                                  timeStyle: "short",
                                })}
                              </span>
                            )}
                          </p>
                          <p className="text-sky-800 whitespace-pre-wrap break-words">{n.reply}</p>
                        </div>
                      )}
                      <p className="text-[11px] text-muted-foreground mt-1">
                        {new Date(n.createdAt).toLocaleString(language === "ar" ? "ar" : "en", {
                          dateStyle: "short",
                          timeStyle: "short",
                        })}
                      </p>
                    </div>
                    <div className="shrink-0 text-end">
                      {n.isRead ? (
                        <>
                          <Badge className="bg-green-100 text-green-700 border-green-200 hover:bg-green-100 gap-1">
                            <CheckCheck className="h-3 w-3" />
                            {t("instructionReadStatus")}
                          </Badge>
                          {n.readAt && (
                            <p className="text-[10px] text-muted-foreground mt-1">
                              {t("instructionReadAt")}{" "}
                              {new Date(n.readAt).toLocaleString(language === "ar" ? "ar" : "en", {
                                dateStyle: "short",
                                timeStyle: "short",
                              })}
                            </p>
                          )}
                        </>
                      ) : (
                        <Badge variant="outline" className="text-amber-700 border-amber-300 bg-amber-50 gap-1">
                          <Clock3 className="h-3 w-3" />
                          {t("instructionUnreadStatus")}
                        </Badge>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* نافذة المحادثة المستمرة مع المندوب */}
      <ChatDialog
        open={!!chatTarget}
        onOpenChange={(v) => {
          if (!v) {
            setChatTarget(null);
            utils.chat.adminSummaries.invalidate();
          }
        }}
        title={t("chatTitle")}
        subtitle={chatTarget?.name}
        viewer="staff"
        messages={(chatMessages ?? []) as never}
        isLoading={chatLoading}
        inputValue={chatInput}
        onInputChange={setChatInput}
        onSend={() =>
          chatTarget &&
          chatSendMutation.mutate({ driverId: chatTarget.id, body: chatInput.trim() })
        }
        sending={chatSendMutation.isPending}
      />
    </AdminLayout>
  );
}

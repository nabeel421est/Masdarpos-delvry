import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { useLanguage } from "@/contexts/LanguageContext";
import { useDriverAuth } from "@/hooks/useDriverAuth";
import { trpc } from "@/lib/trpc";
import {
  Bike,
  BellRing,
  BellOff,
  CheckCircle2,
  Loader2,
  LogOut,
  MapPin,
  Navigation,
  Package,
  Phone,
  RefreshCw,
  Truck,
  User,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

// ==================== صوت التنبيه للمندوب ====================
const DRIVER_SOUND_KEY = "driver_notification_sound";

function getDriverSoundPref(): boolean {
  try {
    return localStorage.getItem(DRIVER_SOUND_KEY) !== "off";
  } catch {
    return true;
  }
}

function playDriverAlertSound() {
  try {
    const AudioCtx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    // نغمة تنبيه مزدوجة صاعدة لجذب انتباه المندوب
    const notes = [
      { freq: 880, start: 0, dur: 0.15 },
      { freq: 1174.66, start: 0.18, dur: 0.15 },
      { freq: 880, start: 0.4, dur: 0.15 },
      { freq: 1174.66, start: 0.58, dur: 0.22 },
    ];
    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = n.freq;
      gain.gain.setValueAtTime(0.001, ctx.currentTime + n.start);
      gain.gain.exponentialRampToValueAtTime(0.35, ctx.currentTime + n.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + n.start + n.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + n.start);
      osc.stop(ctx.currentTime + n.start + n.dur + 0.05);
    }
    setTimeout(() => ctx.close(), 1500);
  } catch {
    // Web Audio غير متاح
  }
}

export default function DriverPortal() {
  const { token, driver, isAuthenticated, loading, saveSession, clearSession } = useDriverAuth();
  const { t, dir } = useLanguage();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-sky-100 via-blue-50 to-sky-200">
        <Loader2 className="w-8 h-8 animate-spin text-sky-500" />
      </div>
    );
  }

  return (
    <div dir={dir} className="min-h-screen bg-gradient-to-br from-sky-100 via-blue-50 to-sky-200">
      {isAuthenticated && token && driver ? (
        <DriverHome token={token} driverName={driver.name} onLogout={clearSession} driverId={driver.id} />
      ) : (
        <DriverLogin onLogin={saveSession} />
      )}
    </div>
  );
}

// ==================== شاشة تسجيل الدخول ====================
function DriverLogin({ onLogin }: { onLogin: (token: string, info: { id: number; name: string; phone: string; username: string }) => void }) {
  const { t } = useLanguage();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  const loginMutation = trpc.auth.driverLogin.useMutation({
    onSuccess: (data) => {
      onLogin(data.token, data.driver);
      toast.success(`${t("welcomeBack")} ${data.driver.name}`);
    },
    onError: (err) => {
      toast.error(err.message || t("loginFailed"));
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      toast.error(t("fillAllFields"));
      return;
    }
    loginMutation.mutate({ username: username.trim(), password });
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4">
      <div className="absolute top-4 start-4">
        <LanguageSwitcher />
      </div>
      <div className="flex flex-col items-center mb-8">
        <div className="w-20 h-20 rounded-3xl bg-sky-500 flex items-center justify-center shadow-lg shadow-sky-200 mb-4">
          <Bike className="w-10 h-10 text-white" />
        </div>
        <h1 className="text-3xl font-bold text-sky-800">{t("driverPortal")}</h1>
        <p className="text-sky-600 mt-1">{t("driverPortalDescription")}</p>
      </div>

      <Card className="w-full max-w-md border-0 shadow-xl bg-white/90 backdrop-blur">
        <CardHeader>
          <CardTitle className="text-center text-xl">{t("login")}</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="username">{t("username")}</Label>
              <div className="relative">
                <User className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  id="username"
                  className="ps-9"
                  placeholder={t("enterUsername")}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoComplete="username"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">{t("password")}</Label>
              <Input
                id="password"
                type="password"
                placeholder={t("enterPassword")}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
              />
            </div>
            <Button type="submit" className="w-full bg-sky-500 hover:bg-sky-600 text-white" disabled={loginMutation.isPending}>
              {loginMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin me-2" />
                  {t("loggingIn")}
                </>
              ) : (
                t("login")
              )}
            </Button>
          </form>
          <div className="mt-4 text-center">
            <a href="/" className="text-sm text-sky-600 hover:underline">
              {t("goToAdminLogin")}
            </a>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ==================== الشاشة الرئيسية بعد الدخول ====================
function DriverHome({ token, driverName, driverId, onLogout }: { token: string; driverName: string; driverId: number; onLogout: () => void }) {
  const { t } = useLanguage();
  const utils = trpc.useUtils();
  const [gpsOn, setGpsOn] = useState(false);
  const watchIdRef = useRef<number | null>(null);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(getDriverSoundPref);
  const knownOrderIdsRef = useRef<Set<number> | null>(null);

  const logoutMutation = trpc.auth.driverLogout.useMutation();

  // الطلب النشط الحالي
  const { data: myOrder, isLoading: myOrderLoading } = trpc.orders.myActiveOrder.useQuery(
    { token },
    { refetchInterval: 8000 }
  );

  // الطلبات المتاحة (تحديث تلقائي كل 8 ثوانٍ)
  const { data: availableOrders, isLoading: availableLoading, refetch: refetchAvailable } = trpc.orders.available.useQuery(
    { token },
    { refetchInterval: 8000 }
  );

  const updateLocationMutation = trpc.drivers.updateLocation.useMutation();

  // تنبيه صوتي + toast عند ظهور طلب جديد متاح
  useEffect(() => {
    if (!availableOrders) return;
    const currentIds = new Set(availableOrders.map((o) => o.id));
    if (knownOrderIdsRef.current === null) {
      // أول تحميل: حفظ المرجع فقط بدون تنبيه
      knownOrderIdsRef.current = currentIds;
      return;
    }
    const newOrders = availableOrders.filter((o) => !knownOrderIdsRef.current!.has(o.id));
    if (newOrders.length > 0) {
      if (getDriverSoundPref()) playDriverAlertSound();
      for (const o of newOrders.slice(0, 3)) {
        toast.info(t("newOrderAvailable"), {
          description: `${o.orderNumber} — ${o.products}`,
          duration: 8000,
        });
      }
    }
    knownOrderIdsRef.current = currentIds;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [availableOrders]);

  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    try {
      localStorage.setItem(DRIVER_SOUND_KEY, next ? "on" : "off");
    } catch {
      /* ignore */
    }
    if (next) playDriverAlertSound();
    toast.success(next ? t("soundOn") : t("soundOff"));
  };

  // مشاركة الموقع الجغرافي أثناء وجود طلب قيد التوصيل
  useEffect(() => {
    if (!gpsOn) {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      return;
    }
    if (!("geolocation" in navigator)) {
      toast.error(t("locationError"));
      setGpsOn(false);
      return;
    }
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        updateLocationMutation.mutate({ token, lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      () => {
        toast.error(t("locationError"));
        setGpsOn(false);
      },
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 15000 }
    );
    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gpsOn, token]);

  const acceptMutation = trpc.orders.driverAccept.useMutation({
    onSuccess: () => {
      toast.success(t("orderAcceptedByYou"));
      utils.orders.myActiveOrder.invalidate();
      utils.orders.available.invalidate();
    },
    onError: (err) => {
      toast.error(err.message === "لديك طلب نشط بالفعل" ? t("youHaveActiveOrder") : err.message);
      utils.orders.available.invalidate();
    },
  });

  const updateStatusMutation = trpc.orders.updateStatus.useMutation({
    onSuccess: (_data, vars) => {
      toast.success(vars.status === "in_delivery" ? t("deliveryStarted") : t("orderDelivered"));
      utils.orders.myActiveOrder.invalidate();
      if (vars.status === "delivered") setGpsOn(false);
    },
    onError: (err) => toast.error(err.message),
  });

  const handleLogout = () => {
    logoutMutation.mutate({ token, driverId });
    setGpsOn(false);
    onLogout();
  };

  const statusBadge = (status: string) => {
    const map: Record<string, { label: string; cls: string }> = {
      new: { label: t("statusNew"), cls: "bg-blue-100 text-blue-700" },
      accepted: { label: t("statusAccepted"), cls: "bg-amber-100 text-amber-700" },
      in_delivery: { label: t("statusInDelivery"), cls: "bg-orange-100 text-orange-700" },
      delivered: { label: t("statusDelivered"), cls: "bg-green-100 text-green-700" },
    };
    const item = map[status] ?? { label: status, cls: "bg-gray-100 text-gray-700" };
    return <Badge className={`${item.cls} border-0`}>{item.label}</Badge>;
  };

  return (
    <div className="min-h-screen pb-10">
      {/* الشريط العلوي */}
      <header className="bg-white/80 backdrop-blur border-b border-sky-100 sticky top-0 z-10">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-sky-500 flex items-center justify-center">
              <Bike className="w-5 h-5 text-white" />
            </div>
            <div>
              <p className="font-bold text-sm">{driverName}</p>
              <p className="text-xs text-muted-foreground">{t("driverPortal")}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <LanguageSwitcher />
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleSound}
              title={soundEnabled ? t("soundOn") : t("soundOff")}
            >
              {soundEnabled ? (
                <BellRing className="w-4 h-4 text-sky-600" />
              ) : (
                <BellOff className="w-4 h-4 text-muted-foreground" />
              )}
            </Button>
            <Button variant="ghost" size="icon" onClick={handleLogout} title={t("logout")}>
              <LogOut className="w-4 h-4 text-red-500" />
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 mt-4">
        {/* زر مشاركة الموقع */}
        <Card className={`border-0 shadow-sm mb-4 ${gpsOn ? "bg-green-50" : "bg-white"}`}>
          <CardContent className="p-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Navigation className={`w-5 h-5 ${gpsOn ? "text-green-600" : "text-muted-foreground"}`} />
              <span className="text-sm font-medium">
                {gpsOn ? t("locationSharing") : t("locationSharingOff")}
              </span>
            </div>
            <Button
              size="sm"
              variant={gpsOn ? "destructive" : "default"}
              className={gpsOn ? "" : "bg-sky-500 hover:bg-sky-600 text-white"}
              onClick={() => setGpsOn((v) => !v)}
            >
              {gpsOn ? t("close") : t("shareLocation")}
            </Button>
          </CardContent>
        </Card>

        <Tabs defaultValue={myOrder ? "current" : "available"} className="w-full">
          <TabsList className="w-full grid grid-cols-2 bg-sky-100">
            <TabsTrigger value="available" className="data-[state=active]:bg-white">
              <Package className="w-4 h-4 me-1" />
              {t("availableOrders")}
              {availableOrders && availableOrders.length > 0 && (
                <Badge className="ms-1 bg-sky-500 text-white border-0 h-5 min-w-5 px-1">{availableOrders.length}</Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="current" className="data-[state=active]:bg-white">
              <Truck className="w-4 h-4 me-1" />
              {t("myOrder")}
            </TabsTrigger>
          </TabsList>

          {/* الطلبات المتاحة */}
          <TabsContent value="available" className="mt-4 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs text-muted-foreground">{t("waitingNewOrders")}</p>
              <Button variant="ghost" size="sm" onClick={() => refetchAvailable()}>
                <RefreshCw className="w-4 h-4 me-1" />
                {t("refreshOrders")}
              </Button>
            </div>
            {availableLoading ? (
              <div className="flex justify-center py-10">
                <Loader2 className="w-6 h-6 animate-spin text-sky-500" />
              </div>
            ) : !availableOrders || availableOrders.length === 0 ? (
              <Card className="border-0 shadow-sm">
                <CardContent className="py-12 text-center text-muted-foreground">
                  <Package className="w-10 h-10 mx-auto mb-3 opacity-40" />
                  <p className="text-sm">{t("noAvailableOrders")}</p>
                </CardContent>
              </Card>
            ) : (
              availableOrders.map((order) => (
                <Card key={order.id} className="border-0 shadow-sm">
                  <CardContent className="p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <p className="font-bold text-sky-700">{order.orderNumber}</p>
                      {statusBadge(order.status)}
                    </div>
                    <p className="text-sm">{order.products}</p>
                    <div className="space-y-1 text-xs text-muted-foreground">
                      <p className="flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-sky-500" />
                        <span className="font-medium">{t("pickupFrom")}:</span> {order.pickupAddress}
                      </p>
                      <p className="flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-orange-500" />
                        <span className="font-medium">{t("deliverTo")}:</span> {order.deliveryAddress}
                      </p>
                      {order.notes && <p>📝 {order.notes}</p>}
                    </div>
                    <Button
                      className="w-full bg-sky-500 hover:bg-sky-600 text-white"
                      disabled={acceptMutation.isPending || !!myOrder}
                      onClick={() => acceptMutation.mutate({ token, orderId: order.id })}
                    >
                      {acceptMutation.isPending ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <>
                          <CheckCircle2 className="w-4 h-4 me-1" />
                          {t("acceptThisOrder")}
                        </>
                      )}
                    </Button>
                  </CardContent>
                </Card>
              ))
            )}
          </TabsContent>

          {/* طلبي الحالي */}
          <TabsContent value="current" className="mt-4">
            {myOrderLoading ? (
              <div className="flex justify-center py-10">
                <Loader2 className="w-6 h-6 animate-spin text-sky-500" />
              </div>
            ) : !myOrder ? (
              <Card className="border-0 shadow-sm">
                <CardContent className="py-12 text-center text-muted-foreground">
                  <Truck className="w-10 h-10 mx-auto mb-3 opacity-40" />
                  <p className="text-sm">{t("noActiveOrder")}</p>
                </CardContent>
              </Card>
            ) : (
              <Card className="border-0 shadow-md">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-base text-sky-700">{myOrder.orderNumber}</CardTitle>
                    {statusBadge(myOrder.status)}
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="p-3 bg-sky-50 rounded-lg">
                    <p className="text-sm font-medium mb-1">{t("items")}</p>
                    <p className="text-sm text-muted-foreground whitespace-pre-wrap">{myOrder.products}</p>
                  </div>

                  <div className="space-y-2 text-sm">
                    <p className="flex items-center gap-2">
                      <User className="w-4 h-4 text-sky-500" />
                      {myOrder.customerName}
                    </p>
                    <p className="flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-sky-500" />
                      <span className="font-medium">{t("pickupFrom")}:</span> {myOrder.pickupAddress}
                    </p>
                    <p className="flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-orange-500" />
                      <span className="font-medium">{t("deliverTo")}:</span> {myOrder.deliveryAddress}
                    </p>
                    {myOrder.notes && (
                      <p className="text-xs text-muted-foreground">📝 {myOrder.notes}</p>
                    )}
                  </div>

                  {myOrder.customerPhone && (
                    <a href={`tel:${myOrder.customerPhone}`}>
                      <Button variant="outline" className="w-full border-sky-200 text-sky-700">
                        <Phone className="w-4 h-4 me-1" />
                        {t("callCustomer")} ({myOrder.customerPhone})
                      </Button>
                    </a>
                  )}

                  {/* أزرار تحديث الحالة */}
                  {myOrder.status === "accepted" && (
                    <Button
                      className="w-full bg-orange-500 hover:bg-orange-600 text-white"
                      disabled={updateStatusMutation.isPending}
                      onClick={() => {
                        updateStatusMutation.mutate({ token, orderId: myOrder.id, status: "in_delivery" });
                        setGpsOn(true);
                      }}
                    >
                      <Truck className="w-4 h-4 me-1" />
                      {t("startDelivery")}
                    </Button>
                  )}
                  {myOrder.status === "in_delivery" && (
                    <Button
                      className="w-full bg-green-500 hover:bg-green-600 text-white"
                      disabled={updateStatusMutation.isPending}
                      onClick={() => updateStatusMutation.mutate({ token, orderId: myOrder.id, status: "delivered" })}
                    >
                      <CheckCircle2 className="w-4 h-4 me-1" />
                      {t("markDelivered")}
                    </Button>
                  )}
                </CardContent>
              </Card>
            )}
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}

import AdminLayout from "@/components/AdminLayout";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { LocationPicker } from "@/components/LocationPicker";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useLanguage } from "@/contexts/LanguageContext";
import { trpc } from "@/lib/trpc";
import { Bell, KeyRound, Loader2, Store, Timer } from "lucide-react";
import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";

const SOUND_KEY = "notification_sound";

function getSoundPref(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) !== "off";
  } catch {
    return true;
  }
}

export default function AdminSettings() {
  const { isAuthenticated, loading } = useAdminAuth();
  const [, navigate] = useLocation();

  useEffect(() => {
    if (!loading && !isAuthenticated) navigate("/");
  }, [isAuthenticated, loading, navigate]);

  return (
    <AdminLayout>
      <SettingsContent />
    </AdminLayout>
  );
}

function SettingsContent() {
  const { t } = useLanguage();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [soundEnabled, setSoundEnabled] = useState<boolean>(getSoundPref);

  const changePasswordMutation = trpc.auth.adminChangePassword.useMutation({
    onSuccess: () => {
      toast.success(t("passwordChanged"));
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    },
    onError: (err) => {
      toast.error(err.message === "كلمة المرور الحالية غير صحيحة" ? t("wrongCurrentPassword") : err.message);
    },
  });

  const handleChangePassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword || !newPassword) {
      toast.error(t("fillAllFields"));
      return;
    }
    if (newPassword.length < 6) {
      toast.error(t("passwordTooShort"));
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error(t("passwordsDontMatch"));
      return;
    }
    changePasswordMutation.mutate({ currentPassword, newPassword });
  };

  const toggleSound = (checked: boolean) => {
    setSoundEnabled(checked);
    try {
      localStorage.setItem(SOUND_KEY, checked ? "on" : "off");
    } catch {}
    toast.success(checked ? t("soundOn") : t("soundOff"));
  };

  return (
    <div className="p-6 max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{t("settings")}</h1>
        <p className="text-sm text-muted-foreground mt-1">{t("settingsDescription")}</p>
      </div>

      {/* تغيير كلمة المرور */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <KeyRound className="w-4 h-4 text-sky-500" />
            {t("changePassword")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleChangePassword} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="current">{t("currentPassword")}</Label>
              <Input
                id="current"
                type="password"
                placeholder={t("enterCurrentPassword")}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                autoComplete="current-password"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="new">{t("newPassword")}</Label>
              <Input
                id="new"
                type="password"
                placeholder={t("enterNewPassword")}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                autoComplete="new-password"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirm">{t("confirmNewPassword")}</Label>
              <Input
                id="confirm"
                type="password"
                placeholder={t("confirmNewPassword")}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
              />
            </div>
            <Button
              type="submit"
              className="bg-sky-500 hover:bg-sky-600 text-white"
              disabled={changePasswordMutation.isPending}
            >
              {changePasswordMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin me-2" />
                  {t("changing")}
                </>
              ) : (
                t("changePassword")
              )}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* إعدادات الإشعارات */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Bell className="w-4 h-4 text-sky-500" />
            {t("notificationSettings")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">{t("notificationSound")}</p>
              <CardDescription className="text-xs mt-0.5">{t("notificationSoundDesc")}</CardDescription>
            </div>
            <Switch checked={soundEnabled} onCheckedChange={toggleSound} />
          </div>
        </CardContent>
      </Card>

      {/* بيانات المحل */}
      <StoreInfoCard />

      {/* مدة التأخر المسموح بها */}
      <DelayThresholdCard />
    </div>
  );
}

function StoreInfoCard() {
  const { t } = useLanguage();
  const utils = trpc.useUtils();
  const { data: storeInfo, isLoading } = trpc.settings.storeInfo.useQuery();
  const [address, setAddress] = useState("");
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    if (!isLoading && !initialized) {
      if (storeInfo) {
        setAddress(storeInfo.address);
        setLocation({ lat: storeInfo.lat, lng: storeInfo.lng });
      }
      setInitialized(true);
    }
  }, [isLoading, storeInfo, initialized]);

  const saveMutation = trpc.settings.setStoreInfo.useMutation({
    onSuccess: () => {
      toast.success(t("storeInfoSaved"));
      utils.settings.storeInfo.invalidate();
    },
    onError: (err) => toast.error(err.message),
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!address.trim()) {
      toast.error(t("enterStoreAddress"));
      return;
    }
    if (!location) {
      toast.error(t("pickStoreLocation"));
      return;
    }
    saveMutation.mutate({ address: address.trim(), lat: location.lat, lng: location.lng });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Store className="w-4 h-4 text-sky-500" />
          {t("storeInfo")}
        </CardTitle>
        <CardDescription className="text-xs">{t("storeInfoDesc")}</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="storeAddress">{t("storeAddress")}</Label>
            <Input
              id="storeAddress"
              placeholder={t("storeAddressPlaceholder")}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label>{t("storeLocation")}</Label>
            <LocationPicker value={location} onChange={setLocation} hint={t("tapMapToPick")} />
          </div>
          <Button
            type="submit"
            className="bg-sky-500 hover:bg-sky-600 text-white"
            disabled={saveMutation.isPending}
          >
            {saveMutation.isPending ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin me-2" />
                {t("saving")}
              </>
            ) : (
              t("saveStoreInfo")
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function DelayThresholdCard() {
  const { t } = useLanguage();
  const utils = trpc.useUtils();
  const { data, isLoading } = trpc.settings.delayThreshold.useQuery();
  const [minutes, setMinutes] = useState("");
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    if (!isLoading && !initialized && data) {
      setMinutes(String(data.minutes));
      setInitialized(true);
    }
  }, [isLoading, data, initialized]);

  const saveMutation = trpc.settings.setDelayThreshold.useMutation({
    onSuccess: () => {
      toast.success(t("delayThresholdSaved"));
      utils.settings.delayThreshold.invalidate();
      utils.orders.delayedOrders.invalidate();
    },
    onError: (err) => toast.error(err.message),
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const n = parseInt(minutes, 10);
    if (!Number.isFinite(n) || n < 1 || n > 180) {
      toast.error(t("delayThresholdInvalid"));
      return;
    }
    saveMutation.mutate({ minutes: n });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Timer className="w-4 h-4 text-sky-500" />
          {t("delayThresholdTitle")}
        </CardTitle>
        <CardDescription className="text-xs">{t("delayThresholdDesc")}</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="delayMinutes">{t("delayThresholdLabel")}</Label>
            <Input
              id="delayMinutes"
              type="number"
              min={1}
              max={180}
              className="w-40"
              value={minutes}
              onChange={(e) => setMinutes(e.target.value)}
            />
          </div>
          <Button
            type="submit"
            className="bg-sky-500 hover:bg-sky-600 text-white"
            disabled={saveMutation.isPending}
          >
            {saveMutation.isPending ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin me-2" />
                {t("saving")}
              </>
            ) : (
              t("save")
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

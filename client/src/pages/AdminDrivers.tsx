import { useAdminAuth } from "@/hooks/useAdminAuth";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import AdminLayout from "@/components/AdminLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { LocationPicker } from "@/components/LocationPicker";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { COUNTRIES } from "@/lib/countries";
import PhoneInput, { composePhone, splitPhone } from "@/components/PhoneInput";
import { trpc } from "@/lib/trpc";
import { Check, ChevronsUpDown, Loader2, MapPin, MessageSquare, Pencil, Phone, Plus, ShieldCheck, Star, Store, Trash2, Truck, UserCheck, UserX, Wifi, WifiOff } from "lucide-react";
import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";
import { useLanguage } from "@/contexts/LanguageContext";

// حقل اختيار الدولة مع بحث (نفس نمط تسجيل العميل)
function CountrySelect({
  value,
  onChange,
  dir,
}: {
  value: string;
  onChange: (v: string) => void;
  dir: string;
}) {
  const { t, language } = useLanguage();
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" role="combobox" className="w-full justify-between bg-white font-normal">
          {value || t("selectCountry")}
          <ChevronsUpDown className="h-4 w-4 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] p-0" dir={dir}>
        <Command>
          <CommandInput placeholder={t("searchCountry")} />
          <CommandList>
            <CommandEmpty>{t("noCountryFound")}</CommandEmpty>
            <CommandGroup>
              {COUNTRIES.map((c) => {
                const label = language === "ar" ? c.ar : c.en;
                return (
                  <CommandItem
                    key={c.code}
                    value={`${c.ar} ${c.en}`}
                    onSelect={() => {
                      onChange(label);
                      setOpen(false);
                    }}
                  >
                    <Check className={`h-4 w-4 ${value === label ? "opacity-100" : "opacity-0"}`} />
                    {label}
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

export default function AdminDrivers() {
  const { isAuthenticated, loading } = useAdminAuth();
  const [, navigate] = useLocation();
  const { t, dir, language } = useLanguage();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", phone: "", username: "", password: "", country: "", city: "" });
  const [formDial, setFormDial] = useState("BH");
  const [formBranchId, setFormBranchId] = useState<string>("none");
  const [editOpen, setEditOpen] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState({ name: "", phone: "", username: "", password: "", country: "", city: "" });
  const [editDial, setEditDial] = useState("BH");
  const [editBranchId, setEditBranchId] = useState<string>("none");
  const [ratingsOpen, setRatingsOpen] = useState(false);
  const [ratingsDriver, setRatingsDriver] = useState<{ id: number; name: string } | null>(null);
  // نافذة خريطة تواجد المندوب
  const [locationDriver, setLocationDriver] = useState<{
    id: number;
    name: string;
    lat: number;
    lng: number;
    lastUpdate: Date | string | null;
  } | null>(null);

  useEffect(() => {
    if (!loading && !isAuthenticated) navigate("/admin");
  }, [isAuthenticated, loading, navigate]);

  const utils = trpc.useUtils();
  const { data: drivers, isLoading } = trpc.drivers.list.useQuery(undefined, { refetchInterval: 15000 });
  const { data: branches } = trpc.branches.list.useQuery();
  const branchMap = new Map((branches ?? []).map((b) => [b.id, b.name]));
  const { data: ratingStats } = trpc.ratings.driverStats.useQuery(undefined, { refetchInterval: 30000 });
  const ratingMap = new Map((ratingStats ?? []).map((r) => [r.driverId, r]));
  const { data: driverRatings, isLoading: ratingsLoading } = trpc.ratings.driverDetails.useQuery(
    { driverId: ratingsDriver?.id ?? 0 },
    { enabled: ratingsOpen && !!ratingsDriver }
  );
  const createMutation = trpc.drivers.create.useMutation({
    onSuccess: () => {
      toast.success(t("driverAdded"));
      utils.drivers.list.invalidate();
      setOpen(false);
      setForm({ name: "", phone: "", username: "", password: "", country: "", city: "" });
      setFormBranchId("none");
    },
    onError: (e) => toast.error(e.message),
  });
  const toggleMutation = trpc.drivers.toggleActive.useMutation({
    onSuccess: (_data, variables) => {
      toast.success(
        variables.isActive
          ? (language === "ar" ? "المندوب الآن متاح" : "Driver is now available")
          : (language === "ar" ? "المندوب الآن غير متاح" : "Driver is now unavailable")
      );
      utils.drivers.list.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });
  const updateMutation = trpc.drivers.update.useMutation({
    onSuccess: () => {
      toast.success(t("driverUpdated"));
      utils.drivers.list.invalidate();
      setEditOpen(false);
      setEditId(null);
    },
    onError: (e) => toast.error(e.message),
  });
  const supervisorMutation = trpc.drivers.setSupervisor.useMutation({
    onSuccess: (_data, variables) => {
      toast.success(variables.isSupervisor ? t("supervisorGranted") : t("supervisorRevoked"));
      utils.drivers.list.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });
  const [areaDrafts, setAreaDrafts] = useState<Record<number, string>>({});
  const supervisorAreaMutation = trpc.drivers.setSupervisorArea.useMutation({
    onSuccess: () => {
      toast.success(t("supervisorAreaSaved"));
      utils.drivers.list.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);
  const deleteMutation = trpc.drivers.delete.useMutation({
    onSuccess: () => {
      toast.success(language === "ar" ? "تم حذف المندوب بنجاح" : "Driver deleted successfully");
      utils.drivers.list.invalidate();
      setDeleteTarget(null);
    },
    onError: (e) => {
      toast.error(e.message || (language === "ar" ? "تعذر حذف المندوب" : "Failed to delete driver"));
      setDeleteTarget(null);
    },
  });

  const openEdit = (driver: { id: number; name: string; phone: string; username: string; country?: string | null; city?: string | null; branchId?: number | null }) => {
    setEditId(driver.id);
    const parts = splitPhone(driver.phone);
    setEditDial(parts.dial);
    setEditForm({
      name: driver.name,
      phone: parts.local,
      username: driver.username,
      password: "",
      country: driver.country ?? "",
      city: driver.city ?? "",
    });
    setEditBranchId(driver.branchId != null ? String(driver.branchId) : "none");
    setEditOpen(true);
  };

  const fieldLabels: Record<string, string> = {
    name: t("driverName"),
    phone: t("driverPhone"),
    username: t("driverUsername"),
    password: t("driverPassword"),
  };

  return (
    <AdminLayout>
      <div className="p-6 space-y-6">
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-l from-blue-700 via-blue-600 to-sky-500 p-6 text-white shadow-lg shadow-blue-200/60 flex items-center justify-between flex-wrap gap-3">
          <div className="absolute -top-10 -start-10 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
          <div className="relative">
            <h2 className="text-2xl font-bold">{t("drivers")}</h2>
            <p className="text-sm mt-1 text-blue-100">{language === "ar" ? "إضافة وإدارة مندوبي التوصيل" : "Add and manage delivery drivers"}</p>
          </div>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button className="relative bg-white text-blue-700 hover:bg-blue-50 shadow-sm">
                <Plus className="h-4 w-4 me-2" />
                {t("addDriver")}
              </Button>
            </DialogTrigger>
            <DialogContent dir={dir}>
              <DialogHeader>
                <DialogTitle>{t("addDriver")}</DialogTitle>
                <DialogDescription>
                  {language === "ar" ? "أدخل بيانات المندوب الجديد" : "Enter the new driver's details"}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                {[
                  { key: "name", placeholder: language === "ar" ? "أحمد محمد" : "John Smith" },
                  { key: "username", placeholder: "ahmed123" },
                  { key: "password", placeholder: "••••••", type: "password" },
                ].map(({ key, placeholder, type }) => (
                  <div key={key}>
                    <Label className="mb-1.5 block">{fieldLabels[key]}</Label>
                    <Input
                      type={type ?? "text"}
                      placeholder={placeholder}
                      value={form[key as keyof typeof form]}
                      onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                    />
                  </div>
                ))}
                <div>
                  <Label className="mb-1.5 block">{fieldLabels.phone}</Label>
                  <PhoneInput
                    dialCountry={formDial}
                    onDialCountryChange={setFormDial}
                    value={form.phone}
                    onChange={(v) => setForm({ ...form, phone: v })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label className="mb-1.5 block">{t("country")}</Label>
                    <CountrySelect value={form.country} onChange={(v) => setForm({ ...form, country: v })} dir={dir} />
                  </div>
                  <div>
                    <Label className="mb-1.5 block">{t("city")}</Label>
                    <Input
                      placeholder={t("enterCity")}
                      value={form.city}
                      onChange={(e) => setForm({ ...form, city: e.target.value })}
                    />
                  </div>
                </div>
                <div>
                  <Label className="mb-1.5 block">{t("driverBranch")}</Label>
                  <Select value={formBranchId} onValueChange={setFormBranchId}>
                    <SelectTrigger>
                      <SelectValue placeholder={t("selectBranch")} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">{t("noBranch")}</SelectItem>
                      {(branches ?? []).map((b) => (
                        <SelectItem key={b.id} value={String(b.id)}>
                          {b.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <Button
                  className="w-full"
                  onClick={() =>
                    createMutation.mutate({
                      ...form,
                      phone: composePhone(formDial, form.phone.trim()),
                      branchId: formBranchId === "none" ? null : Number(formBranchId),
                    })
                  }
                  disabled={createMutation.isPending || !form.name || !form.phone || !form.username || !form.password}
                >
                  {createMutation.isPending ? t("loading") : t("addDriver")}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>

        {/* نافذة تعديل بيانات المندوب */}
        <Dialog open={editOpen} onOpenChange={setEditOpen}>
          <DialogContent dir={dir} className="max-w-md" showCloseButton={false}>
            <DialogHeader className={dir === "rtl" ? "text-right sm:text-right" : "text-left sm:text-left"}>
              <DialogTitle className="flex items-center gap-2">
                <Pencil className="h-4 w-4 text-sky-600" />
                {t("editDriver")}
              </DialogTitle>
              <DialogDescription>
                {language === "ar"
                  ? "عدّل بيانات المندوب ثم اضغط حفظ التعديلات"
                  : "Edit the driver's details, then press Save Changes"}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label className="mb-1.5 block">{t("driverName")}</Label>
                <Input
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                />
              </div>
              <div>
                <Label className="mb-1.5 block">{t("driverPhone")}</Label>
                <PhoneInput
                  dialCountry={editDial}
                  onDialCountryChange={setEditDial}
                  value={editForm.phone}
                  onChange={(v) => setEditForm({ ...editForm, phone: v })}
                />
              </div>
              <div>
                <Label className="mb-1.5 block">{t("driverUsername")}</Label>
                <Input
                  dir="ltr"
                  className={dir === "rtl" ? "text-right" : ""}
                  value={editForm.username}
                  onChange={(e) => setEditForm({ ...editForm, username: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="mb-1.5 block">{t("country")}</Label>
                  <CountrySelect value={editForm.country} onChange={(v) => setEditForm({ ...editForm, country: v })} dir={dir} />
                </div>
                <div>
                  <Label className="mb-1.5 block">{t("city")}</Label>
                  <Input
                    placeholder={t("enterCity")}
                    value={editForm.city}
                    onChange={(e) => setEditForm({ ...editForm, city: e.target.value })}
                  />
                </div>
              </div>
              <div>
                <Label className="mb-1.5 block">{t("driverBranch")}</Label>
                <Select value={editBranchId} onValueChange={setEditBranchId}>
                  <SelectTrigger>
                    <SelectValue placeholder={t("selectBranch")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">{t("noBranch")}</SelectItem>
                    {(branches ?? []).map((b) => (
                      <SelectItem key={b.id} value={String(b.id)}>
                        {b.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="mb-1.5 block">
                  {language === "ar" ? "كلمة مرور جديدة" : "New password"}
                </Label>
                <Input
                  type="password"
                  placeholder={language === "ar" ? "اتركها فارغة للإبقاء على الحالية" : "Leave empty to keep current"}
                  value={editForm.password}
                  onChange={(e) => setEditForm({ ...editForm, password: e.target.value })}
                />
                {editForm.password.length > 0 && editForm.password.length < 6 && (
                  <p className="text-xs text-red-500 mt-1">
                    {language === "ar" ? "كلمة المرور يجب أن تكون 6 أحرف على الأقل" : "Password must be at least 6 characters"}
                  </p>
                )}
              </div>
              <div className="flex gap-2 pt-2">
                <Button
                  className="flex-1"
                  onClick={() =>
                    editId &&
                    updateMutation.mutate({
                      id: editId,
                      ...editForm,
                      phone: composePhone(editDial, editForm.phone.trim()),
                      branchId: editBranchId === "none" ? null : Number(editBranchId),
                    })
                  }
                  disabled={
                    updateMutation.isPending ||
                    !editForm.name ||
                    !editForm.phone ||
                    !editForm.username ||
                    (editForm.password.length > 0 && editForm.password.length < 6)
                  }
                >
                  {updateMutation.isPending ? t("loading") : t("saveChanges")}
                </Button>
                <Button variant="outline" className="flex-1" onClick={() => setEditOpen(false)}>
                  {language === "ar" ? "إلغاء" : "Cancel"}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* نافذة تعليقات العملاء التفصيلية */}
        <Dialog open={ratingsOpen} onOpenChange={setRatingsOpen}>
          <DialogContent dir={dir} className="max-w-lg max-h-[80vh] overflow-y-auto">
            <DialogHeader className={dir === "rtl" ? "text-right sm:text-right" : "text-left sm:text-left"}>
              <DialogTitle className="flex items-center gap-2">
                <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                {language === "ar" ? `تقييمات ${ratingsDriver?.name ?? ""}` : `Ratings for ${ratingsDriver?.name ?? ""}`}
              </DialogTitle>
              <DialogDescription>
                {language === "ar" ? "تعليقات العملاء وتقييماتهم التفصيلية" : "Detailed customer ratings and comments"}
              </DialogDescription>
            </DialogHeader>
            {ratingsLoading ? (
              <div className="space-y-3">
                {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-20 rounded-lg" />)}
              </div>
            ) : !driverRatings || driverRatings.length === 0 ? (
              <div className="py-8 text-center text-muted-foreground">
                <MessageSquare className="h-10 w-10 mx-auto mb-2 text-gray-300" />
                <p className="text-sm">{t("noRatingsYet")}</p>
              </div>
            ) : (
              <div className="space-y-3">
                {driverRatings.map((r) => (
                  <div key={r.id} className="p-3 rounded-lg border bg-muted/30">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="font-medium text-sm">{r.customerName ?? (language === "ar" ? "عميل" : "Customer")}</span>
                      <span className="inline-flex items-center gap-0.5">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <Star
                            key={i}
                            className={`h-3.5 w-3.5 ${i < r.stars ? "fill-amber-400 text-amber-400" : "text-gray-300"}`}
                          />
                        ))}
                      </span>
                    </div>
                    {r.comment && (
                      <p className="text-sm text-foreground/80 mb-1.5 leading-relaxed">{r.comment}</p>
                    )}
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span dir="ltr">{r.orderNumber ?? ""}</span>
                      <span>{r.createdAt ? new Date(r.createdAt).toLocaleString(language === "ar" ? "ar-EG" : "en-US") : ""}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </DialogContent>
        </Dialog>

        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-36 rounded-xl" />)}
          </div>
        ) : drivers?.length === 0 ? (
          <Card className="border-0 shadow-sm">
            <CardContent className="py-16 text-center">
              <Truck className="h-12 w-12 text-muted-foreground mx-auto mb-3" />
              <p className="text-muted-foreground">{t("noData")}</p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {drivers?.map((driver) => (
              <Card key={driver.id} className="border-0 shadow-sm">
                <CardContent className="p-5">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-3">
                      <div className="relative w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                        <Truck className="h-5 w-5 text-primary" />
                        <span
                          className={`absolute -bottom-0.5 -end-0.5 w-3 h-3 rounded-full border-2 border-white ${driver.isAvailable ? "bg-green-500" : "bg-red-500"}`}
                          title={driver.isAvailable ? t("availableStatus") : t("unavailableStatus")}
                        />
                      </div>
                      <div>
                        <p className="font-semibold">{driver.name}</p>
                        <p className="text-xs text-muted-foreground">@{driver.username}</p>
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${driver.isActive ? "bg-sky-100 text-sky-700" : "bg-red-100 text-red-700"}`}>
                        {driver.isActive ? (language === "ar" ? "مفعّل" : "Enabled") : (language === "ar" ? "معطّل" : "Disabled")}
                      </span>
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium inline-flex items-center gap-1 ${driver.isAvailable ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>
                        <span className={`w-2 h-2 rounded-full ${driver.isAvailable ? "bg-green-500" : "bg-red-500"}`} />
                        {driver.isAvailable ? t("availableStatus") : t("unavailableStatus")}
                      </span>
                      <span className={`text-xs px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${driver.isOnline ? "bg-blue-100 text-blue-700" : "bg-gray-100 text-gray-500"}`}>
                        {driver.isOnline ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
                        {driver.isOnline ? t("online") : t("offline")}
                      </span>
                    </div>
                  </div>
                  <p className="text-sm text-muted-foreground mb-3 inline-flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5" />
                    <span dir="ltr">{driver.phone}</span>
                  </p>
                  {/* الدولة والمدينة */}
                  {(driver.country || driver.city) && (
                    <p className="text-sm text-muted-foreground mb-3 inline-flex items-center gap-1.5 ms-3">
                      <MapPin className="h-3.5 w-3.5" />
                      {[driver.country, driver.city].filter(Boolean).join(" - ")}
                    </p>
                  )}
                  {/* الفرع الذي يعمل به المندوب */}
                  {driver.branchId != null && branchMap.has(driver.branchId) && (
                    <p className="text-sm mb-3 inline-flex items-center gap-1.5 ms-3">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 text-xs font-medium">
                        <Store className="h-3 w-3" />
                        {branchMap.get(driver.branchId)}
                      </span>
                    </p>
                  )}
                  {/* متوسط تقييم المندوب */}
                  <div className="flex items-center gap-1.5 mb-3 text-sm">
                    {ratingMap.has(driver.id) ? (
                      <button
                        type="button"
                        className="inline-flex items-center gap-1.5 cursor-pointer hover:opacity-75 transition-opacity"
                        title={language === "ar" ? "عرض تعليقات العملاء" : "View customer comments"}
                        onClick={() => {
                          setRatingsDriver({ id: driver.id, name: driver.name });
                          setRatingsOpen(true);
                        }}
                      >
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 font-medium">
                          <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                          {ratingMap.get(driver.id)!.average.toFixed(1)}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          ({ratingMap.get(driver.id)!.count} {t("ratingsCount")})
                        </span>
                        <MessageSquare className="h-3.5 w-3.5 text-sky-500" />
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                        <Star className="h-3.5 w-3.5 text-gray-300" />
                        {t("noRatingsYet")}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between mb-3 p-2.5 rounded-lg bg-muted/50">
                    <span className="text-sm font-medium inline-flex items-center gap-2">
                      {driver.isActive ? (
                        <UserCheck className="h-4 w-4 text-green-600" />
                      ) : (
                        <UserX className="h-4 w-4 text-red-500" />
                      )}
                      {language === "ar" ? "تفعيل الحساب" : "Account Active"}
                    </span>
                    <Switch
                      checked={driver.isActive}
                      disabled={toggleMutation.isPending}
                      onCheckedChange={(checked) => toggleMutation.mutate({ id: driver.id, isActive: checked })}
                    />
                  </div>
                  <div className="flex items-center justify-between mb-3 p-2.5 rounded-lg bg-amber-50 border border-amber-100">
                    <span className="text-sm font-medium inline-flex items-center gap-2">
                      <ShieldCheck className={`h-4 w-4 ${driver.isSupervisor ? "text-amber-600" : "text-gray-400"}`} />
                      {t("supervisorToggle")}
                    </span>
                    <Switch
                      checked={!!driver.isSupervisor}
                      disabled={supervisorMutation.isPending}
                      onCheckedChange={(checked) => supervisorMutation.mutate({ id: driver.id, isSupervisor: checked })}
                    />
                  </div>
                  {driver.isSupervisor && (
                    <div className="mb-3 p-2.5 rounded-lg bg-amber-50/60 border border-amber-100">
                      <div className="text-xs font-medium text-amber-800 mb-1.5 inline-flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5" />
                        {t("supervisorAreaLabel")}
                      </div>
                      <div className="flex gap-2">
                        <Input
                          className="h-8 text-sm bg-white"
                          placeholder={t("supervisorAreaPlaceholder")}
                          value={areaDrafts[driver.id] ?? driver.supervisorArea ?? ""}
                          onChange={(e) =>
                            setAreaDrafts((prev) => ({ ...prev, [driver.id]: e.target.value }))
                          }
                        />
                        <Button
                          size="sm"
                          className="h-8"
                          disabled={
                            supervisorAreaMutation.isPending ||
                            areaDrafts[driver.id] === undefined ||
                            (areaDrafts[driver.id] ?? "") === (driver.supervisorArea ?? "")
                          }
                          onClick={() =>
                            supervisorAreaMutation.mutate({
                              id: driver.id,
                              area: (areaDrafts[driver.id] ?? "").trim() || null,
                            })
                          }
                        >
                          {t("save")}
                        </Button>
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-1">{t("supervisorAreaHint")}</p>
                    </div>
                  )}
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1"
                      onClick={() => openEdit(driver)}
                    >
                      <Pencil className="h-4 w-4 me-2 text-sky-600" />
                      {t("edit")}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={!driver.currentLat || !driver.currentLng}
                      title={
                        driver.currentLat && driver.currentLng
                          ? (language === "ar" ? "عرض موقع المندوب على الخريطة" : "View driver location on map")
                          : t("locationUnavailable")
                      }
                      onClick={() =>
                        driver.currentLat &&
                        driver.currentLng &&
                        setLocationDriver({
                          id: driver.id,
                          name: driver.name,
                          lat: Number(driver.currentLat),
                          lng: Number(driver.currentLng),
                          lastUpdate: driver.lastLocationUpdate,
                        })
                      }
                    >
                      <MapPin className="h-4 w-4 text-emerald-600" />
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="text-red-600 hover:text-red-700 hover:bg-red-50 border-red-200"
                      onClick={() => setDeleteTarget({ id: driver.id, name: driver.name })}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* نافذة تأكيد حذف المندوب */}
        {/* نافذة خريطة تواجد المندوب */}
        <Dialog open={!!locationDriver} onOpenChange={(o) => !o && setLocationDriver(null)}>
          <DialogContent dir={dir} className="max-w-lg">
            <DialogHeader className={dir === "rtl" ? "text-right sm:text-right" : "text-left sm:text-left"}>
              <DialogTitle className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-emerald-600" />
                {language === "ar" ? `موقع ${locationDriver?.name ?? ""}` : `${locationDriver?.name ?? ""}'s location`}
              </DialogTitle>
              <DialogDescription>
                {locationDriver?.lastUpdate
                  ? `${t("lastUpdate")}: ${new Date(locationDriver.lastUpdate).toLocaleString(language === "ar" ? "ar-EG" : "en-US")}`
                  : t("locationUnavailable")}
              </DialogDescription>
            </DialogHeader>
            {locationDriver && (
              <LocationPicker
                value={{ lat: locationDriver.lat, lng: locationDriver.lng }}
                onChange={() => {}}
                readOnly
              />
            )}
          </DialogContent>
        </Dialog>

        <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
          <AlertDialogContent dir={dir}>
            <AlertDialogHeader className={dir === "rtl" ? "text-right sm:text-right" : "text-left sm:text-left"}>
              <AlertDialogTitle className="flex items-center gap-2">
                <Trash2 className="h-4 w-4 text-red-600" />
                {language === "ar" ? "حذف المندوب" : "Delete Driver"}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {language === "ar"
                  ? `هل أنت متأكد من حذف المندوب "${deleteTarget?.name ?? ""}"؟ سيتم حذف حسابه نهائياً ولا يمكن التراجع عن هذا الإجراء. لا يمكن حذف مندوب لديه طلب نشط.`
                  : `Are you sure you want to delete driver "${deleteTarget?.name ?? ""}"? This action is permanent and cannot be undone. Drivers with active orders cannot be deleted.`}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter className={dir === "rtl" ? "sm:justify-start" : ""}>
              <AlertDialogCancel>{language === "ar" ? "إلغاء" : "Cancel"}</AlertDialogCancel>
              <AlertDialogAction
                className="bg-red-600 hover:bg-red-700 text-white"
                disabled={deleteMutation.isPending}
                onClick={(e) => {
                  e.preventDefault();
                  if (deleteTarget) deleteMutation.mutate({ id: deleteTarget.id });
                }}
              >
                {deleteMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : language === "ar" ? (
                  "حذف نهائياً"
                ) : (
                  "Delete"
                )}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </AdminLayout>
  );
}

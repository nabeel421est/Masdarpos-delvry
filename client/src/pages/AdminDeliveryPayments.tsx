// صفحة إدارة وسائل النقل والتوصيل + وسائل الدفع + الطلبات المعلّقة بانتظار الموافقة
import AdminLayout from "@/components/AdminLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useLanguage } from "@/contexts/LanguageContext";
import { trpc } from "@/lib/trpc";
import {
  Bike,
  Check,
  CreditCard,
  History,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Receipt,
  Save,
  Store,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

type DeliveryOptionRow = {
  code: "local" | "paid_zone" | "pickup";
  nameAr: string;
  nameEn: string;
  enabled: boolean;
};

type PaymentMethodRow = {
  code: "cash" | "card" | "benefit" | "deferred";
  nameAr: string;
  nameEn: string;
  enabled: boolean;
  requiresReceipt: boolean;
  requiresApproval: boolean;
};


export default function AdminDeliveryPayments() {
  const { t } = useLanguage();
  const utils = trpc.useUtils();

  // ==================== وسائل النقل والتوصيل ====================
  const { data: optionsData, isLoading: optionsLoading } = trpc.delivery.optionsAdmin.useQuery();
  const [options, setOptions] = useState<DeliveryOptionRow[]>([]);
  const [localFee, setLocalFee] = useState<string>("0");
  useEffect(() => {
    if (optionsData) {
      setOptions(optionsData.options as DeliveryOptionRow[]);
      setLocalFee(String(optionsData.localDeliveryFee ?? 0));
    }
  }, [optionsData]);

  const setOptionsMutation = trpc.delivery.setOptions.useMutation({
    onSuccess: () => {
      toast.success(t("settingsSavedToast"));
      utils.delivery.optionsAdmin.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });

  // ==================== مناطق التوصيل ====================
  const { data: zones, isLoading: zonesLoading } = trpc.delivery.zonesList.useQuery();
  const [zoneDialogOpen, setZoneDialogOpen] = useState(false);
  const [editingZoneId, setEditingZoneId] = useState<number | null>(null);
  const [zoneForm, setZoneForm] = useState({
    name: "",
    nameEn: "",
    fee: "0",
    centerLat: "",
    centerLng: "",
    radiusKm: "",
    isActive: true,
    sortOrder: 0,
  });

  const resetZoneForm = () =>
    setZoneForm({
      name: "",
      nameEn: "",
      fee: "0",
      centerLat: "",
      centerLng: "",
      radiusKm: "",
      isActive: true,
      sortOrder: 0,
    });

  const zoneCreate = trpc.delivery.zoneCreate.useMutation({
    onSuccess: () => {
      toast.success(t("zoneSaved"));
      setZoneDialogOpen(false);
      resetZoneForm();
      utils.delivery.zonesList.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });
  const zoneUpdate = trpc.delivery.zoneUpdate.useMutation({
    onSuccess: () => {
      toast.success(t("zoneSaved"));
      setZoneDialogOpen(false);
      setEditingZoneId(null);
      resetZoneForm();
      utils.delivery.zonesList.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });
  const zoneRemove = trpc.delivery.zoneRemove.useMutation({
    onSuccess: () => {
      toast.success(t("zoneDeleted"));
      utils.delivery.zonesList.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });

  const saveZone = () => {
    const feeNum = Number(zoneForm.fee);
    if (!zoneForm.name.trim()) {
      toast.error(t("zoneName"));
      return;
    }
    if (isNaN(feeNum) || feeNum < 0) {
      toast.error(t("zoneFee"));
      return;
    }
    // الإحداثيات ونصف القطر اختيارية — تُستخدم لاقتراح المنطقة تلقائياً من موقع العميل
    const latRaw = zoneForm.centerLat.trim();
    const lngRaw = zoneForm.centerLng.trim();
    const radRaw = zoneForm.radiusKm.trim();
    const centerLat = latRaw === "" ? null : Number(latRaw);
    const centerLng = lngRaw === "" ? null : Number(lngRaw);
    const radiusKm = radRaw === "" ? null : Number(radRaw);
    if (
      (centerLat != null && (isNaN(centerLat) || centerLat < -90 || centerLat > 90)) ||
      (centerLng != null && (isNaN(centerLng) || centerLng < -180 || centerLng > 180))
    ) {
      toast.error(t("zoneGeoInvalid"));
      return;
    }
    if (radiusKm != null && (isNaN(radiusKm) || radiusKm < 0.1 || radiusKm > 500)) {
      toast.error(t("zoneRadiusInvalid"));
      return;
    }
    if ((centerLat == null) !== (centerLng == null)) {
      toast.error(t("zoneGeoInvalid"));
      return;
    }
    if (editingZoneId != null) {
      zoneUpdate.mutate({
        id: editingZoneId,
        name: zoneForm.name.trim(),
        nameEn: zoneForm.nameEn.trim() || null,
        fee: feeNum,
        centerLat,
        centerLng,
        radiusKm,
        isActive: zoneForm.isActive,
        sortOrder: zoneForm.sortOrder,
      });
    } else {
      zoneCreate.mutate({
        name: zoneForm.name.trim(),
        nameEn: zoneForm.nameEn.trim() || undefined,
        fee: feeNum,
        centerLat,
        centerLng,
        radiusKm,
        isActive: zoneForm.isActive,
        sortOrder: zoneForm.sortOrder,
      });
    }
  };

  // ==================== وسائل الدفع ====================
  const { data: paymentData, isLoading: paymentLoading } = trpc.delivery.paymentMethodsAdmin.useQuery();
  const [methods, setMethods] = useState<PaymentMethodRow[]>([]);
  const [benefitAccount, setBenefitAccount] = useState("");
  const [benefitNote, setBenefitNote] = useState("");
  useEffect(() => {
    if (paymentData) {
      setMethods(paymentData.methods as PaymentMethodRow[]);
      setBenefitAccount(paymentData.benefitAccount ?? "");
      setBenefitNote(paymentData.benefitNote ?? "");
    }
  }, [paymentData]);

  const setMethodsMutation = trpc.delivery.setPaymentMethods.useMutation({
    onSuccess: () => {
      toast.success(t("settingsSavedToast"));
      utils.delivery.paymentMethodsAdmin.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });

  // ==================== الطلبات المعلّقة ====================
  const { data: pending, isLoading: pendingLoading } = trpc.orders.pendingApprovals.useQuery();
  const [rejectTarget, setRejectTarget] = useState<number | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const approveMutation = trpc.orders.approveOrder.useMutation({
    onSuccess: () => {
      toast.success(t("approvalApproved"));
      utils.orders.pendingApprovals.invalidate();
      utils.orders.pendingApprovalsCount.invalidate();
      utils.orders.listAll.invalidate();
      utils.delivery.approvalAuditLog.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });
  const rejectMutation = trpc.orders.rejectOrder.useMutation({
    onSuccess: () => {
      toast.success(t("approvalRejected"));
      setRejectTarget(null);
      setRejectReason("");
      utils.orders.pendingApprovals.invalidate();
      utils.orders.pendingApprovalsCount.invalidate();
      utils.orders.listAll.invalidate();
      utils.delivery.approvalAuditLog.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });

  // ==================== سجل التدقيق ====================
  const [auditFilter, setAuditFilter] = useState<"all" | "approved" | "rejected">("all");
  const auditInput = useMemo(
    () => (auditFilter === "all" ? { limit: 100 } : { decision: auditFilter, limit: 100 }),
    [auditFilter]
  );
  const { data: audit, isLoading: auditLoading } = trpc.delivery.approvalAuditLog.useQuery(auditInput);

  const optionIcon = (code: DeliveryOptionRow["code"]) =>
    code === "pickup" ? (
      <Store className="w-4 h-4" />
    ) : code === "paid_zone" ? (
      <MapPin className="w-4 h-4" />
    ) : (
      <Truck className="w-4 h-4" />
    );

  // ==================== إحصاءات الرأس ====================
  const enabledOptions = options.filter((o) => o.enabled).length;
  const activeZones = (zones ?? []).filter((z) => z.isActive).length;
  const enabledMethods = methods.filter((m) => m.enabled).length;
  const pendingCount = pending?.length ?? 0;

  const heroStats: {
    key: string;
    label: string;
    value: number;
    total?: number;
    icon: typeof Truck;
    tone: string;
  }[] = [
    {
      key: "options",
      label: t("dpStatOptions"),
      value: enabledOptions,
      total: options.length,
      icon: Truck,
      tone: "from-emerald-400/25 to-emerald-400/5 text-emerald-50",
    },
    {
      key: "zones",
      label: t("dpStatZones"),
      value: activeZones,
      total: zones?.length ?? 0,
      icon: MapPin,
      tone: "from-cyan-400/25 to-cyan-400/5 text-cyan-50",
    },
    {
      key: "methods",
      label: t("dpStatMethods"),
      value: enabledMethods,
      total: methods.length,
      icon: CreditCard,
      tone: "from-sky-400/25 to-sky-400/5 text-sky-50",
    },
    {
      key: "pending",
      label: t("dpStatPending"),
      value: pendingCount,
      icon: Receipt,
      tone: "from-amber-400/30 to-amber-400/5 text-amber-50",
    },
  ];

  return (
    <AdminLayout>
      <div className="space-y-6">
        {/* رأس الصفحة */}
        <Card className="overflow-hidden border-0 shadow-lg">
          <div className="relative bg-[linear-gradient(115deg,#064e3b_0%,#0f766e_45%,#0e7490_100%)] px-5 sm:px-7 py-6 text-white">
            {/* زخرفة خلفية */}
            <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
              <div className="absolute -top-16 -start-10 w-56 h-56 rounded-full bg-emerald-300/10 blur-2xl" />
              <div className="absolute -bottom-20 end-0 w-64 h-64 rounded-full bg-cyan-300/10 blur-3xl" />
              <Bike className="absolute -top-5 end-6 w-32 h-32 rotate-12 text-white/[0.07]" />
              <div
                className="absolute inset-0 opacity-[0.06]"
                style={{
                  backgroundImage:
                    "repeating-linear-gradient(135deg, #fff 0 1px, transparent 1px 14px)",
                }}
              />
            </div>

            <div className="relative space-y-5">
              <div className="flex items-start gap-3">
                <div className="w-12 h-12 rounded-2xl bg-white/15 ring-1 ring-white/25 backdrop-blur flex items-center justify-center shrink-0">
                  <Bike className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <h1 className="text-lg sm:text-xl font-bold tracking-tight">
                    {t("deliveryPaymentsTitle")}
                  </h1>
                  <p className="text-xs text-white/75 leading-relaxed">
                    {t("deliveryPaymentsDesc")}
                  </p>
                  <p className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-white/70 bg-white/10 rounded-full px-2.5 py-1 ring-1 ring-white/15">
                    <Check className="w-3 h-3" />
                    {t("dpHeroHint")}
                  </p>
                </div>
              </div>

              {/* إحصاءات حيّة */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                {heroStats.map((s, i) => {
                  const Icon = s.icon;
                  const isAlert = s.key === "pending" && s.value > 0;
                  return (
                    <div
                      key={s.key}
                      style={{ animationDelay: `${i * 60}ms` }}
                      className={`group relative overflow-hidden rounded-2xl bg-gradient-to-br ${s.tone} ring-1 ring-white/15 backdrop-blur-sm p-3 transition-transform duration-200 hover:-translate-y-0.5 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Icon className="w-4 h-4 opacity-80" />
                        {isAlert && (
                          <span className="relative flex h-2 w-2">
                            <span className="absolute inline-flex h-full w-full rounded-full bg-amber-200 opacity-75 motion-safe:animate-ping" />
                            <span className="relative inline-flex h-2 w-2 rounded-full bg-amber-100" />
                          </span>
                        )}
                      </div>
                      <p className="mt-1.5 text-2xl font-extrabold tabular-nums leading-none" dir="ltr">
                        {s.value}
                        {s.total != null && (
                          <span className="text-[11px] font-medium text-white/60 ms-1">
                            / {s.total}
                          </span>
                        )}
                      </p>
                      <p className="mt-1 text-[11px] text-white/75 leading-snug">{s.label}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </Card>

        <Tabs defaultValue="delivery">
          <TabsList className="grid w-full grid-cols-4 h-auto gap-1 rounded-2xl bg-slate-100/80 p-1.5">
            <TabsTrigger
              value="delivery"
              className="flex-col gap-1 rounded-xl py-2 text-[11px] sm:text-xs data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-emerald-700 transition-colors duration-150"
            >
              <Truck className="w-4 h-4" />
              <span className="truncate">{t("tabDeliveryMethods")}</span>
            </TabsTrigger>
            <TabsTrigger
              value="payment"
              className="flex-col gap-1 rounded-xl py-2 text-[11px] sm:text-xs data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-sky-700 transition-colors duration-150"
            >
              <CreditCard className="w-4 h-4" />
              <span className="truncate">{t("tabPaymentMethods")}</span>
            </TabsTrigger>
            <TabsTrigger
              value="approvals"
              className="relative flex-col gap-1 rounded-xl py-2 text-[11px] sm:text-xs data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-amber-700 transition-colors duration-150"
            >
              <Receipt className="w-4 h-4" />
              <span className="truncate">{t("tabApprovals")}</span>
              {pendingCount > 0 && (
                <span className="absolute top-1 end-1.5 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-white text-[9px] font-bold leading-4 text-center">
                  {pendingCount}
                </span>
              )}
            </TabsTrigger>
            <TabsTrigger
              value="audit"
              className="flex-col gap-1 rounded-xl py-2 text-[11px] sm:text-xs data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-slate-700 transition-colors duration-150"
            >
              <History className="w-4 h-4" />
              <span className="truncate">{t("tabAuditLog")}</span>
            </TabsTrigger>
          </TabsList>

          {/* ============ وسائل النقل والتوصيل ============ */}
          <TabsContent value="delivery" className="space-y-4 mt-4">
            <Card className="border-0 shadow-sm overflow-hidden">
              <div className="h-1 w-full bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500" />
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <span className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                    <Truck className="w-4 h-4" />
                  </span>
                  {t("deliveryOptionsTitle")}
                </CardTitle>
                <CardDescription>{t("deliveryOptionsDesc")}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {optionsLoading ? (
                  <div className="flex justify-center py-6">
                    <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
                  </div>
                ) : (
                  <>
                    {options.map((opt, idx) => (
                      <div
                        key={opt.code}
                        className={`rounded-2xl border p-3.5 space-y-3 transition-colors duration-200 ${
                          opt.enabled
                            ? "border-emerald-200 bg-emerald-50/40"
                            : "border-slate-200 bg-slate-50/60"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-2 text-sm font-semibold">
                            <span
                              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                                opt.enabled
                                  ? "bg-emerald-100 text-emerald-700"
                                  : "bg-slate-200 text-slate-500"
                              }`}
                            >
                              {optionIcon(opt.code)}
                            </span>
                            {opt.nameAr}
                          </span>
                          <div className="flex items-center gap-2">
                            <span
                              className={`text-[11px] rounded-full px-2 py-0.5 ${
                                opt.enabled
                                  ? "bg-emerald-100 text-emerald-700"
                                  : "bg-slate-200 text-slate-600"
                              }`}
                            >
                              {opt.enabled ? t("active") : t("inactive")}
                            </span>
                            <Switch
                              checked={opt.enabled}
                              onCheckedChange={(v) =>
                                setOptions((prev) =>
                                  prev.map((o, i) => (i === idx ? { ...o, enabled: v } : o))
                                )
                              }
                            />
                          </div>
                        </div>
                        <div className="grid gap-2 sm:grid-cols-2">
                          <div className="space-y-1">
                            <Label className="text-xs">{t("optionNameAr")}</Label>
                            <Input
                              value={opt.nameAr}
                              onChange={(e) =>
                                setOptions((prev) =>
                                  prev.map((o, i) => (i === idx ? { ...o, nameAr: e.target.value } : o))
                                )
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">{t("optionNameEn")}</Label>
                            <Input
                              dir="ltr"
                              value={opt.nameEn}
                              onChange={(e) =>
                                setOptions((prev) =>
                                  prev.map((o, i) => (i === idx ? { ...o, nameEn: e.target.value } : o))
                                )
                              }
                            />
                          </div>
                        </div>
                        {opt.code === "local" && (
                          <div className="space-y-1 max-w-xs">
                            <Label className="text-xs">{t("localDeliveryFeeLabel")}</Label>
                            <Input
                              type="number"
                              step="0.001"
                              min="0"
                              dir="ltr"
                              value={localFee}
                              onChange={(e) => setLocalFee(e.target.value)}
                            />
                          </div>
                        )}
                      </div>
                    ))}
                    <Button
                      className="bg-emerald-600 hover:bg-emerald-700"
                      disabled={setOptionsMutation.isPending}
                      onClick={() => {
                        const feeNum = Number(localFee);
                        setOptionsMutation.mutate({
                          options: options.map((o) => ({
                            code: o.code,
                            nameAr: o.nameAr.trim() || o.code,
                            nameEn: o.nameEn.trim() || o.code,
                            enabled: o.enabled,
                          })),
                          localDeliveryFee: isNaN(feeNum) || feeNum < 0 ? 0 : feeNum,
                        });
                      }}
                    >
                      {setOptionsMutation.isPending ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <>
                          <Save className="w-4 h-4 me-1.5" />
                          {t("save")}
                        </>
                      )}
                    </Button>
                  </>
                )}
              </CardContent>
            </Card>

            {/* مناطق التوصيل بالرسوم */}
            <Card className="border-0 shadow-sm overflow-hidden">
              <div className="h-1 w-full bg-gradient-to-r from-cyan-500 via-sky-500 to-blue-500" />
              <CardHeader className="flex flex-row items-start justify-between gap-2">
                <div>
                  <CardTitle className="text-base flex items-center gap-2">
                    <span className="w-8 h-8 rounded-xl bg-cyan-50 text-cyan-600 flex items-center justify-center shrink-0">
                      <MapPin className="w-4 h-4" />
                    </span>
                    {t("zonesTitle")}
                  </CardTitle>
                  <CardDescription>{t("zonesDesc")}</CardDescription>
                </div>
                <Button
                  size="sm"
                  className="bg-cyan-600 hover:bg-cyan-700 shrink-0 transition-transform duration-150 active:scale-[0.97]"
                  onClick={() => {
                    setEditingZoneId(null);
                    resetZoneForm();
                    setZoneDialogOpen(true);
                  }}
                >
                  <Plus className="w-4 h-4 me-1" />
                  {t("zoneAdd")}
                </Button>
              </CardHeader>
              <CardContent>
                {zonesLoading ? (
                  <div className="flex justify-center py-6">
                    <Loader2 className="w-5 h-5 animate-spin text-cyan-600" />
                  </div>
                ) : !zones || zones.length === 0 ? (
                  <div className="flex flex-col items-center gap-2 py-8 text-center">
                    <span className="w-12 h-12 rounded-2xl bg-cyan-50 text-cyan-500 flex items-center justify-center">
                      <MapPin className="w-6 h-6" />
                    </span>
                    <p className="text-sm text-muted-foreground">{t("zonesEmpty")}</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-slate-100">
                    <Table>
                      <TableHeader>
                        <TableRow className="bg-slate-50/80 hover:bg-slate-50/80">
                          <TableHead>{t("zoneName")}</TableHead>
                          <TableHead>{t("zoneFee")}</TableHead>
                          <TableHead>{t("zoneActive")}</TableHead>
                          <TableHead />
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {zones.map((z) => (
                          <TableRow key={z.id} className="transition-colors hover:bg-cyan-50/40">
                            <TableCell className="font-medium">
                              <span className="flex items-center gap-2">
                                <span
                                  className={`w-2 h-2 rounded-full shrink-0 ${
                                    z.isActive ? "bg-cyan-500" : "bg-slate-300"
                                  }`}
                                />
                                {z.name}
                              </span>
                              {z.nameEn && (
                                <span className="block ps-4 text-[11px] text-muted-foreground" dir="ltr">
                                  {z.nameEn}
                                </span>
                              )}
                              {z.centerLat != null && z.centerLng != null ? (
                                <span className="mt-1 ms-4 inline-flex items-center gap-1 text-[10px] text-cyan-700 bg-cyan-50 ring-1 ring-cyan-100 rounded-full px-2 py-0.5">
                                  <MapPin className="w-3 h-3" />
                                  {t("zoneGeoSet")}
                                  {z.radiusKm != null ? ` · ${Number(z.radiusKm)} km` : ""}
                                </span>
                              ) : (
                                <span className="mt-1 ms-4 inline-flex items-center gap-1 text-[10px] text-slate-500 bg-slate-100 rounded-full px-2 py-0.5">
                                  {t("zoneGeoUnset")}
                                </span>
                              )}
                            </TableCell>
                            <TableCell>
                              <span
                                className="inline-flex items-baseline gap-1 rounded-lg bg-slate-50 px-2 py-1 font-semibold tabular-nums text-slate-800 ring-1 ring-slate-100"
                                dir="ltr"
                              >
                                {Number(z.fee).toFixed(3)}
                                <span className="text-[10px] font-normal text-muted-foreground">
                                  {t("currencyBHD")}
                                </span>
                              </span>
                            </TableCell>
                            <TableCell>
                              {z.isActive ? (
                                <Badge className="bg-emerald-100 text-emerald-700 border-0 gap-1">
                                  <Check className="w-3 h-3" />
                                  <span className="text-[10px]">{t("active")}</span>
                                </Badge>
                              ) : (
                                <Badge className="bg-slate-100 text-slate-600 border-0 gap-1">
                                  <X className="w-3 h-3" />
                                  <span className="text-[10px]">{t("inactive")}</span>
                                </Badge>
                              )}
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center gap-1 justify-end">
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-8 w-8 text-slate-500 hover:bg-cyan-50 hover:text-cyan-700"
                                  onClick={() => {
                                    setEditingZoneId(z.id);
                                    setZoneForm({
                                      name: z.name,
                                      nameEn: z.nameEn ?? "",
                                      fee: String(Number(z.fee)),
                                      centerLat: z.centerLat != null ? String(Number(z.centerLat)) : "",
                                      centerLng: z.centerLng != null ? String(Number(z.centerLng)) : "",
                                      radiusKm: z.radiusKm != null ? String(Number(z.radiusKm)) : "",
                                      isActive: z.isActive,
                                      sortOrder: z.sortOrder ?? 0,
                                    });
                                    setZoneDialogOpen(true);
                                  }}
                                >
                                  <Pencil className="w-4 h-4" />
                                </Button>
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-8 w-8 text-rose-600"
                                  disabled={zoneRemove.isPending}
                                  onClick={() => {
                                    if (window.confirm(t("zoneDeleteConfirm"))) {
                                      zoneRemove.mutate({ id: z.id });
                                    }
                                  }}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* ============ وسائل الدفع ============ */}
          <TabsContent value="payment" className="space-y-4 mt-4">
            <Card className="border-0 shadow-sm overflow-hidden">
              <div className="h-1 w-full bg-gradient-to-r from-sky-500 via-blue-500 to-indigo-500" />
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <span className="w-8 h-8 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
                    <CreditCard className="w-4 h-4" />
                  </span>
                  {t("paymentMethodsTitle")}
                </CardTitle>
                <CardDescription>{t("paymentMethodsDesc")}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {paymentLoading ? (
                  <div className="flex justify-center py-6">
                    <Loader2 className="w-5 h-5 animate-spin text-sky-600" />
                  </div>
                ) : (
                  <>
                    {methods.map((m, idx) => (
                      <div
                        key={m.code}
                        className={`rounded-2xl border p-3.5 space-y-3 transition-colors duration-200 ${
                          m.enabled ? "border-sky-200 bg-sky-50/40" : "border-slate-200 bg-slate-50/60"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-2 text-sm font-semibold">
                            <span
                              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                                m.enabled ? "bg-sky-100 text-sky-700" : "bg-slate-200 text-slate-500"
                              }`}
                            >
                              <CreditCard className="w-4 h-4" />
                            </span>
                            {m.nameAr}
                          </span>
                          <div className="flex items-center gap-2">
                            <span
                              className={`text-[11px] rounded-full px-2 py-0.5 ${
                                m.enabled ? "bg-sky-100 text-sky-700" : "bg-slate-200 text-slate-600"
                              }`}
                            >
                              {m.enabled ? t("active") : t("inactive")}
                            </span>
                            <Switch
                              checked={m.enabled}
                              onCheckedChange={(v) =>
                                setMethods((prev) =>
                                  prev.map((x, i) => (i === idx ? { ...x, enabled: v } : x))
                                )
                              }
                            />
                          </div>
                        </div>
                        <div className="grid gap-2 sm:grid-cols-2">
                          <div className="space-y-1">
                            <Label className="text-xs">{t("optionNameAr")}</Label>
                            <Input
                              value={m.nameAr}
                              onChange={(e) =>
                                setMethods((prev) =>
                                  prev.map((x, i) => (i === idx ? { ...x, nameAr: e.target.value } : x))
                                )
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">{t("optionNameEn")}</Label>
                            <Input
                              dir="ltr"
                              value={m.nameEn}
                              onChange={(e) =>
                                setMethods((prev) =>
                                  prev.map((x, i) => (i === idx ? { ...x, nameEn: e.target.value } : x))
                                )
                              }
                            />
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-4">
                          <label className="flex items-center gap-2 text-xs rounded-lg bg-white/70 ring-1 ring-slate-200 px-2.5 py-1.5 cursor-pointer">
                            <Switch
                              checked={m.requiresReceipt}
                              onCheckedChange={(v) =>
                                setMethods((prev) =>
                                  prev.map((x, i) => (i === idx ? { ...x, requiresReceipt: v } : x))
                                )
                              }
                            />
                            {t("methodRequiresReceipt")}
                          </label>
                          <label className="flex items-center gap-2 text-xs rounded-lg bg-white/70 ring-1 ring-slate-200 px-2.5 py-1.5 cursor-pointer">
                            <Switch
                              checked={m.requiresApproval}
                              onCheckedChange={(v) =>
                                setMethods((prev) =>
                                  prev.map((x, i) => (i === idx ? { ...x, requiresApproval: v } : x))
                                )
                              }
                            />
                            {t("methodRequiresApproval")}
                          </label>
                        </div>
                        {m.code === "benefit" && (
                          <div className="rounded-xl bg-white/80 ring-1 ring-sky-100 p-3 space-y-2">
                            <p className="flex items-center gap-1.5 text-xs font-semibold text-sky-700">
                              <Receipt className="w-3.5 h-3.5" />
                              {t("dpBenefitSection")}
                            </p>
                            <div className="grid gap-2 sm:grid-cols-2">
                            <div className="space-y-1">
                              <Label className="text-xs">{t("benefitAccountSetting")}</Label>
                              <Input
                                dir="ltr"
                                placeholder={t("benefitAccountSettingPh")}
                                value={benefitAccount}
                                onChange={(e) => setBenefitAccount(e.target.value)}
                              />
                            </div>
                            <div className="space-y-1">
                              <Label className="text-xs">{t("benefitNoteSetting")}</Label>
                              <Textarea
                                rows={2}
                                value={benefitNote}
                                onChange={(e) => setBenefitNote(e.target.value)}
                              />
                            </div>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                    <Button
                      className="bg-sky-600 hover:bg-sky-700 transition-transform duration-150 active:scale-[0.97]"
                      disabled={setMethodsMutation.isPending}
                      onClick={() =>
                        setMethodsMutation.mutate({
                          methods: methods.map((m) => ({
                            code: m.code,
                            nameAr: m.nameAr.trim() || m.code,
                            nameEn: m.nameEn.trim() || m.code,
                            enabled: m.enabled,
                            requiresReceipt: m.requiresReceipt,
                            requiresApproval: m.requiresApproval,
                          })),
                          benefitAccount,
                          benefitNote,
                        })
                      }
                    >
                      {setMethodsMutation.isPending ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <>
                          <Save className="w-4 h-4 me-1.5" />
                          {t("save")}
                        </>
                      )}
                    </Button>
                    <span className="text-[11px] text-muted-foreground">{t("dpSaveHint")}</span>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* ============ الطلبات المعلّقة ============ */}
          <TabsContent value="approvals" className="space-y-4 mt-4">
            <Card className="border-0 shadow-sm overflow-hidden">
              <div className="h-1 w-full bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500" />
              <CardHeader className="flex flex-row items-start justify-between gap-2">
                <div>
                  <CardTitle className="text-base flex items-center gap-2">
                    <span className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                      <Receipt className="w-4 h-4" />
                    </span>
                    {t("approvalsTitle")}
                  </CardTitle>
                  <CardDescription>{t("approvalsDesc")}</CardDescription>
                </div>
                {pendingCount > 0 && (
                  <span className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-semibold px-2.5 py-1">
                    <span className="relative flex h-1.5 w-1.5">
                      <span className="absolute inline-flex h-full w-full rounded-full bg-amber-500 opacity-75 motion-safe:animate-ping" />
                      <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-amber-600" />
                    </span>
                    {t("dpAwaitingReview")}: {pendingCount}
                  </span>
                )}
              </CardHeader>
              <CardContent>
                {pendingLoading ? (
                  <div className="flex justify-center py-6">
                    <Loader2 className="w-5 h-5 animate-spin text-amber-600" />
                  </div>
                ) : !pending || pending.length === 0 ? (
                  <div className="flex flex-col items-center gap-2 py-10 text-center">
                    <span className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                      <Check className="w-7 h-7" />
                    </span>
                    <p className="text-sm font-semibold text-slate-700">{t("dpAllClear")}</p>
                    <p className="text-xs text-muted-foreground">{t("approvalsEmpty")}</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {pending.map((o, i) => (
                      <div
                        key={o.id}
                        style={{ animationDelay: `${i * 40}ms` }}
                        className="relative overflow-hidden rounded-2xl border border-amber-200 bg-amber-50/40 p-3.5 ps-4 space-y-2.5 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-1"
                      >
                        <span className="absolute inset-y-0 start-0 w-1 bg-gradient-to-b from-amber-400 to-orange-500" />
                        <div className="flex items-start justify-between gap-2 flex-wrap">
                          <div className="space-y-0.5">
                            <p className="text-sm font-bold text-slate-800" dir="ltr">
                              #{o.orderNumber}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {o.customerName ?? "-"}
                              {o.customerPhone ? ` — ${o.customerPhone}` : ""}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              {new Date(o.createdAt).toLocaleString()}
                            </p>
                          </div>
                          <div className="text-end space-y-1">
                            <p className="text-base font-extrabold text-emerald-700 tabular-nums" dir="ltr">
                              {Number(o.grandTotal ?? 0).toFixed(3)}
                              <span className="text-[10px] font-normal text-muted-foreground ms-1">
                                {t("currencyBHD")}
                              </span>
                            </p>
                            <Badge className="bg-amber-500 text-white border-0 text-[10px]">
                              {t("pendingApprovalsBadge")}
                            </Badge>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2 text-[11px] text-muted-foreground">
                          <span className="inline-flex items-center gap-1 rounded-full bg-white ring-1 ring-slate-200 px-2 py-0.5">
                            <CreditCard className="w-3 h-3" />
                            {o.paymentMethod ?? "-"}
                          </span>
                          {o.deliveryZoneName && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-white ring-1 ring-slate-200 px-2 py-0.5">
                              <MapPin className="w-3 h-3" />
                              {o.deliveryZoneName}
                            </span>
                          )}
                          {o.deliveryAddress && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-white ring-1 ring-slate-200 px-2 py-0.5 line-clamp-1 max-w-[220px]">
                              <Store className="w-3 h-3 shrink-0" />
                              {o.deliveryAddress}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-amber-200/70">
                          {o.paymentReceiptUrl ? (
                            <a href={o.paymentReceiptUrl} target="_blank" rel="noreferrer" className="mt-2">
                              <Button
                                size="sm"
                                variant="outline"
                                className="border-sky-300 bg-white text-sky-700 hover:bg-sky-50"
                              >
                                <Receipt className="w-4 h-4 me-1" />
                                {t("approvalViewReceipt")}
                              </Button>
                            </a>
                          ) : (
                            <span className="mt-2 inline-flex items-center gap-1 text-[11px] text-rose-700 bg-rose-50 ring-1 ring-rose-200 rounded-full px-2 py-1">
                              <X className="w-3 h-3" />
                              {t("approvalNoReceipt")}
                            </span>
                          )}
                          <Button
                            size="sm"
                            className="mt-2 bg-emerald-600 hover:bg-emerald-700 transition-transform duration-150 active:scale-[0.97]"
                            disabled={approveMutation.isPending}
                            onClick={() => approveMutation.mutate({ orderId: o.id })}
                          >
                            <Check className="w-4 h-4 me-1" />
                            {t("approvalApprove")}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="mt-2 border-rose-300 bg-white text-rose-700 hover:bg-rose-50 transition-transform duration-150 active:scale-[0.97]"
                            onClick={() => {
                              setRejectTarget(o.id);
                              setRejectReason("");
                            }}
                          >
                            <X className="w-4 h-4 me-1" />
                            {t("approvalReject")}
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>


          {/* ============ سجل التدقيق ============ */}
          <TabsContent value="audit" className="space-y-4 mt-4">
            <Card className="border-0 shadow-sm overflow-hidden">
              <div className="h-1 w-full bg-gradient-to-r from-slate-400 via-slate-500 to-slate-600" />
              <CardHeader className="flex flex-row items-start justify-between gap-2">
                <div>
                  <CardTitle className="text-base flex items-center gap-2">
                    <span className="w-8 h-8 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                      <History className="w-4 h-4" />
                    </span>
                    {t("auditLogTitle")}
                  </CardTitle>
                  <CardDescription>{t("auditLogDesc")}</CardDescription>
                </div>
                <span className="shrink-0 rounded-full bg-slate-100 text-slate-600 text-[11px] px-2.5 py-1">
                  {t("dpAuditTotal")}: {audit?.rows.length ?? 0}
                </span>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 p-2">
                  {(["all", "approved", "rejected"] as const).map((f) => (
                    <Button
                      key={f}
                      size="sm"
                      variant={auditFilter === f ? "default" : "outline"}
                      className={
                        auditFilter === f
                          ? "bg-slate-800 hover:bg-slate-900 h-7 text-xs"
                          : "h-7 text-xs bg-white"
                      }
                      onClick={() => setAuditFilter(f)}
                    >
                      {f === "all"
                        ? t("auditFilterAll")
                        : f === "approved"
                          ? t("auditFilterApproved")
                          : t("auditFilterRejected")}
                    </Button>
                  ))}
                  <div className="ms-auto flex items-center gap-2 text-[11px]">
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 px-2 py-0.5">
                      <Check className="w-3 h-3" />
                      {t("auditFilterApproved")}: {audit?.stats.approved ?? 0}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 text-rose-700 ring-1 ring-rose-200 px-2 py-0.5">
                      <X className="w-3 h-3" />
                      {t("auditFilterRejected")}: {audit?.stats.rejected ?? 0}
                    </span>
                  </div>
                </div>

                {auditLoading ? (
                  <div className="flex justify-center py-6">
                    <Loader2 className="w-5 h-5 animate-spin text-slate-500" />
                  </div>
                ) : !audit || audit.rows.length === 0 ? (
                  <div className="flex flex-col items-center gap-2 py-10 text-center">
                    <span className="w-14 h-14 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center">
                      <History className="w-7 h-7" />
                    </span>
                    <p className="text-sm text-muted-foreground">{t("auditLogEmpty")}</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {audit.rows.map((r, i) => (
                      <div
                        key={r.id}
                        style={{ animationDelay: `${Math.min(i, 10) * 35}ms` }}
                        className={`relative overflow-hidden rounded-2xl border p-3 ps-4 space-y-1.5 motion-safe:animate-in motion-safe:fade-in ${
                          r.approvalStatus === "approved"
                            ? "border-emerald-200 bg-emerald-50/30"
                            : "border-rose-200 bg-rose-50/30"
                        }`}
                      >
                        <span
                          className={`absolute inset-y-0 start-0 w-1 ${
                            r.approvalStatus === "approved"
                              ? "bg-gradient-to-b from-emerald-400 to-teal-500"
                              : "bg-gradient-to-b from-rose-400 to-red-500"
                          }`}
                        />
                        <div className="flex items-start justify-between gap-2 flex-wrap">
                          <div className="flex items-start gap-2">
                            <span
                              className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                                r.approvalStatus === "approved"
                                  ? "bg-emerald-100 text-emerald-700"
                                  : "bg-rose-100 text-rose-700"
                              }`}
                            >
                              {r.approvalStatus === "approved" ? (
                                <Check className="w-4 h-4" />
                              ) : (
                                <X className="w-4 h-4" />
                              )}
                            </span>
                            <div className="space-y-0.5">
                              <p className="text-sm font-bold text-slate-800" dir="ltr">
                                #{r.orderNumber}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {r.customerName ?? "-"}
                                {r.customerPhone ? ` — ${r.customerPhone}` : ""}
                              </p>
                            </div>
                          </div>
                          <div className="text-end space-y-1">
                            <Badge
                              className={`border-0 text-[10px] text-white ${
                                r.approvalStatus === "approved" ? "bg-emerald-600" : "bg-rose-600"
                              }`}
                            >
                              {r.approvalStatus === "approved"
                                ? t("auditFilterApproved")
                                : t("auditFilterRejected")}
                            </Badge>
                            <p className="text-sm font-bold text-slate-700 tabular-nums" dir="ltr">
                              {Number(r.grandTotal ?? 0).toFixed(3)}
                              <span className="text-[10px] font-normal text-muted-foreground ms-1">
                                {t("currencyBHD")}
                              </span>
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                          <span className="inline-flex items-center gap-1">
                            <History className="w-3 h-3" />
                            {r.approvedAt ? new Date(r.approvedAt).toLocaleString() : "-"}
                          </span>
                          <span className="rounded-full bg-white ring-1 ring-slate-200 px-2 py-0.5">
                            {t("auditByAdmin")}: {r.adminName ?? r.adminUsername ?? t("auditUnknownAdmin")}
                          </span>
                          {r.paymentMethod && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-white ring-1 ring-slate-200 px-2 py-0.5">
                              <CreditCard className="w-3 h-3" />
                              {r.paymentMethod}
                            </span>
                          )}
                          {r.deliveryZoneName && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-white ring-1 ring-slate-200 px-2 py-0.5">
                              <MapPin className="w-3 h-3" />
                              {r.deliveryZoneName}
                            </span>
                          )}
                          {r.paymentReceiptUrl && (
                            <a
                              href={r.paymentReceiptUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-sky-700 hover:underline"
                            >
                              <Receipt className="w-3 h-3" />
                              {t("approvalViewReceipt")}
                            </a>
                          )}
                        </div>
                        {r.approvalStatus === "rejected" && r.rejectionReason && (
                          <p className="text-[11px] text-rose-700 bg-white/70 rounded-md border border-rose-200 px-2 py-1">
                            {t("auditRejectionReason")}: {r.rejectionReason}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      {/* نافذة إضافة/تعديل منطقة */}
      <Dialog open={zoneDialogOpen} onOpenChange={setZoneDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{editingZoneId != null ? t("zoneEdit") : t("zoneAdd")}</DialogTitle>
            <DialogDescription>{t("zonesDesc")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label className="text-xs">{t("zoneName")}</Label>
              <Input
                value={zoneForm.name}
                onChange={(e) => setZoneForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">{t("zoneNameEn")}</Label>
              <Input
                dir="ltr"
                value={zoneForm.nameEn}
                onChange={(e) => setZoneForm((f) => ({ ...f, nameEn: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">{t("zoneFee")}</Label>
              <Input
                type="number"
                step="0.001"
                min="0"
                dir="ltr"
                value={zoneForm.fee}
                onChange={(e) => setZoneForm((f) => ({ ...f, fee: e.target.value }))}
              />
            </div>
            <div className="rounded-lg border border-dashed p-3 space-y-2">
              <p className="text-xs font-medium">{t("zoneGeoTitle")}</p>
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                {t("zoneGeoDesc")}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className="text-xs">{t("zoneCenterLat")}</Label>
                  <Input
                    type="number"
                    step="0.0000001"
                    dir="ltr"
                    placeholder="26.2361"
                    value={zoneForm.centerLat}
                    onChange={(e) => setZoneForm((f) => ({ ...f, centerLat: e.target.value }))}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">{t("zoneCenterLng")}</Label>
                  <Input
                    type="number"
                    step="0.0000001"
                    dir="ltr"
                    placeholder="50.6114"
                    value={zoneForm.centerLng}
                    onChange={(e) => setZoneForm((f) => ({ ...f, centerLng: e.target.value }))}
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{t("zoneRadiusKm")}</Label>
                <Input
                  type="number"
                  step="0.1"
                  min="0.1"
                  dir="ltr"
                  placeholder="6"
                  value={zoneForm.radiusKm}
                  onChange={(e) => setZoneForm((f) => ({ ...f, radiusKm: e.target.value }))}
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs">
              <Switch
                checked={zoneForm.isActive}
                onCheckedChange={(v) => setZoneForm((f) => ({ ...f, isActive: v }))}
              />
              {t("zoneActive")}
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setZoneDialogOpen(false)}>
              {t("cancel")}
            </Button>
            <Button
              className="bg-emerald-600 hover:bg-emerald-700"
              disabled={zoneCreate.isPending || zoneUpdate.isPending}
              onClick={saveZone}
            >
              {zoneCreate.isPending || zoneUpdate.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                t("save")
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* نافذة رفض الطلب */}
      <Dialog open={rejectTarget != null} onOpenChange={(v) => !v && setRejectTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("approvalReject")}</DialogTitle>
            <DialogDescription>{t("approvalRejectReason")}</DialogDescription>
          </DialogHeader>
          <Textarea
            rows={3}
            placeholder={t("approvalRejectReasonPh")}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectTarget(null)}>
              {t("cancel")}
            </Button>
            <Button
              className="bg-rose-600 hover:bg-rose-700"
              disabled={rejectMutation.isPending || !rejectReason.trim()}
              onClick={() => {
                if (rejectTarget == null) return;
                rejectMutation.mutate({ orderId: rejectTarget, reason: rejectReason.trim() });
              }}
            >
              {rejectMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                t("approvalReject")
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}

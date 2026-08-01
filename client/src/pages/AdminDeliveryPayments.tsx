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
import { useEffect, useState } from "react";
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
    },
    onError: (e) => toast.error(e.message),
  });

  const optionIcon = (code: DeliveryOptionRow["code"]) =>
    code === "pickup" ? (
      <Store className="w-4 h-4" />
    ) : code === "paid_zone" ? (
      <MapPin className="w-4 h-4" />
    ) : (
      <Truck className="w-4 h-4" />
    );

  return (
    <AdminLayout>
      <div className="space-y-6">
        {/* رأس الصفحة */}
        <Card className="overflow-hidden border-0 shadow-lg">
          <div className="bg-gradient-to-l from-emerald-600 via-teal-600 to-cyan-600 px-6 py-5 text-white relative">
            <div className="absolute inset-0 opacity-10" aria-hidden>
              <Bike className="absolute -top-4 -start-4 w-28 h-28 rotate-12" />
              <CreditCard className="absolute bottom-2 end-8 w-16 h-16 -rotate-12" />
            </div>
            <div className="relative flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-white/15 backdrop-blur flex items-center justify-center shrink-0">
                <Bike className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-lg font-bold">{t("deliveryPaymentsTitle")}</h1>
                <p className="text-xs text-white/80">{t("deliveryPaymentsDesc")}</p>
              </div>
            </div>
          </div>
        </Card>

        <Tabs defaultValue="delivery">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="delivery" className="text-xs sm:text-sm">
              <Truck className="w-4 h-4 me-1.5" />
              {t("tabDeliveryMethods")}
            </TabsTrigger>
            <TabsTrigger value="payment" className="text-xs sm:text-sm">
              <CreditCard className="w-4 h-4 me-1.5" />
              {t("tabPaymentMethods")}
            </TabsTrigger>
            <TabsTrigger value="approvals" className="text-xs sm:text-sm">
              <Receipt className="w-4 h-4 me-1.5" />
              {t("tabApprovals")}
              {(pending?.length ?? 0) > 0 && (
                <Badge className="ms-1.5 bg-amber-500 text-white border-0 text-[10px] px-1.5 py-0">
                  {pending!.length}
                </Badge>
              )}
            </TabsTrigger>
          </TabsList>

          {/* ============ وسائل النقل والتوصيل ============ */}
          <TabsContent value="delivery" className="space-y-4 mt-4">
            <Card className="border-0 shadow-sm">
              <CardHeader>
                <CardTitle className="text-base">{t("deliveryOptionsTitle")}</CardTitle>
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
                        className="rounded-xl border border-gray-200 p-3 space-y-3 bg-gray-50/50"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-2 text-sm font-semibold">
                            {optionIcon(opt.code)}
                            {opt.nameAr}
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-muted-foreground">{t("optionEnabled")}</span>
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
            <Card className="border-0 shadow-sm">
              <CardHeader className="flex flex-row items-start justify-between gap-2">
                <div>
                  <CardTitle className="text-base">{t("zonesTitle")}</CardTitle>
                  <CardDescription>{t("zonesDesc")}</CardDescription>
                </div>
                <Button
                  size="sm"
                  className="bg-emerald-600 hover:bg-emerald-700 shrink-0"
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
                    <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
                  </div>
                ) : !zones || zones.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-6">{t("zonesEmpty")}</p>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>{t("zoneName")}</TableHead>
                          <TableHead>{t("zoneFee")}</TableHead>
                          <TableHead>{t("zoneActive")}</TableHead>
                          <TableHead />
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {zones.map((z) => (
                          <TableRow key={z.id}>
                            <TableCell className="font-medium">
                              {z.name}
                              {z.nameEn && (
                                <span className="block text-[11px] text-muted-foreground" dir="ltr">
                                  {z.nameEn}
                                </span>
                              )}
                              {z.centerLat != null && z.centerLng != null ? (
                                <span className="mt-1 inline-flex items-center gap-1 text-[10px] text-emerald-700 bg-emerald-50 rounded px-1.5 py-0.5">
                                  <MapPin className="w-3 h-3" />
                                  {t("zoneGeoSet")}
                                  {z.radiusKm != null ? ` · ${Number(z.radiusKm)} km` : ""}
                                </span>
                              ) : (
                                <span className="mt-1 inline-flex items-center gap-1 text-[10px] text-muted-foreground bg-muted rounded px-1.5 py-0.5">
                                  {t("zoneGeoUnset")}
                                </span>
                              )}
                            </TableCell>
                            <TableCell dir="ltr" className="font-semibold">
                              {Number(z.fee).toFixed(3)} {t("currencyBHD")}
                            </TableCell>
                            <TableCell>
                              {z.isActive ? (
                                <Badge className="bg-green-100 text-green-700 border-0">
                                  <Check className="w-3 h-3" />
                                </Badge>
                              ) : (
                                <Badge className="bg-gray-100 text-gray-600 border-0">
                                  <X className="w-3 h-3" />
                                </Badge>
                              )}
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center gap-1 justify-end">
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-8 w-8"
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
            <Card className="border-0 shadow-sm">
              <CardHeader>
                <CardTitle className="text-base">{t("paymentMethodsTitle")}</CardTitle>
                <CardDescription>{t("paymentMethodsDesc")}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {paymentLoading ? (
                  <div className="flex justify-center py-6">
                    <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
                  </div>
                ) : (
                  <>
                    {methods.map((m, idx) => (
                      <div
                        key={m.code}
                        className="rounded-xl border border-gray-200 p-3 space-y-3 bg-gray-50/50"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-2 text-sm font-semibold">
                            <CreditCard className="w-4 h-4" />
                            {m.nameAr}
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-muted-foreground">{t("optionEnabled")}</span>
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
                          <label className="flex items-center gap-2 text-xs">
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
                          <label className="flex items-center gap-2 text-xs">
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
                          <div className="grid gap-2 sm:grid-cols-2 pt-1 border-t border-gray-200">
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
                        )}
                      </div>
                    ))}
                    <Button
                      className="bg-emerald-600 hover:bg-emerald-700"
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
                  </>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* ============ الطلبات المعلّقة ============ */}
          <TabsContent value="approvals" className="space-y-4 mt-4">
            <Card className="border-0 shadow-sm">
              <CardHeader>
                <CardTitle className="text-base">{t("approvalsTitle")}</CardTitle>
                <CardDescription>{t("approvalsDesc")}</CardDescription>
              </CardHeader>
              <CardContent>
                {pendingLoading ? (
                  <div className="flex justify-center py-6">
                    <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
                  </div>
                ) : !pending || pending.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-6">{t("approvalsEmpty")}</p>
                ) : (
                  <div className="space-y-3">
                    {pending.map((o) => (
                      <div key={o.id} className="rounded-xl border border-amber-200 bg-amber-50/40 p-3 space-y-2">
                        <div className="flex items-start justify-between gap-2 flex-wrap">
                          <div className="space-y-0.5">
                            <p className="text-sm font-bold" dir="ltr">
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
                            <p className="text-sm font-bold text-emerald-700" dir="ltr">
                              {Number(o.grandTotal ?? 0).toFixed(3)} {t("currencyBHD")}
                            </p>
                            <Badge className="bg-amber-500 text-white border-0 text-[10px]">
                              {t("pendingApprovalsBadge")}
                            </Badge>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2 text-[11px] text-muted-foreground">
                          <span className="rounded-md bg-white border px-1.5 py-0.5">
                            {o.paymentMethod ?? "-"}
                          </span>
                          {o.deliveryZoneName && (
                            <span className="rounded-md bg-white border px-1.5 py-0.5">
                              {o.deliveryZoneName}
                            </span>
                          )}
                          {o.deliveryAddress && (
                            <span className="rounded-md bg-white border px-1.5 py-0.5 line-clamp-1 max-w-[220px]">
                              {o.deliveryAddress}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {o.paymentReceiptUrl ? (
                            <a href={o.paymentReceiptUrl} target="_blank" rel="noreferrer">
                              <Button size="sm" variant="outline" className="border-sky-300 text-sky-700">
                                <Receipt className="w-4 h-4 me-1" />
                                {t("approvalViewReceipt")}
                              </Button>
                            </a>
                          ) : (
                            <span className="text-[11px] text-rose-600">{t("approvalNoReceipt")}</span>
                          )}
                          <Button
                            size="sm"
                            className="bg-emerald-600 hover:bg-emerald-700"
                            disabled={approveMutation.isPending}
                            onClick={() => approveMutation.mutate({ orderId: o.id })}
                          >
                            <Check className="w-4 h-4 me-1" />
                            {t("approvalApprove")}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="border-rose-300 text-rose-700"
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

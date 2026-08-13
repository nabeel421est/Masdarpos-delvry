// إدارة كوبونات الخصم — تبويب داخل صفحة إدارة المتجر
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useLanguage } from "@/contexts/LanguageContext";
import { PdfPreviewDialog } from "@/components/PdfPreviewDialog";
import { trpc } from "@/lib/trpc";
import { BadgePercent, FileText, Loader2, Pencil, Plus, Ticket, Trash2, Truck } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

type CouponRow = {
  id: number;
  code: string;
  description: string | null;
  discountType: "percent" | "fixed";
  discountValue: string;
  maxDiscount: string | null;
  minOrderTotal: string | null;
  maxUses: number | null;
  usedCount: number;
  maxUsesPerCustomer: number | null;
  expiresAt: Date | null;
  isActive: boolean;
};

const emptyCoupon = {
  code: "",
  description: "",
  discountType: "percent" as "percent" | "fixed",
  discountValue: "",
  maxDiscount: "",
  minOrderTotal: "",
  maxUses: "",
  maxUsesPerCustomer: "",
  expiresAt: "",
  isActive: true,
};

export default function CouponsManager() {
  const { t, dir } = useLanguage();
  const utils = trpc.useUtils();
  const { data: coupons, isLoading } = trpc.coupons.list.useQuery();
  const { data: usageLog } = trpc.coupons.usageLog.useQuery();
  const { data: feeData } = trpc.coupons.getDeliveryFee.useQuery();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<CouponRow | null>(null);
  const [form, setForm] = useState(emptyCoupon);
  const [deleteTarget, setDeleteTarget] = useState<CouponRow | null>(null);
  const [feeInput, setFeeInput] = useState<string | null>(null);
  const [samplePreviewOpen, setSamplePreviewOpen] = useState(false);
  const [samplePreviewUrl, setSamplePreviewUrl] = useState<string | null>(null);

  const invalidate = () => utils.coupons.list.invalidate();

  const createMutation = trpc.coupons.create.useMutation({
    onSuccess: () => {
      toast.success(t("couponSaved"));
      setDialogOpen(false);
      invalidate();
    },
    onError: (e) => toast.error(e.message),
  });
  const updateMutation = trpc.coupons.update.useMutation({
    onSuccess: () => {
      toast.success(t("couponSaved"));
      setDialogOpen(false);
      invalidate();
    },
    onError: (e) => toast.error(e.message),
  });
  const removeMutation = trpc.coupons.remove.useMutation({
    onSuccess: () => {
      toast.success(t("couponDeleted"));
      setDeleteTarget(null);
      invalidate();
    },
    onError: (e) => toast.error(e.message),
  });
  const setFeeMutation = trpc.coupons.setDeliveryFee.useMutation({
    onSuccess: () => {
      toast.success(t("deliveryFeeSaved"));
      utils.coupons.getDeliveryFee.invalidate();
      setFeeInput(null);
    },
    onError: (e) => toast.error(e.message),
  });

  const openCreate = () => {
    setEditing(null);
    setForm(emptyCoupon);
    setDialogOpen(true);
  };
  const openEdit = (c: CouponRow) => {
    setEditing(c);
    setForm({
      code: c.code,
      description: c.description ?? "",
      discountType: c.discountType,
      discountValue: c.discountValue,
      maxDiscount: c.maxDiscount ?? "",
      minOrderTotal: c.minOrderTotal ?? "",
      maxUses: c.maxUses != null ? String(c.maxUses) : "",
      maxUsesPerCustomer: c.maxUsesPerCustomer != null ? String(c.maxUsesPerCustomer) : "",
      expiresAt: c.expiresAt
        ? new Date(new Date(c.expiresAt).getTime() - new Date().getTimezoneOffset() * 60000)
            .toISOString()
            .slice(0, 16)
        : "",
      isActive: c.isActive,
    });
    setDialogOpen(true);
  };

  const submit = () => {
    const dv = Number(form.discountValue);
    if (!form.code.trim() || !dv || dv <= 0) {
      toast.error(t("couponFormInvalid"));
      return;
    }
    const payload = {
      description: form.description.trim() || undefined,
      discountType: form.discountType,
      discountValue: dv,
      maxDiscount: form.maxDiscount ? Number(form.maxDiscount) : null,
      minOrderTotal: form.minOrderTotal ? Number(form.minOrderTotal) : null,
      maxUses: form.maxUses ? Number(form.maxUses) : null,
      maxUsesPerCustomer: form.maxUsesPerCustomer ? Number(form.maxUsesPerCustomer) : null,
      expiresAt: form.expiresAt ? new Date(form.expiresAt).getTime() : null,
      isActive: form.isActive,
    };
    if (editing) {
      updateMutation.mutate({ id: editing.id, ...payload });
    } else {
      createMutation.mutate({ code: form.code.trim().toUpperCase(), ...payload });
    }
  };

  const saving = createMutation.isPending || updateMutation.isPending;
  const fmtDate = (d: Date | string | null) =>
    d ? new Date(d).toLocaleDateString("en-GB") : "—";

  // معاينة فاتورة PDF تجريبية مدمجة داخل التطبيق (لا تُرسل لأحد).
  const samplePreviewMutation = trpc.coupons.invoicePreviewSample.useMutation({
    onSuccess: (res) => {
      const bytes = Uint8Array.from(atob(res.pdfBase64), (c) => c.charCodeAt(0));
      const blob = new Blob([bytes], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      setSamplePreviewUrl(url);
    },
    onError: (e) => {
      setSamplePreviewOpen(false);
      toast.error(e.message);
    },
  });

  const openSamplePreview = () => {
    setSamplePreviewUrl(null);
    setSamplePreviewOpen(true);
    samplePreviewMutation.mutate();
  };

  const closeSamplePreview = () => {
    setSamplePreviewOpen(false);
    setSamplePreviewUrl((currentUrl) => {
      if (currentUrl) URL.revokeObjectURL(currentUrl);
      return null;
    });
  };

  return (
    <div className="space-y-4">
      {/* رسوم توصيل المتجر */}
      <Card className="border-0 shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Truck className="w-4 h-4 text-sky-500" />
            {t("storeDeliveryFeeTitle")}
          </CardTitle>
          <CardDescription>{t("storeDeliveryFeeDesc")}</CardDescription>
        </CardHeader>
        <CardContent className="flex items-center gap-2">
          <Input
            dir="ltr"
            type="number"
            step="0.100"
            min="0"
            className="max-w-[140px]"
            value={feeInput ?? String(feeData?.deliveryFee ?? 0)}
            onChange={(e) => setFeeInput(e.target.value)}
          />
          <span className="text-sm text-muted-foreground">{t("currencyBHD")}</span>
          <Button
            size="sm"
            disabled={feeInput == null || setFeeMutation.isPending}
            onClick={() => setFeeMutation.mutate({ deliveryFee: Number(feeInput ?? 0) })}
          >
            {setFeeMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : t("save")}
          </Button>
        </CardContent>
      </Card>

      {/* قائمة الكوبونات */}
      <div className="flex justify-end gap-2 flex-wrap">
        <Button
          variant="outline"
          className="gap-1.5 bg-blue-50 border-blue-300 text-blue-700 hover:bg-blue-100 hover:text-blue-800"
          disabled={samplePreviewMutation.isPending}
          onClick={openSamplePreview}
        >
          {samplePreviewMutation.isPending ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <FileText className="w-4 h-4" />
          )}
          {t("invoicePreviewSample")}
        </Button>
        <Button onClick={openCreate} className="gap-1.5">
          <Plus className="w-4 h-4" />
          {t("couponAdd")}
        </Button>
      </div>
      {isLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="w-6 h-6 animate-spin text-sky-500" />
        </div>
      ) : !coupons || coupons.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="py-12 flex flex-col items-center gap-3 text-center">
            <Ticket className="w-10 h-10 text-muted-foreground/40" />
            <p className="text-muted-foreground">{t("couponsEmpty")}</p>
            <Button variant="outline" onClick={openCreate} className="gap-1.5">
              <Plus className="w-4 h-4" />
              {t("couponAdd")}
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Card className="border-0 shadow-sm overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("couponCode")}</TableHead>
                <TableHead>{t("couponDiscount")}</TableHead>
                <TableHead>{t("couponMinOrder")}</TableHead>
                <TableHead>{t("couponUsage")}</TableHead>
                <TableHead>{t("couponExpiry")}</TableHead>
                <TableHead>{t("status")}</TableHead>
                <TableHead className="w-20">{t("actions")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {coupons.map((c: CouponRow) => (
                <TableRow key={c.id}>
                  <TableCell>
                    <span className="font-mono font-bold text-sky-700" dir="ltr">
                      {c.code}
                    </span>
                    {c.description && (
                      <p className="text-[11px] text-muted-foreground">{c.description}</p>
                    )}
                  </TableCell>
                  <TableCell dir="ltr">
                    {c.discountType === "percent"
                      ? `${Number(c.discountValue)}%`
                      : `${Number(c.discountValue).toFixed(3)} ${t("currencyBHD")}`}
                    {c.maxDiscount && (
                      <p className="text-[11px] text-muted-foreground">
                        {t("couponMaxDiscount")}: {Number(c.maxDiscount).toFixed(3)}
                      </p>
                    )}
                  </TableCell>
                  <TableCell dir="ltr">
                    {c.minOrderTotal ? Number(c.minOrderTotal).toFixed(3) : "—"}
                  </TableCell>
                  <TableCell dir="ltr">
                    {c.usedCount}
                    {c.maxUses != null ? ` / ${c.maxUses}` : ""}
                  </TableCell>
                  <TableCell dir="ltr">{fmtDate(c.expiresAt)}</TableCell>
                  <TableCell>
                    {c.isActive ? (
                      <Badge className="bg-green-100 text-green-700 border-0">
                        {t("couponActive")}
                      </Badge>
                    ) : (
                      <Badge className="bg-gray-100 text-gray-600 border-0">
                        {t("couponInactive")}
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        onClick={() => openEdit(c)}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-rose-600"
                        onClick={() => setDeleteTarget(c)}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      {/* سجل استخدام الكوبونات */}
      {usageLog && usageLog.length > 0 && (
        <Card className="border-0 shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <BadgePercent className="w-4 h-4 text-sky-500" />
              {t("couponUsageLogTitle")}
            </CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("couponCode")}</TableHead>
                  <TableHead>{t("orderNumber")}</TableHead>
                  <TableHead>{t("couponDiscountAmount")}</TableHead>
                  <TableHead>{t("date")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {usageLog.slice(0, 30).map((u: any) => (
                  <TableRow key={u.id}>
                    <TableCell>
                      <span className="font-mono text-xs" dir="ltr">
                        {u.couponCode}
                      </span>
                    </TableCell>
                    <TableCell dir="ltr">{u.orderNumber ?? "—"}</TableCell>
                    <TableCell dir="ltr">
                      {Number(u.discountAmount).toFixed(3)} {t("currencyBHD")}
                    </TableCell>
                    <TableCell dir="ltr" className="text-xs">
                      {new Date(u.createdAt).toLocaleString("en-GB")}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* نافذة إضافة/تعديل كوبون */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? t("couponEdit") : t("couponAdd")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>{t("couponCode")} *</Label>
              <Input
                dir="ltr"
                placeholder="WELCOME10"
                value={form.code}
                disabled={!!editing}
                onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label>{t("couponDescription")}</Label>
              <Input
                value={form.description}
                placeholder={t("couponDescriptionPh")}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <Label>{t("couponType")} *</Label>
                <Select
                  value={form.discountType}
                  onValueChange={(v) =>
                    setForm((f) => ({ ...f, discountType: v as "percent" | "fixed" }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="percent">{t("couponTypePercent")}</SelectItem>
                    <SelectItem value="fixed">{t("couponTypeFixed")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>{t("couponValue")} *</Label>
                <Input
                  dir="ltr"
                  type="number"
                  min="0"
                  step={form.discountType === "percent" ? "1" : "0.100"}
                  placeholder={form.discountType === "percent" ? "10" : "0.500"}
                  value={form.discountValue}
                  onChange={(e) => setForm((f) => ({ ...f, discountValue: e.target.value }))}
                />
              </div>
            </div>
            {form.discountType === "percent" && (
              <div className="space-y-1.5">
                <Label>{t("couponMaxDiscount")}</Label>
                <Input
                  dir="ltr"
                  type="number"
                  min="0"
                  step="0.100"
                  placeholder={t("couponOptionalPh")}
                  value={form.maxDiscount}
                  onChange={(e) => setForm((f) => ({ ...f, maxDiscount: e.target.value }))}
                />
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <Label>{t("couponMinOrder")}</Label>
                <Input
                  dir="ltr"
                  type="number"
                  min="0"
                  step="0.100"
                  placeholder={t("couponOptionalPh")}
                  value={form.minOrderTotal}
                  onChange={(e) => setForm((f) => ({ ...f, minOrderTotal: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label>{t("couponExpiry")}</Label>
                <Input
                  dir="ltr"
                  type="datetime-local"
                  value={form.expiresAt}
                  onChange={(e) => setForm((f) => ({ ...f, expiresAt: e.target.value }))}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <Label>{t("couponMaxUses")}</Label>
                <Input
                  dir="ltr"
                  type="number"
                  min="1"
                  placeholder={t("couponUnlimitedPh")}
                  value={form.maxUses}
                  onChange={(e) => setForm((f) => ({ ...f, maxUses: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label>{t("couponMaxUsesPerCustomer")}</Label>
                <Input
                  dir="ltr"
                  type="number"
                  min="1"
                  placeholder={t("couponUnlimitedPh")}
                  value={form.maxUsesPerCustomer}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, maxUsesPerCustomer: e.target.value }))
                  }
                />
              </div>
            </div>
            <div className="flex items-center justify-between rounded-lg border p-2.5">
              <Label className="cursor-pointer">{t("couponActive")}</Label>
              <Switch
                checked={form.isActive}
                onCheckedChange={(v) => setForm((f) => ({ ...f, isActive: v }))}
              />
            </div>
            <Button className="w-full" disabled={saving} onClick={submit}>
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : t("save")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* تأكيد الحذف */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(v) => !v && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("couponDeleteConfirmTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("couponDeleteConfirmDesc")}{" "}
              <span className="font-mono font-bold" dir="ltr">
                {deleteTarget?.code}
              </span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-rose-600 hover:bg-rose-700"
              onClick={() => deleteTarget && removeMutation.mutate({ id: deleteTarget.id })}
            >
              {t("couponDeleteConfirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <PdfPreviewDialog
        open={samplePreviewOpen}
        url={samplePreviewUrl}
        loading={samplePreviewMutation.isPending}
        title={t("invoicePreviewSample")}
        description={t("invoicePreviewInAppDesc")}
        loadingLabel={t("invoicePreviewLoading")}
        displayLoadingLabel={t("invoicePreviewLoadingDisplay")}
        printLabel={t("invoicePreviewPrint")}
        downloadLabel={t("invoicePreviewDownload")}
        shareLabel={t("invoicePreviewShareWhatsapp")}
        sharingLabel={t("invoicePreviewSharing")}
        shareMessage={t("invoicePreviewSampleShareMessage")}
        fileName="invoice-sample.pdf"
        closeLabel={t("invoicePreviewClose")}
        unavailableLabel={t("invoicePreviewUnavailable")}
        dir={dir}
        onClose={closeSamplePreview}
      />
    </div>
  );
}

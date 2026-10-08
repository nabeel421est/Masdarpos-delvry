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
import { Checkbox } from "@/components/ui/checkbox";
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
import { BadgePercent, FileText, Gift, ListFilter, Loader2, Pencil, Plus, Ticket, Trash2, Truck } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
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

type CouponStatusFilter = "all" | "active" | "expired" | "used";

type CouponCardTheme = {
  style: "luxury" | "modern" | "minimal";
  primaryColor: string;
  accentColor: string;
  backgroundColor: string;
  cardColor: string;
};

type CouponCardTemplate = CouponCardTheme & { id: string; name: string };
type CouponCardPageLayout = "a4" | "letter" | "a5" | "thermal";
type CouponCardPrintSettings = {
  pageMarginMm: number;
  cardGapMm: number;
  showCutGuides: boolean;
};

const defaultCouponCardTheme: CouponCardTheme = {
  style: "luxury",
  primaryColor: "#102a43",
  accentColor: "#f8d889",
  backgroundColor: "#102a43",
  cardColor: "#fffdf5",
};

const couponPagePreviewLayouts: Record<CouponCardPageLayout, { widthMm: number; heightMm: number; columns: number; rows: number }> = {
  a4: { widthMm: 210, heightMm: 297, columns: 2, rows: 3 },
  letter: { widthMm: 216, heightMm: 279, columns: 2, rows: 3 },
  a5: { widthMm: 148, heightMm: 210, columns: 2, rows: 2 },
  thermal: { widthMm: 148, heightMm: 92, columns: 1, rows: 1 },
};

type CustomizationMode = "single" | "bulk" | null;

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
  const [couponCardOpen, setCouponCardOpen] = useState(false);
  const [couponCardUrl, setCouponCardUrl] = useState<string | null>(null);
  const [couponCardCode, setCouponCardCode] = useState<string | null>(null);
  const [bulkCardsOpen, setBulkCardsOpen] = useState(false);
  const [bulkCardsUrl, setBulkCardsUrl] = useState<string | null>(null);
  const [bulkCardsCount, setBulkCardsCount] = useState(0);
  const [customizationOpen, setCustomizationOpen] = useState(false);
  const [customizationMode, setCustomizationMode] = useState<CustomizationMode>(null);
  const [customizationCouponId, setCustomizationCouponId] = useState<number | null>(null);
  const [cardTheme, setCardTheme] = useState<CouponCardTheme>(defaultCouponCardTheme);
  const [cardTemplates, setCardTemplates] = useState<CouponCardTemplate[]>([]);
  const [activeTemplateId, setActiveTemplateId] = useState("");
  const [templateName, setTemplateName] = useState("");
  const [pageLayout, setPageLayout] = useState<CouponCardPageLayout>("a4");
  const [printSettings, setPrintSettings] = useState<CouponCardPrintSettings>({ pageMarginMm: 8, cardGapMm: 4, showCutGuides: true });
  const [statusFilter, setStatusFilter] = useState<CouponStatusFilter>("all");
  const [selectedCouponIds, setSelectedCouponIds] = useState<Set<number>>(new Set());
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);

  const couponPreviewLayout = couponPagePreviewLayouts[pageLayout];
  const couponPreviewMargin = Math.min(18, Math.max(0, (printSettings.pageMarginMm / couponPreviewLayout.widthMm) * 100));
  const couponPreviewGap = Math.min(12, Math.max(0, (printSettings.cardGapMm / couponPreviewLayout.widthMm) * 100));
  const couponPreviewCards = couponPreviewLayout.columns * couponPreviewLayout.rows;

  const invalidate = () => utils.coupons.list.invalidate();
  const { data: cardTemplatesData } = trpc.coupons.couponCardTemplates.useQuery();

  useEffect(() => {
    if (!cardTemplatesData) return;
    setCardTemplates(cardTemplatesData.templates);
    setActiveTemplateId(cardTemplatesData.activeId);
    const active = cardTemplatesData.templates.find((item) => item.id === cardTemplatesData.activeId) ?? cardTemplatesData.templates[0];
    if (active) {
      setCardTheme(active);
      setTemplateName(active.name);
    }
  }, [cardTemplatesData]);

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
  const bulkActionMutation = trpc.coupons.bulkAction.useMutation({
    onSuccess: (result, variables) => {
      const actionLabel = variables.action === "activate"
        ? t("couponBulkActivated")
        : variables.action === "deactivate"
          ? t("couponBulkDeactivated")
          : t("couponBulkDeleted");
      toast.success(`${actionLabel} (${result.affected})`);
      setSelectedCouponIds(new Set());
      setBulkDeleteOpen(false);
      invalidate();
    },
    onError: (e) => toast.error(e.message),
  });
  const saveTemplateMutation = trpc.coupons.saveCouponCardTemplate.useMutation({
    onSuccess: (saved) => {
      setCardTemplates(saved.templates);
      setActiveTemplateId(saved.activeId);
      const active = saved.templates.find((item) => item.id === saved.activeId);
      if (active) setTemplateName(active.name);
      utils.coupons.couponCardTemplates.setData(undefined, saved);
      toast.success(t("couponCardTemplateSaved"));
    },
    onError: (e) => toast.error(e.message),
  });
  const activateTemplateMutation = trpc.coupons.activateCouponCardTemplate.useMutation({
    onSuccess: (saved) => {
      setCardTemplates(saved.templates);
      setActiveTemplateId(saved.activeId);
      utils.coupons.couponCardTemplates.setData(undefined, saved);
      toast.success(t("couponCardTemplateActivated"));
    },
    onError: (e) => toast.error(e.message),
  });
  const deleteTemplateMutation = trpc.coupons.deleteCouponCardTemplate.useMutation({
    onSuccess: (saved) => {
      setCardTemplates(saved.templates);
      setActiveTemplateId(saved.activeId);
      const active = saved.templates.find((item) => item.id === saved.activeId);
      if (active) { setCardTheme(active); setTemplateName(active.name); }
      utils.coupons.couponCardTemplates.setData(undefined, saved);
      toast.success(t("couponCardTemplateDeleted"));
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
  const getCouponStatus = (coupon: CouponRow): Exclude<CouponStatusFilter, "all"> | "inactive" => {
    if (coupon.expiresAt && new Date(coupon.expiresAt).getTime() <= Date.now()) return "expired";
    if (coupon.usedCount > 0) return "used";
    return coupon.isActive ? "active" : "inactive";
  };
  const filteredCoupons = (coupons ?? []).filter((coupon: CouponRow) =>
    statusFilter === "all" || getCouponStatus(coupon) === statusFilter
  );
  const visibleCouponIds = useMemo(() => filteredCoupons.map((coupon) => coupon.id), [filteredCoupons]);
  const selectedVisibleCount = visibleCouponIds.filter((id) => selectedCouponIds.has(id)).length;
  const allVisibleSelected = visibleCouponIds.length > 0 && selectedVisibleCount === visibleCouponIds.length;
  const toggleCouponSelection = (id: number, checked: boolean | "indeterminate") => {
    setSelectedCouponIds((current) => {
      const next = new Set(current);
      if (checked === true) next.add(id);
      else next.delete(id);
      return next;
    });
  };
  const toggleVisibleSelection = (checked: boolean | "indeterminate") => {
    setSelectedCouponIds((current) => {
      const next = new Set(current);
      visibleCouponIds.forEach((id) => checked === true ? next.add(id) : next.delete(id));
      return next;
    });
  };
  const runBulkAction = (action: "activate" | "deactivate") => {
    if (selectedCouponIds.size === 0) return;
    bulkActionMutation.mutate({ ids: Array.from(selectedCouponIds), action });
  };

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

  const couponCardMutation = trpc.coupons.couponCardPreview.useMutation({
    onSuccess: (res) => {
      const bytes = Uint8Array.from(atob(res.pdfBase64), (c) => c.charCodeAt(0));
      const blob = new Blob([bytes], { type: "application/pdf" });
      setCouponCardUrl(URL.createObjectURL(blob));
      setCouponCardCode(res.code);
    },
    onError: (e) => {
      setCouponCardOpen(false);
      toast.error(e.message);
    },
  });
  const bulkCardsMutation = trpc.coupons.couponCardsPreview.useMutation({
    onSuccess: (res) => {
      const bytes = Uint8Array.from(atob(res.pdfBase64), (c) => c.charCodeAt(0));
      const blob = new Blob([bytes], { type: "application/pdf" });
      setBulkCardsUrl(URL.createObjectURL(blob));
      setBulkCardsCount(res.count);
      setBulkCardsOpen(true);
    },
    onError: (e) => toast.error(e.message),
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

  const openCouponCard = (coupon: CouponRow) => {
    setCouponCardUrl(null);
    setCouponCardCode(coupon.code);
    setCustomizationCouponId(coupon.id);
    setCustomizationMode("single");
    setCustomizationOpen(true);
  };

  const closeCouponCard = () => {
    setCouponCardOpen(false);
    setCouponCardUrl((currentUrl) => {
      if (currentUrl) URL.revokeObjectURL(currentUrl);
      return null;
    });
  };

  const openBulkCards = () => {
    setCustomizationCouponId(null);
    setCustomizationMode("bulk");
    setCustomizationOpen(true);
  };

  const selectCardTemplate = (id: string) => {
    const selected = cardTemplates.find((item) => item.id === id);
    if (!selected) return;
    setCardTheme(selected);
    setTemplateName(selected.name);
    setActiveTemplateId(id);
    activateTemplateMutation.mutate({ id });
  };

  const saveCardTemplate = (asNew: boolean) => {
    const name = templateName.trim();
    if (!name) {
      toast.error(t("couponCardTemplateNameRequired"));
      return;
    }
    saveTemplateMutation.mutate({
      ...(asNew ? {} : { id: activeTemplateId || undefined }),
      name,
      style: cardTheme.style,
      primaryColor: cardTheme.primaryColor,
      accentColor: cardTheme.accentColor,
      backgroundColor: cardTheme.backgroundColor,
      cardColor: cardTheme.cardColor,
    });
  };

  const generateBulkCards = async () => {
    setCustomizationOpen(false);
    if (customizationMode === "single" && customizationCouponId) {
      setCouponCardUrl(null);
      setCouponCardOpen(true);
      couponCardMutation.mutate({ couponId: customizationCouponId, theme: cardTheme });
      return;
    }
    setBulkCardsUrl(null);
    setBulkCardsOpen(true);
    bulkCardsMutation.mutate({ couponIds: Array.from(selectedCouponIds), theme: cardTheme, pageLayout, printSettings });
  };

  const closeBulkCards = () => {
    setBulkCardsOpen(false);
    setBulkCardsUrl((currentUrl) => {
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
      {!isLoading && coupons && coupons.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-sky-100 bg-gradient-to-r from-sky-50/80 to-white p-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-sky-950">
            <ListFilter className="h-4 w-4 text-sky-600" />
            {t("couponStatusFilter")}
          </div>
          <Select value={statusFilter} onValueChange={(value) => setStatusFilter(value as CouponStatusFilter)}>
            <SelectTrigger className="h-9 w-full bg-white sm:w-52" aria-label={t("couponStatusFilter")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("couponStatusAll")} ({coupons.length})</SelectItem>
              <SelectItem value="active">{t("couponStatusActive")} ({coupons.filter((c: CouponRow) => getCouponStatus(c) === "active").length})</SelectItem>
              <SelectItem value="expired">{t("couponStatusExpired")} ({coupons.filter((c: CouponRow) => getCouponStatus(c) === "expired").length})</SelectItem>
              <SelectItem value="used">{t("couponStatusUsed")} ({coupons.filter((c: CouponRow) => getCouponStatus(c) === "used").length})</SelectItem>
            </SelectContent>
          </Select>
          <span className="text-xs text-muted-foreground">
            {t("couponStatusResults").replace("{count}", String(filteredCoupons.length))}
          </span>
        </div>
      )}
      {selectedCouponIds.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50/80 p-3">
          <span className="me-1 text-sm font-semibold text-indigo-950">
            {t("couponBulkSelected").replace("{count}", String(selectedCouponIds.size))}
          </span>
          <Button
            size="sm"
            variant="outline"
            className="border-emerald-300 bg-white text-emerald-700 hover:bg-emerald-50"
            disabled={bulkActionMutation.isPending}
            onClick={() => runBulkAction("activate")}
          >
            {t("couponBulkActivate")}
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="border-amber-300 bg-white text-amber-700 hover:bg-amber-50"
            disabled={bulkActionMutation.isPending}
            onClick={() => runBulkAction("deactivate")}
          >
            {t("couponBulkDeactivate")}
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="border-sky-300 bg-white text-sky-700 hover:bg-sky-50"
            disabled={bulkCardsMutation.isPending || bulkActionMutation.isPending}
            onClick={openBulkCards}
          >
            {bulkCardsMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Gift className="h-4 w-4" />}
            {t("couponBulkPrintCards")}
          </Button>
          <Button
            size="sm"
            variant="destructive"
            disabled={bulkActionMutation.isPending}
            onClick={() => setBulkDeleteOpen(true)}
          >
            {t("couponBulkDelete")}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setSelectedCouponIds(new Set())}>
            {t("couponBulkClear")}
          </Button>
        </div>
      )}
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
      ) : filteredCoupons.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="py-10 text-center">
            <p className="text-muted-foreground">{t("couponStatusNoResults")}</p>
          </CardContent>
        </Card>
      ) : (
        <Card className="border-0 shadow-sm overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10">
                  <Checkbox
                    checked={allVisibleSelected ? true : selectedVisibleCount > 0 ? "indeterminate" : false}
                    onCheckedChange={toggleVisibleSelection}
                    aria-label={t("couponBulkSelectAll")}
                  />
                </TableHead>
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
              {filteredCoupons.map((c: CouponRow) => (
                <TableRow key={c.id}>
                  <TableCell className="w-10">
                    <Checkbox
                      checked={selectedCouponIds.has(c.id)}
                      onCheckedChange={(checked) => toggleCouponSelection(c.id, checked)}
                      aria-label={`${t("couponBulkSelect")}: ${c.code}`}
                    />
                  </TableCell>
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
                    {getCouponStatus(c) === "expired" ? (
                      <Badge className="border-0 bg-amber-100 text-amber-700">{t("couponStatusExpired")}</Badge>
                    ) : getCouponStatus(c) === "used" ? (
                      <Badge className="border-0 bg-violet-100 text-violet-700">{t("couponStatusUsed")}</Badge>
                    ) : c.isActive ? (
                      <Badge className="border-0 bg-green-100 text-green-700">{t("couponActive")}</Badge>
                    ) : (
                      <Badge className="border-0 bg-gray-100 text-gray-600">{t("couponInactive")}</Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        title={t("couponPrintCard")}
                        aria-label={`${t("couponPrintCard")}: ${c.code}`}
                        disabled={couponCardMutation.isPending}
                        onClick={() => openCouponCard(c)}
                      >
                        {couponCardMutation.isPending && couponCardCode === c.code ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Gift className="w-3.5 h-3.5 text-amber-600" />}
                      </Button>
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

      <AlertDialog open={bulkDeleteOpen} onOpenChange={(v) => !v && setBulkDeleteOpen(false)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("couponBulkDeleteConfirmTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("couponBulkDeleteConfirmDesc").replace("{count}", String(selectedCouponIds.size))}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-rose-600 hover:bg-rose-700"
              disabled={bulkActionMutation.isPending}
              onClick={() => bulkActionMutation.mutate({ ids: Array.from(selectedCouponIds), action: "delete" })}
            >
              {bulkActionMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : t("couponBulkDeleteConfirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={customizationOpen} onOpenChange={setCustomizationOpen}>
        <DialogContent className="sm:max-w-lg" dir={dir}>
          <DialogHeader>
            <DialogTitle>{t("couponCardCustomizeTitle")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-5">
            <p className="text-sm text-muted-foreground">{t("couponCardCustomizeDescription").replace("{count}", String(customizationMode === "single" ? 1 : selectedCouponIds.size))}</p>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-2 sm:col-span-2">
                <Label>{t("couponCardDesignStyle")}</Label>
                <Select
                  value={cardTheme.style}
                  onValueChange={(value) => setCardTheme((current) => ({ ...current, style: value as CouponCardTheme["style"] }))}
                >
                  <SelectTrigger aria-label={t("couponCardDesignStyle")}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="luxury">{t("couponCardStyleLuxury")}</SelectItem>
                    <SelectItem value="modern">{t("couponCardStyleModern")}</SelectItem>
                    <SelectItem value="minimal">{t("couponCardStyleMinimal")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div
                className="flex min-h-10 items-center justify-center rounded-lg border-2 text-xs font-semibold"
                style={{ backgroundColor: cardTheme.backgroundColor, borderColor: cardTheme.accentColor, color: cardTheme.accentColor }}
              >
                {t("couponCardLivePreview")}
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {([
                ["primaryColor", "couponCardPrimaryColor"],
                ["accentColor", "couponCardAccentColor"],
                ["backgroundColor", "couponCardBackgroundColor"],
                ["cardColor", "couponCardPanelColor"],
              ] as const).map(([key, labelKey]) => (
                <div key={key} className="flex items-center justify-between gap-3 rounded-xl border bg-muted/20 p-3">
                  <div className="min-w-0">
                    <Label htmlFor={`coupon-${key}`} className="text-sm">{t(labelKey)}</Label>
                    <p className="font-mono text-[11px] text-muted-foreground" dir="ltr">{cardTheme[key]}</p>
                  </div>
                  <Input
                    id={`coupon-${key}`}
                    type="color"
                    value={cardTheme[key]}
                    onChange={(event) => setCardTheme((current) => ({ ...current, [key]: event.target.value }))}
                    className="h-10 w-14 cursor-pointer p-1"
                    aria-label={t(labelKey)}
                  />
                </div>
              ))}
            </div>
            {customizationMode === "bulk" ? (
              <div className="rounded-xl border border-amber-100 bg-amber-50/70 p-3">
                <Label className="text-sm font-semibold">{t("couponCardPaperSize")}</Label>
                <p className="mt-1 text-xs text-muted-foreground">{t("couponCardPaperSizeDescription")}</p>
                <Select value={pageLayout} onValueChange={(value) => setPageLayout(value as CouponCardPageLayout)}>
                  <SelectTrigger className="mt-2" aria-label={t("couponCardPaperSize")}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="a4">{t("couponCardPaperA4")}</SelectItem>
                    <SelectItem value="letter">{t("couponCardPaperLetter")}</SelectItem>
                    <SelectItem value="a5">{t("couponCardPaperA5")}</SelectItem>
                    <SelectItem value="thermal">{t("couponCardPaperThermal")}</SelectItem>
                  </SelectContent>
                </Select>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="coupon-page-margin" className="text-xs">{t("couponCardPageMargin")}</Label>
                    <div className="mt-1 flex items-center gap-2">
                      <Input id="coupon-page-margin" type="number" min="0" max="30" step="1" value={printSettings.pageMarginMm} onChange={(event) => setPrintSettings((current) => ({ ...current, pageMarginMm: Math.min(30, Math.max(0, Number(event.target.value) || 0)) }))} dir="ltr" />
                      <span className="text-xs text-muted-foreground">mm</span>
                    </div>
                  </div>
                  <div>
                    <Label htmlFor="coupon-card-gap" className="text-xs">{t("couponCardCardGap")}</Label>
                    <div className="mt-1 flex items-center gap-2">
                      <Input id="coupon-card-gap" type="number" min="0" max="20" step="1" value={printSettings.cardGapMm} onChange={(event) => setPrintSettings((current) => ({ ...current, cardGapMm: Math.min(20, Math.max(0, Number(event.target.value) || 0)) }))} dir="ltr" />
                      <span className="text-xs text-muted-foreground">mm</span>
                    </div>
                  </div>
                </div>
                <label className="mt-3 flex items-center justify-between gap-3 rounded-lg border border-amber-200 bg-white/70 px-3 py-2 text-xs">
                  <span>{t("couponCardCutGuides")}</span>
                  <Switch checked={printSettings.showCutGuides} onCheckedChange={(checked) => setPrintSettings((current) => ({ ...current, showCutGuides: checked }))} aria-label={t("couponCardCutGuides")} />
                </label>
                <div className="mt-4 rounded-xl border border-slate-200 bg-slate-100/80 p-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-slate-800">{t("couponCardLiveLayoutPreview")}</p>
                      <p className="text-[11px] text-slate-500">{t("couponCardLiveLayoutPreviewDescription")}</p>
                    </div>
                    <Badge variant="outline" className="bg-white text-[10px]">{couponPreviewCards} {t("couponCardPreviewCardsPerPage")}</Badge>
                  </div>
                  <div
                    className="mx-auto w-full max-w-[310px] overflow-hidden rounded-md border border-slate-300 bg-white shadow-inner transition-[aspect-ratio] duration-200"
                    style={{ aspectRatio: `${couponPreviewLayout.widthMm} / ${couponPreviewLayout.heightMm}` }}
                    aria-label={t("couponCardLiveLayoutPreview")}
                  >
                    <div
                      className="grid h-full w-full transition-[padding,gap] duration-200"
                      style={{
                        gridTemplateColumns: `repeat(${couponPreviewLayout.columns}, minmax(0, 1fr))`,
                        gridTemplateRows: `repeat(${couponPreviewLayout.rows}, minmax(0, 1fr))`,
                        padding: `${couponPreviewMargin}%`,
                        gap: `${couponPreviewGap}%`,
                        backgroundColor: "#f8fafc",
                      }}
                    >
                      {Array.from({ length: couponPreviewCards }, (_, index) => (
                        <div
                          key={index}
                          className="relative flex min-h-0 flex-col justify-center overflow-hidden rounded-[3px] px-1 py-1 text-center transition-[box-shadow] duration-200"
                          style={{
                            backgroundColor: cardTheme.backgroundColor,
                            border: printSettings.showCutGuides ? "1px dashed #64748b" : "1px solid transparent",
                            boxShadow: printSettings.showCutGuides ? "0 0 0 1px rgba(148,163,184,.18)" : "none",
                          }}
                        >
                          <span className="truncate text-[7px] font-bold" style={{ color: cardTheme.accentColor }}>{t("couponCardPreviewStore")}</span>
                          <span className="truncate text-[8px] font-bold" style={{ color: cardTheme.accentColor }}>{t("couponCardPreviewTitle")}</span>
                          <span
                            className="mx-auto my-1 h-2 w-4/5 rounded-[1px]"
                            style={{ backgroundColor: cardTheme.cardColor, backgroundImage: "repeating-linear-gradient(90deg, #102a43 0 1px, transparent 1px 3px)" }}
                          />
                          <span className="truncate text-[6px]" style={{ color: "#d8e7f2" }}>SAVE-CODE</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[10px] text-slate-500">
                    <span>{t("couponCardPreviewMargin")}: {printSettings.pageMarginMm} mm</span>
                    <span>{t("couponCardPreviewGap")}: {printSettings.cardGapMm} mm</span>
                    <span className={printSettings.showCutGuides ? "text-slate-700" : "text-slate-400"}>{printSettings.showCutGuides ? t("couponCardPreviewGuidesOn") : t("couponCardPreviewGuidesOff")}</span>
                  </div>
                </div>
              </div>
            ) : null}
            <div className="space-y-3 rounded-xl border border-sky-100 bg-sky-50/70 p-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <Label className="text-sm font-semibold">{t("couponCardTemplateSwitcher")}</Label>
                  <p className="text-xs text-muted-foreground">{t("couponCardTemplateSwitcherDescription")}</p>
                </div>
                <Badge variant="secondary">{cardTemplates.length}</Badge>
              </div>
              <Select value={activeTemplateId} onValueChange={selectCardTemplate} disabled={!cardTemplates.length || activateTemplateMutation.isPending}>
                <SelectTrigger aria-label={t("couponCardTemplateSwitcher")}><SelectValue placeholder={t("couponCardTemplateSelectPlaceholder")} /></SelectTrigger>
                <SelectContent>
                  {cardTemplates.map((template) => <SelectItem key={template.id} value={template.id}>{template.name}</SelectItem>)}
                </SelectContent>
              </Select>
              <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto_auto]">
                <Input value={templateName} onChange={(event) => setTemplateName(event.target.value)} placeholder={t("couponCardTemplateNamePlaceholder")} aria-label={t("couponCardTemplateName")} />
                <Button type="button" variant="outline" onClick={() => saveCardTemplate(false)} disabled={saveTemplateMutation.isPending}>{t("couponCardTemplateUpdate")}</Button>
                <Button type="button" variant="outline" onClick={() => saveCardTemplate(true)} disabled={saveTemplateMutation.isPending}>{t("couponCardTemplateSaveNew")}</Button>
                <Button type="button" variant="ghost" className="text-rose-600 hover:text-rose-700" onClick={() => { if (activeTemplateId && window.confirm(t("couponCardTemplateDeleteConfirm"))) deleteTemplateMutation.mutate({ id: activeTemplateId }); }} disabled={!activeTemplateId || cardTemplates.length <= 1 || deleteTemplateMutation.isPending} aria-label={t("couponCardTemplateDelete")}><Trash2 className="h-4 w-4" /></Button>
              </div>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" onClick={() => setCustomizationOpen(false)}>{t("cancel")}</Button>
              <Button onClick={generateBulkCards} className="gap-2" disabled={bulkCardsMutation.isPending}>
                {bulkCardsMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Gift className="h-4 w-4" />}
                {t("couponCardGenerateFile")}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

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
      <PdfPreviewDialog
        open={couponCardOpen}
        url={couponCardUrl}
        loading={couponCardMutation.isPending}
        title={t("couponCardTitle")}
        description={t("couponCardDescription")}
        loadingLabel={t("couponCardLoading")}
        displayLoadingLabel={t("couponCardDisplaying")}
        printLabel={t("couponCardPrint")}
        downloadLabel={t("couponCardDownload")}
        shareLabel={t("couponCardShare")}
        sharingLabel={t("couponCardSharing")}
        shareMessage={t("couponCardShareMessage").replace("{code}", couponCardCode ?? "")}
        fileName={`coupon-card-${couponCardCode ?? "discount"}.pdf`}
        closeLabel={t("invoicePreviewClose")}
        unavailableLabel={t("couponCardUnavailable")}
        dir={dir}
        onClose={closeCouponCard}
      />
      <PdfPreviewDialog
        open={bulkCardsOpen}
        url={bulkCardsUrl}
        loading={bulkCardsMutation.isPending}
        title={t("couponBulkCardsTitle")}
        description={t("couponBulkCardsDescription").replace("{count}", String(bulkCardsCount || selectedCouponIds.size))}
        loadingLabel={t("couponBulkCardsLoading")}
        displayLoadingLabel={t("couponBulkCardsDisplaying")}
        printLabel={t("couponBulkCardsPrint")}
        downloadLabel={t("couponBulkCardsDownload")}
        shareLabel={t("couponBulkCardsShare")}
        sharingLabel={t("couponCardSharing")}
        shareMessage={t("couponBulkCardsShareMessage").replace("{count}", String(bulkCardsCount || selectedCouponIds.size))}
        fileName="discount-coupon-cards.pdf"
        closeLabel={t("invoicePreviewClose")}
        unavailableLabel={t("couponBulkCardsUnavailable")}
        dir={dir}
        onClose={closeBulkCards}
      />
    </div>
  );
}

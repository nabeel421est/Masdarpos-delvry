// صفحة إدارة المتجر الإلكتروني — إدارة أصناف المتجر (صورة، اسم، سعر، تصنيف) المعروضة في بوابة العملاء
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import { useLanguage } from "@/contexts/LanguageContext";
import { trpc } from "@/lib/trpc";
import {
  Barcode,
  BadgePercent,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  FolderTree,
  ImagePlus,
  Layers,
  Loader2,
  Package,
  Pencil,
  Plus,
  ShoppingBag,
  Tag,
  Trash2,
} from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useRef, useState } from "react";
import { toast } from "sonner";
import CouponsManager from "@/components/CouponsManager";

type ProductRow = {
  id: number;
  name: string;
  description: string | null;
  price: string;
  salePrice: string | null;
  saleEndsAt: Date | null;
  saleQuantity: number | null;
  saleSoldCount: number;
  saleOncePerDay: boolean;
  maxPerOrder: number | null;
  stockQuantity: number | null;
  outOfStockBehavior: "badge" | "hide";
  barcode: string | null;
  tierPrices: string | null;
  imageUrl: string | null;
  category: string | null;
  categoryId: number | null;
  sortOrder: number;
  isActive: boolean;
};

type CategoryRow = {
  id: number;
  name: string;
  imageUrl: string | null;
  sortOrder: number;
  isActive: boolean;
};

type TierForm = { minQty: string; maxQty: string; price: string };

const emptyForm = {
  name: "",
  description: "",
  price: "",
  salePrice: "",
  saleEndsAt: "",
  saleQuantity: "",
  saleOncePerDay: false,
  maxPerOrder: "",
  stockQuantity: "",
  outOfStockBehavior: "badge" as "badge" | "hide",
  barcode: "",
  tiers: [] as TierForm[],
  imageUrl: "",
  categoryId: "none",
  sortOrder: "0",
  isActive: true,
};

const emptyCatForm = {
  name: "",
  imageUrl: "",
  sortOrder: "0",
  isActive: true,
};

/** تحويل تاريخ إلى قيمة حقل datetime-local بالتوقيت المحلي */
function toLocalInputValue(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function AdminStore() {
  const { t } = useLanguage();
  const utils = trpc.useUtils();
  const { data: products, isLoading } = trpc.store.listAll.useQuery();
  const { data: categories } = trpc.store.listAllCategories.useQuery();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<ProductRow | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [uploading, setUploading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ProductRow | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // حالة إدارة التصنيفات
  const [catDialogOpen, setCatDialogOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<CategoryRow | null>(null);
  const [catForm, setCatForm] = useState(emptyCatForm);
  const [catUploading, setCatUploading] = useState(false);
  const [deleteCatTarget, setDeleteCatTarget] = useState<CategoryRow | null>(null);
  const catFileRef = useRef<HTMLInputElement>(null);

  const uploadMutation = trpc.store.uploadImage.useMutation();
  const createMutation = trpc.store.create.useMutation({
    onSuccess: () => {
      utils.store.listAll.invalidate();
      toast.success(t("storeProductSaved"));
      setDialogOpen(false);
    },
    onError: (e) => toast.error(e.message),
  });
  const updateMutation = trpc.store.update.useMutation({
    onSuccess: () => {
      utils.store.listAll.invalidate();
      toast.success(t("storeProductSaved"));
      setDialogOpen(false);
    },
    onError: (e) => toast.error(e.message),
  });
  const toggleMutation = trpc.store.toggleActive.useMutation({
    onSuccess: () => utils.store.listAll.invalidate(),
    onError: (e) => toast.error(e.message),
  });
  const deleteMutation = trpc.store.delete.useMutation({
    onSuccess: () => {
      utils.store.listAll.invalidate();
      toast.success(t("storeProductDeleted"));
      setDeleteTarget(null);
    },
    onError: (e) => toast.error(e.message),
  });

  const uploadCatMutation = trpc.store.uploadCategoryImage.useMutation();
  const createCatMutation = trpc.store.createCategory.useMutation({
    onSuccess: () => {
      utils.store.listAllCategories.invalidate();
      toast.success(t("storeCategorySaved"));
      setCatDialogOpen(false);
    },
    onError: (e) => toast.error(e.message),
  });
  const updateCatMutation = trpc.store.updateCategory.useMutation({
    onSuccess: () => {
      utils.store.listAllCategories.invalidate();
      toast.success(t("storeCategorySaved"));
      setCatDialogOpen(false);
    },
    onError: (e) => toast.error(e.message),
  });
  const toggleCatMutation = trpc.store.toggleCategoryActive.useMutation({
    onSuccess: () => utils.store.listAllCategories.invalidate(),
    onError: (e) => toast.error(e.message),
  });
  const deleteCatMutation = trpc.store.deleteCategory.useMutation({
    onSuccess: () => {
      utils.store.listAllCategories.invalidate();
      utils.store.listAll.invalidate();
      toast.success(t("storeCategoryDeleted"));
      setDeleteCatTarget(null);
    },
    onError: (e) => toast.error(e.message),
  });

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setDialogOpen(true);
  };

  const openEdit = (p: ProductRow) => {
    setEditing(p);
    let tiers: TierForm[] = [];
    if (p.tierPrices) {
      try {
        const parsed = JSON.parse(p.tierPrices) as {
          minQty: number;
          maxQty: number | null;
          price: number;
        }[];
        tiers = parsed.map((t) => ({
          minQty: String(t.minQty),
          maxQty: t.maxQty != null ? String(t.maxQty) : "",
          price: String(t.price),
        }));
      } catch {
        tiers = [];
      }
    }
    setForm({
      name: p.name,
      description: p.description ?? "",
      price: String(Number(p.price)),
      salePrice: p.salePrice != null ? String(Number(p.salePrice)) : "",
      saleEndsAt: p.saleEndsAt ? toLocalInputValue(new Date(p.saleEndsAt)) : "",
      saleQuantity: p.saleQuantity != null ? String(p.saleQuantity) : "",
      saleOncePerDay: p.saleOncePerDay ?? false,
      maxPerOrder: p.maxPerOrder != null ? String(p.maxPerOrder) : "",
      stockQuantity: p.stockQuantity != null ? String(p.stockQuantity) : "",
      outOfStockBehavior: p.outOfStockBehavior ?? "badge",
      barcode: p.barcode ?? "",
      tiers,
      imageUrl: p.imageUrl ?? "",
      categoryId: p.categoryId != null ? String(p.categoryId) : "none",
      sortOrder: String(p.sortOrder),
      isActive: p.isActive,
    });
    setDialogOpen(true);
  };

  const openCatCreate = () => {
    setEditingCat(null);
    setCatForm(emptyCatForm);
    setCatDialogOpen(true);
  };

  const openCatEdit = (c: CategoryRow) => {
    setEditingCat(c);
    setCatForm({
      name: c.name,
      imageUrl: c.imageUrl ?? "",
      sortOrder: String(c.sortOrder),
      isActive: c.isActive,
    });
    setCatDialogOpen(true);
  };

  const readFileBase64 = (file: File) =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve((reader.result as string).split(",")[1]);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

  const handleCatImagePick = async (file: File) => {
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
      toast.error(t("storeImageTypeError"));
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      toast.error(t("storeImageSizeError"));
      return;
    }
    setCatUploading(true);
    try {
      const base64 = await readFileBase64(file);
      const { url } = await uploadCatMutation.mutateAsync({
        base64,
        mimeType: file.type as "image/png" | "image/jpeg" | "image/webp",
      });
      setCatForm((f) => ({ ...f, imageUrl: url }));
      toast.success(t("storeImageUploaded"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setCatUploading(false);
    }
  };

  const handleCatSubmit = () => {
    if (!catForm.name.trim()) {
      toast.error(t("storeCategoryNameRequired"));
      return;
    }
    const payload = {
      name: catForm.name.trim(),
      imageUrl: catForm.imageUrl || null,
      sortOrder: Number(catForm.sortOrder) || 0,
      isActive: catForm.isActive,
    };
    if (editingCat) {
      updateCatMutation.mutate({ ...payload, id: editingCat.id });
    } else {
      createCatMutation.mutate(payload);
    }
  };

  const handleImagePick = async (file: File) => {
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
      toast.error(t("storeImageTypeError"));
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      toast.error(t("storeImageSizeError"));
      return;
    }
    setUploading(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve((reader.result as string).split(",")[1]);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const { url } = await uploadMutation.mutateAsync({
        base64,
        mimeType: file.type as "image/png" | "image/jpeg" | "image/webp",
      });
      setForm((f) => ({ ...f, imageUrl: url }));
      toast.success(t("storeImageUploaded"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = () => {
    const price = Number(form.price);
    if (!form.name.trim()) {
      toast.error(t("storeNameRequired"));
      return;
    }
    if (!form.price || isNaN(price) || price < 0) {
      toast.error(t("storePriceRequired"));
      return;
    }
    const salePrice = form.salePrice.trim() ? Number(form.salePrice) : null;
    if (salePrice != null && (isNaN(salePrice) || salePrice < 0 || salePrice >= price)) {
      toast.error(t("storeSalePriceInvalid"));
      return;
    }
    const stockQuantity = form.stockQuantity.trim() ? Number(form.stockQuantity) : null;
    if (stockQuantity != null && (isNaN(stockQuantity) || stockQuantity < 0)) {
      toast.error(t("storeStockInvalid"));
      return;
    }
    const saleEndsAt = form.saleEndsAt ? new Date(form.saleEndsAt).getTime() : null;
    const saleQuantity = form.saleQuantity.trim() ? Number(form.saleQuantity) : null;
    if (saleQuantity != null && (isNaN(saleQuantity) || saleQuantity < 0)) {
      toast.error(t("storeStockInvalid"));
      return;
    }
    const maxPerOrder = form.maxPerOrder.trim() ? Number(form.maxPerOrder) : null;
    if (maxPerOrder != null && (isNaN(maxPerOrder) || maxPerOrder < 1)) {
      toast.error(t("storeStockInvalid"));
      return;
    }
    // تجميع شرائح التسعير والتحقق منها
    const cleanTiers = form.tiers
      .filter((tr) => tr.minQty.trim() && tr.price.trim())
      .map((tr) => ({
        minQty: Number(tr.minQty),
        maxQty: tr.maxQty.trim() ? Number(tr.maxQty) : null,
        price: Number(tr.price),
      }));
    for (const tr of cleanTiers) {
      if (
        isNaN(tr.minQty) ||
        tr.minQty < 1 ||
        isNaN(tr.price) ||
        tr.price < 0 ||
        (tr.maxQty != null && (isNaN(tr.maxQty) || tr.maxQty < tr.minQty))
      ) {
        toast.error(t("storeTierInvalid"));
        return;
      }
    }
    const sortedTiers = [...cleanTiers].sort((a, b) => a.minQty - b.minQty);
    for (let i = 0; i < sortedTiers.length - 1; i++) {
      const cur = sortedTiers[i];
      const next = sortedTiers[i + 1];
      if (cur.maxQty == null || next.minQty <= cur.maxQty) {
        toast.error(t("storeTierOverlap"));
        return;
      }
    }
    const selectedCat =
      form.categoryId !== "none" ? categories?.find((c) => c.id === Number(form.categoryId)) : null;
    const payload = {
      name: form.name.trim(),
      description: form.description.trim() || null,
      price,
      salePrice,
      saleEndsAt,
      saleQuantity,
      saleOncePerDay: form.saleOncePerDay,
      maxPerOrder,
      stockQuantity,
      outOfStockBehavior: form.outOfStockBehavior,
      barcode: form.barcode.trim() || null,
      tierPrices: sortedTiers.length > 0 ? sortedTiers : null,
      imageUrl: form.imageUrl || null,
      category: selectedCat?.name ?? null,
      categoryId: selectedCat?.id ?? null,
      sortOrder: Number(form.sortOrder) || 0,
      isActive: form.isActive,
    };
    if (editing) {
      updateMutation.mutate({ ...payload, id: editing.id });
    } else {
      createMutation.mutate(payload);
    }
  };

  const saving = createMutation.isPending || updateMutation.isPending;
  const catSaving = createCatMutation.isPending || updateCatMutation.isPending;

  return (
    <AdminLayout>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold flex items-center gap-2">
              <ShoppingBag className="w-5 h-5 text-sky-500" />
              {t("storeNav")}
            </h1>
            <p className="text-sm text-muted-foreground">{t("storeAdminSubtitle")}</p>
          </div>
        </div>

        <Tabs defaultValue="products">
          <TabsList>
            <TabsTrigger value="products" className="gap-1.5">
              <Package className="w-4 h-4" />
              {t("storeProductsTab")}
            </TabsTrigger>
            <TabsTrigger value="categories" className="gap-1.5">
              <FolderTree className="w-4 h-4" />
              {t("storeCategoriesTab")}
            </TabsTrigger>
            <TabsTrigger value="usage" className="gap-1.5">
              <BadgePercent className="w-4 h-4" />
              {t("saleUsageReport")}
            </TabsTrigger>
            <TabsTrigger value="coupons" className="gap-1.5">
              <Tag className="w-4 h-4" />
              {t("couponsTab")}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="products" className="space-y-4 pt-3">
        <div className="flex justify-end">
          <Button onClick={openCreate} className="gap-1.5">
            <Plus className="w-4 h-4" />
            {t("storeAddProduct")}
          </Button>
        </div>
        {isLoading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="w-6 h-6 animate-spin text-sky-500" />
          </div>
        ) : !products || products.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="py-16 flex flex-col items-center gap-3 text-center">
              <Package className="w-10 h-10 text-muted-foreground/40" />
              <p className="text-muted-foreground">{t("storeEmptyAdmin")}</p>
              <Button variant="outline" onClick={openCreate} className="gap-1.5">
                <Plus className="w-4 h-4" />
                {t("storeAddProduct")}
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
            {products.map((p) => (
              <Card
                key={p.id}
                className={`overflow-hidden border-0 shadow-sm hover:shadow-md transition-shadow ${
                  !p.isActive ? "opacity-60" : ""
                }`}
              >
                <div className="relative aspect-square bg-gradient-to-br from-sky-50 to-sky-100/50">
                  {p.imageUrl ? (
                    <img
                      src={p.imageUrl}
                      alt={p.name}
                      className="w-full h-full object-contain p-1.5"
                      loading="lazy"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <Package className="w-10 h-10 text-sky-200" />
                    </div>
                  )}
                  {!p.isActive && (
                    <Badge className="absolute top-2 start-2 bg-gray-500/90 text-white hover:bg-gray-500/90">
                      {t("storeHidden")}
                    </Badge>
                  )}
                  {p.salePrice != null && (
                    <div className="absolute top-2 end-2 flex flex-col items-end gap-1">
                      <Badge className="bg-gradient-to-br from-rose-500 to-red-600 text-white hover:from-rose-500 hover:to-red-600 gap-0.5">
                        <Tag className="w-3 h-3" />
                        -{Math.round((1 - Number(p.salePrice) / Number(p.price)) * 100)}%
                      </Badge>
                      {p.saleQuantity != null && (
                        <Badge
                          className={`text-[10px] text-white gap-0.5 ${
                            p.saleQuantity - p.saleSoldCount > 0
                              ? "bg-gradient-to-br from-amber-400 to-orange-500 hover:from-amber-400 hover:to-orange-500"
                              : "bg-slate-500/90 hover:bg-slate-500/90"
                          }`}
                        >
                          {p.saleQuantity - p.saleSoldCount > 0
                            ? t("storeSaleRemaining").replace(
                                "{n}",
                                String(p.saleQuantity - p.saleSoldCount)
                              )
                            : t("storeSaleSoldOut")}
                        </Badge>
                      )}
                    </div>
                  )}
                  {p.stockQuantity === 0 && (
                    <Badge className="absolute bottom-2 end-2 bg-red-600/90 text-white hover:bg-red-600/90 text-[10px]">
                      {t("storeOutOfStock")}
                    </Badge>
                  )}
                  {p.stockQuantity != null && p.stockQuantity > 0 && (
                    <Badge className="absolute bottom-2 end-2 bg-emerald-600/90 text-white hover:bg-emerald-600/90 text-[10px]">
                      {t("storeStockLeft").replace("{count}", String(p.stockQuantity))}
                    </Badge>
                  )}
                  {p.category && (
                    <Badge className="absolute bottom-2 start-2 bg-white/90 text-sky-700 hover:bg-white/90 text-[10px]">
                      {p.category}
                    </Badge>
                  )}
                </div>
                <CardContent className="p-2.5 space-y-1.5">
                  <p className="text-sm font-semibold leading-tight line-clamp-1">{p.name}</p>
                  {p.barcode && (
                    <p
                      className="text-[10px] text-muted-foreground flex items-center gap-1 font-mono"
                      dir="ltr"
                    >
                      <Barcode className="w-3 h-3 shrink-0" />
                      {p.barcode}
                    </p>
                  )}
                  {p.salePrice != null ? (
                    <p className="text-sm" dir="ltr">
                      <span className="text-rose-600 font-bold">
                        {Number(p.salePrice).toFixed(3)} {t("currencyBHD")}
                      </span>{" "}
                      <span className="text-muted-foreground line-through text-xs">
                        {Number(p.price).toFixed(3)}
                      </span>
                    </p>
                  ) : (
                    <p className="text-sky-600 font-bold text-sm" dir="ltr">
                      {Number(p.price).toFixed(3)} {t("currencyBHD")}
                    </p>
                  )}
                  {p.tierPrices && (
                    <Badge
                      variant="outline"
                      className="text-[10px] gap-0.5 border-amber-300 text-amber-700 bg-amber-50"
                    >
                      <Layers className="w-3 h-3" />
                      {t("storeQtyPricing")}
                    </Badge>
                  )}
                  {p.saleOncePerDay && p.salePrice != null && (
                    <Badge
                      variant="outline"
                      className="text-[10px] gap-0.5 border-violet-300 text-violet-700 bg-violet-50"
                    >
                      <CalendarClock className="w-3 h-3" />
                      {t("storeOncePerDayBadge")}
                    </Badge>
                  )}
                  {p.maxPerOrder != null && (
                    <Badge
                      variant="outline"
                      className="text-[10px] gap-0.5 border-sky-300 text-sky-700 bg-sky-50"
                    >
                      {t("storeMaxPerOrderBadge").replace("{n}", String(p.maxPerOrder))}
                    </Badge>
                  )}
                  {p.salePrice != null && p.saleQuantity != null && p.saleQuantity > 0 && (
                    <div className="space-y-1 pt-0.5">
                      <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                        <span>{t("storeSaleProgressLabel")}</span>
                        <span dir="ltr" className="font-mono">
                          {Math.min(p.saleSoldCount, p.saleQuantity)}/{p.saleQuantity} (
                          {Math.min(
                            Math.round((p.saleSoldCount / p.saleQuantity) * 100),
                            100
                          )}
                          %)
                        </span>
                      </div>
                      <Progress
                        value={Math.min((p.saleSoldCount / p.saleQuantity) * 100, 100)}
                        className={`h-1.5 ${
                          p.saleSoldCount >= p.saleQuantity
                            ? "[&>div]:bg-slate-400"
                            : "[&>div]:bg-gradient-to-r [&>div]:from-amber-400 [&>div]:to-orange-500"
                        }`}
                      />
                    </div>
                  )}
                  <div className="flex items-center justify-between pt-1">
                    <Switch
                      checked={p.isActive}
                      onCheckedChange={(v) => toggleMutation.mutate({ id: p.id, isActive: v })}
                    />
                    <div className="flex gap-1">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        onClick={() => openEdit(p as ProductRow)}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-red-500 hover:text-red-600"
                        onClick={() => setDeleteTarget(p as ProductRow)}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
          </TabsContent>

          <TabsContent value="categories" className="space-y-4 pt-3">
            <div className="flex justify-end">
              <Button onClick={openCatCreate} className="gap-1.5">
                <Plus className="w-4 h-4" />
                {t("storeAddCategory")}
              </Button>
            </div>
            {!categories || categories.length === 0 ? (
              <Card className="border-dashed">
                <CardContent className="py-16 flex flex-col items-center gap-3 text-center">
                  <FolderTree className="w-10 h-10 text-muted-foreground/40" />
                  <p className="text-muted-foreground">{t("storeCategoriesEmpty")}</p>
                  <Button variant="outline" onClick={openCatCreate} className="gap-1.5">
                    <Plus className="w-4 h-4" />
                    {t("storeAddCategory")}
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3">
                {categories.map((c) => (
                  <Card
                    key={c.id}
                    className={`overflow-hidden border-0 shadow-sm hover:shadow-md transition-shadow ${
                      !c.isActive ? "opacity-60" : ""
                    }`}
                  >
                    <div className="relative aspect-square bg-gradient-to-br from-sky-50 to-sky-100/50">
                      {c.imageUrl ? (
                        <img
                          src={c.imageUrl}
                          alt={c.name}
                          className="w-full h-full object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <FolderTree className="w-10 h-10 text-sky-200" />
                        </div>
                      )}
                      {!c.isActive && (
                        <Badge className="absolute top-2 start-2 bg-gray-500/90 text-white hover:bg-gray-500/90">
                          {t("storeHidden")}
                        </Badge>
                      )}
                    </div>
                    <CardContent className="p-2.5 space-y-1.5">
                      <p className="text-sm font-semibold leading-tight line-clamp-1">{c.name}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {t("storeCategoryProductsCount").replace(
                          "{count}",
                          String(products?.filter((p) => p.categoryId === c.id).length ?? 0)
                        )}
                      </p>
                      <div className="flex items-center justify-between pt-1">
                        <Switch
                          checked={c.isActive}
                          onCheckedChange={(v) =>
                            toggleCatMutation.mutate({ id: c.id, isActive: v })
                          }
                        />
                        <div className="flex gap-1">
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7"
                            onClick={() => openCatEdit(c as CategoryRow)}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-red-500 hover:text-red-600"
                            onClick={() => setDeleteCatTarget(c as CategoryRow)}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="usage" className="space-y-4 pt-3">
            <SaleUsageReport />
          </TabsContent>

          <TabsContent value="coupons" className="space-y-4 pt-3">
            <CouponsManager />
          </TabsContent>
        </Tabs>
      </div>

      {/* نافذة إضافة/تعديل صنف */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editing ? t("storeEditProduct") : t("storeAddProduct")}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            {/* صورة الصنف */}
            <div
              className="relative aspect-video rounded-xl border-2 border-dashed border-sky-200 bg-sky-50/50 flex items-center justify-center cursor-pointer overflow-hidden hover:border-sky-400 transition-colors"
              onClick={() => fileRef.current?.click()}
            >
              {form.imageUrl ? (
                <img src={form.imageUrl} alt="" className="w-full h-full object-contain" />
              ) : (
                <div className="flex flex-col items-center gap-1.5 text-sky-400">
                  <ImagePlus className="w-8 h-8" />
                  <span className="text-xs">{t("storePickImage")}</span>
                </div>
              )}
              {uploading && (
                <div className="absolute inset-0 bg-white/70 flex items-center justify-center">
                  <Loader2 className="w-6 h-6 animate-spin text-sky-500" />
                </div>
              )}
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleImagePick(f);
                e.target.value = "";
              }}
            />
            <div className="space-y-1.5">
              <Label>{t("storeProductName")} *</Label>
              <Input
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder={t("storeProductNamePh")}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <Label>{t("storePrice")} *</Label>
                <Input
                  type="number"
                  min="0"
                  step="0.001"
                  dir="ltr"
                  value={form.price}
                  onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
                  placeholder="0.000"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-rose-600">{t("storeSalePrice")}</Label>
                <Input
                  type="number"
                  min="0"
                  step="0.001"
                  dir="ltr"
                  value={form.salePrice}
                  onChange={(e) => setForm((f) => ({ ...f, salePrice: e.target.value }))}
                  placeholder={t("storeSalePricePh")}
                />
              </div>
            </div>
            {form.salePrice.trim() &&
              Number(form.salePrice) > 0 &&
              Number(form.price) > Number(form.salePrice) && (
                <p className="text-xs text-rose-600 font-medium">
                  {t("storeDiscountPreview").replace(
                    "{percent}",
                    String(Math.round((1 - Number(form.salePrice) / Number(form.price)) * 100))
                  )}
                </p>
              )}
            {form.salePrice.trim() && Number(form.salePrice) > 0 && (
              <div className="space-y-1.5">
                <Label className="text-rose-600">{t("storeSaleEndsAt")}</Label>
                <Input
                  type="datetime-local"
                  dir="ltr"
                  value={form.saleEndsAt}
                  onChange={(e) => setForm((f) => ({ ...f, saleEndsAt: e.target.value }))}
                />
                <p className="text-[11px] text-muted-foreground">{t("storeSaleEndsAtHint")}</p>
              </div>
            )}
            {(() => {
              const saleActive = form.salePrice.trim() !== "" && Number(form.salePrice) > 0;
              return (
                <>
                  <div className={`space-y-1.5 ${saleActive ? "" : "opacity-50"}`}>
                    <Label className={saleActive ? "text-rose-600" : "text-muted-foreground"}>
                      {t("storeSaleQuantity")}
                    </Label>
                    <Input
                      type="number"
                      min="0"
                      dir="ltr"
                      disabled={!saleActive}
                      value={form.saleQuantity}
                      onChange={(e) => setForm((f) => ({ ...f, saleQuantity: e.target.value }))}
                      placeholder={t("storeStockUnlimitedPh")}
                    />
                    <p className="text-[11px] text-muted-foreground">
                      {saleActive ? t("storeSaleQuantityHint") : t("storeSaleFieldsDisabledHint")}
                    </p>
                  </div>
                  <div
                    className={`flex items-start justify-between gap-3 rounded-lg border p-3 ${
                      saleActive
                        ? "border-rose-200 bg-rose-50/50"
                        : "border-border bg-muted/30 opacity-50"
                    }`}
                  >
                    <div className="space-y-0.5">
                      <Label className={saleActive ? "text-rose-600" : "text-muted-foreground"}>
                        {t("storeSaleOncePerDay")}
                      </Label>
                      <p className="text-[11px] text-muted-foreground leading-relaxed">
                        {saleActive ? t("storeSaleOncePerDayHint") : t("storeSaleFieldsDisabledHint")}
                      </p>
                    </div>
                    <Switch
                      disabled={!saleActive}
                      checked={form.saleOncePerDay}
                      onCheckedChange={(v) => setForm((f) => ({ ...f, saleOncePerDay: v }))}
                    />
                  </div>
                </>
              );
            })()}
            <div className="space-y-1.5">
              <Label>{t("storeMaxPerOrder")}</Label>
              <Input
                type="number"
                min="1"
                dir="ltr"
                value={form.maxPerOrder}
                onChange={(e) => setForm((f) => ({ ...f, maxPerOrder: e.target.value }))}
                placeholder={t("storeStockUnlimitedPh")}
              />
              <p className="text-[11px] text-muted-foreground">{t("storeMaxPerOrderHint")}</p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <Label>{t("storeStockQuantity")}</Label>
                <Input
                  type="number"
                  min="0"
                  dir="ltr"
                  value={form.stockQuantity}
                  onChange={(e) => setForm((f) => ({ ...f, stockQuantity: e.target.value }))}
                  placeholder={t("storeStockUnlimitedPh")}
                />
              </div>
              <div className="space-y-1.5">
                <Label>{t("storeOutOfStockBehavior")}</Label>
                <Select
                  value={form.outOfStockBehavior}
                  onValueChange={(v) =>
                    setForm((f) => ({ ...f, outOfStockBehavior: v as "badge" | "hide" }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="badge">{t("storeOobBadge")}</SelectItem>
                    <SelectItem value="hide">{t("storeOobHide")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <p className="text-[11px] text-muted-foreground -mt-1">{t("storeStockHint")}</p>
            <div className="space-y-1.5">
              <Label className="flex items-center gap-1.5">
                <Barcode className="w-4 h-4 text-muted-foreground" />
                {t("storeBarcode")}
              </Label>
              <Input
                dir="ltr"
                value={form.barcode}
                onChange={(e) => setForm((f) => ({ ...f, barcode: e.target.value }))}
                placeholder={t("storeBarcodePh")}
                maxLength={64}
              />
            </div>
            {/* محرر شرائح التسعير حسب الكمية */}
            <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/50 p-3">
              <div className="flex items-center justify-between">
                <Label className="flex items-center gap-1.5 text-amber-800">
                  <Layers className="w-4 h-4" />
                  {t("storeTierPrices")}
                </Label>
                {form.tiers.length < 3 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 gap-1 text-xs border-amber-300 text-amber-700 hover:bg-amber-100"
                    onClick={() =>
                      setForm((f) => ({
                        ...f,
                        tiers: [...f.tiers, { minQty: "", maxQty: "", price: "" }],
                      }))
                    }
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {t("storeTierAdd")}
                  </Button>
                )}
              </div>
              {form.tiers.length === 0 ? (
                <p className="text-[11px] text-muted-foreground">{t("storeTierHint")}</p>
              ) : (
                <div className="space-y-2">
                  <div className="grid grid-cols-[1fr_1fr_1fr_28px] gap-1.5 text-[10px] text-muted-foreground px-0.5">
                    <span>{t("storeTierFrom")}</span>
                    <span>{t("storeTierTo")}</span>
                    <span>{t("storeTierPrice")}</span>
                    <span />
                  </div>
                  {form.tiers.map((tr, idx) => (
                    <div key={idx} className="grid grid-cols-[1fr_1fr_1fr_28px] gap-1.5 items-center">
                      <Input
                        type="number"
                        min="1"
                        dir="ltr"
                        className="h-8 text-xs"
                        value={tr.minQty}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            tiers: f.tiers.map((x, i) =>
                              i === idx ? { ...x, minQty: e.target.value } : x
                            ),
                          }))
                        }
                        placeholder="1"
                      />
                      <Input
                        type="number"
                        min="1"
                        dir="ltr"
                        className="h-8 text-xs"
                        value={tr.maxQty}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            tiers: f.tiers.map((x, i) =>
                              i === idx ? { ...x, maxQty: e.target.value } : x
                            ),
                          }))
                        }
                        placeholder={t("storeTierUnlimited")}
                      />
                      <Input
                        type="number"
                        min="0"
                        step="0.001"
                        dir="ltr"
                        className="h-8 text-xs"
                        value={tr.price}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            tiers: f.tiers.map((x, i) =>
                              i === idx ? { ...x, price: e.target.value } : x
                            ),
                          }))
                        }
                        placeholder="0.000"
                      />
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-red-500 hover:text-red-600"
                        onClick={() =>
                          setForm((f) => ({
                            ...f,
                            tiers: f.tiers.filter((_, i) => i !== idx),
                          }))
                        }
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  ))}
                  <p className="text-[10px] text-muted-foreground">{t("storeTierExample")}</p>
                </div>
              )}
            </div>
            <div className="space-y-1.5">
              <Label>{t("storeCategory")}</Label>
              <Select
                value={form.categoryId}
                onValueChange={(v) => setForm((f) => ({ ...f, categoryId: v }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t("storeCategorySelectPh")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{t("storeNoCategory")}</SelectItem>
                  {categories?.map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {(!categories || categories.length === 0) && (
                <p className="text-[11px] text-muted-foreground">{t("storeNoCategoriesHint")}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label>{t("storeDescription")}</Label>
              <Textarea
                rows={2}
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                placeholder={t("storeDescriptionPh")}
              />
            </div>
            <div className="grid grid-cols-2 gap-2 items-end">
              <div className="space-y-1.5">
                <Label>{t("storeSortOrder")}</Label>
                <Input
                  type="number"
                  dir="ltr"
                  value={form.sortOrder}
                  onChange={(e) => setForm((f) => ({ ...f, sortOrder: e.target.value }))}
                />
              </div>
              <div className="flex items-center gap-2 pb-1.5">
                <Switch
                  checked={form.isActive}
                  onCheckedChange={(v) => setForm((f) => ({ ...f, isActive: v }))}
                />
                <span className="text-sm">{t("storeVisibleToCustomers")}</span>
              </div>
            </div>
            <Button className="w-full" onClick={handleSubmit} disabled={saving || uploading}>
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : t("saveChanges")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* تأكيد الحذف */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("storeDeleteConfirmTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("storeDeleteConfirmBody").replace("{name}", deleteTarget?.name ?? "")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-500 hover:bg-red-600"
              onClick={() => deleteTarget && deleteMutation.mutate({ id: deleteTarget.id })}
            >
              {deleteMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                t("delete")
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* نافذة إضافة/تعديل تصنيف */}
      <Dialog open={catDialogOpen} onOpenChange={setCatDialogOpen}>
        <DialogContent className="max-w-sm max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingCat ? t("storeEditCategory") : t("storeAddCategory")}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div
              className="relative aspect-square w-32 mx-auto rounded-2xl border-2 border-dashed border-sky-200 bg-sky-50/50 flex items-center justify-center cursor-pointer overflow-hidden hover:border-sky-400 transition-colors"
              onClick={() => catFileRef.current?.click()}
            >
              {catForm.imageUrl ? (
                <img src={catForm.imageUrl} alt="" className="w-full h-full object-cover" />
              ) : (
                <div className="flex flex-col items-center gap-1.5 text-sky-400">
                  <ImagePlus className="w-7 h-7" />
                  <span className="text-[10px]">{t("storePickImage")}</span>
                </div>
              )}
              {catUploading && (
                <div className="absolute inset-0 bg-white/70 flex items-center justify-center">
                  <Loader2 className="w-6 h-6 animate-spin text-sky-500" />
                </div>
              )}
            </div>
            <input
              ref={catFileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleCatImagePick(f);
                e.target.value = "";
              }}
            />
            <div className="space-y-1.5">
              <Label>{t("storeCategoryName")} *</Label>
              <Input
                value={catForm.name}
                onChange={(e) => setCatForm((f) => ({ ...f, name: e.target.value }))}
                placeholder={t("storeCategoryNamePh")}
              />
            </div>
            <div className="grid grid-cols-2 gap-2 items-end">
              <div className="space-y-1.5">
                <Label>{t("storeSortOrder")}</Label>
                <Input
                  type="number"
                  dir="ltr"
                  value={catForm.sortOrder}
                  onChange={(e) => setCatForm((f) => ({ ...f, sortOrder: e.target.value }))}
                />
              </div>
              <div className="flex items-center gap-2 pb-1.5">
                <Switch
                  checked={catForm.isActive}
                  onCheckedChange={(v) => setCatForm((f) => ({ ...f, isActive: v }))}
                />
                <span className="text-sm">{t("storeVisibleToCustomers")}</span>
              </div>
            </div>
            <Button className="w-full" onClick={handleCatSubmit} disabled={catSaving || catUploading}>
              {catSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : t("saveChanges")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* تأكيد حذف تصنيف */}
      <AlertDialog open={!!deleteCatTarget} onOpenChange={(o) => !o && setDeleteCatTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("storeDeleteCategoryTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("storeDeleteCategoryBody").replace("{name}", deleteCatTarget?.name ?? "")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-500 hover:bg-red-600"
              onClick={() => deleteCatTarget && deleteCatMutation.mutate({ id: deleteCatTarget.id })}
            >
              {deleteCatMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                t("delete")
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}

// ==================== تقرير استفادة العملاء من العروض ====================
function SaleUsageReport() {
  const { t, language } = useLanguage();
  const [page, setPage] = useState(1);
  const pageSize = 20;
  const { data, isLoading } = trpc.store.saleUsageReport.useQuery({ page, pageSize });
  const rows = data?.rows ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(Math.ceil(total / pageSize), 1);

  if (isLoading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="w-6 h-6 animate-spin text-sky-500" />
      </div>
    );
  }

  return (
    <Card className="border-0 shadow-sm">
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <BadgePercent className="w-4 h-4 text-rose-500" />
          {t("saleUsageReport")}
        </CardTitle>
        <p className="text-xs text-muted-foreground">{t("saleUsageReportDesc")}</p>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-center text-sm text-muted-foreground py-10">
            {t("saleUsageEmpty")}
          </p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("usageCustomer")}</TableHead>
                    <TableHead>{t("usagePhone")}</TableHead>
                    <TableHead>{t("usageProduct")}</TableHead>
                    <TableHead className="text-center">{t("usageQty")}</TableHead>
                    <TableHead className="text-center">{t("usageLineTotal")}</TableHead>
                    <TableHead className="text-center">{t("usageSaved")}</TableHead>
                    <TableHead className="text-center">{t("usageType")}</TableHead>
                    <TableHead className="text-center">{t("usageOrder")}</TableHead>
                    <TableHead>{t("usageDate")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-medium whitespace-nowrap">
                        {r.customerName ?? "—"}
                      </TableCell>
                      <TableCell dir="ltr" className="text-xs whitespace-nowrap">
                        {r.customerPhone ?? "—"}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">{r.productName}</TableCell>
                      <TableCell className="text-center">{r.qty}</TableCell>
                      <TableCell className="text-center whitespace-nowrap" dir="ltr">
                        {Number(r.lineTotal).toFixed(3)}
                      </TableCell>
                      <TableCell className="text-center whitespace-nowrap" dir="ltr">
                        <span className="text-emerald-600 font-semibold">
                          {Number(r.savedAmount).toFixed(3)}
                        </span>
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge
                          variant="outline"
                          className={
                            r.promoType === "tiers"
                              ? "text-[10px] border-amber-300 text-amber-700 bg-amber-50"
                              : "text-[10px] border-rose-300 text-rose-700 bg-rose-50"
                          }
                        >
                          {r.promoType === "tiers" ? t("usageTypeTiers") : t("usageTypeSale")}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center whitespace-nowrap" dir="ltr">
                        #{r.orderNumber}
                      </TableCell>
                      <TableCell className="text-xs whitespace-nowrap" dir="ltr">
                        {new Date(r.createdAt).toLocaleString(
                          language === "ar" ? "ar-BH" : "en-GB",
                          { dateStyle: "short", timeStyle: "short" }
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <div className="flex items-center justify-between pt-3">
              <p className="text-xs text-muted-foreground">
                {t("usageTotalCount")}: {total}
              </p>
              {totalPages > 1 && (
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-7 w-7"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                  >
                    <ChevronRight className="w-4 h-4 rtl:hidden" />
                    <ChevronLeft className="w-4 h-4 ltr:hidden" />
                  </Button>
                  <span className="text-xs font-medium tabular-nums">
                    {page} / {totalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-7 w-7"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    <ChevronLeft className="w-4 h-4 rtl:hidden" />
                    <ChevronRight className="w-4 h-4 ltr:hidden" />
                  </Button>
                </div>
              )}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

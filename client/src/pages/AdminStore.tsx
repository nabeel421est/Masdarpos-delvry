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
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useLanguage } from "@/contexts/LanguageContext";
import { trpc } from "@/lib/trpc";
import {
  ImagePlus,
  Loader2,
  Package,
  Pencil,
  Plus,
  ShoppingBag,
  Trash2,
} from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

type ProductRow = {
  id: number;
  name: string;
  description: string | null;
  price: string;
  imageUrl: string | null;
  category: string | null;
  sortOrder: number;
  isActive: boolean;
};

const emptyForm = {
  name: "",
  description: "",
  price: "",
  imageUrl: "",
  category: "",
  sortOrder: "0",
  isActive: true,
};

export default function AdminStore() {
  const { t } = useLanguage();
  const utils = trpc.useUtils();
  const { data: products, isLoading } = trpc.store.listAll.useQuery();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<ProductRow | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [uploading, setUploading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ProductRow | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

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

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setDialogOpen(true);
  };

  const openEdit = (p: ProductRow) => {
    setEditing(p);
    setForm({
      name: p.name,
      description: p.description ?? "",
      price: String(Number(p.price)),
      imageUrl: p.imageUrl ?? "",
      category: p.category ?? "",
      sortOrder: String(p.sortOrder),
      isActive: p.isActive,
    });
    setDialogOpen(true);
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
    const payload = {
      name: form.name.trim(),
      description: form.description.trim() || null,
      price,
      imageUrl: form.imageUrl || null,
      category: form.category.trim() || null,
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
                      className="w-full h-full object-cover"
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
                  {p.category && (
                    <Badge className="absolute bottom-2 start-2 bg-white/90 text-sky-700 hover:bg-white/90 text-[10px]">
                      {p.category}
                    </Badge>
                  )}
                </div>
                <CardContent className="p-2.5 space-y-1.5">
                  <p className="text-sm font-semibold leading-tight line-clamp-1">{p.name}</p>
                  <p className="text-sky-600 font-bold text-sm" dir="ltr">
                    {Number(p.price).toFixed(3)} {t("currencyBHD")}
                  </p>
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
                <img src={form.imageUrl} alt="" className="w-full h-full object-cover" />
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
                <Label>{t("storeCategory")}</Label>
                <Input
                  value={form.category}
                  onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                  placeholder={t("storeCategoryPh")}
                />
              </div>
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
    </AdminLayout>
  );
}

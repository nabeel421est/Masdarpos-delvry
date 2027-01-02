// صفحة إدارة المتجر الإلكتروني — إدارة أصناف المتجر (صورة، اسم، سعر، تصنيف) المعروضة في بوابة العملاء
import AdminLayout from "@/components/AdminLayout";
import BarcodeCameraScanner from "@/components/BarcodeCameraScanner";
import { DataTableToolbar } from "@/components/DataTableToolbar";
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
import { compressImageFile } from "@/lib/imageCompression";
import { trpc } from "@/lib/trpc";
import {
  Barcode,
  BadgePercent,
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  FolderTree,
  Hash,
  ImagePlus,
  Layers,
  Languages,
  Loader2,
  Package,
  Pencil,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  Tag,
  Trash2,
  Warehouse,
} from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useLocation } from "wouter";

type ProductType = "standard" | "bundle" | "manufactured" | "digital" | "service";

type ProductRow = {
  id: number;
  name: string;
  nameEn: string | null;
  productCode: string | null;
  productType: ProductType;
  taxCategory: "vat" | "excise" | "exempt";
  taxType: "inclusive" | "exclusive" | "exempt";
  rawMaterialWarehouse: string | null;
  description: string | null;
  descriptionEn: string | null;
  price: string;
  salePrice: string | null;
  saleUnitLabel: string | null;
  saleEndsAt: Date | null;
  saleQuantity: number | null;
  saleSoldCount: number;
  saleOncePerDay: boolean;
	  maxPerOrder: number | null;
	  stockQuantity: number | null;
	  allowDeferredSale: boolean;
	  reorderPoint: number | null;
  expiryDate: string | null;
  stockAlertEnabled: boolean;
  outOfStockBehavior: "badge" | "hide";
  costPrice: string | null;
  unitLabel: string | null;
  purchaseUnitLabel: string | null;
  reorderQuantity: number | null;
  unitConversions: string | null;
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
type UnitConversionForm = { barcode: string; label: string; labelEn: string; factor: string; price: string; cost: string };
type SupplierForm = { supplierName: string; phone: string; supplierCode: string; notes: string; isPrimary: boolean };
type CompositeItemForm = { componentProductId: string; unitLabel: string; quantity: string; unitCost: string };

const usesRawMaterials = (productType: ProductType) => productType === "bundle" || productType === "manufactured";

const emptyForm = {
  name: "",
  nameEn: "",
  productCode: "",
  productType: "standard" as ProductType,
  taxCategory: "vat" as "vat" | "excise" | "exempt",
  taxType: "inclusive" as "inclusive" | "exclusive" | "exempt",
  rawMaterialWarehouse: "main",
  description: "",
  descriptionEn: "",
  price: "",
  salePrice: "",
  saleUnitLabel: "",
  saleEndsAt: "",
  saleQuantity: "",
  saleOncePerDay: false,
	  maxPerOrder: "",
	  stockQuantity: "",
	  allowDeferredSale: true,
	  reorderPoint: "",
  expiryDate: "",
  stockAlertEnabled: false,
  outOfStockBehavior: "badge" as "badge" | "hide",
  costPrice: "",
  unitLabel: "",
  purchaseUnitLabel: "",
  reorderQuantity: "",
  unitConversions: [] as UnitConversionForm[],
  barcode: "",
  tiers: [] as TierForm[],
  suppliers: [] as SupplierForm[],
  compositeItems: [] as CompositeItemForm[],
  imageUrl: "",
  categoryId: "none",
  sortOrder: "0",
  isActive: false,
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

function buildPageList(current: number, total: number): Array<number | "ellipsis"> {
  if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1);
  if (current <= 4) return [1, 2, 3, 4, 5, "ellipsis", total];
  if (current >= total - 3) return [1, "ellipsis", total - 4, total - 3, total - 2, total - 1, total];
  return [1, "ellipsis", current - 1, current, current + 1, "ellipsis", total];
}

export default function AdminStore() {
  const { t, language } = useLanguage();
  const [location] = useLocation();
  const utils = trpc.useUtils();
  const { data: products, isLoading } = trpc.store.listAll.useQuery();
  const { data: categories } = trpc.store.listAllCategories.useQuery();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<ProductRow | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [compositeSearch, setCompositeSearch] = useState("");
  const [compositeScannerOpen, setCompositeScannerOpen] = useState(false);
  const [compositeCostManuallyEdited, setCompositeCostManuallyEdited] = useState(false);
  const [wizardStep, setWizardStep] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [imageUploadStage, setImageUploadStage] = useState<"compressing" | "uploading" | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ProductRow | null>(null);
  const [productSearch, setProductSearch] = useState("");
  const [productCategoryFilter, setProductCategoryFilter] = useState("all");
  const [productTypeFilter, setProductTypeFilter] = useState<"all" | ProductType>("all");
  const [productStatusFilter, setProductStatusFilter] = useState<"all" | "active" | "hidden">("all");
  const [productPage, setProductPage] = useState(1);
  const [bulkTranslationProgress, setBulkTranslationProgress] = useState<{ done: number; total: number } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const createShortcutHandled = useRef(false);
  const nameEditedRef = useRef(false);
  const nameEnEditedRef = useRef(false);
  const descriptionEditedRef = useRef(false);
  const descriptionEnEditedRef = useRef(false);
  const unitTranslationEditedRef = useRef<Record<number, boolean>>({});
  const unitTranslationEnEditedRef = useRef<Record<number, boolean>>({});
  const translationTimerRef = useRef<number | null>(null);
  const auxiliaryTranslationTimersRef = useRef<Record<string, number>>({});
  const translationRequestRef = useRef(0);
  const { data: supplierRows } = trpc.store.listProductSuppliers.useQuery(
    { productId: editing?.id ?? 1 },
    { enabled: Boolean(editing) }
  );
  const { data: savedSuppliers = [] } = trpc.store.listSavedSuppliers.useQuery();
  const { data: compositeItemRows } = trpc.store.listProductCompositeItems.useQuery(
    { productId: editing?.id ?? 1 },
    { enabled: Boolean(editing && usesRawMaterials(editing.productType)) }
  );

  useEffect(() => {
    if (!editing || !supplierRows?.every((supplier) => supplier.productId === editing.id)) return;
    setForm((current) => ({
      ...current,
      suppliers: supplierRows.map((supplier) => ({
        supplierName: supplier.supplierName,
        phone: supplier.phone ?? "",
        supplierCode: supplier.supplierCode ?? "",
        notes: supplier.notes ?? "",
        isPrimary: supplier.isPrimary,
      })),
    }));
  }, [editing, supplierRows]);

  useEffect(() => {
    if (!editing || !usesRawMaterials(editing.productType) || !compositeItemRows?.every((item) => item.productId === editing.id)) return;
    setForm((current) => ({
      ...current,
      compositeItems: compositeItemRows.map((item) => ({
        componentProductId: String(item.componentProductId),
        unitLabel: item.unitLabel ?? item.componentUnitLabel ?? "",
        quantity: String(Number(item.quantity)),
        unitCost: String(Number(item.unitCost)),
      })),
    }));
  }, [compositeItemRows, editing]);

  // حالة إدارة التصنيفات
  const [catDialogOpen, setCatDialogOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<CategoryRow | null>(null);
  const [catForm, setCatForm] = useState(emptyCatForm);
  const [catUploading, setCatUploading] = useState(false);
  const [catImageUploadStage, setCatImageUploadStage] = useState<"compressing" | "uploading" | null>(null);
  const [deleteCatTarget, setDeleteCatTarget] = useState<CategoryRow | null>(null);
  const catFileRef = useRef<HTMLInputElement>(null);

  const uploadMutation = trpc.store.uploadImage.useMutation();
  const translateProductNameMutation = trpc.store.translateProductName.useMutation();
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
  const bulkTranslateMutation = trpc.store.translateMissingProductNames.useMutation();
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
    nameEditedRef.current = false;
    nameEnEditedRef.current = false;
    descriptionEditedRef.current = false;
    descriptionEnEditedRef.current = false;
    unitTranslationEditedRef.current = {};
    unitTranslationEnEditedRef.current = {};
    translationRequestRef.current += 1;
    setCompositeSearch("");
    setCompositeScannerOpen(false);
    setCompositeCostManuallyEdited(false);
    setWizardStep(0);
    setDialogOpen(true);
  };

  useEffect(() => {
    const shouldOpenCreate = new URLSearchParams(window.location.search).get("create") === "1";
    if (shouldOpenCreate && !createShortcutHandled.current) {
      createShortcutHandled.current = true;
      openCreate();
    }
    if (!shouldOpenCreate) createShortcutHandled.current = false;
  }, [location]);

  const openEdit = (p: ProductRow) => {
    setEditing(p);
    nameEditedRef.current = false;
    nameEnEditedRef.current = false;
    descriptionEditedRef.current = false;
    descriptionEnEditedRef.current = false;
    unitTranslationEditedRef.current = {};
    unitTranslationEnEditedRef.current = {};
    translationRequestRef.current += 1;
    setCompositeSearch("");
    setCompositeScannerOpen(false);
    setCompositeCostManuallyEdited(false);
    setWizardStep(0);
    let tiers: TierForm[] = [];
    let unitConversions: UnitConversionForm[] = [];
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
    if (p.unitConversions) {
      try {
        const parsed = JSON.parse(p.unitConversions) as { barcode?: string; label: string; labelEn?: string | null; factor: number; price?: number | null; cost?: number | null }[];
        unitConversions = Array.isArray(parsed)
          ? parsed
            .filter((conversion) => typeof conversion?.label === "string" && Number.isFinite(conversion?.factor) && conversion.factor > 0)
            .map((conversion) => ({ barcode: conversion.barcode ?? "", label: conversion.label, labelEn: conversion.labelEn ?? "", factor: String(conversion.factor), price: conversion.price == null ? "" : String(conversion.price), cost: conversion.cost == null ? "" : String(conversion.cost) }))
          : [];
      } catch {
        unitConversions = [];
      }
    }
    setForm({
      name: p.name,
      nameEn: p.nameEn ?? "",
      productCode: p.productCode ?? "",
      productType: p.productType ?? "standard",
      taxCategory: p.taxCategory ?? "vat",
      taxType: p.taxType ?? "inclusive",
      rawMaterialWarehouse: p.rawMaterialWarehouse ?? "main",
      description: p.description ?? "",
      descriptionEn: p.descriptionEn ?? "",
      price: String(Number(p.price)),
      salePrice: p.salePrice != null ? String(Number(p.salePrice)) : "",
      saleUnitLabel: p.saleUnitLabel ?? p.unitLabel ?? "",
      saleEndsAt: p.saleEndsAt ? toLocalInputValue(new Date(p.saleEndsAt)) : "",
      saleQuantity: p.saleQuantity != null ? String(p.saleQuantity) : "",
      saleOncePerDay: p.saleOncePerDay ?? false,
	      maxPerOrder: p.maxPerOrder != null ? String(p.maxPerOrder) : "",
	      stockQuantity: p.stockQuantity != null ? String(p.stockQuantity) : "",
	      allowDeferredSale: p.allowDeferredSale ?? true,
	      reorderPoint: p.reorderPoint != null ? String(p.reorderPoint) : "",
      expiryDate: p.expiryDate ?? "",
      stockAlertEnabled: p.stockAlertEnabled ?? false,
      outOfStockBehavior: p.outOfStockBehavior ?? "badge",
      costPrice: p.costPrice != null ? String(Number(p.costPrice)) : "",
      unitLabel: p.unitLabel ?? "",
      purchaseUnitLabel: p.purchaseUnitLabel ?? "",
      reorderQuantity: p.reorderQuantity != null ? String(p.reorderQuantity) : "",
      unitConversions,
      barcode: p.barcode ?? "",
      tiers,
      suppliers: [],
      compositeItems: [],
      imageUrl: p.imageUrl ?? "",
      categoryId: p.categoryId != null ? String(p.categoryId) : "none",
      sortOrder: String(p.sortOrder),
      isActive: p.isActive,
    });
    setDialogOpen(true);
  };

  const scheduleNameTranslation = (sourceLanguage: "ar" | "en", text: string) => {
    if (translationTimerRef.current !== null) window.clearTimeout(translationTimerRef.current);
    const trimmed = text.trim();
    const looksArabic = /[\u0600-\u06ff]/.test(trimmed);
    const looksEnglish = /[A-Za-z]/.test(trimmed);
    if (!trimmed || (sourceLanguage === "ar" ? !looksArabic : !looksEnglish)) return;
    const requestId = ++translationRequestRef.current;
    translationTimerRef.current = window.setTimeout(() => {
      translateProductNameMutation.mutate(
        { text: trimmed, sourceLanguage, targetLanguage: sourceLanguage === "ar" ? "en" : "ar" },
        {
          onSuccess: ({ translation }) => {
            if (requestId !== translationRequestRef.current) return;
            setForm((current) => {
              if (sourceLanguage === "ar") {
                if (nameEnEditedRef.current || current.name.trim() !== trimmed) return current;
                return { ...current, nameEn: translation };
              }
              if (nameEditedRef.current || current.nameEn.trim() !== trimmed) return current;
              return { ...current, name: translation };
            });
          },
          onError: () => toast.error(language === "ar" ? "تعذر ترجمة اسم الصنف، تحقق من الاتصال ثم حاول مرة أخرى." : "Product name translation failed. Check the connection and try again."),
        },
      );
    }, 350);
  };

  const scheduleAuxiliaryTranslation = (
    key: string,
    sourceLanguage: "ar" | "en",
    text: string,
    applyTranslation: (translation: string, sourceText: string) => void,
  ) => {
    const previousTimer = auxiliaryTranslationTimersRef.current[key];
    if (previousTimer !== undefined) window.clearTimeout(previousTimer);
    const trimmed = text.trim();
    const looksArabic = /[\u0600-\u06ff]/.test(trimmed);
    const looksEnglish = /[A-Za-z]/.test(trimmed);
    if (!trimmed || (sourceLanguage === "ar" ? !looksArabic : !looksEnglish)) return;
    const requestId = ++translationRequestRef.current;
    auxiliaryTranslationTimersRef.current[key] = window.setTimeout(() => {
      translateProductNameMutation.mutate(
        { text: trimmed, sourceLanguage, targetLanguage: sourceLanguage === "ar" ? "en" : "ar" },
        {
          onSuccess: ({ translation }) => {
            if (requestId === translationRequestRef.current) applyTranslation(translation, trimmed);
          },
          onError: () => toast.error(language === "ar" ? "تعذرت الترجمة، تحقق من الاتصال ثم حاول مرة أخرى." : "Translation failed. Check the connection and try again."),
        },
      );
    }, 350);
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
    setCatImageUploadStage("compressing");
    try {
      const compressed = await compressImageFile(file);
      setCatImageUploadStage("uploading");
      const base64 = await readFileBase64(compressed.file);
      const { url } = await uploadCatMutation.mutateAsync({
        base64,
        mimeType: compressed.mimeType,
      });
      setCatForm((f) => ({ ...f, imageUrl: url }));
      if (compressed.wasCompressed) toast.success(t("storeImageCompressed"));
      toast.success(t("storeImageUploaded"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setCatUploading(false);
      setCatImageUploadStage(null);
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
    setImageUploadStage("compressing");
    try {
      const compressed = await compressImageFile(file);
      setImageUploadStage("uploading");
      const base64 = await readFileBase64(compressed.file);
      const { url } = await uploadMutation.mutateAsync({
        base64,
        mimeType: compressed.mimeType,
      });
      setForm((f) => ({ ...f, imageUrl: url }));
      if (compressed.wasCompressed) toast.success(t("storeImageCompressed"));
      toast.success(t("storeImageUploaded"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setUploading(false);
      setImageUploadStage(null);
    }
  };

  const addCompositeItem = () => {
    setForm((current) => ({
      ...current,
      compositeItems: [...current.compositeItems, { componentProductId: "", unitLabel: "", quantity: "1", unitCost: "" }],
    }));
  };

  const updateCompositeItem = (index: number, changes: Partial<CompositeItemForm>) => {
    setForm((current) => ({
      ...current,
      compositeItems: current.compositeItems.map((item, itemIndex) => itemIndex === index ? { ...item, ...changes } : item),
    }));
  };

  const removeCompositeItem = (index: number) => {
    setForm((current) => ({ ...current, compositeItems: current.compositeItems.filter((_, itemIndex) => itemIndex !== index) }));
  };

  const validateWizardStep = (step: number) => {
    const price = Number(form.price);
    if (step === 0 && !form.name.trim()) {
      toast.error(t("storeNameRequired"));
      return false;
    }
    if (step === 0 && usesRawMaterials(form.productType)) {
      if (!form.rawMaterialWarehouse) {
        toast.error(t("storeRawMaterialWarehouseRequired"));
        return false;
      }
      if (form.compositeItems.length === 0) {
        toast.error(t(form.productType === "manufactured" ? "storeManufacturedItemsRequired" : "storeCompositeItemsRequired"));
        return false;
      }
      const componentIds = form.compositeItems.map((item) => item.componentProductId).filter(Boolean);
      const hasInvalidItem = form.compositeItems.some((item) =>
        !item.quantity.trim() || Number(item.quantity) <= 0 || !item.unitCost.trim() || Number(item.unitCost) < 0
      );
      if (componentIds.length !== form.compositeItems.length || hasInvalidItem) {
        toast.error(t(form.productType === "manufactured" ? "storeManufacturedInvalid" : "storeCompositeInvalid"));
        return false;
      }
      if (componentIds.length !== new Set(componentIds).size) {
        toast.error(t(form.productType === "manufactured" ? "storeManufacturedDuplicate" : "storeCompositeDuplicate"));
        return false;
      }
    }
    if (step === 1) {
      if (!form.price || isNaN(price) || price < 0) {
        toast.error(t("storePriceRequired"));
        return false;
      }
      if (form.costPrice.trim() && (isNaN(Number(form.costPrice)) || Number(form.costPrice) < 0)) {
        toast.error(t("storeCostPriceInvalid"));
        return false;
      }
      const tiers = form.tiers
        .filter((tier) => tier.minQty.trim() || tier.maxQty.trim() || tier.price.trim())
        .map((tier) => ({
          minQty: Number(tier.minQty),
          maxQty: tier.maxQty.trim() ? Number(tier.maxQty) : null,
          price: Number(tier.price),
        }));
      if (
        tiers.some(
          (tier) =>
            isNaN(tier.minQty) ||
            tier.minQty < 1 ||
            isNaN(tier.price) ||
            tier.price < 0 ||
            (tier.maxQty != null && (isNaN(tier.maxQty) || tier.maxQty < tier.minQty))
        )
      ) {
        toast.error(t("storeTierInvalid"));
        return false;
      }
      const sorted = [...tiers].sort((a, b) => a.minQty - b.minQty);
      if (sorted.some((tier, index) => index < sorted.length - 1 && (tier.maxQty == null || sorted[index + 1].minQty <= tier.maxQty))) {
        toast.error(t("storeTierOverlap"));
        return false;
      }
      const conversions = form.unitConversions
        .filter((conversion) => conversion.barcode.trim() || conversion.label.trim() || conversion.factor.trim())
        .map((conversion) => ({ barcode: conversion.barcode.trim(), label: conversion.label.trim(), factor: Number(conversion.factor), price: Number(conversion.price), cost: Number(conversion.cost) }));
      if (
        conversions.some((conversion) => !conversion.barcode || !conversion.label || !Number.isFinite(conversion.factor) || conversion.factor <= 0 || !Number.isFinite(conversion.price) || conversion.price < 0 || !Number.isFinite(conversion.cost) || conversion.cost < 0) ||
        (conversions.length > 0 && !form.unitLabel.trim())
      ) {
        toast.error(language === "ar" ? "أدخل باركود الوحدة واسمها ومعامل التحويل وسعر البيع وسعر الشراء المستقل." : "Enter the unit barcode, conversion factor, sale price, and purchase cost for every alternate unit.");
        return false;
      }
      const labels = conversions.map((conversion) => conversion.label.toLocaleLowerCase());
      const barcodes = conversions.map((conversion) => conversion.barcode.toLocaleLowerCase());
      if (new Set(labels).size !== labels.length || labels.includes(form.unitLabel.trim().toLocaleLowerCase())) {
        toast.error(language === "ar" ? "لا يمكن تكرار الوحدة الأساسية أو أي وحدة بديلة." : "Base and alternate unit labels must be unique.");
        return false;
      }
      if (new Set(barcodes).size !== barcodes.length || barcodes.includes(form.barcode.trim().toLocaleLowerCase())) {
        toast.error(language === "ar" ? "لا يمكن تكرار باركود الوحدة أو باركود الصنف الأساسي." : "Unit barcodes must be unique and cannot match the base product barcode.");
        return false;
      }
    }
    if (step === 2 && form.salePrice.trim()) {
      const salePrice = Number(form.salePrice);
      const saleUnit = form.saleUnitLabel.trim();
      const selectedUnitConversion = form.unitConversions.find((conversion) => conversion.label.trim() === saleUnit);
      const originalPrice = selectedUnitConversion?.price.trim() ? Number(selectedUnitConversion.price) : price;
      if (isNaN(salePrice) || salePrice < 0 || !saleUnit || !Number.isFinite(originalPrice) || salePrice >= originalPrice) {
        toast.error(t("storeSalePriceInvalid"));
        return false;
      }
      if (form.saleQuantity.trim() && (isNaN(Number(form.saleQuantity)) || Number(form.saleQuantity) < 0)) {
        toast.error(t("storeStockInvalid"));
        return false;
      }
    }
    if (step === 3) {
      if (form.stockQuantity.trim() && isNaN(Number(form.stockQuantity))) {
        toast.error(t("storeStockInvalid"));
        return false;
      }
      if (form.maxPerOrder.trim() && (isNaN(Number(form.maxPerOrder)) || Number(form.maxPerOrder) < 1)) {
        toast.error(t("storeStockInvalid"));
        return false;
      }
      if (form.reorderPoint.trim() && (isNaN(Number(form.reorderPoint)) || Number(form.reorderPoint) < 0)) {
        toast.error(t("storeReorderPointInvalid"));
        return false;
      }
      if (form.stockAlertEnabled && !form.reorderPoint.trim()) {
        toast.error(t("storeReorderPointInvalid"));
        return false;
      }
    }
    if (step === 4 && form.suppliers.some((supplier) => !supplier.supplierName.trim())) {
      toast.error(t("storeSupplierNameRequired"));
      return false;
    }
    return true;
  };

  const goToNextWizardStep = () => {
    if (validateWizardStep(wizardStep)) {
      setWizardStep((step) => Math.min(step + 1, 4));
    }
  };

  const translateMissingProductNames = async () => {
    const missingProducts = (products ?? []).filter((product) => !product.nameEn?.trim());
    if (missingProducts.length === 0) {
      toast.success(t("storeNoMissingTranslations"));
      return;
    }
    setBulkTranslationProgress({ done: 0, total: missingProducts.length });
    let updated = 0;
    try {
      for (let index = 0; index < missingProducts.length; index += 30) {
        const batch = missingProducts.slice(index, index + 30);
        const result = await bulkTranslateMutation.mutateAsync({ productIds: batch.map((product) => product.id) });
        updated += result.updated;
        setBulkTranslationProgress({ done: Math.min(index + batch.length, missingProducts.length), total: missingProducts.length });
      }
      await utils.store.listAll.invalidate();
      toast.success(t("storeTranslateMissingDone").replace("{count}", String(updated)));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : (language === "ar" ? "تعذر إكمال الترجمة الجماعية" : "Bulk translation could not be completed"));
    } finally {
      setBulkTranslationProgress(null);
    }
  };

  const handleSubmit = () => {
    const price = Number(form.price);
    if (!validateWizardStep(0)) return;
    if (!form.price || isNaN(price) || price < 0) {
      toast.error(t("storePriceRequired"));
      return;
    }
    const salePrice = form.salePrice.trim() ? Number(form.salePrice) : null;
    const saleUnit = form.saleUnitLabel.trim();
    const selectedUnitConversion = form.unitConversions.find((conversion) => conversion.label.trim() === saleUnit);
    const regularSaleUnitPrice = selectedUnitConversion?.price.trim() ? Number(selectedUnitConversion.price) : price;
    if (salePrice != null && (!saleUnit || isNaN(salePrice) || salePrice < 0 || salePrice >= regularSaleUnitPrice)) {
      toast.error(t("storeSalePriceInvalid"));
      return;
    }
    const stockQuantity = form.stockQuantity.trim() ? Number(form.stockQuantity) : null;
    if (stockQuantity != null && isNaN(stockQuantity)) {
      toast.error(t("storeStockInvalid"));
      return;
    }
    const costPrice = form.costPrice.trim() ? Number(form.costPrice) : null;
    if (costPrice != null && (isNaN(costPrice) || costPrice < 0)) {
      toast.error(t("storeCostPriceInvalid"));
      return;
    }
    const reorderPoint = form.reorderPoint.trim() ? Number(form.reorderPoint) : null;
    if (
      (reorderPoint != null && (isNaN(reorderPoint) || reorderPoint < 0)) ||
      (form.stockAlertEnabled && reorderPoint == null)
    ) {
      toast.error(t("storeReorderPointInvalid"));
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
    if (form.suppliers.some((supplier) => !supplier.supplierName.trim())) {
      toast.error(t("storeSupplierNameRequired"));
      return;
    }
    const cleanUnitConversions = form.unitConversions
      .filter((conversion) => conversion.barcode.trim() || conversion.label.trim() || conversion.factor.trim())
      .map((conversion) => ({ barcode: conversion.barcode.trim(), label: conversion.label.trim(), labelEn: conversion.labelEn.trim() || null, factor: Number(conversion.factor), price: Number(conversion.price), cost: Number(conversion.cost) }));
    if (
      cleanUnitConversions.some((conversion) => !conversion.barcode || !conversion.label || !Number.isFinite(conversion.factor) || conversion.factor <= 0 || !Number.isFinite(conversion.price) || conversion.price < 0 || !Number.isFinite(conversion.cost) || conversion.cost < 0) ||
      (cleanUnitConversions.length > 0 && !form.unitLabel.trim())
    ) {
      toast.error(language === "ar" ? "أدخل باركود الوحدة واسمها ومعامل التحويل وسعر البيع وسعر الشراء المستقل." : "Enter the unit barcode, conversion factor, sale price, and purchase cost for every alternate unit.");
      return;
    }
    const conversionLabels = cleanUnitConversions.map((conversion) => conversion.label.toLocaleLowerCase());
    const conversionBarcodes = cleanUnitConversions.map((conversion) => conversion.barcode.toLocaleLowerCase());
    if (new Set(conversionLabels).size !== conversionLabels.length || conversionLabels.includes(form.unitLabel.trim().toLocaleLowerCase())) {
      toast.error(language === "ar" ? "لا يمكن تكرار الوحدة الأساسية أو أي وحدة بديلة." : "Base and alternate unit labels must be unique.");
      return;
    }
    if (new Set(conversionBarcodes).size !== conversionBarcodes.length || conversionBarcodes.includes(form.barcode.trim().toLocaleLowerCase())) {
      toast.error(language === "ar" ? "لا يمكن تكرار باركود الوحدة أو باركود الصنف الأساسي." : "Unit barcodes must be unique and cannot match the base product barcode.");
      return;
    }
    const compositeItems = usesRawMaterials(form.productType)
      ? form.compositeItems.map((item) => ({
          componentProductId: Number(item.componentProductId),
          unitLabel: item.unitLabel.trim() || null,
          quantity: Number(item.quantity),
          unitCost: Number(item.unitCost),
        }))
      : [];
    const selectedCat =
      form.categoryId !== "none" ? categories?.find((c) => c.id === Number(form.categoryId)) : null;
    const payload = {
      name: form.name.trim(),
      nameEn: form.nameEn.trim() || null,
      productCode: form.productCode.trim() || null,
      productType: form.productType,
      taxCategory: form.taxCategory,
      taxType: form.taxType,
      rawMaterialWarehouse: usesRawMaterials(form.productType) ? form.rawMaterialWarehouse : null,
      description: form.description.trim() || null,
      descriptionEn: form.descriptionEn.trim() || null,
      price,
      salePrice,
      saleUnitLabel: salePrice != null ? saleUnit : null,
      saleEndsAt,
      saleQuantity,
      saleOncePerDay: form.saleOncePerDay,
      maxPerOrder,
      stockQuantity,
      allowDeferredSale: form.allowDeferredSale,
      reorderPoint,
      expiryDate: form.expiryDate || null,
      stockAlertEnabled: form.stockAlertEnabled,
      outOfStockBehavior: form.outOfStockBehavior,
      costPrice,
      unitLabel: form.unitLabel.trim() || null,
      purchaseUnitLabel: form.purchaseUnitLabel.trim() || null,
      reorderQuantity: form.reorderQuantity.trim() ? Number(form.reorderQuantity) : null,
      unitConversions: cleanUnitConversions.length > 0 ? cleanUnitConversions : null,
      barcode: form.barcode.trim() || null,
      tierPrices: sortedTiers.length > 0 ? sortedTiers : null,
      imageUrl: form.imageUrl || null,
      category: selectedCat?.name ?? null,
      categoryId: selectedCat?.id ?? null,
      sortOrder: Number(form.sortOrder) || 0,
      isActive: form.isActive,
      suppliers: form.suppliers.map((supplier, index) => ({
        supplierName: supplier.supplierName.trim(),
        phone: supplier.phone.trim() || null,
        supplierCode: supplier.supplierCode.trim() || null,
        notes: supplier.notes.trim() || null,
        isPrimary: index === 0,
      })),
      compositeItems,
    };
    if (editing) {
      updateMutation.mutate({ ...payload, id: editing.id });
    } else {
      createMutation.mutate(payload);
    }
  };

  const saving = createMutation.isPending || updateMutation.isPending;
  const catSaving = createCatMutation.isPending || updateCatMutation.isPending;
  const filteredProducts = useMemo(() => {
    const query = productSearch.trim().toLocaleLowerCase();
    return (products ?? []).filter((product) => {
      if (productCategoryFilter !== "all" && String(product.categoryId ?? "none") !== productCategoryFilter) return false;
      if (productTypeFilter !== "all" && product.productType !== productTypeFilter) return false;
      if (productStatusFilter === "active" && !product.isActive) return false;
      if (productStatusFilter === "hidden" && product.isActive) return false;
      if (!query) return true;
      return [product.name, product.nameEn, product.productCode, product.barcode, product.category, String(product.id)]
        .some((value) => value?.toLocaleLowerCase().includes(query));
    });
  }, [productCategoryFilter, productSearch, productStatusFilter, productTypeFilter, products]);
  const productPageSize = 10;
  const productTotalPages = Math.max(1, Math.ceil(filteredProducts.length / productPageSize));
  const currentProductPage = Math.min(productPage, productTotalPages);
  const paginatedProducts = filteredProducts.slice((currentProductPage - 1) * productPageSize, currentProductPage * productPageSize);

  useEffect(() => {
    setProductPage(1);
  }, [productCategoryFilter, productSearch, productStatusFilter, productTypeFilter]);

  const wizardSteps = [
    { title: t("storeWizardStepBasics"), hint: t("storeWizardBasicsHint"), icon: Package },
    { title: t("storeWizardStepPricing"), hint: t("storeWizardPricingHint"), icon: Layers },
    { title: t("storeWizardStepOffers"), hint: t("storeWizardOffersHint"), icon: Tag },
    { title: t("storeWizardStepStock"), hint: t("storeWizardStockHint"), icon: Warehouse },
    { title: t("storeWizardStepAdditional"), hint: t("storeWizardAdditionalHint"), icon: Barcode },
  ];
  const ActiveWizardIcon = wizardSteps[wizardStep].icon;
  const offerUnits = [form.unitLabel.trim(), ...form.unitConversions.map((conversion) => conversion.label.trim())].filter((unit, index, units) => unit && units.indexOf(unit) === index);
  const selectedOfferConversion = form.unitConversions.find((conversion) => conversion.label.trim() === form.saleUnitLabel.trim());
  const offerRegularPrice = selectedOfferConversion?.price.trim() ? Number(selectedOfferConversion.price) : Number(form.price);
  const hasSalePrice = Boolean(form.saleUnitLabel.trim()) && form.salePrice.trim() !== "" && Number(form.salePrice) > 0;
  const isManufacturedProduct = form.productType === "manufactured";
  const isMaterialsProduct = usesRawMaterials(form.productType);
  const compositeProductOptions = (products ?? []).filter((product) => product.id !== editing?.id);
  const compositeSearchQuery = compositeSearch.trim().toLocaleLowerCase();
  const compositeSearchResults = compositeSearchQuery
    ? compositeProductOptions.filter((product) => [
        product.name,
        product.nameEn,
        product.productCode,
        product.barcode,
        String(product.id),
      ].some((value) => value?.toLocaleLowerCase().includes(compositeSearchQuery))).slice(0, 8)
    : [];
  const addCompositeProductFromSearch = (product: (typeof compositeProductOptions)[number]) => {
    if (form.compositeItems.some((item) => item.componentProductId === String(product.id))) {
      toast.error(t("storeCompositeDuplicate"));
      return;
    }
    setForm((current) => ({
      ...current,
      compositeItems: [...current.compositeItems, {
        componentProductId: String(product.id),
        unitLabel: product.unitLabel ?? "",
        quantity: "1",
        unitCost: product.costPrice != null ? String(Number(product.costPrice)) : "",
      }],
    }));
    setCompositeSearch("");
  };
  const compositeItemsTotal = form.compositeItems.reduce((sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.unitCost) || 0), 0);
  const compositeSuggestedCost = compositeItemsTotal > 0 ? compositeItemsTotal.toFixed(3) : "";
  const getMaterialRemainingQuantity = (componentProductId: string) => {
    const component = compositeProductOptions.find((product) => product.id === Number(componentProductId));
    return component?.stockQuantity ?? null;
  };

  useEffect(() => {
    if (editing || !usesRawMaterials(form.productType) || compositeCostManuallyEdited || !compositeSuggestedCost) return;
    setForm((current) => current.costPrice === compositeSuggestedCost ? current : { ...current, costPrice: compositeSuggestedCost });
  }, [compositeCostManuallyEdited, compositeSuggestedCost, editing, form.productType]);

  const handleCompositeBarcodeDetected = (barcode: string) => {
    const normalizedBarcode = barcode.trim().toLocaleLowerCase();
    setCompositeSearch(barcode.trim());
    const matchedProduct = compositeProductOptions.find((product) => product.barcode?.trim().toLocaleLowerCase() === normalizedBarcode);
    if (matchedProduct) {
      addCompositeProductFromSearch(matchedProduct);
      toast.success(t("inventoryBarcodeMatched"));
    }
  };

  const productWizard = (
    <Dialog
      open={dialogOpen}
      onOpenChange={(open) => {
        setDialogOpen(open);
        if (!open) {
          setWizardStep(0);
          setCompositeSearch("");
          setCompositeScannerOpen(false);
          setCompositeCostManuallyEdited(false);
        }
      }}
    >
      <DialogContent
        dir={language === "ar" ? "rtl" : "ltr"}
        className="w-[calc(100vw-2rem)] max-w-6xl max-h-[92vh] overflow-y-auto gap-0 border-0 bg-transparent p-0 shadow-2xl sm:max-w-6xl"
      >
        <div className="overflow-hidden rounded-3xl border border-sky-100 bg-white text-foreground">
          <DialogHeader className="border-b border-sky-100 bg-gradient-to-l from-sky-600 via-blue-600 to-indigo-600 px-5 py-4 text-white sm:px-7">
            <div className="flex items-center justify-between gap-4 text-start">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 shadow-inner ring-1 ring-white/25">
                  <Package className="h-5 w-5" />
                </div>
                <div>
                  <DialogTitle className="text-lg font-bold text-white">
                    {editing ? t("storeEditProduct") : t("storeWizardTitle")}
                  </DialogTitle>
                  <p className="mt-0.5 text-xs text-sky-100">
                    {editing ? form.name : t("storeAdminSubtitle")}
                  </p>
                </div>
              </div>
              <Badge className="border border-white/25 bg-white/15 px-2.5 py-1 text-xs font-semibold text-white hover:bg-white/15" dir="ltr">
                {wizardStep + 1}/5
              </Badge>
            </div>
          </DialogHeader>

          <div className="grid min-h-[590px] lg:grid-cols-[245px_minmax(0,1fr)]">
            <aside className="border-b border-sky-100 bg-gradient-to-b from-sky-50 via-white to-indigo-50/70 p-4 lg:border-b-0 lg:border-e lg:p-5">
              <div className="mb-4 px-1">
                <p className="text-sm font-bold text-sky-950">{t("storeWizardTitle")}</p>
                <p className="mt-1 text-[11px] leading-relaxed text-sky-700/75">
                  {language === "ar" ? "أكمل البيانات خطوة بخطوة" : "Complete the details step by step"}
                </p>
              </div>
              <nav aria-label={t("storeWizardTitle")} className="relative space-y-1">
                {wizardSteps.map((step, index) => {
                  const StepIcon = step.icon;
                  const active = index === wizardStep;
                  const complete = index < wizardStep;
                  return (
                    <button
                      key={step.title}
                      type="button"
                      aria-current={active ? "step" : undefined}
                      disabled={index > wizardStep}
                      onClick={() => index <= wizardStep && setWizardStep(index)}
                      className={`group relative flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-start transition-all duration-200 ${
                        active
                          ? "bg-white text-sky-900 shadow-sm ring-1 ring-sky-200"
                          : complete
                            ? "text-emerald-800 hover:bg-emerald-50"
                            : "cursor-not-allowed text-slate-400"
                      }`}
                    >
                      {index < wizardSteps.length - 1 && (
                        <span
                          className={`absolute top-10 h-7 w-0.5 ${language === "ar" ? "right-[1.9rem]" : "left-[1.9rem]"} ${
                            complete ? "bg-emerald-400" : "bg-sky-100"
                          }`}
                        />
                      )}
                      <span
                        className={`relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                          active
                            ? "border-sky-500 bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-md shadow-sky-200"
                            : complete
                              ? "border-emerald-400 bg-emerald-500 text-white"
                              : "border-sky-200 bg-white text-sky-300"
                        }`}
                      >
                        {complete ? <Check className="h-4 w-4" /> : <StepIcon className="h-4 w-4" />}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-xs font-bold leading-tight">{step.title}</span>
                        <span className={`mt-0.5 block text-[10px] ${active ? "text-sky-600" : "text-muted-foreground"}`}>
                          {language === "ar" ? `الخطوة ${index + 1}` : `Step ${index + 1}`}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </nav>
            </aside>

            <section className="flex min-w-0 flex-col">
              <div className="border-b border-slate-100 px-5 py-4 sm:px-7">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
                    <ActiveWizardIcon className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">{wizardSteps[wizardStep].title}</h3>
                    <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted-foreground">
                      {wizardSteps[wizardStep].hint}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex-1 px-5 py-5 sm:px-7 sm:py-6">
                {wizardStep === 0 && (
                  <div className="space-y-6">
                  <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_230px]">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5 sm:col-span-2">
                        <Label className="flex items-center gap-2">
                          {t("storeProductName")} *
                          {translateProductNameMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-600" aria-label={t("storeNameTranslationLoading")} />}
                        </Label>
                        <Input
                          value={form.name}
                          onChange={(event) => {
                            nameEditedRef.current = true;
                            // عند البدء بالكتابة في هذا الاتجاه يصبح الحقل المقابل هدف الترجمة.
                            nameEnEditedRef.current = false;
                            const value = event.target.value;
                            setForm((current) => ({ ...current, name: value }));
                            scheduleNameTranslation("ar", value);
                          }}
                          placeholder={t("storeProductNamePh")}
                          className="h-11"
                        />
                        <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
                          <Sparkles className="h-3 w-3 text-sky-500" />
                          {t("storeNameTranslationHint")}
                        </p>
                      </div>
                      <div className="space-y-1.5 sm:col-span-2">
                        <Label className="flex items-center gap-2">
                          <Languages className="h-4 w-4 text-indigo-500" />
                          {t("storeProductNameEn")}
                        </Label>
                        <Input
                          dir="ltr"
                          value={form.nameEn}
                          onChange={(event) => {
                            nameEnEditedRef.current = true;
                            nameEditedRef.current = false;
                            const value = event.target.value;
                            setForm((current) => ({ ...current, nameEn: value }));
                            scheduleNameTranslation("en", value);
                          }}
                          placeholder={t("storeProductNameEnPh")}
                          className="h-11"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label>{t("storeProductCode")}</Label>
                        <Input
                          dir="ltr"
                          value={form.productCode}
                          onChange={(event) => setForm((value) => ({ ...value, productCode: event.target.value }))}
                          placeholder={t("storeProductCodePh")}
                          maxLength={64}
                          className="h-11"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="flex items-center gap-1.5"><Barcode className="h-4 w-4 text-sky-600" />{t("storeBarcode")}</Label>
                        <Input
                          dir="ltr"
                          value={form.barcode}
                          onChange={(event) => setForm((value) => ({ ...value, barcode: event.target.value }))}
                          placeholder={t("storeBarcodePh")}
                          maxLength={64}
                          className="h-11"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label>{t("storeProductType")}</Label>
                        <Select value={form.productType} onValueChange={(value) => {
                          setCompositeCostManuallyEdited(usesRawMaterials(value as ProductType) && Boolean(form.costPrice.trim()));
                          setForm((current) => ({ ...current, productType: value as ProductType }));
                        }}>
                          <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="standard">{t("storeProductTypeStandard")}</SelectItem>
                            <SelectItem value="bundle">{t("storeProductTypeBundle")}</SelectItem>
                            <SelectItem value="manufactured">{t("storeProductTypeManufactured")}</SelectItem>
                            <SelectItem value="digital">{t("storeProductTypeDigital")}</SelectItem>
                            <SelectItem value="service">{t("storeProductTypeService")}</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label>{t("storeCategory")}</Label>
                        <Select value={form.categoryId} onValueChange={(value) => setForm((current) => ({ ...current, categoryId: value }))}>
                          <SelectTrigger className="h-11"><SelectValue placeholder={t("storeCategorySelectPh")} /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">{t("storeNoCategory")}</SelectItem>
                            {categories?.map((category) => <SelectItem key={category.id} value={String(category.id)}>{category.name}</SelectItem>)}
                          </SelectContent>
                        </Select>
                        {(!categories || categories.length === 0) && <p className="text-[11px] text-muted-foreground">{t("storeNoCategoriesHint")}</p>}
                      </div>
                      <div className="space-y-1.5">
                        <Label>{language === "ar" ? "الفئة الضريبية" : "Tax category"}</Label>
                        <Select value={form.taxCategory} onValueChange={(value) => setForm((current) => ({ ...current, taxCategory: value as typeof current.taxCategory }))}>
                          <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="vat">{language === "ar" ? "ضريبة القيمة المضافة" : "VAT"}</SelectItem>
                            <SelectItem value="excise">{language === "ar" ? "الضريبة الانتقائية" : "Excise tax"}</SelectItem>
                            <SelectItem value="exempt">{language === "ar" ? "معفى من الضريبة" : "Tax exempt"}</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label>{language === "ar" ? "نوع الضريبة" : "Tax treatment"}</Label>
                        <Select value={form.taxType} onValueChange={(value) => setForm((current) => ({ ...current, taxType: value as typeof current.taxType }))}>
                          <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="inclusive">{language === "ar" ? "شامل" : "Inclusive"}</SelectItem>
                            <SelectItem value="exclusive">{language === "ar" ? "باستثناء" : "Exclusive"}</SelectItem>
                            <SelectItem value="exempt">{language === "ar" ? "معفي" : "Exempt"}</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label>{t("storeDescription")}</Label>
                        <Textarea
                          rows={2}
                          value={form.description}
                          onChange={(event) => {
                            descriptionEditedRef.current = true;
                            descriptionEnEditedRef.current = false;
                            const value = event.target.value;
                            setForm((current) => ({ ...current, description: value }));
                            scheduleAuxiliaryTranslation("description", "ar", value, (translation, sourceText) => {
                              setForm((current) => current.description.trim() === sourceText && !descriptionEnEditedRef.current ? { ...current, descriptionEn: translation } : current);
                            });
                          }}
                          placeholder={t("storeDescriptionPh")}
                          className="min-h-11 resize-none"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label>{t("storeDescriptionEn")}</Label>
                        <Textarea
                          dir="ltr"
                          rows={2}
                          value={form.descriptionEn}
                          onChange={(event) => {
                            descriptionEnEditedRef.current = true;
                            descriptionEditedRef.current = false;
                            const value = event.target.value;
                            setForm((current) => ({ ...current, descriptionEn: value }));
                            scheduleAuxiliaryTranslation("description-en", "en", value, (translation, sourceText) => {
                              setForm((current) => current.descriptionEn.trim() === sourceText && !descriptionEditedRef.current ? { ...current, description: translation } : current);
                            });
                          }}
                          placeholder={t("storeDescriptionEnPh")}
                          className="min-h-11 resize-none"
                        />
                      </div>
                    </div>
                    <div
                      className="group relative aspect-square min-h-44 cursor-pointer overflow-hidden rounded-2xl border-2 border-dashed border-sky-200 bg-gradient-to-br from-sky-50 to-indigo-50 transition-colors hover:border-sky-400"
                      onClick={() => fileRef.current?.click()}
                    >
                      {form.imageUrl ? (
                        <img src={form.imageUrl} alt={form.name || t("storeProductName")} className="h-full w-full object-contain p-3" />
                      ) : (
                        <div className="flex h-full flex-col items-center justify-center gap-2 text-sky-500">
                          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white shadow-sm"><ImagePlus className="h-6 w-6" /></span>
                          <span className="text-xs font-semibold">{t("storePickImage")}</span>
                          <span className="text-[10px] text-sky-600/70">PNG · JPG · WebP</span>
                        </div>
                      )}
                      {uploading && <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-white/85 text-center"><Loader2 className="h-7 w-7 animate-spin text-sky-600" /><span className="text-xs font-bold text-sky-800">{t(imageUploadStage === "compressing" ? "storeImageCompressing" : "storeImageUploading")}</span></div>}
                    </div>
                    <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" capture="environment" className="hidden" onChange={(event) => { const image = event.target.files?.[0]; if (image) handleImagePick(image); event.target.value = ""; }} />
                  </div>
                  {isMaterialsProduct && (
                    <section data-testid="manufactured-materials-form" className="overflow-hidden rounded-3xl border border-indigo-200 bg-gradient-to-br from-indigo-50 via-white to-sky-50 shadow-sm">
                      <div className="flex flex-col gap-4 border-b border-indigo-100 bg-white/75 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex items-start gap-3">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-sky-600 text-white shadow-md shadow-indigo-200"><Warehouse className="h-5 w-5" /></span>
                          <div>
                            <h4 className="text-sm font-bold text-indigo-950">{t(isManufacturedProduct ? "storeManufacturedTitle" : "storeCompositeTitle")}</h4>
                            <p className="mt-0.5 max-w-xl text-xs leading-relaxed text-indigo-800/70">{t(isManufacturedProduct ? "storeManufacturedHint" : "storeCompositeHint")}</p>
                          </div>
                        </div>
                        <div className="w-full sm:w-64">
                          <Label className="mb-1.5 block text-xs text-indigo-950">{t("storeRawMaterialWarehouse")}</Label>
                          <Select value={form.rawMaterialWarehouse} onValueChange={(value) => setForm((current) => ({ ...current, rawMaterialWarehouse: value }))}>
                            <SelectTrigger className="h-10 border-indigo-200 bg-white"><SelectValue placeholder={t("storeRawMaterialWarehousePh")} /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="main">{t("storeRawMaterialWarehouseMain")}</SelectItem>
                              <SelectItem value="showroom-1">{t("storeRawMaterialWarehouseShowroom")}</SelectItem>
                              <SelectItem value="reserve">{t("storeRawMaterialWarehouseReserve")}</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                      <div className="border-b border-indigo-100 bg-indigo-50/35 px-4 py-4 sm:px-5">
                        <div className="flex flex-col gap-1.5">
                          <Label htmlFor="composite-product-search" className="text-sm font-bold text-indigo-950">{t(isManufacturedProduct ? "storeManufacturedSearchLabel" : "storeCompositeSearchLabel")}</Label>
                          <p className="text-xs leading-relaxed text-indigo-800/70">{t(isManufacturedProduct ? "storeManufacturedSearchHint" : "storeCompositeSearchHint")}</p>
                        </div>
                        <div className="relative mt-3">
                          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-indigo-500" />
                          <Input
                            id="composite-product-search"
                            value={compositeSearch}
                            onChange={(event) => setCompositeSearch(event.target.value)}
                            placeholder={t("storeCompositeSearchPh")}
                            autoComplete="off"
                            className="h-11 border-indigo-200 bg-white ps-10 pe-12 shadow-sm focus-visible:ring-indigo-400"
                          />
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="absolute end-1.5 top-1/2 h-8 w-8 -translate-y-1/2 rounded-lg text-indigo-700 hover:bg-indigo-100 hover:text-indigo-900"
                            onClick={() => setCompositeScannerOpen(true)}
                            title={t("inventoryScanBarcode")}
                            aria-label={t("inventoryScanBarcode")}
                          >
                            <Barcode className="h-4 w-4" />
                          </Button>
                        </div>
                        {compositeSearchQuery && (
                          <div className="mt-2 overflow-hidden rounded-xl border border-indigo-100 bg-white shadow-sm" aria-live="polite">
                            <p className="border-b border-indigo-50 bg-indigo-50/60 px-3 py-2 text-[11px] font-bold text-indigo-800">
                              {compositeSearchResults.length > 0 ? t("storeCompositeSearchResults") : t("storeCompositeSearchEmpty")}
                            </p>
                            {compositeSearchResults.map((product) => (
                              <button
                                key={product.id}
                                type="button"
                                onClick={() => addCompositeProductFromSearch(product)}
                                className="flex w-full items-center gap-3 border-b border-indigo-50 px-3 py-2.5 text-start transition-colors last:border-b-0 hover:bg-indigo-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500"
                              >
                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-indigo-700"><Package className="h-4 w-4" /></span>
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate text-sm font-semibold text-indigo-950">{product.name}</span>
                                  <span dir="ltr" className="block truncate text-[11px] text-indigo-700/70">{[product.productCode, product.barcode, `#${product.id}`].filter(Boolean).join(" · ")}</span>
                                </span>
                                <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-indigo-700"><Plus className="h-3.5 w-3.5" />{t("storeCompositeAddItem")}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="overflow-x-auto p-3 sm:p-4">
                        <Table className="min-w-[770px]">
                          <TableHeader>
                            <TableRow className="border-indigo-100 hover:bg-transparent">
                              <TableHead className="text-xs font-bold text-indigo-900">{t("storeCompositeProduct")}</TableHead>
                              <TableHead className="text-xs font-bold text-indigo-900">{t("storeCompositeUnit")}</TableHead>
                              <TableHead className="text-xs font-bold text-indigo-900">{t("storeCompositeQuantity")}</TableHead>
                              {isManufacturedProduct && <TableHead className="text-xs font-bold text-indigo-900">{t("storeManufacturedRemaining")}</TableHead>}
                              <TableHead className="text-xs font-bold text-indigo-900">{t("storeCompositeCost")}</TableHead>
                              <TableHead className="text-xs font-bold text-indigo-900">{t("storeCompositeTotal")}</TableHead>
                              <TableHead className="w-12"><span className="sr-only">{t("storeCompositeRemoveItem")}</span></TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {form.compositeItems.length === 0 ? (
                              <TableRow><TableCell colSpan={isManufacturedProduct ? 7 : 6} className="py-7 text-center text-xs text-indigo-700/70">{t(isManufacturedProduct ? "storeManufacturedEmpty" : "storeCompositeEmpty")}</TableCell></TableRow>
                            ) : form.compositeItems.map((item, index) => {
                              const lineTotal = (Number(item.quantity) || 0) * (Number(item.unitCost) || 0);
                              return (
                                <TableRow key={`composite-item-${index}`} className="border-indigo-100/80 bg-white/55 hover:bg-white">
                                  <TableCell className="min-w-56">
                                    <Select value={item.componentProductId || undefined} onValueChange={(value) => {
                                      const component = compositeProductOptions.find((product) => product.id === Number(value));
                                      updateCompositeItem(index, { componentProductId: value, unitLabel: component?.unitLabel ?? "", unitCost: component?.costPrice != null ? String(Number(component.costPrice)) : "" });
                                    }}>
                                      <SelectTrigger className="h-10 bg-white"><SelectValue placeholder={t("storeCompositeProductPh")} /></SelectTrigger>
                                      <SelectContent>{compositeProductOptions.map((product) => <SelectItem key={product.id} value={String(product.id)}>{product.name}{product.productCode ? ` · ${product.productCode}` : ""}</SelectItem>)}</SelectContent>
                                    </Select>
                                  </TableCell>
                                  <TableCell className="min-w-28"><Input value={item.unitLabel} onChange={(event) => updateCompositeItem(index, { unitLabel: event.target.value })} placeholder={t("storeUnitLabel")} className="h-10 bg-white" /></TableCell>
                                  <TableCell className="min-w-28"><Input type="number" min="0.001" step="0.001" dir="ltr" value={item.quantity} onChange={(event) => updateCompositeItem(index, { quantity: event.target.value })} className="h-10 bg-white" /></TableCell>
                                  {isManufacturedProduct && <TableCell className="min-w-28 whitespace-nowrap text-sm font-bold tabular-nums text-emerald-700">{getMaterialRemainingQuantity(item.componentProductId) == null ? t("storeManufacturedRemainingUnlimited") : getMaterialRemainingQuantity(item.componentProductId)}</TableCell>}
                                  <TableCell className="min-w-32"><Input type="number" min="0" step="0.001" dir="ltr" value={item.unitCost} onChange={(event) => updateCompositeItem(index, { unitCost: event.target.value })} placeholder="0.000" className="h-10 bg-white" /></TableCell>
                                  <TableCell className="whitespace-nowrap text-sm font-bold tabular-nums text-indigo-950">{lineTotal.toFixed(3)} <span className="text-[10px] font-semibold text-indigo-600">BHD</span></TableCell>
                                  <TableCell><Button type="button" variant="ghost" size="icon" onClick={() => removeCompositeItem(index)} className="h-9 w-9 text-rose-600 hover:bg-rose-50 hover:text-rose-700" aria-label={t("storeCompositeRemoveItem")}><Trash2 className="h-4 w-4" /></Button></TableCell>
                                </TableRow>
                              );
                            })}
                          </TableBody>
                        </Table>
                      </div>
                      <div className="flex flex-col gap-3 border-t border-indigo-100 bg-white/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                        <Button type="button" variant="outline" onClick={addCompositeItem} disabled={compositeProductOptions.length === 0 || form.compositeItems.length >= 50} className="border-indigo-200 bg-white text-indigo-700 hover:bg-indigo-50"><Plus className="h-4 w-4" />{t("storeCompositeAddItem")}</Button>
                        <p className="text-sm font-bold text-indigo-950">{t(isManufacturedProduct ? "storeManufacturedTotal" : "storeCompositeTotal")}: <span dir="ltr" className="tabular-nums">{compositeItemsTotal.toFixed(3)} BHD</span></p>
                      </div>
                    </section>
                  )}
                  </div>
                )}

                {wizardStep === 1 && (
                  <div className="space-y-5">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="rounded-2xl border border-sky-200 bg-gradient-to-br from-sky-50 to-white p-4">
                        <Label className="text-sky-900">{t("storePrice")} *</Label>
                        <div className="relative mt-2">
                          <Input type="number" min="0" step="0.001" dir="ltr" value={form.price} onChange={(event) => setForm((value) => ({ ...value, price: event.target.value }))} placeholder="0.000" className="h-12 ps-14 text-base font-bold" />
                          <span className="absolute start-3 top-1/2 -translate-y-1/2 text-xs font-bold text-sky-600">BHD</span>
                        </div>
                        <p className="mt-2 text-[11px] text-sky-700/70">{language === "ar" ? "السعر الأساسي الظاهر قبل أي عروض." : "Base price shown before any offers."}</p>
                      </div>
                      <div className="rounded-2xl border border-violet-200 bg-gradient-to-br from-violet-50 to-white p-4">
                        <Label className="text-violet-900">{t("storeCostPrice")}</Label>
                        <div className="relative mt-2">
                          <Input type="number" min="0" step="0.001" dir="ltr" value={form.costPrice} onChange={(event) => { setCompositeCostManuallyEdited(usesRawMaterials(form.productType)); setForm((value) => ({ ...value, costPrice: event.target.value })); }} placeholder="0.000" className="h-12 ps-14 text-base font-bold" />
                          <span className="absolute start-3 top-1/2 -translate-y-1/2 text-xs font-bold text-violet-600">BHD</span>
                        </div>
                        {isMaterialsProduct && compositeSuggestedCost && (
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50/80 px-3 py-2 text-xs text-indigo-900">
                            <span className="font-semibold">{t(isManufacturedProduct ? "storeManufacturedCostSuggestion" : "storeCompositeCostSuggestion").replace("{total}", compositeSuggestedCost)}</span>
                            <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-indigo-700 hover:bg-indigo-100 hover:text-indigo-900" onClick={() => { setCompositeCostManuallyEdited(false); setForm((current) => ({ ...current, costPrice: compositeSuggestedCost })); }}>
                              {t("storeCompositeUseSuggestedCost")}
                            </Button>
                          </div>
                        )}
                        <p className="mt-2 text-[11px] leading-relaxed text-violet-800/70">{t("storeCostPriceHint")}</p>
                        <Label className="mt-4 block text-violet-900">{t("storeUnitLabel")}</Label>
                        <Input value={form.unitLabel} onChange={(event) => setForm((value) => ({ ...value, unitLabel: event.target.value }))} placeholder={t("storeUnitLabelPh")} maxLength={40} className="mt-2 h-10" />
                      </div>
                      <div className="rounded-2xl border border-indigo-100 bg-indigo-50/50 p-4">
                        <p className="text-sm font-bold text-indigo-900">{t("storeQtyPricing")}</p>
                        <p className="mt-1 text-[11px] leading-relaxed text-indigo-700/75">{t("storeTierHint")}</p>
                      </div>
                    </div>
                    <div className="rounded-2xl border border-cyan-200 bg-gradient-to-br from-cyan-50/80 to-white p-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <Label className="text-cyan-950">{language === "ar" ? "معاملات تحويل الوحدات" : "Unit conversion factors"}</Label>
                          <p className="mt-1 text-[11px] leading-relaxed text-cyan-800/75">{language === "ar" ? "لكل وحدة بديلة أدخل باركودها واسمها وعدد وحدات البيع الأساسية التي تمثلها، مثل كرتون = 12 حبة." : "For each alternate unit, enter its barcode, name, and the number of base sale units it represents, e.g. carton = 12 pieces."}</p>
                        </div>
                        {form.unitConversions.length < 20 && <Button type="button" size="sm" variant="outline" className="border-cyan-300 bg-white text-cyan-800 hover:bg-cyan-100" onClick={() => setForm((value) => ({ ...value, unitConversions: [...value.unitConversions, { barcode: "", label: "", labelEn: "", factor: "", price: "", cost: "" }] }))}><Plus className="h-4 w-4" />{language === "ar" ? "إضافة وحدة" : "Add unit"}</Button>}
                      </div>
                      {form.unitConversions.length > 0 ? (
                        <div className="mt-4 space-y-2">
                          <div className="grid grid-cols-[1fr_1fr_1fr_1fr_1fr_1fr_34px] gap-2 px-0.5 text-[11px] font-medium text-cyan-900/70"><span>{language === "ar" ? "باركود الوحدة" : "Unit barcode"}</span><span>{language === "ar" ? "اسم الوحدة" : "Unit name"}</span><span>{language === "ar" ? "اسم الوحدة بالإنجليزية" : "Unit name in English"}</span><span>{language === "ar" ? "تعادل من الوحدة الأساسية" : "Base units per unit"}</span><span>{language === "ar" ? "سعر البيع" : "Sale price"}</span><span>{language === "ar" ? "سعر الشراء" : "Purchase cost"}</span><span /></div>
                          {form.unitConversions.map((conversion, index) => (
                            <div key={index} className="grid grid-cols-[1fr_1fr_1fr_1fr_1fr_1fr_34px] items-center gap-2">
                              <Input value={conversion.barcode} maxLength={64} inputMode="numeric" dir="ltr" onChange={(event) => setForm((value) => ({ ...value, unitConversions: value.unitConversions.map((item, itemIndex) => itemIndex === index ? { ...item, barcode: event.target.value } : item) }))} placeholder={language === "ar" ? "مثال: 6290000000000" : "e.g. 6290000000000"} />
                              <Input value={conversion.label} maxLength={40} onChange={(event) => {
                                unitTranslationEditedRef.current[index] = true;
                                unitTranslationEnEditedRef.current[index] = false;
                                const value = event.target.value;
                                setForm((current) => ({ ...current, unitConversions: current.unitConversions.map((item, itemIndex) => itemIndex === index ? { ...item, label: value } : item) }));
                                scheduleAuxiliaryTranslation(`unit-${index}`, "ar", value, (translation, sourceText) => {
                                  setForm((current) => current.unitConversions[index]?.label.trim() === sourceText && !unitTranslationEnEditedRef.current[index] ? { ...current, unitConversions: current.unitConversions.map((item, itemIndex) => itemIndex === index ? { ...item, labelEn: translation } : item) } : current);
                                });
                              }} placeholder={language === "ar" ? "مثال: كرتون" : "e.g. Carton"} />
                              <Input dir="ltr" value={conversion.labelEn} maxLength={40} onChange={(event) => {
                                unitTranslationEnEditedRef.current[index] = true;
                                unitTranslationEditedRef.current[index] = false;
                                const value = event.target.value;
                                setForm((current) => ({ ...current, unitConversions: current.unitConversions.map((item, itemIndex) => itemIndex === index ? { ...item, labelEn: value } : item) }));
                                scheduleAuxiliaryTranslation(`unit-en-${index}`, "en", value, (translation, sourceText) => {
                                  setForm((current) => current.unitConversions[index]?.labelEn.trim() === sourceText && !unitTranslationEditedRef.current[index] ? { ...current, unitConversions: current.unitConversions.map((item, itemIndex) => itemIndex === index ? { ...item, label: translation } : item) } : current);
                                });
                              }} placeholder={language === "ar" ? "مثال: Carton" : "e.g. Carton"} />
                              <Input type="number" min="0.001" step="any" dir="ltr" value={conversion.factor} onChange={(event) => setForm((value) => ({ ...value, unitConversions: value.unitConversions.map((item, itemIndex) => itemIndex === index ? { ...item, factor: event.target.value } : item) }))} placeholder="12" />
                              <Input type="number" min="0" step="0.001" dir="ltr" value={conversion.price} onChange={(event) => setForm((value) => ({ ...value, unitConversions: value.unitConversions.map((item, itemIndex) => itemIndex === index ? { ...item, price: event.target.value } : item) }))} placeholder="0.000" />
                              <Input type="number" min="0" step="0.001" dir="ltr" value={conversion.cost} onChange={(event) => setForm((value) => ({ ...value, unitConversions: value.unitConversions.map((item, itemIndex) => itemIndex === index ? { ...item, cost: event.target.value } : item) }))} placeholder="0.000" />
                              <Button type="button" size="icon" variant="ghost" className="text-rose-600 hover:bg-rose-50 hover:text-rose-700" onClick={() => setForm((value) => ({ ...value, unitConversions: value.unitConversions.filter((_, itemIndex) => itemIndex !== index) }))} aria-label={language === "ar" ? "حذف وحدة بديلة" : "Remove alternate unit"}><Trash2 className="h-4 w-4" /></Button>
                            </div>
                          ))}
                        </div>
                      ) : null}
                    </div>
                    <div className="rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50/80 to-white p-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <Label className="flex items-center gap-1.5 text-amber-900"><Layers className="h-4 w-4" />{t("storeTierPrices")}</Label>
                          <p className="mt-1 text-[11px] text-amber-800/70">{t("storeTierExample")}</p>
                        </div>
                        {form.tiers.length < 3 && <Button type="button" size="sm" variant="outline" className="border-amber-300 text-amber-800 hover:bg-amber-100" onClick={() => setForm((value) => ({ ...value, tiers: [...value.tiers, { minQty: "", maxQty: "", price: "" }] }))}><Plus className="h-4 w-4" />{t("storeTierAdd")}</Button>}
                      </div>
                      {form.tiers.length > 0 && (
                        <div className="mt-4 space-y-2">
                          <div className="grid grid-cols-[1fr_1fr_1fr_34px] gap-2 px-0.5 text-[11px] font-medium text-amber-900/70"><span>{t("storeTierFrom")}</span><span>{t("storeTierTo")}</span><span>{t("storeTierPrice")}</span><span /></div>
                          {form.tiers.map((tier, index) => (
                            <div key={index} className="grid grid-cols-[1fr_1fr_1fr_34px] items-center gap-2">
                              <Input type="number" min="1" dir="ltr" value={tier.minQty} onChange={(event) => setForm((value) => ({ ...value, tiers: value.tiers.map((item, itemIndex) => itemIndex === index ? { ...item, minQty: event.target.value } : item) }))} placeholder="1" />
                              <Input type="number" min="1" dir="ltr" value={tier.maxQty} onChange={(event) => setForm((value) => ({ ...value, tiers: value.tiers.map((item, itemIndex) => itemIndex === index ? { ...item, maxQty: event.target.value } : item) }))} placeholder={t("storeTierUnlimited")} />
                              <Input type="number" min="0" step="0.001" dir="ltr" value={tier.price} onChange={(event) => setForm((value) => ({ ...value, tiers: value.tiers.map((item, itemIndex) => itemIndex === index ? { ...item, price: event.target.value } : item) }))} placeholder="0.000" />
                              <Button type="button" size="icon" variant="ghost" className="text-rose-600 hover:bg-rose-50 hover:text-rose-700" onClick={() => setForm((value) => ({ ...value, tiers: value.tiers.filter((_, itemIndex) => itemIndex !== index) }))}><Trash2 className="h-4 w-4" /></Button>
                            </div>
                          ))}
                        </div>
                      )}
                      {form.tiers.some((tier) => Number(tier.minQty) > 0 && Number(tier.price) >= 0 && Number(form.price) > Number(tier.price)) && (
                        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/80 p-3">
                          <p className="text-xs font-bold text-emerald-900">{language === "ar" ? "معاينة التوفير حسب الشريحة" : "Tier savings preview"}</p>
                          <div className="mt-2 space-y-1.5">
                            {form.tiers.map((tier, index) => {
                              const minQty = Number(tier.minQty);
                              const maxQty = tier.maxQty ? Number(tier.maxQty) : null;
                              const tierPrice = Number(tier.price);
                              const basePrice = Number(form.price);
                              if (!minQty || !Number.isFinite(tierPrice) || !Number.isFinite(basePrice) || basePrice <= tierPrice) return null;
                              const sampleQty = maxQty && maxQty >= minQty ? maxQty : minQty;
                              const saving = (basePrice - tierPrice) * sampleQty;
                              return <div key={`tier-preview-${index}`} className="flex items-center justify-between gap-3 text-[11px] text-emerald-800">
                                <span>{language === "ar" ? `شريحة ${minQty}${maxQty ? `–${maxQty}` : "+"} قطعة` : `Tier ${minQty}${maxQty ? `–${maxQty}` : "+"} units`}</span>
                                <span className="font-semibold" dir="ltr">{tierPrice.toFixed(3)} BHD · −{saving.toFixed(3)} BHD</span>
                              </div>;
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {wizardStep === 2 && (
                  <div className="space-y-5">
                    <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4">
                      <Label className="text-blue-900">{language === "ar" ? "وحدة العرض" : "Offer unit"}</Label>
                      <Select value={form.saleUnitLabel || "none"} onValueChange={(value) => setForm((current) => ({ ...current, saleUnitLabel: value === "none" ? "" : value, salePrice: value === "none" ? "" : current.salePrice }))}>
                        <SelectTrigger className="mt-2 h-12 bg-white"><SelectValue placeholder={language === "ar" ? "حدد وحدة الصنف أولاً" : "Select the product unit first"} /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">{language === "ar" ? "حدد وحدة الصنف أولاً" : "Select a product unit first"}</SelectItem>
                          {offerUnits.map((unit) => <SelectItem key={unit} value={unit}>{unit}</SelectItem>)}
                        </SelectContent>
                      </Select>
                      <p className="mt-2 text-[11px] text-blue-800/70">{language === "ar" ? "يجب تحديد الوحدة قبل إدخال سعر العرض." : "Select the unit before entering the offer price."}</p>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className={`rounded-2xl border p-4 ${form.saleUnitLabel ? "border-rose-200 bg-gradient-to-br from-rose-50 to-white" : "border-slate-200 bg-slate-50 opacity-70"}`}>
                        <Label className={form.saleUnitLabel ? "text-rose-700" : "text-muted-foreground"}>{t("storeSalePrice")}</Label>
                        <div className="relative mt-2"><Input type="number" min="0" step="0.001" dir="ltr" disabled={!form.saleUnitLabel} value={form.salePrice} onChange={(event) => setForm((value) => ({ ...value, salePrice: event.target.value }))} placeholder={form.saleUnitLabel ? t("storeSalePricePh") : (language === "ar" ? "حدد وحدة العرض أولاً" : "Select an offer unit first")} className="h-12 ps-14 text-base font-bold" /><span className="absolute start-3 top-1/2 -translate-y-1/2 text-xs font-bold text-rose-600">BHD</span></div>
                        {hasSalePrice && offerRegularPrice > Number(form.salePrice) ? <p className="mt-2 text-[11px] font-semibold text-rose-600">{t("storeDiscountPreview").replace("{percent}", String(Math.round((1 - Number(form.salePrice) / offerRegularPrice) * 100)))}</p> : <p className="mt-2 text-[11px] text-rose-700/70">{language === "ar" ? "اتركه فارغاً إذا لم يوجد عرض خاص." : "Leave empty when there is no special offer."}</p>}
                      </div>
                      <div className={`rounded-2xl border p-4 transition-colors ${hasSalePrice ? "border-rose-200 bg-rose-50/50" : "border-slate-200 bg-slate-50 opacity-70"}`}>
                        <Label className={hasSalePrice ? "text-rose-700" : "text-muted-foreground"}>{t("storeSaleEndsAt")}</Label>
                        <Input type="datetime-local" dir="ltr" disabled={!hasSalePrice} value={form.saleEndsAt} onChange={(event) => setForm((value) => ({ ...value, saleEndsAt: event.target.value }))} className="mt-2 h-12" />
                        <p className="mt-2 text-[11px] text-muted-foreground">{hasSalePrice ? t("storeSaleEndsAtHint") : t("storeSaleFieldsDisabledHint")}</p>
                      </div>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className={`rounded-2xl border p-4 ${hasSalePrice ? "border-amber-200 bg-amber-50/70" : "border-slate-200 bg-slate-50 opacity-60"}`}>
                        <Label className={hasSalePrice ? "text-amber-800" : "text-muted-foreground"}>{t("storeSaleQuantity")}</Label>
                        <Input type="number" min="0" dir="ltr" disabled={!hasSalePrice} value={form.saleQuantity} onChange={(event) => setForm((value) => ({ ...value, saleQuantity: event.target.value }))} placeholder={t("storeStockUnlimitedPh")} className="mt-2 h-11" />
                        <p className="mt-2 text-[11px] text-muted-foreground">{hasSalePrice ? t("storeSaleQuantityHint") : t("storeSaleFieldsDisabledHint")}</p>
                      </div>
                      <div className={`flex items-center justify-between gap-4 rounded-2xl border p-4 ${hasSalePrice ? "border-violet-200 bg-violet-50/70" : "border-slate-200 bg-slate-50 opacity-60"}`}>
                        <div><Label className={hasSalePrice ? "text-violet-800" : "text-muted-foreground"}>{t("storeSaleOncePerDay")}</Label><p className="mt-1 max-w-xs text-[11px] leading-relaxed text-muted-foreground">{hasSalePrice ? t("storeSaleOncePerDayHint") : t("storeSaleFieldsDisabledHint")}</p></div>
                        <Switch disabled={!hasSalePrice} checked={form.saleOncePerDay} onCheckedChange={(value) => setForm((current) => ({ ...current, saleOncePerDay: value }))} />
                      </div>
                    </div>
                  </div>
                )}

                {wizardStep === 3 && (
                  <div className="grid gap-4 sm:grid-cols-2">
	                    <div className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-white p-4"><Label className="text-emerald-900">{t("storeStockQuantity")}</Label><Input type="number" step="any" dir="ltr" value={form.stockQuantity} onChange={(event) => setForm((value) => ({ ...value, stockQuantity: event.target.value }))} placeholder={t("storeStockUnlimitedPh")} className="mt-2 h-12" /><p className="mt-2 text-[11px] text-emerald-800/70">{t("storeStockHint")}</p></div>
	                    <div className="flex items-center justify-between gap-4 rounded-2xl border border-rose-200 bg-rose-50/70 p-4"><div><Label className="text-rose-900">{t("storeAllowDeferredSale")}</Label><p className="mt-1 max-w-xs text-[11px] leading-relaxed text-rose-800/70">{t("storeAllowDeferredSaleHint")}</p></div><Switch checked={form.allowDeferredSale} onCheckedChange={(value) => setForm((current) => ({ ...current, allowDeferredSale: value }))} /></div>
                    <div className={`rounded-2xl border p-4 ${hasSalePrice ? "border-sky-200 bg-sky-50/60" : "border-slate-200 bg-slate-50 opacity-60"}`}><Label className={hasSalePrice ? "text-sky-900" : "text-muted-foreground"}>{t("storeMaxPerOrder")}</Label><Input type="number" min="1" dir="ltr" disabled={!hasSalePrice} value={form.maxPerOrder} onChange={(event) => setForm((value) => ({ ...value, maxPerOrder: event.target.value }))} placeholder={t("storeStockUnlimitedPh")} className="mt-2 h-12" /><p className="mt-2 text-[11px] text-muted-foreground">{hasSalePrice ? t("storeMaxPerOrderHint") : t("storeSaleFieldsDisabledHint")}</p></div>
                    <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4"><Label className="text-amber-900">{t("storeReorderPoint")}</Label><Input type="number" min="0" dir="ltr" value={form.reorderPoint} onChange={(event) => setForm((value) => ({ ...value, reorderPoint: event.target.value }))} placeholder={t("storeReorderPointPh")} className="mt-2 h-12" /><p className="mt-2 text-[11px] leading-relaxed text-amber-800/70">{t("storeStockAlertHint")}</p></div>
                    <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4"><Label className="text-indigo-900">{t("storePurchaseQuantity")}</Label><Input type="number" min="1" dir="ltr" value={form.reorderQuantity} onChange={(event) => setForm((value) => ({ ...value, reorderQuantity: event.target.value }))} placeholder={t("storePurchaseQuantityPh")} className="mt-2 h-12" /><p className="mt-2 text-[11px] leading-relaxed text-indigo-800/70">{t("storePurchaseQuantityHint")}</p></div>
                    <div className="rounded-2xl border border-cyan-200 bg-cyan-50/70 p-4"><Label className="text-cyan-900">{t("storePurchaseUnit")}</Label><Input value={form.purchaseUnitLabel} onChange={(event) => setForm((value) => ({ ...value, purchaseUnitLabel: event.target.value }))} placeholder={t("storePurchaseUnitPh")} className="mt-2 h-12" /><p className="mt-2 text-[11px] leading-relaxed text-cyan-800/70">{t("storePurchaseUnitHint")}</p></div>
                    <div className="flex items-center justify-between gap-4 rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 to-white p-4"><div><Label className="text-amber-950">{t("storeStockAlertEnabled")}</Label><p className="mt-1 max-w-xs text-[11px] leading-relaxed text-amber-800/70">{t("storeStockAlertHint")}</p></div><Switch checked={form.stockAlertEnabled} onCheckedChange={(value) => setForm((current) => ({ ...current, stockAlertEnabled: value }))} /></div>
                    <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4 sm:col-span-2"><Label htmlFor="product-expiry-date">{language === "ar" ? "تاريخ انتهاء الصلاحية" : "Expiry date"}</Label><Input id="product-expiry-date" type="date" dir="ltr" value={form.expiryDate} onChange={(event) => setForm((value) => ({ ...value, expiryDate: event.target.value }))} className="h-12" /></div>
                    <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4 sm:col-span-2"><Label>{t("storeOutOfStockBehavior")}</Label><Select value={form.outOfStockBehavior} onValueChange={(value) => setForm((current) => ({ ...current, outOfStockBehavior: value as "badge" | "hide" }))}><SelectTrigger className="h-11"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="badge">{t("storeOobBadge")}</SelectItem><SelectItem value="hide">{t("storeOobHide")}</SelectItem></SelectContent></Select><p className="text-[11px] text-muted-foreground">{t("storeStockHint")}</p></div>
                  </div>
                )}

                {wizardStep === 4 && (
                  <div className="space-y-5">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5"><Label>{t("storeSortOrder")}</Label><Input type="number" dir="ltr" value={form.sortOrder} onChange={(event) => setForm((value) => ({ ...value, sortOrder: event.target.value }))} className="h-11" /></div>
                    </div>
                    <div className="flex items-center justify-between gap-4 rounded-2xl border border-sky-200 bg-sky-50/60 p-4"><div><Label className="text-sky-950">{t("storeVisibleToCustomers")}</Label><p className="mt-1 text-[11px] text-sky-800/70">{language === "ar" ? "الصنف مخفي افتراضياً ولن يظهر للعملاء حتى تفعّل هذا الخيار." : "Products are hidden by default and stay unavailable to customers until you enable this option."}</p></div><Switch checked={form.isActive} onCheckedChange={(value) => setForm((current) => ({ ...current, isActive: value }))} /></div>
                    <div className="rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50/80 to-white p-4">
                      <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-sm font-bold text-indigo-950">{t("storeSuppliersTitle")}</p><p className="mt-1 max-w-2xl text-[11px] leading-relaxed text-indigo-800/70">{t("storeSuppliersHint")}</p></div><div className="flex flex-wrap items-center gap-2">{savedSuppliers.length > 0 && <Select defaultValue="choose-saved" onValueChange={(value) => { const supplier = savedSuppliers.find((item) => item.supplierName === value); if (!supplier || form.suppliers.some((item) => item.supplierName.trim().toLocaleLowerCase() === supplier.supplierName.trim().toLocaleLowerCase())) return; setForm((current) => ({ ...current, suppliers: [...current.suppliers, { supplierName: supplier.supplierName, phone: supplier.phone ?? "", supplierCode: "", notes: "", isPrimary: current.suppliers.length === 0 }] })); }}><SelectTrigger className="w-56 border-indigo-200 bg-white"><SelectValue placeholder={t("storeSavedSupplierSelect")} /></SelectTrigger><SelectContent><SelectItem value="choose-saved" disabled>{t("storeSavedSupplierSelect")}</SelectItem>{savedSuppliers.map((supplier) => <SelectItem key={`${supplier.supplierName}-${supplier.phone ?? ""}`} value={supplier.supplierName}>{supplier.supplierName}{supplier.phone ? ` · ${supplier.phone}` : ""}</SelectItem>)}</SelectContent></Select>}{form.suppliers.length < 10 && <Button type="button" size="sm" variant="outline" className="border-indigo-200 bg-white text-indigo-800 hover:bg-indigo-100" onClick={() => setForm((current) => ({ ...current, suppliers: [...current.suppliers, { supplierName: "", phone: "", supplierCode: "", notes: "", isPrimary: current.suppliers.length === 0 }] }))}><Plus className="h-4 w-4" />{t("storeAddSupplier")}</Button>}</div></div>
                      {form.suppliers.length === 0 ? <p className="mt-4 rounded-xl border border-dashed border-indigo-200 bg-white/70 px-3 py-3 text-xs text-indigo-700/75">{t("storeNoSuppliers")}</p> : <div className="mt-4 space-y-3">{form.suppliers.map((supplier, index) => <div key={index} className="rounded-xl border border-indigo-100 bg-white/80 p-3"><div className="mb-3 flex items-center justify-between gap-3"><p className="text-xs font-bold text-indigo-900">{supplier.isPrimary ? `${t("storeSupplierName")} · ${language === "ar" ? "أساسي" : "Primary"}` : `${t("storeSupplierName")} ${index + 1}`}</p><Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-rose-600 hover:bg-rose-50 hover:text-rose-700" aria-label={t("storeRemoveSupplier")} onClick={() => setForm((current) => ({ ...current, suppliers: current.suppliers.filter((_, supplierIndex) => supplierIndex !== index).map((item, supplierIndex) => ({ ...item, isPrimary: supplierIndex === 0 })) }))}><Trash2 className="h-4 w-4" /></Button></div><div className="grid gap-2 sm:grid-cols-2"><Input value={supplier.supplierName} onChange={(event) => setForm((current) => ({ ...current, suppliers: current.suppliers.map((item, supplierIndex) => supplierIndex === index ? { ...item, supplierName: event.target.value } : item) }))} placeholder={t("storeSupplierName")} /><Input dir="ltr" value={supplier.phone} onChange={(event) => setForm((current) => ({ ...current, suppliers: current.suppliers.map((item, supplierIndex) => supplierIndex === index ? { ...item, phone: event.target.value } : item) }))} placeholder={t("storeSupplierPhone")} /><Input value={supplier.supplierCode} onChange={(event) => setForm((current) => ({ ...current, suppliers: current.suppliers.map((item, supplierIndex) => supplierIndex === index ? { ...item, supplierCode: event.target.value } : item) }))} placeholder={t("storeSupplierCode")} /><Input value={supplier.notes} onChange={(event) => setForm((current) => ({ ...current, suppliers: current.suppliers.map((item, supplierIndex) => supplierIndex === index ? { ...item, notes: event.target.value } : item) }))} placeholder={t("storeSupplierNotes")} /></div></div>)}</div>}
                    </div>
                    <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-50 to-white p-4"><p className="text-sm font-bold text-slate-900">{language === "ar" ? "ملخص الصنف" : "Product summary"}</p><div className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4"><div><p className="text-muted-foreground">{t("storeProductName")}</p><p className="mt-1 truncate font-semibold">{form.name || "—"}</p></div><div><p className="text-muted-foreground">{t("storePrice")}</p><p className="mt-1 font-semibold" dir="ltr">{form.price || "—"} BHD</p></div><div><p className="text-muted-foreground">{t("storeCategory")}</p><p className="mt-1 truncate font-semibold">{form.categoryId !== "none" ? categories?.find((category) => category.id === Number(form.categoryId))?.name ?? "—" : t("storeNoCategory")}</p></div><div><p className="text-muted-foreground">{t("storeBarcode")}</p><p className="mt-1 truncate font-mono font-semibold" dir="ltr">{form.barcode || "—"}</p></div></div></div>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/70 px-5 py-4 sm:px-7" dir="ltr">
                <Button dir={language === "ar" ? "rtl" : "ltr"} onClick={handleSubmit} disabled={wizardStep !== 4 || saving || uploading} className="gap-2 bg-gradient-to-l from-sky-600 to-blue-600 shadow-sm hover:from-sky-700 hover:to-blue-700">
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}{t("storeWizardFinish")}
                </Button>
                <div className="flex items-center gap-2" dir={language === "ar" ? "rtl" : "ltr"}>
                  {wizardStep > 0 && <Button type="button" variant="outline" onClick={() => setWizardStep((step) => Math.max(step - 1, 0))} className="gap-1.5"><ChevronRight className="h-4 w-4 rtl:rotate-180" />{t("storeWizardPrevious")}</Button>}
                  {wizardStep < 4 && <Button type="button" onClick={goToNextWizardStep} className="gap-1.5 bg-sky-600 hover:bg-sky-700">{t("storeWizardNext")}<ChevronLeft className="h-4 w-4 rtl:rotate-180" /></Button>}
                </div>
              </div>
            </section>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );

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
          </TabsList>

        <TabsContent value="products" className="space-y-4 pt-3">
        <DataTableToolbar
          search={productSearch}
          onSearchChange={setProductSearch}
          searchPlaceholder={t("storeProductsSearchPh")}
          resultCount={filteredProducts.length}
          resultLabel={language === "ar" ? "صنف" : "products"}
          totalCount={products?.length ?? 0}
          totalLabel={language === "ar" ? "إجمالي" : "total"}
          hasActiveFilters={Boolean(productSearch.trim()) || productCategoryFilter !== "all" || productTypeFilter !== "all" || productStatusFilter !== "all"}
          onReset={() => {
            setProductSearch("");
            setProductCategoryFilter("all");
            setProductTypeFilter("all");
            setProductStatusFilter("all");
          }}
          dir={language === "ar" ? "rtl" : "ltr"}
        >
            <div className="grid gap-2 sm:grid-cols-3 xl:flex xl:items-center">
              <Select value={productCategoryFilter} onValueChange={setProductCategoryFilter}>
                <SelectTrigger className="h-10 min-w-36 bg-white"><SelectValue placeholder={t("storeFilterCategory")} /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("storeFilterAllCategories")}</SelectItem>
                  {(categories ?? []).map((category) => <SelectItem key={category.id} value={String(category.id)}>{category.name}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={productTypeFilter} onValueChange={(value) => setProductTypeFilter(value as "all" | ProductType)}>
                <SelectTrigger className="h-10 min-w-36 bg-white"><SelectValue placeholder={t("storeFilterType")} /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("storeFilterAllTypes")}</SelectItem>
                  <SelectItem value="standard">{t("storeProductTypeStandard")}</SelectItem>
                  <SelectItem value="bundle">{t("storeProductTypeBundle")}</SelectItem>
                  <SelectItem value="manufactured">{t("storeProductTypeManufactured")}</SelectItem>
                  <SelectItem value="digital">{t("storeProductTypeDigital")}</SelectItem>
                  <SelectItem value="service">{t("storeProductTypeService")}</SelectItem>
                </SelectContent>
              </Select>
              <Select value={productStatusFilter} onValueChange={(value) => setProductStatusFilter(value as "all" | "active" | "hidden")}>
                <SelectTrigger className="h-10 min-w-32 bg-white"><SelectValue placeholder={t("storeFilterStatus")} /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("storeFilterAllStatuses")}</SelectItem>
                  <SelectItem value="active">{t("storeStatusActive")}</SelectItem>
                  <SelectItem value="hidden">{t("storeHidden")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button onClick={openCreate} className="h-10 shrink-0 bg-gradient-to-l from-sky-600 to-cyan-500 shadow-sm hover:from-sky-700 hover:to-cyan-600">
              <Plus className="h-4 w-4" />{t("storeAddProduct")}
            </Button>
            <Button
              variant="outline"
              onClick={translateMissingProductNames}
              disabled={Boolean(bulkTranslationProgress) || isLoading || !products?.length}
              className="h-10 shrink-0 gap-1.5 border-violet-200 bg-violet-50 text-violet-700 hover:bg-violet-100"
            >
              {bulkTranslationProgress ? <Loader2 className="h-4 w-4 animate-spin" /> : <Languages className="h-4 w-4" />}
              {bulkTranslationProgress
                ? t("storeTranslateMissingProgress").replace("{done}", String(bulkTranslationProgress.done)).replace("{total}", String(bulkTranslationProgress.total))
                : t("storeTranslateMissing")}
            </Button>
        </DataTableToolbar>
        {bulkTranslationProgress && (
          <Card className="border-violet-100 bg-violet-50/60 shadow-sm">
            <CardContent className="space-y-2 p-4" dir={language === "ar" ? "rtl" : "ltr"}>
              <div className="flex items-center justify-between gap-3 text-sm font-semibold text-violet-900">
                <span>{t("storeTranslateMissingProgress").replace("{done}", String(bulkTranslationProgress.done)).replace("{total}", String(bulkTranslationProgress.total))}</span>
                <span dir="ltr">{Math.round((bulkTranslationProgress.done / bulkTranslationProgress.total) * 100)}%</span>
              </div>
              <Progress value={(bulkTranslationProgress.done / bulkTranslationProgress.total) * 100} className="h-2" />
            </CardContent>
          </Card>
        )}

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
        ) : filteredProducts.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="flex min-h-52 flex-col items-center justify-center gap-3 text-center">
              <Search className="h-10 w-10 text-sky-200" />
              <div>
                <p className="font-semibold text-slate-800">{t("storeProductsNoResults")}</p>
                <p className="mt-1 text-sm text-muted-foreground">{t("storeProductsNoResultsHint")}</p>
              </div>
              <Button variant="outline" onClick={() => { setProductSearch(""); setProductCategoryFilter("all"); setProductTypeFilter("all"); setProductStatusFilter("all"); }}>
                {t("storeProductsClearFilters")}
              </Button>
            </CardContent>
          </Card>
        ) : (
          <>
            <Card id="all-store-products" className="overflow-hidden border border-sky-100 shadow-sm scroll-mt-4">
              <CardContent className="overflow-x-auto p-0">
                <Table data-testid="store-products-table" className="min-w-[1120px]">
                  <TableHeader className="sticky top-0 z-10 bg-gradient-to-l from-sky-50/95 via-white/95 to-cyan-50/95 backdrop-blur">
                    <TableRow className="border-sky-100 hover:bg-transparent">
                      <TableHead className="h-12 text-start font-bold text-sky-950">{t("storeTableImage")}</TableHead>
                      <TableHead className="text-start font-bold text-sky-950">{t("storeTableName")}</TableHead>
                      <TableHead className="text-start font-bold text-sky-950">{t("storeTableBarcode")}</TableHead>
                      <TableHead className="text-start font-bold text-sky-950">{t("storeProductCode")}</TableHead>
                      <TableHead className="text-start font-bold text-sky-950">{t("storeProductType")}</TableHead>
                      <TableHead className="text-start font-bold text-sky-950">{t("storePrice")}</TableHead>
                      <TableHead className="text-start font-bold text-sky-950">{t("storeStockQuantity")}</TableHead>
                      <TableHead className="text-start font-bold text-sky-950">{t("storeTableStatus")}</TableHead>
                      <TableHead className="text-start font-bold text-sky-950">{t("storeTableActions")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paginatedProducts.map((p) => {
                      const productTypeLabel = p.productType === "bundle" ? t("storeProductTypeBundle") : p.productType === "manufactured" ? t("storeProductTypeManufactured") : p.productType === "digital" ? t("storeProductTypeDigital") : p.productType === "service" ? t("storeProductTypeService") : t("storeProductTypeStandard");
                      const stockLabel = p.stockQuantity == null ? t("storeUnlimitedStock") : p.stockQuantity <= 0 ? t("storeOutOfStock") : t("storeStockLeft").replace("{count}", String(p.stockQuantity));
                      const stockClass = p.stockQuantity != null && p.stockQuantity <= 0 ? "border-rose-200 bg-rose-50 text-rose-700" : p.stockQuantity != null && p.reorderPoint != null && p.stockQuantity <= p.reorderPoint ? "border-amber-200 bg-amber-50 text-amber-800" : "border-emerald-200 bg-emerald-50 text-emerald-700";
                      return (
                        <TableRow key={p.id} className={`border-slate-100 transition-colors ${!p.isActive ? "bg-slate-50/60 hover:bg-slate-100/70" : "hover:bg-sky-50/60"}`}>
                          <TableCell className="py-3">
                            <div className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-xl border border-sky-100 bg-gradient-to-br from-sky-50 to-cyan-50">
                              {p.imageUrl ? <img src={p.imageUrl} alt={p.name} className="h-full w-full object-contain p-1" loading="lazy" /> : <Package className="h-5 w-5 text-sky-300" />}
                            </div>
                          </TableCell>
                          <TableCell className="min-w-52 py-3">
                            <p className="max-w-52 truncate font-semibold text-slate-900" title={p.name}>{p.name}</p>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
                              {p.nameEn && <span className="max-w-36 truncate text-[11px] text-muted-foreground" dir="ltr">{p.nameEn}</span>}
                              {p.category && <Badge variant="outline" className="h-5 border-sky-100 bg-sky-50 px-1.5 text-[10px] text-sky-700">{p.category}</Badge>}
                              <Badge variant="outline" className="h-5 border-amber-200 bg-amber-50 px-1.5 text-[10px] text-amber-700">
                                {p.taxCategory === "excise" ? (language === "ar" ? "انتقائية" : "Excise") : p.taxCategory === "exempt" ? (language === "ar" ? "معفى" : "Exempt") : "VAT"}
                              </Badge>
                              <Badge variant="outline" className="h-5 border-indigo-200 bg-indigo-50 px-1.5 text-[10px] text-indigo-700">
                                {p.taxType === "exclusive" ? (language === "ar" ? "باستثناء" : "Exclusive") : p.taxType === "exempt" ? (language === "ar" ? "معفي" : "Exempt") : (language === "ar" ? "شامل" : "Inclusive")}
                              </Badge>
                              {p.expiryDate && <Badge variant="outline" className={`h-5 px-1.5 text-[10px] ${p.expiryDate < new Date().toISOString().slice(0, 10) ? "border-rose-200 bg-rose-50 text-rose-700" : "border-slate-200 bg-slate-50 text-slate-600"}`}>
                                {p.expiryDate < new Date().toISOString().slice(0, 10) ? (language === "ar" ? "انتهى" : "Expired") : (language === "ar" ? "ينتهي" : "Expires")} <span dir="ltr" className="ms-1">{p.expiryDate}</span>
                              </Badge>}
                            </div>
                          </TableCell>
                          <TableCell className="py-3"><span dir="ltr" className="inline-flex items-center gap-1 font-mono text-xs text-slate-600"><Barcode className="h-3.5 w-3.5 text-sky-500" />{p.barcode ?? t("storeNoBarcode")}</span></TableCell>
                          <TableCell className="py-3"><span dir="ltr" className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-sky-700"><Hash className="h-3.5 w-3.5" />{p.productCode ?? "—"}</span></TableCell>
                          <TableCell className="py-3"><Badge variant="outline" className="border-violet-200 bg-violet-50 text-violet-700">{productTypeLabel}</Badge></TableCell>
                          <TableCell className="py-3"><div dir="ltr" className="whitespace-nowrap"><p className={`font-bold ${p.salePrice != null ? "text-rose-600" : "text-sky-700"}`}>{Number(p.salePrice ?? p.price).toFixed(3)} {t("currencyBHD")}</p>{p.salePrice != null && <p className="text-[11px] text-muted-foreground line-through">{Number(p.price).toFixed(3)}</p>}</div></TableCell>
                          <TableCell className="py-3"><Badge variant="outline" className={stockClass}>{stockLabel}</Badge>{p.salePrice != null && p.saleQuantity != null && p.saleQuantity > 0 && <p className="mt-1 text-[10px] text-muted-foreground">{t("storeSaleProgressLabel")} {Math.min(p.saleSoldCount, p.saleQuantity)}/{p.saleQuantity}</p>}</TableCell>
                          <TableCell className="py-3"><p className="max-w-36 truncate text-xs font-semibold text-indigo-800">{t("storeSupplierSummaryPending")}</p><p className="mt-1 text-[10px] text-muted-foreground">{p.reorderQuantity ?? "—"} {p.purchaseUnitLabel || p.unitLabel || ""}</p></TableCell>
                          <TableCell className="py-3"><div className="flex items-center gap-2"><Badge className={p.isActive ? "bg-emerald-600 text-white hover:bg-emerald-600" : "bg-slate-500 text-white hover:bg-slate-500"}>{p.isActive ? t("storeStatusActive") : t("storeHidden")}</Badge><Switch checked={p.isActive} onCheckedChange={(value) => toggleMutation.mutate({ id: p.id, isActive: value })} aria-label={p.isActive ? t("storeStatusActive") : t("storeHidden")} /></div></TableCell>
                          <TableCell className="py-3"><div className="flex items-center gap-1"><Button size="icon" variant="outline" className="h-8 w-8 border-sky-200 text-sky-700 hover:bg-sky-50" aria-label={t("storeEditProduct")} onClick={() => openEdit(p as ProductRow)}><Pencil className="h-3.5 w-3.5" /></Button><Button size="icon" variant="outline" className="h-8 w-8 border-rose-200 text-rose-600 hover:bg-rose-50 hover:text-rose-700" aria-label={t("delete")} onClick={() => setDeleteTarget(p as ProductRow)}><Trash2 className="h-3.5 w-3.5" /></Button></div></TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
            {productTotalPages > 1 && <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1"><Button variant="outline" size="sm" disabled={currentProductPage === 1} onClick={() => setProductPage(currentProductPage - 1)}><ChevronRight className="h-4 w-4 me-1 rtl:rotate-180" />{t("previousPage")}</Button>{buildPageList(currentProductPage, productTotalPages).map((pageNumber, index) => pageNumber === "ellipsis" ? <span key={`products-ellipsis-${index}`} className="px-1.5 text-sm text-muted-foreground">…</span> : <Button key={pageNumber} variant={pageNumber === currentProductPage ? "default" : "outline"} size="sm" className={pageNumber === currentProductPage ? "bg-sky-600 hover:bg-sky-700" : "bg-white"} onClick={() => setProductPage(pageNumber)}>{pageNumber}</Button>)}<Button variant="outline" size="sm" disabled={currentProductPage === productTotalPages} onClick={() => setProductPage(currentProductPage + 1)}>{t("nextPage")}<ChevronLeft className="h-4 w-4 ms-1 rtl:rotate-180" /></Button><span className="ms-2 text-xs text-muted-foreground">{t("storeProductsPageSummary").replace("{page}", String(currentProductPage)).replace("{total}", String(productTotalPages))}</span></div>}
          </>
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

        </Tabs>
      </div>

      {productWizard}
      <BarcodeCameraScanner
        open={compositeScannerOpen}
        onOpenChange={setCompositeScannerOpen}
        onDetected={handleCompositeBarcodeDetected}
      />

      {/* نافذة إضافة/تعديل صنف */}
      {false && (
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
              capture="environment"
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
                  step="any"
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
	            <div className="flex items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50/60 p-3"><div><Label className="text-rose-800">{t("storeAllowDeferredSale")}</Label><p className="text-[11px] text-rose-800/70">{t("storeAllowDeferredSaleHint")}</p></div><Switch checked={form.allowDeferredSale} onCheckedChange={(value) => setForm((current) => ({ ...current, allowDeferredSale: value }))} /></div>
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
              {(!categories || categories?.length === 0) && (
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
      )}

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
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-white/85 text-center">
                  <Loader2 className="w-6 h-6 animate-spin text-sky-500" />
                  <span className="px-2 text-[10px] font-bold text-sky-800">{t(catImageUploadStage === "compressing" ? "storeImageCompressing" : "storeImageUploading")}</span>
                </div>
              )}
            </div>
            <input
              ref={catFileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              capture="environment"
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

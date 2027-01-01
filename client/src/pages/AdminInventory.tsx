import AdminLayout from "@/components/AdminLayout";
import BarcodeCameraScanner from "@/components/BarcodeCameraScanner";
import { DataTableToolbar } from "@/components/DataTableToolbar";
import ExternalInventoryAudit from "@/components/ExternalInventoryAudit";
import NegativeStockSalesReport from "@/components/NegativeStockSalesReport";
import UnitConsumptionReport from "@/components/UnitConsumptionReport";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useLanguage } from "@/contexts/LanguageContext";
import { trpc } from "@/lib/trpc";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Barcode,
  Boxes,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Download,
  FileSpreadsheet,
  ScanLine,
  CloudCog,
  History,
  Infinity,
  Loader2,
  MessageCircle,
  PackageCheck,
  PackageOpen,
  PackageX,
  Plus,
  Printer,
  RefreshCw,
  Scale,
  ShoppingCart,
  Trash2,
  Truck,
  Upload,
  XCircle,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

type PurchaseLine = { productId: string; quantity: string; purchaseUnitLabel: string; unitCost: string };
type ExcelImportRow = {
  rowNumber: number;
  barcode: string;
  countedQuantity: number | null;
  note: string;
  productId: number | null;
  productName: string | null;
  error: string | null;
};
type ProductCatalogImportRow = {
  rowNumber: number;
  name: string;
  nameEn: string | null;
  productCode: string | null;
  barcode: string | null;
  category: string | null;
  taxCategory: "vat" | "excise" | "exempt";
  taxType: "inclusive" | "exclusive" | "exempt";
  costPrice: string | null;
  price: string;
  stockQuantity: number | null;
  unitLabel: string | null;
  isActive: boolean;
  error: string | null;
};

const emptyPurchaseLine = (): PurchaseLine => ({ productId: "", quantity: "", purchaseUnitLabel: "", unitCost: "" });
const inventoryTabs = ["overview", "movements", "externalAudit", "negativeSales", "unitConsumption", "purchases", "count"] as const;

export function inventoryTabFromSearch(search: string): (typeof inventoryTabs)[number] {
  try {
    const requested = new URLSearchParams(search).get("tab");
    return inventoryTabs.includes(requested as (typeof inventoryTabs)[number])
      ? (requested as (typeof inventoryTabs)[number])
      : "overview";
  } catch {
    return "overview";
  }
}

const movementStyles: Record<string, string> = {
  opening: "bg-sky-50 text-sky-700 border-sky-200",
  purchase: "bg-emerald-50 text-emerald-700 border-emerald-200",
  sale: "bg-violet-50 text-violet-700 border-violet-200",
  adjustment_in: "bg-teal-50 text-teal-700 border-teal-200",
  adjustment_out: "bg-rose-50 text-rose-700 border-rose-200",
  stock_count: "bg-amber-50 text-amber-700 border-amber-200",
  return: "bg-cyan-50 text-cyan-700 border-cyan-200",
};

const purchaseStatusKeys = {
  draft: "purchaseStatusDraft",
  sent: "purchaseStatusSent",
  confirmed: "purchaseStatusConfirmed",
  partially_received: "purchaseStatusPartial",
  received: "purchaseStatusReceived",
  cancelled: "inventoryCancelled",
} as const;

const purchaseStatusStyles: Record<string, string> = {
  draft: "bg-amber-100 text-amber-700 hover:bg-amber-100",
  sent: "bg-sky-100 text-sky-700 hover:bg-sky-100",
  confirmed: "bg-violet-100 text-violet-700 hover:bg-violet-100",
  partially_received: "bg-orange-100 text-orange-700 hover:bg-orange-100",
  received: "bg-emerald-100 text-emerald-700 hover:bg-emerald-100",
  cancelled: "bg-slate-100 text-slate-600 hover:bg-slate-100",
};
const invoiceWhatsAppStatusStyles: Record<string, string> = {
  not_sent: "border-slate-200 bg-slate-50 text-slate-600",
  sent: "border-emerald-200 bg-emerald-50 text-emerald-700",
  failed: "border-rose-200 bg-rose-50 text-rose-700",
  skipped: "border-amber-200 bg-amber-50 text-amber-700",
};
const invoiceWhatsAppStatusKeys = {
  not_sent: "purchaseInvoiceWhatsAppNotSent",
  sent: "purchaseInvoiceWhatsAppSent",
  failed: "purchaseInvoiceWhatsAppFailed",
  skipped: "purchaseInvoiceWhatsAppSkipped",
} as const;

function formatDate(value: Date | string | null | undefined, locale: string) {
  if (!value) return "—";
  return new Date(value).toLocaleString(locale === "ar" ? "ar-BH" : "en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export default function AdminInventory() {
  const { t, language, dir } = useLanguage();
  const utils = trpc.useUtils();
  const [activeTab, setActiveTab] = useState<(typeof inventoryTabs)[number]>(() =>
    inventoryTabFromSearch(typeof window !== "undefined" ? window.location.search : "")
  );
  const [movementProduct, setMovementProduct] = useState("all");
  const [movementType, setMovementType] = useState("all");
  const [movementSearch, setMovementSearch] = useState("");
  const [purchaseSearch, setPurchaseSearch] = useState("");
  const [purchaseStatusFilter, setPurchaseStatusFilter] = useState("all");
  const [purchaseOpen, setPurchaseOpen] = useState(false);
  const [purchaseSupplier, setPurchaseSupplier] = useState("");
  const [purchaseSupplierPhone, setPurchaseSupplierPhone] = useState("");
  const [purchaseNotes, setPurchaseNotes] = useState("");
  const [purchaseSource, setPurchaseSource] = useState<"manual" | "low_stock">("manual");
  const [purchaseLines, setPurchaseLines] = useState<PurchaseLine[]>([emptyPurchaseLine()]);
  const [partialReceiveOrderId, setPartialReceiveOrderId] = useState<number | null>(null);
  const [partialReceiveQuantities, setPartialReceiveQuantities] = useState<Record<number, string>>({});
  const [adjustProduct, setAdjustProduct] = useState("");
  const [adjustQuantity, setAdjustQuantity] = useState("");
  const [adjustNote, setAdjustNote] = useState("");
  const [countProduct, setCountProduct] = useState("");
  const [countQuantity, setCountQuantity] = useState("");
  const [countNote, setCountNote] = useState("");
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerTarget, setScannerTarget] = useState<"count" | "adjust">("count");
  const [excelOpen, setExcelOpen] = useState(false);
  const [excelRows, setExcelRows] = useState<ExcelImportRow[]>([]);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [catalogRows, setCatalogRows] = useState<ProductCatalogImportRow[]>([]);
  const [isParsingExcel, setIsParsingExcel] = useState(false);
  const [isParsingCatalog, setIsParsingCatalog] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);
  const excelInputRef = useRef<HTMLInputElement>(null);
  const catalogInputRef = useRef<HTMLInputElement>(null);

  const { data: summary = [], isLoading: isSummaryLoading } = trpc.store.inventory.summary.useQuery();
  const movementInput = useMemo(
    () => ({
      productId: movementProduct === "all" ? undefined : Number(movementProduct),
      movementType:
        movementType === "all"
          ? undefined
          : (movementType as
              | "opening"
              | "purchase"
              | "sale"
              | "adjustment_in"
              | "adjustment_out"
              | "stock_count"
              | "return"),
      limit: 150,
    }),
    [movementProduct, movementType]
  );
  const { data: movements = [], isLoading: isMovementsLoading } = trpc.store.inventory.movements.useQuery(movementInput);
  const { data: purchaseOrders = [], isLoading: isPurchaseLoading } = trpc.store.purchaseOrders.list.useQuery();
  const { data: branchList = [] } = trpc.branches.list.useQuery();
  const { data: lowStockSuggestions = [] } = trpc.store.purchaseOrders.lowStockSuggestions.useQuery();
  const { data: purchaseReport } = trpc.store.purchaseOrders.report.useQuery(undefined, { refetchInterval: 30000 });

  const refreshInventory = () => {
    utils.store.inventory.summary.invalidate();
    utils.store.inventory.movements.invalidate();
    utils.store.purchaseOrders.list.invalidate();
    utils.store.purchaseOrders.report.invalidate();
    utils.store.purchaseOrders.lowStockSuggestions.invalidate();
  };
  const createPurchaseMutation = trpc.store.purchaseOrders.create.useMutation({
    onSuccess: ({ reference }) => {
      toast.success(`${t("inventoryPurchaseCreated")} ${reference}`);
      setPurchaseOpen(false);
      setPurchaseSupplier("");
      setPurchaseSupplierPhone("");
      setPurchaseNotes("");
      setPurchaseSource("manual");
      setPurchaseLines([emptyPurchaseLine()]);
      refreshInventory();
    },
    onError: (error) => toast.error(error.message),
  });
  const autoCreateLowStockMutation = trpc.store.purchaseOrders.autoCreateLowStock.useMutation({
    onSuccess: ({ created }) => {
      if (created.length > 0) {
        toast.success(`${t("purchaseAutoCreated")} (${created.length})`);
        refreshInventory();
      }
    },
    onError: (error) => toast.error(error.message),
  });
  const autoSyncStarted = useRef(false);
  useEffect(() => {
    if (autoSyncStarted.current) return;
    autoSyncStarted.current = true;
    autoCreateLowStockMutation.mutate();
  }, []);
  const receivePurchaseMutation = trpc.store.purchaseOrders.receive.useMutation({
    onSuccess: () => {
      toast.success(t("inventoryPurchaseReceived"));
      refreshInventory();
    },
    onError: (error) => toast.error(error.message),
  });
  const confirmPurchaseMutation = trpc.store.purchaseOrders.confirm.useMutation({
    onSuccess: () => {
      toast.success(t("purchaseConfirm"));
      refreshInventory();
    },
    onError: (error) => toast.error(error.message),
  });
  const resendWhatsAppMutation = trpc.store.purchaseOrders.resendWhatsApp.useMutation({
    onSuccess: () => { toast.success(t("purchaseWhatsAppResent")); refreshInventory(); },
    onError: (error) => toast.error(error.message),
  });
  const convertPurchaseMutation = trpc.store.purchaseOrders.convertToInvoice.useMutation({
    onSuccess: ({ invoiceNumber, alreadyConverted, invoicePdfUrl, invoiceWhatsappStatus }) => { toast.success(`${alreadyConverted ? t("purchaseAlreadyConverted") : t("purchaseConverted")} ${invoiceNumber}`); if (invoiceWhatsappStatus === "sent") toast.success("تم إرسال فاتورة PDF للمورد عبر واتساب"); else if (invoiceWhatsappStatus === "failed") toast.warning("تم إنشاء الفاتورة، لكن تعذر إرسالها عبر واتساب"); else toast.info("تم إنشاء الفاتورة دون إرسالها لعدم توفر رقم المورد"); refreshInventory(); if (invoicePdfUrl) window.open(invoicePdfUrl, "_blank", "noopener,noreferrer"); },
    onError: (error) => toast.error(error.message),
  });
  const partialReceiveMutation = trpc.store.purchaseOrders.receive.useMutation({
    onSuccess: () => { toast.success(t("purchasePartialReceived")); setPartialReceiveOrderId(null); setPartialReceiveQuantities({}); refreshInventory(); },
    onError: (error) => toast.error(error.message),
  });
  const cancelPurchaseMutation = trpc.store.purchaseOrders.cancel.useMutation({
    onSuccess: () => {
      toast.success(t("inventoryPurchaseCancelled"));
      refreshInventory();
    },
    onError: (error) => toast.error(error.message),
  });
  const adjustMutation = trpc.store.inventory.adjust.useMutation({
    onSuccess: () => {
      toast.success(t("inventoryAdjustmentSaved"));
      setAdjustQuantity("");
      setAdjustNote("");
      refreshInventory();
    },
    onError: (error) => toast.error(error.message),
  });
  const countMutation = trpc.store.inventory.count.useMutation({
    onSuccess: () => {
      toast.success(t("inventoryCountSaved"));
      setCountQuantity("");
      setCountNote("");
      refreshInventory();
    },
    onError: (error) => toast.error(error.message),
  });
  const importCountsMutation = trpc.store.inventory.importCounts.useMutation({
    onSuccess: () => {
      toast.success(t("inventoryExcelApplied"));
      setExcelRows([]);
      setExcelOpen(false);
      refreshInventory();
    },
    onError: (error) => toast.error(error.message),
  });
  const importProductsMutation = trpc.store.inventory.importProducts.useMutation({
    onSuccess: ({ created, updated, skipped }) => {
      toast.success(language === "ar" ? `تم استيراد الكتالوج: ${created} جديد، ${updated} محدث، ${skipped} متجاوز` : `Catalog imported: ${created} new, ${updated} updated, ${skipped} skipped`);
      setCatalogOpen(false);
      setCatalogRows([]);
      refreshInventory();
      void utils.store.listAll.invalidate();
    },
    onError: (error) => toast.error(error.message),
  });

  const tracked = summary.filter((product) => product.isTracked);
  const lowStock = tracked.filter((product) => product.reorderPoint != null && (product.stockQuantity ?? 0) <= product.reorderPoint);
  const outOfStock = tracked.filter((product) => product.stockQuantity != null && product.stockQuantity <= 0);
  const unlimited = summary.filter((product) => !product.isTracked);

  const openNewPurchase = () => {
    if (lowStockSuggestions.length > 0) {
      const first = lowStockSuggestions[0];
      setPurchaseSupplier(first.supplierName ?? "");
      setPurchaseSupplierPhone(first.supplierPhone ?? "");
      setPurchaseSource("low_stock");
      setPurchaseLines(lowStockSuggestions.map((item) => ({ productId: String(item.productId), quantity: String(item.suggestedQuantity), purchaseUnitLabel: item.suggestedUnitLabel ?? "", unitCost: item.unitCost ? String(item.unitCost) : "" })));
    } else {
      setPurchaseSource("manual");
      setPurchaseLines([emptyPurchaseLine()]);
    }
    setPurchaseOpen(true);
  };

  const openPartialReceive = (order: (typeof purchaseOrders)[number]) => {
    setPartialReceiveOrderId(order.id);
    setPartialReceiveQuantities(Object.fromEntries(order.items.map((item) => [item.id, item.quantity - item.receivedQuantity > 0 ? "" : "0"])));
  };
  const submitPartialReceive = () => {
    if (partialReceiveOrderId == null) return;
    const items = Object.entries(partialReceiveQuantities).map(([itemId, quantity]) => ({ itemId: Number(itemId), quantity: Number(quantity) || 0 })).filter((item) => item.quantity > 0);
    if (!items.length) { toast.error(t("purchasePartialRequired")); return; }
    partialReceiveMutation.mutate({ id: partialReceiveOrderId, items });
  };

  const submitPurchase = () => {
    const items = purchaseLines
      .filter((line) => line.productId && Number(line.quantity) > 0)
      .map((line) => ({
        productId: Number(line.productId),
        quantity: Number(line.quantity),
        purchaseUnitLabel: line.purchaseUnitLabel.trim() || null,
        unitCost: line.unitCost.trim() ? Number(line.unitCost) : null,
      }));
    if (items.length === 0) {
      toast.error(t("inventoryPurchaseItemsRequired"));
      return;
    }
    createPurchaseMutation.mutate({
      supplierName: purchaseSupplier.trim() || null,
      supplierPhone: purchaseSupplierPhone.trim() || null,
      source: purchaseSource,
      notes: purchaseNotes.trim() || null,
      items,
    });
  };

  const submitAdjustment = () => {
    if (!adjustProduct || !Number.isInteger(Number(adjustQuantity)) || Number(adjustQuantity) === 0) {
      toast.error(t("inventoryAdjustmentRequired"));
      return;
    }
    adjustMutation.mutate({
      productId: Number(adjustProduct),
      quantityChange: Number(adjustQuantity),
      note: adjustNote.trim() || null,
    });
  };

  const submitCount = () => {
    if (!countProduct || !Number.isInteger(Number(countQuantity)) || Number(countQuantity) < 0) {
      toast.error(t("inventoryCountRequired"));
      return;
    }
    countMutation.mutate({
      productId: Number(countProduct),
      countedQuantity: Number(countQuantity),
      note: countNote.trim() || null,
    });
  };

  const updatePurchaseLine = (index: number, patch: Partial<PurchaseLine>) => {
    setPurchaseLines((lines) => lines.map((line, lineIndex) => (lineIndex === index ? { ...line, ...patch } : line)));
  };

  const openBarcodeScanner = (target: "count" | "adjust") => {
    setScannerTarget(target);
    setScannerOpen(true);
  };

  const handleBarcodeDetected = (barcode: string) => {
    const normalizedBarcode = barcode.trim().toLowerCase();
    const product = summary.find((item) => item.barcode?.trim().toLowerCase() === normalizedBarcode);
    if (!product) {
      toast.error(`${t("inventoryBarcodeNotFound")}: ${barcode}`);
      return;
    }
    if (scannerTarget === "count") {
      setCountProduct(String(product.id));
    } else {
      setAdjustProduct(String(product.id));
    }
    toast.success(`${t("inventoryBarcodeMatched")}: ${product.name}`);
  };

  const exportInventoryExcel = async () => {
    if (summary.length === 0) return;
    setIsExportingExcel(true);
    try {
      const XLSX = await import("xlsx");
      const rows = summary.map((product) => ({
        [language === "ar" ? "الباركود" : "Barcode"]: product.barcode ?? "",
        [language === "ar" ? "الصنف" : "Product"]: product.name,
        [language === "ar" ? "الكمية الحالية" : "Current quantity"]: product.stockQuantity ?? "",
        [language === "ar" ? "حالة التتبع" : "Tracking status"]: product.isTracked ? (language === "ar" ? "مُتتبّع" : "Tracked") : (language === "ar" ? "غير محدود" : "Unlimited"),
        [language === "ar" ? "آخر حركة" : "Last movement"]: product.lastMovement ? formatDate(product.lastMovement.createdAt, language) : "",
      }));
      const ws = XLSX.utils.json_to_sheet(rows);
      ws["!cols"] = [{ wch: 22 }, { wch: 32 }, { wch: 18 }, { wch: 18 }, { wch: 24 }];
      const wb = XLSX.utils.book_new();
      if (language === "ar") wb.Workbook = { Views: [{ RTL: true }] };
      XLSX.utils.book_append_sheet(wb, ws, language === "ar" ? "المخزون" : "Inventory");
      XLSX.writeFile(wb, `inventory-${new Date().toISOString().slice(0, 10)}.xlsx`);
    } catch {
      toast.error(t("error"));
    } finally {
      setIsExportingExcel(false);
    }
  };

  const downloadExcelTemplate = async () => {
    try {
      const XLSX = await import("xlsx");
      const row = language === "ar"
        ? { "الباركود": "", "الكمية الفعلية": "", "ملاحظة": "" }
        : { Barcode: "", "Actual quantity": "", Note: "" };
      const ws = XLSX.utils.json_to_sheet([row]);
      ws["!cols"] = [{ wch: 22 }, { wch: 18 }, { wch: 44 }];
      const wb = XLSX.utils.book_new();
      if (language === "ar") wb.Workbook = { Views: [{ RTL: true }] };
      XLSX.utils.book_append_sheet(wb, ws, language === "ar" ? "الجرد" : "Stock count");
      XLSX.writeFile(wb, `inventory-import-template-${language}.xlsx`);
    } catch {
      toast.error(t("error"));
    }
  };

  const readExcelCell = (record: Record<string, unknown>, aliases: string[]) => {
    const matchedKey = Object.keys(record).find((key) => aliases.includes(key.trim().toLowerCase()));
    return matchedKey ? record[matchedKey] : undefined;
  };

  const parseExcelFile = async (file: File) => {
    const allowedMimeTypes = new Set([
      "",
      "application/octet-stream",
      "application/vnd.ms-excel",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ]);
    const maxExcelBytes = 5 * 1024 * 1024;
    if (!/\.(xlsx|xls)$/i.test(file.name) || !allowedMimeTypes.has(file.type)) {
      toast.error(t("inventoryExcelInvalidFile"));
      return;
    }
    if (file.size > maxExcelBytes) {
      toast.error("حجم ملف Excel يتجاوز الحد الآمن (5MB).");
      return;
    }
    setIsParsingExcel(true);
    try {
      const XLSX = await import("xlsx");
      const workbook = XLSX.read(await file.arrayBuffer(), {
        type: "array",
        cellFormula: false,
        cellHTML: false,
        cellNF: false,
        cellStyles: false,
        bookVBA: false,
        WTF: false,
      });
      const firstSheetName = workbook.SheetNames[0];
      const firstSheet = firstSheetName ? workbook.Sheets[firstSheetName] : undefined;
      if (!firstSheet) {
        toast.error(t("inventoryExcelNoRows"));
        return;
      }
      const sourceRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, { defval: "" });
      if (sourceRows.length === 0) {
        toast.error(t("inventoryExcelNoRows"));
        return;
      }
      if (sourceRows.length > 500) {
        toast.error("الحد الأقصى للاستيراد هو 500 صف.");
        return;
      }
      const usedBarcodes = new Set<string>();
      const parsedRows: ExcelImportRow[] = sourceRows.map((record, index) => {
        const barcode = String(readExcelCell(record, ["الباركود", "barcode", "bar code", "sku"]) ?? "").trim();
        const rawQuantity = readExcelCell(record, ["الكمية الفعلية", "actual quantity", "quantity", "qty", "الكمية"]);
        const rawNote = readExcelCell(record, ["ملاحظة", "note", "notes"]);
        const countedQuantity = rawQuantity === "" || rawQuantity == null ? null : Number(rawQuantity);
        const normalizedBarcode = barcode.toLowerCase();
        let error: string | null = null;
        if (!barcode) error = t("inventoryExcelBarcodeRequired");
        else if (usedBarcodes.has(normalizedBarcode)) error = t("inventoryExcelDuplicateBarcode");
        else if (!Number.isInteger(countedQuantity) || (countedQuantity ?? -1) < 0) error = t("inventoryExcelQuantityInvalid");
        const product = !error ? summary.find((item) => item.barcode?.trim().toLowerCase() === normalizedBarcode) : undefined;
        if (!error && !product) error = t("inventoryExcelProductNotFound");
        if (barcode) usedBarcodes.add(normalizedBarcode);
        return {
          rowNumber: index + 2,
          barcode,
          countedQuantity,
          note: String(rawNote ?? "").trim().slice(0, 500),
          productId: product?.id ?? null,
          productName: product?.name ?? null,
          error,
        };
      });
      setExcelRows(parsedRows);
      setExcelOpen(true);
    } catch {
      toast.error(t("inventoryExcelInvalidFile"));
    } finally {
      setIsParsingExcel(false);
      if (excelInputRef.current) excelInputRef.current.value = "";
    }
  };

  const applyExcelImport = () => {
    if (excelRows.length === 0 || excelRows.some((row) => row.error || row.productId == null || row.countedQuantity == null)) return;
    importCountsMutation.mutate({
      items: excelRows.map((row) => ({
        productId: row.productId!,
        countedQuantity: row.countedQuantity!,
        note: row.note || null,
      })),
    });
  };
  const parseCatalogFile = async (file: File) => {
    if (!/\.(xlsx|xls)$/i.test(file.name) || file.size > 10 * 1024 * 1024) {
      toast.error(language === "ar" ? "اختر ملف Excel صالحاً لا يتجاوز 10MB." : "Choose a valid Excel file under 10MB.");
      return;
    }
    setIsParsingCatalog(true);
    try {
      const XLSX = await import("xlsx");
      const workbook = XLSX.read(await file.arrayBuffer(), { type: "array", cellFormula: false, cellHTML: false, cellStyles: false });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      if (!sheet) throw new Error("empty");
      const records = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
      const cell = (record: Record<string, unknown>, aliases: string[]) => {
        const key = Object.keys(record).find((item) => aliases.includes(item.trim().toLowerCase()));
        return key ? record[key] : "";
      };
      const text = (value: unknown) => String(value ?? "").replace(/\s+/g, " ").trim();
      const numberText = (value: unknown) => {
        const valueText = text(value).replace(",", ".");
        const parsed = Number(valueText);
        return valueText && Number.isFinite(parsed) ? parsed.toFixed(3) : "";
      };
      const seen = new Set<string>();
      const rows: ProductCatalogImportRow[] = records.slice(0, 6000).map((record, index) => {
        const name = text(cell(record, ["الاسم", "name", "product", "الصنف"]));
        const barcode = text(cell(record, ["الباركود", "barcode", "bar code"])) || null;
        const productCode = text(cell(record, ["الرمز", "product code", "code", "sku"])) || null;
        const costPrice = numberText(cell(record, ["التكلفة", "cost", "cost price"]));
        const price = numberText(cell(record, ["سعر البيع", "sale price", "price", "selling price"]));
        const taxText = text(cell(record, ["طريقة الضريبة", "tax type", "tax method"]));
        const taxType = /معف|exempt/i.test(taxText) ? "exempt" : /خارج|مستثنى|استثناء|exclusive/i.test(taxText) ? "exclusive" : "inclusive";
        const taxCategory = taxType === "exempt" ? "exempt" : "vat";
        const rawStock = text(cell(record, ["الكمية", "quantity", "stock", "qty"]));
        const parsedStock = rawStock === "" ? null : Number(rawStock.replace(",", "."));
        const identity = barcode || productCode || `row-${index}`;
        let error: string | null = null;
        if (!name) error = language === "ar" ? "اسم الصنف مطلوب" : "Name is required";
        else if (!price || Number(price) < 0) error = language === "ar" ? "سعر البيع غير صالح" : "Invalid sale price";
        else if (costPrice === "" || Number(costPrice) < 0) error = language === "ar" ? "التكلفة غير صالحة" : "Invalid cost";
        else if (parsedStock != null && !Number.isFinite(parsedStock)) error = language === "ar" ? "الكمية غير صالحة" : "Invalid quantity";
        else if (seen.has(identity)) error = language === "ar" ? "باركود أو رمز مكرر في الملف" : "Duplicate barcode or code";
        seen.add(identity);
        return { rowNumber: index + 2, name, nameEn: text(cell(record, ["الاسم بالإنجليزية", "nameen", "name en", "english name"])) || null, productCode, barcode, category: text(cell(record, ["الفئات الأساسية", "category", "categories"])) || null, taxCategory, taxType, costPrice: costPrice || null, price, stockQuantity: parsedStock == null ? null : parsedStock, unitLabel: text(cell(record, ["الوحدة", "unit", "unit label"])) || null, isActive: false, error };
      });
      setCatalogRows(rows);
      setCatalogOpen(true);
    } catch {
      toast.error(language === "ar" ? "تعذر قراءة ملف الكتالوج." : "Could not read catalog file.");
    } finally {
      setIsParsingCatalog(false);
      if (catalogInputRef.current) catalogInputRef.current.value = "";
    }
  };
  const validCatalogRows = catalogRows.filter((row) => !row.error);
  const invalidCatalogRows = catalogRows.length - validCatalogRows.length;
  const applyCatalogImport = () => {
    if (!catalogRows.length || invalidCatalogRows > 0) return;
    importProductsMutation.mutate({ rows: validCatalogRows.map(({ error: _error, rowNumber: _rowNumber, ...row }) => row) });
  };
  const validExcelRows = excelRows.filter((row) => !row.error && row.productId != null && row.countedQuantity != null);
  const invalidExcelRows = excelRows.length - validExcelRows.length;
  const isExcelReady = excelRows.length > 0 && invalidExcelRows === 0;
  const purchaseTotals = purchaseLines.reduce(
    (totals, line) => {
      const quantity = Number(line.quantity) || 0;
      const unitCost = Number(line.unitCost) || 0;
      totals.quantity += quantity;
      totals.value += quantity * unitCost;
      return totals;
    },
    { quantity: 0, value: 0 },
  );
  const filteredMovements = useMemo(() => {
    const query = movementSearch.trim().toLocaleLowerCase();
    if (!query) return movements;
    return movements.filter((movement) =>
      [movement.productName, movement.note, movement.movementType, String(movement.productId)]
        .filter(Boolean)
        .some((value) => String(value).toLocaleLowerCase().includes(query))
    );
  }, [movementSearch, movements]);
  const filteredPurchaseOrders = useMemo(() => {
    const query = purchaseSearch.trim().toLocaleLowerCase();
    return purchaseOrders.filter((order) => {
      if (purchaseStatusFilter !== "all" && order.status !== purchaseStatusFilter) return false;
      if (!query) return true;
      return [order.reference, order.supplierName, order.invoiceNumber]
        .filter(Boolean)
        .some((value) => String(value).toLocaleLowerCase().includes(query));
    });
  }, [purchaseOrders, purchaseSearch, purchaseStatusFilter]);

  const selectInventoryTab = (tab: string) => {
    const nextTab = inventoryTabs.includes(tab as (typeof inventoryTabs)[number])
      ? (tab as (typeof inventoryTabs)[number])
      : "overview";
    setActiveTab(nextTab);
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (nextTab === "overview") params.delete("tab");
    else params.set("tab", nextTab);
    const query = params.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
  };

  useEffect(() => {
    const syncTabFromAddress = () => setActiveTab(inventoryTabFromSearch(window.location.search));
    window.addEventListener("popstate", syncTabFromAddress);
    return () => window.removeEventListener("popstate", syncTabFromAddress);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("action") !== "print") return;

    const printTimer = window.setTimeout(() => {
      window.print();
      params.delete("action");
      const nextSearch = params.toString();
      window.history.replaceState(null, "", `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}`);
    }, 250);

    return () => window.clearTimeout(printTimer);
  }, []);

  return (
    <AdminLayout>
      <div className="p-4 md:p-6 space-y-6" dir={dir}>
        <div
          style={{ ["--section-grad" as string]: "var(--grad-inventory)" }}
          className="section-hero p-6 shadow-lg shadow-emerald-200/60 flex flex-wrap items-center justify-between gap-4"
        >
          <div className="absolute -top-10 -start-10 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
          <div className="absolute -bottom-14 end-10 h-44 w-44 rounded-full bg-cyan-200/20 blur-3xl" />
          <div className="relative">
            <div className="flex items-center gap-3">
              <span className="section-hero-icon"><Boxes className="h-6 w-6" /></span>
              <div>
                <h1 className="text-2xl font-bold">{t("inventoryNav")}</h1>
                <p className="text-sm mt-1 text-emerald-50">{t("inventorySubtitle")}</p>
              </div>
            </div>
          </div>
          <div className="relative flex flex-wrap gap-2">
            <input
              ref={excelInputRef}
              type="file"
              accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) parseExcelFile(file);
              }}
            />
            <input
              ref={catalogInputRef}
              type="file"
              accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
              className="hidden"
              onChange={(event) => { const file = event.target.files?.[0]; if (file) parseCatalogFile(file); }}
            />
            <Button variant="secondary" className="bg-white/95 text-emerald-800 hover:bg-white" disabled={isExportingExcel || summary.length === 0} onClick={exportInventoryExcel}>
              {isExportingExcel ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} {t("inventoryExportExcel")}
            </Button>
            <Button variant="secondary" className="bg-white/95 text-emerald-800 hover:bg-white" disabled={isParsingExcel} onClick={() => excelInputRef.current?.click()}>
              {isParsingExcel ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} {t("inventoryImportExcel")}
            </Button>
            <Button variant="secondary" className="bg-white/95 text-blue-800 hover:bg-white" disabled={isParsingCatalog} onClick={() => catalogInputRef.current?.click()}>
              {isParsingCatalog ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4" />} {language === "ar" ? "استيراد كتالوج الأصناف" : "Import product catalog"}
            </Button>
            <Button variant="secondary" className="bg-white/95 text-emerald-800 hover:bg-white" onClick={() => window.print()}>
              <Printer className="h-4 w-4" /> {t("inventoryPrintBarcodes")}
            </Button>
            <Button variant="secondary" className="bg-white/95 text-emerald-800 hover:bg-white" onClick={() => { selectInventoryTab("count"); openBarcodeScanner("count"); }}>
              <ScanLine className="h-4 w-4" /> {t("inventoryScanBarcode")}
            </Button>
            <Button className="bg-emerald-950 text-white hover:bg-emerald-900" onClick={openNewPurchase}>
              <Plus className="h-4 w-4" /> {t("inventoryNewPurchase")}
            </Button>
          </div>
        </div>

        <Tabs value={activeTab} onValueChange={selectInventoryTab} className="space-y-5">
          <TabsList className="h-auto w-full justify-start overflow-x-auto rounded-2xl bg-emerald-50/80 p-1.5 print:hidden">
            <TabsTrigger value="overview" className="rounded-xl px-4 py-2.5 gap-2"><PackageOpen className="h-4 w-4" />{t("inventoryOverview")}</TabsTrigger>
            <TabsTrigger value="movements" className="rounded-xl px-4 py-2.5 gap-2"><History className="h-4 w-4" />{t("inventoryMovements")}</TabsTrigger>
            <TabsTrigger value="externalAudit" className="rounded-xl px-4 py-2.5 gap-2"><CloudCog className="h-4 w-4" />{language === "ar" ? "تدقيق المخزون الخارجي" : "External audit"}</TabsTrigger>
            <TabsTrigger value="negativeSales" className="rounded-xl px-4 py-2.5 gap-2"><PackageX className="h-4 w-4" />{language === "ar" ? "مبيعات الرصيد السالب" : "Negative stock sales"}</TabsTrigger>
            <TabsTrigger value="unitConsumption" className="rounded-xl px-4 py-2.5 gap-2"><Scale className="h-4 w-4" />{language === "ar" ? "استهلاك الوحدات" : "Unit consumption"}</TabsTrigger>
            <TabsTrigger value="purchases" className="rounded-xl px-4 py-2.5 gap-2"><Truck className="h-4 w-4" />{t("inventoryPurchaseOrders")}</TabsTrigger>
            <TabsTrigger value="count" className="rounded-xl px-4 py-2.5 gap-2"><ClipboardCheck className="h-4 w-4" />{t("inventoryCountAndAdjust")}</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="space-y-5 m-0">
            <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
              {[
                { label: t("inventoryTrackedProducts"), value: tracked.length, icon: PackageCheck, tone: "from-emerald-500 to-teal-600", hint: t("inventoryTrackedProductsHint") },
                { label: t("inventoryLowStock"), value: lowStock.length, icon: ArrowDownToLine, tone: "from-amber-500 to-orange-500", hint: t("inventoryLowStockHint") },
                { label: t("inventoryOutOfStock"), value: outOfStock.length, icon: PackageX, tone: "from-rose-500 to-red-600", hint: t("inventoryOutOfStockHint") },
                { label: t("inventoryUnlimited"), value: unlimited.length, icon: Infinity, tone: "from-sky-500 to-cyan-600", hint: t("inventoryUnlimitedHint") },
              ].map((metric) => (
                <Card key={metric.label} className="overflow-hidden border-0 shadow-sm">
                  <CardContent className="p-0">
                    <div className={`h-1.5 bg-gradient-to-r ${metric.tone}`} />
                    <div className="p-4 flex items-start justify-between gap-3">
                      <div><p className="text-sm text-muted-foreground">{metric.label}</p><p className="mt-1 text-3xl font-black tracking-tight">{metric.value}</p><p className="mt-1 text-xs text-muted-foreground">{metric.hint}</p></div>
                      <span className={`grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br ${metric.tone} text-white shadow-lg`}><metric.icon className="h-5 w-5" /></span>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>

            <Card className="border-emerald-100 shadow-sm">
              <div className="flex items-center justify-between gap-3 p-5 border-b border-emerald-50">
                <div><h2 className="font-bold text-lg">{t("inventoryCurrentBalances")}</h2><p className="text-sm text-muted-foreground">{t("inventoryCurrentBalancesHint")}</p></div>
                <Button variant="outline" size="sm" className="print:hidden" onClick={refreshInventory}><RefreshCw className="h-4 w-4" />{t("inventoryRefresh")}</Button>
              </div>
              <CardContent className="p-5">
                {isSummaryLoading ? (
                  <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">{Array.from({ length: 6 }).map((_, index) => <div key={index} className="h-36 rounded-2xl bg-muted animate-pulse" />)}</div>
                ) : summary.length === 0 ? (
                  <div className="py-14 text-center text-muted-foreground"><Boxes className="h-10 w-10 mx-auto mb-3 opacity-30" /><p>{t("inventoryNoProducts")}</p></div>
                ) : (
                  <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
                    {summary.map((product) => {
                      const quantity = product.stockQuantity;
                      const isOut = product.isTracked && quantity === 0;
                      const isLow = product.isTracked && product.reorderPoint != null && (quantity ?? 0) <= product.reorderPoint;
                      return (
                        <div key={product.id} className="group relative overflow-hidden rounded-2xl border border-border bg-card p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg print:break-inside-avoid">
                          <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500" />
                          <div className="flex gap-3">
                            <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-emerald-50 grid place-items-center text-emerald-600">
                              {product.imageUrl ? <img src={product.imageUrl} alt="" className="h-full w-full object-cover" /> : <PackageOpen className="h-7 w-7" />}
                            </div>
                            <div className="min-w-0 flex-1"><div className="flex items-start justify-between gap-2"><h3 className="font-bold leading-5 line-clamp-2">{product.name}</h3>{product.isTracked ? (isOut ? <Badge className="bg-rose-100 text-rose-700 hover:bg-rose-100">{t("inventoryOut")}</Badge> : isLow ? <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100">{t("inventoryLow")}</Badge> : <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100">{t("inventoryAvailable")}</Badge>) : <Badge variant="secondary">{t("inventoryUnlimitedShort")}</Badge>}</div>
                              <p className="mt-1 text-xs text-muted-foreground">{product.category ?? t("inventoryUncategorized")}</p>
                              <div className="mt-3 flex items-end justify-between"><div><p className="text-xs text-muted-foreground">{t("inventoryBalance")}</p><p className={`text-2xl font-black ${isOut ? "text-rose-600" : isLow ? "text-amber-600" : "text-emerald-700"}`}>{product.isTracked ? quantity : "∞"}</p></div>{product.barcode && <div className="text-end"><Barcode className="h-4 w-4 ms-auto text-muted-foreground" /><p className="font-mono text-[10px] text-muted-foreground mt-0.5">{product.barcode}</p></div>}</div>
                            </div>
                          </div>
                          {product.lastMovement && <div className="mt-3 pt-3 border-t border-dashed text-xs text-muted-foreground flex items-center justify-between"><span>{t("inventoryLastMovement")}</span><span>{formatDate(product.lastMovement.createdAt, language)}</span></div>}
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="movements" className="m-0">
            <Card className="border-emerald-100 shadow-sm overflow-hidden">
              <div className="border-b border-emerald-50 p-5"><div><h2 className="font-bold text-lg">{t("inventoryMovements")}</h2><p className="text-sm text-muted-foreground">{t("inventoryMovementsHint")}</p></div><div className="mt-4 print:hidden"><DataTableToolbar search={movementSearch} onSearchChange={setMovementSearch} searchPlaceholder={language === "ar" ? "بحث باسم الصنف أو الملاحظة..." : "Search product or note..."} resultCount={filteredMovements.length} resultLabel={language === "ar" ? "حركة" : "movements"} totalCount={movements.length} totalLabel={language === "ar" ? "إجمالي" : "total"} hasActiveFilters={Boolean(movementSearch.trim()) || movementProduct !== "all" || movementType !== "all"} onReset={() => { setMovementSearch(""); setMovementProduct("all"); setMovementType("all"); }} dir={dir}><Select value={movementProduct} onValueChange={setMovementProduct}><SelectTrigger className="h-9 w-[180px] border-emerald-100 bg-white"><SelectValue placeholder={t("inventoryAllProducts")} /></SelectTrigger><SelectContent><SelectItem value="all">{t("inventoryAllProducts")}</SelectItem>{summary.map((product) => <SelectItem key={product.id} value={String(product.id)}>{product.name}</SelectItem>)}</SelectContent></Select><Select value={movementType} onValueChange={setMovementType}><SelectTrigger className="h-9 w-[175px] border-emerald-100 bg-white"><SelectValue placeholder={t("inventoryAllTypes")} /></SelectTrigger><SelectContent><SelectItem value="all">{t("inventoryAllTypes")}</SelectItem>{["opening", "purchase", "sale", "adjustment_in", "adjustment_out", "stock_count", "return"].map((type) => <SelectItem key={type} value={type}>{t(`inventoryMovement${type.split("_").map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join("")}` as any)}</SelectItem>)}</SelectContent></Select></DataTableToolbar></div></div>
              <div className="overflow-x-auto"><table className="w-full min-w-[780px] text-sm"><thead className="sticky top-0 z-10 bg-emerald-50/95 text-muted-foreground backdrop-blur"><tr><th className="px-5 py-3 text-start font-bold">{t("inventoryDate")}</th><th className="px-5 py-3 text-start font-bold">{t("inventoryProduct")}</th><th className="px-5 py-3 text-start font-bold">{t("inventoryMovementType")}</th><th className="px-5 py-3 text-center font-bold">{t("inventoryChange")}</th><th className="px-5 py-3 text-center font-bold">{t("inventoryBalance")}</th><th className="px-5 py-3 text-start font-bold">{t("inventoryNote")}</th></tr></thead><tbody>{isMovementsLoading ? <tr><td colSpan={6} className="p-10 text-center"><Loader2 className="h-5 w-5 animate-spin mx-auto text-emerald-600" /></td></tr> : filteredMovements.length === 0 ? <tr><td colSpan={6} className="p-12 text-center text-muted-foreground"><History className="h-8 w-8 mx-auto mb-2 opacity-30" />{t("inventoryNoMovements")}</td></tr> : filteredMovements.map((movement) => <tr key={movement.id} className="border-t border-border/70 transition-colors hover:bg-emerald-50/40 even:bg-slate-50/40"><td className="px-5 py-3 whitespace-nowrap text-muted-foreground">{formatDate(movement.createdAt, language)}</td><td className="px-5 py-3 font-medium">{movement.productName ?? `#${movement.productId}`}</td><td className="px-5 py-3"><Badge variant="outline" className={movementStyles[movement.movementType] ?? ""}>{t(`inventoryMovement${movement.movementType.split("_").map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join("")}` as any)}</Badge></td><td className={`px-5 py-3 text-center font-bold ${movement.quantity > 0 ? "text-emerald-600" : "text-rose-600"}`}>{movement.quantity > 0 ? "+" : ""}{movement.quantity}</td><td className="px-5 py-3 text-center font-mono">{movement.quantityBefore} <span className="text-muted-foreground">→</span> {movement.quantityAfter}</td><td className="px-5 py-3 max-w-[240px] truncate text-muted-foreground">{movement.note ?? "—"}</td></tr>)}</tbody></table></div>
            </Card>
          </TabsContent>

          <TabsContent value="externalAudit" className="m-0">
            <ExternalInventoryAudit />
          </TabsContent>

          <TabsContent value="negativeSales" className="m-0">
            <NegativeStockSalesReport />
          </TabsContent>

          <TabsContent value="unitConsumption" className="m-0">
            <UnitConsumptionReport />
          </TabsContent>

          <TabsContent value="purchases" className="m-0 space-y-4">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
              {[
                [t("purchaseStatusDraft"), purchaseReport?.totals.draft ?? 0, "bg-amber-50 text-amber-800"],
                [t("purchaseStatusSent"), purchaseReport?.totals.sent ?? 0, "bg-sky-50 text-sky-800"],
                [t("purchaseStatusConfirmed"), purchaseReport?.totals.confirmed ?? 0, "bg-violet-50 text-violet-800"],
                [t("purchaseStatusPartial"), purchaseReport?.totals.partiallyReceived ?? 0, "bg-orange-50 text-orange-800"],
                [t("purchaseStatusReceived"), purchaseReport?.totals.received ?? 0, "bg-emerald-50 text-emerald-800"],
              ].map(([label, value, tone]) => <Card key={String(label)} className={`${tone} border-0`}><CardContent className="p-4"><p className="text-xs font-semibold opacity-80">{label}</p><p className="mt-1 text-2xl font-black">{value}</p></CardContent></Card>)}
            </div>
            <Card className="border-emerald-100 bg-gradient-to-r from-emerald-50 via-teal-50 to-cyan-50"><CardContent className="flex flex-wrap items-center justify-between gap-3 p-4"><div><p className="text-sm font-bold text-emerald-950">{t("purchaseReportTitle")}</p><p className="text-xs text-emerald-800/80">{t("purchaseReportHint")}</p></div><div className="flex gap-5 text-sm"><span><b className="text-lg">{purchaseReport?.totals.all ?? 0}</b> {t("purchaseReportOrders")}</span><span><b className="text-lg">{purchaseReport?.totals.quantity ?? 0}</b> {t("purchaseReportUnits")}</span><span><b className="text-lg">{Number(purchaseReport?.totals.value ?? 0).toFixed(3)}</b> BHD</span></div></CardContent></Card>
            <div className="flex justify-end print:hidden"><Button className="bg-emerald-600 hover:bg-emerald-700" onClick={openNewPurchase}><Plus className="h-4 w-4" />{t("inventoryNewPurchase")}</Button></div>
            <div className="print:hidden"><DataTableToolbar search={purchaseSearch} onSearchChange={setPurchaseSearch} searchPlaceholder={language === "ar" ? "بحث بالمرجع أو المورد أو رقم الفاتورة..." : "Search reference, supplier or invoice..."} resultCount={filteredPurchaseOrders.length} resultLabel={language === "ar" ? "طلب شراء" : "purchase orders"} totalCount={purchaseOrders.length} totalLabel={language === "ar" ? "إجمالي" : "total"} hasActiveFilters={Boolean(purchaseSearch.trim()) || purchaseStatusFilter !== "all"} onReset={() => { setPurchaseSearch(""); setPurchaseStatusFilter("all"); }} dir={dir}><Select value={purchaseStatusFilter} onValueChange={setPurchaseStatusFilter}><SelectTrigger className="h-9 w-48 border-emerald-100 bg-white"><SelectValue placeholder={language === "ar" ? "كل الحالات" : "All statuses"} /></SelectTrigger><SelectContent><SelectItem value="all">{language === "ar" ? "كل الحالات" : "All statuses"}</SelectItem>{Object.entries(purchaseStatusKeys).map(([value, label]) => <SelectItem key={value} value={value}>{t(label)}</SelectItem>)}</SelectContent></Select></DataTableToolbar></div>
            {isPurchaseLoading ? <div className="grid lg:grid-cols-2 gap-4">{Array.from({ length: 4 }).map((_, index) => <div key={index} className="h-44 rounded-2xl bg-muted animate-pulse" />)}</div> : filteredPurchaseOrders.length === 0 ? <Card><CardContent className="py-16 text-center text-muted-foreground"><Truck className="h-10 w-10 mx-auto mb-3 opacity-30" /><p>{t("inventoryNoPurchaseOrders")}</p></CardContent></Card> : <div className="grid lg:grid-cols-2 gap-4">{filteredPurchaseOrders.map((order) => <Card key={order.id} className="overflow-hidden border-emerald-100 transition-shadow hover:shadow-md"><CardContent className="p-0"><div className="p-5 flex flex-wrap gap-3 items-start justify-between border-b border-emerald-50"><div><p className="text-xs text-muted-foreground font-mono">{order.reference}</p><h3 className="font-bold mt-1">{order.supplierName || t("inventoryUnspecifiedSupplier")}</h3><p className="text-xs text-muted-foreground mt-1">{formatDate(order.createdAt, language)}</p></div><div className="flex flex-wrap gap-2 justify-end"><Badge className={purchaseStatusStyles[order.status] ?? purchaseStatusStyles.draft}>{t(purchaseStatusKeys[order.status as keyof typeof purchaseStatusKeys] ?? "purchaseStatusDraft")}</Badge>{order.invoiceNumber && <Badge variant="outline" className="border-blue-200 text-blue-700">{order.invoiceNumber}</Badge>}{order.whatsappStatus === "sent" && <Badge variant="outline" className="border-emerald-200 text-emerald-700">WhatsApp ✓</Badge>}{order.whatsappStatus === "failed" && <Badge variant="outline" className="border-rose-200 text-rose-700">WhatsApp !</Badge>}</div></div><div className="p-5 space-y-2">{order.items.map((item) => <div key={item.id} className="flex justify-between gap-4 text-sm"><span className="truncate">{item.productName}</span><span className="font-bold whitespace-nowrap">{item.receivedQuantity}/{item.quantity} {t("purchaseReceivedUnit")}</span></div>)}<div className={`mt-4 rounded-2xl border p-3 ${invoiceWhatsAppStatusStyles[order.invoiceWhatsappStatus ?? "not_sent"]}`}>
<div className="flex items-start justify-between gap-3"><div className="flex min-w-0 items-start gap-2"><MessageCircle className="mt-0.5 h-4 w-4 shrink-0" /><div className="min-w-0"><p className="text-xs font-bold">{t("purchaseInvoiceWhatsAppTitle")}</p><p className="mt-1 text-sm font-semibold">{t(invoiceWhatsAppStatusKeys[order.invoiceWhatsappStatus ?? "not_sent"])}</p></div></div>{order.invoiceWhatsappStatus === "sent" && <Badge variant="outline" className="border-current/20 bg-white/60">✓ WhatsApp</Badge>}</div>{order.invoiceWhatsappStatus === "failed" && order.invoiceWhatsappLastError && <p className="mt-2 border-t border-current/10 pt-2 text-xs leading-5"><span className="font-semibold">{t("purchaseInvoiceWhatsAppError")}: </span>{order.invoiceWhatsappLastError}</p>}{order.invoiceWhatsappStatus === "skipped" && <p className="mt-2 text-xs opacity-80">{order.invoiceWhatsappLastError || t("purchaseInvoiceWhatsAppNoPhone")}</p>}{order.invoiceNumber && order.invoiceConvertedAt && <p className="mt-2 text-[11px] opacity-70">{formatDate(order.invoiceConvertedAt, language)}</p>}</div>{order.notes && <p className="mt-3 pt-3 border-t border-dashed text-xs text-muted-foreground line-clamp-2">{order.notes}</p>}<div className="pt-4 mt-4 border-t flex flex-wrap gap-2 print:hidden">{["draft", "sent"].includes(order.status) && <Button variant="outline" className="border-violet-200 text-violet-700 hover:bg-violet-50" size="sm" disabled={confirmPurchaseMutation.isPending} onClick={() => confirmPurchaseMutation.mutate({ id: order.id })}>{confirmPurchaseMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}{t("purchaseConfirm")}</Button>}{["sent", "confirmed", "partially_received"].includes(order.status) && <Button className="bg-emerald-600 hover:bg-emerald-700" size="sm" disabled={partialReceiveMutation.isPending} onClick={() => openPartialReceive(order)}><PackageCheck className="h-4 w-4" />{t("purchasePartialReceive")}</Button>}{order.whatsappStatus === "failed" && <Button variant="outline" size="sm" className="border-sky-200 text-sky-700 hover:bg-sky-50" disabled={resendWhatsAppMutation.isPending} onClick={() => resendWhatsAppMutation.mutate({ id: order.id })}>{resendWhatsAppMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}{t("purchaseResendWhatsApp")}</Button>}{order.status === "received" && !order.invoiceNumber && <Button variant="outline" size="sm" className="border-blue-200 text-blue-700 hover:bg-blue-50" disabled={convertPurchaseMutation.isPending} onClick={() => convertPurchaseMutation.mutate({ id: order.id })}><ArrowDownToLine className="h-4 w-4" />{t("purchaseConvertInvoice")}</Button>}{order.status === "received" && order.invoiceNumber && <>{order.invoicePdfUrl && <Button variant="outline" size="sm" className="border-blue-200 text-blue-700 hover:bg-blue-50" onClick={() => window.open(order.invoicePdfUrl!, "_blank", "noopener,noreferrer")}><Printer className="h-4 w-4" />{t("purchaseInvoicePreview")}</Button>}<span className="self-center text-xs font-semibold text-blue-700">{t("purchaseConverted")}</span></>}{order.status === "draft" && <Button variant="outline" size="sm" className="text-rose-600 hover:text-rose-700" disabled={cancelPurchaseMutation.isPending} onClick={() => cancelPurchaseMutation.mutate({ id: order.id })}>{t("inventoryCancel")}</Button>}</div></div></CardContent></Card>)}</div>}
          </TabsContent>

          <TabsContent value="count" className="m-0 grid xl:grid-cols-2 gap-5">
            <Card className="border-emerald-100 xl:col-span-2 overflow-hidden"><CardContent className="p-0"><div className="flex flex-wrap items-center justify-between gap-4 bg-gradient-to-l from-emerald-50 via-teal-50 to-cyan-50 p-5"><div className="flex items-center gap-3"><span className="grid h-11 w-11 place-items-center rounded-xl bg-emerald-600 text-white shadow-lg shadow-emerald-200"><ScanLine className="h-5 w-5" /></span><div><h2 className="font-bold">{t("inventoryQuickScan")}</h2><p className="mt-1 text-sm text-muted-foreground">{t("inventoryQuickScanHint")}</p></div></div><Button className="bg-emerald-600 hover:bg-emerald-700" onClick={() => openBarcodeScanner("count")}><ScanLine className="h-4 w-4" />{t("inventoryScanBarcode")}</Button></div></CardContent></Card>
            <Card className="border-emerald-100"><CardContent className="p-6"><div className="h-11 w-11 rounded-xl bg-emerald-100 text-emerald-700 grid place-items-center mb-4"><ClipboardCheck className="h-5 w-5" /></div><h2 className="font-bold text-lg">{t("inventoryStockCount")}</h2><p className="mt-1 text-sm text-muted-foreground">{t("inventoryStockCountHint")}</p><div className="mt-6 space-y-4"><div className="space-y-2"><div className="flex items-center justify-between gap-2"><Label>{t("inventoryProduct")}</Label><Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-emerald-700" onClick={() => openBarcodeScanner("count")}><ScanLine className="h-3.5 w-3.5" />{t("inventoryScan")}</Button></div><Select value={countProduct} onValueChange={setCountProduct}><SelectTrigger><SelectValue placeholder={t("inventoryChooseProduct")} /></SelectTrigger><SelectContent>{summary.map((product) => <SelectItem key={product.id} value={String(product.id)}>{product.name}</SelectItem>)}</SelectContent></Select></div><div className="space-y-2"><Label>{t("inventoryActualQuantity")}</Label><Input type="number" min="0" value={countQuantity} onChange={(event) => setCountQuantity(event.target.value)} placeholder="0" /></div><div className="space-y-2"><Label>{t("inventoryNoteOptional")}</Label><Textarea value={countNote} onChange={(event) => setCountNote(event.target.value)} maxLength={500} /></div><Button className="w-full bg-emerald-600 hover:bg-emerald-700" disabled={countMutation.isPending} onClick={submitCount}>{countMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}{t("inventorySaveCount")}</Button></div></CardContent></Card>
            <Card className="border-amber-100"><CardContent className="p-6"><div className="h-11 w-11 rounded-xl bg-amber-100 text-amber-700 grid place-items-center mb-4"><ClipboardList className="h-5 w-5" /></div><h2 className="font-bold text-lg">{t("inventoryManualAdjustment")}</h2><p className="mt-1 text-sm text-muted-foreground">{t("inventoryManualAdjustmentHint")}</p><div className="mt-6 space-y-4"><div className="space-y-2"><div className="flex items-center justify-between gap-2"><Label>{t("inventoryProduct")}</Label><Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-amber-700" onClick={() => openBarcodeScanner("adjust")}><ScanLine className="h-3.5 w-3.5" />{t("inventoryScan")}</Button></div><Select value={adjustProduct} onValueChange={setAdjustProduct}><SelectTrigger><SelectValue placeholder={t("inventoryChooseTrackedProduct")} /></SelectTrigger><SelectContent>{tracked.map((product) => <SelectItem key={product.id} value={String(product.id)}>{product.name} — {product.stockQuantity}</SelectItem>)}</SelectContent></Select></div><div className="space-y-2"><Label>{t("inventoryQuantityChange")}</Label><Input type="number" value={adjustQuantity} onChange={(event) => setAdjustQuantity(event.target.value)} placeholder={t("inventoryQuantityChangeHint")} /></div><div className="space-y-2"><Label>{t("inventoryAdjustmentReason")}</Label><Textarea value={adjustNote} onChange={(event) => setAdjustNote(event.target.value)} maxLength={500} /></div><Button className="w-full bg-amber-600 hover:bg-amber-700" disabled={adjustMutation.isPending} onClick={submitAdjustment}>{adjustMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}{t("inventorySaveAdjustment")}</Button></div></CardContent></Card>
          </TabsContent>
        </Tabs>
      </div>

      <Dialog open={catalogOpen} onOpenChange={(open) => { setCatalogOpen(open); if (!open) setCatalogRows([]); }}>
        <DialogContent className="max-w-6xl max-h-[90vh] overflow-y-auto" dir={dir}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><FileSpreadsheet className="h-5 w-5 text-blue-600" />{language === "ar" ? "استيراد كتالوج الأصناف" : "Import product catalog"}</DialogTitle>
            <DialogDescription>{language === "ar" ? "الاسم والباركود والتكلفة وسعر البيع والفئة والضريبة. يتم تحديث الصنف الموجود بالباركود، وتبقى حقول العرض فارغة." : "Name, barcode, cost, sale price, category and tax. Existing barcodes are updated; offer fields remain empty."}</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-blue-100 bg-blue-50 p-4"><p className="text-xs text-blue-700">{language === "ar" ? "صفوف جاهزة" : "Ready rows"}</p><p className="text-2xl font-black text-blue-950">{validCatalogRows.length}</p></div>
            <div className="rounded-2xl border border-rose-100 bg-rose-50 p-4"><p className="text-xs text-rose-700">{language === "ar" ? "صفوف تحتاج مراجعة" : "Rows needing review"}</p><p className="text-2xl font-black text-rose-950">{invalidCatalogRows}</p></div>
          </div>
          {catalogRows.length > 0 && <div className="overflow-x-auto rounded-2xl border"><table className="w-full min-w-[980px] text-sm"><thead className="bg-blue-50/70"><tr>{["#", language === "ar" ? "الصنف" : "Name", language === "ar" ? "الباركود" : "Barcode", language === "ar" ? "التكلفة" : "Cost", language === "ar" ? "سعر البيع" : "Price", language === "ar" ? "الضريبة" : "Tax", language === "ar" ? "الفئة" : "Category", language === "ar" ? "الحالة" : "Status"].map((heading) => <th key={heading} className="px-3 py-2 text-start font-bold">{heading}</th>)}</tr></thead><tbody>{catalogRows.slice(0, 100).map((row) => <tr key={row.rowNumber} className="border-t"><td className="px-3 py-2 text-muted-foreground">{row.rowNumber}</td><td className="px-3 py-2 font-semibold">{row.name || "—"}</td><td className="px-3 py-2 font-mono">{row.barcode || "—"}</td><td className="px-3 py-2">{row.costPrice ?? "—"}</td><td className="px-3 py-2">{row.price || "—"}</td><td className="px-3 py-2">{row.taxType === "inclusive" ? (language === "ar" ? "شامل" : "Inclusive") : row.taxType === "exclusive" ? (language === "ar" ? "خارج" : "Exclusive") : (language === "ar" ? "معفى" : "Exempt")}</td><td className="px-3 py-2">{row.category || "—"}</td><td className="px-3 py-2">{row.error ? <span className="text-rose-700">{row.error}</span> : <span className="text-emerald-700">{language === "ar" ? "جاهز" : "Ready"}</span>}</td></tr>)}</tbody></table>{catalogRows.length > 100 && <p className="p-3 text-xs text-muted-foreground">{language === "ar" ? `يتم عرض أول 100 صف من أصل ${catalogRows.length}.` : `Showing the first 100 of ${catalogRows.length} rows.`}</p>}</div>}
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setCatalogOpen(false)}>{t("cancel")}</Button><Button className="bg-blue-600 hover:bg-blue-700" disabled={!catalogRows.length || invalidCatalogRows > 0 || importProductsMutation.isPending} onClick={applyCatalogImport}>{importProductsMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}{language === "ar" ? "اعتماد الاستيراد" : "Apply import"}</Button></div>
        </DialogContent>
      </Dialog>

      <Dialog open={excelOpen} onOpenChange={(open) => { setExcelOpen(open); if (!open) setExcelRows([]); }}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto" dir={dir}>
          <DialogHeader>
            <DialogTitle className="flex gap-2 items-center"><FileSpreadsheet className="h-5 w-5 text-emerald-600" />{t("inventoryExcelDialogTitle")}</DialogTitle>
            <DialogDescription>{t("inventoryExcelDialogHint")}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-100 bg-emerald-50/60 p-4">
            <p className="text-sm text-emerald-950">{t("inventoryExcelColumnsHint")}</p>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" className="bg-white" onClick={downloadExcelTemplate}><Download className="h-4 w-4" />{t("inventoryExcelDownloadTemplate")}</Button>
              <Button variant="outline" size="sm" className="bg-white" onClick={() => excelInputRef.current?.click()}><Upload className="h-4 w-4" />{t("inventoryChooseExcel")}</Button>
            </div>
          </div>
          {excelRows.length === 0 ? (
            <div className="py-12 text-center text-muted-foreground"><FileSpreadsheet className="h-10 w-10 mx-auto mb-3 opacity-30" /><p>{t("inventoryExcelNoRows")}</p></div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-4 flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-600 text-white"><CheckCircle2 className="h-5 w-5" /></span><div><p className="text-xs text-emerald-700">{t("inventoryExcelRowsReady")}</p><p className="text-2xl font-black text-emerald-950">{validExcelRows.length}</p></div></div>
                <div className="rounded-2xl border border-rose-100 bg-rose-50 p-4 flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-xl bg-rose-600 text-white"><XCircle className="h-5 w-5" /></span><div><p className="text-xs text-rose-700">{t("inventoryExcelRowsInvalid")}</p><p className="text-2xl font-black text-rose-950">{invalidExcelRows}</p></div></div>
              </div>
              <div className="overflow-x-auto rounded-2xl border border-border">
                <table className="w-full min-w-[720px] text-sm"><thead className="bg-emerald-50/70 text-muted-foreground"><tr><th className="px-4 py-3 text-start font-medium">#</th><th className="px-4 py-3 text-start font-medium">{t("inventoryBarcode")}</th><th className="px-4 py-3 text-start font-medium">{t("inventoryProduct")}</th><th className="px-4 py-3 text-center font-medium">{t("inventoryActualQuantity")}</th><th className="px-4 py-3 text-start font-medium">{t("inventoryNote")}</th><th className="px-4 py-3 text-start font-medium">{t("inventoryStatus")}</th></tr></thead><tbody>{excelRows.map((row) => <tr key={row.rowNumber} className="border-t border-border/70"><td className="px-4 py-3 text-muted-foreground">{row.rowNumber}</td><td className="px-4 py-3 font-mono">{row.barcode || "—"}</td><td className="px-4 py-3 font-medium">{row.productName ?? "—"}</td><td className="px-4 py-3 text-center font-mono">{row.countedQuantity ?? "—"}</td><td className="px-4 py-3 max-w-[180px] truncate text-muted-foreground">{row.note || "—"}</td><td className="px-4 py-3">{row.error ? <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-700"><XCircle className="h-3.5 w-3.5" />{row.error}</span> : <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5" />{t("inventoryAvailable")}</span>}</td></tr>)}</tbody></table>
              </div>
            </>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <p className="text-xs text-muted-foreground">{!isExcelReady && excelRows.length > 0 ? t("inventoryExcelRowsInvalid") : t("inventoryExcelRowsReady")}</p>
            <div className="flex gap-2"><Button variant="outline" onClick={() => setExcelOpen(false)}>{t("cancel")}</Button><Button className="bg-emerald-600 hover:bg-emerald-700" disabled={!isExcelReady || importCountsMutation.isPending} onClick={applyExcelImport}>{importCountsMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}{t("inventoryExcelApply")}</Button></div>
          </div>
        </DialogContent>
      </Dialog>
      <Dialog open={purchaseOpen} onOpenChange={setPurchaseOpen}>
        <DialogContent className="max-w-5xl max-h-[94vh] overflow-y-auto border-0 bg-[#f8fafc] p-0 shadow-2xl" dir={dir}>
          <div className="overflow-hidden rounded-[18px] bg-white text-[#172b4d]">
            <div className="flex items-center justify-between border-b border-[#e6eaf0] bg-white px-5 py-4">
              <DialogTitle className="flex items-center gap-2 text-[18px] font-extrabold text-[#2878b8]">
                <Plus className="h-5 w-5 rounded-full bg-[#2878b8] p-0.5 text-white" />
                {language === "ar" ? "إضافة طلب شراء خارجي" : "Add external purchase order"}
              </DialogTitle>
              <Button type="button" className="h-8 rounded-md bg-[#35bb8a] px-3 text-xs font-bold text-white shadow-sm hover:bg-[#2aa879]" onClick={() => toast.info(language === "ar" ? "ميزة مسح الفاتورة قيد الإعداد" : "Invoice OCR is coming soon")}>
                <ScanLine className="h-4 w-4" />
                {language === "ar" ? "مسح الفاتورة (OCR)" : "Invoice OCR"}
              </Button>
            </div>
            <div className="space-y-5 p-5 md:p-7">
              <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-2 lg:col-span-2">
                  <Label className="text-xs font-bold">{language === "ar" ? "مركز التكلفة *" : "Cost center *"}</Label>
                  <Input className="h-10 border-[#dce2e8] bg-white" placeholder={language === "ar" ? "مركز التكلفة" : "Cost center"} />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs font-bold">{language === "ar" ? "الفرع *" : "Branch *"}</Label>
                  <Select key={branchList[0]?.id} defaultValue={branchList[0]?.id.toString()}><SelectTrigger className="h-10 border-[#dce2e8]"><SelectValue /></SelectTrigger><SelectContent>{branchList.map((branch) => <SelectItem key={branch.id} value={branch.id.toString()}>{branch.name}</SelectItem>)}</SelectContent></Select>
                </div>
                <div className="space-y-2">
                  <Label className="text-xs font-bold">{language === "ar" ? "الحالة *" : "Status *"}</Label>
                  <Select defaultValue="draft"><SelectTrigger className="h-10 border-[#dce2e8]"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="draft">{t("purchaseStatusDraft")}</SelectItem><SelectItem value="sent">{t("purchaseStatusSent")}</SelectItem></SelectContent></Select>
                </div>
              </div>

              <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-2 lg:col-span-2"><Label className="text-xs font-bold">{language === "ar" ? "المورد *" : "Supplier *"}</Label><div className="flex gap-2"><Select value={purchaseSupplier || undefined} onValueChange={setPurchaseSupplier}><SelectTrigger className="h-10 flex-1 border-[#dce2e8]"><SelectValue placeholder={t("inventorySupplierPlaceholder")} /></SelectTrigger><SelectContent>{Array.from(new Set(lowStockSuggestions.map((item) => item.supplierName).filter(Boolean))).map((supplier) => <SelectItem key={supplier} value={supplier!}>{supplier}</SelectItem>)}<SelectItem value="manual">{language === "ar" ? "إدخال مورد جديد" : "Enter new supplier"}</SelectItem></SelectContent></Select><Input className="h-10 w-36 border-[#dce2e8]" value={purchaseSupplier} onChange={(event) => setPurchaseSupplier(event.target.value)} placeholder={language === "ar" ? "اسم المورد" : "Supplier name"} /></div></div>
                <div className="space-y-2"><Label className="text-xs font-bold">{t("purchaseSupplierPhone")}</Label><Input dir="ltr" className="h-10 border-[#dce2e8]" value={purchaseSupplierPhone} onChange={(event) => setPurchaseSupplierPhone(event.target.value)} placeholder="+973…" /></div>
                <div className="space-y-2"><Label className="text-xs font-bold">{language === "ar" ? "التاريخ" : "Date"}</Label><Input type="datetime-local" className="h-10 border-[#dce2e8]" defaultValue={new Date().toISOString().slice(0, 16)} /></div>
              </div>

              <div className="grid gap-5 md:grid-cols-2">
                <div className="space-y-2"><Label className="text-xs font-bold">{language === "ar" ? "الرقم المرجعي" : "Reference number"}</Label><Input className="h-10 border-[#dce2e8]" placeholder={language === "ar" ? "رقم المرجع" : "Reference number"} /></div>
                <div className="space-y-2"><Label className="text-xs font-bold">{language === "ar" ? "رقم فاتورة الشراء" : "Purchase invoice number"}</Label><Input className="h-10 border-[#dce2e8]" placeholder={language === "ar" ? "رقم فاتورة الشراء" : "Purchase invoice number"} /></div>
              </div>

              <div className="grid gap-5 md:grid-cols-2">
                <div className="space-y-2"><Label className="text-xs font-bold">{language === "ar" ? "العملة" : "Currency"}</Label><Select defaultValue="bhd"><SelectTrigger className="h-10 border-[#dce2e8]"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="bhd">دينار بحريني BHD</SelectItem></SelectContent></Select></div>
                <div className="flex items-end gap-2"><Button type="button" variant="outline" className="h-10 flex-1 border-[#dce2e8] bg-white font-bold" onClick={() => toast.info(language === "ar" ? "يمكن اختيار الأصناف مباشرة من جدول الأصناف" : "Products can be selected directly from the item table")}><Boxes className="h-4 w-4 text-[#2878b8]" />{language === "ar" ? "إضافة الأصناف حسب الفئات الرئيسية" : "Add by main categories"}</Button><Button type="button" variant="outline" className="h-10 flex-1 border-[#dce2e8] bg-white font-bold" onClick={() => toast.info(language === "ar" ? "يمكن اختيار الأصناف مباشرة من جدول الأصناف" : "Products can be selected directly from the item table")}><ClipboardList className="h-4 w-4 text-[#2878b8]" />{language === "ar" ? "إضافة الأصناف حسب العلامة التجارية" : "Add by brand"}</Button></div>
              </div>

              <section className="overflow-hidden rounded-xl border border-[#d9e1e8] shadow-sm">
                <div className="flex flex-wrap items-center gap-2 border-b border-[#d9e1e8] bg-[#f7fafc] p-3">
                  <Button type="button" size="icon" variant="outline" className="h-9 w-9 border-[#9ec6e3] text-[#2878b8]" onClick={() => setPurchaseLines((lines) => [...lines, emptyPurchaseLine()])}><Plus className="h-5 w-5" /></Button>
                  <Button type="button" size="sm" className="h-9 bg-[#2878b8] text-white hover:bg-[#226a9f]" onClick={() => setPurchaseLines((lines) => [...lines, emptyPurchaseLine()])}><Plus className="h-4 w-4" />{language === "ar" ? "إضافة مفردة" : "Add single"}</Button>
                  <div className="ms-auto flex items-center gap-2 text-xs font-semibold text-slate-500"><Barcode className="h-5 w-5 text-[#2878b8]" />{language === "ar" ? "اسم الصنف - الباركود" : "Item name - barcode"}</div>
                </div>
                <div className="overflow-x-auto">
                  <div className="grid min-w-[720px] grid-cols-[1fr_125px_110px_120px_115px] bg-[#378dcc] text-white">
                    <div className="px-3 py-3 text-end text-sm font-extrabold">{language === "ar" ? "الصنف" : "Item"}</div><div className="px-3 py-3 text-center text-sm font-extrabold">{language === "ar" ? "الوحدة (الكود)" : "Unit (code)"}</div><div className="px-3 py-3 text-center text-sm font-extrabold">{language === "ar" ? "الكمية" : "Quantity"}</div><div className="px-3 py-3 text-center text-sm font-extrabold">{language === "ar" ? "صافي التكلفة" : "Net cost"}</div><div className="px-3 py-3 text-center text-sm font-extrabold">{language === "ar" ? "الإجمالي" : "Total"}</div>
                  </div>
                  {purchaseLines.map((line, index) => { const product = summary.find((item) => String(item.id) === line.productId); const lineTotal = (Number(line.quantity) || 0) * (Number(line.unitCost) || 0); return <div key={index} className="grid min-w-[720px] grid-cols-[1fr_125px_110px_120px_115px] items-center border-b border-[#e5e9ed] bg-white text-sm"><div className="p-2"><Select value={line.productId} onValueChange={(value) => { const selected = summary.find((item) => String(item.id) === value); updatePurchaseLine(index, { productId: value, purchaseUnitLabel: selected?.purchaseUnitLabel ?? selected?.unitLabel ?? "" }); }}><SelectTrigger className="h-9 border-[#dce2e8]"><SelectValue placeholder={t("inventoryChooseProduct")} /></SelectTrigger><SelectContent>{summary.map((item) => <SelectItem key={item.id} value={String(item.id)}>{item.name}{item.barcode ? ` (${item.barcode})` : ""}</SelectItem>)}</SelectContent></Select></div><Input className="mx-2 h-9 border-[#dce2e8] text-center" value={line.purchaseUnitLabel} onChange={(event) => updatePurchaseLine(index, { purchaseUnitLabel: event.target.value })} /><Input className="mx-2 h-9 border-[#dce2e8] text-center" type="number" min="1" value={line.quantity} onChange={(event) => updatePurchaseLine(index, { quantity: event.target.value })} /><Input className="mx-2 h-9 border-[#dce2e8] text-center" type="number" min="0" step="0.001" value={line.unitCost} onChange={(event) => updatePurchaseLine(index, { unitCost: event.target.value })} /><div className="flex items-center justify-center gap-1 font-bold text-[#172b4d]">{lineTotal.toFixed(3)} <Button type="button" variant="ghost" size="icon" className="h-7 w-7 text-rose-500" disabled={purchaseLines.length === 1} onClick={() => setPurchaseLines((lines) => lines.filter((_, lineIndex) => lineIndex !== index))}><Trash2 className="h-3.5 w-3.5" /></Button></div></div>; })}
                </div>
                {purchaseSource === "low_stock" && <div className="border-t border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900">{t("purchaseAutoFilledHint")} ({purchaseLines.length})</div>}
              </section>

              <div className="grid gap-5 md:grid-cols-3">
                <div className="space-y-2"><Label className="text-xs font-bold">{language === "ar" ? "نوع الخصم" : "Discount type"}</Label><Select defaultValue="fixed"><SelectTrigger className="h-10 border-[#dce2e8]"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="fixed">{language === "ar" ? "قيمة ثابتة" : "Fixed amount"}</SelectItem><SelectItem value="percent">{language === "ar" ? "نسبة مئوية" : "Percentage"}</SelectItem></SelectContent></Select></div>
                <div className="space-y-2"><Label className="text-xs font-bold">{language === "ar" ? "قيمة الخصم" : "Discount value"}</Label><Input className="h-10 border-[#dce2e8]" placeholder="0.000" /></div>
                <div className="space-y-2"><Label className="text-xs font-bold">{language === "ar" ? "مركز التكلفة - الضريبة" : "Tax cost center"}</Label><Input className="h-10 border-[#dce2e8]" placeholder={language === "ar" ? "مركز التكلفة" : "Cost center"} /></div>
              </div>

              <div className="grid gap-5 md:grid-cols-2">
                <div className="space-y-2"><Label className="text-xs font-bold">{language === "ar" ? "شروط الدفع" : "Payment terms"}</Label><Input className="h-10 border-[#dce2e8]" value={purchaseNotes} onChange={(event) => setPurchaseNotes(event.target.value)} placeholder={language === "ar" ? "شروط الدفع" : "Payment terms"} /></div>
                <div className="space-y-2"><Label className="text-xs font-bold">{language === "ar" ? "مركز التكلفة - الخصم" : "Discount cost center"}</Label><Input className="h-10 border-[#dce2e8]" placeholder={language === "ar" ? "مركز التكلفة" : "Cost center"} /></div>
              </div>

              <div className="space-y-2"><Label className="text-xs font-bold">{language === "ar" ? "إرفاق المستندات" : "Attach documents"}</Label><div className="flex h-11 items-center rounded-md border border-[#dce2e8] bg-white px-3 text-xs text-slate-400"><Button type="button" variant="outline" size="sm" className="me-3 h-8 border-[#9ec6e3] text-[#2878b8]" onClick={() => toast.info(language === "ar" ? "سيتم دعم إرفاق المستندات قريباً" : "Document attachments are coming soon")}><Upload className="h-4 w-4" />{language === "ar" ? "تصفح" : "Browse"}</Button>{language === "ar" ? "الملفات المسموحة: PDF, JPG, PNG, DOCX, XLSX" : "Allowed files: PDF, JPG, PNG, DOCX, XLSX"}</div></div>

              <div className="rounded-xl border border-[#d9e1e8] bg-[#fafafa] p-4"><div className="flex items-center justify-between border-b border-[#e5e9ed] pb-3"><span className="font-bold">{language === "ar" ? "توزيع الخصم على الأصناف" : "Distribute discount across items"}</span><input type="checkbox" className="h-4 w-4 accent-[#2878b8]" /></div><div className="mt-4 grid gap-4 md:grid-cols-3"><div><Label className="text-xs font-bold">{language === "ar" ? "المبلغ" : "Amount"}</Label><Input className="mt-2 h-10 border-[#dce2e8]" value={purchaseTotals.value.toFixed(3)} readOnly /></div><div className="flex items-end gap-2"><input type="checkbox" className="mb-3 h-4 w-4 accent-[#2878b8]" /><Label className="mb-2 text-xs font-bold">{language === "ar" ? "آجل" : "Credit"}</Label></div><div className="flex items-end gap-2"><input type="checkbox" className="mb-3 h-4 w-4 accent-[#2878b8]" defaultChecked /><Label className="mb-2 text-xs font-bold">{language === "ar" ? "الدفع بواسطة نقداً" : "Paid by cash"}</Label></div></div></div>

              <div className="space-y-2"><Label className="text-xs font-bold">{language === "ar" ? "الملاحظات" : "Notes"}</Label><Textarea className="min-h-[92px] resize-y border-[#dce2e8]" value={purchaseNotes} onChange={(event) => setPurchaseNotes(event.target.value)} placeholder={language === "ar" ? "اكتب الملاحظات هنا..." : "Write notes here..."} /></div>

              <div className="grid grid-cols-2 gap-2 overflow-hidden rounded-lg border border-[#d9e1e8] bg-[#f6f7f8] text-center text-xs md:grid-cols-6"><div className="p-3"><span className="block text-slate-500">{language === "ar" ? "الأصناف" : "Items"}</span><b className="mt-1 block text-sm">{purchaseLines.length}</b></div><div className="p-3"><span className="block text-slate-500">{language === "ar" ? "إجمالي البيع" : "Gross total"}</span><b className="mt-1 block text-sm">{purchaseTotals.value.toFixed(3)} BHD</b></div><div className="p-3"><span className="block text-slate-500">{language === "ar" ? "إجمالي الربح" : "Profit"}</span><b className="mt-1 block text-sm">0.000 BHD</b></div><div className="p-3"><span className="block text-slate-500">{language === "ar" ? "نسبة الخصم" : "Discount"}</span><b className="mt-1 block text-sm">0.000 BHD</b></div><div className="p-3"><span className="block text-slate-500">{language === "ar" ? "الشحن" : "Shipping"}</span><b className="mt-1 block text-sm">0.000 BHD</b></div><div className="bg-[#e9edf0] p-3"><span className="block text-slate-500">{language === "ar" ? "المجموع" : "Total"}</span><b className="mt-1 block text-base text-[#172b4d]">{purchaseTotals.value.toFixed(3)} BHD</b></div></div>

              <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[#e5e9ed] pt-5"><Button variant="outline" className="min-w-28 border-[#cbd5df]" onClick={() => setPurchaseOpen(false)}>{t("cancel")}</Button><Button className="min-w-40 bg-[#2878b8] text-white hover:bg-[#226a9f]" disabled={createPurchaseMutation.isPending} onClick={submitPurchase}>{createPurchaseMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}{language === "ar" ? "حفظ أمر التوريد" : "Save purchase order"}</Button></div>
            </div>
          </div>
        </DialogContent>
      </Dialog>
      <Dialog open={partialReceiveOrderId !== null} onOpenChange={(open) => { if (!open) { setPartialReceiveOrderId(null); setPartialReceiveQuantities({}); } }}>
        <DialogContent className="max-w-lg" dir={dir}>
          <DialogHeader><DialogTitle className="flex gap-2 items-center"><PackageCheck className="h-5 w-5 text-emerald-600" />{t("purchasePartialReceive")}</DialogTitle><DialogDescription>{t("purchasePartialHint")}</DialogDescription></DialogHeader>
          <div className="space-y-3">{purchaseOrders.find((order) => order.id === partialReceiveOrderId)?.items.map((item) => { const remaining = item.quantity - item.receivedQuantity; return <div key={item.id} className="grid grid-cols-[1fr_120px] items-center gap-3 rounded-xl border border-emerald-100 bg-emerald-50/50 p-3"><div><p className="font-semibold text-sm">{item.productName}</p><p className="text-xs text-muted-foreground">{t("purchaseRemaining")}: {remaining}</p></div><Input type="number" min="0" max={remaining} placeholder="0" disabled={remaining <= 0} value={partialReceiveQuantities[item.id] ?? ""} onChange={(event) => setPartialReceiveQuantities((current) => ({ ...current, [item.id]: event.target.value }))} /></div>; })}</div>
          <div className="flex justify-end gap-2 pt-3"><Button variant="outline" onClick={() => setPartialReceiveOrderId(null)}>{t("cancel")}</Button><Button className="bg-emerald-600 hover:bg-emerald-700" disabled={partialReceiveMutation.isPending} onClick={submitPartialReceive}>{partialReceiveMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}{t("purchasePartialReceive")}</Button></div>
        </DialogContent>
      </Dialog>
      <BarcodeCameraScanner open={scannerOpen} onOpenChange={setScannerOpen} onDetected={handleBarcodeDetected} />
    </AdminLayout>
  );
}

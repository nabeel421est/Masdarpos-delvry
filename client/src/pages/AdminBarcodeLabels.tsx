import AdminLayout from "@/components/AdminLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useLanguage } from "@/contexts/LanguageContext";
import { trpc } from "@/lib/trpc";
import JsBarcode from "jsbarcode";
import { Barcode, Eye, Loader2, Package, Plus, Printer, RotateCcw, Ruler, Search, Settings2, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

type StoreProduct = {
  id: number;
  name: string;
  nameEn: string | null;
  productCode: string | null;
  barcode: string | null;
  price: string;
  unitLabel: string | null;
  imageUrl: string | null;
};

type LabelItem = StoreProduct & { quantity: number };

type LabelFields = {
  showCompany: boolean;
  showName: boolean;
  showNameEn: boolean;
  showCode: boolean;
  showPrice: boolean;
  showUnit: boolean;
  showBarcode: boolean;
};

const defaultFields: LabelFields = {
  showCompany: true,
  showName: true,
  showNameEn: false,
  showCode: true,
  showPrice: true,
  showUnit: false,
  showBarcode: true,
};

function BarcodeGlyph({ value, className = "h-11 w-full" }: { value: string; className?: string }) {
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (!svgRef.current || !value) return;
    try {
      JsBarcode(svgRef.current, value, {
        format: "CODE128",
        displayValue: false,
        margin: 0,
        height: 36,
        width: 1.2,
        background: "transparent",
      });
    } catch {
      svgRef.current.innerHTML = "";
    }
  }, [value]);

  return <svg ref={svgRef} aria-label={value} className={className} />;
}

function escapeHtml(value: string) {
  return value.replace(/[&<>'"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#039;", '"': "&quot;" })[char] ?? char);
}

export default function AdminBarcodeLabels() {
  const { language, dir } = useLanguage();
  const isArabic = language === "ar";
  const copy = isArabic
    ? {
        title: "طباعة ملصقات الباركود",
        subtitle: "أنشئ ملصقات قابلة للطباعة للأصناف المختارة",
        addProduct: "إضافة الصنف",
        searchPlaceholder: "ابحث باسم الصنف أو رقمه أو الباركود...",
        noResults: "لا توجد أصناف مطابقة",
        selectedProducts: "الأصناف المختارة",
        product: "اسم الصنف (كود الصنف)",
        unit: "الوحدة",
        quantity: "الكمية",
        variables: "المتغيرات",
        actions: "الإجراءات",
        noVariables: "دون متغيرات",
        noItems: "أضف صنفاً واحداً على الأقل لإنشاء الملصقات.",
        layout: "تنسيق الملصق",
        orientation: "الاتجاه",
        landscape: "بشكل أفقي",
        portrait: "بشكل رأسي",
        width: "العرض (مم)",
        height: "الطول (مم)",
        labelData: "بيانات الباركود",
        company: "الشركة",
        productName: "اسم الصنف",
        englishName: "الاسم بالإنجليزية",
        code: "الرمز",
        price: "سعر البيع",
        unitField: "الوحدة",
        barcode: "صورة الصنف",
        reset: "إعادة التعيين",
        print: "طباعة الملصقات",
        preview: "المعاينة المباشرة",
        previewHint: "يُعاد إنشاء المعاينة فور تعديل الإعدادات أو الكمية.",
        copies: "نسخة",
        label: "ملصق",
        added: "تمت إضافة الصنف إلى قائمة الطباعة",
        duplicate: "الصنف موجود بالفعل في قائمة الطباعة",
        printed: "تم فتح نافذة الطباعة",
      }
    : {
        title: "Print barcode labels",
        subtitle: "Create printable labels for selected products",
        addProduct: "Add product",
        searchPlaceholder: "Search by product name, code, or barcode...",
        noResults: "No matching products",
        selectedProducts: "Selected products",
        product: "Product name (code)",
        unit: "Unit",
        quantity: "Quantity",
        variables: "Variants",
        actions: "Actions",
        noVariables: "No variants",
        noItems: "Add at least one product to create labels.",
        layout: "Label layout",
        orientation: "Orientation",
        landscape: "Landscape",
        portrait: "Portrait",
        width: "Width (mm)",
        height: "Height (mm)",
        labelData: "Barcode data",
        company: "Company",
        productName: "Product name",
        englishName: "English name",
        code: "Code",
        price: "Sale price",
        unitField: "Unit",
        barcode: "Barcode image",
        reset: "Reset",
        print: "Print labels",
        preview: "Live preview",
        previewHint: "The preview updates when settings or quantities change.",
        copies: "copies",
        label: "label",
        added: "Product added to the print list",
        duplicate: "Product already exists in the print list",
        printed: "Print window opened",
      };

  const { data, isLoading } = trpc.store.listAll.useQuery();
  const products = (data ?? []) as StoreProduct[];
  const [search, setSearch] = useState("");
  const [items, setItems] = useState<LabelItem[]>([]);
  const [orientation, setOrientation] = useState<"landscape" | "portrait">("landscape");
  const [width, setWidth] = useState("70");
  const [height, setHeight] = useState("35");
  const [fields, setFields] = useState<LabelFields>(defaultFields);

  const results = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    if (term.length < 2) return [];
    return products
      .filter((product) => [product.name, product.nameEn, product.productCode, product.barcode].some((value) => value?.toLocaleLowerCase().includes(term)))
      .slice(0, 7);
  }, [products, search]);

  const totalLabels = items.reduce((total, item) => total + item.quantity, 0);

  const addItem = (product: StoreProduct) => {
    if (items.some((item) => item.id === product.id)) {
      toast.error(copy.duplicate);
      return;
    }
    setItems((current) => [...current, { ...product, quantity: 1 }]);
    setSearch("");
    toast.success(copy.added);
  };

  const updateQuantity = (id: number, value: string) => {
    const quantity = Math.max(1, Math.min(999, Number.parseInt(value, 10) || 1));
    setItems((current) => current.map((item) => (item.id === id ? { ...item, quantity } : item)));
  };

  const reset = () => {
    setItems([]);
    setSearch("");
    setOrientation("landscape");
    setWidth("70");
    setHeight("35");
    setFields(defaultFields);
  };

  const buildPrintMarkup = () => {
    const labelWidth = `${Math.max(20, Number(width) || 70)}mm`;
    const labelHeight = `${Math.max(15, Number(height) || 35)}mm`;
    const allLabels = items.flatMap((item) => Array.from({ length: item.quantity }, () => item));
    const labels = allLabels.map((item) => {
      const barcodeValue = item.barcode || item.productCode || String(item.id);
      const barcodeSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      try {
        JsBarcode(barcodeSvg, barcodeValue, { format: "CODE128", displayValue: false, margin: 0, height: 30, width: 1.1 });
      } catch {
        // تُعرض بيانات الصنف النصية إن لم يكن توليد الباركود ممكناً.
      }
      return `<article class="label ${orientation}">
        ${fields.showCompany ? "<div class=company>MASDAR</div>" : ""}
        ${fields.showName ? `<div class=name>${escapeHtml(item.name)}</div>` : ""}
        ${fields.showNameEn && item.nameEn ? `<div class=english>${escapeHtml(item.nameEn)}</div>` : ""}
        ${fields.showBarcode ? `<div class=barcode>${barcodeSvg.outerHTML}</div>` : ""}
        <div class=meta>
          ${fields.showCode ? `<span>${escapeHtml(item.productCode || barcodeValue)}</span>` : ""}
          ${fields.showUnit && item.unitLabel ? `<span>${escapeHtml(item.unitLabel)}</span>` : ""}
          ${fields.showPrice ? `<strong>${escapeHtml(item.price)} BHD</strong>` : ""}
        </div>
      </article>`;
    }).join("");

    return `<!doctype html><html dir="${dir}"><head><title>${escapeHtml(copy.title)}</title><style>
      @page { margin: 6mm; } * { box-sizing: border-box; } body { font-family: Arial, sans-serif; margin: 0; color: #0f172a; }
      .sheet { display: flex; flex-wrap: wrap; gap: 3mm; align-items: flex-start; } .label { width: ${labelWidth}; height: ${labelHeight}; border: .25mm solid #94a3b8; padding: 2.5mm; display: flex; flex-direction: column; justify-content: center; overflow: hidden; border-radius: 1.5mm; background:#fff; }
      .label.portrait { justify-content: space-between; } .company { color:#0284c7; font-size: 7pt; font-weight: 800; letter-spacing:.6pt; } .name { font-size: 9pt; font-weight:800; line-height:1.2; } .english { color:#475569; font-size:6.5pt; margin-top:.4mm; } .barcode { height:10mm; margin:1mm 0; } .barcode svg { width:100%; height:100%; } .meta { display:flex; justify-content:space-between; align-items:center; gap:1mm; font-size:6.5pt; color:#475569; } .meta strong { color:#0f172a; font-size:7.5pt; }
    </style></head><body><main class=sheet>${labels}</main><script>window.onload=()=>window.print();<\/script></body></html>`;
  };

  const print = () => {
    if (!items.length) {
      toast.error(copy.noItems);
      return;
    }
    const win = window.open("", "_blank", "noopener,noreferrer");
    if (!win) {
      toast.error(isArabic ? "تعذر فتح نافذة الطباعة. اسمح بالنوافذ المنبثقة ثم أعد المحاولة." : "Unable to open print window. Allow popups and try again.");
      return;
    }
    win.document.write(buildPrintMarkup());
    win.document.close();
    toast.success(copy.printed);
  };

  const toggle = (key: keyof LabelFields) => setFields((current) => ({ ...current, [key]: !current[key] }));

  return (
    <AdminLayout>
      <div className="space-y-6" dir={dir}>
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-l from-sky-600 via-blue-600 to-indigo-700 px-6 py-7 text-white shadow-xl shadow-sky-200/50">
          <div className="relative z-10 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <div className="mb-2 flex items-center gap-2 text-sky-100"><Barcode className="h-5 w-5" /><span className="text-sm font-semibold">{isArabic ? "إدارة الأصناف" : "Product management"}</span></div>
              <h1 className="text-2xl font-black tracking-tight md:text-3xl">{copy.title}</h1>
              <p className="mt-2 text-sm text-sky-100">{copy.subtitle}</p>
            </div>
            <div className="rounded-2xl bg-white/15 px-4 py-3 text-center backdrop-blur"><div className="text-2xl font-black">{totalLabels}</div><div className="text-xs text-sky-100">{copy.label}</div></div>
          </div>
          <Barcode className="absolute -bottom-9 -left-5 h-40 w-40 rotate-[-12deg] text-white/10" />
        </section>

        <div className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(320px,.8fr)]">
          <Card className="border-slate-200 shadow-sm">
            <CardHeader className="border-b border-slate-100 pb-5">
              <CardTitle className="flex items-center gap-2 text-lg"><Package className="h-5 w-5 text-sky-600" />{copy.addProduct}</CardTitle>
              <CardDescription>{isArabic ? "ابحث ثم أضف الأصناف والكمية المطلوب طباعة ملصقات لها." : "Search and add products with their label quantities."}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5 pt-5">
              <div className="relative">
                <Search className="absolute start-3 top-3 h-4 w-4 text-slate-400" />
                <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={copy.searchPlaceholder} className="h-11 ps-10" />
                {search.trim().length >= 2 && (
                  <div className="absolute z-20 mt-2 max-h-72 w-full overflow-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">
                    {isLoading ? <div className="flex items-center justify-center gap-2 p-4 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" />{isArabic ? "جارٍ تحميل الأصناف" : "Loading products"}</div> : results.length ? results.map((product) => (
                      <button key={product.id} type="button" onClick={() => addItem(product)} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-start transition hover:bg-sky-50">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-sky-50 text-sky-600">{product.imageUrl ? <img src={product.imageUrl} alt="" className="h-full w-full object-cover" /> : <Package className="h-4 w-4" />}</div>
                        <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-slate-800">{product.name}</p><p className="truncate text-xs text-slate-500">{product.productCode || product.barcode || "—"}</p></div><Plus className="h-4 w-4 text-sky-600" />
                      </button>
                    )) : <p className="p-4 text-center text-sm text-slate-500">{copy.noResults}</p>}
                  </div>
                )}
              </div>

              <div className="overflow-hidden rounded-2xl border border-slate-200">
                <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3"><h2 className="font-bold text-slate-800">{copy.selectedProducts}</h2><Badge variant="secondary">{items.length} {isArabic ? "صنف" : "products"}</Badge></div>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader><TableRow className="bg-gradient-to-l from-sky-600 to-blue-600 hover:bg-sky-600"><TableHead className="min-w-64 text-white">{copy.product}</TableHead><TableHead className="text-white">{copy.unit}</TableHead><TableHead className="text-white">{copy.quantity}</TableHead><TableHead className="text-white">{copy.variables}</TableHead><TableHead className="w-16 text-white">{copy.actions}</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {items.length ? items.map((item) => <TableRow key={item.id}><TableCell><div className="flex items-center gap-3"><div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-100 text-slate-500">{item.imageUrl ? <img src={item.imageUrl} alt="" className="h-full w-full object-cover" /> : <Package className="h-4 w-4" />}</div><div><p className="font-semibold text-slate-800">{item.name}</p><p className="text-xs text-slate-500">{item.productCode || item.barcode || "—"}</p></div></div></TableCell><TableCell>{item.unitLabel || "—"}</TableCell><TableCell><Input aria-label={copy.quantity} type="number" min="1" max="999" value={item.quantity} onChange={(event) => updateQuantity(item.id, event.target.value)} className="h-9 w-20" /></TableCell><TableCell><span className="text-xs text-slate-500">{copy.noVariables}</span></TableCell><TableCell><Button size="icon" variant="ghost" onClick={() => setItems((current) => current.filter((entry) => entry.id !== item.id))} className="text-rose-500 hover:bg-rose-50 hover:text-rose-600"><Trash2 className="h-4 w-4" /></Button></TableCell></TableRow>) : <TableRow><TableCell colSpan={5} className="py-12 text-center text-sm text-slate-500">{copy.noItems}</TableCell></TableRow>}
                    </TableBody>
                  </Table>
                </div>
              </div>
            </CardContent>
          </Card>

          <div className="space-y-6">
            <Card className="border-slate-200 shadow-sm"><CardHeader className="pb-3"><CardTitle className="flex items-center gap-2 text-base"><Ruler className="h-5 w-5 text-sky-600" />{copy.layout}</CardTitle></CardHeader><CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-1"><div className="space-y-2"><Label>{copy.orientation}</Label><Select value={orientation} onValueChange={(value) => setOrientation(value as "landscape" | "portrait")}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="landscape">{copy.landscape}</SelectItem><SelectItem value="portrait">{copy.portrait}</SelectItem></SelectContent></Select></div><div className="space-y-2"><Label>{copy.width}</Label><Input type="number" min="20" value={width} onChange={(event) => setWidth(event.target.value)} /></div><div className="space-y-2"><Label>{copy.height}</Label><Input type="number" min="15" value={height} onChange={(event) => setHeight(event.target.value)} /></div></div>
            </CardContent></Card>
            <Card className="border-slate-200 shadow-sm"><CardHeader className="pb-3"><CardTitle className="flex items-center gap-2 text-base"><Settings2 className="h-5 w-5 text-sky-600" />{copy.labelData}</CardTitle></CardHeader><CardContent><div className="grid grid-cols-2 gap-x-3 gap-y-3">{([
              ["showCompany", copy.company], ["showName", copy.productName], ["showNameEn", copy.englishName], ["showCode", copy.code], ["showPrice", copy.price], ["showUnit", copy.unitField], ["showBarcode", copy.barcode],
            ] as [keyof LabelFields, string][]).map(([key, label]) => <label key={key} className="flex cursor-pointer items-center gap-2 text-sm text-slate-700"><Checkbox checked={fields[key]} onCheckedChange={() => toggle(key)} /><span>{label}</span></label>)}</div></CardContent></Card>
            <div className="flex gap-3"><Button variant="outline" onClick={reset} className="flex-1"><RotateCcw className="ms-1 h-4 w-4" />{copy.reset}</Button><Button onClick={print} className="flex-1 bg-gradient-to-l from-sky-600 to-blue-600 shadow-lg shadow-sky-200 hover:from-sky-700 hover:to-blue-700"><Printer className="ms-1 h-4 w-4" />{copy.print}</Button></div>
          </div>
        </div>

        <Card className="overflow-hidden border-sky-100 bg-gradient-to-br from-white to-sky-50/50 shadow-sm"><CardHeader className="border-b border-sky-100"><CardTitle className="flex items-center gap-2 text-base"><Eye className="h-5 w-5 text-sky-600" />{copy.preview}</CardTitle><CardDescription>{copy.previewHint}</CardDescription></CardHeader><CardContent className="p-6"><div className="flex min-h-44 flex-wrap items-center gap-4 rounded-2xl border border-dashed border-sky-200 bg-white/80 p-5">{items.length ? items.slice(0, 6).map((item) => <div key={item.id} style={{ width: `${Math.max(140, Number(width) * 2.7 || 190)}px`, minHeight: `${Math.max(90, Number(height) * 2.1 || 100)}px` }} className={`flex shrink-0 flex-col justify-center rounded-xl border border-slate-300 bg-white p-3 shadow-sm ${orientation === "portrait" ? "justify-between" : ""}`}><div className="text-[9px] font-black tracking-widest text-sky-600">{fields.showCompany ? "MASDAR" : ""}</div>{fields.showName && <p className="mt-1 text-xs font-bold leading-tight text-slate-900">{item.name}</p>}{fields.showNameEn && item.nameEn && <p className="text-[9px] text-slate-500">{item.nameEn}</p>}{fields.showBarcode && <BarcodeGlyph value={item.barcode || item.productCode || String(item.id)} />}{(fields.showCode || fields.showPrice || fields.showUnit) && <div className="flex items-center justify-between gap-2 text-[9px] text-slate-500">{fields.showCode && <span>{item.productCode || item.barcode || "—"}</span>}{fields.showUnit && item.unitLabel && <span>{item.unitLabel}</span>}{fields.showPrice && <strong className="text-slate-900">{item.price} BHD</strong>}</div>}</div>) : <div className="mx-auto flex max-w-md flex-col items-center gap-2 py-8 text-center text-slate-400"><Barcode className="h-9 w-9" /><p className="text-sm">{copy.noItems}</p></div>}</div></CardContent></Card>
      </div>
    </AdminLayout>
  );
}

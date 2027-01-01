import AdminLayout from "@/components/AdminLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useLanguage } from "@/contexts/LanguageContext";
import { trpc } from "@/lib/trpc";
import {
  ArchiveRestore,
  Barcode,
  CheckCircle2,
  CirclePlus,
  FileText,
  FolderUp,
  Loader2,
  Paperclip,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Truck,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";

type InvoiceLine = {
  productId: string;
  quantity: string;
  unitCost: string;
  discount: string;
};

const emptyLine = (): InvoiceLine => ({ productId: "", quantity: "1", unitCost: "", discount: "" });

const copy = {
  ar: {
    title: "إضافة عملية شراء",
    subtitle: "فاتورة مشتريات",
    saveDraft: "حفظ كمسودة",
    complete: "إتمام العملية",
    reset: "إعادة التعيين",
    invoiceNo: "رقم فاتورة الشراء",
    reference: "رقم المرجع",
    date: "التاريخ",
    status: "الحالة",
    branch: "الفرع",
    costCenter: "مركز التكلفة",
    supplier: "المورد",
    supplierHint: "اختر أو أدخل اسم المورد",
    supplierAccount: "حساب المورد",
    mainCategory: "إضافة الأصناف حسب الفئات الرئيسية",
    salesCategory: "إضافة الأصناف حسب الفئات الفرعية",
    chooseCategory: "اختر الفئة",
    addLine: "إضافة صنف",
    scan: "باركود الصنف",
    item: "الصنف (الكود - الاسم)",
    unit: "الوحدة",
    quantity: "الكمية",
    unitCost: "تكلفة الوحدة",
    discount: "خصم الصنف",
    total: "المجموع (BHD)",
    code: "#",
    lineTotal: "الإجمالي",
    generalDiscount: "قيمة الخصم",
    invoiceDiscount: "نوع الخصم",
    currency: "العملة",
    exchangeRate: "سعر الصرف",
    term: "شروط الدفع",
    allocation: "مركز التكلفة / الخصم",
    due: "قيمة الاستحقاق",
    attachments: "إرفاق المستندات",
    attachmentHint: "أرفق الفاتورة أو المستندات الداعمة (PDF أو صور أو مستندات)",
    payNow: "الدفع الآن",
    installment: "الدفع بالتقسيط",
    paymentMethod: "الدفع بواسطة",
    cash: "نقداً",
    notes: "الملاحظات",
    notesHint: "أضف ملاحظات داخلية لهذه الفاتورة…",
    summaryItems: "الأصناف",
    subtotal: "إجمالي البنود",
    itemDiscount: "خصم البنود",
    netTotal: "إجمالي الفاتورة",
    requiredItems: "أضف صنفاً واحداً على الأقل مع كمية صالحة قبل حفظ الفاتورة.",
    draftSaved: "حُفظت فاتورة المشتريات كمسودة",
    invoiceCompleted: "تمت عملية استلام فاتورة المشتريات بنجاح",
    attachmentSelected: "تم اختيار مستند للإرفاق",
    received: "تم الاستلام",
    draft: "مسودة",
    primary: "الأساسية",
  },
  en: {
    title: "Add purchase transaction",
    subtitle: "Purchase invoice",
    saveDraft: "Save draft",
    complete: "Complete transaction",
    reset: "Reset",
    invoiceNo: "Purchase invoice no.",
    reference: "Reference no.",
    date: "Date",
    status: "Status",
    branch: "Branch",
    costCenter: "Cost center",
    supplier: "Supplier",
    supplierHint: "Choose or enter supplier name",
    supplierAccount: "Supplier account",
    mainCategory: "Add items by main category",
    salesCategory: "Add items by subcategory",
    chooseCategory: "Choose category",
    addLine: "Add item",
    scan: "Item barcode",
    item: "Item (code – name)",
    unit: "Unit",
    quantity: "Quantity",
    unitCost: "Unit cost",
    discount: "Item discount",
    total: "Total (BHD)",
    code: "#",
    lineTotal: "Line total",
    generalDiscount: "Discount value",
    invoiceDiscount: "Discount type",
    currency: "Currency",
    exchangeRate: "Exchange rate",
    term: "Payment terms",
    allocation: "Cost center / discount",
    due: "Due amount",
    attachments: "Attachments",
    attachmentHint: "Attach invoice or supporting files (PDF, images, documents)",
    payNow: "Pay now",
    installment: "Installment payment",
    paymentMethod: "Payment method",
    cash: "Cash",
    notes: "Notes",
    notesHint: "Add internal notes for this invoice…",
    summaryItems: "Items",
    subtotal: "Items subtotal",
    itemDiscount: "Items discount",
    netTotal: "Invoice total",
    requiredItems: "Add at least one item with a valid quantity before saving the invoice.",
    draftSaved: "Purchase invoice saved as a draft",
    invoiceCompleted: "Purchase invoice received successfully",
    attachmentSelected: "Supporting document selected",
    received: "Received",
    draft: "Draft",
    primary: "Primary",
  },
} as const;

function money(value: number) {
  return `${value.toFixed(3)} BHD`;
}

export default function AdminPurchaseInvoice() {
  const { language, dir } = useLanguage();
  const c = copy[language === "ar" ? "ar" : "en"];
  const utils = trpc.useUtils();
  const attachmentRef = useRef<HTMLInputElement>(null);
  const [supplier, setSupplier] = useState("");
  const [reference, setReference] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [invoiceDate, setInvoiceDate] = useState(() => new Date().toISOString().slice(0, 16));
  const { data: branchList = [] } = trpc.branches.list.useQuery();
  const [chosenBranch, setBranch] = useState("");
  const branch = chosenBranch || branchList[0]?.name || "";
  const [costCenter, setCostCenter] = useState("");
  const [supplierAccount, setSupplierAccount] = useState("");
  const [paymentTerm, setPaymentTerm] = useState("نقدي");
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [notes, setNotes] = useState("");
  const [mainCategory, setMainCategory] = useState("");
  const [subCategory, setSubCategory] = useState("");
  const [invoiceDiscount, setInvoiceDiscount] = useState("0");
  const [isInstallment, setIsInstallment] = useState(false);
  const [isPaid, setIsPaid] = useState(false);
  const [attachmentName, setAttachmentName] = useState("");
  const [lines, setLines] = useState<InvoiceLine[]>([emptyLine()]);

  const { data: products = [], isLoading: productsLoading } = trpc.store.inventory.summary.useQuery();
  const refresh = () => {
    utils.store.inventory.summary.invalidate();
    utils.store.inventory.movements.invalidate();
    utils.store.purchaseOrders.list.invalidate();
  };
  const receiveMutation = trpc.store.purchaseOrders.receive.useMutation({
    onSuccess: () => {
      toast.success(c.invoiceCompleted);
      refresh();
      resetInvoice();
    },
    onError: (error) => toast.error(error.message),
  });
  const createMutation = trpc.store.purchaseOrders.create.useMutation({
    onError: (error) => toast.error(error.message),
  });

  const lineRows = useMemo(
    () =>
      lines.map((line) => {
        const quantity = Number(line.quantity) || 0;
        const unitCost = Number(line.unitCost) || 0;
        const discount = Math.max(0, Number(line.discount) || 0);
        const subtotal = quantity * unitCost;
        return { quantity, unitCost, discount: Math.min(discount, subtotal), subtotal, total: Math.max(0, subtotal - discount) };
      }),
    [lines]
  );
  const subtotal = lineRows.reduce((sum, line) => sum + line.subtotal, 0);
  const itemDiscount = lineRows.reduce((sum, line) => sum + line.discount, 0);
  const invoiceDiscountValue = Math.min(Math.max(0, Number(invoiceDiscount) || 0), subtotal - itemDiscount);
  const grandTotal = Math.max(0, subtotal - itemDiscount - invoiceDiscountValue);
  const validItems = lines
    .filter((line) => line.productId && Number(line.quantity) > 0)
    .map((line) => ({
      productId: Number(line.productId),
      quantity: Number(line.quantity),
      unitCost: line.unitCost.trim() ? Number(line.unitCost) : null,
    }));

  function updateLine(index: number, patch: Partial<InvoiceLine>) {
    setLines((current) => current.map((line, lineIndex) => (lineIndex === index ? { ...line, ...patch } : line)));
  }
  function resetInvoice() {
    setSupplier("");
    setReference("");
    setInvoiceNumber("");
    setNotes("");
    setLines([emptyLine()]);
    setInvoiceDiscount("0");
    setAttachmentName("");
    setIsPaid(false);
    setIsInstallment(false);
  }
  function submit(receive: boolean) {
    if (!validItems.length) {
      toast.error(c.requiredItems);
      return;
    }
    const documentNotes = [
      invoiceNumber.trim() ? `${c.invoiceNo}: ${invoiceNumber.trim()}` : "",
      reference.trim() ? `${c.reference}: ${reference.trim()}` : "",
      branch ? `${c.branch}: ${branch}` : "",
      costCenter ? `${c.costCenter}: ${costCenter}` : "",
      notes.trim(),
    ]
      .filter(Boolean)
      .join(" | ");
    createMutation.mutate(
      { supplierName: supplier.trim() || null, notes: documentNotes || null, items: validItems },
      {
        onSuccess: ({ id, reference: generatedReference }) => {
          if (receive) {
            receiveMutation.mutate({ id });
            return;
          }
          toast.success(`${c.draftSaved}: ${generatedReference}`);
          refresh();
          resetInvoice();
        },
      }
    );
  }

  const isSaving = createMutation.isPending || receiveMutation.isPending;
  const fieldClass = "h-9 rounded-sm border-slate-300 bg-white text-xs shadow-none focus-visible:ring-sky-500";
  const selectClass = "h-9 w-full rounded-sm border border-slate-300 bg-white px-2 text-xs outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100";

  return (
    <AdminLayout>
      <div dir={dir} className="min-h-full bg-slate-50 p-3 sm:p-5">
        <div className="mx-auto max-w-[1540px] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_16px_38px_-25px_rgba(15,23,42,0.35)]">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3">
            <div className="flex items-center gap-2 text-sky-700">
              <CirclePlus className="h-5 w-5" />
              <div><h1 className="text-sm font-bold">{c.title}</h1><p className="text-[11px] text-slate-500">{c.subtitle}</p></div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" className="h-8 border-sky-200 bg-sky-50 text-xs text-sky-700 hover:bg-sky-100" onClick={() => attachmentRef.current?.click()}><FolderUp className="h-3.5 w-3.5" />{c.attachments}</Button>
              <Button size="sm" className="h-8 bg-emerald-500 text-xs hover:bg-emerald-600" disabled={isSaving} onClick={() => submit(false)}>{createMutation.isPending && !receiveMutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}{c.saveDraft}</Button>
            </div>
          </header>

          <div className="space-y-4 p-4">
            <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-6">
              <Field label={c.costCenter}><Input className={fieldClass} value={costCenter} onChange={(event) => setCostCenter(event.target.value)} /></Field>
              <Field label={c.branch}><select aria-label={c.branch} className={`${fieldClass} w-full border px-2`} value={branch} onChange={(event) => setBranch(event.target.value)}>{branchList.map((item) => <option key={item.id} value={item.name}>{item.name}</option>)}</select></Field>
              <Field label={c.status}><select className={selectClass} defaultValue="received"><option value="received">{c.received}</option><option value="draft">{c.draft}</option></select></Field>
              <Field label={c.date}><Input className={fieldClass} type="datetime-local" value={invoiceDate} onChange={(event) => setInvoiceDate(event.target.value)} /></Field>
              <Field label={c.reference}><Input className={fieldClass} value={reference} onChange={(event) => setReference(event.target.value)} /></Field>
              <Field label={c.invoiceNo}><Input className={fieldClass} value={invoiceNumber} onChange={(event) => setInvoiceNumber(event.target.value)} /></Field>
            </section>

            <section className="grid gap-3 lg:grid-cols-[1.5fr_1fr]">
              <Field label={c.supplier}><div className="flex gap-2"><Input className={fieldClass} value={supplier} onChange={(event) => setSupplier(event.target.value)} placeholder={c.supplierHint} /><Button type="button" size="icon" variant="outline" className="h-9 w-9 border-sky-200 text-sky-700"><Plus className="h-4 w-4" /></Button></div></Field>
              <Field label={c.supplierAccount}><Input className={fieldClass} value={supplierAccount} onChange={(event) => setSupplierAccount(event.target.value)} placeholder={c.primary} /></Field>
            </section>

            <section className="grid gap-3 md:grid-cols-2">
              <Field label={c.mainCategory}><select className={selectClass} value={mainCategory} onChange={(event) => setMainCategory(event.target.value)}><option value="">{c.chooseCategory}</option><option value="grocery">مواد غذائية</option><option value="fresh">منتجات طازجة</option><option value="household">استهلاكات منزلية</option></select></Field>
              <Field label={c.salesCategory}><select className={selectClass} value={subCategory} onChange={(event) => setSubCategory(event.target.value)}><option value="">{c.chooseCategory}</option><option value="retail">تجزئة</option><option value="wholesale">جملة</option><option value="stock">مخزون</option></select></Field>
            </section>

            <section className="overflow-hidden rounded-md border border-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2">
                <div className="flex gap-2"><Button type="button" size="sm" variant="outline" className="h-8 border-sky-200 text-xs text-sky-700" onClick={() => setLines((current) => [...current, emptyLine()])}><Plus className="h-3.5 w-3.5" />{c.addLine}</Button><Button type="button" size="sm" variant="outline" className="h-8 text-xs"><Barcode className="h-3.5 w-3.5" />{c.scan}</Button></div>
                <span className="text-[11px] text-slate-500">{productsLoading ? "…" : `${products.length} ${c.summaryItems}`}</span>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-[1040px] w-full border-collapse text-start text-xs">
                  <thead className="bg-gradient-to-b from-[#378fc4] to-[#2078ad] text-white"><tr><Th>{c.code}</Th><Th className="min-w-[280px]">{c.item}</Th><Th>{c.unit}</Th><Th>{c.quantity}</Th><Th>{c.unitCost}</Th><Th>{c.discount}</Th><Th>{c.lineTotal}</Th><Th className="w-10" /></tr></thead>
                  <tbody>{lines.map((line, index) => {
                    const row = lineRows[index];
                    return <tr key={index} className="border-b border-slate-200 bg-white even:bg-slate-50/50"><td className="p-2 text-center font-medium text-slate-500">{index + 1}</td><td className="p-1.5"><select className={selectClass} value={line.productId} onChange={(event) => updateLine(index, { productId: event.target.value })}><option value="">{c.chooseCategory}</option>{products.map((product) => <option key={product.id} value={String(product.id)}>{product.name}</option>)}</select></td><td className="p-2 text-center text-slate-500">PC</td><td className="p-1.5"><Input className={fieldClass} type="number" min="1" step="1" value={line.quantity} onChange={(event) => updateLine(index, { quantity: event.target.value })} /></td><td className="p-1.5"><Input className={fieldClass} type="number" min="0" step="0.001" value={line.unitCost} onChange={(event) => updateLine(index, { unitCost: event.target.value })} /></td><td className="p-1.5"><Input className={fieldClass} type="number" min="0" step="0.001" value={line.discount} onChange={(event) => updateLine(index, { discount: event.target.value })} /></td><td className="p-2 text-center font-semibold text-slate-700">{row.total.toFixed(3)}</td><td className="p-1 text-center"><Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-rose-600 hover:bg-rose-50" disabled={lines.length === 1} onClick={() => setLines((current) => current.filter((_, lineIndex) => lineIndex !== index))}><Trash2 className="h-4 w-4" /></Button></td></tr>;
                  })}</tbody>
                </table>
              </div>
            </section>

            <section className="grid gap-3 lg:grid-cols-6">
              <Field label={c.generalDiscount}><Input className={fieldClass} type="number" min="0" step="0.001" value={invoiceDiscount} onChange={(event) => setInvoiceDiscount(event.target.value)} /></Field>
              <Field label={c.invoiceDiscount}><select className={selectClass}><option>قيمة ثابتة</option><option>نسبة مئوية</option></select></Field>
              <Field label={c.currency}><select className={selectClass}><option>BHD</option></select></Field>
              <Field label={c.exchangeRate}><Input className={fieldClass} value="1.000" readOnly /></Field>
              <Field label={c.term}><Input className={fieldClass} value={paymentTerm} onChange={(event) => setPaymentTerm(event.target.value)} /></Field>
              <Field label={c.allocation}><Input className={fieldClass} /></Field>
            </section>

            <section className="grid gap-4 border-y border-slate-200 py-4 lg:grid-cols-[1fr_1.2fr]">
              <div><p className="mb-2 text-xs font-semibold text-slate-700">{c.attachments}</p><button type="button" onClick={() => attachmentRef.current?.click()} className="flex min-h-20 w-full items-center justify-center gap-2 rounded-md border border-dashed border-sky-300 bg-sky-50/50 px-4 text-xs text-sky-700 transition-colors hover:bg-sky-50"><Paperclip className="h-4 w-4" />{attachmentName || c.attachmentHint}</button><input ref={attachmentRef} className="hidden" type="file" accept=".pdf,.jpg,.jpeg,.png,.doc,.docx,.xls,.xlsx" onChange={(event) => { const name = event.target.files?.[0]?.name; if (name) { setAttachmentName(name); toast.success(c.attachmentSelected); } }} /></div>
              <div className="rounded-md border border-slate-200 bg-slate-50 p-3"><div className="grid gap-3 sm:grid-cols-2"><label className="flex items-center gap-2 text-xs font-medium text-slate-700"><input type="checkbox" checked={isPaid} onChange={(event) => setIsPaid(event.target.checked)} className="h-4 w-4 accent-sky-600" />{c.payNow}</label><label className="flex items-center gap-2 text-xs font-medium text-slate-700"><input type="checkbox" checked={isInstallment} onChange={(event) => setIsInstallment(event.target.checked)} className="h-4 w-4 accent-sky-600" />{c.installment}</label></div><div className="mt-3 grid gap-3 sm:grid-cols-[1fr_1.1fr]"><Field label={c.paymentMethod}><select className={selectClass} value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}><option value="cash">{c.cash}</option><option value="bank">Benefit / Bank</option><option value="credit">Credit</option></select></Field><Field label={c.due}><div className="flex h-9 items-center rounded-sm border border-slate-300 bg-white px-3 text-sm font-bold text-slate-800">{money(grandTotal)}</div></Field></div></div>
            </section>

            <Field label={c.notes}><Textarea value={notes} onChange={(event) => setNotes(event.target.value)} placeholder={c.notesHint} className="min-h-24 rounded-sm border-slate-300 text-sm focus-visible:ring-sky-500" /></Field>
          </div>

          <footer className="grid gap-px bg-slate-200 sm:grid-cols-3"><Button type="button" variant="outline" className="h-11 rounded-none border-0 bg-rose-500 text-sm font-semibold text-white hover:bg-rose-600" onClick={resetInvoice}><RotateCcw className="h-4 w-4" />{c.reset}</Button><Button type="button" variant="outline" className="h-11 rounded-none border-0 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50" disabled={isSaving} onClick={() => submit(false)}><ArchiveRestore className="h-4 w-4" />{c.saveDraft}</Button><Button type="button" className="h-11 rounded-none bg-[#3187bd] text-sm font-semibold hover:bg-[#2078ad]" disabled={isSaving} onClick={() => submit(true)}>{isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}{c.complete}</Button></footer>
          <div className="grid gap-px border-t border-slate-200 bg-slate-200 sm:grid-cols-4"><Summary value={String(validItems.length)} label={c.summaryItems} /><Summary value={money(subtotal)} label={c.subtotal} /><Summary value={money(itemDiscount + invoiceDiscountValue)} label={c.itemDiscount} /><Summary value={money(grandTotal)} label={c.netTotal} strong /></div>
        </div>
      </div>
    </AdminLayout>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block min-w-0"><span className="mb-1 block text-[11px] font-semibold text-slate-700">{label} <span className="text-sky-600">*</span></span>{children}</label>;
}
function Th({ children, className = "" }: { children?: React.ReactNode; className?: string }) {
  return <th className={`border-s border-white/35 px-2 py-2 text-center text-[11px] font-bold ${className}`}>{children}</th>;
}
function Summary({ value, label, strong = false }: { value: string; label: string; strong?: boolean }) {
  return <div className="bg-white px-4 py-3 text-center"><div className={`text-sm ${strong ? "font-bold text-sky-700" : "font-semibold text-slate-800"}`}>{value}</div><div className="mt-1 text-[10px] text-slate-500">{label}</div></div>;
}

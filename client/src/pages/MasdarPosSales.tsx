import { useMemo, useState } from "react";
import { ArrowRight, ChevronDown, ChevronUp, Clock3, FileDown, FileText, KeyRound, LoaderCircle, MessageCircle, ReceiptText, RefreshCw, RotateCcw, Store, WalletCards } from "lucide-react";
import { useLocation } from "wouter";
import { toast } from "sonner";
import { PdfPreviewDialog } from "@/components/PdfPreviewDialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useLanguage } from "@/contexts/LanguageContext";
import { usePageMeta } from "@/hooks/usePageMeta";
import { trpc } from "@/lib/trpc";

type SaleItem = { productId?: number; name?: string; quantity?: number; unitPrice?: number; lineTotal?: number; unitLabel?: string };
type SaleRecord = {
  id: number;
  invoiceNumber: string;
  customerId: number | null;
  customerName: string | null;
  customerPhone: string | null;
  paymentMethod: string;
  paymentLinesJson: string | null;
  subtotal: string | number;
  discount: string | number;
  total: string | number;
  paidAmount: string | number;
  changeAmount: string | number;
  deferredAmount: string | number;
  deferredPaidAmount: string | number;
  itemsJson: string;
  invoicePdfUrl: string | null;
  returnedAt: Date | string | null;
  returnStatus: "none" | "partial" | "full";
  returnedItemsJson: string | null;
  returnNote: string | null;
  createdAt: Date | string;
};

function parseItems(raw: string) {
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((item): item is SaleItem => Boolean(item && typeof item === "object")) : [];
  } catch {
    return [];
  }
}

function parsePaymentLines(raw: string | null) {
  try {
    const parsed = raw ? JSON.parse(raw) as unknown : [];
    return Array.isArray(parsed) ? parsed.filter((line): line is { method?: string; amount?: number; authRef?: string } => Boolean(line && typeof line === "object")) : [];
  } catch {
    return [];
  }
}

const money = (value: unknown) => `${Number(value ?? 0).toFixed(3)} د.ب`;
const outstandingFor = (sale: SaleRecord) => Math.max(0, Number(sale.deferredAmount ?? 0) - Number(sale.deferredPaidAmount ?? 0));

export default function MasdarPosSales() {
  const { dir } = useLanguage();
  const { isAuthenticated, loading, admin } = useAdminAuth();
  const [location, navigate] = useLocation();
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [invoicePreview, setInvoicePreview] = useState<{ sale: SaleRecord; url: string | null } | null>(null);
  const [returnSale, setReturnSale] = useState<SaleRecord | null>(null);
  const [returnQuantities, setReturnQuantities] = useState<Record<number, number>>({});
  const [returnNote, setReturnNote] = useState("");
  const [managerPin, setManagerPin] = useState("");
  const [collectionSale, setCollectionSale] = useState<SaleRecord | null>(null);
  const [collectionAmount, setCollectionAmount] = useState("");
  const [collectionNote, setCollectionNote] = useState("");
  const isArabic = dir === "rtl";
  usePageMeta("masdarPosPortal", "metaDescMasdarPos");

  const requestedTerminalId = useMemo(() => {
    const fromUrl = Number(new URLSearchParams(location.split("?")[1] ?? "").get("terminalId"));
    if (Number.isInteger(fromUrl) && fromUrl > 0) return fromUrl;
    const stored = Number(window.localStorage.getItem("masdar-pos-terminal-id") ?? window.localStorage.getItem("masdar-pos-cashier-id"));
    return Number.isInteger(stored) && stored > 0 ? stored : null;
  }, [location]);
  const terminalsQuery = trpc.pos.terminals.useQuery(undefined, { enabled: isAuthenticated });
  const activeTerminal = useMemo(() => {
    const terminals = terminalsQuery.data ?? [];
    return terminals.find((terminal) => terminal.id === requestedTerminalId && terminal.isActive && terminal.canOperate && terminal.hasOpenShift)
      ?? terminals.find((terminal) => terminal.isActive && terminal.canOperate && terminal.hasOpenShift)
      ?? null;
  }, [requestedTerminalId, terminalsQuery.data]);
  const terminalId = activeTerminal?.id ?? 0;
  const salesQuery = trpc.pos.shiftSales.useQuery(
    { terminalId, limit: 250 },
    { enabled: isAuthenticated && terminalId > 0, refetchInterval: 15_000, refetchOnWindowFocus: true },
  );
  const sales = (salesQuery.data?.sales ?? []) as SaleRecord[];
  const totals = useMemo(() => ({
    count: sales.length,
    total: sales.reduce((sum, sale) => sum + Number(sale.total ?? 0), 0),
    paid: sales.reduce((sum, sale) => sum + Number(sale.paidAmount ?? 0), 0),
    discount: sales.reduce((sum, sale) => sum + Number(sale.discount ?? 0), 0),
  }), [sales]);
  const utils = trpc.useUtils();

  const saleInvoiceMutation = trpc.pos.saleInvoicePdf.useMutation({
    onSuccess: (result, variables) => {
      const sale = sales.find((entry) => entry.id === variables.saleId);
      if (sale) setInvoicePreview({ sale, url: result.url });
      toast.success(isArabic ? "تم تجهيز الفاتورة الكاملة." : "The full invoice is ready.");
    },
    onError: (error) => toast.error(error.message || (isArabic ? "تعذر تجهيز الفاتورة." : "Unable to prepare the invoice.")),
  });
  const returnMutation = trpc.pos.returnSale.useMutation({
    onSuccess: async (result) => {
      setReturnSale(null);
      setReturnNote("");
      setManagerPin("");
      await salesQuery.refetch();
      toast.success(isArabic ? (result.partial ? `تم إرجاع الأصناف المحددة من الفاتورة ${result.invoiceNumber}.` : `تم إرجاع الفاتورة ${result.invoiceNumber} بالكامل.`) : (result.partial ? `Selected items from invoice ${result.invoiceNumber} were returned.` : `Invoice ${result.invoiceNumber} was fully returned.`));
    },
    onError: (error) => toast.error(error.message || (isArabic ? "تعذر إرجاع الفاتورة." : "Unable to return the invoice.")),
  });
  const collectMutation = trpc.pos.collectSaleDeferredPayment.useMutation({
    onSuccess: async (result) => {
      setCollectionSale(null);
      setCollectionAmount("");
      setCollectionNote("");
      await Promise.all([salesQuery.refetch(), utils.customers.list.invalidate()]);
      toast.success(isArabic ? `تم تحصيل ${result.collected} د.ب وتبقى على الفاتورة ${result.invoiceBalance} د.ب.` : `${result.collected} BHD collected; ${result.invoiceBalance} BHD remains on the invoice.`);
    },
    onError: (error) => toast.error(error.message || (isArabic ? "تعذر تسجيل التحصيل." : "Unable to record the payment.")),
  });
  const invoiceSendLogMutation = trpc.whatsapp.invoiceSendLog.useMutation();

  const openInvoice = (sale: SaleRecord) => {
    setInvoicePreview({ sale, url: sale.invoicePdfUrl });
    if (!sale.invoicePdfUrl) saleInvoiceMutation.mutate({ terminalId, saleId: sale.id });
  };
  const confirmReturn = () => {
    if (!returnSale || !terminalId) return;
    if (!managerPin.trim()) {
      toast.error(isArabic ? "أدخل رمز مرور المدير لاعتماد الإرجاع." : "Enter the manager password to approve the return.");
      return;
    }
    const returnItems = Object.entries(returnQuantities).filter(([, quantity]) => quantity > 0).map(([itemIndex, quantity]) => ({ itemIndex: Number(itemIndex), quantity }));
    if (!returnItems.length) {
      toast.error(isArabic ? "حدد صنفاً واحداً وكمية للإرجاع." : "Select at least one item and quantity to return.");
      return;
    }
    returnMutation.mutate({ terminalId, saleId: returnSale.id, returnItems, managerPin: managerPin.trim(), note: returnNote.trim() || undefined });
  };
  const openReturn = (sale: SaleRecord) => {
    const items = parseItems(sale.itemsJson);
    setReturnSale(sale);
    setReturnQuantities(Object.fromEntries(items.map((item, index) => [index, 0])));
    setReturnNote("");
    setManagerPin("");
  };
  const openCollection = (sale: SaleRecord) => {
    setCollectionSale(sale);
    setCollectionAmount(outstandingFor(sale).toFixed(3));
    setCollectionNote("");
  };
  const confirmCollection = () => {
    if (!collectionSale || !terminalId) return;
    const amount = Number(collectionAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error(isArabic ? "أدخل مبلغ تحصيل صحيحاً." : "Enter a valid collection amount.");
      return;
    }
    collectMutation.mutate({ terminalId, saleId: collectionSale.id, amount, note: collectionNote.trim() || undefined });
  };
  const paymentLabel = (method: string) => ({ cash: "نقداً", benefit: "بنفت", atm: "شبكة", visa: "فيزا", mastercard: "ماستر", apple_pay: "Apple Pay", transfer: "تحويل", gift: "هدية", deferred: "آجل", mixed: "متعدد" }[method] ?? method);

  if (loading || !isAuthenticated) return <div className="min-h-[100dvh] bg-[#f4f8fb]" dir={dir} />;

  return (
    <>
      <div className="mpos-sales-page min-h-[100dvh] bg-[#f4f8fb] text-slate-800" dir={dir}>
        <div className="mx-auto flex min-h-[100dvh] w-full max-w-[520px] flex-col bg-white shadow-[0_0_42px_rgba(15,23,42,0.14)]">
          <header className="flex h-[76px] shrink-0 items-center justify-between bg-gradient-to-l from-[#164d75] via-[#216596] to-[#348dcc] px-4 text-white shadow-[0_4px_14px_rgba(11,77,120,0.18)]">
            <button type="button" onClick={() => navigate(`/masdar-pos${terminalId ? `?terminalId=${terminalId}` : ""}`)} className="inline-flex h-10 items-center gap-1 rounded-lg px-2 text-sm font-bold transition hover:bg-white/10 active:scale-95"><ArrowRight className="h-5 w-5" />{isArabic ? "العودة" : "Back"}</button>
            <div className="flex items-center gap-2"><span className="grid h-9 w-9 place-items-center rounded-xl bg-white/15"><ReceiptText className="h-5 w-5" /></span><div className="text-end"><p className="text-base font-black">{isArabic ? "المبيعات" : "Sales"}</p><p className="text-[10px] font-semibold tracking-wide text-white/70">MPos · {activeTerminal?.name ?? (isArabic ? "المحطة الحالية" : "Current terminal")}</p></div></div>
            <button type="button" onClick={() => void salesQuery.refetch()} disabled={salesQuery.isFetching} className="grid h-10 w-10 place-items-center rounded-lg transition hover:bg-white/10 active:scale-95" aria-label={isArabic ? "تحديث" : "Refresh"}>{salesQuery.isFetching ? <LoaderCircle className="h-5 w-5 animate-spin" /> : <RefreshCw className="h-5 w-5" />}</button>
          </header>

          <section className="mpos-sales-summary border-b border-sky-100 bg-gradient-to-r from-slate-50 to-sky-50 px-4 py-3">
            <div className="flex items-center justify-between gap-3"><div><p className="text-[11px] font-bold text-[#216596]">{isArabic ? "سجل فواتير الوردية" : "Shift invoice register"}</p><p className="mt-1 text-xs text-slate-500">{salesQuery.data?.shift ? (isArabic ? `وردية مفتوحة منذ ${new Date(salesQuery.data.shift.openedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : `Open since ${new Date(salesQuery.data.shift.openedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`) : (isArabic ? "لا توجد وردية مفتوحة حالياً" : "No open shift")}</p></div><span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1.5 text-xs font-bold text-emerald-700"><span className="h-2 w-2 rounded-full bg-emerald-500" />{isArabic ? "متصل" : "Live"}</span></div>
            <div className="mt-3 grid grid-cols-3 gap-2"><div className="rounded-xl border border-sky-100 bg-white p-2.5 text-center"><p className="text-lg font-black text-[#216596]">{totals.count}</p><p className="text-[10px] font-semibold text-slate-500">{isArabic ? "فاتورة" : "Invoices"}</p></div><div className="rounded-xl border border-sky-100 bg-white p-2.5 text-center"><p className="text-sm font-black text-[#216596]">{money(totals.total)}</p><p className="text-[10px] font-semibold text-slate-500">{isArabic ? "الإجمالي" : "Total"}</p></div><div className="rounded-xl border border-emerald-100 bg-white p-2.5 text-center"><p className="text-sm font-black text-emerald-700">{money(totals.discount)}</p><p className="text-[10px] font-semibold text-slate-500">{isArabic ? "الخصم" : "Discount"}</p></div></div>
          </section>

          <main className="min-h-0 flex-1 overflow-y-auto bg-slate-50 px-3 py-3">
            {salesQuery.isLoading ? <div className="grid min-h-64 place-items-center text-slate-500"><LoaderCircle className="h-7 w-7 animate-spin text-[#216596]" /></div> : !terminalId || !salesQuery.data?.shift ? <div className="grid min-h-64 place-items-center rounded-2xl border border-dashed border-slate-200 bg-white px-6 text-center"><div><span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-sky-50 text-[#216596]"><WalletCards className="h-7 w-7" /></span><p className="mt-3 font-bold text-slate-700">{isArabic ? "افتح الوردية أولاً" : "Open a shift first"}</p><p className="mt-1 text-xs leading-5 text-slate-500">{isArabic ? "ستظهر فواتير نقطة البيع هنا أثناء الوردية الحالية." : "POS invoices will appear here during the current shift."}</p><button type="button" onClick={() => navigate("/masdar-pos/cash-drawer")} className="mt-4 rounded-xl bg-[#216596] px-4 py-2 text-sm font-bold text-white shadow-sm transition hover:bg-[#164d75]">{isArabic ? "فتح السجل النقدي" : "Open cash register"}</button></div></div> : !sales.length ? <div className="grid min-h-64 place-items-center rounded-2xl border border-dashed border-slate-200 bg-white px-6 text-center"><div><span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-sky-50 text-[#216596]"><ReceiptText className="h-7 w-7" /></span><p className="mt-3 font-bold text-slate-700">{isArabic ? "لا توجد فواتير في الوردية" : "No invoices in this shift"}</p><p className="mt-1 text-xs text-slate-500">{isArabic ? "ستظهر الفواتير فور إتمام عمليات البيع." : "Invoices will appear as sales are completed."}</p></div></div> : <div className="space-y-2">{sales.map((sale) => {
              const expanded = expandedId === sale.id;
              const items = expanded ? parseItems(sale.itemsJson) : [];
              const deferredOutstanding = outstandingFor(sale);
              const isReturned = Boolean(sale.returnedAt) || sale.returnStatus === "full";
              const isPartiallyReturned = sale.returnStatus === "partial";
              return <article key={sale.id} className={`overflow-hidden rounded-2xl border bg-white shadow-sm transition-all ${expanded ? "border-sky-200 shadow-md" : "border-slate-100"}`}>
                <button type="button" onClick={() => setExpandedId(expanded ? null : sale.id)} className="flex w-full items-center gap-3 p-3 text-start"><span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${isReturned ? "bg-rose-100 text-rose-600" : "bg-gradient-to-br from-sky-100 to-emerald-50 text-[#216596]"}`}>{isReturned ? <RotateCcw className="h-5 w-5" /> : <FileText className="h-5 w-5" />}</span><span className="min-w-0 flex-1"><span className="flex items-center justify-between gap-2"><b className="font-mono text-sm text-[#164d75]" dir="ltr">{sale.invoiceNumber}</b><strong className="text-sm text-slate-800">{money(sale.total)}</strong></span><span className="mt-1 flex items-center justify-between gap-2 text-[11px] text-slate-500"><span className="truncate">{sale.customerName ?? (isArabic ? "عميل نقدي" : "Cash customer")}</span><span className="inline-flex shrink-0 items-center gap-1"><Clock3 className="h-3 w-3" />{new Date(sale.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span></span></span>{expanded ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}</button>
                <div className="flex items-center justify-between border-t border-slate-100 px-3 py-2 text-[10px]"><span className="font-semibold text-slate-500">{isArabic ? `طريقة الدفع: ${paymentLabel(sale.paymentMethod)}` : `Payment: ${paymentLabel(sale.paymentMethod)}`}</span><span className={`inline-flex items-center gap-1 rounded-full px-2 py-1 font-bold ${isReturned ? "bg-rose-50 text-rose-700" : isPartiallyReturned ? "bg-orange-50 text-orange-700" : "bg-amber-50 text-amber-700"}`}><span className={`h-1.5 w-1.5 rounded-full ${isReturned ? "bg-rose-500" : isPartiallyReturned ? "bg-orange-500" : "bg-amber-500"}`} />{isReturned ? (isArabic ? "مرتجعة بالكامل" : "Fully returned") : isPartiallyReturned ? (isArabic ? "مرتجعة جزئياً" : "Partially returned") : (isArabic ? "سيُرحّل عند إغلاق الوردية" : "Posted on shift close")}</span></div>
                {expanded ? <div className="border-t border-slate-100 bg-slate-50/70 px-3 py-3"><div className="space-y-2">{items.map((item, index) => <div key={`${sale.id}-${item.productId ?? index}`} className="flex items-center justify-between gap-3 text-xs"><span className="min-w-0 truncate font-semibold text-slate-700">{item.name ?? (isArabic ? "صنف" : "Item")} <span className="font-normal text-slate-400">× {item.quantity ?? 0}</span></span><span className="font-mono font-bold text-[#216596]">{money(item.lineTotal)}</span></div>)}{!items.length ? <p className="text-xs text-slate-500">{isArabic ? "لا تتوفر تفاصيل الأصناف." : "Item details unavailable."}</p> : null}</div><div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-200 pt-3 text-xs"><span className="text-slate-500">{isArabic ? "قبل الخصم" : "Subtotal"}<b className="ms-2 text-slate-700">{money(sale.subtotal)}</b></span><span className="text-end text-slate-500">{isArabic ? "المدفوع" : "Paid"}<b className="ms-2 text-emerald-700">{money(sale.paidAmount)}</b></span></div>
                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3"><Button type="button" size="sm" onClick={() => openInvoice(sale)} disabled={saleInvoiceMutation.isPending && saleInvoiceMutation.variables?.saleId === sale.id} className="gap-1.5 bg-[#216596] text-white hover:bg-[#164d75]">{saleInvoiceMutation.isPending && saleInvoiceMutation.variables?.saleId === sale.id ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <FileDown className="h-3.5 w-3.5" />}{isArabic ? "عرض الفاتورة كاملة" : "View full invoice"}</Button><Button type="button" size="sm" variant="outline" onClick={() => openReturn(sale)} disabled={isReturned || returnMutation.isPending} className="gap-1.5 border-rose-200 text-rose-700 hover:bg-rose-50"><RotateCcw className="h-3.5 w-3.5" />{isArabic ? (isPartiallyReturned ? "إرجاع أصناف أخرى" : "إرجاع أصناف") : (isPartiallyReturned ? "Return remaining items" : "Return items")}</Button>{sale.paymentMethod === "deferred" && deferredOutstanding > 0 && !isReturned ? <Button type="button" size="sm" variant="outline" onClick={() => openCollection(sale)} className="gap-1.5 border-emerald-200 text-emerald-700 hover:bg-emerald-50"><WalletCards className="h-3.5 w-3.5" />{isArabic ? "دفع الفاتورة الآجلة" : "Pay deferred invoice"}</Button> : null}</div>
                  {sale.paymentMethod === "deferred" ? <p className="mt-2 rounded-lg bg-amber-50 px-2.5 py-2 text-[11px] font-semibold text-amber-800">{isArabic ? `المتبقي من الفاتورة الآجلة: ${money(deferredOutstanding)}` : `Invoice deferred balance: ${money(deferredOutstanding)}`}</p> : null}
                  {isReturned && sale.returnNote ? <p className="mt-2 rounded-lg bg-rose-50 px-2.5 py-2 text-[11px] text-rose-700">{isArabic ? `ملاحظة الإرجاع: ${sale.returnNote}` : `Return note: ${sale.returnNote}`}</p> : null}
                </div> : null}
              </article>;
            })}</div>}
          </main>

          <footer className="flex shrink-0 items-center justify-between border-t border-slate-200 bg-white px-4 py-3 text-[11px] text-slate-500"><span className="inline-flex items-center gap-1.5"><Store className="h-4 w-4 text-[#216596]" />{admin?.name ?? (isArabic ? "كاشير مصدر" : "Masdar cashier")}</span><span>{isArabic ? "تحديث تلقائي كل 15 ثانية" : "Auto-refresh every 15 seconds"}</span></footer>
        </div>
      </div>

      <PdfPreviewDialog open={Boolean(invoicePreview?.sale)} url={invoicePreview?.url ?? null} loading={saleInvoiceMutation.isPending} title={isArabic ? "فاتورة البيع الكاملة" : "Full sales invoice"} description={invoicePreview?.sale ? (isArabic ? `الفاتورة ${invoicePreview.sale.invoiceNumber} جاهزة للطباعة أو المشاركة عبر واتساب.` : `Invoice ${invoicePreview.sale.invoiceNumber} is ready to print or share via WhatsApp.`) : ""} loadingLabel={isArabic ? "جارٍ تجهيز الفاتورة…" : "Preparing invoice…"} displayLoadingLabel={isArabic ? "جارٍ عرض الفاتورة…" : "Displaying invoice…"} printLabel={isArabic ? "طباعة الفاتورة" : "Print invoice"} downloadLabel={isArabic ? "تنزيل PDF" : "Download PDF"} shareLabel={isArabic ? "مشاركة PDF" : "Share PDF"} directShareLabel={isArabic ? "إرسال عبر واتساب" : "Send via WhatsApp"} sharingLabel={isArabic ? "جارٍ التجهيز…" : "Preparing…"} shareMessage={invoicePreview?.sale ? (isArabic ? `فاتورة نقطة البيع ${invoicePreview.sale.invoiceNumber} — الإجمالي ${money(invoicePreview.sale.total)}` : `POS invoice ${invoicePreview.sale.invoiceNumber} — total ${money(invoicePreview.sale.total)}`) : ""} whatsappPhone={invoicePreview?.sale?.customerPhone} invoiceNumber={invoicePreview?.sale?.invoiceNumber} onWhatsAppSend={async (data) => { await invoiceSendLogMutation.mutateAsync({ ...data, customerName: invoicePreview?.sale?.customerName ?? null }); }} fileName={`${invoicePreview?.sale?.invoiceNumber ?? "pos-invoice"}.pdf`} closeLabel={isArabic ? "إغلاق" : "Close"} unavailableLabel={isArabic ? "تعذر تحميل الفاتورة. أغلق النافذة وحاول مرة أخرى." : "The invoice could not be loaded. Close and try again."} dir={dir} onClose={() => setInvoicePreview(null)} />

      <Dialog open={Boolean(returnSale)} onOpenChange={(open) => { if (!open) { setReturnSale(null); setReturnNote(""); setReturnQuantities({}); setManagerPin(""); } }}>
        <DialogContent dir={dir} className="max-w-md">
          <DialogHeader><DialogTitle className="flex items-center gap-2 text-rose-700"><RotateCcw className="h-5 w-5" />{isArabic ? "تأكيد إرجاع الفاتورة" : "Confirm invoice return"}</DialogTitle><DialogDescription>{isArabic ? `سيتم إرجاع ${returnSale?.invoiceNumber ?? "الفاتورة"} ومنع الإرجاع المكرر. إذا كانت آجلة، سيُعكس الرصيد المتبقي في حساب العميل.` : `Return ${returnSale?.invoiceNumber ?? "the invoice"}. Duplicate returns are blocked; any outstanding deferred balance will be reversed.`}</DialogDescription></DialogHeader>
          <div className="max-h-64 space-y-2 overflow-y-auto rounded-xl border border-rose-100 bg-rose-50/40 p-2"><p className="text-xs font-bold text-rose-800">{isArabic ? "حدد الأصناف والكميات المرتجعة" : "Select items and return quantities"}</p>{returnSale ? parseItems(returnSale.itemsJson).map((item, index) => { const available = Math.max(0, Number(item.quantity ?? 0)); return <label key={`${returnSale.id}-return-${index}`} className="flex items-center gap-2 rounded-lg bg-white p-2 text-xs"><span className="min-w-0 flex-1 truncate font-semibold text-slate-700">{item.name ?? (isArabic ? "صنف" : "Item")} <span className="font-normal text-slate-400">({isArabic ? "المتاح" : "available"}: {available})</span></span><Input type="number" min={0} max={available} value={returnQuantities[index] ?? 0} onChange={(event) => setReturnQuantities((current) => ({ ...current, [index]: Math.min(available, Math.max(0, Number(event.target.value) || 0)) }))} className="h-9 w-20 text-center font-mono" /></label>; }) : null}</div>
          <Textarea value={returnNote} onChange={(event) => setReturnNote(event.target.value)} placeholder={isArabic ? "ملاحظة الإرجاع (اختيارية)" : "Return note (optional)"} className="min-h-24" />
          <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3"><div className="flex items-center gap-2 text-sm font-bold text-amber-900"><KeyRound className="h-4 w-4" />{isArabic ? "اعتماد المدير مطلوب" : "Manager approval required"}</div><p className="text-xs leading-5 text-amber-800">{isArabic ? "لن يتم تنفيذ الإرجاع أو تعديل المخزون إلا بعد التحقق من كلمة مرور المدير على الخادم." : "The return and inventory update will only proceed after the manager password is verified on the server."}</p><Input type="password" value={managerPin} onChange={(event) => setManagerPin(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") confirmReturn(); }} placeholder={isArabic ? "كلمة مرور المدير" : "Manager password"} autoComplete="current-password" className="h-11 border-amber-300 bg-white text-center font-mono" aria-label={isArabic ? "كلمة مرور المدير لاعتماد الإرجاع" : "Manager password for return approval"} /></div>
          <DialogFooter><Button type="button" variant="outline" onClick={() => setReturnSale(null)}>{isArabic ? "إلغاء" : "Cancel"}</Button><Button type="button" disabled={returnMutation.isPending} onClick={confirmReturn} className="gap-1.5 bg-rose-600 text-white hover:bg-rose-700">{returnMutation.isPending ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}{isArabic ? "تأكيد الإرجاع الجزئي" : "Confirm partial return"}</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(collectionSale)} onOpenChange={(open) => { if (!open) { setCollectionSale(null); setCollectionAmount(""); setCollectionNote(""); } }}>
        <DialogContent dir={dir} className="max-w-md">
          <DialogHeader><DialogTitle className="flex items-center gap-2 text-emerald-700"><WalletCards className="h-5 w-5" />{isArabic ? "تحصيل الفاتورة الآجلة" : "Collect deferred invoice"}</DialogTitle><DialogDescription>{collectionSale ? (isArabic ? `الفاتورة ${collectionSale.invoiceNumber} — المتبقي ${money(outstandingFor(collectionSale))}. يمكن تحصيل جزء أو كامل المبلغ.` : `Invoice ${collectionSale.invoiceNumber} — ${money(outstandingFor(collectionSale))} outstanding. Collect a partial or full amount.`) : ""}</DialogDescription></DialogHeader>
          <label className="space-y-1.5 text-sm font-semibold text-slate-700">{isArabic ? "مبلغ التحصيل" : "Collection amount"}<Input dir="ltr" inputMode="decimal" value={collectionAmount} onChange={(event) => setCollectionAmount(event.target.value)} className="h-11 text-center font-mono" /></label>
          <Textarea value={collectionNote} onChange={(event) => setCollectionNote(event.target.value)} placeholder={isArabic ? "ملاحظة التحصيل (اختيارية)" : "Collection note (optional)"} className="min-h-20" />
          <DialogFooter><Button type="button" variant="outline" onClick={() => setCollectionSale(null)}>{isArabic ? "إلغاء" : "Cancel"}</Button><Button type="button" disabled={collectMutation.isPending} onClick={confirmCollection} className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700">{collectMutation.isPending ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <WalletCards className="h-4 w-4" />}{isArabic ? "تسجيل التحصيل" : "Record payment"}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

import { useMemo, useState } from "react";
import { ArrowRight, ChevronDown, ChevronUp, Clock3, FileText, LoaderCircle, Menu, ReceiptText, RefreshCw, Store, WalletCards } from "lucide-react";
import { useLocation } from "wouter";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useLanguage } from "@/contexts/LanguageContext";
import { usePageMeta } from "@/hooks/usePageMeta";
import { trpc } from "@/lib/trpc";

type SaleItem = { productId?: number; name?: string; quantity?: number; unitPrice?: number; lineTotal?: number; unitLabel?: string };

function parseItems(raw: string) {
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((item): item is SaleItem => Boolean(item && typeof item === "object")) : [];
  } catch {
    return [];
  }
}

const money = (value: unknown) => `${Number(value ?? 0).toFixed(3)} د.ب`;

export default function MasdarPosSales() {
  const { dir } = useLanguage();
  const { isAuthenticated, loading, admin } = useAdminAuth();
  const [location, navigate] = useLocation();
  const [expandedId, setExpandedId] = useState<number | null>(null);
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
  const sales = salesQuery.data?.sales ?? [];
  const totals = useMemo(() => ({
    count: sales.length,
    total: sales.reduce((sum, sale) => sum + Number(sale.total ?? 0), 0),
    paid: sales.reduce((sum, sale) => sum + Number(sale.paidAmount ?? 0), 0),
    discount: sales.reduce((sum, sale) => sum + Number(sale.discount ?? 0), 0),
  }), [sales]);

  if (loading || !isAuthenticated) return <div className="min-h-[100dvh] bg-[#f4f8fb]" dir={dir} />;

  return (
    <div className="min-h-[100dvh] bg-[#f4f8fb] text-slate-800" dir={dir}>
      <div className="mx-auto flex min-h-[100dvh] w-full max-w-[520px] flex-col bg-white shadow-[0_0_42px_rgba(15,23,42,0.14)]">
        <header className="flex h-[76px] shrink-0 items-center justify-between bg-gradient-to-l from-[#164d75] via-[#216596] to-[#348dcc] px-4 text-white shadow-[0_4px_14px_rgba(11,77,120,0.18)]">
          <button type="button" onClick={() => navigate(`/masdar-pos${terminalId ? `?terminalId=${terminalId}` : ""}`)} className="inline-flex h-10 items-center gap-1 rounded-lg px-2 text-sm font-bold transition hover:bg-white/10 active:scale-95"><ArrowRight className="h-5 w-5" />{isArabic ? "العودة" : "Back"}</button>
          <div className="flex items-center gap-2"><span className="grid h-9 w-9 place-items-center rounded-xl bg-white/15"><ReceiptText className="h-5 w-5" /></span><div className="text-end"><p className="text-base font-black">{isArabic ? "المبيعات" : "Sales"}</p><p className="text-[10px] font-semibold tracking-wide text-white/70">MPos · {activeTerminal?.name ?? (isArabic ? "المحطة الحالية" : "Current terminal")}</p></div></div>
          <button type="button" onClick={() => void salesQuery.refetch()} disabled={salesQuery.isFetching} className="grid h-10 w-10 place-items-center rounded-lg transition hover:bg-white/10 active:scale-95" aria-label={isArabic ? "تحديث" : "Refresh"}>{salesQuery.isFetching ? <LoaderCircle className="h-5 w-5 animate-spin" /> : <RefreshCw className="h-5 w-5" />}</button>
        </header>

        <section className="border-b border-sky-100 bg-gradient-to-r from-slate-50 to-sky-50 px-4 py-3">
          <div className="flex items-center justify-between gap-3"><div><p className="text-[11px] font-bold text-[#216596]">{isArabic ? "سجل فواتير الوردية" : "Shift invoice register"}</p><p className="mt-1 text-xs text-slate-500">{salesQuery.data?.shift ? (isArabic ? `وردية مفتوحة منذ ${new Date(salesQuery.data.shift.openedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : `Open since ${new Date(salesQuery.data.shift.openedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`) : (isArabic ? "لا توجد وردية مفتوحة حالياً" : "No open shift")}</p></div><span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1.5 text-xs font-bold text-emerald-700"><span className="h-2 w-2 rounded-full bg-emerald-500" />{isArabic ? "متصل" : "Live"}</span></div>
          <div className="mt-3 grid grid-cols-3 gap-2"><div className="rounded-xl border border-sky-100 bg-white p-2.5 text-center"><p className="text-lg font-black text-[#216596]">{totals.count}</p><p className="text-[10px] font-semibold text-slate-500">{isArabic ? "فاتورة" : "Invoices"}</p></div><div className="rounded-xl border border-sky-100 bg-white p-2.5 text-center"><p className="text-sm font-black text-[#216596]">{money(totals.total)}</p><p className="text-[10px] font-semibold text-slate-500">{isArabic ? "الإجمالي" : "Total"}</p></div><div className="rounded-xl border border-emerald-100 bg-white p-2.5 text-center"><p className="text-sm font-black text-emerald-700">{money(totals.discount)}</p><p className="text-[10px] font-semibold text-slate-500">{isArabic ? "الخصم" : "Discount"}</p></div></div>
        </section>

        <main className="min-h-0 flex-1 overflow-y-auto bg-slate-50 px-3 py-3">
          {salesQuery.isLoading ? <div className="grid min-h-64 place-items-center text-slate-500"><LoaderCircle className="h-7 w-7 animate-spin text-[#216596]" /></div> : !terminalId || !salesQuery.data?.shift ? <div className="grid min-h-64 place-items-center rounded-2xl border border-dashed border-slate-200 bg-white px-6 text-center"><div><span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-sky-50 text-[#216596]"><WalletCards className="h-7 w-7" /></span><p className="mt-3 font-bold text-slate-700">{isArabic ? "افتح الوردية أولاً" : "Open a shift first"}</p><p className="mt-1 text-xs leading-5 text-slate-500">{isArabic ? "ستظهر فواتير نقطة البيع هنا أثناء الوردية الحالية." : "POS invoices will appear here during the current shift."}</p><button type="button" onClick={() => navigate("/masdar-pos/cash-drawer")} className="mt-4 rounded-xl bg-[#216596] px-4 py-2 text-sm font-bold text-white shadow-sm transition hover:bg-[#164d75]">{isArabic ? "فتح السجل النقدي" : "Open cash register"}</button></div></div> : !sales.length ? <div className="grid min-h-64 place-items-center rounded-2xl border border-dashed border-slate-200 bg-white px-6 text-center"><div><span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-sky-50 text-[#216596]"><ReceiptText className="h-7 w-7" /></span><p className="mt-3 font-bold text-slate-700">{isArabic ? "لا توجد فواتير في الوردية" : "No invoices in this shift"}</p><p className="mt-1 text-xs text-slate-500">{isArabic ? "ستظهر الفواتير فور إتمام عمليات البيع." : "Invoices will appear as sales are completed."}</p></div></div> : <div className="space-y-2">{sales.map((sale) => { const expanded = expandedId === sale.id; const items = expanded ? parseItems(sale.itemsJson) : []; return <article key={sale.id} className={`overflow-hidden rounded-2xl border bg-white shadow-sm transition-all ${expanded ? "border-sky-200 shadow-md" : "border-slate-100"}`}><button type="button" onClick={() => setExpandedId(expanded ? null : sale.id)} className="flex w-full items-center gap-3 p-3 text-start"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-sky-100 to-emerald-50 text-[#216596]"><FileText className="h-5 w-5" /></span><span className="min-w-0 flex-1"><span className="flex items-center justify-between gap-2"><b className="font-mono text-sm text-[#164d75]" dir="ltr">{sale.invoiceNumber}</b><strong className="text-sm text-slate-800">{money(sale.total)}</strong></span><span className="mt-1 flex items-center justify-between gap-2 text-[11px] text-slate-500"><span className="truncate">{sale.customerName ?? (isArabic ? "عميل نقدي" : "Cash customer")}</span><span className="inline-flex shrink-0 items-center gap-1"><Clock3 className="h-3 w-3" />{new Date(sale.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span></span></span>{expanded ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}</button><div className="flex items-center justify-between border-t border-slate-100 px-3 py-2 text-[10px]"><span className="font-semibold text-slate-500">{isArabic ? `طريقة الدفع: ${sale.paymentMethod}` : `Payment: ${sale.paymentMethod}`}</span><span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-1 font-bold text-amber-700"><span className="h-1.5 w-1.5 rounded-full bg-amber-500" />{isArabic ? "سيُرحّل عند إغلاق الوردية" : "Posted on shift close"}</span></div>{expanded ? <div className="border-t border-slate-100 bg-slate-50/70 px-3 py-3"><div className="space-y-2">{items.map((item, index) => <div key={`${sale.id}-${item.productId ?? index}`} className="flex items-center justify-between gap-3 text-xs"><span className="min-w-0 truncate font-semibold text-slate-700">{item.name ?? (isArabic ? "صنف" : "Item")} <span className="font-normal text-slate-400">× {item.quantity ?? 0}</span></span><span className="font-mono font-bold text-[#216596]">{money(item.lineTotal)}</span></div>)}{!items.length ? <p className="text-xs text-slate-500">{isArabic ? "لا تتوفر تفاصيل الأصناف." : "Item details unavailable."}</p> : null}</div><div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-200 pt-3 text-xs"><span className="text-slate-500">{isArabic ? "قبل الخصم" : "Subtotal"}<b className="ms-2 text-slate-700">{money(sale.subtotal)}</b></span><span className="text-end text-slate-500">{isArabic ? "المدفوع" : "Paid"}<b className="ms-2 text-emerald-700">{money(sale.paidAmount)}</b></span></div></div> : null}</article>; })}</div>}
        </main>

        <footer className="flex shrink-0 items-center justify-between border-t border-slate-200 bg-white px-4 py-3 text-[11px] text-slate-500"><span className="inline-flex items-center gap-1.5"><Store className="h-4 w-4 text-[#216596]" />{admin?.name ?? (isArabic ? "كاشير مصدر" : "Masdar cashier")}</span><span>{isArabic ? "تحديث تلقائي كل 15 ثانية" : "Auto-refresh every 15 seconds"}</span></footer>
      </div>
    </div>
  );
}

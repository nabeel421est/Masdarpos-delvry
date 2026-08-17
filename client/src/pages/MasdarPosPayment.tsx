import { ChevronDown, Minus, Plus, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useLanguage } from "@/contexts/LanguageContext";
import { usePageMeta } from "@/hooks/usePageMeta";

function money(value: number) {
  return Math.max(0, value).toFixed(3);
}

const paymentMethods = [
  { id: "cash", label: "نقداً cash" },
  { id: "benefit", label: "نفت Benefit" },
  { id: "atm", label: "شبكة ATM" },
  { id: "visa", label: "فيزا كارد" },
  { id: "mastercard", label: "ماستر كارد" },
  { id: "transfer", label: "تحويل إلى بنك السلام" },
  { id: "gift", label: "بطاقة هدية" },
];

export default function MasdarPosPayment() {
  const { dir } = useLanguage();
  const { isAuthenticated, loading } = useAdminAuth();
  const [location, navigate] = useLocation();
  const [selectedMethod, setSelectedMethod] = useState("cash");
  const search = useMemo(() => new URLSearchParams(location.split("?")[1] ?? ""), [location]);
  const terminalId = search.get("terminalId");
  const total = Math.max(0, Number(search.get("total") ?? 0) || 0);
  const itemCount = Math.max(0, Number(search.get("items") ?? 0) || 0);
  const cashierName = search.get("cashier")?.trim() || (dir === "rtl" ? "كاشير مصدر - MASDAR" : "Masdar cashier");
  const [paidAmount, setPaidAmount] = useState(total);
  const isArabic = dir === "rtl";
  usePageMeta("masdarPosPortal", "metaDescMasdarPos");

  useEffect(() => {
    if (!loading && !isAuthenticated) navigate("/masdar-pos/login");
  }, [isAuthenticated, loading, navigate]);

  useEffect(() => setPaidAmount(total), [total]);

  const saleUrl = `/masdar-pos/sale${terminalId ? `?terminalId=${terminalId}` : ""}`;
  const remaining = Math.max(0, total - paidAmount);

  if (loading || !isAuthenticated) {
    return <div className="min-h-screen bg-white" />;
  }

  return (
    <div className="min-h-[100svh] bg-white font-sans text-[#171717]" dir={dir}>
      <main className="mx-auto flex min-h-[100svh] w-full max-w-[660px] flex-col overflow-hidden bg-white" aria-label={isArabic ? "دفع فاتورة البيع" : "Sale invoice payment"}>
        <header className="grid h-[38px] shrink-0 grid-cols-[1fr_1.9fr] bg-[#378ac4] text-white" dir={dir}>
          <button type="button" onClick={() => navigate(saleUrl)} className="flex items-center justify-center gap-1 bg-[#e91d68] text-[15px] font-medium transition-colors hover:bg-[#d9165c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white" aria-label={isArabic ? "إغلاق والعودة للفواتير" : "Close and return to invoice"}>
            <X className="h-4 w-4" strokeWidth={2.4} />
            {isArabic ? "إغلاق" : "Close"}
          </button>
          <h1 className="flex items-center justify-center px-3 text-[15px] font-medium">{isArabic ? "دفع فاتورة البيع" : "Sale invoice payment"}</h1>
        </header>

        <section className="space-y-3 px-4 py-3" dir={dir}>
          <label className="grid grid-cols-[auto_1fr] items-center gap-4 text-[15px] font-medium">
            <span className="whitespace-nowrap">{isArabic ? "الكاشير" : "Cashier"}</span>
            <span className="flex h-[29px] items-center justify-between border border-[#9c9c9c] bg-white px-2 text-[15px] font-normal" dir="rtl">
              <span className="truncate">{cashierName}</span>
              <ChevronDown className="h-4 w-4" fill="currentColor" />
            </span>
          </label>
          <label className="grid grid-cols-[auto_1fr] items-center gap-4 text-[15px] font-medium">
            <span className="whitespace-nowrap">{isArabic ? "قالب الفاتورة" : "Invoice template"}</span>
            <span className="flex h-[29px] items-center justify-between border border-[#2d89be] bg-white px-2 text-[15px] font-normal" dir="rtl">
              <span>فاتورة ضريبية مبسطة مع الشعار</span>
              <ChevronDown className="h-4 w-4" fill="currentColor" />
            </span>
          </label>
        </section>

        <section className="mx-4 flex min-h-[205px] flex-1 flex-col bg-[#f5f5f5] px-4 py-2" aria-label={isArabic ? "وسائل الدفع" : "Payment methods"}>
          <div className="grid h-[37px] grid-cols-[1fr_3fr_1fr] border border-[#a4a4a4] bg-white" dir="ltr">
            <button type="button" onClick={() => setPaidAmount((amount) => Math.max(0, amount - 0.1))} className="flex items-center justify-center border-r border-[#a4a4a4] hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#348dcc]" aria-label={isArabic ? "إنقاص المبلغ" : "Decrease amount"}><Minus className="h-4 w-4" strokeWidth={3} /></button>
            <input value={money(paidAmount)} onChange={(event) => setPaidAmount(Math.max(0, Number(event.target.value) || 0))} inputMode="decimal" className="min-w-0 bg-white text-center font-mono text-[27px] font-medium outline-none focus:bg-sky-50" aria-label={isArabic ? "المبلغ المدفوع" : "Paid amount"} />
            <button type="button" onClick={() => setPaidAmount((amount) => amount + 0.1)} className="flex items-center justify-center border-l border-[#a4a4a4] hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#348dcc]" aria-label={isArabic ? "زيادة المبلغ" : "Increase amount"}><Plus className="h-5 w-5" strokeWidth={3} /></button>
          </div>
          <div className="mt-2 flex flex-wrap justify-end gap-1.5" dir="rtl">
            {paymentMethods.map((method) => (
              <button key={method.id} type="button" onClick={() => setSelectedMethod(method.id)} className={`h-[32px] rounded-[9px] bg-white px-3 text-[13px] shadow-[0_1px_3px_rgba(0,0,0,0.04)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#348dcc] ${selectedMethod === method.id ? "bg-[#348dcc] text-white" : "text-[#111] hover:bg-slate-100"}`}>{method.label}</button>
            ))}
          </div>
        </section>

        <section className="px-4 pt-3" dir={dir}>
          <div className="flex h-[28px] items-center justify-between px-1">
            <span className="text-[15px]">أجل</span>
            <span className="h-4 w-4 border-2 border-[#8a8a8a] bg-white" aria-hidden="true" />
          </div>
          <div className="mt-1 grid border border-[#d5d7d7] text-[16px]">
            {[
              ["الأصناف", `${itemCount} (${money(total)})`],
              ["إجمالي المستحق", money(total)],
              ["إجمالي الدفع", money(paidAmount)],
              ["الباقي", money(remaining)],
            ].map(([label, value]) => (
              <div key={label} className="grid h-[39px] grid-cols-2 border-b border-[#d5d7d7] last:border-b-0">
                <span className="flex items-center justify-center border-l border-[#d5d7d7] bg-[#f3f7f8]">{label}</span>
                <span className="flex items-center justify-center bg-white font-mono text-[20px]">{value}</span>
              </div>
            ))}
          </div>
          <label className="mt-3 block text-end text-[14px]">ملاحظة البيع
            <textarea className="mt-1 h-[72px] w-full resize-none bg-[#f1f1f1] p-2 text-sm outline-none focus:ring-1 focus:ring-[#348dcc]" aria-label={isArabic ? "ملاحظة البيع" : "Sale note"} />
          </label>
        </section>

        <footer className="p-4 pt-5">
          <button type="button" onClick={() => toast.info(isArabic ? "سيتم تفعيل إتمام العملية في الخطوة التالية." : "Completing the sale will be enabled in the next step.")} className="h-[78px] w-full rounded-[3px] bg-[#6fc36f] text-[17px] font-medium text-white shadow-[inset_0_-2px_0_rgba(38,113,38,0.18)] transition-colors hover:bg-[#61b761] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#348dcc] focus-visible:ring-offset-2">{isArabic ? "إتمام العملية" : "Complete transaction"}</button>
        </footer>
      </main>
    </div>
  );
}

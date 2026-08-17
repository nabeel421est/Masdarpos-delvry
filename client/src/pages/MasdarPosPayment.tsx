export { default } from "./MasdarPosPaymentSplit";

/*
import { Banknote, Bike, CheckCircle2, ChevronDown, CircleDollarSign, CreditCard, Minus, Plus, Truck, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useLanguage } from "@/contexts/LanguageContext";
import { usePageMeta } from "@/hooks/usePageMeta";
import { trpc } from "@/lib/trpc";

type PaymentContext = {
  terminalId?: number | null;
  customerId?: number | null;
  items: Array<{ productId: number; quantity: number }>;
  discount?: number;
  couponCode?: string;
};

function money(value: number) {
  return Math.max(0, value).toFixed(3);
}

const paymentMethods = [
  { id: "cash" as const, label: "نقداً", icon: Banknote },
  { id: "benefit" as const, label: "نفت", icon: CreditCard },
  { id: "atm" as const, label: "شبكة", icon: CircleDollarSign },
  { id: "visa" as const, label: "فيزا", icon: CreditCard },
  { id: "mastercard" as const, label: "ماستر", icon: CreditCard },
  { id: "transfer" as const, label: "تحويل", icon: CircleDollarSign },
  { id: "gift" as const, label: "هدية", icon: CreditCard },
];

export default function MasdarPosPayment() {
  const { dir } = useLanguage();
  const { admin, isAuthenticated, loading } = useAdminAuth();
  const [location, navigate] = useLocation();
  const isArabic = dir === "rtl";
  const search = useMemo(() => new URLSearchParams(location.split("?")[1] ?? ""), [location]);
  const routeTerminalId = Math.max(0, Number(search.get("terminalId") ?? 0) || 0);
  const total = Math.max(0, Number(search.get("total") ?? 0) || 0);
  const itemCount = Math.max(0, Number(search.get("items") ?? 0) || 0);
  const routeCustomerId = Math.max(0, Number(search.get("customerId") ?? 0) || 0);
  const [context, setContext] = useState<PaymentContext | null>(null);
  const [selectedTerminalId, setSelectedTerminalId] = useState(routeTerminalId);
  const [selectedMethod, setSelectedMethod] = useState<(typeof paymentMethods)[number]["id"]>("cash");
  const [paidAmount, setPaidAmount] = useState(total);
  const [isDeferred, setIsDeferred] = useState(false);
  const [fulfillmentType, setFulfillmentType] = useState<"instant" | "delivery">("instant");
  const [driverId, setDriverId] = useState<number | null>(null);
  const [notes, setNotes] = useState("");
  usePageMeta("masdarPosPortal", "metaDescMasdarPos");

  const terminalsQuery = trpc.pos.manageTerminals.useQuery(undefined, { enabled: isAuthenticated });
  const driversQuery = trpc.drivers.list.useQuery(undefined, { enabled: isAuthenticated && fulfillmentType === "delivery" });
  const customersQuery = trpc.customers.list.useQuery(undefined, { enabled: isAuthenticated });
  const isManager = admin?.role === "admin" || admin?.role === "manager" || admin?.role === "super_admin";
  const availableTerminals = useMemo(() => {
    const all = (terminalsQuery.data ?? []).filter((terminal) => terminal.isActive);
    return isManager ? all : all.filter((terminal) => terminal.id === routeTerminalId);
  }, [isManager, routeTerminalId, terminalsQuery.data]);
  const activeDrivers = useMemo(() => (driversQuery.data ?? []).filter((driver) => driver.isActive), [driversQuery.data]);
  const customerId = (context?.customerId ?? routeCustomerId) || undefined;
  const selectedCustomer = useMemo(() => (customersQuery.data ?? []).find((customer) => customer.id === customerId), [customerId, customersQuery.data]);
  const remaining = Math.max(0, total - paidAmount);
  const payableMethod = isDeferred ? "deferred" : selectedMethod;
  const saleUrl = `/masdar-pos/sale${selectedTerminalId ? `?terminalId=${selectedTerminalId}` : ""}`;

  useEffect(() => {
    if (!loading && !isAuthenticated) navigate("/masdar-pos/login");
  }, [isAuthenticated, loading, navigate]);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem("masdarpos-payment-context");
      if (raw) setContext(JSON.parse(raw) as PaymentContext);
    } catch {
      setContext(null);
    }
  }, []);

  useEffect(() => setPaidAmount(isDeferred ? 0 : total), [isDeferred, total]);
  useEffect(() => {
    if (!isManager && routeTerminalId) setSelectedTerminalId(routeTerminalId);
  }, [isManager, routeTerminalId]);

  const completeSaleMutation = trpc.pos.completeSale.useMutation({
    onSuccess: (result) => {
      try { sessionStorage.removeItem("masdarpos-payment-context"); } catch {}
      toast.success(isArabic ? `تم إتمام الفاتورة ${result.invoiceNumber}` : `Invoice ${result.invoiceNumber} completed`);
      window.setTimeout(() => navigate(saleUrl), 650);
    },
    onError: (error) => toast.error(error.message),
  });

  const completeTransaction = () => {
    if (!context?.items?.length) {
      toast.error(isArabic ? "تعذر العثور على أصناف الفاتورة. ارجع إلى شاشة البيع ثم أعد المحاولة." : "Invoice items are unavailable. Return to sale and try again.");
      return;
    }
    if (!selectedTerminalId) {
      toast.error(isArabic ? "اختر محطة كاشير صالحة أولاً." : "Choose a valid cashier terminal first.");
      return;
    }
    if (isDeferred && (!selectedCustomer || !selectedCustomer.hasDeferredAccount)) {
      toast.error(isArabic ? "الدفع الآجل يتطلب عميلاً بحساب آجل مفعّل." : "Deferred payment requires a customer with an enabled deferred account.");
      return;
    }
    if (fulfillmentType === "delivery" && !driverId) {
      toast.error(isArabic ? "اختر مندوب توصيل نشطاً للطلب." : "Choose an active delivery driver.");
      return;
    }
    completeSaleMutation.mutate({
      terminalId: selectedTerminalId,
      customerId,
      fulfillmentType,
      driverId: fulfillmentType === "delivery" ? driverId ?? undefined : undefined,
      paymentMethod: payableMethod,
      paidAmount: isDeferred ? 0 : paidAmount,
      discount: context.discount ?? 0,
      couponCode: context.couponCode,
      notes: notes.trim() || undefined,
      items: context.items,
    });
  };

  if (loading || !isAuthenticated) return <div className="min-h-screen bg-white" />;

  return (
    <div className="min-h-[100svh] bg-white font-sans text-[#17212a]" dir={dir}>
      <main className="mx-auto flex min-h-[100svh] w-full max-w-[660px] flex-col overflow-hidden bg-white" aria-label={isArabic ? "دفع فاتورة البيع" : "Sale invoice payment"}>
        <header className="grid h-[42px] shrink-0 grid-cols-[1fr_1.9fr] bg-gradient-to-l from-[#216596] to-[#348dcc] text-white" dir={dir}>
          <button type="button" onClick={() => navigate(saleUrl)} className="flex items-center justify-center gap-1 bg-[#e91d68] text-[15px] font-semibold transition-colors hover:bg-[#d9165c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"><X className="h-4 w-4" strokeWidth={2.4} />{isArabic ? "إغلاق" : "Close"}</button>
          <h1 className="flex items-center justify-center px-3 text-[15px] font-semibold">{isArabic ? "دفع فاتورة البيع" : "Sale invoice payment"}</h1>
        </header>

        <section className="space-y-3 px-4 py-3" dir={dir}>
          <label className="grid grid-cols-[auto_1fr] items-center gap-4 text-[15px] font-semibold"><span className="whitespace-nowrap">{isArabic ? "الكاشير" : "Cashier"}</span><span className="relative"><select value={selectedTerminalId || ""} onChange={(event) => setSelectedTerminalId(Number(event.target.value))} disabled={!isManager} className="h-[32px] w-full appearance-none border border-[#8ab8d8] bg-sky-50 px-2 pe-8 text-[14px] font-medium text-[#15496e] outline-none focus:ring-2 focus:ring-[#348dcc]/40 disabled:cursor-not-allowed disabled:bg-slate-50"><option value="" disabled>{isArabic ? "اختر المحطة" : "Choose terminal"}</option>{availableTerminals.map((terminal) => <option key={terminal.id} value={terminal.id}>{terminal.name} {terminal.code ? `(${terminal.code})` : ""}</option>)}</select><span className="pointer-events-none absolute inset-y-0 end-2 flex items-center text-[#216596]"><ChevronDown className="h-4 w-4" /></span></span></label>
          <div className="grid grid-cols-[auto_1fr] items-center gap-4 text-[15px] font-semibold"><span className="whitespace-nowrap">{isArabic ? "قالب الفاتورة" : "Invoice template"}</span><span className="flex h-[32px] items-center justify-between border border-[#8ab8d8] bg-white px-2 text-[14px] font-medium text-[#235f8b]">{isArabic ? "فاتورة ضريبية مبسطة مع الشعار" : "Simplified tax invoice with logo"}<CheckCircle2 className="h-4 w-4 text-[#62a96c]" /></span></div>
        </section>

        <section className="mx-4 flex min-h-[225px] flex-1 flex-col rounded-sm border border-slate-100 bg-[#f5f8fa] px-4 py-3" aria-label={isArabic ? "وسائل الدفع" : "Payment methods"}>
          <div className="grid h-[50px] grid-cols-[1fr_3fr_1fr] overflow-hidden rounded-md border border-[#9fc5de] bg-white shadow-sm" dir="ltr"><button type="button" onClick={() => setPaidAmount((amount) => Math.max(0, amount - 0.1))} disabled={isDeferred} className="flex items-center justify-center border-r border-[#d5e4ee] text-[#216596] hover:bg-sky-50 disabled:cursor-not-allowed disabled:text-slate-300"><Minus className="h-4 w-4" strokeWidth={3} /></button><input value={money(isDeferred ? 0 : paidAmount)} onChange={(event) => setPaidAmount(Math.max(0, Number(event.target.value) || 0))} disabled={isDeferred} inputMode="decimal" className="min-w-0 bg-white text-center font-mono text-[27px] font-semibold text-[#173c5c] outline-none focus:bg-sky-50 disabled:text-slate-400" aria-label={isArabic ? "المبلغ المدفوع؛ يظهر المتبقي أسفل الملخص" : "Paid amount; remaining amount appears below the summary"} /><button type="button" onClick={() => setPaidAmount((amount) => amount + 0.1)} disabled={isDeferred} className="flex items-center justify-center border-l border-[#d5e4ee] text-[#216596] hover:bg-sky-50 disabled:cursor-not-allowed disabled:text-slate-300"><Plus className="h-5 w-5" strokeWidth={3} /></button></div>
          <p className="mt-2 text-center text-[12px] font-semibold text-[#216596]">{isArabic ? `إجمالي الفاتورة: ${money(total)} د.ب · المتبقي: ${money(isDeferred ? total : remaining)} د.ب` : `Invoice total: ${money(total)} BHD · Remaining: ${money(isDeferred ? total : remaining)} BHD`}</p>
          <div className="mt-3 flex flex-wrap justify-center gap-2">{paymentMethods.map((method) => { const Icon = method.icon; return <button key={method.id} type="button" onClick={() => { setIsDeferred(false); setSelectedMethod(method.id); }} className={`flex h-[36px] items-center gap-1.5 rounded-lg border px-3 text-[13px] font-semibold shadow-sm transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#348dcc] ${!isDeferred && selectedMethod === method.id ? "border-[#216596] bg-[#216596] text-white" : "border-white bg-white text-[#34556d] hover:border-[#a8cce3] hover:bg-sky-50"}`}><Icon className="h-3.5 w-3.5" />{method.label}</button>; })}</div>
        </section>

        <section className="px-4 pt-3" dir={dir}>
          <div className="grid grid-cols-2 gap-2"><button type="button" onClick={() => { setFulfillmentType("instant"); setDriverId(null); }} className={`flex h-11 items-center justify-center gap-2 rounded-md border text-[14px] font-semibold transition-colors ${fulfillmentType === "instant" ? "border-[#216596] bg-sky-50 text-[#216596]" : "border-slate-200 bg-white text-slate-500"}`}><Banknote className="h-4 w-4" />{isArabic ? "فوراً" : "Instant"}</button><button type="button" onClick={() => setFulfillmentType("delivery")} className={`flex h-11 items-center justify-center gap-2 rounded-md border text-[14px] font-semibold transition-colors ${fulfillmentType === "delivery" ? "border-[#216596] bg-sky-50 text-[#216596]" : "border-slate-200 bg-white text-slate-500"}`}><Truck className="h-4 w-4" />{isArabic ? "طلبات التوصيل" : "Delivery orders"}</button></div>
          {fulfillmentType === "delivery" ? <label className="mt-2 flex items-center gap-2 rounded-md border border-[#b7d4e9] bg-sky-50 p-2 text-[13px] font-semibold text-[#235f8b]"><Bike className="h-4 w-4" /><select value={driverId ?? ""} onChange={(event) => setDriverId(Number(event.target.value) || null)} className="min-w-0 flex-1 bg-transparent text-[13px] outline-none"><option value="">{isArabic ? "اختر مندوب توصيل نشطاً" : "Choose an active driver"}</option>{activeDrivers.map((driver) => <option key={driver.id} value={driver.id}>{driver.name} · {driver.phone}</option>)}</select></label> : null}
          <button type="button" onClick={() => setIsDeferred((value) => !value)} className={`mt-3 flex h-[34px] w-full items-center justify-between rounded-md border px-3 transition-colors ${isDeferred ? "border-[#216596] bg-[#216596] text-white" : "border-slate-200 bg-white text-slate-700"}`}><span className="text-[14px] font-semibold">{isArabic ? "بيع آجل — قيد على حساب العميل" : "Deferred sale — charge customer account"}</span><span className={`grid h-5 w-5 place-items-center rounded border ${isDeferred ? "border-white bg-white text-[#216596]" : "border-slate-400 bg-white text-transparent"}`}><CheckCircle2 className="h-4 w-4" /></span></button>
          {isDeferred ? <p className={`mt-1.5 rounded-md px-2 py-1.5 text-[11px] font-medium ${selectedCustomer?.hasDeferredAccount ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>{selectedCustomer?.hasDeferredAccount ? (isArabic ? `${selectedCustomer.name}: سيُقيّد ${money(total)} د.ب على حسابه الآجل.` : `${selectedCustomer.name}: ${money(total)} BHD will be charged to the deferred account.`) : (isArabic ? "اختر من شاشة البيع عميلاً بحساب آجل مفعّل لإتمام البيع الآجل." : "Select a customer with an enabled deferred account from the sale screen.")}</p> : null}
          <div className="mt-2 grid overflow-hidden rounded-md border border-[#d5e1e8] text-[15px]">{[[isArabic ? "الأصناف" : "Items", `${itemCount} (${money(total)})`], [isArabic ? "إجمالي المستحق" : "Amount due", money(total)], [isArabic ? "إجمالي الدفع" : "Paid amount", money(isDeferred ? 0 : paidAmount)], [isArabic ? "الباقي" : "Remaining", money(isDeferred ? total : remaining)]].map(([label, value]) => <div key={label} className="grid h-[36px] grid-cols-2 border-b border-[#d5e1e8] last:border-b-0"><span className="flex items-center justify-center bg-[#f2f7fa] text-[13px] font-semibold text-[#34556d]">{label}</span><span className="flex items-center justify-center bg-white font-mono text-[18px] font-semibold text-[#1d557e]">{value}</span></div>)}</div>
          <label className="mt-3 block text-end text-[13px] font-semibold text-[#34556d]">{isArabic ? "ملاحظة البيع" : "Sale note"}<textarea value={notes} onChange={(event) => setNotes(event.target.value)} className="mt-1 h-[64px] w-full resize-none rounded-md border border-slate-100 bg-[#f6f8f9] p-2 text-sm font-normal outline-none focus:ring-2 focus:ring-[#348dcc]/30" aria-label={isArabic ? "ملاحظة البيع" : "Sale note"} /></label>
        </section>

        <footer className="p-4 pt-5"><button type="button" onClick={completeTransaction} disabled={completeSaleMutation.isPending} className="flex h-[68px] w-full items-center justify-center gap-2 rounded-md bg-gradient-to-l from-[#5eaf69] to-[#86cc8e] text-[17px] font-semibold text-white shadow-[inset_0_-2px_0_rgba(38,113,38,0.18)] transition-all hover:brightness-95 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#348dcc] focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-65"><CheckCircle2 className="h-5 w-5" />{completeSaleMutation.isPending ? (isArabic ? "جارِ إتمام العملية…" : "Completing transaction…") : (isArabic ? "إتمام العملية" : "Complete transaction")}</button></footer>
      </main>
    </div>
  );
}
*/

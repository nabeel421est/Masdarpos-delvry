import AdminLayout from "@/components/AdminLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { ChevronLeft, ChevronRight, Download, FileSpreadsheet, Filter, HelpCircle, Plus, Printer, ReceiptText, Search, SlidersHorizontal } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";

type SaleState = "completed" | "pending" | "cancelled";

type SaleRow = {
  id: string;
  reference: string;
  customer: string;
  terminal: string;
  total: string;
  paid: string;
  balance: string;
  state: SaleState;
  payment: string;
  date: string;
};

const POS_SALES: SaleRow[] = [];

const saleStateStyles: Record<SaleState, string> = {
  completed: "border-emerald-200 bg-emerald-50 text-emerald-700",
  pending: "border-amber-200 bg-amber-50 text-amber-700",
  cancelled: "border-rose-200 bg-rose-50 text-rose-700",
};

export default function AdminPOSSales() {
  const { isAuthenticated, loading } = useAdminAuth();
  const { language, dir } = useLanguage();
  const [, navigate] = useLocation();
  const isArabic = language === "ar";
  const [search, setSearch] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("all");
  const [branch, setBranch] = useState("all");

  useEffect(() => {
    if (!loading && !isAuthenticated) navigate("/admin");
  }, [isAuthenticated, loading, navigate]);

  const rows = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase();
    return POS_SALES.filter((sale) => {
      const matchesSearch = !normalizedSearch || [sale.id, sale.reference, sale.customer, sale.terminal].some((value) => value.toLocaleLowerCase().includes(normalizedSearch));
      const matchesStatus = paymentStatus === "all" || sale.state === paymentStatus;
      return matchesSearch && matchesStatus;
    });
  }, [paymentStatus, search]);

  const actionNotice = (label: string) => toast.info(isArabic ? `${label} سيكون متاحاً عند ربط مبيعات نقاط البيع.` : `${label} will be available when POS sales are connected.`);

  if (loading) return <AdminLayout><div className="p-6 text-center text-muted-foreground">{isArabic ? "جارٍ تحميل مبيعات نقاط البيع..." : "Loading POS sales..."}</div></AdminLayout>;
  if (!isAuthenticated) return null;

  const copy = isArabic
    ? { title: "مبيعات نقاط البيع", description: "تابع مبيعات الفروع والمحطات ومدفوعاتها من شاشة واحدة.", newSale: "عملية بيع جديدة", export: "تصدير", print: "طباعة", search: "بحث", searchHint: "رقم العملية أو العميل أو المحطة", status: "حالة الدفع", branch: "الفرع", all: "الكل", completed: "عملية مكتملة", pending: "معلّقة", cancelled: "ملغاة", noSales: "لا توجد مبيعات نقاط بيع مطابقة", noSalesHint: "ستظهر هنا المعاملات فور تسجيلها من محطات البيع.", filters: "عوامل التصفية", total: "المجموع العام", paid: "مدفوع", balance: "الباقي", page: "الصفحة 1 من 1" }
    : { title: "Point of Sale Sales", description: "Follow branch and terminal sales and their payments from one screen.", newSale: "New sale", export: "Export", print: "Print", search: "Search", searchHint: "Sale number, customer, or terminal", status: "Payment status", branch: "Branch", all: "All", completed: "Completed", pending: "Pending", cancelled: "Cancelled", noSales: "No matching POS sales", noSalesHint: "Transactions will appear here once recorded from POS terminals.", filters: "Filters", total: "Grand total", paid: "Paid", balance: "Balance", page: "Page 1 of 1" };

  return (
    <AdminLayout>
      <main className="min-h-full bg-slate-50/70 p-4 sm:p-6" dir={dir}>
        <section className="section-hero relative overflow-hidden p-5 sm:p-6" style={{ ["--section-grad" as string]: "var(--grad-store)" }}>
          <div className="absolute -top-12 -start-10 h-40 w-40 rounded-full bg-white/10 blur-3xl" />
          <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="mb-2 flex items-center gap-2 text-sky-100"><span className="grid h-8 w-8 place-items-center rounded-lg bg-white/15 ring-1 ring-white/20"><ReceiptText className="h-4 w-4" /></span><span className="text-xs font-semibold tracking-wide">{isArabic ? "نقاط البيع" : "Point of sale"}</span></div>
              <h1 className="text-xl font-bold text-white sm:text-2xl">{copy.title}</h1>
              <p className="mt-1 text-sm text-sky-100">{copy.description}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => actionNotice(copy.newSale)} className="bg-white text-sky-800 hover:bg-sky-50"><Plus className="me-1.5 h-4 w-4" />{copy.newSale}</Button>
              <Button size="sm" variant="outline" onClick={() => actionNotice(copy.print)} className="border-white/30 bg-white/10 text-white hover:bg-white/20 hover:text-white"><Printer className="me-1.5 h-4 w-4" />{copy.print}</Button>
              <Button size="sm" variant="outline" onClick={() => actionNotice(copy.export)} className="border-white/30 bg-white/10 text-white hover:bg-white/20 hover:text-white"><FileSpreadsheet className="me-1.5 h-4 w-4" />{copy.export}</Button>
            </div>
          </div>
        </section>

        <section className="mt-5 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 p-4">
            <div className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-800"><SlidersHorizontal className="h-4 w-4 text-sky-600" />{copy.filters}</div>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[minmax(0,1.5fr)_180px_180px_auto] xl:items-end">
              <div className="space-y-1.5"><Label htmlFor="pos-sales-search" className="text-xs font-semibold text-slate-600">{copy.search}</Label><div className="relative"><Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><Input id="pos-sales-search" value={search} onChange={(event) => setSearch(event.target.value)} className="ps-9" placeholder={copy.searchHint} /></div></div>
              <div className="space-y-1.5"><Label className="text-xs font-semibold text-slate-600">{copy.status}</Label><Select value={paymentStatus} onValueChange={setPaymentStatus}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">{copy.all}</SelectItem><SelectItem value="completed">{copy.completed}</SelectItem><SelectItem value="pending">{copy.pending}</SelectItem><SelectItem value="cancelled">{copy.cancelled}</SelectItem></SelectContent></Select></div>
              <div className="space-y-1.5"><Label className="text-xs font-semibold text-slate-600">{copy.branch}</Label><Select value={branch} onValueChange={setBranch}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">{copy.all}</SelectItem><SelectItem value="main">{isArabic ? "الفرع الرئيسي" : "Main branch"}</SelectItem></SelectContent></Select></div>
              <Button variant="outline" onClick={() => { setSearch(""); setPaymentStatus("all"); setBranch("all"); }}><Filter className="me-1.5 h-4 w-4 text-sky-600" />{isArabic ? "إعادة ضبط" : "Reset"}</Button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-[1050px] w-full text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-500"><tr><th className="px-4 py-3 text-start">{isArabic ? "رقم" : "No."}</th><th className="px-4 py-3 text-start">{isArabic ? "التاريخ" : "Date"}</th><th className="px-4 py-3 text-start">{isArabic ? "الرقم المرجعي" : "Reference"}</th><th className="px-4 py-3 text-start">{isArabic ? "العميل" : "Customer"}</th><th className="px-4 py-3 text-start">{isArabic ? "المحطة" : "Terminal"}</th><th className="px-4 py-3 text-start">{isArabic ? "المجموع العام" : "Total"}</th><th className="px-4 py-3 text-start">{isArabic ? "المدفوع" : "Paid"}</th><th className="px-4 py-3 text-start">{isArabic ? "الباقي" : "Balance"}</th><th className="px-4 py-3 text-start">{copy.status}</th><th className="px-4 py-3 text-start">{isArabic ? "الإجراء" : "Action"}</th></tr></thead>
              <tbody>
                {rows.map((sale) => <tr key={sale.id} className="border-b border-slate-100 transition-colors hover:bg-sky-50/40"><td className="px-4 py-3 font-mono text-xs text-slate-600">{sale.id}</td><td className="px-4 py-3 text-xs text-slate-600">{sale.date}</td><td className="px-4 py-3 font-medium text-slate-800">{sale.reference}</td><td className="px-4 py-3">{sale.customer}</td><td className="px-4 py-3 text-slate-600">{sale.terminal}</td><td className="px-4 py-3 font-mono">{sale.total} BD</td><td className="px-4 py-3 font-mono text-emerald-700">{sale.paid} BD</td><td className="px-4 py-3 font-mono text-slate-600">{sale.balance} BD</td><td className="px-4 py-3"><Badge variant="outline" className={saleStateStyles[sale.state]}>{sale.state === "completed" ? copy.completed : sale.state === "pending" ? copy.pending : copy.cancelled}</Badge></td><td className="px-4 py-3"><Button size="icon" variant="ghost" onClick={() => actionNotice(isArabic ? "عرض العملية" : "View sale")} aria-label={isArabic ? "عرض العملية" : "View sale"}><HelpCircle className="h-4 w-4 text-sky-600" /></Button></td></tr>)}
                {!rows.length && <tr><td colSpan={10} className="p-0"><div className="grid min-h-72 place-items-center px-6 text-center"><div><div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-sky-50 text-sky-600"><ReceiptText className="h-6 w-6" /></div><p className="font-bold text-slate-700">{copy.noSales}</p><p className="mt-1 max-w-sm text-sm text-slate-400">{copy.noSalesHint}</p></div></div></td></tr>}
              </tbody>
            </table>
          </div>
          <footer className="flex flex-col gap-3 border-t border-slate-100 bg-slate-50/60 p-3 sm:flex-row sm:items-center sm:justify-between"><div className="flex items-center gap-1"><Button size="icon" variant="outline" disabled><ChevronRight className="h-4 w-4" /></Button><Badge className="bg-sky-600 px-2 py-1 text-white hover:bg-sky-600">1</Badge><Button size="icon" variant="outline" disabled><ChevronLeft className="h-4 w-4" /></Button><span className="ms-2 text-xs text-slate-500">{copy.page}</span></div><div className="grid grid-cols-3 gap-5 text-xs"><span><b className="block text-slate-700">0.000 BD</b>{copy.total}</span><span><b className="block text-emerald-700">0.000 BD</b>{copy.paid}</span><span><b className="block text-slate-700">0.000 BD</b>{copy.balance}</span></div></footer>
        </section>
      </main>
    </AdminLayout>
  );
}

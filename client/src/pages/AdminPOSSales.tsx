import AdminLayout from "@/components/AdminLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { trpc } from "@/lib/trpc";
import { ChevronLeft, ChevronRight, Download, FileSpreadsheet, Filter, HelpCircle, Plus, Printer, ReceiptText, Search, SlidersHorizontal } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";

export default function AdminPOSSales() {
  const { isAuthenticated, loading } = useAdminAuth();
  const { language, dir } = useLanguage();
  const [, navigate] = useLocation();
  const isMasdarPosRoute = window.location.pathname.startsWith("/masdar-pos");
  const isArabic = language === "ar";
  const [search, setSearch] = useState("");
  const tierSalesQuery = trpc.pos.quantityTierSalesReport.useQuery(undefined, { enabled: isAuthenticated });

  useEffect(() => {
    if (!loading && !isAuthenticated) navigate(isMasdarPosRoute ? "/masdar-pos/login" : "/admin");
  }, [isAuthenticated, isMasdarPosRoute, loading, navigate]);

  const rows = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase();
    return (tierSalesQuery.data ?? []).filter((row) => !normalizedSearch || [row.productName, row.tierLabel].some((value) => value.toLocaleLowerCase().includes(normalizedSearch)));
  }, [search, tierSalesQuery.data]);

  const totals = useMemo(() => rows.reduce((total, row) => ({ quantity: total.quantity + row.quantity, revenue: total.revenue + row.revenue, savings: total.savings + row.savings }), { quantity: 0, revenue: 0, savings: 0 }), [rows]);

  const actionNotice = (label: string) => toast.info(isArabic ? `${label} سيكون متاحاً عند ربط مبيعات نقاط البيع.` : `${label} will be available when POS sales are connected.`);

  if (loading) return <AdminLayout><div className="p-6 text-center text-muted-foreground">{isArabic ? "جارٍ تحميل مبيعات نقاط البيع..." : "Loading POS sales..."}</div></AdminLayout>;
  if (!isAuthenticated) return null;

  const copy = isArabic
    ? { title: "تقرير مبيعات شرائح الكميات", description: "يعرض الكمية والإيراد والتوفير الفعلي لكل شريحة تسعير مطبقة في نقطة البيع.", newSale: "فتح نقطة البيع", export: "تصدير", print: "طباعة", search: "بحث", searchHint: "اسم الصنف أو نطاق الشريحة", noSales: "لا توجد مبيعات بشرائح كمية مطابقة", noSalesHint: "ستظهر البيانات بعد إتمام مبيعات تستخدم شرائح تسعير الكمية.", filters: "البحث في التقرير", total: "إجمالي الإيراد", paid: "إجمالي الوفر", balance: "إجمالي الكمية", page: "تقرير حي" }
    : { title: "Quantity Tier Sales Report", description: "Shows actual quantity, revenue, and savings for every quantity pricing tier applied at POS.", newSale: "Open POS", export: "Export", print: "Print", search: "Search", searchHint: "Product or tier range", noSales: "No matching quantity-tier sales", noSalesHint: "Data appears after sales using quantity pricing tiers are completed.", filters: "Report search", total: "Total revenue", paid: "Total savings", balance: "Total quantity", page: "Live report" };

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
              <Button size="sm" onClick={() => navigate("/point-of-sale/register")} className="bg-white text-sky-800 hover:bg-sky-50"><Plus className="me-1.5 h-4 w-4" />{copy.newSale}</Button>
              <Button size="sm" variant="outline" onClick={() => actionNotice(copy.print)} className="border-white/30 bg-white/10 text-white hover:bg-white/20 hover:text-white"><Printer className="me-1.5 h-4 w-4" />{copy.print}</Button>
              <Button size="sm" variant="outline" onClick={() => actionNotice(copy.export)} className="border-white/30 bg-white/10 text-white hover:bg-white/20 hover:text-white"><FileSpreadsheet className="me-1.5 h-4 w-4" />{copy.export}</Button>
            </div>
          </div>
        </section>

        <section className="mt-5 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 p-4">
            <div className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-800"><SlidersHorizontal className="h-4 w-4 text-sky-600" />{copy.filters}</div>
            <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
              <div className="space-y-1.5"><Label htmlFor="pos-sales-search" className="text-xs font-semibold text-slate-600">{copy.search}</Label><div className="relative"><Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><Input id="pos-sales-search" value={search} onChange={(event) => setSearch(event.target.value)} className="ps-9" placeholder={copy.searchHint} /></div></div>
              <Button variant="outline" onClick={() => setSearch("")}><Filter className="me-1.5 h-4 w-4 text-sky-600" />{isArabic ? "إعادة ضبط" : "Reset"}</Button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-[800px] w-full text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-500"><tr><th className="px-4 py-3 text-start">{isArabic ? "الصنف" : "Product"}</th><th className="px-4 py-3 text-start">{isArabic ? "شريحة الكمية" : "Quantity tier"}</th><th className="px-4 py-3 text-start">{isArabic ? "سعر الشريحة" : "Tier price"}</th><th className="px-4 py-3 text-start">{isArabic ? "الكمية" : "Quantity"}</th><th className="px-4 py-3 text-start">{isArabic ? "الفواتير" : "Invoices"}</th><th className="px-4 py-3 text-start">{isArabic ? "الإيراد" : "Revenue"}</th><th className="px-4 py-3 text-start">{isArabic ? "التوفير" : "Savings"}</th></tr></thead>
              <tbody>
                {rows.map((row) => <tr key={`${row.productId}-${row.tierLabel}-${row.unitPrice}`} className="border-b border-slate-100 transition-colors hover:bg-sky-50/40"><td className="px-4 py-3 font-medium text-slate-800">{row.productName}</td><td className="px-4 py-3"><Badge variant="outline" className="border-violet-200 bg-violet-50 text-violet-700">{row.tierLabel}</Badge></td><td className="px-4 py-3 font-mono">{row.unitPrice.toFixed(3)} BD</td><td className="px-4 py-3 font-mono">{row.quantity}</td><td className="px-4 py-3">{row.invoiceCount}</td><td className="px-4 py-3 font-mono font-semibold text-sky-700">{row.revenue.toFixed(3)} BD</td><td className="px-4 py-3 font-mono font-semibold text-emerald-700">{row.savings.toFixed(3)} BD</td></tr>)}
                {!rows.length && <tr><td colSpan={7} className="p-0"><div className="grid min-h-72 place-items-center px-6 text-center"><div><div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-sky-50 text-sky-600"><ReceiptText className="h-6 w-6" /></div><p className="font-bold text-slate-700">{tierSalesQuery.isLoading ? (isArabic ? "جارٍ تحميل التقرير..." : "Loading report...") : copy.noSales}</p><p className="mt-1 max-w-sm text-sm text-slate-400">{copy.noSalesHint}</p></div></div></td></tr>}
              </tbody>
            </table>
          </div>
          <footer className="flex flex-col gap-3 border-t border-slate-100 bg-slate-50/60 p-3 sm:flex-row sm:items-center sm:justify-between"><span className="text-xs text-slate-500">{copy.page}</span><div className="grid grid-cols-3 gap-5 text-xs"><span><b className="block text-sky-700">{totals.revenue.toFixed(3)} BD</b>{copy.total}</span><span><b className="block text-emerald-700">{totals.savings.toFixed(3)} BD</b>{copy.paid}</span><span><b className="block text-slate-700">{totals.quantity}</b>{copy.balance}</span></div></footer>
        </section>
      </main>
    </AdminLayout>
  );
}

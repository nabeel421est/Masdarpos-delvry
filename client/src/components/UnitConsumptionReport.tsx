import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { trpc } from "@/lib/trpc";
import { BarChart3, Boxes, CalendarDays, Loader2, PackageCheck } from "lucide-react";
import { useMemo, useState } from "react";
import { useLanguage } from "@/contexts/LanguageContext";

function toStartOfDay(value: string) {
  return value ? new Date(`${value}T00:00:00`).getTime() : null;
}
function toEndOfDay(value: string) {
  return value ? new Date(`${value}T23:59:59.999`).getTime() : null;
}
function formatNumber(value: number, maximumFractionDigits = 3) {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits }).format(value || 0);
}

export default function UnitConsumptionReport() {
  const { language, dir } = useLanguage();
  const isArabic = language === "ar";
  const today = new Date();
  const defaultTo = today.toISOString().slice(0, 10);
  const defaultFrom = new Date(today.getTime() - 29 * 86400000).toISOString().slice(0, 10);
  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(defaultTo);
  const input = useMemo(() => ({ fromTs: toStartOfDay(from), toTs: toEndOfDay(to), productId: null }), [from, to]);
  const { data, isLoading, isFetching } = trpc.store.unitConsumptionReport.useQuery(input, { refetchInterval: 60000 });

  const labels = isArabic
    ? { title: "تقرير استهلاك وحدات المتجر", hint: "تفصيل الوحدات المباعة وتحويلها إلى الوحدات الأساسية المستهلكة من المخزون.", from: "من تاريخ", to: "إلى تاريخ", orders: "الطلبات المحتسبة", sold: "الوحدات المباعة", base: "الوحدات الأساسية المستهلكة", revenue: "قيمة المبيعات", product: "الصنف", unit: "الوحدة المباعة", factor: "معامل التحويل", quantity: "الكمية المباعة", consumed: "المستهلك الأساسي", noData: "لا توجد مبيعات ضمن الفترة المحددة", orderCount: "طلب" }
    : { title: "Store Unit Consumption Report", hint: "See sold units and their equivalent base stock consumption.", from: "From date", to: "To date", orders: "Included orders", sold: "Units sold", base: "Base units consumed", revenue: "Sales revenue", product: "Product", unit: "Sold unit", factor: "Conversion factor", quantity: "Sold quantity", consumed: "Base consumed", noData: "No sales found for the selected period", orderCount: "orders" };

  return (
    <div dir={dir} className="space-y-5">
      <Card className="overflow-hidden border-emerald-100 shadow-sm">
        <CardContent className="p-0">
          <div className="flex flex-wrap items-center justify-between gap-4 bg-gradient-to-l from-emerald-50 via-teal-50 to-cyan-50 p-5">
            <div className="flex items-center gap-3">
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-emerald-600 text-white shadow-lg shadow-emerald-200"><BarChart3 className="h-5 w-5" /></span>
              <div><h2 className="font-bold text-emerald-950">{labels.title}</h2><p className="mt-1 text-sm text-emerald-900/70">{labels.hint}</p></div>
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <div className="space-y-1.5"><Label className="text-xs">{labels.from}</Label><div className="relative"><CalendarDays className="absolute start-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input type="date" value={from} onChange={event => setFrom(event.target.value)} className="w-[155px] ps-9 bg-white/80" /></div></div>
              <div className="space-y-1.5"><Label className="text-xs">{labels.to}</Label><div className="relative"><CalendarDays className="absolute start-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input type="date" value={to} onChange={event => setTo(event.target.value)} className="w-[155px] ps-9 bg-white/80" /></div></div>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[[labels.orders, data?.totalOrders ?? 0, "bg-sky-50 text-sky-800"], [labels.sold, formatNumber(data?.totalSoldQuantity ?? 0), "bg-violet-50 text-violet-800"], [labels.base, formatNumber(data?.totalBaseQuantityConsumed ?? 0), "bg-amber-50 text-amber-800"], [labels.revenue, `${formatNumber(data?.totalRevenue ?? 0)} BHD`, "bg-emerald-50 text-emerald-800"]].map(([label, value, tone]) => <Card key={String(label)} className={`${tone} border-0`}><CardContent className="p-4"><p className="text-xs font-semibold opacity-75">{label}</p><p className="mt-1 text-2xl font-black">{value}</p></CardContent></Card>)}
      </div>

      <Card className="overflow-hidden border-emerald-100 shadow-sm">
        <CardContent className="p-0">
          <div className="flex items-center justify-between border-b border-emerald-100 px-5 py-4"><div className="flex items-center gap-2 font-bold"><Boxes className="h-5 w-5 text-emerald-600" />{labels.title}</div>{isFetching && <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />}</div>
          <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-sm"><thead className="bg-emerald-50/80 text-muted-foreground"><tr>{[labels.product, labels.unit, labels.factor, labels.quantity, labels.consumed, labels.revenue, labels.orders].map(label => <th key={label} className="px-5 py-3 text-start font-bold">{label}</th>)}</tr></thead><tbody>{isLoading ? <tr><td colSpan={7} className="p-12 text-center"><Loader2 className="mx-auto h-6 w-6 animate-spin text-emerald-600" /></td></tr> : !data?.rows.length ? <tr><td colSpan={7} className="p-14 text-center text-muted-foreground"><PackageCheck className="mx-auto mb-2 h-9 w-9 opacity-30" />{labels.noData}</td></tr> : data.rows.map((row, index) => <tr key={`${row.productId ?? row.name}-${row.unitLabel}-${row.unitFactor}`} className="border-t border-border/70 transition-colors hover:bg-emerald-50/40 even:bg-slate-50/40"><td className="px-5 py-3 font-semibold">{row.name}</td><td className="px-5 py-3"><span className="rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-700">{row.unitLabel}</span></td><td className="px-5 py-3 font-mono">× {formatNumber(row.unitFactor)}</td><td className="px-5 py-3 font-mono">{formatNumber(row.soldQuantity)}</td><td className="px-5 py-3 font-black text-emerald-700">{formatNumber(row.baseQuantityConsumed)}</td><td className="px-5 py-3 font-mono">{formatNumber(row.revenue)} BHD</td><td className="px-5 py-3 text-muted-foreground">{row.ordersCount} {labels.orderCount}</td></tr>)}</tbody></table></div>
        </CardContent>
      </Card>
    </div>
  );
}

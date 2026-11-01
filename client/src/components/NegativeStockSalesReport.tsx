import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { DataTableToolbar } from "@/components/DataTableToolbar";
import { useLanguage } from "@/contexts/LanguageContext";
import { trpc } from "@/lib/trpc";
import { AlertTriangle, Clock3, UserRound } from "lucide-react";
import { useMemo, useState } from "react";

function formatDate(value: Date | string | null | undefined, language: string) {
  if (!value) return "—";
  return new Date(value).toLocaleString(language === "ar" ? "ar-BH" : "en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export default function NegativeStockSalesReport() {
  const { language, dir } = useLanguage();
  const [search, setSearch] = useState("");
  const { data: rows = [], isLoading } = trpc.store.inventory.negativeStockSales.useQuery({ limit: 500 });
  const filteredRows = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    if (!query) return rows;
    return rows.filter((row) =>
      [row.productName, row.productCode, row.barcode, row.employeeName, row.employeeUsername, row.referenceId, row.note]
        .filter(Boolean)
        .some((value) => String(value).toLocaleLowerCase().includes(query))
    );
  }, [rows, search]);
  const ar = language === "ar";

  return (
    <Card className="overflow-hidden border-rose-100 shadow-sm">
      <div className="border-b border-rose-100 bg-gradient-to-l from-rose-50 via-orange-50 to-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-rose-600 text-white shadow-lg shadow-rose-200">
              <AlertTriangle className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-lg font-bold text-rose-950">{ar ? "تقرير مبيعات الرصيد السالب" : "Negative stock sales report"}</h2>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-rose-900/70">
                {ar ? "يعرض العمليات التي تم فيها البيع بعد نفاد رصيد الصنف، مع الموظف والوقت والرصيد قبل وبعد العملية." : "Sales made after stock reached zero, including the employee, time, and balance before and after the sale."}
              </p>
            </div>
          </div>
          <Badge className="border border-rose-200 bg-white text-rose-700 hover:bg-white">{filteredRows.length} {ar ? "عملية" : "operations"}</Badge>
        </div>
        <div className="mt-4">
          <DataTableToolbar
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder={ar ? "ابحث باسم الصنف أو الموظف أو رقم الفاتورة..." : "Search product, employee or invoice..."}
            resultCount={filteredRows.length}
            resultLabel={ar ? "عملية" : "operations"}
            totalCount={rows.length}
            totalLabel={ar ? "إجمالي" : "total"}
            hasActiveFilters={Boolean(search.trim())}
            onReset={() => setSearch("")}
            dir={dir}
          />
        </div>
      </div>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-sm" dir={dir}>
            <thead className="bg-rose-50/70 text-rose-950/70">
              <tr>
                <th className="px-5 py-3 text-start font-bold">{ar ? "الوقت" : "Time"}</th>
                <th className="px-5 py-3 text-start font-bold">{ar ? "الصنف" : "Product"}</th>
                <th className="px-5 py-3 text-center font-bold">{ar ? "الكمية المباعة" : "Sold qty"}</th>
                <th className="px-5 py-3 text-center font-bold">{ar ? "الرصيد قبل ← بعد" : "Balance before → after"}</th>
                <th className="px-5 py-3 text-start font-bold">{ar ? "الموظف" : "Employee"}</th>
                <th className="px-5 py-3 text-start font-bold">{ar ? "الفاتورة" : "Invoice"}</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={6} className="p-12 text-center text-muted-foreground">{ar ? "جارٍ تحميل التقرير..." : "Loading report..."}</td></tr>
              ) : filteredRows.length === 0 ? (
                <tr><td colSpan={6} className="p-12 text-center text-muted-foreground"><AlertTriangle className="mx-auto mb-2 h-8 w-8 opacity-30" />{ar ? "لا توجد عمليات بيع سببت رصيداً سالباً" : "No negative stock sales found"}</td></tr>
              ) : filteredRows.map((row) => (
                <tr key={row.id} className="border-t border-border/70 transition-colors hover:bg-rose-50/40 even:bg-slate-50/40">
                  <td className="whitespace-nowrap px-5 py-3 text-muted-foreground"><span className="inline-flex items-center gap-1.5"><Clock3 className="h-3.5 w-3.5" />{formatDate(row.createdAt, language)}</span></td>
                  <td className="px-5 py-3"><p className="font-bold">{row.productName ?? `#${row.productId}`}</p><p className="mt-0.5 font-mono text-[11px] text-muted-foreground">{row.productCode || row.barcode || "—"}</p></td>
                  <td className="px-5 py-3 text-center font-mono font-bold text-rose-700">{Math.abs(row.quantity)}</td>
                  <td className="px-5 py-3 text-center font-mono"><span className="text-slate-600">{row.quantityBefore}</span><span className="mx-1 text-rose-500">→</span><span className="font-bold text-rose-700">{row.quantityAfter}</span></td>
                  <td className="px-5 py-3"><span className="inline-flex items-center gap-1.5 font-medium"><UserRound className="h-3.5 w-3.5 text-rose-600" />{row.employeeName || row.employeeUsername || (ar ? "غير محدد" : "Unknown")}</span>{row.performedByAdminId && <p className="mt-0.5 text-[11px] text-muted-foreground">ID: {row.performedByAdminId}</p>}</td>
                  <td className="px-5 py-3 font-mono">{row.referenceId ? `#${row.referenceId}` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

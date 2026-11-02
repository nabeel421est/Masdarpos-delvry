import { DataTableToolbar } from "@/components/DataTableToolbar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useLanguage } from "@/contexts/LanguageContext";
import { trpc } from "@/lib/trpc";
import { AlertOctagon, AlertTriangle, ArrowDownToLine, ArrowUpFromLine, Clock3, CloudCog, RefreshCw, SearchCheck } from "lucide-react";
import { useState } from "react";

function formatDate(value: Date | string | null | undefined, language: string) {
  if (!value) return "—";
  return new Date(value).toLocaleString(language === "ar" ? "ar-BH" : "en-GB", { dateStyle: "medium", timeStyle: "short" });
}
function movementSeverity(row: { quantity: number; quantityBefore: number }) {
  const change = Math.abs(row.quantity);
  const base = Math.abs(row.quantityBefore);
  const ratio = base > 0 ? change / base : 0;
  if (change >= 100 || ratio >= 1) return "critical" as const;
  if (change >= 50 || ratio >= 0.5) return "large" as const;
  return "normal" as const;
}

export default function ExternalInventoryAudit() {
  const { language, dir } = useLanguage();
  const [search, setSearch] = useState("");
  const ar = language === "ar";
  const utils = trpc.useUtils();
  const { data: rows = [], isLoading, isFetching } = trpc.store.inventory.externalAudit.useQuery({ search: search.trim() || undefined, limit: 500 });
  const largeCount = rows.filter((row) => movementSeverity(row) === "large").length;
  const criticalCount = rows.filter((row) => movementSeverity(row) === "critical").length;

  return (
    <Card className="overflow-hidden border-cyan-100 shadow-sm">
      <div className="border-b border-cyan-100 bg-gradient-to-l from-cyan-50 via-sky-50 to-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-cyan-700 text-white shadow-lg shadow-cyan-200"><CloudCog className="h-5 w-5" /></span>
            <div>
              <h2 className="text-lg font-bold text-cyan-950">{ar ? "سجل تدقيق المخزون الخارجي" : "External inventory audit"}</h2>
              <p className="mt-1 max-w-3xl text-sm leading-6 text-cyan-950/70">{ar ? "مراجعة كل تغيير في الرصيد وصل من نظام خارجي عبر API، مع الرصيد قبل وبعد ونوع العملية ووقت التنفيذ." : "Review every balance change received from an external system through the API, including before/after balance, operation type, and execution time."}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 font-semibold text-amber-800"><AlertTriangle className="h-3.5 w-3.5" />{largeCount} {ar ? "كبيرة" : "large"}</span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 font-semibold text-rose-800"><AlertOctagon className="h-3.5 w-3.5" />{criticalCount} {ar ? "حرجة" : "critical"}</span>
                <span className="text-cyan-950/55">{ar ? "كبيرة: ≥50 وحدة أو ≥50٪ • حرجة: ≥100 وحدة أو ≥100٪ من الرصيد السابق" : "Large: ≥50 units or ≥50% • Critical: ≥100 units or ≥100% of previous balance"}</span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge className="border border-cyan-200 bg-white text-cyan-700 hover:bg-white">{rows.length} {ar ? "حركة" : "movements"}</Badge>
            <Button type="button" variant="outline" size="sm" className="gap-2 border-cyan-200 bg-white" onClick={() => utils.store.inventory.externalAudit.invalidate()} disabled={isFetching}><RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />{ar ? "تحديث" : "Refresh"}</Button>
          </div>
        </div>
        <div className="mt-4"><DataTableToolbar search={search} onSearchChange={setSearch} searchPlaceholder={ar ? "ابحث باسم الصنف أو الكود أو الملاحظة..." : "Search product, code or note..."} resultCount={rows.length} resultLabel={ar ? "حركة" : "movements"} totalCount={rows.length} totalLabel={ar ? "إجمالي" : "total"} hasActiveFilters={Boolean(search.trim())} onReset={() => setSearch("")} dir={dir} /></div>
      </div>
      <CardContent className="p-0">
        <div className="overflow-x-auto"><table className="w-full min-w-[980px] text-sm" dir={dir}>
          <thead className="bg-cyan-50/70 text-cyan-950/70"><tr><th className="px-5 py-3 text-start font-bold">{ar ? "الوقت" : "Time"}</th><th className="px-5 py-3 text-start font-bold">{ar ? "الصنف" : "Product"}</th><th className="px-5 py-3 text-center font-bold">{ar ? "نوع العملية" : "Operation"}</th><th className="px-5 py-3 text-center font-bold">{ar ? "التغيير" : "Change"}</th><th className="px-5 py-3 text-center font-bold">{ar ? "الرصيد قبل ← بعد" : "Before → after"}</th><th className="px-5 py-3 text-start font-bold">{ar ? "المرجع والملاحظة" : "Reference and note"}</th></tr></thead>
          <tbody>
            {isLoading ? <tr><td colSpan={6} className="p-12 text-center text-muted-foreground">{ar ? "جارٍ تحميل سجل التدقيق..." : "Loading audit log..."}</td></tr> : rows.length === 0 ? <tr><td colSpan={6} className="p-12 text-center text-muted-foreground"><SearchCheck className="mx-auto mb-2 h-8 w-8 opacity-30" />{ar ? "لا توجد تغييرات خارجية مسجلة" : "No external inventory changes found"}</td></tr> : rows.map((row) => {
              const increase = row.quantity >= 0;
              const severity = movementSeverity(row);
              const rowClass = severity === "critical" ? "border-t-2 border-rose-300 bg-rose-100/70 hover:bg-rose-100" : severity === "large" ? "border-t-2 border-amber-300 bg-amber-50/80 hover:bg-amber-100/70" : "border-t border-border/70 hover:bg-cyan-50/40 even:bg-slate-50/40";
              return <tr key={row.id} className={`transition-colors ${rowClass}`}>
                <td className="whitespace-nowrap px-5 py-3 text-muted-foreground"><span className="inline-flex items-center gap-1.5"><Clock3 className="h-3.5 w-3.5" />{formatDate(row.createdAt, language)}</span></td>
                <td className="px-5 py-3"><p className="font-bold">{row.productName ?? `#${row.productId}`}</p><p className="mt-0.5 font-mono text-[11px] text-muted-foreground">{row.productCode || row.barcode || "—"}</p></td>
                <td className="px-5 py-3 text-center"><div className="flex flex-wrap items-center justify-center gap-1.5"><Badge className={increase ? "gap-1 border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-50" : "gap-1 border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-50"}>{increase ? <ArrowUpFromLine className="h-3.5 w-3.5" /> : <ArrowDownToLine className="h-3.5 w-3.5" />}{row.referenceType === "external_inventory_sync" ? (ar ? "تثبيت رصيد" : "Set balance") : (ar ? "تسوية" : "Adjustment")}</Badge>{severity !== "normal" && <Badge className={severity === "critical" ? "gap-1 border-rose-300 bg-rose-200 text-rose-900 hover:bg-rose-200" : "gap-1 border-amber-300 bg-amber-200 text-amber-900 hover:bg-amber-200"}>{severity === "critical" ? <AlertOctagon className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}{severity === "critical" ? (ar ? "حرجة" : "Critical") : (ar ? "كبيرة" : "Large")}</Badge>}</div></td>
                <td className={`px-5 py-3 text-center font-mono font-bold ${severity === "critical" ? "text-rose-900" : severity === "large" ? "text-amber-900" : increase ? "text-emerald-700" : "text-rose-700"}`}>{row.quantity > 0 ? "+" : ""}{row.quantity}</td>
                <td className="px-5 py-3 text-center font-mono"><span className="text-slate-600">{row.quantityBefore}</span><span className="mx-1 text-cyan-600">→</span><span className="font-bold text-cyan-800">{row.quantityAfter}</span></td>
                <td className="max-w-[280px] px-5 py-3"><p className="font-mono text-xs text-cyan-800">{row.referenceType} {row.referenceId ? `#${row.referenceId}` : ""}</p><p className="truncate text-xs text-muted-foreground" title={row.note ?? ""}>{row.note || (ar ? "بدون ملاحظة" : "No note")}</p></td>
              </tr>;
            })}
          </tbody>
        </table></div>
      </CardContent>
    </Card>
  );
}

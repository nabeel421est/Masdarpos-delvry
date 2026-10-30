import { AlertTriangle, ArrowUpLeft, BellRing, CheckCircle2, ClipboardCheck, PackageSearch, Radio, ShoppingBag, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { useLanguage } from "@/contexts/LanguageContext";
import { trpc } from "@/lib/trpc";

type SmartActionCenterProps = {
  pendingApprovals: number;
  newOrders: number;
  lowStockItems: number;
  onlineDrivers: number;
  totalDrivers: number;
  cancellationRate: number;
};

type Tone = "rose" | "amber" | "violet" | "sky";

type AlertItem = {
  id: string;
  title: string;
  description: string;
  action: string;
  href: string;
  tone: Tone;
  icon: typeof AlertTriangle;
};

const toneStyles: Record<Tone, { card: string; icon: string; action: string }> = {
  rose: { card: "border-rose-200 bg-rose-50/80", icon: "bg-rose-100 text-rose-700", action: "bg-rose-600 text-white hover:bg-rose-700" },
  amber: { card: "border-amber-200 bg-amber-50/80", icon: "bg-amber-100 text-amber-700", action: "bg-amber-500 text-white hover:bg-amber-600" },
  violet: { card: "border-violet-200 bg-violet-50/80", icon: "bg-violet-100 text-violet-700", action: "bg-violet-600 text-white hover:bg-violet-700" },
  sky: { card: "border-sky-200 bg-sky-50/80", icon: "bg-sky-100 text-sky-700", action: "bg-sky-600 text-white hover:bg-sky-700" },
};

export function SmartActionCenter({ pendingApprovals, newOrders, lowStockItems, onlineDrivers, totalDrivers, cancellationRate }: SmartActionCenterProps) {
  const { language } = useLanguage();
  const ar = language === "ar";
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const utils = trpc.useUtils();
  const { data: history = [] } = trpc.notifications.smartAlertHistory.useQuery(undefined, { refetchInterval: 15000 });
  const recordAlert = trpc.notifications.recordSmartAlert.useMutation();
  const updateAlert = trpc.notifications.updateSmartAlert.useMutation({ onSuccess: () => utils.notifications.smartAlertHistory.invalidate() });
  const driverReadiness = totalDrivers ? Math.round((onlineDrivers / totalDrivers) * 100) : 100;

  const alerts = useMemo<AlertItem[]>(() => [
    lowStockItems > 0 ? { id: "stock", title: ar ? `${lowStockItems} أصناف وصلت لحد إعادة الطلب` : `${lowStockItems} items reached reorder point`, description: ar ? "ابدأ مراجعة التوريد قبل تأثر المبيعات." : "Review replenishment before sales are affected.", action: ar ? "مراجعة المخزون" : "Review inventory", href: "/inventory?tab=purchases", tone: "rose", icon: PackageSearch } : null,
    pendingApprovals > 0 ? { id: "approvals", title: `${pendingApprovals} ${ar ? "موافقة تنتظر القرار" : "approvals need a decision"}`, description: ar ? "اعتمد أو ارفض الطلبات المعلّقة من شاشة واحدة." : "Approve or reject pending requests from one screen.", action: ar ? "فتح الموافقات" : "Open approvals", href: "/delivery-payments", tone: "amber", icon: ClipboardCheck } : null,
    newOrders > 0 ? { id: "orders", title: `${newOrders} ${ar ? "طلب جديد يحتاج متابعة" : "new orders need attention"}`, description: ar ? "انتقل مباشرة إلى دورة الطلبات وابدأ المعالجة." : "Jump straight into the order queue and start processing.", action: ar ? "معالجة الطلبات" : "Process orders", href: "/orders", tone: "violet", icon: ShoppingBag } : null,
    driverReadiness < 70 && totalDrivers > 0 ? { id: "drivers", title: ar ? `جاهزية المندوبين ${driverReadiness}%` : `Driver readiness is ${driverReadiness}%`, description: ar ? "تحقق من التغطية والمندوبين غير المتصلين." : "Check coverage and offline delivery agents.", action: ar ? "فتح الخريطة" : "Open map", href: "/map", tone: "sky", icon: Radio } : null,
    cancellationRate > 5 ? { id: "cancellations", title: ar ? `نسبة الإلغاء ${cancellationRate}%` : `Cancellation rate is ${cancellationRate}%`, description: ar ? "راجع الطلبات الملغاة لاكتشاف سبب متكرر." : "Review cancelled orders to find recurring causes.", action: ar ? "تحليل الطلبات" : "Analyze orders", href: "/orders?status=cancelled", tone: "rose", icon: AlertTriangle } : null,
  ].filter(Boolean) as AlertItem[], [ar, cancellationRate, driverReadiness, lowStockItems, newOrders, pendingApprovals, totalDrivers]);

  const visibleAlerts = alerts.filter((alert) => !dismissed.includes(alert.id));

  useEffect(() => {
    for (const alert of alerts) {
      recordAlert.mutate({ alertKey: alert.id, title: alert.title, description: alert.description });
    }
    // التسجيل مطلوب فقط عند تغير التنبيهات الفعلية، وليس مع كل إعادة رسم.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alerts.map((alert) => `${alert.id}:${alert.title}`).join("|")]);

  const formatDate = (value: Date | string | null) => value ? new Date(value).toLocaleString(ar ? "ar-BH" : "en-US", { dateStyle: "short", timeStyle: "short" }) : "—";
  const statusLabel = (status: string) => status === "resolved" ? (ar ? "تمت المعالجة" : "Resolved") : status === "dismissed" ? (ar ? "تم التجاهل" : "Dismissed") : status === "in_progress" ? (ar ? "قيد المعالجة" : "In progress") : (ar ? "نشط" : "Active");

  return (
    <section aria-labelledby="smart-action-center-title" className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-[0_18px_45px_rgba(30,64,175,0.08)] sm:p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="mb-1 flex items-center gap-2 text-indigo-700"><BellRing className="h-4 w-4" /><span className="text-xs font-bold uppercase tracking-wider">{ar ? "التنبيهات الذكية" : "Smart alerts"}</span></div>
          <h2 id="smart-action-center-title" className="text-lg font-black text-slate-900">{ar ? "قرارات سريعة بلا بحث" : "Fast decisions, no searching"}</h2>
          <p className="mt-1 text-xs text-slate-500">{ar ? "كل تنبيه مرتبط بإجراء مباشر، ويمكن إخفاؤه مؤقتاً بعد مراجعته." : "Every alert has a direct action and can be dismissed after review."}</p>
        </div>
        <div className={`rounded-full px-3 py-1.5 text-xs font-bold ${visibleAlerts.length ? "bg-indigo-100 text-indigo-700" : "bg-emerald-100 text-emerald-700"}`}>
          {visibleAlerts.length ? `${visibleAlerts.length} ${ar ? "إجراءات" : "actions"}` : (ar ? "كل شيء تحت السيطرة" : "Everything is under control")}
        </div>
      </div>

      {visibleAlerts.length === 0 ? (
        <div className="flex min-h-24 items-center justify-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-bold text-emerald-800"><CheckCircle2 className="h-5 w-5" />{ar ? "لا توجد تنبيهات تشغيلية تحتاج إجراء الآن." : "No operational alerts need action right now."}</div>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {visibleAlerts.map((alert) => {
            const style = toneStyles[alert.tone];
            const Icon = alert.icon;
            return <div key={alert.id} className={`relative rounded-2xl border p-3.5 transition-transform duration-200 hover:-translate-y-0.5 ${style.card}`}>
              <button type="button" onClick={() => { setDismissed((current) => [...current, alert.id]); updateAlert.mutate({ alertKey: alert.id, status: "dismissed", actionType: "dismiss" }); }} aria-label={ar ? "إخفاء التنبيه" : "Dismiss alert"} className="absolute end-2 top-2 rounded-full p-1 text-slate-400 hover:bg-white/70 hover:text-slate-700"><X className="h-3.5 w-3.5" /></button>
              <div className="flex items-start gap-3 pe-5"><div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${style.icon}`}><Icon className="h-4 w-4" /></div><div className="min-w-0"><p className="text-sm font-black text-slate-900">{alert.title}</p><p className="mt-1 text-xs leading-5 text-slate-600">{alert.description}</p><Link href={alert.href} onClick={() => updateAlert.mutate({ alertKey: alert.id, status: "in_progress", actionType: alert.id })} className={`mt-3 inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-colors ${style.action}`}><span>{alert.action}</span><ArrowUpLeft className="h-3.5 w-3.5" /></Link></div></div>
            </div>;
          })}
        </div>
      )}
      <div className="mt-4 border-t border-slate-100 pt-3">
        <button type="button" onClick={() => setHistoryOpen((open) => !open)} className="flex w-full items-center justify-between rounded-xl px-2 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 hover:text-indigo-700"><span>{ar ? "السجل التاريخي للتنبيهات" : "Alert history"} ({history.length})</span><span>{historyOpen ? "−" : "+"}</span></button>
        {historyOpen && <div className="mt-2 space-y-2"><div className="hidden grid-cols-[1fr_auto_auto_auto] gap-3 px-3 text-[10px] font-bold text-slate-400 sm:grid"><span>{ar ? "التنبيه" : "Alert"}</span><span>{ar ? "الحالة" : "Status"}</span><span>{ar ? "اكتشاف" : "Detected"}</span><span>{ar ? "إجراء" : "Action"}</span></div>{history.slice(0, 12).map((item) => <div key={item.id} className="grid gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs sm:grid-cols-[1fr_auto_auto_auto] sm:items-center sm:gap-3"><div className="min-w-0"><p className="truncate font-bold text-slate-800">{item.title}</p><p className="truncate text-[11px] text-slate-500">{item.description}</p></div><span className={`w-fit rounded-full px-2 py-1 text-[10px] font-bold ${item.status === "resolved" ? "bg-emerald-100 text-emerald-700" : item.status === "dismissed" ? "bg-slate-200 text-slate-600" : item.status === "in_progress" ? "bg-amber-100 text-amber-700" : "bg-indigo-100 text-indigo-700"}`}>{statusLabel(item.status)}</span><span className="text-[10px] tabular-nums text-slate-500">{formatDate(item.detectedAt)}</span>{item.status === "in_progress" ? <button type="button" onClick={() => updateAlert.mutate({ alertKey: item.alertKey, status: "resolved", actionType: "completed" })} className="w-fit rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[10px] font-bold text-white hover:bg-emerald-700">{ar ? "تم الحل" : "Resolve"}</button> : <span className="text-[10px] text-slate-400">{item.actionAt ? `${ar ? "عولج" : "Acted"}: ${formatDate(item.actionAt)}` : (ar ? "لم يعالج" : "Not acted")}</span>}</div>)}</div>}
      </div>
    </section>
  );
}

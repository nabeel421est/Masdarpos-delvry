import { AlertTriangle, ArrowUpLeft, BarChart3, CheckCircle2, Clock3, Truck } from "lucide-react";
import { Link } from "wouter";
import { useLanguage } from "@/contexts/LanguageContext";

type Stats = { total?: number; new?: number; accepted?: number; in_delivery?: number; delivered?: number; cancelled?: number };
type DecisionAnalyticsProps = { stats?: Stats; recentOrders: Array<{ status: string }>; onlineDrivers: number; totalDrivers: number; pendingApprovals: number };

export function DecisionAnalytics({ stats, recentOrders, onlineDrivers, totalDrivers, pendingApprovals }: DecisionAnalyticsProps) {
  const { language } = useLanguage();
  const ar = language === "ar";
  const total = stats?.total ?? 0;
  const delivered = stats?.delivered ?? 0;
  const completion = total ? Math.round((delivered / total) * 100) : 0;
  const cancellation = total ? Math.round(((stats?.cancelled ?? 0) / total) * 100) : 0;
  const driverReadiness = totalDrivers ? Math.round((onlineDrivers / totalDrivers) * 100) : 0;
  const statusRows = [
    { key: "new", label: ar ? "جديدة" : "New", value: stats?.new ?? 0, color: "bg-sky-500" },
    { key: "accepted", label: ar ? "مقبولة" : "Accepted", value: stats?.accepted ?? 0, color: "bg-amber-500" },
    { key: "in_delivery", label: ar ? "قيد التوصيل" : "In delivery", value: stats?.in_delivery ?? 0, color: "bg-orange-500" },
    { key: "delivered", label: ar ? "مكتملة" : "Delivered", value: delivered, color: "bg-emerald-500" },
  ];
  const signals = [
    pendingApprovals > 0 ? { tone: "amber", icon: Clock3, text: ar ? `${pendingApprovals} موافقة تنتظر قراراً` : `${pendingApprovals} approvals need a decision`, href: "/delivery-payments" } : null,
    cancellation > 5 ? { tone: "rose", icon: AlertTriangle, text: ar ? `نسبة الإلغاء ${cancellation}% وتحتاج مراجعة` : `Cancellation is ${cancellation}% and needs review`, href: "/orders" } : null,
    driverReadiness < 70 && totalDrivers > 0 ? { tone: "sky", icon: Truck, text: ar ? `جاهزية المندوبين ${driverReadiness}%` : `Driver readiness is ${driverReadiness}%`, href: "/map" } : null,
  ].filter(Boolean) as Array<{ tone: string; icon: typeof AlertTriangle; text: string; href: string }>;

  return (
    <section className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-[0_18px_45px_rgba(30,64,175,0.08)] sm:p-5" aria-labelledby="decision-analytics-title">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div><div className="mb-1 flex items-center gap-2 text-sky-700"><BarChart3 className="h-4 w-4" /><span className="text-xs font-bold uppercase tracking-wider">{ar ? "التحليلات التشغيلية" : "Operational analytics"}</span></div><h2 id="decision-analytics-title" className="text-lg font-black text-slate-900">{ar ? "ماذا يحتاج قرارك الآن؟" : "What needs your decision now?"}</h2><p className="mt-1 text-xs text-slate-500">{ar ? "ملخص مبني على حالة الطلبات الحالية، دون مؤشرات تقديرية." : "A live summary based on current order states, without estimated metrics."}</p></div>
        <div className="rounded-2xl bg-slate-50 px-3 py-2 text-end"><p className="text-[11px] text-slate-500">{ar ? "نسبة الإتمام" : "Completion rate"}</p><p className="text-2xl font-black text-emerald-600">{completion}%</p></div>
      </div>
      <div className="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="space-y-3">
          {statusRows.map((row) => { const width = total ? Math.round((row.value / total) * 100) : 0; return <div key={row.key}><div className="mb-1 flex items-center justify-between text-xs"><span className="font-semibold text-slate-700">{row.label}</span><span className="font-mono font-bold text-slate-500">{row.value} · {width}%</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${row.color} transition-all duration-500`} style={{ width: `${width}%` }} /></div></div>; })}
          <div className="flex items-center gap-2 pt-1 text-xs text-slate-500"><CheckCircle2 className="h-4 w-4 text-emerald-500" />{ar ? `${recentOrders.length} طلبات حديثة جاهزة للمراجعة السريعة` : `${recentOrders.length} recent orders ready for quick review`}</div>
        </div>
        <div className="space-y-2">
          {signals.length ? signals.map(({ tone, icon: Icon, text, href }) => <Link key={text} href={href} className={`flex items-center gap-3 rounded-2xl border p-3 text-xs font-semibold transition hover:-translate-y-0.5 ${tone === "amber" ? "border-amber-200 bg-amber-50 text-amber-800" : tone === "rose" ? "border-rose-200 bg-rose-50 text-rose-800" : "border-sky-200 bg-sky-50 text-sky-800"}`}><Icon className="h-4 w-4 shrink-0" /><span className="flex-1">{text}</span><ArrowUpLeft className="h-4 w-4 shrink-0" /></Link>) : <div className="flex h-full min-h-28 items-center justify-center rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-center text-xs font-semibold text-emerald-800"><CheckCircle2 className="me-2 h-4 w-4" />{ar ? "لا توجد إشارات حرجة حالياً" : "No critical signals right now"}</div>}
        </div>
      </div>
    </section>
  );
}

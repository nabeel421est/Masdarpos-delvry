import { Activity, ArrowUpLeft, CheckCircle2, CloudOff, Gauge, PackageSearch, Radio, Server, Sparkles, Wifi } from "lucide-react";
import { Link } from "wouter";
import { useLanguage } from "@/contexts/LanguageContext";
import { useEffect, useState } from "react";

type OperationsPulseProps = {
  totalOrders: number;
  pendingOrders: number;
  onlineDrivers: number;
  totalDrivers: number;
  pendingApprovals: number;
  lowStockItems?: number;
};

export function OperationsPulse({ totalOrders, pendingOrders, onlineDrivers, totalDrivers, pendingApprovals, lowStockItems = 0 }: OperationsPulseProps) {
  const { language } = useLanguage();
  const ar = language === "ar";
  const [online, setOnline] = useState(() => typeof navigator === "undefined" || navigator.onLine);

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  const health = online && pendingApprovals === 0 ? "healthy" : pendingApprovals > 0 ? "attention" : "offline";
  const healthCopy = health === "healthy"
    ? (ar ? "النظام يعمل بصورة طبيعية" : "System operating normally")
    : health === "attention"
      ? (ar ? "توجد إجراءات تحتاج مراجعة" : "Actions need your attention")
      : (ar ? "الاتصال غير متاح حالياً" : "Connection is currently unavailable");
  const driverRatio = totalDrivers ? Math.round((onlineDrivers / totalDrivers) * 100) : 0;

  const tiles = [
    { label: ar ? "الطلبات النشطة" : "Active orders", value: pendingOrders, icon: Activity, tone: "text-amber-700 bg-amber-50 border-amber-200" },
    { label: ar ? "المندوبون المتصلون" : "Online drivers", value: `${onlineDrivers}/${totalDrivers}`, icon: Radio, tone: "text-emerald-700 bg-emerald-50 border-emerald-200" },
    { label: ar ? "بانتظار الموافقة" : "Pending approval", value: pendingApprovals, icon: Gauge, tone: "text-violet-700 bg-violet-50 border-violet-200" },
    { label: ar ? "إجمالي الطلبات" : "Total orders", value: totalOrders, icon: PackageSearch, tone: "text-sky-700 bg-sky-50 border-sky-200" },
  ];

  return (
    <section aria-labelledby="operations-pulse-title" className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-[0_18px_45px_rgba(30,64,175,0.10)]">
      <div className="relative overflow-hidden bg-[linear-gradient(120deg,#082f49_0%,#155e75_48%,#2563eb_100%)] px-5 py-5 text-white sm:px-6">
        <div className="absolute -end-12 -top-16 h-40 w-40 rounded-full bg-cyan-300/20 blur-3xl" />
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="mb-2 flex items-center gap-2 text-cyan-100"><Sparkles className="h-4 w-4" /><span className="text-xs font-semibold tracking-wide">{ar ? "مركز العمليات" : "Operations center"}</span></div>
            <h2 id="operations-pulse-title" className="text-xl font-black sm:text-2xl">{ar ? "نظرة واحدة على حالة منظومتك" : "One view of your entire operation"}</h2>
            <p className="mt-1 max-w-2xl text-xs leading-5 text-sky-100">{ar ? "مؤشرات حية للمبيعات والطلبات والاتصال، مع إجراءات مختصرة للوصول إلى ما يحتاج قراراً الآن." : "Live signals for orders, connectivity and operations, with shortcuts to the actions that need a decision now."}</p>
          </div>
          <div className={`flex items-center gap-2 rounded-full border px-3 py-2 text-xs font-bold backdrop-blur ${health === "healthy" ? "border-emerald-200/30 bg-emerald-400/20 text-emerald-50" : health === "attention" ? "border-amber-200/30 bg-amber-400/20 text-amber-50" : "border-rose-200/30 bg-rose-400/20 text-rose-50"}`}>
            {health === "healthy" ? <CheckCircle2 className="h-4 w-4" /> : health === "attention" ? <Server className="h-4 w-4" /> : <CloudOff className="h-4 w-4" />}
            {healthCopy}
          </div>
        </div>
      </div>
      <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4 sm:p-5">
        {tiles.map(({ label, value, icon: Icon, tone }) => (
          <div key={label} className={`rounded-2xl border p-3.5 transition-transform duration-200 hover:-translate-y-0.5 ${tone}`}>
            <div className="flex items-center justify-between gap-2"><span className="text-xs font-semibold opacity-80">{label}</span><Icon className="h-4 w-4" /></div>
            <p className="mt-2 text-2xl font-black tabular-nums">{value}</p>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 bg-slate-50/70 px-4 py-3 text-xs sm:px-5">
        <span className="me-1 inline-flex items-center gap-1.5 font-semibold text-slate-500"><Wifi className={`h-3.5 w-3.5 ${online ? "text-emerald-500" : "text-rose-500"}`} />{online ? (ar ? "متصل بالإنترنت" : "Online") : (ar ? "دون اتصال" : "Offline")}</span>
        <span className="text-slate-300">•</span><span className="text-slate-500">{ar ? `جاهزية المندوبين ${driverRatio}%` : `Driver readiness ${driverRatio}%`}</span>
        {lowStockItems > 0 && <Link href="/inventory?tab=count" className="ms-auto inline-flex items-center gap-1 rounded-full bg-rose-50 px-3 py-1.5 font-bold text-rose-700 hover:bg-rose-100">{ar ? `${lowStockItems} أصناف تحتاج متابعة` : `${lowStockItems} items need attention`}<ArrowUpLeft className="h-3.5 w-3.5" /></Link>}
        {pendingApprovals > 0 && <Link href="/delivery-payments" className="ms-auto inline-flex items-center gap-1 rounded-full bg-amber-50 px-3 py-1.5 font-bold text-amber-700 hover:bg-amber-100">{ar ? "مراجعة الموافقات" : "Review approvals"}<ArrowUpLeft className="h-3.5 w-3.5" /></Link>}
      </div>
      <div className="grid grid-cols-2 gap-2 border-t border-slate-100 bg-white px-4 py-3 sm:grid-cols-4 sm:px-5">
        {[
          ["/orders", ar ? "إدارة الطلبات" : "Orders"],
          ["/inventory", ar ? "المخزون والتوريد" : "Inventory"],
          ["/masdar-pos", ar ? "نقطة البيع" : "Point of sale"],
          ["/whatsapp", ar ? "مركز واتساب" : "WhatsApp center"],
        ].map(([href, label]) => (
          <Link key={href} href={href} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-center text-xs font-bold text-slate-700 transition-colors hover:border-sky-300 hover:bg-sky-50 hover:text-sky-800">
            {label}
          </Link>
        ))}
      </div>
    </section>
  );
}

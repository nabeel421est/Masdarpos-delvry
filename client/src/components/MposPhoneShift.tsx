import type { ReactNode } from "react";
import { ArrowRight, LogOut, MonitorSmartphone, ReceiptText, RefreshCw, Truck } from "lucide-react";

type Row = [label: string, value: string, tone?: "strong"];

/** بيانات الوردية على الهاتف، بدل واجهة البيع العريضة المصممة للكمبيوتر. */
export default function MposPhoneShift(props: {
  dir: "rtl" | "ltr";
  tr: (ar: string, en: string) => string;
  total: string;
  invoices: number;
  refreshing: boolean;
  error: boolean;
  payments: Array<{ key: string; label: string; percent: number; color: string; value: string }>;
  cash: Row[];
  details: Row[];
  deliveries: number;
  lateDeliveries: number;
  bell: ReactNode;
  onBack: () => void;
  onRefresh: () => void;
  onSales: () => void;
  onDeliveries: () => void;
  onFullScreen: () => void;
  onEndShift: () => void;
}) {
  const { tr } = props;
  const table = (rows: Row[]) => rows.map(([label, value, tone]) => (
    <div key={label} className="mpos-shift-row" data-tone={tone}><span>{label}</span><b><bdi>{value}</bdi></b></div>
  ));
  return (
    <div className="mpos-shift-phone" dir={props.dir}>
      <header className="mpos-phone-head">
        <button type="button" onClick={props.onBack} aria-label={tr("العودة إلى البيع", "Back to sale")}><ArrowRight className="size-6 ltr:rotate-180" /></button>
        <h1>{tr("بيانات الوردية", "Shift data")}</h1>
        <div className="flex items-center">{props.bell}<button type="button" onClick={props.onRefresh} disabled={props.refreshing} aria-label={tr("تحديث", "Refresh")}><RefreshCw className={`size-5 ${props.refreshing ? "animate-spin" : ""}`} /></button></div>
      </header>
      <div className="mpos-shift-body">
        {props.error ? <p role="alert" className="bg-rose-50 px-3 py-2 text-sm text-rose-800">{tr("تعذر تحميل أرقام الوردية. اضغط تحديث.", "Shift figures could not be loaded. Press refresh.")}</p> : null}
        <div className="mpos-shift-total">
          <span>{tr("إجمالي المبيعات", "Total sales")}<small>{props.invoices} {tr("فاتورة", "invoices")}</small></span>
          <strong dir="ltr">{props.total}</strong>
        </div>
        <h2>{tr("طرق الدفع", "Payment methods")}</h2>
        {props.payments.length ? props.payments.map((row) => (
          <div key={row.key} className="mpos-shift-row"><span><i style={{ backgroundColor: row.color }} />{row.label}<small dir="ltr">{row.percent.toFixed(0)}%</small></span><b dir="ltr">{row.value}</b></div>
        )) : <p className="px-3 py-4 text-center text-sm text-slate-600">{tr("لا توجد مبيعات في هذه الوردية بعد.", "No sales in this shift yet.")}</p>}
        <h2>{tr("نقدي الصندوق", "Cash drawer")}</h2>
        {table(props.cash)}
        <h2>{tr("الوردية", "Shift")}</h2>
        {table(props.details)}
        <div className="mpos-shift-links">
          <button type="button" onClick={props.onSales}><ReceiptText className="size-5" />{tr("فواتير الوردية", "Shift invoices")}</button>
          <button type="button" onClick={props.onDeliveries}><Truck className="size-5" />{tr("متابعة التوصيل", "Deliveries")} ({props.deliveries}){props.lateDeliveries ? <em>{props.lateDeliveries} {tr("متأخر", "late")}</em> : null}</button>
          <button type="button" onClick={props.onFullScreen}><MonitorSmartphone className="size-5" />{tr("شاشة السجل الكاملة (عريضة)", "Full register screen (wide)")}</button>
        </div>
      </div>
      <footer className="mpos-shift-actions">
        <button type="button" onClick={props.onEndShift}><LogOut className="size-5" />{tr("إنهاء الوردية", "End shift")}</button>
        <button type="button" onClick={props.onBack}>{tr("العودة إلى البيع", "Back to sale")}</button>
      </footer>
    </div>
  );
}

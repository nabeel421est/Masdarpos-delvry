import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";

const money = (value: number) => value.toFixed(3);
const amountOf = (value: string) => Math.max(0, Number(value) || 0);
type Row = [label: string, value: number, tone?: "strong" | "tint" | "deferred"];

/** تقرير السجل الحالي من أيقونة LOG: اليومية، وطلبات كل مندوب، وإنهاء السجل. */
export default function MposRegisterReport({ terminalId, isArabic, pendingOffline, onClose, onEnded }: {
  terminalId: number;
  isArabic: boolean;
  pendingOffline: number;
  onClose: () => void;
  onEnded: () => void;
}) {
  const tr = (ar: string, en: string) => (isArabic ? ar : en);
  const utils = trpc.useUtils();
  const query = trpc.pos.registerReport.useQuery({ terminalId }, { enabled: terminalId > 0, staleTime: 0, refetchOnMount: "always" });
  const [cash, setCash] = useState("0.000");
  const [cards, setCards] = useState("0.000");
  const [cheques, setCheques] = useState("0.000");
  const [vouchers, setVouchers] = useState("0.000");
  const [note, setNote] = useState("");
  const [confirming, setConfirming] = useState(false);
  const closeMutation = trpc.pos.closeCashRegister.useMutation({
    onSuccess: async (result) => {
      await utils.pos.invalidate();
      toast.success(tr(`تم إنهاء السجل وترحيل ${result.postedSalesCount} فاتورة.`, `Register closed and ${result.postedSalesCount} invoice(s) posted.`));
      onEnded();
    },
    onError: (error) => toast.error(error.message || tr("تعذر إنهاء السجل.", "Unable to close the register.")),
  });

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const data = query.data;
  const report = data?.report;
  const count = (value: number) => `(${value})`;

  const endRegister = () => {
    // البطاقات والشيكات والقسائم المعدودة تُحفظ مع ملاحظة الإغلاق ليراها المدير عند المراجعة.
    const counted = [[tr("بطاقات", "Cards"), cards], [tr("شيكات", "Cheques"), cheques], [tr("قسائم", "Vouchers"), vouchers]]
      .filter(([, value]) => amountOf(value) > 0).map(([label, value]) => `${label}: ${money(amountOf(value))}`).join(" · ");
    closeMutation.mutate({ terminalId, closingBalance: amountOf(cash), closingNote: [counted, note.trim()].filter(Boolean).join("\n") || undefined });
  };

  const requestEnd = () => {
    if (pendingOffline > 0) {
      toast.error(tr(`توجد ${pendingOffline} فاتورة بانتظار المزامنة. انتظر وصولها قبل إنهاء السجل.`, `${pendingOffline} invoice(s) are waiting to sync. Wait for them before closing.`));
      return;
    }
    setConfirming(true);
  };

  const rows = (items: Row[]) => items.map(([label, value, tone]) => (
    <tr key={label} data-tone={tone}><th scope="row">{label}</th><td dir="ltr">{money(value)}</td></tr>
  ));
  const heading = (label: string) => <tr className="mpos-report-heading"><th colSpan={2}>{label}</th></tr>;
  const stepper = (label: string, value: string, setValue: (value: string) => void) => (
    <div className="mpos-report-count">
      <label htmlFor={`count-${label}`}>{label} <span aria-hidden="true">*</span></label>
      <div>
        <button type="button" onClick={() => setValue(money(Math.max(0, amountOf(value) - 1)))} aria-label={`${tr("إنقاص", "Decrease")} ${label}`}>−</button>
        <input id={`count-${label}`} dir="ltr" inputMode="decimal" value={value} onFocus={(event) => event.currentTarget.select()} onChange={(event) => setValue(event.target.value.replace(/[^0-9.]/g, ""))} onBlur={() => setValue(money(amountOf(value)))} />
        <button type="button" onClick={() => setValue(money(amountOf(value) + 1))} aria-label={`${tr("زيادة", "Increase")} ${label}`}>+</button>
      </div>
    </div>
  );

  return createPortal(
    <div className="mpos-report" role="dialog" aria-modal="true" aria-label={tr("تقرير السجل الحالي", "Current register report")} dir={isArabic ? "rtl" : "ltr"}>
      <header><h1>{tr("تقرير السجل الحالي", "Current register report")}</h1><button type="button" autoFocus onClick={onClose} aria-label={tr("إغلاق", "Close")}>X</button></header>
      <div className="mpos-report-body">
        {query.isError ? (
          <div role="alert" className="mpos-report-message"><p>{query.error.message || tr("تعذر تحميل التقرير.", "Unable to load the report.")}</p><button type="button" onClick={() => void query.refetch()}>{tr("إعادة المحاولة", "Try again")}</button></div>
        ) : !data || !report ? (
          <p className="mpos-report-message" role="status">{query.isLoading ? tr("جارٍ تحميل التقرير…", "Loading report…") : tr("لا يوجد سجل مفتوح لهذا الكاشير.", "No register is open for this till.")}</p>
        ) : (
          <>
            <div className="mpos-report-store">
              {data.store.logo ? <img src={`data:image/png;base64,${data.store.logo}`} alt="" /> : null}
              <div><strong>{data.store.name}</strong>{data.store.registration ? <span dir="ltr">CR {data.store.registration}</span> : null}{data.store.taxNumber ? <span dir="ltr">VAT {data.store.taxNumber}</span> : null}</div>
            </div>
            <h2>{tr("رقم السجل", "Register no.")} #{data.shift.id}</h2>
            <table className="mpos-report-info"><tbody>
              <tr><th scope="row">{tr("المستودع", "Warehouse")}</th><td>{data.store.place}</td></tr>
              <tr><th scope="row">{tr("اسم المستخدم", "User")}</th><td>{data.cashier}</td></tr>
              <tr><th scope="row">{tr("وقت الافتتاح", "Opened")}</th><td><bdi dir="ltr">{new Date(data.shift.openedAt).toLocaleString("sv-SE")}</bdi></td></tr>
            </tbody></table>
            <table><tbody>
              {rows([[tr("نقدي الصندوق عند الافتتاح", "Opening cash"), report.opening, "strong"]])}
              {heading(`${tr("المبيعات", "Sales")} ${count(report.counts.sales)}`)}
              {rows([
                [tr("صافي المبيعات بدون ضريبة", "Net sales before tax"), report.netBeforeTax],
                [`${tr("مجموع الفواتير الخاضعة للضريبة", "Taxable invoices")} ${count(report.counts.taxed)}`, report.taxed, "tint"],
                [`${tr("مجموع الفواتير الغير خاضعة للضريبة", "Non-taxable invoices")} ${count(report.counts.untaxed)}`, report.untaxed, "tint"],
                [tr("الضريبة", "Tax"), report.tax],
                [tr("صافي المبيعات شامل ضريبة", "Net sales with tax"), report.total],
                [tr("الخصومات", "Discounts"), report.discount],
                [tr("مجموع المبيعات", "Total sales"), report.total, "strong"],
                [tr("مجموع الدفع بالآجل", "Total on credit"), report.deferred, "deferred"],
              ])}
              {heading(`${tr("المدفوعات", "Payments")} ${count(report.paymentsCount)}`)}
              {rows([
                [tr("مجموع المدفوعات", "Total payments"), report.payments, "strong"],
                [tr("المجموع النقدي", "Cash total"), report.cashPayments, "strong"],
                [tr("البطاقات والدفع الإلكتروني", "Cards and electronic"), report.card, "strong"],
                ...(report.other ? [[tr("تحويل وهدايا", "Transfers and gifts"), report.other, "strong"] as Row] : []),
                ...(report.counts.collected ? [[`${tr("منها تحصيل ديون نقداً", "Of which debts collected in cash")} ${count(report.counts.collected)}`, report.collected, "strong"] as Row] : []),
                [`${tr("المبالغ المستردة", "Refunds")} ${count(report.counts.refunds)}`, report.refunds, "strong"],
                [`${tr("المصروفات", "Expenses")} ${count(report.counts.expenses)}`, report.expenses, "strong"],
                [`${tr("المصروفات نقداً", "Cash expenses")} ${count(report.counts.cashExpenses)}`, report.cashExpenses, "strong"],
                [tr("صافي المدفوعات نقداً", "Net cash payments"), report.netCash, "strong"],
              ])}
            </tbody></table>
            <p className="mpos-report-hint">{tr("المبالغ المستردة مخصومة مسبقاً من المبيعات والمدفوعات.", "Refunds are already deducted from sales and payments.")}</p>

            <table className="mpos-report-drivers">
              <caption>{tr("طلبات التوصيل لكل مندوب", "Deliveries per driver")} {count(report.drivers.reduce((sum, driver) => sum + driver.orders, 0))}</caption>
              <thead><tr><th scope="col">{tr("المندوب", "Driver")}</th><th scope="col">{tr("الطلبات", "Orders")}</th><th scope="col">{tr("تم التسليم", "Delivered")}</th><th scope="col">{tr("المبلغ", "Amount")}</th></tr></thead>
              <tbody>{report.drivers.length ? report.drivers.map((driver, index) => (
                <tr key={index}><th scope="row">{driver.name ?? tr("بدون مندوب", "No driver yet")}</th><td><b>{driver.orders}</b></td><td>{driver.delivered}</td><td dir="ltr">{money(driver.total)}</td></tr>
              )) : <tr><td colSpan={4}>{tr("لا توجد طلبات توصيل في هذا السجل.", "No deliveries in this register.")}</td></tr>}</tbody>
            </table>

            <div className="mpos-report-closing">
              <div className="mpos-report-count"><span>{tr("نقدي الصندوق المتوقع", "Expected drawer cash")}</span><b dir="ltr">{money(report.expectedCash)}</b></div>
              {stepper(tr("مجموع النقد المقدم", "Cash submitted"), cash, setCash)}
              {stepper(tr("مجموع بطائق ائتمان - دفع إلكتروني", "Cards and electronic"), cards, setCards)}
              {stepper(tr("مجموع الشيكات", "Cheques"), cheques, setCheques)}
              {stepper(tr("مجموع القسائم", "Vouchers"), vouchers, setVouchers)}
              <label className="mpos-report-note">{tr("ملاحظات", "Notes")}<textarea value={note} maxLength={380} onChange={(event) => setNote(event.target.value)} /></label>
            </div>
          </>
        )}
      </div>
      {confirming && report ? (
        <div className="mpos-report-confirm" role="alertdialog" aria-label={tr("تأكيد إنهاء السجل", "Confirm closing")}>
          <h2>{tr("إنهاء السجل؟", "Close the register?")}</h2>
          <p>{tr("بعد الإنهاء تُرحّل فواتيره ولا يمكن إعادة فتحه.", "Its invoices will be posted and it cannot be reopened.")}</p>
          <dl>
            <div><dt>{tr("النقد المتوقع", "Expected cash")}</dt><dd dir="ltr">{money(report.expectedCash)}</dd></div>
            <div><dt>{tr("النقد المقدم", "Cash submitted")}</dt><dd dir="ltr">{money(amountOf(cash))}</dd></div>
            <div data-off={Math.abs(amountOf(cash) - report.expectedCash) > 0.0005}><dt>{tr("الفرق", "Difference")}</dt><dd dir="ltr">{money(amountOf(cash) - report.expectedCash)}</dd></div>
          </dl>
          <div><button type="button" disabled={closeMutation.isPending} onClick={endRegister}>{closeMutation.isPending ? tr("جارٍ الإنهاء…", "Closing…") : tr("نعم، إنهاء", "Yes, close")}</button><button type="button" disabled={closeMutation.isPending} onClick={() => setConfirming(false)}>{tr("رجوع", "Back")}</button></div>
        </div>
      ) : (
        <footer>
          <button type="button" className="mpos-report-print" disabled={!report} onClick={() => window.print()}>{tr("طباعة", "Print")}</button>
          <button type="button" className="mpos-report-cancel" onClick={onClose}>{tr("إلغاء", "Cancel")}</button>
          <button type="button" className="mpos-report-end" disabled={!report} onClick={requestEnd}>{tr("إنهاء السجل", "Close register")}</button>
        </footer>
      )}
    </div>,
    document.body,
  );
}

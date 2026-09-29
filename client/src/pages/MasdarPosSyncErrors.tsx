import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, ArrowRight, CheckCircle2, CloudOff, KeyRound, RefreshCw, Trash2, Wifi, WifiOff, X } from "lucide-react";
import { useLocation } from "wouter";
import { toast } from "sonner";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useLanguage } from "@/contexts/LanguageContext";
import { trpc } from "@/lib/trpc";
import {
  listOfflineSales,
  markOfflineSaleAttempt,
  removeOfflineSale,
  resetOfflineSaleAttempt,
  type OfflineQueueRecord,
} from "@/lib/mposOfflineStore";

function money(value: number) {
  return value.toFixed(3);
}

function recordTotal(record: OfflineQueueRecord) {
  return record.payload.paymentLines.reduce((sum, line) => sum + Number(line.amount || 0), 0);
}

export default function MasdarPosSyncErrors() {
  const { dir } = useLanguage();
  const { isAuthenticated, loading } = useAdminAuth();
  const [, navigate] = useLocation();
  const isArabic = dir === "rtl";
  const [isOnline, setIsOnline] = useState(() => typeof navigator === "undefined" ? true : navigator.onLine);
  const [records, setRecords] = useState<OfflineQueueRecord[]>([]);
  const [loadingRecords, setLoadingRecords] = useState(true);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [retryingAll, setRetryingAll] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deleteTargets, setDeleteTargets] = useState<OfflineQueueRecord[]>([]);
  const [managerPin, setManagerPin] = useState("");
  const [deletePending, setDeletePending] = useState(false);
  const hasOfflineSession = typeof window !== "undefined" && window.localStorage.getItem("masdarpos-offline-session") === "1";
  const canView = isAuthenticated || (!isOnline && hasOfflineSession);
  const completeSaleMutation = trpc.pos.completeSale.useMutation();
  const verifyAdminPinMutation = trpc.pos.verifyAdminPin.useMutation();

  const refreshRecords = async () => {
    setLoadingRecords(true);
    try {
      setRecords(await listOfflineSales());
    } catch {
      toast.error(isArabic ? "تعذر قراءة طابور المزامنة من الجهاز." : "Could not read the device sync queue.");
    } finally {
      setLoadingRecords(false);
    }
  };

  useEffect(() => {
    const goOffline = () => setIsOnline(false);
    const goOnline = () => setIsOnline(true);
    window.addEventListener("offline", goOffline);
    window.addEventListener("online", goOnline);
    void refreshRecords();
    return () => {
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("online", goOnline);
    };
  }, []);

  useEffect(() => {
    if (!loading && !canView) navigate("/masdar-pos/login");
  }, [canView, loading, navigate]);

  const failedCount = useMemo(() => records.filter(record => Boolean(record.lastError)).length, [records]);
  const pendingCount = records.length - failedCount;
  const selectedFailedRecords = useMemo(() => records.filter(record => Boolean(record.lastError) && selectedIds.includes(record.offlineId)), [records, selectedIds]);
  const allFailedSelected = failedCount > 0 && selectedFailedRecords.length === failedCount;

  const toggleSelected = (offlineId: string) => {
    setSelectedIds(current => current.includes(offlineId) ? current.filter(id => id !== offlineId) : [...current, offlineId]);
  };

  const toggleAllFailed = () => {
    setSelectedIds(allFailedSelected ? [] : records.filter(record => record.lastError).map(record => record.offlineId));
  };

  const retryRecord = async (record: OfflineQueueRecord) => {
    if (!isOnline) {
      toast.error(isArabic ? "أعد الاتصال بالإنترنت أولاً لإعادة الإرسال." : "Reconnect to the internet before retrying.");
      return false;
    }
    if (!isAuthenticated) {
      toast.error(isArabic ? "سجّل دخول الكاشير لإعادة مزامنة الفاتورة." : "Sign in as cashier to retry synchronization.");
      return false;
    }
    setRetryingId(record.offlineId);
    try {
      await resetOfflineSaleAttempt(record.offlineId);
      await completeSaleMutation.mutateAsync(record.payload as never);
      await removeOfflineSale(record.offlineId);
      toast.success(isArabic ? "تمت مزامنة الفاتورة بنجاح." : "Invoice synchronized successfully.");
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : (isArabic ? "فشل غير معروف" : "Unknown synchronization error");
      await markOfflineSaleAttempt(record.offlineId, message);
      toast.error(isArabic ? "فشلت إعادة المحاولة، تم حفظ سبب الخطأ." : "Retry failed; the error was saved.");
      return false;
    } finally {
      setRetryingId(null);
    }
  };

  const retryAll = async () => {
    if (!isOnline || !isAuthenticated) {
      toast.error(isArabic ? "يجب تسجيل الدخول والاتصال بالإنترنت أولاً." : "Sign in and connect to the internet first.");
      return;
    }
    setRetryingAll(true);
    try {
      for (const record of [...records]) {
        await retryRecord(record);
      }
    } finally {
      setRetryingAll(false);
      await refreshRecords();
    }
  };

  const retrySelected = async () => {
    if (!selectedFailedRecords.length) return;
    if (!isOnline || !isAuthenticated) {
      toast.error(isArabic ? "يجب تسجيل الدخول والاتصال بالإنترنت أولاً." : "Sign in and connect to the internet first.");
      return;
    }
    setRetryingAll(true);
    try {
      for (const record of [...selectedFailedRecords]) await retryRecord(record);
      setSelectedIds([]);
    } finally {
      setRetryingAll(false);
      await refreshRecords();
    }
  };

  const confirmDelete = async () => {
    if (!deleteTargets.length) return;
    if (!isOnline) {
      toast.error(isArabic ? "يجب الاتصال بالإنترنت للتحقق من رمز المدير." : "Connect to the internet to verify the manager code.");
      return;
    }
    if (!managerPin.trim()) {
      toast.error(isArabic ? "أدخل رمز مرور المدير أولاً." : "Enter the manager passcode first.");
      return;
    }
    setDeletePending(true);
    try {
      await verifyAdminPinMutation.mutateAsync({ pin: managerPin.trim() });
      for (const record of deleteTargets) await removeOfflineSale(record.offlineId);
      const deletedIds = new Set(deleteTargets.map(record => record.offlineId));
      setRecords(current => current.filter(record => !deletedIds.has(record.offlineId)));
      setSelectedIds(current => current.filter(id => !deletedIds.has(id)));
      toast.success(isArabic ? `تم حذف ${deleteTargets.length} فاتورة فاشلة نهائياً من الجهاز.` : `${deleteTargets.length} failed invoice(s) permanently deleted from this device.`);
      setDeleteTargets([]);
      setManagerPin("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : (isArabic ? "تعذر اعتماد الحذف." : "Deletion could not be approved."));
    } finally {
      setDeletePending(false);
    }
  };

  if (loading || !canView) return <div className="min-h-[100dvh] bg-[#071b2a]" />;

  return (
    <div className="min-h-[100dvh] bg-[#071b2a] text-slate-900" dir={dir}>
      <main className="mx-auto flex min-h-[100dvh] w-full max-w-[520px] flex-col bg-[#f6fafc] shadow-[0_0_42px_rgba(0,0,0,0.35)]">
        <header className="flex shrink-0 items-center justify-between bg-gradient-to-l from-[#164d75] via-[#216596] to-[#348dcc] px-4 py-4 text-white">
          <button type="button" onClick={() => navigate("/masdar-pos")} className="flex items-center gap-2 rounded-lg px-2 py-1 text-sm font-bold transition hover:bg-white/10">
            <ArrowRight className="h-5 w-5" />
            {isArabic ? "العودة إلى MPos" : "Back to MPos"}
          </button>
          <div className="text-end">
            <h1 className="text-lg font-extrabold">{isArabic ? "مزامنة المبيعات" : "Sales synchronization"}</h1>
            <p className="text-[11px] text-white/75">{isArabic ? "الفواتير المحفوظة على الجهاز" : "Invoices saved on this device"}</p>
          </div>
        </header>

        <section className={`flex items-center justify-between gap-3 border-b px-4 py-3 text-xs font-bold ${isOnline ? "border-emerald-100 bg-emerald-50 text-emerald-800" : "border-amber-100 bg-amber-50 text-amber-800"}`}>
          <span className="flex items-center gap-2">{isOnline ? <Wifi className="h-4 w-4" /> : <WifiOff className="h-4 w-4" />}{isOnline ? (isArabic ? "متصل بالإنترنت" : "Online") : (isArabic ? "بدون اتصال" : "Offline")}</span>
          <span>{records.length} {isArabic ? "فاتورة في الطابور" : "queued invoices"}</span>
        </section>

        <section className="grid grid-cols-3 gap-2 px-4 py-4">
          <div className="rounded-xl border border-slate-100 bg-white p-3 text-center shadow-sm"><span className="block text-2xl font-black text-[#216596]">{records.length}</span><span className="text-[11px] font-bold text-slate-500">{isArabic ? "الإجمالي" : "Total"}</span></div>
          <div className="rounded-xl border border-amber-100 bg-amber-50 p-3 text-center shadow-sm"><span className="block text-2xl font-black text-amber-700">{pendingCount}</span><span className="text-[11px] font-bold text-amber-800">{isArabic ? "بانتظار" : "Pending"}</span></div>
          <div className="rounded-xl border border-rose-100 bg-rose-50 p-3 text-center shadow-sm"><span className="block text-2xl font-black text-rose-700">{failedCount}</span><span className="text-[11px] font-bold text-rose-800">{isArabic ? "فاشلة" : "Failed"}</span></div>
        </section>

        <div className="flex items-center justify-between px-4 pb-3">
          <button type="button" onClick={() => void refreshRecords()} disabled={loadingRecords || retryingAll} className="flex items-center gap-2 rounded-lg border border-[#b7d4e9] bg-white px-3 py-2 text-xs font-bold text-[#216596] shadow-sm disabled:opacity-50"><RefreshCw className={`h-4 w-4 ${loadingRecords ? "animate-spin" : ""}`} />{isArabic ? "تحديث" : "Refresh"}</button>
          <button type="button" onClick={() => void retryAll()} disabled={!records.length || !isOnline || retryingAll || Boolean(retryingId)} className="flex items-center gap-2 rounded-lg bg-[#216596] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#174f7b] disabled:cursor-not-allowed disabled:opacity-45"><RefreshCw className={`h-4 w-4 ${retryingAll ? "animate-spin" : ""}`} />{retryingAll ? (isArabic ? "جارٍ الإرسال..." : "Retrying...") : (isArabic ? "إعادة إرسال الكل" : "Retry all")}</button>
        </div>

        {failedCount ? <section className="mx-4 mb-3 rounded-xl border border-[#c6ddea] bg-white p-3 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-xs font-extrabold text-slate-700"><input type="checkbox" checked={allFailedSelected} onChange={toggleAllFailed} disabled={retryingAll || deletePending} className="h-4 w-4 accent-[#216596]" />{isArabic ? "تحديد كل الفواتير الفاشلة" : "Select all failed invoices"}</label>
            <span className="rounded-full bg-sky-50 px-2 py-1 text-[11px] font-bold text-[#216596]">{selectedFailedRecords.length} {isArabic ? "محدد" : "selected"}</span>
          </div>
          {selectedFailedRecords.length ? <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => void retrySelected()} disabled={!isOnline || retryingAll || Boolean(retryingId)} className="flex h-10 items-center justify-center gap-2 rounded-lg bg-[#216596] text-xs font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-45"><RefreshCw className="h-4 w-4" />{isArabic ? "إعادة إرسال المحدد" : "Retry selected"}</button>
            <button type="button" onClick={() => { setDeleteTargets(selectedFailedRecords); setManagerPin(""); }} disabled={retryingAll || deletePending} className="flex h-10 items-center justify-center gap-2 rounded-lg border border-rose-200 bg-rose-50 text-xs font-extrabold text-rose-700 disabled:cursor-not-allowed disabled:opacity-45"><Trash2 className="h-4 w-4" />{isArabic ? "حذف المحدد" : "Delete selected"}</button>
          </div> : null}
        </section> : null}

        <section className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 pb-6" aria-live="polite">
          {loadingRecords ? <div className="rounded-xl bg-white p-8 text-center text-sm text-slate-500">{isArabic ? "جارٍ قراءة الطابور..." : "Reading queue..."}</div> : records.length === 0 ? (
            <div className="rounded-2xl border border-emerald-100 bg-white p-8 text-center shadow-sm"><CheckCircle2 className="mx-auto mb-3 h-12 w-12 text-emerald-500" /><h2 className="font-extrabold text-emerald-800">{isArabic ? "لا توجد فواتير معلقة" : "No queued invoices"}</h2><p className="mt-1 text-xs text-slate-500">{isArabic ? "جميع المبيعات متزامنة مع النظام." : "All sales are synchronized."}</p></div>
          ) : records.map(record => {
            const isRetrying = retryingId === record.offlineId;
            return <article key={record.offlineId} className={`rounded-2xl border bg-white p-4 shadow-sm ${selectedIds.includes(record.offlineId) ? "border-[#4c9bd0] ring-2 ring-sky-100" : "border-slate-100"}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-2"><div className="pt-0.5">{record.lastError ? <input type="checkbox" aria-label={isArabic ? `تحديد ${record.offlineId}` : `Select ${record.offlineId}`} checked={selectedIds.includes(record.offlineId)} onChange={() => toggleSelected(record.offlineId)} disabled={retryingAll || deletePending} className="h-4 w-4 accent-[#216596]" /> : null}</div><div className="min-w-0 text-end"><h2 className="truncate font-mono text-sm font-black text-[#216596]">{record.offlineId}</h2><p className="mt-1 text-[11px] text-slate-500">{new Date(record.createdAt).toLocaleString(isArabic ? "ar" : "en")}</p></div></div>
                <span className={`flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[10px] font-bold ${record.lastError ? "bg-rose-50 text-rose-700" : "bg-amber-50 text-amber-700"}`}>{record.lastError ? <AlertTriangle className="h-3.5 w-3.5" /> : <CloudOff className="h-3.5 w-3.5" />}{record.lastError ? (isArabic ? "فشل" : "Failed") : (isArabic ? "بانتظار" : "Pending")}</span>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-2 text-center text-[11px]"><span><b className="block text-sm text-slate-800">{record.payload.items.length}</b>{isArabic ? "أصناف" : "Items"}</span><span><b className="block font-mono text-sm text-slate-800">{money(recordTotal(record))}</b>{isArabic ? "المبلغ" : "Amount"}</span><span><b className="block text-sm text-slate-800">{record.attempts}</b>{isArabic ? "محاولات" : "Attempts"}</span></div>
              {record.lastError ? <div className="mt-3 rounded-lg border border-rose-100 bg-rose-50 p-3 text-end text-xs leading-5 text-rose-800"><strong className="block">{isArabic ? "تفاصيل الخطأ" : "Error details"}</strong><span className="break-words">{record.lastError}</span></div> : <p className="mt-3 text-end text-xs text-slate-500">{isArabic ? "ستتم المحاولة تلقائياً عند عودة الاتصال." : "It will retry automatically when connectivity returns."}</p>}
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button type="button" onClick={() => void retryRecord(record).then(() => refreshRecords())} disabled={!isOnline || isRetrying || retryingAll} className="flex h-10 items-center justify-center gap-2 rounded-lg border border-[#8ab8d8] bg-white text-xs font-extrabold text-[#216596] transition hover:bg-sky-50 disabled:cursor-not-allowed disabled:opacity-45"><RefreshCw className={`h-4 w-4 ${isRetrying ? "animate-spin" : ""}`} />{isRetrying ? (isArabic ? "جارٍ الإرسال..." : "Retrying...") : (isArabic ? "إعادة الإرسال" : "Retry")}</button>
                {record.lastError ? <button type="button" onClick={() => { setDeleteTargets([record]); setManagerPin(""); }} disabled={isRetrying || retryingAll || deletePending} className="flex h-10 items-center justify-center gap-2 rounded-lg border border-rose-200 bg-rose-50 text-xs font-extrabold text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-45"><Trash2 className="h-4 w-4" />{isArabic ? "حذف نهائي" : "Delete permanently"}</button> : null}
              </div>
            </article>;
          })}
        </section>
      </main>
      {deleteTargets.length ? <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 p-3 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="delete-sync-title">
        <section className="w-full max-w-[440px] rounded-2xl bg-white p-5 shadow-2xl" dir={dir}>
          <div className="flex items-start justify-between gap-3">
            <button type="button" onClick={() => { setDeleteTargets([]); setManagerPin(""); }} disabled={deletePending} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label={isArabic ? "إغلاق" : "Close"}><X className="h-5 w-5" /></button>
            <div className="text-end"><div className="mb-2 inline-flex rounded-xl bg-rose-100 p-2 text-rose-700"><Trash2 className="h-5 w-5" /></div><h2 id="delete-sync-title" className="text-lg font-black text-slate-900">{isArabic ? "حذف الفاتورة الفاشلة" : "Delete failed invoice"}</h2></div>
          </div>
          <p className="mt-3 text-end text-sm leading-6 text-slate-600">{isArabic ? `سيتم حذف ${deleteTargets.length} فاتورة فاشلة نهائياً من هذا الجهاز ولن يمكن إعادة مزامنتها. أدخل رمز مرور المدير للمتابعة.` : `This will permanently remove ${deleteTargets.length} failed invoice(s) from this device and they will not be synchronized. Enter the manager passcode to continue.`}</p>
          <label className="mt-4 block text-end text-xs font-bold text-slate-700" htmlFor="sync-delete-manager-pin">{isArabic ? "رمز مرور المدير" : "Manager passcode"}</label>
          <div className="relative mt-1"><KeyRound className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input id="sync-delete-manager-pin" autoFocus type="password" autoComplete="current-password" value={managerPin} onChange={event => setManagerPin(event.target.value)} onKeyDown={event => { if (event.key === "Enter") void confirmDelete(); }} className="h-11 w-full rounded-lg border border-slate-200 bg-white px-10 text-end text-sm outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-100" placeholder={isArabic ? "أدخل الرمز" : "Enter passcode"} disabled={deletePending} /></div>
          {!isOnline ? <p className="mt-2 text-end text-xs font-bold text-amber-700">{isArabic ? "لا يمكن اعتماد الحذف دون اتصال بالخادم." : "Deletion approval requires a server connection."}</p> : null}
          <div className="mt-5 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => { setDeleteTargets([]); setManagerPin(""); }} disabled={deletePending} className="h-11 rounded-lg border border-slate-200 bg-white text-sm font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50">{isArabic ? "إلغاء" : "Cancel"}</button>
            <button type="button" onClick={() => void confirmDelete()} disabled={deletePending || !isOnline || !managerPin.trim()} className="flex h-11 items-center justify-center gap-2 rounded-lg bg-rose-600 text-sm font-extrabold text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50">{deletePending ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}{deletePending ? (isArabic ? "جارٍ التحقق..." : "Verifying...") : (isArabic ? "اعتماد الحذف" : "Approve deletion")}</button>
          </div>
        </section>
      </div> : null}
    </div>
  );
}

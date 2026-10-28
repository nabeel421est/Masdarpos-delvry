import { AlertCircle, CheckCircle2, Inbox, Loader2 } from "lucide-react";
import { ReactNode } from "react";

type AsyncStateProps = {
  loading?: boolean;
  error?: boolean;
  empty?: boolean;
  loadingLabel?: string;
  emptyLabel?: string;
  errorLabel?: string;
  retryLabel?: string;
  onRetry?: () => void;
  children: ReactNode;
};

/** حالات واجهة موحّدة تقلل اختلاف رسائل التحميل والفراغ والأخطاء بين البوابات. */
export function AsyncState({
  loading = false,
  error = false,
  empty = false,
  loadingLabel = "Loading…",
  emptyLabel = "No data available",
  errorLabel = "Unable to load data",
  retryLabel = "Retry",
  onRetry,
  children,
}: AsyncStateProps) {
  if (loading) {
    return <div className="flex min-h-24 items-center justify-center gap-2 rounded-xl bg-slate-50/80 p-6 text-sm text-slate-500" role="status" aria-live="polite"><Loader2 className="h-4 w-4 animate-spin text-sky-600" />{loadingLabel}</div>;
  }
  if (error) {
    return <div className="flex min-h-24 flex-col items-center justify-center gap-2 rounded-xl border border-rose-100 bg-rose-50/70 p-6 text-center text-sm text-rose-700" role="alert"><AlertCircle className="h-5 w-5" />{errorLabel}{onRetry ? <button type="button" onClick={onRetry} className="rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-rose-700 shadow-sm transition hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500">{retryLabel}</button> : null}</div>;
  }
  if (empty) {
    return <div className="flex min-h-24 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-6 text-center text-sm text-slate-500"><Inbox className="h-5 w-5 text-slate-300" />{emptyLabel}</div>;
  }
  return <>{children}</>;
}

export function SuccessState({ children }: { children: ReactNode }) {
  return <div className="flex items-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50/70 p-3 text-sm text-emerald-700"><CheckCircle2 className="h-4 w-4 shrink-0" />{children}</div>;
}

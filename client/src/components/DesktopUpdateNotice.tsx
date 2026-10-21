import { useEffect, useState } from "react";
import { CheckCircle2, Download, RefreshCw, Sparkles, X } from "lucide-react";

type DesktopUpdateStatus = {
  status: "checking" | "available" | "downloading" | "downloaded" | "up-to-date" | "not-configured" | "error";
  version?: string;
  percent?: number;
  message?: string;
};

type DesktopApi = {
  isDesktop: boolean;
  checkForUpdates: () => Promise<DesktopUpdateStatus>;
  installUpdate: () => Promise<void>;
  onUpdateStatus: (callback: (status: DesktopUpdateStatus) => void) => () => void;
};

function getDesktopApi() {
  return (window as Window & { masdarDesktop?: DesktopApi }).masdarDesktop;
}

export default function DesktopUpdateNotice() {
  const [update, setUpdate] = useState<DesktopUpdateStatus | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    const api = getDesktopApi();
    if (!api?.isDesktop) return;
    const removeListener = api.onUpdateStatus(setUpdate);
    setChecking(true);
    void api.checkForUpdates().finally(() => setChecking(false));
    return removeListener;
  }, []);

  const desktopApi = getDesktopApi();
  if (!desktopApi?.isDesktop || dismissed) return null;

  const status = update?.status;
  const isDownloading = status === "downloading";
  const isDownloaded = status === "downloaded";

  return (
    <div className="fixed inset-x-0 top-0 z-[101] border-b border-[#0f527d] bg-gradient-to-l from-[#123f61] via-[#1d648f] to-[#2e8fbd] px-4 py-1.5 text-white shadow-lg" role="status" dir="rtl">
      <div className="mx-auto flex max-w-[1800px] items-center gap-3 text-[11px] font-semibold">
        <div className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-white/15"><Sparkles className="h-4 w-4" /></div>
        <span className="shrink-0 font-black">مصدر · masdarPos</span>
        <nav className="hidden items-center gap-1 border-s border-white/20 ps-3 lg:flex" aria-label="Desktop application navigation">
          {[['ملف', '/masdar-pos'], ['العرض', '/masdar-pos/sale'], ['المنتجات', '/store'], ['المبيعات', '/masdar-pos/sales'], ['العملاء', '/customers'], ['الإعدادات', '/settings']].map(([label, href]) => <button key={href} type="button" onClick={() => window.location.assign(href)} className="rounded px-2 py-1 text-white/85 transition hover:bg-white/15 hover:text-white">{label}</button>)}
        </nav>
        <span className="hidden min-w-0 flex-1 truncate text-white/75 sm:inline">
          {isDownloaded ? "اكتمل التنزيل، سيتم إغلاق البرنامج وإعادة فتحه لتفعيل التحديث تلقائياً…" : isDownloading ? `جارٍ تنزيل الإصدار ${update?.version || "الجديد"}… ${update?.percent ?? 0}%` : status === "up-to-date" ? "البرنامج محدّث إلى أحدث إصدار" : status === "checking" || checking ? "جارٍ التحقق من وجود تحديث…" : "اضغط فحص التحديث للتحقق من إصدار جديد"}
        </span>
        {isDownloading && <div className="hidden h-1.5 w-40 overflow-hidden rounded-full bg-white/25 md:block"><div className="h-full rounded-full bg-emerald-300 transition-[width] duration-300" style={{ width: `${Math.min(100, Math.max(0, update?.percent ?? 0))}%` }} /></div>}
        {isDownloaded ? <span className="inline-flex items-center gap-1 rounded-md bg-emerald-400/20 px-2 py-1 text-emerald-100"><RefreshCw className="h-3.5 w-3.5 animate-spin" /> جارٍ إعادة التشغيل</span> : status === "up-to-date" ? <span className="inline-flex items-center gap-1 text-emerald-200"><CheckCircle2 className="h-3.5 w-3.5" /> محدث</span> : <button type="button" className="ms-auto inline-flex items-center gap-1 rounded-md bg-white/15 px-2 py-1 hover:bg-white/25" onClick={() => { setChecking(true); void desktopApi.checkForUpdates().finally(() => setChecking(false)); }} disabled={checking}><Download className="h-3.5 w-3.5" /> فحص التحديث</button>}
        <button type="button" aria-label="إغلاق إشعار التحديث" className="rounded-md p-1 text-white/70 transition hover:bg-white/15 hover:text-white" onClick={() => setDismissed(true)}><X className="h-3.5 w-3.5" /></button>
      </div>
    </div>
  );
}

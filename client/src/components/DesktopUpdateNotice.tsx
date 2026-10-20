import { useEffect, useState } from "react";
import { Download, RefreshCw, Sparkles, X } from "lucide-react";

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

  useEffect(() => {
    const api = getDesktopApi();
    if (!api?.isDesktop) return;
    const removeListener = api.onUpdateStatus(setUpdate);
    void api.checkForUpdates();
    return removeListener;
  }, []);

  if (!update || dismissed || update.status === "not-configured" || update.status === "up-to-date" || update.status === "checking" || update.status === "error") return null;

  const isDownloading = update.status === "downloading";
  const isDownloaded = update.status === "downloaded";

  return (
    <div className="fixed inset-x-3 bottom-3 z-[101] mx-auto max-w-xl rounded-2xl border border-violet-200 bg-white/95 p-4 text-slate-900 shadow-2xl backdrop-blur-md" role="status" dir="rtl">
      <div className="flex items-start gap-3">
        <div className="rounded-xl bg-violet-100 p-2 text-violet-700"><Sparkles className="h-5 w-5" /></div>
        <div className="min-w-0 flex-1">
          <p className="font-bold">{isDownloaded ? "التحديث جاهز للتثبيت" : "يتوفر تحديث جديد لبرنامج MPos"}</p>
          <p className="mt-1 text-sm text-slate-600">{isDownloaded ? "أعد تشغيل البرنامج الآن لتطبيق التحديث بأمان." : "يتم تنزيل التحديث تلقائياً في الخلفية، ويمكنك متابعة العمل."}</p>
          {isDownloading && <div className="mt-3 h-2 overflow-hidden rounded-full bg-violet-100"><div className="h-full rounded-full bg-violet-600 transition-[width] duration-300" style={{ width: `${Math.min(100, Math.max(0, update.percent ?? 0))}%` }} /></div>}
          {isDownloading && <p className="mt-1 text-xs text-violet-700">جارٍ التنزيل… {update.percent ?? 0}%</p>}
          {isDownloaded && <button type="button" className="mt-3 inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-violet-700 active:scale-[.98]" onClick={() => void getDesktopApi()?.installUpdate()}><RefreshCw className="h-4 w-4" /> إعادة التشغيل والتحديث</button>}
          {!isDownloaded && <div className="mt-3 inline-flex items-center gap-2 text-xs font-semibold text-violet-700"><Download className="h-4 w-4" /> التحديث التلقائي مفعّل</div>}
        </div>
        <button type="button" aria-label="إغلاق إشعار التحديث" className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700" onClick={() => setDismissed(true)}><X className="h-4 w-4" /></button>
      </div>
    </div>
  );
}

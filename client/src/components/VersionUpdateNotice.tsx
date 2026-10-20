import { useCallback, useEffect, useState } from "react";
import { RefreshCw, Sparkles, X } from "lucide-react";

const VERSION_URL = "/__manus__/version.json";
const POLL_INTERVAL_MS = 60_000;

type VersionPayload = { version?: string; timestamp?: number };

async function readCurrentVersion() {
  const response = await fetch(`${VERSION_URL}?check=${Date.now()}`, {
    cache: "no-store",
    headers: { "Cache-Control": "no-cache" },
  });
  if (!response.ok) throw new Error("Version check failed");
  const payload = (await response.json()) as VersionPayload;
  return payload.version || String(payload.timestamp || "");
}

export default function VersionUpdateNotice() {
  const [initialVersion, setInitialVersion] = useState<string | null>(null);
  const [latestVersion, setLatestVersion] = useState<string | null>(null);
  const [dismissedVersion, setDismissedVersion] = useState<string | null>(null);

  const checkForUpdate = useCallback(async () => {
    try {
      const version = await readCurrentVersion();
      if (!version) return;
      setInitialVersion(current => current ?? version);
      setLatestVersion(version);
    } catch {
      // فشل فحص الإصدار لا يمنع استخدام التطبيق، وستتم إعادة المحاولة لاحقاً.
    }
  }, []);

  useEffect(() => {
    void checkForUpdate();
    const interval = window.setInterval(() => void checkForUpdate(), POLL_INTERVAL_MS);
    const handleFocus = () => void checkForUpdate();
    const handleVisibility = () => {
      if (document.visibilityState === "visible") void checkForUpdate();
    };
    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [checkForUpdate]);

  const hasUpdate = Boolean(initialVersion && latestVersion && initialVersion !== latestVersion);
  const isVisible = hasUpdate && latestVersion !== dismissedVersion;
  if (!isVisible) return null;

  return (
    <div className="version-update-notice fixed inset-x-3 top-3 z-[100] mx-auto max-w-xl rounded-2xl border border-blue-200 bg-white/95 p-4 text-slate-900 shadow-2xl backdrop-blur-md" role="alert" dir="rtl">
      <div className="flex items-start gap-3">
        <div className="version-update-icon rounded-xl bg-blue-100 p-2 text-blue-700"><Sparkles className="h-5 w-5" /></div>
        <div className="min-w-0 flex-1">
          <p className="font-bold">يتوفر إصدار جديد من التطبيق</p>
          <p className="mt-1 text-sm text-slate-600">تم تحديث النظام. حدّث الصفحة الآن للحصول على أحدث التحسينات والإصلاحات.</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-blue-700 active:scale-[.98]" onClick={() => window.location.reload()}>
              <RefreshCw className="h-4 w-4" /> تحديث الصفحة الآن
            </button>
            <button type="button" className="rounded-xl px-3 py-2 text-sm font-semibold text-slate-500 transition hover:bg-slate-100" onClick={() => setDismissedVersion(latestVersion)}>
              لاحقاً
            </button>
          </div>
        </div>
        <button type="button" aria-label="إغلاق إشعار التحديث" className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700" onClick={() => setDismissedVersion(latestVersion)}>
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

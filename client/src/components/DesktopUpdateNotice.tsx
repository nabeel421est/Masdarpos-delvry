import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { ArrowLeft, CheckCircle2, ChevronDown, ClipboardList, Download, ExternalLink, FileText, FolderOpen, Gauge, HelpCircle, Menu as MenuIcon, Package, ReceiptText, RefreshCw, Settings2, Sparkles, Users, X } from "lucide-react";
import { trpc } from "@/lib/trpc";

type DesktopUpdateStatus = {
  status: "checking" | "available" | "download-starting" | "downloading" | "downloaded" | "up-to-date" | "not-configured" | "install-on-quit" | "error";
  version?: string;
  currentVersion?: string;
  percent?: number;
  transferred?: number;
  total?: number;
  bytesPerSecond?: number;
  phase?: "check" | "download" | "install" | string;
  message?: string;
  connectionIssue?: "invalid-url" | "https-required" | "timeout" | "tls-protocol" | "dns" | "refused" | "network" | string | null;
  endpoint?: string;
  fallback?: boolean;
  fallbackAttempted?: boolean;
};

type DesktopApi = {
  isDesktop: boolean;
  appVersion?: string;
  getAppInfo?: () => Promise<{ version: string; updatedAt: string | null }>;
  checkForUpdates: () => Promise<DesktopUpdateStatus>;
  downloadUpdate: () => Promise<DesktopUpdateStatus>;
  installUpdate: () => Promise<void>;
  installUpdateOnQuit: () => Promise<DesktopUpdateStatus>;
  onUpdateStatus: (callback: (status: DesktopUpdateStatus) => void) => () => void;
};

function getDesktopApi() {
  return (window as Window & { masdarDesktop?: DesktopApi }).masdarDesktop;
}

function connectionIssueLabel(issue?: string | null) {
  if (issue === "tls-protocol") return "مشكلة في بروتوكول HTTPS/TLS لدى خادم التحديث";
  if (issue === "dns") return "تعذر العثور على نطاق خادم التحديث عبر DNS";
  if (issue === "timeout") return "انتهت مهلة الاتصال بخادم التحديث";
  if (issue === "refused") return "رفض خادم التحديث الاتصال";
  if (issue === "https-required") return "رابط التحديث يجب أن يستخدم HTTPS";
  if (issue === "invalid-url") return "رابط قناة التحديث غير صالح";
  if (issue === "http-404") return "ملف latest.yml غير موجود على خادم التحديث";
  if (issue?.startsWith("http-")) return `خادم التحديث أعاد الحالة ${issue.slice(5)}`;
  return "تعذر الوصول إلى خادم التحديث؛ تحقق من الإنترنت أو إعداد القناة";
}

function formatBytes(bytes?: number) {
  if (!bytes || bytes <= 0) return "—";
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} كيلوبايت`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} ميغابايت`;
}

const manualUpdateLinks = [
  { version: "1.0.41", url: "https://delivdash-fptcqsw5.manus.space/manus-storage/Masdar-MPos-Setup-1.0.41-x64_dc3e2056.exe" },
  { version: "1.0.12", url: "https://delivdash-fptcqsw5.manus.space/manus-storage/Masdar-MPos-Setup-1.0.12_b61ed931.exe" },
  { version: "1.0.11", url: "https://delivdash-fptcqsw5.manus.space/manus-storage/Masdar-MPos-Setup-1.0.11_4ba18ef1.exe" },
];

export default function DesktopUpdateNotice() {
  const [, navigate] = useLocation();
  const [update, setUpdate] = useState<DesktopUpdateStatus | null>(null);
  const [checking, setChecking] = useState(false);
  const [downloadStarting, setDownloadStarting] = useState(false);
  const [installConfirmed, setInstallConfirmed] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [releaseNotice, setReleaseNotice] = useState<{ version: string; features: string[] } | null>(null);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [snoozedUntil, setSnoozedUntil] = useState(() => Number(window.localStorage.getItem("mpos-update-snoozed-until") || 0));
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [appInfo, setAppInfo] = useState<{ version: string; updatedAt: string | null } | null>(null);
  const desktopApi = getDesktopApi();
  const storeLogoQuery = trpc.settings.logo.useQuery({ scope: "system" }, { enabled: Boolean(desktopApi?.isDesktop), staleTime: 5 * 60 * 1000 });

  useEffect(() => {
    const api = getDesktopApi();
    if (!api?.isDesktop) return;
    if (typeof api.getAppInfo === "function") {
      void api.getAppInfo().then(setAppInfo).catch(() => setAppInfo({ version: api.appVersion || "1.0.7", updatedAt: null }));
    } else {
      setAppInfo({ version: api.appVersion || "1.0.7", updatedAt: null });
    }
    const removeListener = api.onUpdateStatus((nextUpdate) => {
      setUpdate(nextUpdate);
      if (nextUpdate.status === "downloaded") setFeedback("تم تنزيل التحديث بنجاح، اختر متى تريد تطبيقه.");
      if (nextUpdate.status === "error") setFeedback(`${nextUpdate.phase === "download" ? "فشل تنزيل التحديث." : "تعذر التحقق من التحديث."} ${connectionIssueLabel(nextUpdate.connectionIssue)} يمكنك إعادة المحاولة أو استخدام رابط التنزيل اليدوي.`);
    });
    setChecking(true);
    void api.checkForUpdates().finally(() => setChecking(false));
    const manualCheck = () => {
      setChecking(true);
      void api.checkForUpdates().finally(() => setChecking(false));
    };
    const showReleaseFeatures = (event: Event) => {
      const detail = (event as CustomEvent<{ version?: string; features?: string[] }>).detail;
      if (detail?.version && detail.features?.length) setReleaseNotice({ version: detail.version, features: detail.features });
    };
    window.addEventListener("mpos-check-updates", manualCheck);
    window.addEventListener("mpos-show-release-features", showReleaseFeatures);
    const version = api.appVersion;
    const lastSeenVersion = window.localStorage.getItem("mpos-last-seen-release");
    const releaseFeatures: Record<string, string[]> = {
      "1.0.45": ["اعتماد خط Tajawal Bold في جميع واجهات البرنامج", "تحسين وضوح العناوين والحقول العربية", "الإبقاء على عرض الأرقام والباركود بخط رقمي ثابت"],
      "1.0.41": ["إضافة مركز العمليات لمتابعة الطلبات والاتصال والموافقات", "إضافة البحث الموحد السريع باختصار Ctrl + K", "تحسين تشخيص حالة الاتصال والمزامنة في شاشة MPos"],
      "1.0.8": ["إصلاح توافق نافذة عن البرنامج مع النسخ القديمة", "عرض شعار المتجر ورقم الإصدار وتاريخ التحديث تلقائياً", "تحسين التحقق من تحديثات البرنامج داخل التطبيق"],
      "1.0.7": ["تصغير شريط عناوين الأصناف وتحسين وضوحه", "إضافة معاينة مباشرة لكثافة شاشة البيع", "إضافة تحكم مستقل بحجم خط جدول الأصناف"],
      "1.0.5": ["إزالة شريط الأيقونات الكبير من شاشة البيع", "إضافة زر التحقق اليدوي من التحديثات", "إظهار نسبة تنزيل التحديث ونافذة الميزات الجديدة"],
      "1.0.3": ["تصغير الشريط العلوي ونقل الأيقونات إليه", "منع اختفاء محتوى شاشة البيع أسفل الشريط", "تحسين دعم شاشات 2K و4K"],
      "1.0.4": ["إضافة سجل تفصيلي لميزات الإصدار 1.0.3 داخل الإعدادات", "تحسين قناة التحديث التلقائي"],
    };
    if (version && version !== lastSeenVersion && releaseFeatures[version]) setReleaseNotice({ version, features: releaseFeatures[version] });
    return () => { removeListener(); window.removeEventListener("mpos-check-updates", manualCheck); window.removeEventListener("mpos-show-release-features", showReleaseFeatures); };
  }, []);

  if (!desktopApi?.isDesktop) return null;

  const status = update?.status;
  const isDownloading = status === "downloading";
  const isStartingDownload = status === "download-starting" || downloadStarting;
  const isDownloaded = status === "downloaded";
  const currentVersion = update?.currentVersion || desktopApi.appVersion || "الحالي";
  const newVersion = update?.version || "الجديد";
  const currentAppVersion = appInfo?.version || desktopApi.appVersion || "1.0.7";
  const lastUpdatedLabel = appInfo?.updatedAt ? new Intl.DateTimeFormat("ar-BH", { dateStyle: "medium", timeStyle: "short" }).format(new Date(appInfo.updatedAt)) : "غير متاح";
  const isSnoozed = snoozedUntil > Date.now();
  const showDownloadDialog = status === "available" && !isSnoozed;
  const showProgressDialog = (isDownloading || isStartingDownload) && !isSnoozed;
  const showErrorDialog = status === "error" && !isSnoozed;
  const showInstallDialog = isDownloaded && !installConfirmed && !isSnoozed;
  const checkNow = () => {
    setChecking(true);
    void desktopApi.checkForUpdates().finally(() => setChecking(false));
  };
  const approveDownload = () => {
    setDownloadStarting(true);
    setFeedback(null);
    void desktopApi.downloadUpdate().then((result) => {
      if (result.status === "error") setUpdate(result);
    }).catch((error) => setFeedback(error instanceof Error ? error.message : "تعذر بدء تنزيل التحديث.")).finally(() => setDownloadStarting(false));
  };
  const snoozeUpdate = (durationMs: number) => {
    const until = Date.now() + durationMs;
    window.localStorage.setItem("mpos-update-snoozed-until", String(until));
    setSnoozedUntil(until);
  };
  const installOnQuit = () => {
    void desktopApi.installUpdateOnQuit().then(() => { setFeedback("سيتم تطبيق التحديث عند إغلاق البرنامج."); setInstallConfirmed(true); });
  };

  const menuGroups = [
    { label: "ملف", icon: FileText, items: [["العودة إلى واجهة النظام", "/dashboard"], ["تسجيل الخروج", "/masdar-pos/login"]] },
    { label: "العرض", icon: Settings2, items: [["ملء الشاشة", "fullscreen"], ["شاشة نقاط البيع", "/masdar-pos/sale"], ["إعدادات العرض", "/masdar-pos"]] },
    { label: "المنتجات", icon: Package, items: [["إضافة منتج جديد", "/store"], ["قائمة المنتجات", "/store"], ["استيراد المنتجات", "/store"]] },
    { label: "المبيعات", icon: FolderOpen, items: [["قائمة المبيعات", "/masdar-pos/sales"], ["الفواتير الملغاة", "/masdar-pos/sales"], ["تقارير السجلات", "/point-of-sale/sales"]] },
    { label: "العملاء", icon: Users, items: [["إضافة عميل جديد", "/customers"], ["قائمة العملاء", "/customers"]] },
    { label: "الإعدادات", icon: Settings2, items: [["الإعدادات", "/settings"], ["سجل تحديثات البرنامج", "/masdar-pos"], ["التحقق من الاتصال", "check"]] },
    { label: "حول البرنامج", icon: HelpCircle, items: [["عن البرنامج", "about"], ["تحديث البرنامج", "check"], ["الانتقال إلى واجهة النظام", "/dashboard"]] },
  ];
  const runMenuItem = (target: string) => {
    setOpenMenu(null);
    if (target === "fullscreen") {
      void (desktopApi as DesktopApi & { toggleFullscreen?: () => Promise<unknown> }).toggleFullscreen?.();
      return;
    }
    if (target === "check") { checkNow(); return; }
    if (target === "about") { setAboutOpen(true); return; }
    if (target.startsWith("/")) {
      navigate(target);
    } else {
      window.location.assign(target);
    }
  };
  const isExternalTarget = (target: string) => target.startsWith("http://") || target.startsWith("https://");

  return (
    <>
      <div className="fixed inset-x-0 top-0 z-[101] h-9 border-b border-[#0f527d] bg-[#216596] px-2 text-white shadow-md" role="status" dir="rtl">
        <div className="mx-auto flex h-9 max-w-[1920px] items-center gap-1 text-[11px] font-semibold">
          <div className="hidden h-7 w-7 shrink-0 place-items-center rounded-md bg-white/15 sm:grid"><Sparkles className="h-4 w-4" /></div>
          <span className="hidden shrink-0 px-2 font-black lg:inline">مصدر</span>
          <nav className="flex min-w-0 items-stretch" aria-label="Desktop application navigation">
            {menuGroups.map(({ label, icon: Icon, items }) => (
              <div key={label} className="relative">
                <button type="button" onClick={() => setOpenMenu(openMenu === label ? null : label)} className={`flex h-9 items-center gap-1 px-2 text-[11px] text-white transition ${openMenu === label ? "bg-white text-[#14517d]" : "hover:bg-white/15"}`} aria-expanded={openMenu === label}><span>{label}</span><ChevronDown className="h-3 w-3" /></button>
                {openMenu === label ? <div style={{ color: "#1e293b", backgroundColor: "#ffffff" }} className="absolute end-0 top-9 z-[140] min-w-[210px] overflow-hidden rounded-b-md border border-slate-200 bg-white text-end text-[12px] !text-slate-800 shadow-[0_10px_24px_rgba(15,23,42,0.22)]">
                  {items.map(([item, target]) => {
                    const LinkTypeIcon = isExternalTarget(target) ? ExternalLink : ArrowLeft;
                    return <button key={item} type="button" onClick={() => runMenuItem(target)} style={{ color: "#1e293b" }} className="masdar-nav-item flex w-full items-center justify-between gap-3 border-b border-slate-100 px-4 py-2.5 !text-slate-800 transition"><span className="flex min-w-0 items-center gap-2 !text-slate-800"><span className="whitespace-nowrap leading-5">{item}</span><LinkTypeIcon className="h-3 w-3 shrink-0 text-slate-400" aria-label={isExternalTarget(target) ? "يفتح في متصفح خارجي" : "يفتح داخل البرنامج"} /></span><Icon className="h-3.5 w-3.5 shrink-0 text-[#216596]" /></button>;
                  })}
                </div> : null}
              </div>
            ))}
          </nav>
          <div className="order-first ms-2 hidden h-9 items-center gap-1 sm:flex" aria-label="MPos quick actions">
            <button type="button" onClick={() => navigate("/masdar-pos")} className="grid h-8 w-9 place-items-center rounded-full border border-white/40 bg-[#e6f0ef] text-[#43876c] shadow-sm transition hover:scale-105" aria-label="واجهة MPos"><Gauge className="h-5 w-5" strokeWidth={2.2} /></button>
            <button type="button" onClick={() => navigate("/masdar-pos/sales")} className="grid h-8 w-9 place-items-center rounded-full border border-white/25 bg-[#ed8f78] text-white shadow-sm transition hover:scale-105" aria-label="سجل المبيعات"><ReceiptText className="h-5 w-5" strokeWidth={2.2} /></button>
            <button type="button" onClick={() => navigate("/masdar-pos/sale")} className="grid h-8 w-9 place-items-center rounded-sm border border-white/30 bg-[#d7efbf] text-[#1c2632] shadow-sm transition hover:scale-105" aria-label="شاشة البيع"><ClipboardList className="h-5 w-5" strokeWidth={2.1} /></button>
            <button type="button" onClick={() => navigate("/masdar-pos")} className="grid h-8 w-9 place-items-center rounded-md bg-white/10 text-white transition hover:bg-white/20" aria-label="قائمة MPos"><MenuIcon className="h-5 w-5" strokeWidth={2.4} /></button>
          </div>
          <span className="hidden min-w-0 flex-1 truncate text-white/75 sm:inline">
            {isDownloaded ? `تم تنزيل الإصدار ${newVersion}، بانتظار موافقتك لإعادة التشغيل` : isStartingDownload ? "جارٍ تجهيز تنزيل التحديث…" : isDownloading ? `جارٍ تنزيل الإصدار ${newVersion}… ${update?.percent ?? 0}%` : status === "error" ? connectionIssueLabel(update?.connectionIssue) : status === "up-to-date" ? `الإصدار ${currentVersion} هو الأحدث` : status === "install-on-quit" ? "سيتم تطبيق التحديث عند إغلاق البرنامج" : status === "checking" || checking ? `جارٍ التحقق من وجود تحديث… الإصدار الحالي ${currentVersion}` : status === "available" ? `يتوفر الإصدار ${newVersion} بدلاً من ${currentVersion}` : "فحص تحديثات البرنامج"}
          </span>
          {isDownloading && <div className="flex w-36 items-center gap-1.5" aria-label={`نسبة تنزيل التحديث ${update?.percent ?? 0}%`}><div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-white/25"><div className="h-full rounded-full bg-emerald-300 transition-[width] duration-300" style={{ width: `${Math.min(100, Math.max(0, update?.percent ?? 0))}%` }} /></div><span className="text-[10px] text-white">{Math.round(update?.percent ?? 0)}%</span></div>}
          {isDownloaded ? <span className="inline-flex items-center gap-1 rounded-md bg-amber-400/20 px-2 py-1 text-amber-100"><RefreshCw className="h-3.5 w-3.5" /> موافقة مطلوبة</span> : status === "up-to-date" ? <span className="inline-flex items-center gap-1 text-emerald-200"><CheckCircle2 className="h-3.5 w-3.5" /> محدث</span> : <button type="button" className={`ms-auto inline-flex items-center gap-1 rounded-md bg-white/15 px-2 py-1 hover:bg-white/25 ${status === "checking" || checking ? "animate-pulse" : ""}`} onClick={checkNow} disabled={checking}><Download className="h-3.5 w-3.5" /> فحص التحديث</button>}
          <button type="button" aria-label="إغلاق قائمة الشريط" className="rounded-md p-1 text-white/70 transition hover:bg-white/15 hover:text-white" onClick={() => setOpenMenu(null)}><X className="h-3.5 w-3.5" /></button>
        </div>
      </div>

      {feedback ? <div className="fixed bottom-4 end-4 z-[125] max-w-md animate-in slide-in-from-bottom-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-bold leading-6 text-amber-900 shadow-xl" role="alert"><p>{feedback}</p><p className="mt-1 text-xs font-normal">الخطوات: اضغط رابط الإصدار المناسب، انتظر اكتمال التنزيل، أغلق البرنامج ثم شغّل ملف التثبيت.</p><div className="mt-2 flex flex-wrap gap-2">{manualUpdateLinks.map((link) => <a key={link.version} href={link.url} target="_blank" rel="noreferrer" className="rounded-md bg-[#216596] px-2.5 py-1 text-xs font-bold text-white hover:bg-[#164d75]">تنزيل {link.version}</a>)}<button type="button" className="ms-auto text-amber-700" onClick={() => setFeedback(null)}>×</button></div></div> : null}
      {aboutOpen ? <div className="fixed inset-0 z-[135] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]" role="dialog" aria-modal="true" aria-labelledby="mpos-about-title" dir="rtl"><section className="w-full max-w-[410px] overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-[0_24px_80px_rgba(15,23,42,0.35)]"><div className="flex items-center justify-between border-b border-sky-100 bg-gradient-to-l from-[#164d75] via-[#216596] to-[#42a5cf] px-5 py-3 text-white"><h2 id="mpos-about-title" className="text-base font-black">عن البرنامج</h2><button type="button" onClick={() => setAboutOpen(false)} className="rounded-md p-1 text-white/80 transition hover:bg-white/15 hover:text-white" aria-label="إغلاق"><X className="h-4 w-4" /></button></div><div className="p-6 text-center"><div className="mx-auto grid h-20 w-20 place-items-center overflow-hidden rounded-[24px] bg-gradient-to-br from-[#dff4ff] to-[#e9fff0] shadow-inner ring-1 ring-sky-100">{storeLogoQuery.data?.url ? <img src={storeLogoQuery.data.url} alt="شعار المتجر" className="h-full w-full object-contain p-2" /> : <Gauge className="h-11 w-11 text-[#216596]" strokeWidth={1.7} />}</div><h3 className="mt-4 text-2xl font-black tracking-tight text-[#164d75]">Masdar MPos</h3><p className="mt-1 text-xs font-semibold tracking-[0.2em] text-slate-400">POINT OF SALE</p><div className="mt-6 grid grid-cols-2 gap-3 text-end"><div className="rounded-xl bg-slate-50 p-3"><span className="block text-[11px] text-slate-500">الإصدار الحالي</span><strong className="mt-1 block font-mono text-xl text-[#164d75]">{currentAppVersion}</strong></div><div className="rounded-xl bg-emerald-50 p-3"><span className="block text-[11px] text-emerald-700">آخر تحديث</span><strong className="mt-1 block text-sm text-emerald-800">{lastUpdatedLabel}</strong></div></div><p className="mt-5 text-xs leading-5 text-slate-500">نظام نقطة بيع متصل وآمن لإدارة المبيعات والمدفوعات والمكافآت.</p><button type="button" onClick={() => setAboutOpen(false)} className="mt-5 w-full rounded-xl bg-[#216596] px-4 py-3 text-sm font-black text-white shadow-[0_8px_18px_rgba(33,101,150,0.22)] transition hover:bg-[#164d75]">إغلاق</button></div></section></div> : null}
      {releaseNotice ? <div className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[2px]" role="dialog" aria-modal="true" dir="rtl"><section className="w-full max-w-md overflow-hidden rounded-3xl border border-white/70 bg-white text-slate-900 shadow-[0_24px_80px_rgba(15,23,42,0.35)]"><div className="bg-gradient-to-l from-[#164d75] via-[#216596] to-[#42a5cf] p-5 text-white"><div className="flex items-center gap-3"><span className="grid h-12 w-12 place-items-center rounded-2xl bg-white/20 ring-1 ring-white/30"><Sparkles className="h-6 w-6" /></span><div><p className="text-xs font-bold text-white/75">MASDAR MPOS</p><h2 className="text-xl font-black">ميزات الإصدار {releaseNotice.version}</h2></div></div></div><div className="p-5"><p className="text-sm leading-6 text-slate-500">تم تحديث البرنامج بنجاح. اكتشف التحسينات الجديدة:</p><ul className="mt-4 grid gap-2.5">{releaseNotice.features.map((feature, index) => { const Icon = [Sparkles, Download, CheckCircle2][index % 3]; return <li key={feature} className="flex items-center gap-3 rounded-2xl border border-sky-100 bg-gradient-to-l from-sky-50 to-white px-3 py-3 text-sm font-bold text-slate-700"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-[#216596] shadow-sm ring-1 ring-sky-100"><Icon className="h-4 w-4" /></span><span>{feature}</span></li>; })}</ul><button type="button" onClick={() => { window.localStorage.setItem("mpos-last-seen-release", releaseNotice.version); setReleaseNotice(null); }} className="mt-5 w-full rounded-xl bg-[#216596] px-4 py-3 text-sm font-black text-white shadow-[0_8px_18px_rgba(33,101,150,0.22)] transition hover:bg-[#164d75]">متابعة إلى البرنامج</button></div></section></div> : null}
      {(showDownloadDialog || showProgressDialog || showErrorDialog || showInstallDialog) ? <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/45 p-4" role="dialog" aria-modal="true" dir="rtl">
        <section className="w-full max-w-md rounded-2xl border border-sky-100 bg-white p-5 text-slate-900 shadow-2xl">
          <div className="flex items-start gap-3"><span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${showErrorDialog ? "bg-rose-100 text-rose-700" : showInstallDialog ? "bg-emerald-100 text-emerald-700" : "bg-sky-100 text-[#216596]"}`}>{showErrorDialog ? <X className="h-6 w-6" /> : showInstallDialog ? <CheckCircle2 className="h-6 w-6" /> : <Sparkles className="h-6 w-6" />}</span><div className="min-w-0"><h2 className="text-lg font-black">{showErrorDialog ? "تعذر إكمال تحديث البرنامج" : showProgressDialog ? (isStartingDownload ? "جارٍ تجهيز التنزيل" : "جارٍ تنزيل التحديث") : showDownloadDialog ? "يتوفر تحديث جديد" : "اكتمل تنزيل التحديث"}</h2><p className="mt-1 text-sm leading-6 text-slate-600">{showErrorDialog ? `${connectionIssueLabel(update?.connectionIssue)}. يمكنك إعادة المحاولة أو استخدام التنزيل اليدوي.` : showProgressDialog ? "يمكنك متابعة العمل؛ سيستمر التنزيل في الخلفية. لا تغلق البرنامج حتى يكتمل." : showDownloadDialog ? "راجع رقم الإصدار ثم وافق لبدء التنزيل في الخلفية دون إيقاف عملك." : "سيتم إغلاق البرنامج وإعادة فتحه لتطبيق التحديث. احفظ أي عمل مفتوح قبل المتابعة."}</p></div></div>
          <div className="mt-5 grid grid-cols-2 gap-3"><div className="rounded-xl bg-slate-50 p-3"><span className="block text-xs text-slate-500">الإصدار الحالي</span><strong className="mt-1 block font-mono text-lg text-slate-800">{currentVersion}</strong></div><div className="rounded-xl bg-emerald-50 p-3"><span className="block text-xs text-emerald-700">الإصدار الجديد</span><strong className="mt-1 block font-mono text-lg text-emerald-800">{newVersion}</strong></div></div>
          {showProgressDialog ? <div className="mt-5 rounded-xl border border-sky-100 bg-sky-50 p-3"><div className="flex items-center justify-between text-xs font-bold text-sky-900"><span>{isStartingDownload ? "يتم الاتصال بخادم التحديث…" : `تم تنزيل ${Math.round(update?.percent ?? 0)}%`}</span><span>{Math.round(update?.percent ?? 0)}%</span></div><div className="mt-2 h-2 overflow-hidden rounded-full bg-white"><div className="h-full rounded-full bg-[#216596] transition-[width] duration-300" style={{ width: `${Math.min(100, Math.max(0, update?.percent ?? 0))}%` }} /></div>{isDownloading && <p className="mt-2 text-[11px] text-sky-800">{formatBytes(update?.transferred)} من {formatBytes(update?.total)}{update?.bytesPerSecond ? ` • ${formatBytes(update.bytesPerSecond)}/ث` : ""}</p>}</div> : null}
          {showErrorDialog ? <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs leading-5 text-rose-900"><p className="font-bold">{connectionIssueLabel(update?.connectionIssue)}</p><p className="mt-1">{update?.phase === "download" ? "فشل تنزيل ملفات التحديث بعد بدء العملية." : "فشل الاتصال أو التحقق من قناة التحديث."}</p>{update?.fallbackAttempted && <p className="mt-1 font-semibold">تمت تجربة قناة التحديث الاحتياطية أيضاً.</p>}</div> : null}
          <div className="mt-5 flex flex-wrap justify-end gap-2">{!showProgressDialog && <button type="button" onClick={() => snoozeUpdate(60 * 60 * 1000)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50">تأجيل ساعة</button>}{showErrorDialog ? <><button type="button" onClick={() => { setSnoozedUntil(0); setUpdate(null); checkNow(); }} className="inline-flex items-center gap-2 rounded-lg bg-[#216596] px-4 py-2 text-sm font-bold text-white hover:bg-[#164d75]"><RefreshCw className="h-4 w-4" /> إعادة المحاولة</button>{manualUpdateLinks.slice(0, 1).map(link => <a key={link.version} href={link.url} target="_blank" rel="noreferrer" className="rounded-lg border border-sky-200 px-3 py-2 text-xs font-bold text-[#216596]">تنزيل يدوي {link.version}</a>)}</> : showInstallDialog ? <><button type="button" onClick={installOnQuit} className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-sm font-bold text-amber-800 hover:bg-amber-100">عند إغلاق البرنامج</button><button type="button" onClick={() => { setInstallConfirmed(true); void desktopApi.installUpdate(); }} className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2 text-sm font-bold text-white hover:bg-emerald-700"><RefreshCw className="h-4 w-4" /> إغلاق وإعادة التشغيل</button></> : showDownloadDialog ? <button type="button" onClick={approveDownload} disabled={downloadStarting} className="inline-flex items-center gap-2 rounded-lg bg-[#216596] px-5 py-2 text-sm font-bold text-white hover:bg-[#164d75] disabled:opacity-60"><Download className="h-4 w-4" />{downloadStarting ? "جارٍ البدء…" : "موافقة وتنزيل"}</button> : null}</div>
        </section>
      </div> : null}
    </>
  );
}

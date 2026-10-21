import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import {
  ArrowLeft,
  Calculator,
  Menu,
  SlidersHorizontal,
} from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { usePageMeta } from "@/hooks/usePageMeta";

type DesktopWindowApi = {
  isDesktop: boolean;
  getWindowMode: () => Promise<{ isFullScreen: boolean; isMaximized: boolean }>;
  toggleFullscreen: () => Promise<{ isFullScreen: boolean; isMaximized: boolean }>;
  onWindowMode: (callback: (mode: { isFullScreen: boolean; isMaximized: boolean }) => void) => () => void;
};

function getDesktopWindowApi() {
  return (window as Window & { masdarDesktop?: DesktopWindowApi }).masdarDesktop;
}

/**
 * بوابة masdarPos: نقطة دخول مهيأة للجوال لعمليات نقطة البيع.
 * صُممت كبوابة مستقلة حتى يكون لها مسار وmanifest وشاشة بداية خاصة عند تثبيتها.
 */
export default function MasdarPosPortal() {
  const { t, dir } = useLanguage();
  const { isAuthenticated, loading, admin, logout } = useAdminAuth();
  const [, navigate] = useLocation();
  const isDesktopApp = Boolean((window as Window & { masdarDesktop?: { isDesktop?: boolean } }).masdarDesktop?.isDesktop);
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeSlide, setActiveSlide] = useState(0);
  const [desktopFullScreen, setDesktopFullScreen] = useState(false);
  const [displaySettingsOpen, setDisplaySettingsOpen] = useState(false);
  const [updateHistoryOpen, setUpdateHistoryOpen] = useState(false);
  const [updateHistorySearch, setUpdateHistorySearch] = useState("");
  const [updateHistoryFilter, setUpdateHistoryFilter] = useState<"all" | "recent" | "major">("all");
  const [uiScale, setUiScale] = useState(() => {
    if (typeof window === "undefined") return 1;
    const stored = Number(window.localStorage.getItem("mpos-ui-scale"));
    const isDesktopApp = Boolean((window as Window & { masdarDesktop?: { isDesktop?: boolean } }).masdarDesktop?.isDesktop);
    return Number.isFinite(stored) && stored >= 0.9 && stored <= 1.2 ? stored : isDesktopApp ? 1.1 : 1;
  });
  const [uiDensity, setUiDensity] = useState<"compact" | "standard" | "comfortable">(() => {
    const stored = window.localStorage.getItem("mpos-ui-density");
    return stored === "compact" || stored === "comfortable" ? stored : "standard";
  });
  const [uiFontScale, setUiFontScale] = useState(() => {
    const stored = Number(window.localStorage.getItem("mpos-ui-font-scale"));
    return Number.isFinite(stored) && stored >= 0.85 && stored <= 1.2 ? stored : 1;
  });
  const [isOnline, setIsOnline] = useState(() => typeof navigator === "undefined" ? true : navigator.onLine);
  const hasOfflineSession = typeof window !== "undefined" && window.localStorage.getItem("masdarpos-offline-session") === "1";
  usePageMeta("masdarPosPortal", "metaDescMasdarPos");

  useEffect(() => {
    const goOffline = () => setIsOnline(false);
    const goOnline = () => setIsOnline(true);
    window.addEventListener("offline", goOffline);
    window.addEventListener("online", goOnline);
    return () => {
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("online", goOnline);
    };
  }, []);

  useEffect(() => {
    if (!isOnline && hasOfflineSession) navigate("/masdar-pos/sale");
    else if (!loading && !isAuthenticated) navigate("/masdar-pos/login");
  }, [hasOfflineSession, isAuthenticated, isOnline, loading, navigate]);

  useEffect(() => {
    const slideTimer = window.setInterval(() => setActiveSlide((current) => (current + 1) % 3), 4200);
    return () => window.clearInterval(slideTimer);
  }, []);

  useEffect(() => {
    const api = getDesktopWindowApi();
    if (!api?.isDesktop) return;
    void api.getWindowMode().then((mode) => setDesktopFullScreen(mode.isFullScreen));
    return api.onWindowMode((mode) => setDesktopFullScreen(mode.isFullScreen));
  }, []);

  if ((loading && !hasOfflineSession) || (!isAuthenticated && !(hasOfflineSession && !isOnline))) {
    return <div className="min-h-[100dvh] bg-[#f4f8fb]" dir={dir} />;
  }

  // يجب المرور عبر cash-drawer حتى تُحسم المحطة والوردية المفتوحة قبل شاشة البيع.
  // فتح register مباشرةً يفقد terminalId ويؤدي إلى رسالة "لا توجد وردية مفتوحة".
  const goToRegister = () => navigate("/masdar-pos/cash-drawer");
  const slides = [
    { badge: t("posPortalUpdates"), title: "SMART LIFE", tone: "from-[#267dac] via-[#3195ca] to-[#61bdd6]" },
    { badge: "MPos", title: dir === "rtl" ? "تشغيل أسرع" : "FASTER FLOW", tone: "from-[#15598d] via-[#267dac] to-[#399ec5]" },
    { badge: t("posPortalSlides"), title: dir === "rtl" ? "كل شيء جاهز" : "READY TO SELL", tone: "from-[#247ba8] via-[#2e9abb] to-[#e6a52d]" },
  ];
  const handleLogout = async () => {
    await logout();
    setMenuOpen(false);
    navigate("/masdar-pos/login");
  };
  const handleFullScreen = async () => {
    const desktopApi = getDesktopWindowApi();
    if (desktopApi?.isDesktop) {
      const mode = await desktopApi.toggleFullscreen();
      setDesktopFullScreen(mode.isFullScreen);
      setMenuOpen(false);
      return;
    }
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.();
    } else {
      void document.exitFullscreen?.();
    }
    setMenuOpen(false);
  };
  const updateUiScale = (value: number) => {
    const next = Math.min(1.2, Math.max(0.9, value));
    setUiScale(next);
    window.localStorage.setItem("mpos-ui-scale", String(next));
    window.dispatchEvent(new CustomEvent("mpos-display-scale", { detail: next }));
  };
  const updateUiDensity = (value: "compact" | "standard" | "comfortable") => {
    setUiDensity(value);
    window.localStorage.setItem("mpos-ui-density", value);
    window.dispatchEvent(new CustomEvent("mpos-display-density", { detail: value }));
  };
  const updateUiFontScale = (value: number) => {
    const next = Math.min(1.2, Math.max(0.85, value));
    setUiFontScale(next);
    window.localStorage.setItem("mpos-ui-font-scale", String(next));
    window.dispatchEvent(new CustomEvent("mpos-display-font-scale", { detail: next }));
  };
  const menuItems = [
    { label: t("posMenuDashboard"), action: () => navigate("/dashboard") },
    { label: t("posMenuRegister"), action: goToRegister },
    { label: t("posMenuProducts"), action: () => navigate("/store") },
    { label: t("posMenuReimportAll"), unavailable: true },
    { label: t("posMenuReimportRecent"), unavailable: true },
    { label: t("posMenuSales"), action: () => navigate("/masdar-pos/sales") },
    { label: t("posMenuReturns"), unavailable: true },
    { label: t("posMenuRegisterReports"), action: () => navigate("/point-of-sale/sales") },
    { label: t("posMenuCustomers"), action: () => navigate("/customers") },
    { label: t("posMenuSystemInterface"), action: () => navigate("/dashboard") },
    { label: desktopFullScreen ? t("posMenuWindowed") : t("posMenuFullScreen"), action: () => void handleFullScreen() },
    { label: t("posMenuDisplaySettings"), action: () => setDisplaySettingsOpen(true) },
    { label: t("posMenuUpdateHistory"), action: () => setUpdateHistoryOpen(true) },
    { label: t("posMenuSettings"), action: () => navigate("/settings") },
    { label: t("posMenuRefreshSettings"), action: () => window.location.reload() },
    { label: t("posMenuImportTemplates"), unavailable: true },
    { label: t("posMenuSyncAll"), action: () => navigate("/masdar-pos/sync-errors") },
    { label: t("posMenuLogout"), action: handleLogout },
  ];
  const releases = [
    { version: "1.0.9", date: "2026-10-21", publishedAt: "الإصدار الحالي", type: "recent", status: "جاهز للتثبيت", features: dir === "rtl" ? ["إصلاح توافق نافذة عن البرنامج مع النسخ القديمة", "تنبيه مرئي داخل البرنامج عند توفر تحديث جديد", "اختبار آلي لواجهة preload بين الإصدارات"] : ["Fixed About dialog compatibility with older versions", "Visible in-app notification when updates are available", "Automated preload compatibility test across versions"] },
    { version: "1.0.8", date: "2026-10-21", publishedAt: "2026-10-21 15:30", type: "recent", status: "مرفوع بنجاح", features: dir === "rtl" ? ["إضافة شعار المتجر إلى نافذة عن البرنامج", "عرض رقم الإصدار وتاريخ التحديث تلقائياً", "تحسين شاشة الدفع على شاشات الكمبيوتر"] : ["Added store logo to the About dialog", "Dynamic app version and update date", "Improved payment screen on desktop displays"] },
    { version: "1.0.5", date: "2026-10-21", publishedAt: "قيد الإصدار", type: "recent", status: "قيد الإصدار", features: dir === "rtl" ? ["إزالة شريط الأيقونات الكبير من شاشة البيع", "زر التحقق اليدوي من التحديثات", "شريط تقدم واضح ونافذة ميزات بعد التحديث"] : ["Removed the large sale icon bar", "Manual update check button", "Visible download progress and post-update feature dialog"] },
    { version: "1.0.3", date: "2026-10-21", publishedAt: "2026-10-21 16:42", type: "recent", status: "مرفوع بنجاح", features: dir === "rtl" ? ["تصغير الشريط العلوي إلى ارتفاع مريح", "نقل أيقونات واجهة MPos إلى داخل الشريط العلوي", "منع اختفاء الأيقونات ومحتوى شاشة البيع أسفل الشريط", "تحسين توافق الشريط مع شاشات 2K و4K"] : ["Reduced top bar height for a compact layout", "Moved MPos quick actions inside the top bar", "Prevented icons and sale content from hiding under the bar", "Improved compatibility with 2K and 4K displays"] },
    { version: "1.0.2", date: "2026-10-21", publishedAt: "2026-10-21 13:23", type: "recent", status: "مرفوع بنجاح", features: dir === "rtl" ? ["شريط علوي ثابت بأقسام منسدلة", "إضافة سجل نشر وتفاصيل الإصدارات", "تحسين ألوان وتوزيع شاشة البيع"] : ["Fixed top bar with dropdown sections", "Deployment history and release details", "Improved sale screen colors and layout"] },
    { version: "1.0.1", date: "2026-10-21", publishedAt: "2026-10-21 16:01", type: "recent", status: "مرفوع بنجاح", features: dir === "rtl" ? ["بحث وتصفية سجل التحديثات", "رقم إصدار متسلسل وقناة تحديث داخل EXE", "إزالة شريط القوائم الأصلي وتحسين شاشة الدفع"] : ["Searchable and filterable update history", "Sequential app version and in-app update channel", "Removed native menu bar and improved payment screen"] },
    { version: "1.0.0", date: "2026-10-21", publishedAt: "2026-10-21 14:26", type: "major", status: "مرفوع بنجاح", features: dir === "rtl" ? ["تحديث داخل البرنامج مع موافقة قبل التنزيل وإعادة التشغيل", "شريط تقدم لتنزيل التحديثات", "اختصار F11 ومقياس عرض لشاشة البيع"] : ["In-app updates with download and restart confirmation", "Download progress bar", "F11 shortcut and sale screen scaling"] },
    { version: "0.9.0", date: "2026-10-20", publishedAt: "2026-10-20 22:10", type: "major", status: "مرفوع بنجاح", features: dir === "rtl" ? ["تحسين دعم الشاشات العريضة و2K و4K", "حفظ حجم وموقع نافذة البرنامج", "تحسين توزيع جدول الأصناف وأزرار الدفع"] : ["Improved wide, 2K and 4K display support", "Saved window size and position", "Improved product table and payment actions"] },
  ];
  const visibleReleases = releases.filter((release) => {
    const query = updateHistorySearch.trim().toLowerCase();
    const matchesQuery = !query || release.version.includes(query) || release.features.some((feature) => feature.toLowerCase().includes(query));
    const matchesFilter = updateHistoryFilter === "all" || release.type === updateHistoryFilter;
    return matchesQuery && matchesFilter;
  });

  return (
    <div className={`${isDesktopApp ? "pt-9" : ""} min-h-[100dvh] bg-white text-slate-800`} dir={dir}>
      <div className="mx-auto flex min-h-[100dvh] w-full max-w-[520px] flex-col overflow-hidden bg-white shadow-[0_0_42px_rgba(15,23,42,0.14)] md:max-w-none md:shadow-none">
        <header className="flex h-[82px] shrink-0 flex-row-reverse items-center justify-between border-b border-sky-800/20 bg-gradient-to-l from-[#164d75] via-[#216596] to-[#348dcc] px-4 shadow-[0_4px_14px_rgba(11,77,120,0.18)]">
          <button
            type="button"
            onClick={() => navigate("/masdar-pos/cash-drawer")}
            className="flex items-center gap-2.5 rounded-lg text-white transition-transform duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            aria-label={t("posCashDrawerOpen")}
          >
            <img
              src="/manus-storage/mpos-logo_95975785.png"
              alt="MPos"
              className="h-12 w-12 rounded-xl object-cover shadow-[0_5px_14px_rgba(0,0,0,0.18)] ring-1 ring-white/20"
            />
            <div className="leading-tight">
              <span className="block text-sm font-extrabold tracking-tight">MPos</span>
              <span className="block text-[10px] font-semibold tracking-wide text-white/70">POINT OF SALE</span>
            </div>
          </button>
          <button type="button" onClick={() => { if (window.history.length > 1) window.history.back(); else navigate("/dashboard"); }} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-2.5 text-xs font-bold text-white transition hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white" aria-label={dir === "rtl" ? "رجوع" : "Back"}><ArrowLeft className="h-4 w-4" />{dir === "rtl" ? "رجوع" : "Back"}</button>
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            className="inline-flex h-12 w-12 items-center justify-center rounded-lg text-white transition-transform duration-150 hover:bg-white/10 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            aria-label={t("posPortalOpenMenu")}
            aria-expanded={menuOpen}
          >
            <Menu className="h-9 w-9" strokeWidth={2.7} />
          </button>
        </header>
        <section className="flex items-center justify-between gap-2 border-b border-sky-100 bg-gradient-to-r from-slate-50 to-sky-50 px-4 py-2 text-[11px] font-semibold text-[#245b7f]" dir={dir} aria-label={dir === "rtl" ? "حالة البوابة" : "Portal status"}>
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-emerald-500 shadow-[0_0_0_3px_rgba(16,185,129,0.13)]" />{dir === "rtl" ? "النظام جاهز للبيع" : "Ready to sell"}</span>
          <span className="rounded-full bg-white px-2.5 py-1 text-[10px] shadow-sm">{admin?.name || (dir === "rtl" ? "كاشير مصدر" : "Masdar cashier")}</span>
        </section>

        <main className="flex flex-1 flex-col">
          <section className="relative min-h-[150px] overflow-hidden bg-[#f3f4f4]" aria-label={t("posPortalSlides")}>
            <div className="flex h-full transition-transform duration-500 [transition-timing-function:cubic-bezier(0.23,1,0.32,1)]" style={{ transform: `translateX(${dir === "rtl" ? activeSlide * 100 : activeSlide * -100}%)` }}>
              {slides.map((slide) => (
                <div key={slide.title} className={`relative flex min-w-full flex-col justify-center overflow-hidden bg-gradient-to-br ${slide.tone} px-7 py-7 text-white`}>
                  <span className="absolute -end-9 -top-11 h-40 w-40 rounded-full border-[18px] border-white/10" />
                  <span className="relative mb-1 text-xs font-bold tracking-[0.16em] text-white/75">{slide.badge}</span>
                  <p className="relative text-2xl font-light tracking-[0.08em]">{slide.title}</p>
                </div>
              ))}
            </div>
            <div className="absolute inset-x-0 bottom-3 flex justify-center gap-1.5">
              {slides.map((slide, index) => <button key={slide.title} type="button" onClick={() => setActiveSlide(index)} className={`h-2.5 rounded-full transition-all ${activeSlide === index ? "w-6 bg-white" : "w-2.5 bg-white/55"}`} aria-label={`${t("posPortalSlides")} ${index + 1}`} />)}
            </div>
          </section>

          <section className="min-h-[30vh] flex-1 bg-white" aria-label={t("posPortalWorkspace")} />

          <button
            type="button"
            onClick={goToRegister}
            className="group relative block w-full overflow-hidden border-y border-slate-100 bg-[#f3f4f4] text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#216596]"
            aria-label={t("posPortalOpenRegister")}
          >
            <div className="absolute inset-0 opacity-70 [background-image:radial-gradient(rgba(15,23,42,0.12)_0.75px,transparent_0.75px)] [background-size:13px_13px]" />
            <div className="relative flex min-h-[234px] flex-row-reverse items-center gap-2 px-7 py-7 sm:min-h-[264px] sm:px-11">
              <div className="relative flex h-36 w-36 shrink-0 items-center justify-center sm:h-40 sm:w-40">
                <span className="absolute inset-2 rounded-full bg-[#efa92b] shadow-[inset_0_0_0_2px_rgba(255,255,255,0.72)]" />
                <span className="absolute inset-0 rounded-full border-[2px] border-white/70" />
                <div className="relative -rotate-[11deg] rounded-xl border-b-8 border-[#2d83aa] bg-[#e7e8e6] p-2 shadow-[0_8px_0_#24759c,0_16px_17px_rgba(15,23,42,0.2)]">
                  <div className="mb-2 flex h-3 items-center gap-1 rounded-t-md bg-[#2b87ad] px-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#56cc60]" />
                    <span className="h-1.5 w-1.5 rounded-full bg-[#f1b330]" />
                    <span className="h-1.5 w-1.5 rounded-full bg-[#df613c]" />
                  </div>
                  <div className="flex h-20 w-28 flex-col items-center justify-center rounded bg-slate-200 shadow-inner sm:h-24 sm:w-32">
                    <Calculator className="h-11 w-11 text-[#d86737]" strokeWidth={1.8} />
                    <span className="mt-1 h-2.5 w-16 rounded-sm bg-[#5bc55f] shadow-[inset_0_-1px_0_rgba(0,0,0,0.18)]" />
                  </div>
                </div>
              </div>

              <div className="min-w-0 flex-1 pt-4">
                <div className="mb-2 flex items-center gap-2">
                  <span className="h-px flex-1 bg-[#2b93be]" />
                  <span className="rounded-full border border-[#2b93be] bg-white/70 px-2.5 py-0.5 text-sm font-extrabold text-[#268bb5] sm:text-lg">
                    {t("posPortalUpdates")}
                  </span>
                </div>
                <p className="whitespace-nowrap text-3xl font-light tracking-[0.08em] text-slate-400 sm:text-4xl">SMART LIFE</p>
                <div className="mt-6 flex items-center gap-1.5 ps-2" aria-label={t("posPortalSlides")}>
                  {[0, 1, 2, 3, 4].map((dot) => (
                    <span
                      key={dot}
                      className={`h-2.5 w-2.5 rounded-full ${dot === 0 ? "bg-[#238fb8]" : dot === 4 ? "bg-[#e5a526]" : "bg-[#65bdd4]"}`}
                    />
                  ))}
                </div>
              </div>
            </div>
          </button>

          <section className="min-h-[12vh] flex-1 bg-white" aria-hidden="true" />
        </main>
      </div>

      {menuOpen ? (
        <div className="fixed inset-0 z-50 mx-auto flex w-full max-w-[520px]" role="dialog" aria-modal="true" aria-label={t("posPortalMenu")}> 
          <button
            type="button"
            aria-label={t("close")}
            onClick={() => setMenuOpen(false)}
            className="absolute inset-0 bg-slate-950/35"
          />
          <aside className="relative ms-auto flex h-full w-[82%] max-w-sm flex-col bg-white shadow-2xl" role="document">
            <div className="h-10 shrink-0 bg-[#2b90c6]" aria-hidden="true" />
            <nav className="flex-1 overflow-y-auto px-4 py-3" aria-label={t("posPortalMenu")}>
              {menuItems.map(({ label, action, unavailable }) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => {
                    if (unavailable) return;
                    action?.();
                    if (label !== t("posMenuLogout")) setMenuOpen(false);
                  }}
                  disabled={unavailable}
                  className={`flex min-h-[58px] w-full items-center justify-center rounded-lg px-4 py-3 text-center text-[17px] font-medium leading-7 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#216596] ${unavailable ? "cursor-not-allowed text-slate-400" : "text-slate-900 hover:bg-sky-50 active:bg-sky-100"}`}
                >
                  <span>{label}</span>
                  {unavailable ? <span className="ms-2 text-xs font-normal text-slate-400">{t("posMenuComingSoon")}</span> : null}
                </button>
              ))}
            </nav>
          </aside>
        </div>
      ) : null}
      {displaySettingsOpen ? (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/40 p-4" role="dialog" aria-modal="true" aria-label={t("posMenuDisplaySettings")}>
          <section className="w-full max-w-md rounded-2xl border border-sky-100 bg-white p-5 text-slate-900 shadow-2xl" dir={dir}>
            <div className="flex items-center gap-3 border-b border-slate-100 pb-4"><span className="grid h-10 w-10 place-items-center rounded-xl bg-sky-100 text-[#216596]"><SlidersHorizontal className="h-5 w-5" /></span><div><h2 className="text-lg font-black">{t("posMenuDisplaySettings")}</h2><p className="text-xs text-slate-500">{dir === "rtl" ? "كبّر أو صغّر عناصر شاشة البيع لتناسب شاشتك." : "Scale sale screen controls to fit your display."}</p></div></div>
            <div className="mt-6 rounded-xl bg-slate-50 p-4">
              <div className="mb-3 flex items-center justify-between text-sm font-bold"><span>{dir === "rtl" ? "مقياس عناصر شاشة البيع" : "Sale screen scale"}</span><span className="rounded-full bg-white px-3 py-1 font-mono text-[#216596]">{Math.round(uiScale * 100)}%</span></div>
              <input type="range" min="0.9" max="1.2" step="0.05" value={uiScale} onChange={(event) => updateUiScale(Number(event.target.value))} className="h-2 w-full accent-[#216596]" aria-label={dir === "rtl" ? "مقياس عناصر شاشة البيع" : "Sale screen scale"} />
              <div className="mt-2 flex justify-between text-[10px] text-slate-500" dir="ltr"><span>90%</span><span>100%</span><span>110%</span><span>120%</span></div>
            </div>
            <div className="mt-4 rounded-xl bg-slate-50 p-4"><div className="mb-2 text-sm font-bold">{dir === "rtl" ? "كثافة عناصر شاشة البيع" : "Sale screen density"}</div><p className="mb-3 text-xs text-slate-500">{dir === "rtl" ? "عاين المسافات وارتفاع الصفوف والأزرار قبل اختيار الوضع." : "Preview spacing, row heights and buttons before choosing."}</p><div className="grid grid-cols-3 gap-2">{(["compact", "standard", "comfortable"] as const).map((density) => { const label = dir === "rtl" ? (density === "compact" ? "مضغوط" : density === "comfortable" ? "مريح" : "قياسي") : density[0].toUpperCase() + density.slice(1); return <button key={density} type="button" onClick={() => updateUiDensity(density)} className={`rounded-lg border p-2 text-xs font-bold transition ${uiDensity === density ? "border-[#216596] bg-[#216596] text-white shadow-sm" : "border-slate-200 bg-white text-slate-600 hover:border-[#216596] hover:bg-sky-50"}`}><span className={`mb-2 block rounded-md bg-[#348dcc] text-white ${density === "compact" ? "h-2" : density === "comfortable" ? "h-5" : "h-3"}`} /><span>{label}</span><span className={`mt-1 block space-y-0.5 ${density === "compact" ? "opacity-70" : ""}`}><i className="block h-1 rounded bg-slate-300" /><i className="block h-1 rounded bg-slate-200" /></span></button>; })}</div></div>
            <div className="mt-4 rounded-xl bg-slate-50 p-4"><div className="mb-2 flex items-center justify-between text-sm font-bold"><span>{dir === "rtl" ? "حجم خط جدول الأصناف" : "Item table font size"}</span><span className="rounded-full bg-white px-2.5 py-1 font-mono text-[#216596]">{Math.round(uiFontScale * 100)}%</span></div><input type="range" min="0.85" max="1.2" step="0.05" value={uiFontScale} onChange={(event) => updateUiFontScale(Number(event.target.value))} className="h-2 w-full accent-[#216596]" aria-label={dir === "rtl" ? "حجم خط جدول الأصناف" : "Item table font size"} /><div className="mt-2 flex justify-between text-[10px] text-slate-500" dir="ltr"><span>85%</span><span>100%</span><span>120%</span></div></div>
            <div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => updateUiScale(1)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50">{dir === "rtl" ? "إعادة الافتراضي" : "Reset"}</button><button type="button" onClick={() => setDisplaySettingsOpen(false)} className="rounded-lg bg-[#216596] px-5 py-2 text-sm font-bold text-white hover:bg-[#164d75]">{t("close")}</button></div>
          </section>
        </div>
      ) : null}
      {updateHistoryOpen ? (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/40 p-4" role="dialog" aria-modal="true" aria-label={t("posMenuUpdateHistory")}>
          <section className="w-full max-w-lg rounded-2xl border border-sky-100 bg-white p-5 text-slate-900 shadow-2xl" dir={dir}>
            <div className="flex items-center justify-between border-b border-slate-100 pb-4"><div><h2 className="text-lg font-black">{t("posMenuUpdateHistory")}</h2><p className="mt-1 text-xs text-slate-500">{dir === "rtl" ? "سجل الميزات والتحسينات التي أضيفت إلى برنامج MPos." : "Features and improvements added to MPos releases."}</p></div><span className="rounded-full bg-sky-100 px-3 py-1 text-xs font-bold text-[#216596]">MPos</span></div>
            <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_auto]"><input value={updateHistorySearch} onChange={(event) => setUpdateHistorySearch(event.target.value)} placeholder={dir === "rtl" ? "ابحث برقم الإصدار أو الميزة…" : "Search version or feature…"} className="h-10 rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-[#216596] focus:ring-2 focus:ring-sky-100" aria-label={dir === "rtl" ? "بحث سجل التحديثات" : "Search update history"} /><select value={updateHistoryFilter} onChange={(event) => setUpdateHistoryFilter(event.target.value as "all" | "recent" | "major")} className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-[#216596]" aria-label={dir === "rtl" ? "تصفية سجل التحديثات" : "Filter update history"}><option value="all">{dir === "rtl" ? "كل الإصدارات" : "All releases"}</option><option value="recent">{dir === "rtl" ? "حديثة" : "Recent"}</option><option value="major">{dir === "rtl" ? "رئيسية" : "Major"}</option></select></div>
            <div className="mt-3 max-h-[45vh] space-y-3 overflow-y-auto">{visibleReleases.length ? visibleReleases.map((release) => <article key={release.version} className="rounded-xl border border-slate-100 bg-slate-50 p-3"><div className="flex items-center justify-between"><strong className="font-mono text-[#216596]">v{release.version}</strong><time className="text-xs text-slate-500">{release.date}</time></div><div className="mt-2 flex items-center justify-between text-[11px] text-slate-500"><span>{dir === "rtl" ? "وقت النشر:" : "Published:"} {release.publishedAt}</span><span className="rounded-full bg-emerald-100 px-2 py-0.5 font-bold text-emerald-700">{release.status}</span></div><ul className="mt-2 list-disc space-y-1 ps-5 text-sm text-slate-700">{release.features.map((feature) => <li key={feature}>{feature}</li>)}</ul><button type="button" onClick={() => window.dispatchEvent(new CustomEvent("mpos-show-release-features", { detail: { version: release.version, features: release.features } }))} className="mt-3 inline-flex items-center rounded-lg border border-[#216596] px-3 py-1.5 text-xs font-bold text-[#216596] transition hover:bg-sky-100">{dir === "rtl" ? "إعادة عرض الميزات" : "Show features again"}</button></article>) : <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">{dir === "rtl" ? "لا توجد إصدارات مطابقة للبحث." : "No matching releases."}</div>}</div>
            <div className="mt-5 flex flex-wrap justify-end gap-2"><button type="button" onClick={() => window.dispatchEvent(new Event("mpos-check-updates"))} className="rounded-lg border border-[#216596] px-5 py-2 text-sm font-bold text-[#216596] hover:bg-sky-50">{dir === "rtl" ? "التحقق من التحديثات" : "Check for updates"}</button><button type="button" onClick={() => setUpdateHistoryOpen(false)} className="rounded-lg bg-[#216596] px-5 py-2 text-sm font-bold text-white hover:bg-[#164d75]">{t("close")}</button></div>
          </section>
        </div>
      ) : null}
    </div>
  );
}

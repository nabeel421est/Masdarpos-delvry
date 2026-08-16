import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import {
  Calculator,
  Menu,
} from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { usePageMeta } from "@/hooks/usePageMeta";
import { trpc } from "@/lib/trpc";

/**
 * بوابة masdarPos: نقطة دخول مهيأة للجوال لعمليات نقطة البيع.
 * صُممت كبوابة مستقلة حتى يكون لها مسار وmanifest وشاشة بداية خاصة عند تثبيتها.
 */
export default function MasdarPosPortal() {
  const { t, dir } = useLanguage();
  const { isAuthenticated, loading, admin, logout } = useAdminAuth();
  const { data: branches = [] } = trpc.branches.list.useQuery(undefined, { enabled: isAuthenticated });
  const [, navigate] = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  usePageMeta("masdarPosPortal", "metaDescMasdarPos");

  useEffect(() => {
    if (!loading && !isAuthenticated) navigate("/masdar-pos/login");
  }, [isAuthenticated, loading, navigate]);

  if (loading || !isAuthenticated) {
    return <div className="min-h-[100dvh] bg-[#f4f8fb]" dir={dir} />;
  }

  const goToRegister = () => navigate("/masdar-pos/register");
  const cashierBranchId = (admin as { posCashierBranchId?: number | null } | null)?.posCashierBranchId;
  const cashierBranchName = cashierBranchId ? branches.find((branch) => branch.id === cashierBranchId)?.name : null;
  const handleLogout = async () => {
    await logout();
    setMenuOpen(false);
    navigate("/masdar-pos/login");
  };
  const handleFullScreen = () => {
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.();
    } else {
      void document.exitFullscreen?.();
    }
    setMenuOpen(false);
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
    { label: t("posMenuFullScreen"), action: handleFullScreen },
    { label: t("posMenuDisplaySettings"), unavailable: true },
    { label: t("posMenuSettings"), action: () => navigate("/settings") },
    { label: t("posMenuRefreshSettings"), action: () => window.location.reload() },
    { label: t("posMenuImportTemplates"), unavailable: true },
    { label: t("posMenuSyncAll"), action: () => window.location.reload() },
    { label: t("posMenuLogout"), action: handleLogout },
  ];

  return (
    <div className="min-h-[100dvh] bg-white text-slate-800" dir={dir}>
      <div className="mx-auto flex min-h-[100dvh] w-full max-w-[520px] flex-col overflow-hidden bg-white shadow-[0_0_38px_rgba(15,23,42,0.08)]">
        <header className="flex h-[76px] shrink-0 flex-row-reverse items-center justify-between border-b border-sky-800/20 bg-[#216596] px-4 shadow-[0_3px_0_rgba(11,77,120,0.12)]">
          <div className="flex items-center gap-2.5 text-white">
            <img
              src="/manus-storage/mpos-logo_95975785.png"
              alt="MPos"
              className="h-12 w-12 rounded-xl object-cover shadow-[0_5px_14px_rgba(0,0,0,0.18)] ring-1 ring-white/20"
            />
            <div className="leading-tight">
              <span className="block text-sm font-extrabold tracking-tight">MPos</span>
              <span className="block text-[10px] font-semibold tracking-wide text-white/70">POINT OF SALE</span>
            </div>
          </div>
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

        <main className="flex flex-1 flex-col">
          <section className="flex min-h-[43vh] flex-1 flex-col justify-end bg-white px-6 pb-5" aria-label={t("posPortalWorkspace")}>
            <p className="text-xs font-medium text-slate-500">{cashierBranchName ? `${dir === "rtl" ? "نطاق تشغيلك: " : "Your operating scope: "}${cashierBranchName}` : (dir === "rtl" ? "نطاق تشغيلك: محطة مبيعات معيّنة" : "Your operating scope: assigned terminal")}</p>
          </section>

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

          <section className="min-h-[28vh] flex-1 bg-white" aria-hidden="true" />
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
    </div>
  );
}

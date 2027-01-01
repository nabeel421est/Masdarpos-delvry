import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/contexts/LanguageContext";
import { trpc } from "@/lib/trpc";
import { Share, SquarePlus, Smartphone, X } from "lucide-react";

/**
 * شريط دعوة لإضافة النظام إلى الشاشة الرئيسية للهاتف (A2HS)
 * - يظهر أسفل الشاشة على الأجهزة المحمولة فقط
 * - يختفي نهائياً إذا كان التطبيق مثبتاً (وضع standalone) أو بعد حدث appinstalled
 * - على أندرويد/كروم: زر تثبيت مباشر عبر beforeinstallprompt
 * - على iOS: تعليمات (مشاركة ← إضافة إلى الشاشة الرئيسية) لأن النظام لا يدعم التثبيت البرمجي
 * - عند الإغلاق اليدوي يُؤجَّل الظهور لبقية الجلسة فقط، ويعاود الظهور في الزيارة التالية حتى تتم الإضافة
 */

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

// مفاتيح التثبيت/التأجيل تُخصَّص لكل بوابة، لأن كل بوابة الآن تطبيق مستقل
// (manifest ونطاق خاص): تثبيت بوابة العملاء لا يعني تثبيت بوابة الإدارة.
const INSTALLED_KEY_BASE = "a2hs_installed";
const SESSION_DISMISS_KEY_BASE = "a2hs_dismissed_session";

export function portalKeyFromPath(pathname: string): "customer" | "driver" | "admin" | "masdarpos" | "landing" {
  if (pathname === "/customer" || pathname.startsWith("/customer/")) return "customer";
  if (pathname === "/driver" || pathname.startsWith("/driver/")) return "driver";
  if (pathname === "/masdar-pos" || pathname.startsWith("/masdar-pos/")) return "masdarpos";
  if (pathname === "/") return "landing";
  return "admin";
}

export const PORTAL_APP_NAMES: Record<string, string> = {
  customer: "مصدر سوبرماركت",
  driver: "مصدر مناديب",
  admin: "مصدر الادارة",
  masdarpos: "masdarPos",
  landing: "مصدر",
};

function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    // iOS Safari
    (window.navigator as { standalone?: boolean }).standalone === true
  );
}

function isMobileDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  const uaMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  // iPadOS 13+ يعرّف نفسه كـ Mac مع لمس متعدد؛ ونعتبر أي شاشة صغيرة (≤ 820px) جهازاً محمولاً
  // ملاحظة: لا نعتمد على maxTouchPoints وحده لأن بعض بيئات سطح المكتب تعيده > 1 بشكل خاطئ
  const smallViewport = window.matchMedia("(max-width: 820px)").matches;
  const ipadAsMac = /Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1;
  return uaMobile || smallViewport || (ipadAsMac && window.matchMedia("(max-width: 1180px)").matches);
}

function isIOS(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  // iPadOS 13+ يعرّف نفسه كـ Mac مع دعم لمس
  return /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
}

export default function AddToHomeScreenBanner() {
  const { t, dir } = useLanguage();
  const [visible, setVisible] = useState(false);
  const [entered, setEntered] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIOSSteps, setShowIOSSteps] = useState(false);
  const [portal] = useState(() =>
    portalKeyFromPath(typeof window !== "undefined" ? window.location.pathname : "/"),
  );
  const installedKey = `${INSTALLED_KEY_BASE}_${portal}`;
  const sessionDismissKey = `${SESSION_DISMISS_KEY_BASE}_${portal}`;
  const [logoScope] = useState<"system" | "driver" | "customer">(() => {
    const p = typeof window !== "undefined" ? window.location.pathname : "/";
    return p.startsWith("/driver") ? "driver" : p.startsWith("/customer") ? "customer" : "system";
  });
  const { data: logoData } = trpc.settings.logo.useQuery({ scope: logoScope }, {
    staleTime: 5 * 60 * 1000,
  });

  useEffect(() => {
    // لا يظهر: على الحاسوب، أو داخل التطبيق المثبت، أو بعد تثبيت سابق، أو أُغلق في هذه الجلسة
    if (!isMobileDevice()) return;
    if (isStandalone()) {
      // فُتح من الشاشة الرئيسية — سجّل أنه مثبت حتى لا يظهر مجدداً في المتصفح لاحقاً
      try {
        localStorage.setItem(installedKey, "1");
      } catch {
        /* ignore */
      }
      return;
    }
    try {
      if (localStorage.getItem(installedKey) === "1") return;
      if (sessionStorage.getItem(sessionDismissKey) === "1") return;
    } catch {
      /* ignore */
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      try {
        localStorage.setItem(installedKey, "1");
      } catch {
        /* ignore */
      }
      setVisible(false);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);

    // إظهار الشريط بعد مهلة قصيرة حتى لا يزاحم تحميل الصفحة
    const timer = setTimeout(() => setVisible(true), 1500);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
      clearTimeout(timer);
    };
  }, [installedKey, sessionDismissKey]);

  // تفعيل حركة الانزلاق بعد التركيب مباشرة (إطاران لضمان تطبيق الحالة الابتدائية أولاً)
  useEffect(() => {
    if (!visible) return;
    const raf = requestAnimationFrame(() => {
      requestAnimationFrame(() => setEntered(true));
    });
    return () => cancelAnimationFrame(raf);
  }, [visible]);

  if (!visible) return null;

  const handleInstall = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        try {
          localStorage.setItem(installedKey, "1");
        } catch {
          /* ignore */
        }
        setVisible(false);
      }
      setDeferredPrompt(null);
      return;
    }
    // iOS أو متصفح بلا beforeinstallprompt: أظهر التعليمات
    setShowIOSSteps((v) => !v);
  };

  const handleDismiss = () => {
    // تأجيل لبقية الجلسة فقط — يعاود الظهور في الزيارة التالية حتى تتم الإضافة
    try {
      sessionStorage.setItem(sessionDismissKey, "1");
    } catch {
      /* ignore */
    }
    setVisible(false);
  };

  const ios = isIOS() || !deferredPrompt;

  return (
    <div
      dir={dir}
      className="fixed bottom-[var(--driver-tabbar,0px)] inset-x-0 z-[60] p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pointer-events-none"
      role="dialog"
      aria-label={t("a2hsTitle")}
    >
      <div
        className="pointer-events-auto max-w-md mx-auto rounded-2xl border border-indigo-200/80 bg-gradient-to-br from-white via-white to-indigo-50/90 backdrop-blur shadow-2xl shadow-indigo-300/40 overflow-hidden motion-safe:transition-all motion-safe:duration-500 motion-safe:[transition-timing-function:cubic-bezier(0.23,1,0.32,1)]"
        style={{
          transform: entered ? "translateY(0)" : "translateY(calc(100% + 1.5rem))",
          opacity: entered ? 1 : 0,
        }}
      >
        {/* شريط علوي متدرج رفيع للمسة جمالية */}
        <div className="h-1 w-full bg-gradient-to-l from-violet-400 via-fuchsia-400 to-indigo-500" />
        <div className="flex items-start gap-3 p-3.5">
          <span className="relative inline-flex items-center justify-center w-11 h-11 rounded-xl bg-gradient-to-br from-violet-400 to-indigo-600 shadow-md shadow-indigo-300/60 shrink-0 overflow-hidden">
            {logoData?.url ? (
              <img src={logoData.url} alt="" className="w-full h-full object-contain bg-white p-1" />
            ) : (
              <Smartphone className="w-5 h-5 text-white" />
            )}
            {/* نبضة لطيفة خلف الأيقونة للفت الانتباه */}
            <span className="absolute inset-0 rounded-xl ring-2 ring-indigo-300/50 motion-safe:animate-pulse pointer-events-none" />
          </span>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-indigo-900">{t("a2hsTitle")}</p>
            <p className="text-xs text-muted-foreground mt-0.5">{t("a2hsDesc")}</p>
            {/* اسم التطبيق كما سيظهر تحت الأيقونة على الشاشة الرئيسية */}
            <p className="text-[11px] font-semibold text-indigo-700 mt-1 truncate">
              {PORTAL_APP_NAMES[portal]}
            </p>
            {showIOSSteps && ios ? (
              <div className="mt-2 rounded-lg bg-indigo-50 border border-indigo-100 p-2.5 space-y-1.5">
                <p className="text-xs text-indigo-800 flex items-center gap-1.5">
                  <span className="inline-flex items-center justify-center w-4.5 h-4.5 rounded-full bg-indigo-500 text-white text-[10px] font-bold shrink-0">1</span>
                  {t("a2hsIosStep1")}
                  <Share className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                </p>
                <p className="text-xs text-indigo-800 flex items-center gap-1.5">
                  <span className="inline-flex items-center justify-center w-4.5 h-4.5 rounded-full bg-indigo-500 text-white text-[10px] font-bold shrink-0">2</span>
                  {t("a2hsIosStep2")}
                  <SquarePlus className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                </p>
              </div>
            ) : null}
            <div className="flex items-center gap-2 mt-2.5">
              <Button
                size="sm"
                className="bg-indigo-500 hover:bg-indigo-600 text-white h-8 px-4"
                onClick={handleInstall}
              >
                {ios ? (showIOSSteps ? t("a2hsHideSteps") : t("a2hsShowSteps")) : t("a2hsInstall")}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-8 px-3 text-muted-foreground"
                onClick={handleDismiss}
              >
                {t("a2hsLater")}
              </Button>
            </div>
          </div>
          <button
            type="button"
            aria-label={t("a2hsLater")}
            onClick={handleDismiss}
            className="p-1 rounded-md text-muted-foreground hover:bg-indigo-50 hover:text-indigo-700 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

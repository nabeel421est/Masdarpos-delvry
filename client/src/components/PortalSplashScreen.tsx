import { useEffect, useState } from "react";
import { Truck, ShoppingBag, Bike, ShieldCheck } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { useLanguage } from "@/contexts/LanguageContext";
import { PORTAL_ICON_URLS } from "@/components/ManifestPortalSync";

/**
 * شاشة تحميل (Splash) مخصصة لكل بوابة تظهر عند فتح التطبيق من الشاشة
 * الرئيسية للهاتف (وضع standalone). تعرض الشعار المخصص المرفوع من
 * الإعدادات إن وُجد، أو أيقونة البوابة الافتراضية، مع اسم البوابة،
 * ثم تتلاشى بانسيابية بعد اكتمال التحميل.
 */

type PortalKey = "customer" | "driver" | "admin" | "landing";

function portalFromPath(path: string): PortalKey {
  if (path.startsWith("/customer")) return "customer";
  if (path.startsWith("/driver")) return "driver";
  if (
    path.startsWith("/admin") ||
    path.startsWith("/dashboard") ||
    path.startsWith("/orders") ||
    path.startsWith("/drivers") ||
    path.startsWith("/customers") ||
    path.startsWith("/reports") ||
    path.startsWith("/settings") ||
    path.startsWith("/supervisor")
  )
    return "admin";
  return "landing";
}

function isStandaloneMode(): boolean {
  if (typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia?.("(display-mode: standalone)")?.matches === true ||
    nav.standalone === true
  );
}

const PORTAL_META: Record<
  PortalKey,
  {
    icon: typeof Truck;
    iconUrl: string | null;
    iconTint: string;
    nameKey:
      | "splashCustomerPortal"
      | "splashDriverPortal"
      | "splashAdminPortal"
      | "splashAppName";
    gradient: string;
  }
> = {
  customer: {
    icon: ShoppingBag,
    iconUrl: PORTAL_ICON_URLS.customer,
    iconTint: "text-violet-600",
    nameKey: "splashCustomerPortal",
    gradient: "from-violet-600 via-purple-600 to-fuchsia-600",
  },
  driver: {
    icon: Bike,
    iconUrl: PORTAL_ICON_URLS.driver,
    iconTint: "text-orange-500",
    nameKey: "splashDriverPortal",
    gradient: "from-amber-500 via-orange-500 to-yellow-400",
  },
  admin: {
    icon: ShieldCheck,
    iconUrl: PORTAL_ICON_URLS.admin,
    iconTint: "text-sky-600",
    nameKey: "splashAdminPortal",
    gradient: "from-blue-800 via-sky-600 to-cyan-400",
  },
  landing: {
    icon: Truck,
    iconUrl: null,
    iconTint: "text-sky-600",
    nameKey: "splashAppName",
    gradient: "from-sky-500 via-cyan-500 to-teal-400",
  },
};

const SPLASH_TOTAL_MS = 1600;
const SPLASH_FADE_MS = 450;

export default function PortalSplashScreen() {
  const { t } = useLanguage();
  // تُعرض فقط عند الفتح كتطبيق مثبّت من الشاشة الرئيسية
  const [show] = useState<boolean>(() => isStandaloneMode());
  const [fading, setFading] = useState(false);
  const [gone, setGone] = useState(false);
  const [logoScope] = useState<"system" | "driver" | "customer">(() => {
    const p = portalFromPath(typeof window !== "undefined" ? window.location.pathname : "/");
    return p === "driver" ? "driver" : p === "customer" ? "customer" : "system";
  });
  const { data: logo } = trpc.settings.logo.useQuery({ scope: logoScope }, {
    enabled: show,
    staleTime: 60_000,
  });

  useEffect(() => {
    if (!show) return;
    const fadeTimer = window.setTimeout(
      () => setFading(true),
      SPLASH_TOTAL_MS - SPLASH_FADE_MS,
    );
    const goneTimer = window.setTimeout(() => setGone(true), SPLASH_TOTAL_MS);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(goneTimer);
    };
  }, [show]);

  if (!show || gone) return null;

  const portal = portalFromPath(window.location.pathname);
  const meta = PORTAL_META[portal];
  const Icon = meta.icon;
  // أولوية العرض: شعار الإعدادات المخصص ← أيقونة البوابة المولّدة ← أيقونة lucide
  const logoUrl = (typeof logo === "string" && logo ? logo : null) ?? meta.iconUrl;

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-gradient-to-br ${meta.gradient} transition-opacity`}
      style={{
        opacity: fading ? 0 : 1,
        transitionDuration: `${SPLASH_FADE_MS}ms`,
        transitionTimingFunction: "cubic-bezier(0.23, 1, 0.32, 1)",
      }}
    >
      <div className="flex flex-col items-center gap-5 animate-in fade-in zoom-in-95 duration-500">
        <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-3xl bg-white/95 shadow-2xl">
          {logoUrl ? (
            <img
              src={logoUrl}
              alt=""
              className="h-full w-full object-contain p-2"
            />
          ) : (
            <Icon className={`h-12 w-12 ${meta.iconTint}`} strokeWidth={1.8} />
          )}
        </div>
        <div className="text-center">
          <p className="text-xl font-bold text-white drop-shadow-sm">
            {t(meta.nameKey)}
          </p>
          {portal !== "landing" && (
            <p className="mt-1 text-sm text-white/85">{t("splashAppName")}</p>
          )}
        </div>
        <div className="mt-2 h-1.5 w-32 overflow-hidden rounded-full bg-white/30">
          <div className="h-full w-1/2 animate-splash-progress rounded-full bg-white" />
        </div>
      </div>
    </div>
  );
}

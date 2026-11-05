import { useEffect, useState } from "react";
import { Truck, ShoppingBag, Bike, ShieldCheck, Calculator } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { useLanguage } from "@/contexts/LanguageContext";
import { PORTAL_ICON_URLS } from "@/components/ManifestPortalSync";

/**
 * شاشة تحميل (Splash) مخصصة لكل بوابة تظهر عند فتح التطبيق من الشاشة
 * الرئيسية للهاتف (وضع standalone). تعرض الشعار المخصص المرفوع من
 * الإعدادات إن وُجد، أو أيقونة البوابة الافتراضية، مع اسم البوابة،
 * ثم تتلاشى بانسيابية بعد اكتمال التحميل.
 */

type PortalKey = "customer" | "driver" | "admin" | "masdarpos" | "landing";

function portalFromPath(path: string): PortalKey {
  if (path.startsWith("/customer")) return "customer";
  if (path.startsWith("/driver")) return "driver";
  if (path.startsWith("/masdar-pos")) return "masdarpos";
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
      | "splashMasdarPosPortal"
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
  masdarpos: {
    icon: Calculator,
    iconUrl: PORTAL_ICON_URLS.masdarpos,
    iconTint: "text-[#216596]",
    nameKey: "splashMasdarPosPortal",
    gradient: "from-[#154c73] via-[#216596] to-[#4ba4c7]",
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

/** يفتّح/يعتّم لون hex — مطابق لمنطق shiftColor في الخادم لتوحيد التدرّج */
function shiftHex(hex: string, amount: number): string {
  const clean = hex.replace("#", "");
  const full =
    clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  if (full.length !== 6) return hex;
  return `#${[0, 2, 4]
    .map((i) => {
      const v = parseInt(full.slice(i, i + 2), 16);
      const mixed = amount >= 0 ? v + (255 - v) * amount : v * (1 + amount);
      return Math.max(0, Math.min(255, Math.round(mixed)))
        .toString(16)
        .padStart(2, "0");
    })
    .join("")}`;
}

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
  // بوابة شاشة البداية القابلة للتخصيص من الإعدادات (صفحة الهبوط غير مشمولة)
  const [splashPortal] = useState<"customer" | "driver" | "admin" | "masdarpos" | null>(() => {
    const p = portalFromPath(typeof window !== "undefined" ? window.location.pathname : "/");
    return p === "landing" ? null : p;
  });
  const { data: splash } = trpc.settings.portalSplash.useQuery(
    { portal: splashPortal ?? "customer" },
    { enabled: show && splashPortal !== null, staleTime: 60_000 },
  );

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
  // أولوية العرض: شعار شاشة البداية المخصص ← شعار الإعدادات العام ← أيقونة البوابة ← أيقونة lucide
  const settingsLogo = typeof logo === "string" && logo ? logo : null;
  const logoUrl = (splash?.logoUrl || null) ?? settingsLogo ?? meta.iconUrl;
  // تدرّج مبني على اللون المخصص إن وُجد، وإلا يبقى تدرّج Tailwind الافتراضي
  const customColor = splash?.custom ? splash.color : null;

  return (
    <div
      aria-hidden="true"
      className={`portal-splash tech-grid fixed inset-0 z-[9999] flex flex-col items-center justify-center transition-opacity ${customColor ? "" : `bg-gradient-to-br ${meta.gradient}`}`}
      style={{
        ...(customColor
          ? {
              backgroundImage: `linear-gradient(135deg, ${shiftHex(customColor, -0.3)} 0%, ${customColor} 55%, ${shiftHex(customColor, 0.25)} 100%)`,
            }
          : {}),
        opacity: fading ? 0 : 1,
        transitionDuration: `${SPLASH_FADE_MS}ms`,
        transitionTimingFunction: "cubic-bezier(0.23, 1, 0.32, 1)",
      }}
    >
      <div className="flex flex-col items-center gap-5 animate-in fade-in zoom-in-95 duration-500">
        <div className="portal-splash-mark flex h-24 w-24 items-center justify-center overflow-hidden rounded-3xl bg-white/95 shadow-2xl">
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

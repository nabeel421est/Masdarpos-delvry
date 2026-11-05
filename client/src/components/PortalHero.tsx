import { ReactNode } from "react";
import { gradientForPortal, glowsForPortal, type PortalKey } from "@shared/sectionGradients";

type PortalHeroProps = {
  /** البوابة التي يظهر فيها الرأس — تحدّد التدرّج اللوني */
  portal: PortalKey;
  /** محتوى الرأس (شعار، عنوان، أزرار) */
  children: ReactNode;
  className?: string;
};

/**
 * رأس بوابة متدرّج موحّد لبوابتي العميل والمندوب.
 * يضبط `--portal-grad` على عنصره الجذري، فتَرِث العناصر الداخلية
 * (أزرار `portal-btn`، تبويبات `portal-tab-active`) تدرّج البوابة نفسه.
 */
export default function PortalHero({ portal, children, className = "" }: PortalHeroProps) {
  return (
    <div
      role="banner"
      className={`portal-hero animate-in fade-in slide-in-from-top-2 duration-500 motion-reduce:animate-none ${className}`}
      style={{ ["--portal-grad" as string]: gradientForPortal(portal) }}
    >
      <div className="relative">{children}</div>
    </div>
  );
}

/**
 * غلاف صفحة البوابة: يضبط متغيّرات التدرّج والهالات مرة واحدة
 * لتستفيد منها كل العناصر الداخلية دون تكرار.
 */
export function PortalSurface({
  portal,
  children,
  className = "",
  dir,
}: {
  portal: PortalKey;
  children: ReactNode;
  className?: string;
  dir?: string;
}) {
  const [glow, glow2] = glowsForPortal(portal);
  return (
    <div
      dir={dir}
      className={`portal-surface portal-surface-modern min-h-screen ${className}`}
      style={{
        ["--portal-grad" as string]: gradientForPortal(portal),
        ["--portal-glow" as string]: glow,
        ["--portal-glow-2" as string]: glow2,
      }}
    >
      {children}
    </div>
  );
}

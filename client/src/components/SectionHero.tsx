import { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

/**
 * مفاتيح تدرّجات الأقسام — تُطابق متغيّرات `--grad-*` في index.css.
 * الهدف: لكل قسم من لوحة الإدارة شخصية لونية ثابتة تظهر في رأس الصفحة
 * وفي أي بطاقة تستخدم `card-accent-top` داخل الرأس نفسه.
 */
export type SectionKey =
  | "brand"
  | "dashboard"
  | "orders"
  | "drivers"
  | "customers"
  | "store"
  | "map"
  | "payments"
  | "supervision"
  | "stats"
  | "archive"
  | "settings"
  | "notify"
  | "whatsapp";

export function sectionGradientVar(section: SectionKey): string {
  return `var(--grad-${section})`;
}

type SectionHeroProps = {
  section: SectionKey;
  icon: LucideIcon;
  title: string;
  subtitle?: string;
  /** إجراءات على يسار الرأس (أزرار، شرائح، مبدّلات) */
  actions?: ReactNode;
  /** محتوى إضافي أسفل العنوان — مثل شرائح إحصائية سريعة */
  children?: ReactNode;
  className?: string;
};

/**
 * رأس قسم متدرّج موحّد لكل صفحات لوحة الإدارة.
 * يضبط المتغيّر `--section-grad` على عنصره الجذري، فتَرِث البطاقات
 * الداخلية التدرّج نفسه تلقائياً عبر أصناف مثل `card-accent-top`.
 */
export default function SectionHero({
  section,
  icon: Icon,
  title,
  subtitle,
  actions,
  children,
  className = "",
}: SectionHeroProps) {
  return (
    <div
      className={`section-hero px-5 py-5 sm:px-6 sm:py-6 ${className}`}
      style={{ ["--section-grad" as string]: sectionGradientVar(section) }}
    >
      <div className="relative flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <span className="section-hero-icon shrink-0">
            <Icon className="h-6 w-6" />
          </span>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold leading-tight truncate">{title}</h1>
            {subtitle && (
              <p className="mt-0.5 text-xs sm:text-sm text-white/85 leading-relaxed">{subtitle}</p>
            )}
          </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
      </div>
      {children && <div className="relative mt-4">{children}</div>}
    </div>
  );
}

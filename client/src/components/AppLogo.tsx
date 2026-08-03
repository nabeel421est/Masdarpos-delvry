import { Truck } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { CSSProperties } from "react";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";

/**
 * شعار النظام المشترك: يعرض الشعار المخصص المرفوع من الإعدادات إن وُجد،
 * وإلا يعرض الأيقونة الافتراضية (شاحنة أو أيقونة مخصصة للبوابة) داخل مربع ملوّن.
 */
export default function AppLogo({
  className,
  imgClassName,
  fallbackIcon: FallbackIcon = Truck,
  fallbackClassName,
  iconClassName,
  fallbackStyle,
  scope = "system",
}: {
  /** أصناف الحاوية عند عرض الشعار المخصص */
  className?: string;
  /** أصناف صورة الشعار المخصص */
  imgClassName?: string;
  /** الأيقونة الافتراضية عند عدم وجود شعار */
  fallbackIcon?: LucideIcon;
  /** أصناف مربع الأيقونة الافتراضية (الخلفية الملونة) */
  fallbackClassName?: string;
  /** أصناف الأيقونة الافتراضية نفسها */
  iconClassName?: string;
  /** أنماط مضمّنة لمربع الأيقونة الافتراضية — تُستخدم لتطبيق تدرّج الهوية */
  fallbackStyle?: CSSProperties;
  /** نطاق الشعار: system (الإدارة/العام) / driver (بوابة المندوب) / customer (بوابة العملاء) */
  scope?: "system" | "driver" | "customer";
}) {
  const { data } = trpc.settings.logo.useQuery({ scope }, {
    staleTime: 5 * 60 * 1000,
  });

  if (data?.url) {
    return (
      <span className={cn("inline-flex items-center justify-center", className)}>
        <img
          src={data.url}
          alt="Logo"
          className={cn("object-contain", imgClassName)}
          draggable={false}
        />
      </span>
    );
  }

  return (
    <span
      style={fallbackStyle}
      className={cn(
        "inline-flex items-center justify-center rounded-3xl bg-sky-500 shadow-lg shadow-sky-200",
        fallbackClassName,
      )}
    >
      <FallbackIcon className={cn("text-white", iconClassName)} />
    </span>
  );
}

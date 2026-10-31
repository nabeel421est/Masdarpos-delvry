import { ReactNode } from "react";
import { RotateCcw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

type DataTableToolbarProps = {
  search: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder: string;
  resultCount: number;
  resultLabel: string;
  totalCount?: number;
  totalLabel?: string;
  hasActiveFilters?: boolean;
  onReset?: () => void;
  children?: ReactNode;
  dir?: "ltr" | "rtl";
};

export function DataTableToolbar({
  search,
  onSearchChange,
  searchPlaceholder,
  resultCount,
  resultLabel,
  totalCount,
  totalLabel,
  hasActiveFilters = false,
  onReset,
  children,
  dir = "rtl",
}: DataTableToolbarProps) {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-3 shadow-sm backdrop-blur-sm">
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <Input
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            dir={dir}
            className="h-10 border-slate-200 bg-slate-50/70 ps-9 transition-colors focus:bg-white"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">{children}</div>
        <div className="flex items-center gap-2 xl:ms-auto">
          <Badge variant="secondary" className="h-8 rounded-lg bg-sky-50 px-3 text-sky-700">
            {resultCount} {resultLabel}
            {typeof totalCount === "number" && totalCount !== resultCount && (
              <span className="ms-1 text-sky-500">/ {totalCount} {totalLabel}</span>
            )}
          </Badge>
          {hasActiveFilters && onReset && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 gap-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              onClick={onReset}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              {dir === "rtl" ? "مسح الفلاتر" : "Clear filters"}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

import { useEffect, useMemo, useState } from "react";
import { Command, Search } from "lucide-react";
import { useLocation } from "wouter";
import { useLanguage } from "@/contexts/LanguageContext";
import { Button } from "@/components/ui/button";
import { ERP_SECTIONS, erpPath } from "@shared/erpSections";

const mainEntries = [
  ["لوحة العمليات", "Operations center", "/dashboard"],
  ["الطلبات", "Orders", "/orders"],
  ["العملاء", "Customers", "/customers"],
  ["المخزون", "Inventory", "/inventory"],
  ["المتجر", "Store", "/store"],
  ["نقطة البيع", "POS", "/masdar-pos"],
  ["المندوبون والخريطة", "Drivers and map", "/map"],
  ["واتساب", "WhatsApp", "/whatsapp"],
  ["التقارير", "Reports", "/stats"],
  ["الإعدادات", "Settings", "/settings"],
] as const;
const entries: ReadonlyArray<readonly [string, string, string]> = [...mainEntries, ...ERP_SECTIONS.map(section => [section.ar, section.en, erpPath(section.key)] as const)];

export function AdminQuickSearch() {
  const { language, dir } = useLanguage();
  const [, navigate] = useLocation();
  const ar = language === "ar";
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    if (!q) return mainEntries;
    return entries.filter(([a, e, path]) => `${a} ${e} ${path}`.toLocaleLowerCase().includes(q));
  }, [query]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen(true);
      }
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const choose = (path: string) => {
    setOpen(false);
    setQuery("");
    navigate(path);
  };

  return (
    <>
      <Button type="button" variant="outline" onClick={() => setOpen(true)} className="hidden h-9 min-w-44 justify-between gap-3 rounded-xl border-slate-200 bg-white/80 px-3 text-xs text-slate-500 shadow-sm sm:flex" aria-label={ar ? "البحث السريع" : "Quick search"}>
        <span className="inline-flex items-center gap-2"><Search className="h-3.5 w-3.5" />{ar ? "ابحث في النظام" : "Search the system"}</span>
        <kbd className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px]">⌘K</kbd>
      </Button>
      {open && (
        <div className="fixed inset-0 z-[100] flex items-start justify-center bg-slate-950/45 p-4 pt-[12vh] backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={ar ? "البحث السريع" : "Quick search"} onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
          <div dir={dir} className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center gap-3 border-b px-4 py-3"><Command className="h-5 w-5 text-sky-600" /><input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder={ar ? "ابحث عن صفحة أو خدمة..." : "Search for a page or service..."} className="min-w-0 flex-1 bg-transparent text-sm outline-none" /></div>
            <div className="max-h-[55vh] overflow-y-auto p-2">
              {filtered.length ? filtered.map(([labelAr, labelEn, path]) => <button key={path} type="button" onClick={() => choose(path)} className="flex w-full items-center justify-between rounded-xl px-3 py-3 text-start text-sm transition-colors hover:bg-sky-50"><span className="font-semibold text-slate-700">{ar ? labelAr : labelEn}</span><span className="text-xs text-slate-400">{path}</span></button>) : <p className="px-3 py-8 text-center text-sm text-slate-500">{ar ? "لا توجد نتائج مطابقة" : "No matching results"}</p>}
            </div>
            <div className="border-t bg-slate-50 px-4 py-2 text-[11px] text-slate-500">{ar ? "استخدم Ctrl + K لفتح البحث في أي وقت" : "Use Ctrl + K to open search anytime"}</div>
          </div>
        </div>
      )}
    </>
  );
}

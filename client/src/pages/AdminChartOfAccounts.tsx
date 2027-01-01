import { trpc } from "@/lib/trpc";
import AdminLayout from "@/components/AdminLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useLanguage } from "@/contexts/LanguageContext";
import { ChevronDown, ChevronLeft, ChevronRight, FileSpreadsheet, FolderTree, Landmark, ListTree, Plus, Printer, Search, Tags } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";

type AccountNode = {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
  children?: AccountNode[];
};

const CHART_OF_ACCOUNTS: AccountNode[] = [
  {
    id: "assets",
    code: "1000",
    nameAr: "الأصول",
    nameEn: "Assets",
    children: [
      { id: "current-assets", code: "1100", nameAr: "الأصول المتداولة", nameEn: "Current assets" },
      { id: "fixed-assets", code: "1200", nameAr: "الأصول الثابتة", nameEn: "Fixed assets" },
    ],
  },
  {
    id: "liabilities-equity",
    code: "2000",
    nameAr: "الخصوم وحقوق الملكية",
    nameEn: "Liabilities & equity",
    children: [
      { id: "current-liabilities", code: "2100", nameAr: "الخصوم المتداولة", nameEn: "Current liabilities" },
      { id: "equity", code: "2200", nameAr: "حقوق الملكية", nameEn: "Equity" },
    ],
  },
  {
    id: "net-purchases",
    code: "3000",
    nameAr: "صافي المشتريات",
    nameEn: "Net purchases",
    children: [
      { id: "purchases", code: "3100", nameAr: "المشتريات", nameEn: "Purchases" },
      { id: "purchase-returns", code: "3200", nameAr: "مردودات المشتريات", nameEn: "Purchase returns" },
    ],
  },
  {
    id: "net-sales",
    code: "4000",
    nameAr: "صافي المبيعات",
    nameEn: "Net sales",
    children: [
      { id: "sales", code: "4100", nameAr: "المبيعات", nameEn: "Sales" },
      { id: "sales-returns", code: "4200", nameAr: "مردودات المبيعات", nameEn: "Sales returns" },
    ],
  },
  {
    id: "expenses",
    code: "5000",
    nameAr: "المصروفات",
    nameEn: "Expenses",
    children: [
      { id: "operations-expenses", code: "5100", nameAr: "مصروفات التشغيل", nameEn: "Operating expenses" },
      { id: "delivery-expenses", code: "5200", nameAr: "مصروفات التوصيل", nameEn: "Delivery expenses" },
    ],
  },
  {
    id: "revenues",
    code: "6000",
    nameAr: "الإيرادات",
    nameEn: "Revenues",
    children: [
      { id: "store-revenue", code: "6100", nameAr: "إيرادات المتجر", nameEn: "Store revenue" },
      { id: "delivery-revenue", code: "6200", nameAr: "إيرادات التوصيل", nameEn: "Delivery revenue" },
    ],
  },
];

function nodeMatches(node: AccountNode, term: string) {
  return [node.code, node.nameAr, node.nameEn].some((value) => value.toLocaleLowerCase().includes(term));
}

export default function AdminChartOfAccounts() {
  const { isAuthenticated, loading } = useAdminAuth();
  const { language, dir, t } = useLanguage();
  const [, navigate] = useLocation();
  const isArabic = language === "ar";
  const [search, setSearch] = useState("");
  const [branch, setBranch] = useState("all");
  const { data: branchList = [] } = trpc.branches.list.useQuery();
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && !isAuthenticated) navigate("/admin");
  }, [isAuthenticated, loading, navigate]);

  const normalizedSearch = search.trim().toLocaleLowerCase();
  const visibleNodes = useMemo(() => {
    if (!normalizedSearch) return CHART_OF_ACCOUNTS;
    return CHART_OF_ACCOUNTS.filter((node) => nodeMatches(node, normalizedSearch) || node.children?.some((child) => nodeMatches(child, normalizedSearch)));
  }, [normalizedSearch]);

  const toggleNode = (id: string) => {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const showActionNotice = (action: "create" | "print" | "export") => {
    const labels = isArabic
      ? { create: "إضافة حساب جديد", print: "طباعة شجرة الحسابات", export: "تصدير شجرة الحسابات" }
      : { create: "Add a new account", print: "Print chart of accounts", export: "Export chart of accounts" };
    toast.info(labels[action]);
  };

  const renderNode = (node: AccountNode, depth = 0) => {
    const hasChildren = Boolean(node.children?.length);
    const isExpanded = expanded.has(node.id) || Boolean(normalizedSearch);
    const highlightedChildren = normalizedSearch
      ? node.children?.filter((child) => nodeMatches(child, normalizedSearch)) ?? []
      : node.children ?? [];
    const name = isArabic ? node.nameAr : node.nameEn;
    const chevron = isArabic ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />;

    return (
      <li key={node.id} className="relative">
        <button
          type="button"
          onClick={() => {
            setSelectedId(node.id);
            if (hasChildren) toggleNode(node.id);
          }}
          aria-expanded={hasChildren ? isExpanded : undefined}
          className={`group flex w-full items-center gap-2 rounded-xl border px-3 py-2.5 text-start transition-all duration-200 ${
            selectedId === node.id
              ? "border-sky-300 bg-sky-50 text-sky-950 shadow-sm"
              : "border-transparent hover:border-sky-100 hover:bg-slate-50"
          }`}
          style={{ marginInlineStart: `${depth * 24}px` }}
        >
          <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-md border ${hasChildren ? "border-sky-200 bg-sky-50 text-sky-700" : "border-slate-200 bg-white text-slate-400"}`}>
            {hasChildren ? (isExpanded ? <ChevronDown className="h-4 w-4" /> : chevron) : <span className="h-1.5 w-1.5 rounded-full bg-slate-300" />}
          </span>
          <span className="flex flex-1 items-center gap-2 min-w-0">
            <FolderTree className={`h-4 w-4 shrink-0 ${hasChildren ? "text-sky-600" : "text-slate-400"}`} />
            <span className="truncate font-semibold text-sm">{name}</span>
          </span>
          <Badge variant="outline" className="border-slate-200 bg-white font-mono text-[11px] text-slate-500" dir="ltr">
            {node.code}
          </Badge>
        </button>
        {hasChildren && isExpanded ? (
          <ul className="relative my-1 space-y-1 border-s border-sky-100 ps-2" aria-label={`${name} ${isArabic ? "الفروع" : "children"}`}>
            {highlightedChildren.map((child) => renderNode(child, depth + 1))}
          </ul>
        ) : null}
      </li>
    );
  };

  if (loading) {
    return <AdminLayout><div className="p-6 text-center text-muted-foreground">{isArabic ? "جارٍ تحميل شجرة الحسابات..." : "Loading chart of accounts..."}</div></AdminLayout>;
  }
  if (!isAuthenticated) return null;

  return (
    <AdminLayout>
      <div className="min-h-full bg-slate-50/70 p-4 sm:p-6" dir={dir}>
        <section className="section-hero relative overflow-hidden p-5 sm:p-6" style={{ ["--section-grad" as string]: "var(--grad-inventory)" }}>
          <div className="absolute -top-10 -start-10 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
          <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="mb-2 flex items-center gap-2 text-sky-100">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-white/15 ring-1 ring-white/20"><Landmark className="h-4 w-4" /></span>
                <span className="text-xs font-semibold tracking-wide">{isArabic ? "النظام المحاسبي" : "Accounting system"}</span>
              </div>
              <h1 className="text-xl font-bold text-white sm:text-2xl">{t("adminAccountingChart")}</h1>
              <p className="mt-1 text-sm text-sky-100">{isArabic ? "إدارة بنية الحسابات وتصنيفها ضمن فروعها الرئيسية." : "Manage the account structure and its main classifications."}</p>
            </div>
            <Badge className="w-fit border border-white/25 bg-white/15 px-3 py-1 text-white hover:bg-white/15">{CHART_OF_ACCOUNTS.length} {isArabic ? "حسابات رئيسية" : "main accounts"}</Badge>
          </div>
        </section>

        <section className="mt-5 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-4 border-b border-slate-100 p-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" onClick={() => navigate("/erp/accounts")} className="bg-sky-600 text-white hover:bg-sky-700">
                <Plus className="me-1.5 h-4 w-4" />{isArabic ? "إضافة حساب" : "Add account"}
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => showActionNotice("print")}>
                <Printer className="me-1.5 h-4 w-4 text-sky-600" />{isArabic ? "طباعة" : "Print"}
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => showActionNotice("export")}>
                <FileSpreadsheet className="me-1.5 h-4 w-4 text-emerald-600" />{isArabic ? "Excel" : "Excel"}
              </Button>
            </div>
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_180px] lg:w-[min(100%,650px)]">
              <div className="space-y-1.5">
                <Label htmlFor="account-search" className="text-xs font-semibold text-slate-600">{isArabic ? "بحث" : "Search"}</Label>
                <div className="relative">
                  <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <Input id="account-search" value={search} onChange={(event) => setSearch(event.target.value)} className="ps-9" placeholder={isArabic ? "رقم الحساب أو اسم الحساب" : "Account number or name"} />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="account-branch" className="text-xs font-semibold text-slate-600">{isArabic ? "الفرع" : "Branch"}</Label>
                <Select value={branch} onValueChange={setBranch}>
                  <SelectTrigger id="account-branch"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{isArabic ? "كل الفروع" : "All branches"}</SelectItem>
                    {branchList.map((item) => <SelectItem key={item.id} value={item.name}>{item.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          <div className="p-4 sm:p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-100 bg-[linear-gradient(120deg,#f0f9ff_0%,#ffffff_75%)] p-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-sky-900"><ListTree className="h-4 w-4 text-sky-600" />{isArabic ? "هيكل الحسابات" : "Account hierarchy"}</div>
              <div className="flex items-center gap-2 text-xs text-slate-500"><Tags className="h-3.5 w-3.5" />{isArabic ? "الفرع:" : "Branch:"} {branch === "all" ? (isArabic ? "كل الفروع" : "All branches") : branch}</div>
            </div>
            {visibleNodes.length ? (
              <ul className="space-y-1.5" aria-label={isArabic ? "شجرة الحسابات" : "Chart of accounts"}>{visibleNodes.map((node) => renderNode(node))}</ul>
            ) : (
              <div className="grid min-h-52 place-items-center rounded-xl border border-dashed border-slate-200 bg-slate-50 text-center">
                <div><Search className="mx-auto mb-2 h-6 w-6 text-slate-300" /><p className="font-semibold text-slate-600">{isArabic ? "لا توجد حسابات مطابقة" : "No matching accounts"}</p><p className="mt-1 text-xs text-slate-400">{isArabic ? "جرّب البحث برقم أو اسم مختلف." : "Try a different account number or name."}</p></div>
              </div>
            )}
          </div>
        </section>
      </div>
    </AdminLayout>
  );
}

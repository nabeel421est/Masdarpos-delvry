import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useParams } from "wouter";
import { AlertCircle, ChevronDown, FileSpreadsheet, FolderOpen, Info, Loader2, Lock, Pencil, Plus, Printer, Save, Search, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import AdminLayout from "@/components/AdminLayout";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useLanguage } from "@/contexts/LanguageContext";
import { trpc } from "@/lib/trpc";
import { APPLIED_SETTINGS, erpPath, getErpSection, SYSTEM_SETTINGS_TABS, type ErpField, type ErpRefValue, type ErpSection } from "@shared/erpSections";

type Data = Record<string, unknown>;
type SavedRecord = { id: number; reference: string; title: string; status: string | null; recordDate: string | null; amount: string | null; data: Data; appliedAt: Date | null };

const PAGE_SIZE = 50;
const SELECT_CLASS = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
/** تاريخ البحرين، مهما كانت منطقة الجهاز. */
const today = () => new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 10);
const name = (item: { ar: string; en: string }, ar: boolean) => (ar ? item.ar : item.en);
const money = (value: number) => value.toLocaleString("en-US", { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const DEFAULT_STATUS = ["pending", "draft"];

function display(field: ErpField, value: unknown, ar: boolean): string {
  if (value === undefined || value === null || value === "") return "—";
  if (field.type === "select") {
    const option = field.options?.find(item => item.value === value);
    return option ? name(option, ar) : String(value);
  }
  if (field.type === "ref") return (value as ErpRefValue).label;
  if (field.type === "bool") return value ? (ar ? "نعم" : "Yes") : (ar ? "لا" : "No");
  if (field.type === "money") return money(Number(value));
  if (field.type === "lines") return String((value as unknown[]).length);
  return String(value);
}

function emptyData(fields: ErpField[]): Data {
  const data: Data = {};
  for (const field of fields) {
    if (field.type === "lines") data[field.key] = [emptyData(field.columns!)];
    else if (!field.required) continue;
    else if (field.type === "date" && ["date", "startDate"].includes(field.key)) data[field.key] = today();
    // المستندات تبدأ معلّقة أو غير معتمدة، فلا يتحرك رصيد أو حساب إلا باختيار صريح.
    else if (field.type === "select") data[field.key] = field.options!.find(option => DEFAULT_STATUS.includes(option.value))?.value ?? field.options![0].value;
  }
  return data;
}

/** زر Escape يغلق القائمة المفتوحة وحدها، لا النافذة وما كُتب فيها. */
export const keepDialogForPicker = (event: KeyboardEvent) => { if (document.querySelector("[data-ref-open]")) event.preventDefault(); };

export function RefPicker({ field, value, onChange, id }: { field: ErpField; value?: ErpRefValue; onChange: (value: ErpRefValue | undefined, option?: { price?: number; cost?: number }) => void; id?: string }) {
  const { language } = useLanguage();
  const ar = language === "ar";
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState("");
  const [search, setSearch] = useState("");
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const timer = setTimeout(() => setSearch(term), 250);
    return () => clearTimeout(timer);
  }, [term]);
  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => { if (!box.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);
  const query = trpc.erp.options.useQuery({ source: field.source!, search }, { enabled: open });
  const linked = field.source!.startsWith("@") ? undefined : getErpSection(field.source!);

  return (
    <div ref={box} data-ref-open={open || undefined} className="min-w-0" onKeyDown={event => { if (event.key === "Escape" && open) { event.stopPropagation(); setOpen(false); } }}>
      <div className="flex gap-1">
        <button id={id} type="button" aria-expanded={open} onClick={() => { setOpen(!open); setTerm(""); setSearch(""); }} className={`${SELECT_CLASS} flex min-w-0 items-center justify-between gap-2 text-start`}>
          <span className={`truncate ${value ? "" : "text-muted-foreground"}`}>{value?.label ?? (ar ? "اختر..." : "Choose...")}</span>
          <ChevronDown className="h-4 w-4 shrink-0 opacity-60" />
        </button>
        {value && !field.required && <Button type="button" variant="ghost" size="icon" className="h-10 w-10 shrink-0" aria-label={ar ? "مسح الاختيار" : "Clear"} onClick={() => onChange(undefined)}><X className="h-4 w-4" /></Button>}
      </div>
      {open && (
        <div className="mt-1 rounded-md border bg-popover p-2 text-popover-foreground shadow-sm">
          <Input autoFocus value={term} onChange={event => setTerm(event.target.value)} placeholder={ar ? "ابحث..." : "Search..."} aria-label={ar ? "بحث" : "Search"} />
          <div className="mt-1 max-h-52 overflow-y-auto">
            {query.isLoading && <p className="p-2 text-sm text-muted-foreground">{ar ? "جارٍ التحميل..." : "Loading..."}</p>}
            {query.error && <p className="p-2 text-sm text-destructive">{query.error.message}</p>}
            {query.data?.map(option => (
              <button key={option.id} type="button" className="flex min-h-10 w-full items-center justify-between gap-3 rounded px-2 py-2 text-start text-sm hover:bg-accent" onClick={() => { onChange({ id: option.id, label: option.label }, option); setOpen(false); }}>
                <span className="min-w-0 break-words">{option.label}</span>
                {option.stock !== undefined && <span className="shrink-0 text-xs text-muted-foreground">{ar ? "الرصيد" : "Stock"}: {option.stock ?? "—"}</span>}
              </button>
            ))}
            {query.data?.length === 0 && <p className="p-2 text-sm text-muted-foreground">{linked ? (ar ? `لا توجد خيارات. أضفها أولاً من قسم «${linked.ar}».` : `Nothing here. Add it first in "${linked.en}".`) : (ar ? "لا توجد نتائج." : "No results.")}</p>}
          </div>
        </div>
      )}
    </div>
  );
}

function FieldInput({ field, value, onChange, id, section }: { field: ErpField; value: unknown; onChange: (value: unknown, option?: { price?: number; cost?: number }) => void; id?: string; section: ErpSection }) {
  const { language } = useLanguage();
  const ar = language === "ar";
  const label = name(field, ar);
  switch (field.type) {
    case "textarea": return <Textarea id={id} aria-label={label} value={String(value ?? "")} onChange={event => onChange(event.target.value)} rows={3} />;
    case "select": return (
      <select id={id} aria-label={label} className={SELECT_CLASS} value={String(value ?? "")} onChange={event => onChange(event.target.value || undefined)}>
        {!field.required && <option value="">{ar ? "بدون" : "None"}</option>}
        {field.options!.map(option => <option key={option.value} value={option.value}>{name(option, ar)}</option>)}
      </select>
    );
    case "bool": return <input id={id} aria-label={label} type="checkbox" className="h-5 w-5" checked={value === true} onChange={event => onChange(event.target.checked)} />;
    case "ref": return <RefPicker id={id} field={field} value={value as ErpRefValue | undefined} onChange={onChange} />;
    case "number":
    case "money": return <Input id={id} aria-label={label} type="number" inputMode="decimal" step="any" dir="ltr" className="text-end" value={value === undefined || value === null ? "" : String(value)} onChange={event => onChange(event.target.value === "" ? undefined : event.target.value)} />;
    case "date": return <Input id={id} aria-label={label} type="date" value={String(value ?? "")} onChange={event => onChange(event.target.value || undefined)} />;
    case "lines": return <LinesEditor field={field} section={section} rows={(value as Data[] | undefined) ?? []} onChange={onChange} />;
    default: return <Input id={id} aria-label={label} value={String(value ?? "")} maxLength={255} onChange={event => onChange(event.target.value)} />;
  }
}

function LinesEditor({ field, rows, onChange, section }: { field: ErpField; rows: Data[]; onChange: (rows: Data[]) => void; section: ErpSection }) {
  const { language } = useLanguage();
  const ar = language === "ar";
  const columns = field.columns!;
  const keys = columns.map(column => column.key);
  const sum = (value: (row: Data) => number) => rows.reduce((total, row) => total + (value(row) || 0), 0);
  const usesCost = Boolean(section.stock) || section.key === "stock-transfers" || section.key.startsWith("purchase");
  const totals: Array<[string, number]> = keys.includes("debit")
    ? [[ar ? "المدين" : "Debit", sum(row => Number(row.debit))], [ar ? "الدائن" : "Credit", sum(row => Number(row.credit))]]
    : keys.includes("price") ? [[ar ? "الإجمالي" : "Total", sum(row => Number(row.qty) * Number(row.price))]]
      : keys.includes("amount") ? [[ar ? "الإجمالي" : "Total", sum(row => Number(row.amount))]] : [];
  const unbalanced = keys.includes("debit") && money(totals[0][1]) !== money(totals[1][1]);

  return (
    <div className="space-y-3">
      {rows.map((row, index) => (
        <div key={index} className="flex items-start gap-2 rounded-lg border bg-muted/30 p-3">
          <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {columns.map(column => (
              <div key={column.key} className={`min-w-0 space-y-1 ${column.key === "product" || column.key === "account" ? "sm:col-span-2" : ""}`}>
                <span className="block text-xs text-muted-foreground">{name(column, ar)}{column.required && " *"}</span>
                <FieldInput section={section} field={column} value={row[column.key]} onChange={(value, option) => onChange(rows.map((current, position) => {
                  if (position !== index) return current;
                  const next = { ...current, [column.key]: value };
                  if (column.key === "product" && option && keys.includes("price")) next.price = usesCost ? option.cost : option.price;
                  return next;
                }))} />
              </div>
            ))}
          </div>
          <Button type="button" variant="ghost" size="icon" className="h-10 w-10 shrink-0 text-destructive" disabled={rows.length === 1} aria-label={ar ? `حذف السطر ${index + 1}` : `Remove line ${index + 1}`} onClick={() => onChange(rows.filter((_, position) => position !== index))}><Trash2 className="h-4 w-4" /></Button>
        </div>
      ))}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button type="button" variant="outline" size="sm" onClick={() => onChange([...rows, emptyData(columns)])}><Plus className="me-1 h-4 w-4" />{ar ? "إضافة سطر" : "Add line"}</Button>
        <div className={`flex flex-wrap gap-4 text-sm font-semibold tabular-nums ${unbalanced ? "text-destructive" : ""}`}>
          {totals.map(([label, total]) => <span key={label}>{label}: <bdi>{money(total)}</bdi></span>)}
          {unbalanced && <span>{ar ? "غير متوازن" : "Not balanced"}</span>}
        </div>
      </div>
    </div>
  );
}

function FieldGrid({ section, data, onChange }: { section: ErpSection; data: Data; onChange: (data: Data) => void }) {
  const { language } = useLanguage();
  const ar = language === "ar";
  return (
    <div className={`grid items-end gap-4 sm:grid-cols-2 ${section.tab && section.key !== "settings-references" ? "lg:grid-cols-3" : ""}`}>
      {section.fields.map(field => (
        <div key={field.key} className={`min-w-0 space-y-1.5 ${field.type === "lines" || field.type === "textarea" ? "sm:col-span-2" : ""}`}>
          {field.type === "lines" ? <h3 className="text-sm font-semibold">{name(field, ar)}{field.required && " *"}</h3> : <Label htmlFor={`erp-${field.key}`} className="flex-wrap leading-5">{name(field, ar)}{field.required && !section.tab && " *"}{APPLIED_SETTINGS.has(`${section.key}.${field.key}`) && <Badge variant="secondary" className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">{ar ? "مطبّق" : "In effect"}</Badge>}</Label>}
          <FieldInput section={section} id={`erp-${field.key}`} field={field} value={data[field.key]} onChange={value => onChange({ ...data, [field.key]: value })} />
        </div>
      ))}
    </div>
  );
}

function Empty({ icon: Icon = FolderOpen, children }: { icon?: typeof FolderOpen; children: ReactNode }) {
  return <div className="flex flex-col items-center gap-3 px-4 py-14 text-center text-sm text-muted-foreground"><Icon className="h-10 w-10 opacity-50" />{children}</div>;
}

function RecordsView({ section }: { section: ErpSection }) {
  const { language } = useLanguage();
  const ar = language === "ar";
  const utils = trpc.useUtils();
  const [term, setTerm] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState<{ record?: SavedRecord; reference: string; data: Data } | null>(null);
  const [deleting, setDeleting] = useState<SavedRecord | null>(null);
  const [confirmPost, setConfirmPost] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => { setSearch(term); setPage(0); }, 300);
    return () => clearTimeout(timer);
  }, [term]);
  const query = trpc.erp.list.useQuery({ section: section.key, search, limit: PAGE_SIZE, offset: page * PAGE_SIZE }, { placeholderData: previous => previous });
  const refresh = () => utils.erp.invalidate();
  const save = trpc.erp.save.useMutation({
    onSuccess: async result => { setEditing(null); toast.success(ar ? `حُفظ السجل ${result.reference}` : `Saved ${result.reference}`); await refresh(); },
    onError: error => toast.error(error.message),
  });
  const remove = trpc.erp.remove.useMutation({
    onSuccess: async () => { toast.success(ar ? "حُذف السجل" : "Record deleted"); await refresh(); },
    onError: error => toast.error(error.message),
  });
  const shown = section.fields.filter(field => !["lines", "textarea"].includes(field.type) && field.key !== "status").slice(0, 5);
  const statusField = section.fields.find(field => field.key === "status");
  const hasAmount = section.amount === "lines" || section.ledger === "journal";
  const rows = (query.data?.rows ?? []) as SavedRecord[];
  const total = query.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const ownReference = section.key !== "accounts";
  const locked = Boolean(editing?.record?.appliedAt);
  const submit = () => editing && save.mutate({ section: section.key, id: editing.record?.id, reference: ownReference && editing.reference.trim() ? editing.reference.trim() : undefined, data: editing.data });
  const open = (record?: SavedRecord) => setEditing({ record, reference: record?.reference ?? "", data: record ? structuredClone(record.data) : emptyData(section.fields) });
  const statusBadge = (record: SavedRecord) => statusField && <Badge variant={["approved", "completed", "active"].includes(record.status ?? "") ? "default" : "secondary"}>{display(statusField, record.status, ar)}</Badge>;
  const actions = (record: SavedRecord) => (
    <div className="flex gap-1">
      <Button variant="ghost" size="icon" className="h-10 w-10" aria-label={`${record.appliedAt ? (ar ? "عرض" : "View") : (ar ? "تعديل" : "Edit")} ${record.reference}`} onClick={() => open(record)}>{record.appliedAt ? <Lock className="h-4 w-4" /> : <Pencil className="h-4 w-4" />}</Button>
      {!record.appliedAt && <Button variant="ghost" size="icon" className="h-10 w-10 text-destructive" aria-label={`${ar ? "حذف" : "Delete"} ${record.reference}`} onClick={() => setDeleting(record)}><Trash2 className="h-4 w-4" /></Button>}
    </div>
  );

  return (
    <div className="rounded-xl border bg-card text-card-foreground shadow-sm">
      <div className="flex flex-wrap items-center gap-3 border-b p-4">
        <Button onClick={() => open()}><Plus className="me-1.5 h-4 w-4" />{ar ? "إضافة" : "Add"}</Button>
        <div className="relative min-w-48 flex-1 sm:max-w-sm"><Search className="pointer-events-none absolute start-3 top-3 h-4 w-4 text-muted-foreground" /><Input className="ps-9" value={term} onChange={event => setTerm(event.target.value)} placeholder={ar ? "بحث بالمرجع أو الاسم..." : "Search reference or name..."} aria-label={ar ? "بحث" : "Search"} /></div>
        <span className="text-sm text-muted-foreground">{ar ? "عدد السجلات" : "Records"}: {total}</span>
      </div>
      {query.isLoading ? <Empty icon={Loader2}>{ar ? "جارٍ التحميل..." : "Loading..."}</Empty>
        : query.error ? <Empty icon={AlertCircle}>{query.error.message}</Empty>
          : rows.length === 0 ? <Empty>{search ? (ar ? "لا توجد نتائج لهذا البحث." : "No results for this search.") : (ar ? "القسم جاهز ولا توجد فيه سجلات بعد. اضغط «إضافة» لإنشاء أول سجل." : "This section is ready and empty. Press Add to create the first record.")}</Empty>
            : <>
              <div className="divide-y md:hidden">
                {rows.map(record => (
                  <div key={record.id} className="flex items-start justify-between gap-2 p-4">
                    <div className="min-w-0 space-y-1 text-sm">
                      <div className="flex flex-wrap items-center gap-2"><strong className="break-words">{record.title || record.reference}</strong>{statusBadge(record)}</div>
                      <p className="text-muted-foreground"><bdi>{record.reference}</bdi>{record.recordDate && <> · <bdi>{record.recordDate}</bdi></>}</p>
                      {record.amount && <p className="font-semibold tabular-nums">{money(Number(record.amount))}</p>}
                    </div>
                    {actions(record)}
                  </div>
                ))}
              </div>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-sm">
                  <thead className="bg-muted/60"><tr>
                    <th className="p-3 text-start font-semibold">{ar ? "المرجع" : "Reference"}</th>
                    {shown.map(field => <th key={field.key} className="p-3 text-start font-semibold">{name(field, ar)}</th>)}
                    {hasAmount && <th className="p-3 text-start font-semibold">{ar ? "الإجمالي" : "Total"}</th>}
                    {statusField && <th className="p-3 text-start font-semibold">{name(statusField, ar)}</th>}
                    <th className="p-3 text-start font-semibold">{ar ? "الإجراءات" : "Actions"}</th>
                  </tr></thead>
                  <tbody>{rows.map(record => (
                    <tr key={record.id} className="border-t hover:bg-muted/30">
                      <td className="whitespace-nowrap p-3 font-medium"><bdi>{record.reference}</bdi></td>
                      {shown.map(field => <td key={field.key} className="max-w-64 truncate p-3"><bdi>{display(field, record.data[field.key], ar)}</bdi></td>)}
                      {hasAmount && <td className="p-3 font-semibold tabular-nums">{record.amount ? money(Number(record.amount)) : "—"}</td>}
                      {statusField && <td className="p-3">{statusBadge(record)}</td>}
                      <td className="p-1.5">{actions(record)}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            </>}
      {pages > 1 && <div className="flex items-center justify-center gap-3 border-t p-3 text-sm">
        <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>{ar ? "السابق" : "Previous"}</Button>
        <bdi>{page + 1} / {pages}</bdi>
        <Button variant="outline" size="sm" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>{ar ? "التالي" : "Next"}</Button>
      </div>}

      <Dialog open={editing !== null} onOpenChange={next => { if (!next && !save.isPending) setEditing(null); }}>
        <DialogContent onEscapeKeyDown={keepDialogForPicker} className="max-h-[92dvh] overflow-y-auto sm:max-w-4xl" onInteractOutside={event => event.preventDefault()}>
          <DialogHeader className="pe-10 text-start sm:text-start">
            <DialogTitle>{editing?.record ? `${name(section, ar)}: ${editing.record.reference}` : `${ar ? "إضافة" : "Add"}: ${name(section, ar)}`}</DialogTitle>
            <DialogDescription>{locked ? (ar ? "مستند مكتمل رُحّل إلى المخزون، للعرض فقط." : "Completed and posted to stock. View only.") : (ar ? "الحقول التي عليها * إلزامية." : "Fields marked * are required.")}</DialogDescription>
          </DialogHeader>
          {editing && (
            <form className="space-y-4" onSubmit={event => {
              event.preventDefault();
              if (section.stock && editing.data.status === "completed") setConfirmPost(true);
              else submit();
            }}>
              <fieldset disabled={locked || save.isPending} className="min-w-0 space-y-4">
                {ownReference && <div className="space-y-1.5 sm:max-w-xs"><Label htmlFor="erp-reference">{ar ? "الرقم المرجعي" : "Reference"}</Label><Input id="erp-reference" maxLength={60} value={editing.reference} placeholder={ar ? "يُنشأ تلقائياً" : "Created automatically"} onChange={event => setEditing({ ...editing, reference: event.target.value })} /></div>}
                <FieldGrid section={section} data={editing.data} onChange={data => setEditing({ ...editing, data })} />
              </fieldset>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setEditing(null)}>{locked ? (ar ? "إغلاق" : "Close") : (ar ? "إلغاء" : "Cancel")}</Button>
                {!locked && <Button type="submit" disabled={save.isPending}>{save.isPending ? <Loader2 className="me-1.5 h-4 w-4 animate-spin" /> : <Save className="me-1.5 h-4 w-4" />}{ar ? "حفظ" : "Save"}</Button>}
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmPost} onOpenChange={setConfirmPost}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>{ar ? "ترحيل الكميات إلى المخزون؟" : "Post quantities to stock?"}</AlertDialogTitle><AlertDialogDescription>{ar ? "الحالة «عملية مكتملة» تغيّر رصيد الأصناف الآن، وبعدها لا يُعدّل المستند ولا يُحذف." : "The Completed status changes stock now. After that the document can't be edited or deleted."}</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>{ar ? "رجوع" : "Back"}</AlertDialogCancel><AlertDialogAction onClick={submit}>{ar ? "ترحيل وحفظ" : "Post and save"}</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={deleting !== null} onOpenChange={next => { if (!next) setDeleting(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>{ar ? "حذف السجل؟" : "Delete this record?"}</AlertDialogTitle><AlertDialogDescription><bdi>{deleting?.reference}</bdi> {deleting?.title}. {ar ? "لا يمكن التراجع عن الحذف." : "This can't be undone."}</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>{ar ? "إلغاء" : "Cancel"}</AlertDialogCancel><AlertDialogAction className="bg-destructive text-white hover:bg-destructive/90" onClick={() => deleting && remove.mutate({ section: section.key, id: deleting.id })}>{ar ? "حذف" : "Delete"}</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function SettingsView({ section }: { section: ErpSection }) {
  const { language } = useLanguage();
  const ar = language === "ar";
  const utils = trpc.useUtils();
  const query = trpc.erp.settings.useQuery({ section: section.key });
  const [draft, setDraft] = useState<Data | null>(null);
  const save = trpc.erp.saveSettings.useMutation({
    onSuccess: async () => { await utils.erp.settings.invalidate({ section: section.key }); setDraft(null); toast.success(ar ? "حُفظت الإعدادات" : "Settings saved"); },
    onError: error => toast.error(error.message),
  });
  if (query.isLoading) return <Empty icon={Loader2}>{ar ? "جارٍ التحميل..." : "Loading..."}</Empty>;
  if (query.error) return <Empty icon={AlertCircle}>{query.error.message}</Empty>;
  const data = draft ?? { ...emptyData(section.fields), ...query.data };
  return (
    <form className="space-y-5 rounded-xl border bg-card p-4 text-card-foreground shadow-sm sm:p-6" onSubmit={event => { event.preventDefault(); save.mutate({ section: section.key, data }); }}>
      <FieldGrid section={section} data={data} onChange={setDraft} />
      <Button type="submit" disabled={save.isPending}>{save.isPending ? <Loader2 className="me-1.5 h-4 w-4 animate-spin" /> : <Save className="me-1.5 h-4 w-4" />}{ar ? "حفظ الإعدادات" : "Save settings"}</Button>
    </form>
  );
}

function SettingsTabs({ current }: { current: ErpSection }) {
  const { language } = useLanguage();
  const ar = language === "ar";
  const active = useRef<HTMLAnchorElement>(null);
  // الأقواس ضرورية: كروم الحديث يعيد Promise من scrollIntoView، وReact يعدّه دالة تنظيف فتتعطل الصفحة.
  useEffect(() => { void active.current?.scrollIntoView({ block: "nearest", inline: "center" }); }, [current.key]);
  return (
    <>
      <nav aria-label={ar ? "تبويبات إعدادات النظام" : "System settings tabs"} className="flex gap-1 overflow-x-auto lg:flex-wrap rounded-xl border bg-card p-1.5 shadow-sm">
        {SYSTEM_SETTINGS_TABS.map(section => (
          <Link key={section.key} ref={section === current ? active : undefined} href={erpPath(section.key)} aria-current={section === current ? "page" : undefined} className={`flex min-h-10 shrink-0 items-center whitespace-nowrap rounded-lg px-3 text-sm font-semibold ${section === current ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"}`}>{name(section.tab!, ar)}</Link>
        ))}
      </nav>
      <p className="flex items-start gap-2 rounded-lg border border-sky-500/30 bg-sky-500/10 p-3 text-sm leading-6"><Info className="mt-1 h-4 w-4 shrink-0 text-sky-600" /><span>{ar ? "الخيارات التي عليها علامة «مطبّق» تغيّر عمل النظام فوراً. البقية محفوظة كما في Smartlife ولا تغيّر شيئاً بعد." : "Options marked \"In effect\" change the system at once. The rest are saved as in Smartlife and change nothing yet."} {current.key === "settings-general" && <>{ar ? "الضريبة والرقم الضريبي المستخدمان في الفواتير يُضبطان من " : "The tax and tax number on invoices are set in "}<Link href="/taxes" className="font-semibold underline">{ar ? "صفحة الضرائب" : "Taxes"}</Link>.</>}</span></p>
    </>
  );
}

function ReportView({ section }: { section: ErpSection }) {
  const { language } = useLanguage();
  const ar = language === "ar";
  const [from, setFrom] = useState(() => `${today().slice(0, 8)}01`);
  const [to, setTo] = useState(today);
  const ready = section.noRange || (Boolean(from && to) && from <= to);
  const query = trpc.erp.report.useQuery({ section: section.key, from: from || today(), to: to || today() }, { enabled: ready });
  const report = query.data;
  const cell = (value: string | number | null, kind?: string) => (value === null || value === "" ? "—" : typeof value === "number" ? (kind === "money" ? money(value) : value.toLocaleString("en-US", { maximumFractionDigits: 3 })) : value);
  const exportExcel = async () => {
    if (!report) return;
    const XLSX = await import("xlsx");
    const sheet = XLSX.utils.aoa_to_sheet([report.columns.map(column => name(column, ar)), ...report.rows, ...(report.totals ? [report.totals.map((value, index) => value ?? (index === 0 ? (ar ? "الإجمالي" : "Total") : null))] : [])]);
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "Report");
    XLSX.writeFile(book, `${section.key}-${section.noRange ? today() : `${from}_${to}`}.xlsx`);
  };
  const empty = !report || report.rows.length === 0;

  return (
    <div className="erp-print rounded-xl border bg-card text-card-foreground shadow-sm">
      <style>{"@media print { body * { visibility: hidden } .erp-print, .erp-print * { visibility: visible } .erp-print { position: absolute; inset: 0; border: 0 } .erp-print .no-print { display: none } .erp-print .overflow-auto { overflow: visible; max-height: none } }"}</style>
      <h2 className="hidden p-4 text-lg font-bold print:block">{name(section, ar)}{!section.noRange && <bdi> {from} - {to}</bdi>}</h2>
      <div className="no-print flex flex-wrap items-end gap-3 border-b p-4">
        {!section.noRange && <>
          <div className="space-y-1"><Label htmlFor="erp-from">{ar ? "من" : "From"}</Label><Input id="erp-from" type="date" value={from} onChange={event => setFrom(event.target.value)} /></div>
          <div className="space-y-1"><Label htmlFor="erp-to">{ar ? "إلى" : "To"}</Label><Input id="erp-to" type="date" value={to} onChange={event => setTo(event.target.value)} /></div>
        </>}
        <Button variant="outline" disabled={empty} onClick={() => window.print()}><Printer className="me-1.5 h-4 w-4" />{ar ? "طباعة" : "Print"}</Button>
        <Button variant="outline" disabled={empty} onClick={() => void exportExcel()}><FileSpreadsheet className="me-1.5 h-4 w-4" />Excel</Button>
        {report && <span className="pb-2 text-sm text-muted-foreground">{ar ? "عدد الأسطر" : "Rows"}: {report.rows.length}</span>}
      </div>
      {!ready ? <Empty icon={AlertCircle}>{ar ? "اختر تاريخ بداية لا يتجاوز تاريخ النهاية." : "Choose a start date on or before the end date."}</Empty>
        : query.isLoading ? <Empty icon={Loader2}>{ar ? "جارٍ إعداد التقرير..." : "Preparing the report..."}</Empty>
          : query.error ? <Empty icon={AlertCircle}>{query.error.message}</Empty>
            : empty ? <Empty>{ar ? "لا توجد بيانات لهذا التقرير." : "No data for this report."}</Empty>
              : <div className="max-h-[70dvh] overflow-auto">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-muted"><tr>{report.columns.map(column => <th key={column.en} className="whitespace-nowrap p-3 text-start font-semibold">{name(column, ar)}</th>)}</tr></thead>
                  <tbody>{report.rows.map((row, index) => <tr key={index} className="border-t">{row.map((value, position) => <td key={position} className={`p-3 ${typeof value === "number" ? "whitespace-nowrap tabular-nums" : "min-w-28"}`}><bdi>{cell(value, report.columns[position].kind)}</bdi></td>)}</tr>)}</tbody>
                  {report.totals && <tfoot className="sticky bottom-0 bg-muted font-bold"><tr>{report.totals.map((value, index) => <td key={index} className="p-3 tabular-nums">{value === null ? (index === 0 ? (ar ? "الإجمالي" : "Total") : "") : <bdi>{cell(value, report.columns[index].kind)}</bdi>}</td>)}</tr></tfoot>}
                </table>
              </div>}
      {report?.truncated && <p className="border-t p-3 text-sm text-muted-foreground">{ar ? "تظهر أول 2000 سطر فقط، والإجمالي يشمل كل الأسطر." : "Only the first 2,000 rows are shown; the total covers all rows."}</p>}
    </div>
  );
}

export default function AdminErpSection() {
  const { key = "" } = useParams<{ key: string }>();
  const { language } = useLanguage();
  const ar = language === "ar";
  const section = getErpSection(key);
  const note = section && (ar ? section.noteAr : section.noteEn);
  return (
    <AdminLayout>
      <div className="mx-auto max-w-7xl space-y-4">
        <h1 className="text-xl font-bold sm:text-2xl">{section?.tab ? (ar ? "إعدادات النظام" : "System settings") : section ? name(section, ar) : (ar ? "القسم غير موجود" : "Section not found")}</h1>
        {section?.tab && <SettingsTabs current={section} />}
        {note && <p className="flex items-start gap-2 rounded-lg border border-sky-500/30 bg-sky-500/10 p-3 text-sm leading-6"><Info className="mt-1 h-4 w-4 shrink-0 text-sky-600" />{note}</p>}
        {!section ? <Empty icon={AlertCircle}>{ar ? "هذا القسم غير موجود. اختر قسماً من القائمة." : "This section doesn't exist. Choose one from the menu."}</Empty>
          : section.kind === "records" ? <RecordsView key={key} section={section} />
            : section.kind === "settings" ? <SettingsView key={key} section={section} />
              : <ReportView key={key} section={section} />}
      </div>
    </AdminLayout>
  );
}

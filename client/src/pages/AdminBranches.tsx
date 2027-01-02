import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "wouter";
import { AlertCircle, Loader2, Mail, MapPin, Monitor, Pencil, Phone, Plus, Save, Store, Trash2 } from "lucide-react";
import { toast } from "sonner";
import AdminLayout from "@/components/AdminLayout";
import { LocationPicker } from "@/components/LocationPicker";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useLanguage } from "@/contexts/LanguageContext";
import { trpc } from "@/lib/trpc";
import { keepDialogForPicker, RefPicker } from "@/pages/AdminErpSection";
import { BRANCH_REF_FIELDS, type BranchDetails } from "@shared/branches";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "../../../server/routers";

type Branch = inferRouterOutputs<AppRouter>["branches"]["manage"][number];
type Form = {
  name: string; code: string; address: string; phone: string; email: string; commercialRegistration: string; displayOrder: string;
  isMain: boolean; isActive: boolean; canSell: boolean; isPos: boolean;
  location: { lat: number; lng: number } | null;
  tobaccoFee: string; deferPercent: string; stockLocations: string;
  refs: Pick<BranchDetails, "priceGroup" | "costCenter" | "inventoryAccount">;
};

const nextCode = (branches: Branch[]) => String(Math.max(0, ...branches.map(branch => Number(branch.code) || 0), branches.length) + 1);

function toForm(branch: Branch | null, all: Branch[]): Form {
  const details: BranchDetails = branch?.details ?? {};
  return {
    name: branch?.name ?? "", code: branch ? branch.code ?? "" : nextCode(all), address: branch?.address ?? "", phone: branch?.phone ?? "", email: branch?.email ?? "",
    commercialRegistration: branch?.commercialRegistration ?? "", displayOrder: String(branch?.displayOrder ?? all.length + 1),
    isMain: branch?.isMain ?? all.length === 0, isActive: branch?.isActive ?? true, canSell: branch?.canSell ?? true, isPos: branch?.isPos ?? true,
    location: branch?.lat && branch.lng ? { lat: Number(branch.lat), lng: Number(branch.lng) } : null,
    tobaccoFee: String(details.tobaccoFee ?? 0), deferPercent: String(details.deferPercent ?? 100), stockLocations: details.stockLocations ?? "",
    refs: { priceGroup: details.priceGroup, costCenter: details.costCenter, inventoryAccount: details.inventoryAccount },
  };
}

function Field({ id, label, hint, wide, children }: { id: string; label: string; hint?: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={`min-w-0 space-y-1.5 ${wide ? "sm:col-span-2" : ""}`}>
      <Label htmlFor={id} className="leading-5">{label}</Label>
      {children}
      {hint && <p className="text-xs leading-5 text-muted-foreground">{hint}</p>}
    </div>
  );
}

function BranchDialog({ branch, all, open, onClose }: { branch: Branch | null; all: Branch[]; open: boolean; onClose: () => void }) {
  const { language, dir } = useLanguage();
  const tr = (ar: string, en: string) => (language === "ar" ? ar : en);
  const utils = trpc.useUtils();
  const [form, setForm] = useState<Form>(() => toForm(branch, all));
  // عند الفتح فقط، حتى لا يمحو تحديث القائمة ما كتبه المستخدم.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (open) setForm(toForm(branch, all)); }, [open, branch?.id]);
  const set = (change: Partial<Form>) => setForm(current => ({ ...current, ...change }));
  const done = {
    onSuccess: () => {
      toast.success(tr("تم حفظ الفرع", "Branch saved"));
      void utils.branches.invalidate();
      onClose();
    },
    onError: (error: { message: string }) => { toast.error(error.message); },
  };
  const create = trpc.branches.create.useMutation(done);
  const update = trpc.branches.update.useMutation(done);
  const pending = create.isPending || update.isPending;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!form.name.trim()) return void toast.error(tr("أدخل اسم الفرع", "Enter the branch name"));
    if (!form.address.trim()) return void toast.error(tr("أدخل عنوان الفرع", "Enter the branch address"));
    const payload = {
      name: form.name.trim(), code: form.code.trim(), address: form.address.trim(), phone: form.phone.trim(), email: form.email.trim(),
      commercialRegistration: form.commercialRegistration.trim(), displayOrder: Math.max(0, Math.round(Number(form.displayOrder) || 0)),
      isMain: form.isMain, isActive: form.isActive, canSell: form.canSell, isPos: form.isPos,
      lat: form.location?.lat ?? null, lng: form.location?.lng ?? null,
      details: { ...form.refs, tobaccoFee: Number(form.tobaccoFee) || 0, deferPercent: Number(form.deferPercent) || 0, stockLocations: form.stockLocations.trim() },
    };
    if (branch) update.mutate({ id: branch.id, ...payload });
    else create.mutate(payload);
  };

  const switches: Array<[keyof Pick<Form, "isActive" | "canSell" | "isPos" | "isMain">, string, string, boolean]> = [
    ["isActive", tr("نشط", "Active"), tr("الفرع الموقوف لا يبيع ولا يظهر في القوائم.", "An inactive branch can't sell and is hidden from lists."), form.isMain],
    ["canSell", tr("السماح بالبيع", "Can sell"), tr("عند الإيقاف يُرفض البيع في كل كاشيرات الفرع.", "When off, every till of the branch refuses sales."), false],
    ["isPos", tr("نقطة بيع", "Point of sale"), tr("عند الإيقاف لا تُفتح ورديات جديدة في الفرع.", "When off, no new shifts open in the branch."), false],
    ["isMain", tr("الفرع الرئيسي", "Main branch"), tr("عنوانه يظهر للعملاء عند الاستلام من المحل.", "Customers see its address for store pickup."), Boolean(branch?.isMain)],
  ];

  return (
    <Dialog open={open} onOpenChange={value => { if (!value && !pending) onClose(); }}>
      <DialogContent onEscapeKeyDown={keepDialogForPicker} dir={dir} className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader className="pe-12 text-start sm:text-start">
          <DialogTitle>{branch ? tr("إعدادات الفرع", "Branch settings") : tr("إضافة فرع", "Add branch")}</DialogTitle>
          <DialogDescription>{tr("الاسم والعنوان مطلوبان، والبقية اختيارية.", "Name and address are required. The rest is optional.")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-6">
          <section className="grid items-start gap-4 sm:grid-cols-2">
            <Field id="branch-name" label={`${tr("اسم الفرع", "Branch name")} *`}><Input id="branch-name" value={form.name} maxLength={255} onChange={event => set({ name: event.target.value })} /></Field>
            <Field id="branch-code" label={tr("رقم الفرع", "Branch number")}><Input id="branch-code" dir="ltr" className="text-end" value={form.code} maxLength={20} onChange={event => set({ code: event.target.value })} /></Field>
            <Field id="branch-address" wide label={`${tr("العنوان", "Address")} *`}><Input id="branch-address" value={form.address} onChange={event => set({ address: event.target.value })} /></Field>
            <Field id="branch-phone" label={tr("الهاتف", "Phone")}><Input id="branch-phone" type="tel" dir="ltr" className="text-end" value={form.phone} maxLength={20} onChange={event => set({ phone: event.target.value })} /></Field>
            <Field id="branch-email" label={tr("البريد الإلكتروني", "Email")}><Input id="branch-email" type="email" dir="ltr" className="text-end" value={form.email} maxLength={150} onChange={event => set({ email: event.target.value })} /></Field>
            <Field id="branch-cr" label={tr("رقم السجل التجاري", "Commercial registration")} hint={tr("يُطبع في فواتير كاشيرات الفرع.", "Printed on invoices from the branch's tills.")}><Input id="branch-cr" dir="ltr" className="text-end" value={form.commercialRegistration} maxLength={40} onChange={event => set({ commercialRegistration: event.target.value })} /></Field>
            <Field id="branch-order" label={tr("ترتيب العرض", "Display order")}><Input id="branch-order" type="number" min={0} max={9999} dir="ltr" className="text-end" value={form.displayOrder} onChange={event => set({ displayOrder: event.target.value })} /></Field>
          </section>

          <section className="grid gap-3 sm:grid-cols-2">
            {switches.map(([key, label, hint, locked]) => (
              <label key={key} className="flex items-start justify-between gap-3 rounded-lg border p-3">
                <span><span className="block text-sm font-semibold">{label}</span><span className="mt-0.5 block text-xs leading-5 text-muted-foreground">{hint}</span></span>
                <Switch dir="ltr" checked={form[key]} disabled={locked} onCheckedChange={checked => set(key === "isMain" && checked ? { isMain: true, isActive: true } : { [key]: checked })} />
              </label>
            ))}
          </section>

          <section className="space-y-3">
            <div>
              <h3 className="text-sm font-semibold">{tr("إعدادات محاسبية ومخزنية", "Accounting and stock settings")}</h3>
              <p className="text-xs leading-5 text-muted-foreground">{tr("تُحفظ كما في Smartlife، ولا تغيّر الأسعار أو القيود بعد.", "Saved as in Smartlife. They don't change prices or entries yet.")}</p>
            </div>
            <div className="grid items-start gap-4 sm:grid-cols-2">
              {BRANCH_REF_FIELDS.map(field => (
                <Field key={field.key} id={`branch-${field.key}`} label={tr(field.ar, field.en)}>
                  <RefPicker id={`branch-${field.key}`} field={{ key: field.key, ar: field.ar, en: field.en, type: "ref", required: false, source: field.source }} value={form.refs[field.key] ?? undefined} onChange={value => set({ refs: { ...form.refs, [field.key]: value ?? null } })} />
                </Field>
              ))}
              <Field id="branch-defer" label={tr("نسبة البيع الآجل المسموحة %", "Allowed credit sale %")}><Input id="branch-defer" type="number" min={0} max={100} step="any" dir="ltr" className="text-end" value={form.deferPercent} onChange={event => set({ deferPercent: event.target.value })} /></Field>
              <Field id="branch-tobacco" label={tr("رسوم التبغ", "Tobacco fee")}><Input id="branch-tobacco" type="number" min={0} step="any" dir="ltr" className="text-end" value={form.tobaccoFee} onChange={event => set({ tobaccoFee: event.target.value })} /></Field>
              <Field id="branch-stock" wide label={tr("المخازن التابعة للفرع", "Storage locations of the branch")}><Textarea id="branch-stock" rows={2} maxLength={500} value={form.stockLocations} onChange={event => set({ stockLocations: event.target.value })} /></Field>
            </div>
          </section>

          <section className="space-y-2">
            <h3 className="text-sm font-semibold">{tr("الموقع على الخريطة", "Location on the map")}</h3>
            <LocationPicker value={form.location} onChange={location => set({ location })} hint={tr("اضغط على الخريطة لتحديد موقع الفرع", "Tap the map to set the location")} />
          </section>

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" disabled={pending} onClick={onClose}>{tr("إلغاء", "Cancel")}</Button>
            <Button type="submit" disabled={pending}>{pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}{tr("حفظ", "Save")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function AdminBranches() {
  const { language } = useLanguage();
  const tr = (ar: string, en: string) => (language === "ar" ? ar : en);
  const utils = trpc.useUtils();
  const query = trpc.branches.manage.useQuery();
  const [editing, setEditing] = useState<{ open: boolean; branch: Branch | null }>({ open: false, branch: null });
  const [deleting, setDeleting] = useState<Branch | null>(null);
  const remove = trpc.branches.delete.useMutation({
    onSuccess: () => {
      toast.success(tr("تم حذف الفرع", "Branch deleted"));
      void utils.branches.invalidate();
      setDeleting(null);
    },
    onError: error => {
      toast.error(error.message);
      setDeleting(null);
    },
  });
  const branches = query.data ?? [];

  return (
    <AdminLayout>
      <div className="space-y-5">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold"><Store className="h-6 w-6 text-primary" />{tr("الفروع", "Branches")}</h1>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">{tr("أضف فروعك واضبط بيانات كل فرع وما يُسمح به فيه.", "Add your branches and set each one's details and what it may do.")}</p>
          </div>
          <Button disabled={!query.data} onClick={() => setEditing({ open: true, branch: null })}><Plus className="h-4 w-4" />{tr("إضافة فرع", "Add branch")}</Button>
        </header>

        {query.isLoading ? <p className="flex items-center gap-2 py-10 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />{tr("جارٍ التحميل…", "Loading…")}</p>
          : query.error ? <div className="flex flex-wrap items-center gap-3 rounded-xl border p-5 text-sm"><AlertCircle className="h-5 w-5 text-destructive" />{query.error.message}<Button size="sm" variant="outline" onClick={() => void query.refetch()}>{tr("إعادة المحاولة", "Try again")}</Button></div>
            : branches.length === 0 ? <p className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">{tr("لا توجد فروع بعد. ابدأ بإضافة فرعك الأول.", "No branches yet. Add your first one.")}</p>
              : (
                <ul className="grid gap-4 lg:grid-cols-2">
                  {branches.map(branch => (
                    <li key={branch.id} className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-sm">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h2 className="break-words text-lg font-bold">{branch.name}</h2>
                          {branch.code && <p className="text-xs text-muted-foreground">{tr("رقم الفرع", "Branch number")}: <bdi>{branch.code}</bdi></p>}
                        </div>
                        <div className="flex shrink-0 gap-1">
                          <Button variant="outline" size="sm" className="h-10" onClick={() => setEditing({ open: true, branch })}><Pencil className="h-4 w-4" />{tr("إعدادات", "Settings")}</Button>
                          {!branch.isMain && <Button variant="ghost" size="icon" className="h-10 w-10 text-destructive" aria-label={`${tr("حذف", "Delete")} ${branch.name}`} onClick={() => setDeleting(branch)}><Trash2 className="h-4 w-4" /></Button>}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {branch.isMain && <Badge>{tr("الفرع الرئيسي", "Main branch")}</Badge>}
                        <Badge variant={branch.isActive ? "secondary" : "destructive"}>{branch.isActive ? tr("نشط", "Active") : tr("موقوف", "Inactive")}</Badge>
                        <Badge variant={branch.canSell ? "secondary" : "destructive"}>{branch.canSell ? tr("يبيع", "Sells") : tr("البيع متوقف", "Sales off")}</Badge>
                        <Badge variant="secondary">{branch.isPos ? tr("نقطة بيع", "Point of sale") : tr("بدون نقطة بيع", "No point of sale")}</Badge>
                      </div>
                      <div className="space-y-1.5 text-sm text-muted-foreground">
                        <p className="flex items-start gap-2"><MapPin className="mt-0.5 h-4 w-4 shrink-0" /><span className="break-words">{branch.address}</span></p>
                        {branch.phone && <p className="flex items-center gap-2"><Phone className="h-4 w-4 shrink-0" /><bdi dir="ltr">{branch.phone}</bdi></p>}
                        {branch.email && <p className="flex items-center gap-2"><Mail className="h-4 w-4 shrink-0" /><bdi dir="ltr" className="break-all">{branch.email}</bdi></p>}
                        <p className="flex items-start gap-2"><Monitor className="mt-0.5 h-4 w-4 shrink-0" /><span>{branch.terminals.length ? `${tr("الكاشيرات", "Tills")}: ${branch.terminals.join(tr("، ", ", "))}` : tr("لا يوجد كاشير مرتبط بهذا الفرع.", "No till is linked to this branch.")} <Link href="/point-of-sale/terminals" className="font-semibold text-primary underline">{tr("ربط الكاشيرات", "Link tills")}</Link></span></p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
      </div>

      <BranchDialog open={editing.open} branch={editing.branch} all={branches} onClose={() => setEditing(current => ({ ...current, open: false }))} />
      <AlertDialog open={Boolean(deleting)} onOpenChange={open => { if (!open) setDeleting(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tr("حذف الفرع نهائياً؟", "Delete the branch for good?")}</AlertDialogTitle>
            <AlertDialogDescription>{tr(`سيُحذف «${deleting?.name}» ولا يمكن استرجاعه. إن أردت إيقافه مؤقتاً فألغِ «نشط» من إعداداته.`, `"${deleting?.name}" can't be restored. To pause it instead, turn off Active in its settings.`)}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr("إلغاء", "Cancel")}</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-white hover:bg-destructive/90" disabled={remove.isPending} onClick={event => { event.preventDefault(); if (deleting) remove.mutate({ id: deleting.id }); }}>{tr("حذف", "Delete")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}

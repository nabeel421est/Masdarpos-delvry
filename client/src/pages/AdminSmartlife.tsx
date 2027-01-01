import { useEffect, useState, type FormEvent } from "react";
import { AlertCircle, ArrowDownToLine, ArrowUpFromLine, ChevronDown, Loader2, RefreshCw, Search, Send } from "lucide-react";
import { toast } from "sonner";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "../../../server/routers";
import AdminLayout from "@/components/AdminLayout";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useLanguage } from "@/contexts/LanguageContext";
import { trpc } from "@/lib/trpc";

type Outputs = inferRouterOutputs<AppRouter>["smartlife"];
type Status = NonNullable<Outputs["status"]>;
type Entry = Outputs["outbox"][number];

const card = "rounded-xl border bg-card p-4 sm:p-5";
const select = "h-10 w-full min-w-0 rounded-md border bg-background px-3 text-sm";

export default function AdminSmartlife() {
  const { language, dir } = useLanguage();
  const tr = (ar: string, en: string) => (language === "ar" ? ar : en);
  const status = trpc.smartlife.status.useQuery(undefined, {
    // عند انتهاء العد نسأل الخادم أسرع ليبدأ العد التالي في وقته.
    refetchInterval: query => {
      const cycles = query.state.data ? [query.state.data.receiveCycle, query.state.data.sendCycle] : [];
      return Math.min(10_000, ...cycles.map(cycle => (cycle.running ? 4_000 : Math.max(2_000, cycle.leftMs + 1_000))));
    },
  });
  const data = status.data;
  return (
    <AdminLayout>
      <div dir={dir} className="mx-auto max-w-5xl space-y-4 p-3 sm:p-6">
        <h1 className="text-xl font-bold">{tr("الربط مع Smartlife", "Smartlife link")}</h1>
        <p className="text-sm leading-6 text-muted-foreground">{tr("فواتير الكاشير هنا تُسجل في Smartlife خلال ثوانٍ، وفواتير Smartlife وكمياته وأرصدة عملائه تصل إلى هنا خلال دقيقة تقريباً.", "Cashier invoices reach Smartlife within seconds. Smartlife's invoices, quantities and customer balances arrive here in about a minute.")}</p>
        {status.isLoading ? <Loader2 className="mx-auto my-10 size-6 animate-spin" aria-label={tr("جارٍ التحميل", "Loading")} />
          : status.error ? <p role="alert" className="text-sm text-destructive">{status.error.message}</p>
          : <>
              {data && <Controls data={data} readAt={status.dataUpdatedAt} tr={tr} />}
              <Credentials data={data ?? null} tr={tr} />
              {data && <Options key={data.company} data={data} tr={tr} />}
              {data && <Outbox tr={tr} data={data} readAt={status.dataUpdatedAt} />}
              {data && <RemoteSales tr={tr} />}
            </>}
      </div>
    </AdminLayout>
  );
}

type Tr = (ar: string, en: string) => string;

function useAction() {
  const utils = trpc.useUtils();
  return { onSuccess: () => void utils.smartlife.invalidate(), onError: (error: { message: string }) => toast.error(error.message) };
}

function Countdown({ cycle, readAt, on, label, busy, off, tr }: { cycle: Status["receiveCycle"]; readAt: number; on: boolean; label: string; busy: string; off: string; tr: Tr }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, []);
  const seconds = Math.min(60, Math.max(0, Math.ceil((cycle.leftMs - Math.max(0, now - readAt)) / 1000)));
  return (
    <div className="w-full max-w-sm rounded-lg border p-3" role="timer" aria-label={label}>
      <div className="flex min-h-7 items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2 text-sm">{on && cycle.running && <Loader2 className="size-4 shrink-0 animate-spin text-primary" />}{!on ? off : cycle.running ? busy : label}</span>
        {on && <span className="shrink-0 text-lg font-bold tabular-nums">{seconds} <span className="text-xs font-normal text-muted-foreground">{tr("ثانية", "s")}</span></span>}
      </div>
      {on && <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-[width] duration-1000 ease-linear" style={{ width: `${(seconds / 60) * 100}%` }} /></div>}
    </div>
  );
}

function Controls({ data, readAt, tr }: { data: Status; readAt: number; tr: Tr }) {
  const action = useAction();
  const enable = trpc.smartlife.setEnabled.useMutation(action);
  const sending = trpc.smartlife.setSending.useMutation(action);
  const sync = trpc.smartlife.syncNow.useMutation({ ...action, onSuccess: () => toast.success(tr("بدأ التحديث", "Refresh started")) });
  const [confirm, setConfirm] = useState(false);
  const { state, counts } = data;
  const time = (at: number) => (at ? new Date(at).toLocaleTimeString("ar-BH-u-nu-latn", { hour: "2-digit", minute: "2-digit" }) : tr("لم يبدأ بعد", "Not yet"));
  const waiting = (counts.pending ?? 0) + (counts.sending ?? 0);
  return (
    <section className={`${card} space-y-4`}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex items-start gap-3 rounded-lg border p-3">
          <ArrowDownToLine className="mt-0.5 size-5 shrink-0 text-primary" />
          <span className="min-w-0 flex-1"><b className="block text-sm">{tr("استقبال من Smartlife", "Receive from Smartlife")}</b><span className="text-xs leading-5 text-muted-foreground">{tr("الكميات والأرصدة وفواتير المبيعات", "Quantities, balances and sales invoices")}</span></span>
          <Switch dir="ltr" checked={data.enabled} disabled={enable.isPending} onCheckedChange={enabled => enable.mutate({ enabled })} aria-label={tr("استقبال من Smartlife", "Receive from Smartlife")} />
        </label>
        <label className="flex items-start gap-3 rounded-lg border p-3">
          <ArrowUpFromLine className="mt-0.5 size-5 shrink-0 text-primary" />
          <span className="min-w-0 flex-1"><b className="block text-sm">{tr("إرسال فوري إلى Smartlife", "Send instantly to Smartlife")}</b><span className="text-xs leading-5 text-muted-foreground">{tr("فواتير الكاشير والمرتجعات والتحصيل", "Cashier invoices, returns and collections")}</span></span>
          <Switch dir="ltr" checked={data.sending} disabled={!data.enabled || sending.isPending} onCheckedChange={on => (on ? setConfirm(true) : sending.mutate({ sending: false }))} aria-label={tr("إرسال فوري إلى Smartlife", "Send instantly to Smartlife")} />
        </label>
      </div>
      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        {[
          [tr("آخر فحص للفواتير", "Invoices checked"), time(state.salesAt)],
          [tr("آخر تحديث للأرصدة", "Balances updated"), time(state.balancesAt)],
          [tr("أصناف مربوطة", "Linked products"), `${state.products} / ${state.productsTotal}`],
          [tr("عملاء مربوطون", "Linked customers"), String(state.customers)],
          [tr("بانتظار الإرسال", "Waiting to send"), String(waiting)],
          [tr("أُرسلت", "Sent"), String(counts.sent ?? 0)],
          [tr("تحتاج تدخلك", "Need attention"), String(counts.failed ?? 0)],
        ].map(([label, value]) => <div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-0.5 font-semibold tabular-nums">{value}</dd></div>)}
      </dl>
      {[state.error, state.balancesError && `${tr("الأرصدة", "Balances")}: ${state.balancesError}`].filter(Boolean).map(error => <p key={String(error)} role="alert" className="flex gap-2 text-sm text-destructive"><AlertCircle className="mt-0.5 size-4 shrink-0" />{error}</p>)}
      <Countdown cycle={data.receiveCycle} readAt={readAt} on={data.enabled} tr={tr} label={tr("التحديث التلقائي بعد", "Automatic refresh in")} busy={tr("يجري التحديث… التالي بعد", "Refreshing… next in")} off={tr("التحديث التلقائي متوقف", "Automatic refresh is off")} />
      <Button variant="outline" size="sm" disabled={!data.enabled || sync.isPending} onClick={() => sync.mutate()}><RefreshCw className="size-4" />{tr("حدّث الآن", "Refresh now")}</Button>
      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tr("تشغيل الإرسال إلى Smartlife؟", "Turn on sending to Smartlife?")}</AlertDialogTitle>
            <AlertDialogDescription>{tr("كل فاتورة ومرتجع وتحصيل من الآن سيُسجل في دفاتر Smartlife ويغيّر مخزونه وأرصدته. ما سبق لن يُرسل تلقائياً. لا تسجل البيعة نفسها في البرنامجين.", "From now on every invoice, return and collection is recorded in Smartlife's books and changes its stock and balances. Earlier ones are not sent automatically. Don't record the same sale in both programs.")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>{tr("إلغاء", "Cancel")}</AlertDialogCancel><AlertDialogAction onClick={() => sending.mutate({ sending: true })}>{tr("شغّل الإرسال", "Turn on sending")}</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

function Credentials({ data, tr }: { data: Status | null; tr: Tr }) {
  const action = useAction();
  const [open, setOpen] = useState(!data);
  const [form, setForm] = useState({ company: data?.company ?? "", username: data?.username ?? "", password: "" });
  const connect = trpc.smartlife.connect.useMutation({ ...action, onSuccess: () => { action.onSuccess(); setForm(value => ({ ...value, password: "" })); setOpen(false); toast.success(tr("نجح الاتصال بـ Smartlife", "Connected to Smartlife")); } });
  const submit = (event: FormEvent) => { event.preventDefault(); connect.mutate(form); };
  return (
    <section className={card}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold">{tr("بيانات الدخول إلى Smartlife", "Smartlife sign-in")}</h2>
        {data && <Button variant="ghost" size="sm" onClick={() => setOpen(!open)}>{open ? tr("إغلاق", "Close") : tr("تغيير", "Change")}</Button>}
      </div>
      {!open && data ? <p className="mt-1 text-sm text-muted-foreground">{tr("متصل بالشركة", "Connected to")} <bdi>{data.company}</bdi> · <bdi>{data.username}</bdi></p> : (
        <form onSubmit={submit} className="mt-3 grid gap-3 sm:grid-cols-3" autoComplete="off">
          <div className="space-y-1.5"><Label htmlFor="sl-company">{tr("اسم الشركة في Smartlife", "Company name in Smartlife")}</Label><Input id="sl-company" dir="ltr" required value={form.company} onChange={event => setForm({ ...form, company: event.target.value })} /></div>
          <div className="space-y-1.5"><Label htmlFor="sl-user">{tr("اسم المستخدم", "Username")}</Label><Input id="sl-user" dir="ltr" required autoComplete="off" value={form.username} onChange={event => setForm({ ...form, username: event.target.value })} /></div>
          <div className="space-y-1.5"><Label htmlFor="sl-pass">{tr("كلمة المرور", "Password")}</Label><Input id="sl-pass" dir="ltr" type="password" required autoComplete="new-password" value={form.password} onChange={event => setForm({ ...form, password: event.target.value })} /></div>
          <p className="text-xs leading-5 text-muted-foreground sm:col-span-2">{tr("هي نفسها التي تدخل بها إلى Smartlife. تُحفظ كلمة المرور مشفّرة ولا تُعرض مرة أخرى.", "The same details you use to sign in to Smartlife. The password is stored encrypted and never shown again.")}</p>
          <Button type="submit" disabled={connect.isPending}>{connect.isPending && <Loader2 className="size-4 animate-spin" />}{tr("اتصل واحفظ", "Connect and save")}</Button>
        </form>
      )}
    </section>
  );
}

const METHODS: Array<[string, string, string]> = [["cash", "نقدي", "Cash"], ["benefit", "بنفت", "Benefit"], ["atm", "بطاقة صراف", "ATM card"], ["visa", "فيزا", "Visa"], ["mastercard", "ماستركارد", "Mastercard"], ["transfer", "تحويل بنكي", "Bank transfer"], ["apple_pay", "Apple Pay", "Apple Pay"], ["gift", "بطاقة هدية", "Gift card"]];

function Options({ data, tr }: { data: Status; tr: Tr }) {
  const action = useAction();
  const [form, setForm] = useState({ warehouseId: data.warehouseId, methods: data.methods });
  useEffect(() => setForm({ warehouseId: data.warehouseId, methods: data.methods }), [data.warehouseId, JSON.stringify(data.methods)]);
  const save = trpc.smartlife.saveOptions.useMutation({ ...action, onSuccess: () => { action.onSuccess(); toast.success(tr("تم الحفظ", "Saved")); } });
  return (
    <details className={card}>
      <summary className="cursor-pointer font-semibold">{tr("الفرع وطرق الدفع", "Branch and payment methods")}</summary>
      <p className="mt-2 text-xs leading-5 text-muted-foreground">{tr("كل طريقة دفع عند الكاشير تُسجل في Smartlife بالطريقة المقابلة لها.", "Each cashier payment method is recorded in Smartlife under the matching one.")}</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <div className="space-y-1.5"><Label htmlFor="sl-branch">{tr("فرع Smartlife", "Smartlife branch")}</Label>
          <select id="sl-branch" className={select} value={form.warehouseId} onChange={event => setForm({ ...form, warehouseId: event.target.value })}>{data.warehouseOptions.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}</select></div>
        {METHODS.map(([key, ar, en]) => <div key={key} className="space-y-1.5"><Label htmlFor={`sl-${key}`}>{tr(ar, en)}</Label>
          <select id={`sl-${key}`} className={select} value={form.methods[key] ?? ""} onChange={event => setForm({ ...form, methods: { ...form.methods, [key]: event.target.value } })}>{data.paymentOptions.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}</select></div>)}
      </div>
      <Button className="mt-4" size="sm" disabled={save.isPending} onClick={() => save.mutate(form)}>{tr("حفظ", "Save")}</Button>
    </details>
  );
}

function Outbox({ tr, data, readAt }: { tr: Tr; data: Status; readAt: number }) {
  const { enabled } = data;
  const action = useAction();
  const [filter, setFilter] = useState<"open" | "sent" | "all">("open");
  const [page, setPage] = useState(0);
  const [sendNow, setSendNow] = useState<Entry | null>(null);
  const list = trpc.smartlife.outbox.useQuery({ status: filter, page }, { refetchInterval: 10_000 });
  const send = trpc.smartlife.send.useMutation({ ...action, onSuccess: result => { action.onSuccess(); if (result.status === "sent" && !result.error) toast.success(tr("سُجلت في Smartlife", "Recorded in Smartlife")); else toast.error(result.error ?? tr("لم تُرسل", "Not sent")); } });
  const skip = trpc.smartlife.skip.useMutation(action);
  const kinds = { sale: tr("فاتورة", "Invoice"), return: tr("مرتجع", "Return"), payment: tr("تحصيل", "Collection") };
  const states = { pending: tr("بانتظار الإرسال", "Waiting"), sending: tr("يُرسل الآن", "Sending"), sent: tr("أُرسلت", "Sent"), failed: tr("لم تُقبل", "Refused"), skipped: tr("لم تُرسل", "Not sent") };
  return (
    <section className={`${card} space-y-3`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">{tr("من الكاشير إلى Smartlife", "From the cashier to Smartlife")}</h2>
        <div className="flex gap-1">{([["open", tr("لم تصل", "Open")], ["sent", tr("أُرسلت", "Sent")], ["all", tr("الكل", "All")]] as const).map(([value, label]) => <Button key={value} size="sm" variant={filter === value ? "default" : "outline"} aria-pressed={filter === value} onClick={() => { setFilter(value); setPage(0); }}>{label}</Button>)}</div>
      </div>
      <Countdown cycle={data.sendCycle} readAt={readAt} on={data.enabled && data.sending} tr={tr} label={tr("الإرسال التلقائي بعد", "Automatic sending in")} busy={tr("يجري الإرسال… التالي بعد", "Sending… next in")} off={tr("الإرسال التلقائي متوقف", "Automatic sending is off")} />
      <p className="text-xs leading-5 text-muted-foreground">{tr("الفاتورة الجديدة تُرسل فور البيع، وما لم يصل يُعاد إرساله مع كل عدّ.", "A new invoice is sent right after the sale; anything that did not arrive is sent again on each count.")}</p>
      {!list.data?.length ? <p className="py-4 text-center text-sm text-muted-foreground">{list.isLoading ? "…" : tr("لا توجد فواتير هنا", "Nothing here")}</p> : (
        <ul className="divide-y">{list.data.map(entry => (
          <li key={entry.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm">
            <div className="min-w-0 flex-1 basis-56">
              <p><b>{kinds[entry.kind]}</b> <bdi>{entry.reference}</bdi></p>
              <p className="text-xs text-muted-foreground">{entry.customer ?? tr("عميل نقدي", "Cash customer")} · {new Date(entry.createdAt).toLocaleString("ar-BH-u-nu-latn", { dateStyle: "short", timeStyle: "short" })}</p>
              {entry.error && <p className={`text-xs leading-5 ${entry.status === "skipped" ? "text-muted-foreground" : "text-destructive"}`}>{entry.error}</p>}
            </div>
            <span className="font-semibold tabular-nums" dir="ltr">{entry.amount}</span>
            <Badge variant={entry.status === "failed" ? "destructive" : entry.status === "sent" ? "default" : "secondary"}>{states[entry.status]}</Badge>
            {["pending", "failed", "skipped"].includes(entry.status) && Number(entry.amount) > 0 && <Button size="sm" variant="outline" disabled={!enabled || send.isPending} onClick={() => setSendNow(entry)}>{send.isPending && send.variables?.id === entry.id ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}{tr("أرسل", "Send")}</Button>}
            {["pending", "failed"].includes(entry.status) && <Button size="sm" variant="ghost" disabled={skip.isPending} onClick={() => skip.mutate({ id: entry.id })}>{tr("تجاهل", "Skip")}</Button>}
          </li>
        ))}</ul>
      )}
      <Pager page={page} more={(list.data?.length ?? 0) === 50} onPage={setPage} tr={tr} />
      <AlertDialog open={Boolean(sendNow)} onOpenChange={open => !open && setSendNow(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>{tr("تسجيلها في Smartlife؟", "Record it in Smartlife?")}</AlertDialogTitle><AlertDialogDescription>{tr("ستُسجل في دفاتر Smartlife وتغيّر مخزونه:", "It will be recorded in Smartlife's books and change its stock:")} <bdi>{sendNow?.reference}</bdi> · <span dir="ltr">{sendNow?.amount}</span></AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>{tr("إلغاء", "Cancel")}</AlertDialogCancel><AlertDialogAction onClick={() => { if (sendNow) send.mutate({ id: sendNow.id }); setSendNow(null); }}>{tr("أرسل", "Send")}</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

function RemoteSales({ tr }: { tr: Tr }) {
  const [term, setTerm] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  useEffect(() => { const timer = setTimeout(() => { setSearch(term); setPage(0); }, 300); return () => clearTimeout(timer); }, [term]);
  const list = trpc.smartlife.sales.useQuery({ search, page }, { refetchInterval: 20_000 });
  return (
    <section className={`${card} space-y-3`}>
      <h2 className="font-semibold">{tr("فواتير Smartlife", "Smartlife invoices")}</h2>
      <div className="relative"><Search className="absolute start-3 top-3 size-4 text-muted-foreground" /><Input className="ps-9" value={term} onChange={event => setTerm(event.target.value)} placeholder={tr("رقم الفاتورة أو اسم العميل", "Invoice number or customer")} aria-label={tr("بحث في فواتير Smartlife", "Search Smartlife invoices")} /></div>
      {!list.data?.length ? <p className="py-4 text-center text-sm text-muted-foreground">{list.isLoading ? "…" : tr("لا توجد فواتير", "No invoices")}</p> : (
        <ul className="divide-y">{list.data.map(sale => (
          <li key={sale.remoteId}><details className="group py-2.5 text-sm">
            <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1">
              <ChevronDown className="size-4 shrink-0 text-muted-foreground transition group-open:rotate-180" />
              <span className="min-w-0 flex-1 basis-44"><b><bdi>{sale.referenceNo || sale.remoteId}</bdi></b> <span className="text-muted-foreground">{sale.customerName}</span><span className="block text-xs text-muted-foreground" dir="ltr">{sale.saleDate}</span></span>
              {sale.fromMasdar && <Badge variant="secondary">masdarpos</Badge>}
              {sale.paymentStatus && sale.paymentStatus !== "paid" && <Badge variant="outline">{sale.paymentStatus === "partial" ? tr("مدفوعة جزئياً", "Part paid") : tr("آجل", "On credit")}</Badge>}
              <span className="font-semibold tabular-nums" dir="ltr">{sale.total}</span>
            </summary>
            <ul className="mt-2 space-y-1 border-s ps-4 text-xs leading-5">{sale.items.map((item, index) => <li key={index} className="flex justify-between gap-3"><span className="min-w-0">{item.name}</span><span className="shrink-0 tabular-nums" dir="ltr">{item.quantity} · {item.total.toFixed(3)}</span></li>)}</ul>
          </details></li>
        ))}</ul>
      )}
      <Pager page={page} more={(list.data?.length ?? 0) === 50} onPage={setPage} tr={tr} />
    </section>
  );
}

function Pager({ page, more, onPage, tr }: { page: number; more: boolean; onPage: (page: number) => void; tr: Tr }) {
  if (!page && !more) return null;
  return <div className="flex justify-center gap-2"><Button size="sm" variant="outline" disabled={!page} onClick={() => onPage(page - 1)}>{tr("السابق", "Previous")}</Button><Button size="sm" variant="outline" disabled={!more} onClick={() => onPage(page + 1)}>{tr("التالي", "Next")}</Button></div>;
}

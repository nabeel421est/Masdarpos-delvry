import AdminLayout from "@/components/AdminLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { Banknote, CalendarDays, CheckCircle2, CircleDollarSign, Clock3, Minus, MonitorSmartphone, Plus, ReceiptText, ShieldCheck, Store, UserRound, WalletCards } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";

const BALANCE_STEP = 1;

export default function AdminPOSTerminals() {
  const { isAuthenticated, loading } = useAdminAuth();
  const { language, dir } = useLanguage();
  const [, navigate] = useLocation();
  const isArabic = language === "ar";
  const [openingBalance, setOpeningBalance] = useState("0.000");
  const [registerOpen, setRegisterOpen] = useState(false);
  const tr = (ar: string, en: string) => (isArabic ? ar : en);

  useEffect(() => {
    if (!loading && !isAuthenticated) navigate("/admin");
  }, [isAuthenticated, loading, navigate]);

  const shiftDate = useMemo(() => new Intl.DateTimeFormat(isArabic ? "ar-BH" : "en-GB", { dateStyle: "full", timeStyle: "short" }).format(new Date()), [isArabic]);
  const balanceNumber = Number.parseFloat(openingBalance) || 0;
  const updateBalance = (nextValue: number) => setOpeningBalance(Math.max(0, nextValue).toFixed(3));
  const openRegister = () => {
    setRegisterOpen(true);
    toast.success(tr("تم فتح السجل النقدي وبدء الوردية بنجاح.", "Cash register opened and shift started successfully."));
  };

  if (loading) {
    return <AdminLayout><div className="p-6 text-center text-muted-foreground">{tr("جارٍ تحميل نقطة البيع...", "Loading point of sale...")}</div></AdminLayout>;
  }
  if (!isAuthenticated) return null;

  return (
    <AdminLayout>
      <main className="min-h-full bg-slate-50/70 p-4 sm:p-6" dir={dir}>
        <section className="section-hero relative overflow-hidden p-5 sm:p-6" style={{ ["--section-grad" as string]: "var(--grad-store)" }}>
          <div className="absolute -top-12 -start-10 h-40 w-40 rounded-full bg-white/10 blur-3xl" />
          <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="mb-2 flex items-center gap-2 text-sky-100">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-white/15 ring-1 ring-white/20"><MonitorSmartphone className="h-4 w-4" /></span>
                <span className="text-xs font-semibold tracking-wide">{tr("نقاط البيع", "Point of sale")}</span>
              </div>
              <h1 className="text-xl font-bold text-white sm:text-2xl">{tr("فتح السجل النقدي", "Open cash register")}</h1>
              <p className="mt-1 text-sm text-sky-100">{tr("حدد الرصيد الافتتاحي قبل بدء وردية البيع على المحطة.", "Set the opening cash balance before starting the sales shift.")}</p>
            </div>
            <Badge className={`w-fit border px-3 py-1.5 ${registerOpen ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-50" : "border-white/25 bg-white/10 text-white hover:bg-white/10"}`}><span className={`me-2 h-2 w-2 rounded-full ${registerOpen ? "bg-emerald-500" : "bg-amber-300"}`} />{registerOpen ? tr("السجل مفتوح", "Register is open") : tr("بانتظار بدء الوردية", "Waiting to start shift")}</Badge>
          </div>
        </section>

        <section className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
          <Card className="overflow-hidden border-slate-200 shadow-sm">
            <CardHeader className="border-b border-slate-100 bg-gradient-to-l from-sky-50/80 to-white">
              <CardTitle className="flex items-center gap-2 text-base text-slate-800"><span className="grid h-8 w-8 place-items-center rounded-lg bg-sky-100 text-sky-700"><WalletCards className="h-4 w-4" /></span>{tr("الرصيد الافتتاحي", "Opening balance")}</CardTitle>
              <CardDescription>{tr("سيُسجل هذا المبلغ كبداية نقدية للوردية الحالية.", "This amount is recorded as the opening cash for the current shift.")}</CardDescription>
            </CardHeader>
            <CardContent className="p-5 sm:p-6">
              <div className="mx-auto max-w-xl">
                <Label htmlFor="opening-balance" className="mb-2 block text-sm font-bold text-slate-700">{tr("الرصيد الافتتاحي للصندوق", "Opening cash balance")}</Label>
                <div className="flex items-stretch overflow-hidden rounded-2xl border border-sky-200 bg-white shadow-sm ring-4 ring-sky-50/80">
                  <Button type="button" variant="ghost" className="h-16 w-16 shrink-0 rounded-none border-e border-sky-100 text-sky-700 hover:bg-sky-50" onClick={() => updateBalance(balanceNumber - BALANCE_STEP)} disabled={registerOpen || balanceNumber <= 0} aria-label={tr("إنقاص الرصيد", "Decrease balance")}><Minus className="h-5 w-5" /></Button>
                  <div className="relative flex min-w-0 flex-1 items-center">
                    <Input id="opening-balance" dir="ltr" type="number" min="0" step="0.001" disabled={registerOpen} value={openingBalance} onChange={(event) => setOpeningBalance(event.target.value)} className="h-16 border-0 bg-transparent pe-16 text-center font-mono text-2xl font-bold text-slate-800 shadow-none focus-visible:ring-0" aria-describedby="opening-balance-help" />
                    <span className="absolute end-4 text-sm font-bold text-slate-500">BHD</span>
                  </div>
                  <Button type="button" variant="ghost" className="h-16 w-16 shrink-0 rounded-none border-s border-sky-100 text-sky-700 hover:bg-sky-50" onClick={() => updateBalance(balanceNumber + BALANCE_STEP)} disabled={registerOpen} aria-label={tr("زيادة الرصيد", "Increase balance")}><Plus className="h-5 w-5" /></Button>
                </div>
                <p id="opening-balance-help" className="mt-3 text-center text-xs leading-5 text-slate-500">{tr("استخدم زري + و− لضبط الرصيد، أو أدخل المبلغ مباشرةً بالدينار البحريني.", "Use the + and − buttons to adjust the balance, or enter the amount directly in Bahraini dinar.")}</p>

                {!registerOpen ? <Button onClick={openRegister} className="mt-6 h-12 w-full bg-sky-600 text-base font-bold text-white shadow-sm hover:bg-sky-700"><Banknote className="me-2 h-5 w-5" />{tr("فتح السجل / بدء الوردية", "Open register / start shift")}</Button> : <div className="mt-6 flex items-center gap-3 rounded-2xl border border-emerald-100 bg-emerald-50 p-4 text-emerald-800"><CheckCircle2 className="h-6 w-6 shrink-0" /><div><p className="font-bold">{tr("تم بدء الوردية", "Shift started")}</p><p className="mt-0.5 text-sm text-emerald-700">{tr("الرصيد الافتتاحي المعتمد", "Approved opening balance")}: <b dir="ltr">{openingBalance} BHD</b></p></div></div>}
              </div>
            </CardContent>
          </Card>

          <div className="space-y-5">
            <Card className="border-slate-200 shadow-sm">
              <CardHeader className="pb-3"><CardTitle className="flex items-center gap-2 text-base text-slate-800"><ReceiptText className="h-4 w-4 text-sky-600" />{tr("بيانات الوردية", "Shift information")}</CardTitle><CardDescription>{tr("تُراجع هذه البيانات عند فتح أو إغلاق السجل.", "Review these details when opening or closing the register.")}</CardDescription></CardHeader>
              <CardContent className="space-y-3">
                <InfoRow icon={Store} label={tr("اسم المحطة", "Terminal name")} value={tr("محطة البيع الرئيسية", "Main sales terminal")} />
                <InfoRow icon={UserRound} label={tr("الكاشير", "Cashier")} value="MASDAR" />
                <InfoRow icon={CalendarDays} label={tr("التاريخ", "Date")} value={shiftDate} />
              </CardContent>
            </Card>

            <Card className="border-sky-100 bg-gradient-to-br from-sky-50 to-white shadow-sm"><CardContent className="p-4"><div className="flex gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-sky-100 text-sky-700"><ShieldCheck className="h-4 w-4" /></span><div><p className="font-semibold text-sky-950">{tr("إجراء محمي", "Protected action")}</p><p className="mt-1 text-sm leading-6 text-sky-800">{tr("يتطلب إغلاق السجل لاحقاً تسجيل الرصيد الفعلي ومراجعته في تقرير الوردية.", "Closing the register later requires recording the actual balance and reviewing the shift report.")}</p></div></div></CardContent></Card>
          </div>
        </section>

        <section className="mt-5 grid gap-4 sm:grid-cols-3">
          <StatusTile icon={Clock3} label={tr("حالة الوردية", "Shift status")} value={registerOpen ? tr("مفتوحة", "Open") : tr("لم تبدأ", "Not started")} tone={registerOpen ? "emerald" : "amber"} />
          <StatusTile icon={CircleDollarSign} label={tr("الرصيد الافتتاحي", "Opening balance")} value={`${openingBalance} BHD`} tone="sky" />
          <StatusTile icon={MonitorSmartphone} label={tr("محطة البيع", "Sales terminal")} value={tr("المحطة الرئيسية", "Main terminal")} tone="violet" />
        </section>
      </main>
    </AdminLayout>
  );
}

function InfoRow({ icon: Icon, label, value }: { icon: typeof Store; label: string; value: string }) {
  return <div className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/60 p-3"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white text-sky-600 shadow-sm"><Icon className="h-4 w-4" /></span><div className="min-w-0"><p className="text-xs font-medium text-slate-500">{label}</p><p className="mt-0.5 text-sm font-bold leading-5 text-slate-800">{value}</p></div></div>;
}

function StatusTile({ icon: Icon, label, value, tone }: { icon: typeof Clock3; label: string; value: string; tone: "sky" | "emerald" | "amber" | "violet" }) {
  const tones = { sky: "bg-sky-50 text-sky-600", emerald: "bg-emerald-50 text-emerald-600", amber: "bg-amber-50 text-amber-600", violet: "bg-violet-50 text-violet-600" };
  return <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex items-center justify-between"><span className={`grid h-10 w-10 place-items-center rounded-xl ${tones[tone]}`}><Icon className="h-5 w-5" /></span><Badge variant="outline" className="border-slate-200 bg-slate-50 text-slate-500">{label}</Badge></div><p className="mt-4 font-mono text-lg font-bold text-slate-800" dir="ltr">{value}</p></div>;
}

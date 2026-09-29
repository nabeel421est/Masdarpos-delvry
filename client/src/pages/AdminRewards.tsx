import { useEffect, useState } from "react";
import AdminLayout from "@/components/AdminLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Gift, Loader2, Save, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";

export default function AdminRewards() {
  const utils = trpc.useUtils();
  const programQuery = trpc.rewards.program.useQuery();
  const ledgerQuery = trpc.rewards.ledger.useQuery();
  const [form, setForm] = useState({ name: "برنامج مكافآت العملاء", earningType: "fixed" as "fixed" | "percent", earningValue: "1", minimumSpend: "0", rewardThreshold: "100", rewardType: "coupon" as "coupon" | "fixed_discount" | "percent_discount" | "product_discount", rewardValue: "0", rewardCouponCode: "LOYALTY", isActive: true });
  const save = trpc.rewards.saveProgram.useMutation({ onSuccess: async () => { await Promise.all([utils.rewards.program.invalidate(), utils.rewards.ledger.invalidate()]); toast.success("تم حفظ برنامج المكافآت"); }, onError: e => toast.error(e.message) });
  useEffect(() => { const p = programQuery.data?.[0]; if (p) setForm({ name: p.name, earningType: p.earningType, earningValue: String(p.earningValue), minimumSpend: String(p.minimumSpend), rewardThreshold: String(p.rewardThreshold), rewardType: p.rewardType, rewardValue: String(p.rewardValue), rewardCouponCode: p.rewardCouponCode ?? "", isActive: p.isActive }); }, [programQuery.data]);
  const set = (key: string, value: string | boolean) => setForm(current => ({ ...current, [key]: value } as typeof form));
  return <AdminLayout><div className="mx-auto max-w-7xl space-y-6 p-4 md:p-7" dir="rtl">
    <section className="rounded-[28px] bg-gradient-to-l from-fuchsia-700 via-violet-700 to-indigo-700 p-6 text-white shadow-xl"><div className="flex items-center gap-4"><div className="rounded-2xl bg-white/15 p-3"><Gift className="h-8 w-8" /></div><div><p className="text-xs font-bold tracking-[0.2em] text-white/70">MASDAR LOYALTY CENTER</p><h1 className="text-3xl font-black">مكافآت العملاء</h1><p className="mt-1 text-sm text-white/80">نقاط على المبيعات ومكافآت قابلة للاستبدال داخل التطبيق ونقطة البيع.</p></div></div></section>
    <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
      <Card><CardHeader><CardTitle className="flex items-center gap-2"><Sparkles className="h-5 w-5 text-fuchsia-600" />إعداد البرنامج</CardTitle></CardHeader><CardContent className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2"><Label>اسم البرنامج</Label><Input value={form.name} onChange={e => set("name", e.target.value)} /></div>
        <div><Label>احتساب النقاط</Label><Select value={form.earningType} onValueChange={v => set("earningType", v)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="fixed">نقاط لكل وحدة نقدية</SelectItem><SelectItem value="percent">نسبة من قيمة البيع</SelectItem></SelectContent></Select></div>
        <div><Label>القيمة</Label><Input type="number" min="0" value={form.earningValue} onChange={e => set("earningValue", e.target.value)} /></div>
        <div><Label>الحد الأدنى للشراء</Label><Input type="number" min="0" value={form.minimumSpend} onChange={e => set("minimumSpend", e.target.value)} /></div>
        <div><Label>النقاط المطلوبة للمكافأة</Label><Input type="number" min="1" value={form.rewardThreshold} onChange={e => set("rewardThreshold", e.target.value)} /></div>
        <div><Label>نوع المكافأة</Label><Select value={form.rewardType} onValueChange={v => set("rewardType", v)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="coupon">كوبون خصم</SelectItem><SelectItem value="fixed_discount">خصم ثابت</SelectItem><SelectItem value="percent_discount">خصم نسبة</SelectItem><SelectItem value="product_discount">خصم على صنف محدد</SelectItem></SelectContent></Select></div>
        <div><Label>قيمة المكافأة</Label><Input type="number" min="0" value={form.rewardValue} onChange={e => set("rewardValue", e.target.value)} /></div>
        <div><Label>بادئة الكوبون</Label><Input value={form.rewardCouponCode} onChange={e => set("rewardCouponCode", e.target.value)} /></div>
        <div className="flex items-center gap-3 pt-6"><Switch checked={form.isActive} onCheckedChange={v => set("isActive", v)} /><Label>البرنامج نشط</Label></div>
        <Button className="sm:col-span-2 bg-fuchsia-600 hover:bg-fuchsia-700" disabled={save.isPending} onClick={() => save.mutate({ ...form, earningValue: Number(form.earningValue), minimumSpend: Number(form.minimumSpend), rewardThreshold: Number(form.rewardThreshold), rewardValue: Number(form.rewardValue), rewardProductId: null, rewardCouponCode: form.rewardCouponCode || null })}>{save.isPending ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : <Save className="me-2 h-4 w-4" />}حفظ البرنامج</Button>
      </CardContent></Card>
      <Card><CardHeader><CardTitle>آخر حركات النقاط</CardTitle></CardHeader><CardContent className="space-y-2">{ledgerQuery.data?.length ? ledgerQuery.data.slice(0, 12).map(row => <div key={row.id} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-sm"><span>عميل #{row.customerId}</span><b className={row.points > 0 ? "text-emerald-600" : "text-fuchsia-600"}>{row.points > 0 ? "+" : ""}{row.points}</b></div>) : <p className="text-sm text-slate-500">لا توجد حركات بعد.</p>}</CardContent></Card>
    </div>
  </div></AdminLayout>;
}

import { useEffect, useState } from "react";
import AdminLayout from "@/components/AdminLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Gift, Loader2, Plus, Save, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";

type TierForm = { name: string; minEarnedPoints: string; color: string; sortOrder: number; isActive: boolean };
const defaultTiers: TierForm[] = [
  { name: "فضي", minEarnedPoints: "0", color: "slate", sortOrder: 0, isActive: true },
  { name: "ذهبي", minEarnedPoints: "500", color: "amber", sortOrder: 1, isActive: true },
  { name: "ماسي", minEarnedPoints: "2000", color: "violet", sortOrder: 2, isActive: true },
];

export default function AdminRewards() {
  const utils = trpc.useUtils();
  const programQuery = trpc.rewards.program.useQuery();
  const tiersQuery = trpc.rewards.tiers.useQuery();
  const ledgerQuery = trpc.rewards.ledger.useQuery();
  const [tiers, setTiers] = useState<TierForm[]>(defaultTiers);
  const [form, setForm] = useState({ name: "برنامج مكافآت العملاء", earningType: "fixed" as "fixed" | "percent", earningValue: "1", minimumSpend: "0", rewardThreshold: "100", rewardType: "coupon" as "coupon" | "fixed_discount" | "percent_discount" | "product_discount", rewardValue: "0", rewardCouponCode: "LOYALTY", isActive: true });
  const save = trpc.rewards.saveProgram.useMutation({ onSuccess: async () => { await utils.rewards.program.invalidate(); toast.success("تم حفظ برنامج المكافآت"); }, onError: e => toast.error(e.message) });
  const saveTiers = trpc.rewards.saveTiers.useMutation({ onSuccess: async () => { await utils.rewards.tiers.invalidate(); toast.success("تم حفظ مستويات الولاء"); }, onError: e => toast.error(e.message) });
  useEffect(() => { const p = programQuery.data?.[0]; if (p) setForm({ name: p.name, earningType: p.earningType, earningValue: String(p.earningValue), minimumSpend: String(p.minimumSpend), rewardThreshold: String(p.rewardThreshold), rewardType: p.rewardType, rewardValue: String(p.rewardValue), rewardCouponCode: p.rewardCouponCode ?? "", isActive: p.isActive }); }, [programQuery.data]);
  useEffect(() => { if (tiersQuery.data?.length) setTiers(tiersQuery.data.map(t => ({ name: t.name, minEarnedPoints: String(t.minEarnedPoints), color: t.color, sortOrder: t.sortOrder, isActive: t.isActive }))); }, [tiersQuery.data]);
  const set = (key: string, value: string | boolean) => setForm(current => ({ ...current, [key]: value } as typeof form));
  const setTier = (index: number, key: keyof TierForm, value: string | boolean) => setTiers(current => current.map((tier, i) => i === index ? { ...tier, [key]: value } : tier));
  return <AdminLayout><div className="mx-auto max-w-7xl space-y-6 p-4 md:p-7" dir="rtl">
    <section className="rounded-[28px] bg-gradient-to-l from-fuchsia-700 via-violet-700 to-indigo-700 p-6 text-white shadow-xl"><div className="flex items-center gap-4"><div className="rounded-2xl bg-white/15 p-3"><Gift className="h-8 w-8" /></div><div><p className="text-xs font-bold tracking-[0.2em] text-white/70">MASDAR LOYALTY CENTER</p><h1 className="text-3xl font-black">مكافآت العملاء</h1><p className="mt-1 text-sm text-white/80">نقاط على المبيعات ومستويات فضي وذهبي وماسي حسب إجمالي النقاط المكتسبة.</p></div></div></section>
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
    <Card><CardHeader><CardTitle className="flex items-center justify-between gap-3"><span>مستويات الولاء حسب إجمالي النقاط المكتسبة</span><Button variant="outline" size="sm" onClick={() => setTiers(current => [...current, { name: "مستوى جديد", minEarnedPoints: "0", color: "sky", sortOrder: current.length, isActive: true }])}><Plus className="me-1 h-4 w-4" />إضافة مستوى</Button></CardTitle></CardHeader><CardContent className="space-y-3"><p className="text-xs text-slate-500">يُحسب المستوى من مجموع النقاط المكتسبة في سجل العميل، ولا ينخفض عند استبدال النقاط.</p>{tiers.map((tier, index) => <div key={`${index}-${tier.name}`} className="grid gap-3 rounded-2xl border border-slate-100 bg-slate-50 p-3 md:grid-cols-[1.2fr_1fr_1fr_auto_auto]"><div><Label>اسم المستوى</Label><Input value={tier.name} onChange={e => setTier(index, "name", e.target.value)} /></div><div><Label>الحد الأدنى للنقاط المكتسبة</Label><Input type="number" min="0" value={tier.minEarnedPoints} onChange={e => setTier(index, "minEarnedPoints", e.target.value)} /></div><div><Label>اللون</Label><Select value={tier.color} onValueChange={v => setTier(index, "color", v)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="slate">فضي</SelectItem><SelectItem value="amber">ذهبي</SelectItem><SelectItem value="violet">ماسي</SelectItem><SelectItem value="sky">أزرق</SelectItem><SelectItem value="emerald">أخضر</SelectItem></SelectContent></Select></div><div className="flex items-center gap-2 pt-6"><Switch checked={tier.isActive} onCheckedChange={v => setTier(index, "isActive", v)} /><span className="text-xs">نشط</span></div><Button variant="ghost" size="icon" className="mt-5 text-rose-600" disabled={tiers.length <= 1} onClick={() => setTiers(current => current.filter((_, i) => i !== index))} aria-label="حذف المستوى"><Trash2 className="h-4 w-4" /></Button></div>)}<Button className="bg-violet-600 hover:bg-violet-700" disabled={saveTiers.isPending} onClick={() => saveTiers.mutate({ tiers: tiers.map(t => ({ ...t, minEarnedPoints: Number(t.minEarnedPoints), sortOrder: t.sortOrder })) })}>{saveTiers.isPending ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : <Save className="me-2 h-4 w-4" />}حفظ مستويات الولاء</Button></CardContent></Card>
  </div></AdminLayout>;
}

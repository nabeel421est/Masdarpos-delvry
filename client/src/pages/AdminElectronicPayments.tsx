import { useMemo, useState } from "react";
import AdminLayout from "@/components/AdminLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AlertTriangle, CheckCircle2, CreditCard, KeyRound, Loader2, Save, ShieldCheck, WifiOff, XCircle } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { useLanguage } from "@/contexts/LanguageContext";

type Provider = {
  code: "benefit_gateway" | "tap" | "myfatoorah" | "paytabs";
  nameAr: string;
  nameEn: string;
  enabled: boolean;
  mode: "test" | "live";
  merchantId: string;
  publicKey: string;
  callbackUrl: string;
};

type ProvidersResponse = {
  providers: Provider[];
  tapReadiness?: { test: boolean; live: boolean };
};

const providerHelp: Record<Provider["code"], string> = {
  benefit_gateway: "تحتاج بيانات التاجر الرسمية من Benefit Payment Gateway.",
  tap: "تحتاج مفاتيح المشروع من Tap Payments.",
  myfatoorah: "تحتاج بيانات حساب الأعمال من MyFatoorah.",
  paytabs: "تحتاج Profile ID والمفاتيح الرسمية من PayTabs.",
};

const DEFAULT_PROVIDERS: Provider[] = [
  { code: "benefit_gateway", nameAr: "بوابة بنفت", nameEn: "Benefit Payment Gateway", enabled: false, mode: "test", merchantId: "", publicKey: "", callbackUrl: "" },
  { code: "tap", nameAr: "Tap Payments", nameEn: "Tap Payments", enabled: false, mode: "test", merchantId: "", publicKey: "", callbackUrl: "https://delivdash-fptcqsw5.manus.space/api/tap/webhook" },
  { code: "myfatoorah", nameAr: "ماي فاتورة", nameEn: "MyFatoorah", enabled: false, mode: "test", merchantId: "", publicKey: "", callbackUrl: "" },
  { code: "paytabs", nameAr: "باي تابس", nameEn: "PayTabs", enabled: false, mode: "test", merchantId: "", publicKey: "", callbackUrl: "" },
];

export default function AdminElectronicPayments() {
  const { language, t } = useLanguage();
  const utils = trpc.useUtils();
  const providersQuery = trpc.delivery.electronicProvidersAdmin.useQuery();
  const failuresQuery = trpc.delivery.tapFailuresAdmin.useQuery(undefined, { refetchInterval: 30000 });
  const [draft, setDraft] = useState<Provider[] | null>(null);
  const paymentConfig = providersQuery.data as ProvidersResponse | undefined;
  const configuredProviders = paymentConfig?.providers ?? [];
  const providers = draft ?? (configuredProviders.length > 0 ? configuredProviders : DEFAULT_PROVIDERS);
  const mutation = trpc.delivery.setElectronicProviders.useMutation({
    onSuccess: async () => {
      await utils.delivery.electronicProvidersAdmin.invalidate();
      setDraft(null);
      toast.success(language === "ar" ? "تم حفظ إعدادات المزودين" : "Provider settings saved");
    },
    onError: (error) => toast.error(error.message),
  });

  const enabledCount = useMemo(() => providers.filter((provider) => provider.enabled).length, [providers]);
  const updateProvider = (code: Provider["code"], patch: Partial<Provider>) => {
    setDraft(providers.map((provider) => (provider.code === code ? { ...provider, ...patch } : provider)));
  };

  if (providersQuery.isLoading) {
    return <AdminLayout><div className="flex min-h-[55vh] items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-[#216596]" /></div></AdminLayout>;
  }

  return (
    <AdminLayout>
      <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-7" dir={language === "ar" ? "rtl" : "ltr"}>
        <section className="overflow-hidden rounded-[28px] bg-[linear-gradient(135deg,#16486b_0%,#216596_55%,#4b8fbb_100%)] p-6 text-white shadow-[0_18px_45px_rgba(33,101,150,0.22)] md:p-8">
          <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <div className="flex items-start gap-4">
              <div className="rounded-2xl bg-white/15 p-3 ring-1 ring-white/20"><CreditCard className="h-7 w-7" /></div>
              <div>
                <h1 className="text-2xl font-black">{t("electronicPaymentsNav")}</h1>
                <p className="mt-1 text-sm text-white/80">{language === "ar" ? "إدارة ربط مزودي الدفع المباشر وإعداداتهم التشغيلية." : "Manage direct payment provider connections and operating settings."}</p>
              </div>
            </div>
            <div className="rounded-2xl bg-white/12 px-4 py-3 text-center ring-1 ring-white/15">
              <p className="text-xs text-white/70">{language === "ar" ? "المزودون المفعّلون" : "Enabled providers"}</p>
              <p className="text-2xl font-black">{enabledCount} / {providers.length}</p>
            </div>
          </div>
        </section>

        {configuredProviders.length === 0 && !draft && (
          <Alert className="border-amber-200 bg-amber-50 text-amber-900">
            <ShieldCheck className="h-4 w-4" />
            <AlertTitle className="font-bold">{language === "ar" ? "أكمل إعداد Tap التجريبي" : "Complete Tap test setup"}</AlertTitle>
            <AlertDescription className="leading-6">
              {language === "ar" ? "لم تُحفظ أي إعدادات مزود بعد. أضف Merchant ID التجريبي ورابط Webhook ثم احفظ الإعدادات؛ سيظل التفعيل محكوماً بالتحقق الخادمي." : "No provider settings have been saved yet. Add the test Merchant ID and webhook URL, then save; activation remains controlled by the server-side readiness check."}
            </AlertDescription>
          </Alert>
        )}

        <Alert className="border-[#f6d7a8] bg-[#fffaf0] text-[#7a4b08]">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle className="font-bold">{language === "ar" ? "تنبيهات عمليات الدفع الفاشلة" : "Failed payment alerts"}</AlertTitle>
          <AlertDescription className="leading-6">
            {failuresQuery.isLoading ? (language === "ar" ? "جارِ تحميل آخر التنبيهات…" : "Loading recent alerts…") : failuresQuery.isError ? (language === "ar" ? "تعذر تحميل تنبيهات الدفع حالياً. تحقق من سجل الخادم." : "Payment alerts could not be loaded. Check the server log.") : failuresQuery.data?.failures?.length ? (language === "ar" ? `يوجد ${failuresQuery.data.failures.length} محاولة دفع فاشلة أو ملغاة تحتاج متابعة.` : `${failuresQuery.data.failures.length} failed or cancelled payment attempts need review.`) : (language === "ar" ? "لا توجد عمليات فاشلة حديثة." : "No recent failed payments.")}
          </AlertDescription>
        </Alert>

        {failuresQuery.data?.failures?.length ? (
          <section className="overflow-hidden rounded-3xl border border-amber-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-amber-100 bg-amber-50 px-5 py-4"><h2 className="font-extrabold text-amber-900">{language === "ar" ? "آخر محاولات Tap الفاشلة" : "Recent Tap failures"}</h2><Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100">{failuresQuery.data.failures.length}</Badge></div>
            <div className="divide-y divide-slate-100">{failuresQuery.data.failures.map((failure) => <div key={failure.id} className="grid gap-2 px-5 py-3 text-sm md:grid-cols-[1fr_auto_auto] md:items-center"><div><p className="font-bold text-slate-800">{failure.orderNumber ? `#${failure.orderNumber}` : `#${failure.orderId}`}</p><p className="text-xs text-slate-500">{failure.failureMessage || (language === "ar" ? "رفض أو فشل غير مفصل من المزود" : "Provider failure without details")}</p></div><span className="font-mono text-xs text-slate-600" dir="ltr">{Number(failure.expectedAmount).toFixed(3)} {failure.currency}</span><span className="text-xs text-slate-500">{new Date(failure.createdAt).toLocaleString(language === "ar" ? "ar-BH" : "en-BH")}</span></div>)}</div>
          </section>
        ) : null}

        <Alert className="border-[#a8d1ec] bg-[#eff9ff] text-[#16486b]">
          <ShieldCheck className="h-4 w-4" />
          <AlertTitle className="font-bold">{language === "ar" ? "ربط آمن قبل التفعيل" : "Secure connection before activation"}</AlertTitle>
          <AlertDescription className="leading-6">
            {language === "ar" ? "تُحفظ هنا الإعدادات غير الحساسة فقط. لا تُفعّل وضع الإنتاج قبل إضافة مفاتيح المزود الرسمية في الإعدادات الآمنة وإكمال اختبار الربط." : "Only non-sensitive settings are saved here. Do not enable live mode before adding official provider keys in secure settings and completing connection tests."}
          </AlertDescription>
        </Alert>

        <div className="grid gap-5 lg:grid-cols-2">
          {providers.map((provider) => {
            const name = language === "ar" ? provider.nameAr : provider.nameEn;
            const tapSecretReady = provider.code !== "tap" || Boolean(
              provider.mode === "test" ? paymentConfig?.tapReadiness?.test : paymentConfig?.tapReadiness?.live,
            );
            return (
              <article key={provider.code} className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md">
                <div className="mb-5 flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="rounded-2xl bg-[#eaf5fb] p-3 text-[#216596]"><CreditCard className="h-5 w-5" /></div>
                    <div><h2 className="font-extrabold text-slate-900">{name}</h2><p className="mt-0.5 text-xs text-slate-500">{provider.code}</p></div>
                  </div>
                  <Badge className={provider.enabled ? "bg-emerald-100 text-emerald-700 hover:bg-emerald-100" : "bg-slate-100 text-slate-600 hover:bg-slate-100"}>{provider.enabled ? (language === "ar" ? "مفعّل" : "Enabled") : (language === "ar" ? "غير مفعّل" : "Disabled")}</Badge>
                </div>
                <div className="mb-4 flex items-center justify-between rounded-2xl bg-slate-50 p-3">
                  <div><p className="text-sm font-bold text-slate-800">{language === "ar" ? "تفعيل المزود" : "Enable provider"}</p><p className="text-xs text-slate-500">{providerHelp[provider.code]}</p></div>
                  <Switch checked={provider.enabled} disabled={!tapSecretReady} onCheckedChange={(enabled) => updateProvider(provider.code, { enabled })} aria-label={`${language === "ar" ? "تفعيل" : "Enable"} ${name}`} />
                </div>
                {provider.code === "tap" && (
                  <div className="mb-4 grid gap-2 sm:grid-cols-2" aria-label={language === "ar" ? "حالة مفاتيح Tap السرية" : "Tap secret readiness"}>
                    {(["test", "live"] as const).map((mode) => {
                      const ready = Boolean(paymentConfig?.tapReadiness?.[mode]);
                      return (
                        <div key={mode} className={`flex items-center justify-between rounded-xl px-3 py-2 text-xs font-bold ring-1 ${ready ? "bg-emerald-50 text-emerald-800 ring-emerald-200" : "bg-slate-50 text-slate-500 ring-slate-200"}`}>
                          <span>{mode === "live" ? (language === "ar" ? "مفتاح الإنتاج Live" : "Live secret") : (language === "ar" ? "مفتاح التجربة Sandbox" : "Sandbox secret")}</span>
                          {ready ? <CheckCircle2 className="h-4 w-4" aria-label="ready" /> : <XCircle className="h-4 w-4" aria-label="missing" />}
                        </div>
                      );
                    })}
                  </div>
                )}
                {provider.code === "tap" && !tapSecretReady && (
                  <p className="-mt-2 mb-4 rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium leading-5 text-amber-800 ring-1 ring-amber-200">
                    {language === "ar" ? `أضف مفتاح ${provider.mode === "live" ? "الإنتاج sk_live_" : "التجربة sk_test_"} عبر إدارة الأسرار أولاً؛ لا تُدخل المفتاح السري في هذه الصفحة.` : `Add the ${provider.mode === "live" ? "sk_live_ production" : "sk_test_ sandbox"} secret through secure settings first; never enter a secret key on this page.`}
                  </p>
                )}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5"><Label>{language === "ar" ? "معرّف التاجر" : "Merchant ID"}</Label><Input value={provider.merchantId} onChange={(event) => updateProvider(provider.code, { merchantId: event.target.value })} placeholder="Merchant ID" /></div>
                  <div className="space-y-1.5"><Label>{language === "ar" ? "وضع الربط" : "Connection mode"}</Label><Select value={provider.mode} onValueChange={(mode: "test" | "live") => updateProvider(provider.code, { mode })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="test">{language === "ar" ? "تجريبي" : "Test"}</SelectItem><SelectItem value="live">{language === "ar" ? "إنتاج" : "Live"}</SelectItem></SelectContent></Select></div>
                  <div className="space-y-1.5 sm:col-span-2"><Label>{language === "ar" ? "المفتاح العام" : "Public key"}</Label><Input dir="ltr" value={provider.publicKey} onChange={(event) => updateProvider(provider.code, { publicKey: event.target.value })} placeholder={provider.code === "tap" ? (provider.mode === "test" ? "pk_test_..." : "pk_live_...") : (language === "ar" ? "اختياري - لا تضع المفتاح السري هنا" : "Optional — never enter a secret key here")} />{provider.code === "tap" && provider.publicKey && !provider.publicKey.startsWith(provider.mode === "test" ? "pk_test_" : "pk_live_") ? <p className="rounded-lg bg-amber-50 px-2 py-1.5 text-xs font-medium text-amber-800 ring-1 ring-amber-200">{language === "ar" ? `المفتاح المدخل غير صالح لهذا الوضع. استخدم مفتاح Tap العام الذي يبدأ بـ ${provider.mode === "test" ? "pk_test_" : "pk_live_"}، وليس sk_...` : `Invalid Tap public key. Use a key starting with ${provider.mode === "test" ? "pk_test_" : "pk_live_"}; never use sk_...`}</p> : null}</div>
                  <div className="space-y-1.5 sm:col-span-2"><Label>{language === "ar" ? "رابط Webhook / Callback" : "Webhook / Callback URL"}</Label><Input type="url" dir="ltr" value={provider.callbackUrl} onChange={(event) => updateProvider(provider.code, { callbackUrl: event.target.value })} placeholder="https://your-domain.com/api/tap/webhook" />{provider.code === "tap" ? <p className="text-xs leading-5 text-slate-500">{language === "ar" ? "استخدم المسار العام الثابت /api/tap/webhook. رابط نتيجة العميل يُدار تلقائياً." : "Use the public /api/tap/webhook path. The customer result URL is managed automatically."}</p> : null}</div>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-slate-500"><span className="flex items-center gap-1.5"><KeyRound className="h-3.5 w-3.5" />{language === "ar" ? "المفاتيح السرية تُدار خارج هذه الصفحة" : "Secret keys are managed outside this page"}</span><span className="flex items-center gap-1"><WifiOff className="h-3.5 w-3.5" />{language === "ar" ? "غير متصل بعد" : "Not connected yet"}</span></div>
              </article>
            );
          })}
        </div>

        <div className="sticky bottom-4 flex justify-end gap-3 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur">
          <Button variant="outline" disabled={!draft || mutation.isPending} onClick={() => setDraft(null)}>{language === "ar" ? "إلغاء التغييرات" : "Discard changes"}</Button>
          <Button className="bg-[#216596] hover:bg-[#16486b]" disabled={!draft || mutation.isPending} onClick={() => mutation.mutate({ providers })}>{mutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}{language === "ar" ? "حفظ الإعدادات" : "Save settings"}</Button>
        </div>
      </div>
    </AdminLayout>
  );
}

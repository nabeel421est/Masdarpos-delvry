import { useMemo, useState } from "react";
import AdminLayout from "@/components/AdminLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  KeyRound,
  Loader2,
  Save,
  ShieldCheck,
  Wifi,
  WifiOff,
  XCircle,
} from "lucide-react";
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

type TapConnectionTest = { mode: "test" | "live"; ok: boolean; at: number };
type TapLogStatus =
  | "all"
  | "pending"
  | "initiated"
  | "authorized"
  | "captured"
  | "failed"
  | "cancelled"
  | "expired";
type TapLogEnvironment = "all" | "test" | "live";

const providerHelp: Record<Provider["code"], string> = {
  benefit_gateway: "تحتاج بيانات التاجر الرسمية من Benefit Payment Gateway.",
  tap: "تحتاج مفاتيح المشروع من Tap Payments.",
  myfatoorah: "تحتاج بيانات حساب الأعمال من MyFatoorah.",
  paytabs: "تحتاج Profile ID والمفاتيح الرسمية من PayTabs.",
};

const DEFAULT_PROVIDERS: Provider[] = [
  {
    code: "benefit_gateway",
    nameAr: "بوابة بنفت",
    nameEn: "Benefit Payment Gateway",
    enabled: false,
    mode: "test",
    merchantId: "",
    publicKey: "",
    callbackUrl: "",
  },
  {
    code: "tap",
    nameAr: "Tap Payments",
    nameEn: "Tap Payments",
    enabled: false,
    mode: "test",
    merchantId: "",
    publicKey: "",
    callbackUrl: "https://delivdash-fptcqsw5.manus.space/api/tap/webhook",
  },
  {
    code: "myfatoorah",
    nameAr: "ماي فاتورة",
    nameEn: "MyFatoorah",
    enabled: false,
    mode: "test",
    merchantId: "",
    publicKey: "",
    callbackUrl: "",
  },
  {
    code: "paytabs",
    nameAr: "باي تابس",
    nameEn: "PayTabs",
    enabled: false,
    mode: "test",
    merchantId: "",
    publicKey: "",
    callbackUrl: "",
  },
];

export default function AdminElectronicPayments() {
  const { language, t } = useLanguage();
  const utils = trpc.useUtils();
  const providersQuery = trpc.delivery.electronicProvidersAdmin.useQuery();
  const failuresQuery = trpc.delivery.tapFailuresAdmin.useQuery(undefined, {
    refetchInterval: 30000,
  });
  const [logStatus, setLogStatus] = useState<TapLogStatus>("all");
  const [logEnvironment, setLogEnvironment] =
    useState<TapLogEnvironment>("all");
  const [logSearch, setLogSearch] = useState("");
  const [domainContent, setDomainContent] = useState("");
  const [domainEditorOpen, setDomainEditorOpen] = useState(false);
  const [tapError, setTapError] = useState<{
    message: string;
    code?: string;
    httpStatus?: number;
  } | null>(null);
  const tapLogInput = useMemo(
    () => ({
      status: logStatus,
      environment: logEnvironment,
      search: logSearch,
    }),
    [logStatus, logEnvironment, logSearch]
  );
  const tapLogsQuery = trpc.delivery.tapPaymentLogsAdmin.useQuery(tapLogInput, {
    refetchInterval: 15000,
  });
  const domainQuery = trpc.delivery.tapDomainAssociationAdmin.useQuery();
  const domainCheckQuery =
    trpc.delivery.tapDomainAssociationCheckAdmin.useQuery(undefined, {
      enabled: false,
    });
  const [draft, setDraft] = useState<Provider[] | null>(null);
  const [lastConnectionTest, setLastConnectionTest] =
    useState<TapConnectionTest | null>(null);
  const paymentConfig = providersQuery.data as ProvidersResponse | undefined;
  const configuredProviders = paymentConfig?.providers ?? [];
  const providers =
    draft ??
    (configuredProviders.length > 0 ? configuredProviders : DEFAULT_PROVIDERS);
  const mutation = trpc.delivery.setElectronicProviders.useMutation({
    onSuccess: async () => {
      await utils.delivery.electronicProvidersAdmin.invalidate();
      setDraft(null);
      toast.success(
        language === "ar"
          ? "تم حفظ إعدادات المزودين"
          : "Provider settings saved"
      );
    },
    onError: error => toast.error(error.message),
  });
  const connectionTestMutation = trpc.delivery.testTapConnection.useMutation({
    onSuccess: result => {
      setLastConnectionTest({
        mode: result.environment,
        ok: true,
        at: Date.now(),
      });
      toast.success(
        language === "ar"
          ? "تم الاتصال بخوادم Tap بنجاح دون إنشاء عملية دفع"
          : "Tap connection verified without creating a payment"
      );
    },
    onError: error => {
      setLastConnectionTest(previous =>
        previous ? { ...previous, ok: false, at: Date.now() } : null
      );
      setTapError({
        message: error.message,
        code: error.data?.code,
        httpStatus: error.data?.httpStatus,
      });
    },
  });
  const domainMutation = trpc.delivery.setTapDomainAssociation.useMutation({
    onSuccess: async () => {
      await utils.delivery.tapDomainAssociationAdmin.invalidate();
      setDomainEditorOpen(false);
      toast.success(
        language === "ar"
          ? "تم حفظ ملف تحقق نطاق Apple Pay"
          : "Apple Pay domain association saved"
      );
    },
    onError: error => toast.error(error.message),
  });

  const enabledCount = useMemo(
    () => providers.filter(provider => provider.enabled).length,
    [providers]
  );
  const updateProvider = (code: Provider["code"], patch: Partial<Provider>) => {
    setDraft(
      providers.map(provider =>
        provider.code === code ? { ...provider, ...patch } : provider
      )
    );
    if (code === "tap") setLastConnectionTest(null);
  };
  const tapProvider = providers.find(provider => provider.code === "tap");
  const testTap = () => {
    if (!tapProvider) return;
    connectionTestMutation.mutate({
      mode: tapProvider.mode,
      merchantId: tapProvider.merchantId.trim(),
      publicKey: tapProvider.publicKey.trim(),
      callbackUrl: tapProvider.callbackUrl.trim(),
    });
  };

  if (providersQuery.isLoading) {
    return (
      <AdminLayout>
        <div className="flex min-h-[55vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-[#216596]" />
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <div
        className="mx-auto max-w-6xl space-y-6 p-4 md:p-7"
        dir={language === "ar" ? "rtl" : "ltr"}
      >
        <section className="overflow-hidden rounded-[28px] bg-[linear-gradient(135deg,#16486b_0%,#216596_55%,#4b8fbb_100%)] p-6 text-white shadow-[0_18px_45px_rgba(33,101,150,0.22)] md:p-8">
          <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <div className="flex items-start gap-4">
              <div className="rounded-2xl bg-white/15 p-3 ring-1 ring-white/20">
                <CreditCard className="h-7 w-7" />
              </div>
              <div>
                <h1 className="text-2xl font-black">
                  {t("electronicPaymentsNav")}
                </h1>
                <p className="mt-1 text-sm text-white/80">
                  {language === "ar"
                    ? "إدارة ربط مزودي الدفع المباشر وإعداداتهم التشغيلية."
                    : "Manage direct payment provider connections and operating settings."}
                </p>
              </div>
            </div>
            <div className="rounded-2xl bg-white/12 px-4 py-3 text-center ring-1 ring-white/15">
              <p className="text-xs text-white/70">
                {language === "ar" ? "المزودون المفعّلون" : "Enabled providers"}
              </p>
              <p className="text-2xl font-black">
                {enabledCount} / {providers.length}
              </p>
            </div>
          </div>
        </section>

        {configuredProviders.length === 0 && !draft && (
          <Alert className="border-amber-200 bg-amber-50 text-amber-900">
            <ShieldCheck className="h-4 w-4" />
            <AlertTitle className="font-bold">
              {language === "ar"
                ? "أكمل إعداد Tap التجريبي"
                : "Complete Tap test setup"}
            </AlertTitle>
            <AlertDescription className="leading-6">
              {language === "ar"
                ? "لم تُحفظ أي إعدادات مزود بعد. أضف Merchant ID التجريبي ورابط Webhook ثم احفظ الإعدادات؛ سيظل التفعيل محكوماً بالتحقق الخادمي."
                : "No provider settings have been saved yet. Add the test Merchant ID and webhook URL, then save; activation remains controlled by the server-side readiness check."}
            </AlertDescription>
          </Alert>
        )}

        <Alert className="border-[#f6d7a8] bg-[#fffaf0] text-[#7a4b08]">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle className="font-bold">
            {language === "ar"
              ? "تنبيهات عمليات الدفع الفاشلة"
              : "Failed payment alerts"}
          </AlertTitle>
          <AlertDescription className="leading-6">
            {failuresQuery.isLoading
              ? language === "ar"
                ? "جارِ تحميل آخر التنبيهات…"
                : "Loading recent alerts…"
              : failuresQuery.isError
                ? language === "ar"
                  ? "تعذر تحميل تنبيهات الدفع حالياً. تحقق من سجل الخادم."
                  : "Payment alerts could not be loaded. Check the server log."
                : failuresQuery.data?.failures?.length
                  ? language === "ar"
                    ? `يوجد ${failuresQuery.data.failures.length} محاولة دفع فاشلة أو ملغاة تحتاج متابعة.`
                    : `${failuresQuery.data.failures.length} failed or cancelled payment attempts need review.`
                  : language === "ar"
                    ? "لا توجد عمليات فاشلة حديثة."
                    : "No recent failed payments."}
          </AlertDescription>
        </Alert>

        {failuresQuery.data?.failures?.length ? (
          <section className="overflow-hidden rounded-3xl border border-amber-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-amber-100 bg-amber-50 px-5 py-4">
              <h2 className="font-extrabold text-amber-900">
                {language === "ar"
                  ? "آخر محاولات Tap الفاشلة"
                  : "Recent Tap failures"}
              </h2>
              <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100">
                {failuresQuery.data.failures.length}
              </Badge>
            </div>
            <div className="divide-y divide-slate-100">
              {failuresQuery.data.failures.map(failure => (
                <div
                  key={failure.id}
                  className="grid gap-2 px-5 py-3 text-sm md:grid-cols-[1fr_auto_auto] md:items-center"
                >
                  <div>
                    <p className="font-bold text-slate-800">
                      {failure.orderNumber
                        ? `#${failure.orderNumber}`
                        : `#${failure.orderId}`}
                    </p>
                    <p className="text-xs text-slate-500">
                      {failure.failureMessage ||
                        (language === "ar"
                          ? "رفض أو فشل غير مفصل من المزود"
                          : "Provider failure without details")}
                    </p>
                  </div>
                  <span className="font-mono text-xs text-slate-600" dir="ltr">
                    {Number(failure.expectedAmount).toFixed(3)}{" "}
                    {failure.currency}
                  </span>
                  <span className="text-xs text-slate-500">
                    {new Date(failure.createdAt).toLocaleString(
                      language === "ar" ? "ar-BH" : "en-BH"
                    )}
                  </span>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50 px-5 py-4">
            <div>
              <h2 className="font-extrabold text-slate-900">
                {language === "ar"
                  ? "سجل عمليات Tap الأخيرة"
                  : "Latest Tap payment activity"}
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                {language === "ar"
                  ? "تحديث تلقائي للحالات دون عرض أسرار أو بيانات بطاقة."
                  : "Automatically refreshed statuses without exposing secrets or card data."}
              </p>
            </div>
            <Badge className="bg-[#eaf5fb] text-[#216596] hover:bg-[#eaf5fb]">
              {tapLogsQuery.data?.transactions?.length ?? 0}
            </Badge>
          </div>
          <div className="grid gap-3 border-b border-slate-100 bg-white px-5 py-4 md:grid-cols-[1.4fr_1fr_1fr_auto]">
            <Input
              value={logSearch}
              onChange={event => setLogSearch(event.target.value)}
              placeholder={
                language === "ar"
                  ? "بحث برقم الطلب أو Charge أو رمز الخطأ"
                  : "Search order, Charge, or error code"
              }
            />
            <Select
              value={logStatus}
              onValueChange={(value: TapLogStatus) => setLogStatus(value)}
            >
              <SelectTrigger>
                <SelectValue
                  placeholder={language === "ar" ? "الحالة" : "Status"}
                />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">
                  {language === "ar" ? "كل الحالات" : "All statuses"}
                </SelectItem>
                <SelectItem value="captured">
                  {language === "ar"
                    ? "ناجحة / مكتملة"
                    : "Successful / captured"}
                </SelectItem>
                <SelectItem value="failed">
                  {language === "ar" ? "فاشلة" : "Failed"}
                </SelectItem>
                <SelectItem value="cancelled">
                  {language === "ar" ? "ملغاة" : "Cancelled"}
                </SelectItem>
                <SelectItem value="pending">
                  {language === "ar" ? "معلّقة" : "Pending"}
                </SelectItem>
              </SelectContent>
            </Select>
            <Select
              value={logEnvironment}
              onValueChange={(value: TapLogEnvironment) =>
                setLogEnvironment(value)
              }
            >
              <SelectTrigger>
                <SelectValue
                  placeholder={language === "ar" ? "البيئة" : "Environment"}
                />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">
                  {language === "ar" ? "كل البيئات" : "All environments"}
                </SelectItem>
                <SelectItem value="test">Sandbox</SelectItem>
                <SelectItem value="live">Live</SelectItem>
              </SelectContent>
            </Select>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setLogSearch("");
                setLogStatus("all");
                setLogEnvironment("all");
              }}
            >
              {language === "ar" ? "مسح الفلاتر" : "Clear filters"}
            </Button>
          </div>
          {tapLogsQuery.isLoading ? (
            <div className="flex items-center justify-center gap-2 px-5 py-8 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              {language === "ar" ? "جارِ تحميل السجل…" : "Loading activity…"}
            </div>
          ) : tapLogsQuery.data?.transactions?.length ? (
            <div className="divide-y divide-slate-100">
              {tapLogsQuery.data.transactions.map(transaction => {
                const status = transaction.status;
                const statusLabel: Record<string, string> =
                  language === "ar"
                    ? {
                        pending: "معلّقة",
                        initiated: "بدأت",
                        authorized: "مصرّح بها",
                        captured: "مكتملة",
                        failed: "فاشلة",
                        cancelled: "ملغاة",
                        expired: "منتهية",
                      }
                    : {
                        pending: "Pending",
                        initiated: "Initiated",
                        authorized: "Authorized",
                        captured: "Captured",
                        failed: "Failed",
                        cancelled: "Cancelled",
                        expired: "Expired",
                      };
                const statusClass =
                  status === "captured"
                    ? "bg-emerald-100 text-emerald-700"
                    : status === "failed" ||
                        status === "cancelled" ||
                        status === "expired"
                      ? "bg-rose-100 text-rose-700"
                      : "bg-amber-100 text-amber-800";
                return (
                  <div
                    key={transaction.id}
                    className="grid gap-3 px-5 py-3 text-sm md:grid-cols-[1.2fr_auto_auto_1.3fr] md:items-center"
                  >
                    <div>
                      <p className="font-bold text-slate-800">
                        {transaction.orderNumber
                          ? `#${transaction.orderNumber}`
                          : `#${transaction.orderId}`}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {transaction.providerChargeId
                          ? `Charge: ${transaction.providerChargeId}`
                          : transaction.failureMessage ||
                            (language === "ar"
                              ? "بانتظار نتيجة Tap"
                              : "Waiting for Tap result")}
                      </p>
                    </div>
                    <span
                      className={`w-fit rounded-full px-2.5 py-1 text-xs font-bold ${statusClass}`}
                    >
                      {statusLabel[status] ?? status}
                    </span>
                    <span
                      className="font-mono text-xs text-slate-600"
                      dir="ltr"
                    >
                      {Number(transaction.expectedAmount).toFixed(3)}{" "}
                      {transaction.currency}
                    </span>
                    <span className="text-xs text-slate-500 md:text-end">
                      {transaction.environment === "live" ? "Live" : "Sandbox"}{" "}
                      ·{" "}
                      {new Date(transaction.createdAt).toLocaleString(
                        language === "ar" ? "ar-BH" : "en-BH"
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="px-5 py-8 text-center text-sm text-slate-500">
              {language === "ar"
                ? "لا توجد عمليات Tap مسجلة بعد."
                : "No Tap payment activity yet."}
            </div>
          )}
        </section>

        <section className="rounded-3xl border border-[#c9deed] bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-extrabold text-slate-900">
                {language === "ar"
                  ? "ملف تحقق نطاق Apple Pay"
                  : "Apple Pay domain verification file"}
              </h2>
              <p className="mt-1 max-w-3xl text-xs leading-5 text-slate-500">
                {language === "ar"
                  ? "الصق المحتوى الذي أرسلته Tap واحفظه مباشرة. سيُخدم تلقائياً من المسار العام المطلوب دون كشفه في بقية لوحة الإدارة."
                  : "Paste the exact file content supplied by Tap and save it directly. It will be served from the required public path without exposing it elsewhere in the admin."}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Badge
                className={
                  domainQuery.data?.configured
                    ? "bg-emerald-100 text-emerald-700 hover:bg-emerald-100"
                    : "bg-amber-100 text-amber-800 hover:bg-amber-100"
                }
              >
                {domainQuery.data?.configured
                  ? language === "ar"
                    ? "محفوظ"
                    : "Configured"
                  : language === "ar"
                    ? "غير محفوظ"
                    : "Not configured"}
              </Badge>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setDomainContent("");
                  setDomainEditorOpen(true);
                }}
              >
                {language === "ar" ? "لصق / تعديل الملف" : "Paste / edit file"}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={domainCheckQuery.isFetching}
                onClick={async () => {
                  const result = await domainCheckQuery.refetch();
                  if (result.data?.ok) {
                    toast.success(
                      language === "ar"
                        ? `تم التحقق بنجاح — HTTP ${result.data.status}`
                        : `Verified successfully — HTTP ${result.data.status}`
                    );
                  } else {
                    toast.error(
                      language === "ar"
                        ? `فشل التحقق: ${result.data?.reason ?? "غير متاح"}`
                        : `Verification failed: ${result.data?.reason ?? "unavailable"}`
                    );
                  }
                }}
              >
                {domainCheckQuery.isFetching ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Wifi className="h-4 w-4" />
                )}
                {language === "ar" ? "فحص الرابط الآن" : "Check URL now"}
              </Button>
            </div>
          </div>
          {domainCheckQuery.data ? (
            <div
              className={`mt-4 grid gap-2 rounded-2xl p-3 text-xs sm:grid-cols-4 ${domainCheckQuery.data.ok ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800"}`}
              aria-live="polite"
            >
              <span>
                <b>{language === "ar" ? "النطاق: " : "Domain: "}</b>
                <span dir="ltr">{domainCheckQuery.data.domain ?? "—"}</span>
              </span>
              <span>
                <b>HTTP: </b>
                {domainCheckQuery.data.status ?? "—"}
              </span>
              <span>
                <b>{language === "ar" ? "النوع: " : "Type: "}</b>
                {domainCheckQuery.data.contentType || "—"}
              </span>
              <span>
                <b>{language === "ar" ? "النتيجة: " : "Result: "}</b>
                {domainCheckQuery.data.ok
                  ? language === "ar"
                    ? `صالح (${domainCheckQuery.data.length} حرف)`
                    : `Valid (${domainCheckQuery.data.length} chars)`
                  : domainCheckQuery.data.reason || "—"}
              </span>
            </div>
          ) : null}
          <p
            className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-xs font-mono text-slate-600"
            dir="ltr"
          >
            /.well-known/apple-developer-merchantid-domain-association
          </p>
        </section>

        <Alert className="border-[#a8d1ec] bg-[#eff9ff] text-[#16486b]">
          <ShieldCheck className="h-4 w-4" />
          <AlertTitle className="font-bold">
            {language === "ar"
              ? "ربط آمن قبل التفعيل"
              : "Secure connection before activation"}
          </AlertTitle>
          <AlertDescription className="leading-6">
            {language === "ar"
              ? "تُحفظ هنا الإعدادات غير الحساسة فقط. لا تُفعّل وضع الإنتاج قبل إضافة مفاتيح المزود الرسمية في الإعدادات الآمنة وإكمال اختبار الربط."
              : "Only non-sensitive settings are saved here. Do not enable live mode before adding official provider keys in secure settings and completing connection tests."}
          </AlertDescription>
        </Alert>

        <div className="grid gap-5 lg:grid-cols-2">
          {providers.map(provider => {
            const name = language === "ar" ? provider.nameAr : provider.nameEn;
            const tapSecretReady =
              provider.code !== "tap" ||
              Boolean(
                provider.mode === "test"
                  ? paymentConfig?.tapReadiness?.test
                  : paymentConfig?.tapReadiness?.live
              );
            return (
              <article
                key={provider.code}
                className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md"
              >
                <div className="mb-5 flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="rounded-2xl bg-[#eaf5fb] p-3 text-[#216596]">
                      <CreditCard className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="font-extrabold text-slate-900">{name}</h2>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {provider.code}
                      </p>
                    </div>
                  </div>
                  <Badge
                    className={
                      provider.enabled
                        ? "bg-emerald-100 text-emerald-700 hover:bg-emerald-100"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-100"
                    }
                  >
                    {provider.enabled
                      ? language === "ar"
                        ? "مفعّل"
                        : "Enabled"
                      : language === "ar"
                        ? "غير مفعّل"
                        : "Disabled"}
                  </Badge>
                </div>
                <div className="mb-4 flex items-center justify-between rounded-2xl bg-slate-50 p-3">
                  <div>
                    <p className="text-sm font-bold text-slate-800">
                      {language === "ar" ? "تفعيل المزود" : "Enable provider"}
                    </p>
                    <p className="text-xs text-slate-500">
                      {providerHelp[provider.code]}
                    </p>
                  </div>
                  <Switch
                    checked={provider.enabled}
                    disabled={!tapSecretReady}
                    onCheckedChange={enabled =>
                      updateProvider(provider.code, { enabled })
                    }
                    aria-label={`${language === "ar" ? "تفعيل" : "Enable"} ${name}`}
                  />
                </div>
                {provider.code === "tap" && (
                  <div
                    className="mb-4 grid gap-2 sm:grid-cols-2"
                    aria-label={
                      language === "ar"
                        ? "حالة مفاتيح Tap السرية"
                        : "Tap secret readiness"
                    }
                  >
                    {(["test", "live"] as const).map(mode => {
                      const ready = Boolean(
                        paymentConfig?.tapReadiness?.[mode]
                      );
                      return (
                        <div
                          key={mode}
                          className={`flex items-center justify-between rounded-xl px-3 py-2 text-xs font-bold ring-1 ${ready ? "bg-emerald-50 text-emerald-800 ring-emerald-200" : "bg-slate-50 text-slate-500 ring-slate-200"}`}
                        >
                          <span>
                            {mode === "live"
                              ? language === "ar"
                                ? "مفتاح الإنتاج Live"
                                : "Live secret"
                              : language === "ar"
                                ? "مفتاح التجربة Sandbox"
                                : "Sandbox secret"}
                          </span>
                          {ready ? (
                            <CheckCircle2
                              className="h-4 w-4"
                              aria-label="ready"
                            />
                          ) : (
                            <XCircle className="h-4 w-4" aria-label="missing" />
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
                {provider.code === "tap" && !tapSecretReady && (
                  <p className="-mt-2 mb-4 rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium leading-5 text-amber-800 ring-1 ring-amber-200">
                    {language === "ar"
                      ? `أضف مفتاح ${provider.mode === "live" ? "الإنتاج sk_live_" : "التجربة sk_test_"} عبر إدارة الأسرار أولاً؛ لا تُدخل المفتاح السري في هذه الصفحة.`
                      : `Add the ${provider.mode === "live" ? "sk_live_ production" : "sk_test_ sandbox"} secret through secure settings first; never enter a secret key on this page.`}
                  </p>
                )}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>
                      {language === "ar" ? "معرّف التاجر" : "Merchant ID"}
                    </Label>
                    <Input
                      value={provider.merchantId}
                      onChange={event =>
                        updateProvider(provider.code, {
                          merchantId: event.target.value,
                        })
                      }
                      placeholder="Merchant ID"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>
                      {language === "ar" ? "وضع الربط" : "Connection mode"}
                    </Label>
                    <Select
                      value={provider.mode}
                      onValueChange={(mode: "test" | "live") =>
                        updateProvider(provider.code, { mode })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="test">
                          {language === "ar" ? "تجريبي" : "Test"}
                        </SelectItem>
                        <SelectItem value="live">
                          {language === "ar" ? "إنتاج" : "Live"}
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label>
                      {language === "ar" ? "المفتاح العام" : "Public key"}
                    </Label>
                    <Input
                      dir="ltr"
                      value={provider.publicKey}
                      onChange={event =>
                        updateProvider(provider.code, {
                          publicKey: event.target.value,
                        })
                      }
                      placeholder={
                        provider.code === "tap"
                          ? provider.mode === "test"
                            ? "pk_test_..."
                            : "pk_live_..."
                          : language === "ar"
                            ? "اختياري - لا تضع المفتاح السري هنا"
                            : "Optional — never enter a secret key here"
                      }
                    />
                    {provider.code === "tap" &&
                    provider.publicKey &&
                    !provider.publicKey.startsWith(
                      provider.mode === "test" ? "pk_test_" : "pk_live_"
                    ) ? (
                      <p className="rounded-lg bg-amber-50 px-2 py-1.5 text-xs font-medium text-amber-800 ring-1 ring-amber-200">
                        {language === "ar"
                          ? `المفتاح المدخل غير صالح لهذا الوضع. استخدم مفتاح Tap العام الذي يبدأ بـ ${provider.mode === "test" ? "pk_test_" : "pk_live_"}، وليس sk_...`
                          : `Invalid Tap public key. Use a key starting with ${provider.mode === "test" ? "pk_test_" : "pk_live_"}; never use sk_...`}
                      </p>
                    ) : null}
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label>
                      {language === "ar"
                        ? "رابط Webhook / Callback"
                        : "Webhook / Callback URL"}
                    </Label>
                    <Input
                      type="url"
                      dir="ltr"
                      value={provider.callbackUrl}
                      onChange={event =>
                        updateProvider(provider.code, {
                          callbackUrl: event.target.value,
                        })
                      }
                      placeholder="https://your-domain.com/api/tap/webhook"
                    />
                    {provider.code === "tap" ? (
                      <p className="text-xs leading-5 text-slate-500">
                        {language === "ar"
                          ? "استخدم المسار العام الثابت /api/tap/webhook. رابط نتيجة العميل يُدار تلقائياً."
                          : "Use the public /api/tap/webhook path. The customer result URL is managed automatically."}
                      </p>
                    ) : null}
                  </div>
                </div>
                {provider.code === "tap" ? (
                  <div className="mt-4 rounded-2xl border border-[#c9deed] bg-[#f7fcff] p-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-bold text-[#16486b]">
                          {language === "ar"
                            ? "اختبار الاتصال قبل الحفظ"
                            : "Test connection before saving"}
                        </p>
                        <p className="mt-1 text-xs leading-5 text-slate-500">
                          {language === "ar"
                            ? "يتحقق من المفتاح السري وواجهة Tap عبر طلب قراءة فقط، ولا ينشئ عملية خصم."
                            : "Uses a read-only Tap request to validate the secret; it never creates a charge."}
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={testTap}
                        disabled={
                          connectionTestMutation.isPending ||
                          !provider.merchantId.trim() ||
                          !provider.publicKey.trim() ||
                          !provider.callbackUrl.trim()
                        }
                        className="border-[#8ab8d8] text-[#216596] hover:bg-[#eaf5fb]"
                      >
                        {connectionTestMutation.isPending ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Wifi className="h-4 w-4" />
                        )}
                        {connectionTestMutation.isPending
                          ? language === "ar"
                            ? "جارِ الاختبار…"
                            : "Testing…"
                          : language === "ar"
                            ? "اختبار اتصال Tap"
                            : "Test Tap connection"}
                      </Button>
                    </div>
                    {lastConnectionTest?.mode === provider.mode ? (
                      <p
                        aria-live="polite"
                        className={`mt-2 text-xs font-bold ${lastConnectionTest.ok ? "text-emerald-700" : "text-rose-700"}`}
                      >
                        {lastConnectionTest.ok
                          ? language === "ar"
                            ? `تم التحقق بنجاح في ${new Date(lastConnectionTest.at).toLocaleTimeString("ar-BH")}`
                            : `Verified at ${new Date(lastConnectionTest.at).toLocaleTimeString()}`
                          : language === "ar"
                            ? "فشل آخر اختبار اتصال؛ راجع الرسالة الظاهرة."
                            : "The last connection test failed; review the message above."}
                      </p>
                    ) : null}
                  </div>
                ) : null}
                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-slate-500">
                  <span className="flex items-center gap-1.5">
                    <KeyRound className="h-3.5 w-3.5" />
                    {language === "ar"
                      ? "المفاتيح السرية تُدار خارج هذه الصفحة"
                      : "Secret keys are managed outside this page"}
                  </span>
                  <span className="flex items-center gap-1">
                    <WifiOff className="h-3.5 w-3.5" />
                    {language === "ar" ? "غير متصل بعد" : "Not connected yet"}
                  </span>
                </div>
              </article>
            );
          })}
        </div>

        <div className="sticky bottom-4 flex justify-end gap-3 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur">
          <Button
            variant="outline"
            disabled={!draft || mutation.isPending}
            onClick={() => setDraft(null)}
          >
            {language === "ar" ? "إلغاء التغييرات" : "Discard changes"}
          </Button>
          <Button
            className="bg-[#216596] hover:bg-[#16486b]"
            disabled={!draft || mutation.isPending}
            onClick={() => mutation.mutate({ providers })}
          >
            {mutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            {mutation.isPending
              ? language === "ar"
                ? "جارِ حفظ الإعدادات…"
                : "Saving settings…"
              : language === "ar"
                ? "حفظ الإعدادات"
                : "Save settings"}
          </Button>
        </div>
        <Dialog open={domainEditorOpen} onOpenChange={setDomainEditorOpen}>
          <DialogContent
            dir={language === "ar" ? "rtl" : "ltr"}
            className="max-w-2xl"
          >
            <DialogHeader>
              <DialogTitle>
                {language === "ar"
                  ? "لصق ملف تحقق نطاق Apple Pay"
                  : "Paste Apple Pay domain association"}
              </DialogTitle>
              <DialogDescription>
                {language === "ar"
                  ? "الصق المحتوى الأصلي الذي استلمته من Tap كما هو دون إضافة علامات أو تنسيق."
                  : "Paste the exact content supplied by Tap without adding markers or formatting."}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2">
              <Label>
                {language === "ar" ? "محتوى الملف" : "File content"}
              </Label>
              <Textarea
                dir="ltr"
                value={domainContent}
                onChange={event => setDomainContent(event.target.value)}
                rows={12}
                className="font-mono text-xs"
                placeholder="apple-developer-merchantid-domain-association"
              />
              <p className="text-xs leading-5 text-slate-500">
                {language === "ar"
                  ? "سيصبح متاحاً عبر /.well-known/apple-developer-merchantid-domain-association بعد الحفظ."
                  : "After saving, it will be available at /.well-known/apple-developer-merchantid-domain-association."}
              </p>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDomainEditorOpen(false)}
              >
                {language === "ar" ? "إلغاء" : "Cancel"}
              </Button>
              <Button
                type="button"
                className="bg-[#216596] hover:bg-[#16486b]"
                disabled={
                  domainMutation.isPending || domainContent.trim().length < 20
                }
                onClick={() =>
                  domainMutation.mutate({ content: domainContent })
                }
              >
                {domainMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                {domainMutation.isPending
                  ? language === "ar"
                    ? "جارِ الحفظ…"
                    : "Saving…"
                  : language === "ar"
                    ? "حفظ الملف"
                    : "Save file"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <Dialog
          open={Boolean(tapError)}
          onOpenChange={open => {
            if (!open) setTapError(null);
          }}
        >
          <DialogContent
            dir={language === "ar" ? "rtl" : "ltr"}
            className="max-w-lg"
          >
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-rose-700">
                <XCircle className="h-5 w-5" />
                {language === "ar"
                  ? "فشل اختبار الاتصال بخوادم Tap"
                  : "Tap connection test failed"}
              </DialogTitle>
              <DialogDescription>
                {language === "ar"
                  ? "لم يتم إنشاء أي عملية دفع. راجع التفاصيل التالية قبل إعادة الاختبار."
                  : "No payment was created. Review the details below before retrying."}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
              <p className="font-semibold leading-6">{tapError?.message}</p>
              {tapError?.code ? (
                <p>
                  <span className="font-bold">
                    {language === "ar" ? "نوع الخطأ:" : "Error type:"}
                  </span>{" "}
                  <span dir="ltr">{tapError.code}</span>
                </p>
              ) : null}
              {tapError?.httpStatus ? (
                <p>
                  <span className="font-bold">HTTP:</span>{" "}
                  <span dir="ltr">{tapError.httpStatus}</span>
                </p>
              ) : null}
            </div>
            <DialogFooter>
              <Button type="button" onClick={() => setTapError(null)}>
                {language === "ar" ? "إغلاق" : "Close"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </AdminLayout>
  );
}

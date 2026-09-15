import AdminLayout from "@/components/AdminLayout";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useLanguage } from "@/contexts/LanguageContext";
import { trpc } from "@/lib/trpc";
import {
  Activity,
  AlertTriangle,
  Boxes,
  Building2,
  CheckCircle2,
  CircleDollarSign,
  CreditCard,
  FileClock,
  Layers3,
  Loader2,
  PackageCheck,
  Plus,
  RefreshCw,
  ServerCog,
  Settings2,
  ShieldCheck,
  Sparkles,
  Users,
  XCircle,
} from "lucide-react";
import { FormEvent, useMemo, useState } from "react";
import { toast } from "sonner";

const statusClass: Record<string, string> = {
  active: "border-emerald-200 bg-emerald-50 text-emerald-700",
  trialing: "border-sky-200 bg-sky-50 text-sky-700",
  provisioning: "border-violet-200 bg-violet-50 text-violet-700",
  open: "border-amber-200 bg-amber-50 text-amber-700",
  grace: "border-amber-200 bg-amber-50 text-amber-700",
  past_due: "border-rose-200 bg-rose-50 text-rose-700",
  failed: "border-rose-200 bg-rose-50 text-rose-700",
  suspended: "border-slate-200 bg-slate-100 text-slate-600",
  cancelled: "border-slate-200 bg-slate-100 text-slate-600",
  archived: "border-slate-200 bg-slate-100 text-slate-600",
  paid: "border-emerald-200 bg-emerald-50 text-emerald-700",
};

const statusLabelsAr: Record<string, string> = {
  active: "نشط",
  trialing: "تجريبي",
  provisioning: "قيد التجهيز",
  open: "مفتوحة",
  grace: "فترة سماح",
  past_due: "متأخر",
  failed: "فشل",
  suspended: "موقوف",
  cancelled: "ملغي",
  archived: "مؤرشف",
  paid: "مدفوعة",
  draft: "مسودة",
  void: "ملغاة",
  uncollectible: "متعذرة التحصيل",
};

function StatusBadge({ status, language }: { status: string; language: "ar" | "en" }) {
  return (
    <Badge variant="outline" className={statusClass[status] ?? "border-slate-200 bg-slate-50 text-slate-600"}>
      {language === "ar" ? statusLabelsAr[status] ?? status : status.replaceAll("_", " ")}
    </Badge>
  );
}

function formatDate(value: Date | string | number | null | undefined, language: "ar" | "en") {
  if (!value) return "—";
  return new Date(value).toLocaleString(language === "ar" ? "ar-BH" : "en-BH", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="flex min-h-44 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 px-6 text-center">
      <Boxes className="mb-3 h-8 w-8 text-slate-300" />
      <p className="font-extrabold text-slate-700">{title}</p>
      <p className="mt-1 max-w-md text-sm leading-6 text-slate-500">{description}</p>
    </div>
  );
}

function FormActions({ pending, onCancel, label }: { pending: boolean; onCancel: () => void; label: string }) {
  return (
    <DialogFooter className="gap-2 sm:gap-2">
      <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>إلغاء</Button>
      <Button type="submit" className="bg-[#216596] hover:bg-[#16486b]" disabled={pending}>
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
        {label}
      </Button>
    </DialogFooter>
  );
}

export default function AdminSubscriptions() {
  const { language } = useLanguage();
  const ar = language === "ar";
  const utils = trpc.useUtils();
  const summaryQuery = trpc.subscriptions.summary.useQuery();
  const readinessQuery = trpc.subscriptions.billingReadiness.useQuery();
  const tenantsQuery = trpc.subscriptions.tenants.list.useQuery();
  const instancesQuery = trpc.subscriptions.instances.list.useQuery();
  const assignableAdminsQuery = trpc.subscriptions.instances.assignableAdmins.useQuery();
  const sectionsQuery = trpc.subscriptions.catalog.sections.useQuery();
  const servicesQuery = trpc.subscriptions.catalog.services.useQuery();
  const plansQuery = trpc.subscriptions.plans.list.useQuery();
  const subscriptionsQuery = trpc.subscriptions.subscriptions.list.useQuery();
  const invoicesQuery = trpc.subscriptions.invoices.list.useQuery({ limit: 100 });
  const auditQuery = trpc.subscriptions.audit.list.useQuery({ limit: 100 });
  const webhookEventsQuery = trpc.subscriptions.webhookEvents.list.useQuery({ limit: 100 });

  const [tenantDialog, setTenantDialog] = useState(false);
  const [instanceDialog, setInstanceDialog] = useState(false);
  const [sectionDialog, setSectionDialog] = useState(false);
  const [serviceDialog, setServiceDialog] = useState(false);
  const [planDialog, setPlanDialog] = useState(false);
  const [freeSubscriptionDialog, setFreeSubscriptionDialog] = useState(false);
  const [paidSubscriptionDialog, setPaidSubscriptionDialog] = useState(false);
  const [planServicesDialog, setPlanServicesDialog] = useState(false);
  const [selectedPlanId, setSelectedPlanId] = useState<number | null>(null);
  const [selectedPlanServices, setSelectedPlanServices] = useState<number[]>([]);
  const [planInterval, setPlanInterval] = useState<"free" | "month" | "year">("free");
  const [selectedTenantId, setSelectedTenantId] = useState<string>("");
  const [instanceTenantId, setInstanceTenantId] = useState<string>("");
  const [instanceOwnerAdminId, setInstanceOwnerAdminId] = useState<string>("unassigned");
  const [serviceSectionId, setServiceSectionId] = useState<string>("");
  const [freeInstanceId, setFreeInstanceId] = useState<string>("");
  const [freePlanId, setFreePlanId] = useState<string>("");
  const [paidTenantId, setPaidTenantId] = useState<string>("");
  const [paidInstanceId, setPaidInstanceId] = useState<string>("");
  const [paidPlanId, setPaidPlanId] = useState<string>("");
  const [instanceOverridesDialog, setInstanceOverridesDialog] = useState(false);
  const [selectedOverrideInstanceId, setSelectedOverrideInstanceId] = useState<number | null>(null);
  const instanceOverridesQuery = trpc.subscriptions.overrides.listByInstance.useQuery(
    { instanceId: selectedOverrideInstanceId ?? 1 },
    { enabled: instanceOverridesDialog && selectedOverrideInstanceId !== null },
  );

  const refreshAll = async () => {
    await Promise.all([
      utils.subscriptions.summary.invalidate(),
      utils.subscriptions.tenants.list.invalidate(),
      utils.subscriptions.instances.list.invalidate(),
      utils.subscriptions.catalog.sections.invalidate(),
      utils.subscriptions.catalog.services.invalidate(),
      utils.subscriptions.plans.list.invalidate(),
      utils.subscriptions.subscriptions.list.invalidate(),
      utils.subscriptions.invoices.list.invalidate(),
      utils.subscriptions.audit.list.invalidate(),
      utils.subscriptions.webhookEvents.list.invalidate(),
    ]);
  };

  const mutationOptions = (message: string, close?: () => void) => ({
    onSuccess: async () => {
      close?.();
      await refreshAll();
      toast.success(message);
    },
    onError: (error: { message: string }) => toast.error(error.message),
  });

  const createTenant = trpc.subscriptions.tenants.create.useMutation(
    mutationOptions(ar ? "تم إنشاء حساب العميل" : "Tenant account created", () => setTenantDialog(false)),
  );
  const updateTenant = trpc.subscriptions.tenants.update.useMutation(mutationOptions(ar ? "تم تحديث حالة العميل" : "Tenant updated"));
  const createInstance = trpc.subscriptions.instances.create.useMutation(
    mutationOptions(ar ? "تم إنشاء نسخة النظام" : "System instance created", () => setInstanceDialog(false)),
  );
  const updateInstance = trpc.subscriptions.instances.update.useMutation(mutationOptions(ar ? "تم تحديث النسخة" : "Instance updated"));
  const createSection = trpc.subscriptions.catalog.createSection.useMutation(
    mutationOptions(ar ? "تم إنشاء القسم" : "Section created", () => setSectionDialog(false)),
  );
  const createService = trpc.subscriptions.catalog.createService.useMutation(
    mutationOptions(ar ? "تم إنشاء الخدمة" : "Service created", () => setServiceDialog(false)),
  );
  const toggleService = trpc.subscriptions.catalog.setGlobalServiceEnabled.useMutation(
    mutationOptions(ar ? "تم تحديث التحكم المركزي بالخدمة" : "Global service control updated"),
  );
  const createPlan = trpc.subscriptions.plans.create.useMutation(
    mutationOptions(ar ? "تم إنشاء الخطة" : "Plan created", () => setPlanDialog(false)),
  );
  const updatePlan = trpc.subscriptions.plans.update.useMutation(mutationOptions(ar ? "تم تحديث الخطة" : "Plan updated"));
  const setPlanServices = trpc.subscriptions.plans.setServices.useMutation(
    mutationOptions(ar ? "تم حفظ خدمات الخطة" : "Plan services saved", () => setPlanServicesDialog(false)),
  );
  const createFreeSubscription = trpc.subscriptions.subscriptions.createFree.useMutation(
    mutationOptions(ar ? "تم تفعيل الاشتراك المجاني" : "Free subscription activated", () => setFreeSubscriptionDialog(false)),
  );
  const updateSubscription = trpc.subscriptions.subscriptions.updateStatus.useMutation(
    mutationOptions(ar ? "تم تحديث حالة الاشتراك" : "Subscription updated"),
  );
  const retryInvoice = trpc.subscriptions.invoices.retryPayment.useMutation(
    mutationOptions(ar ? "تم طلب إعادة محاولة الفاتورة، وتبقى الحالة النهائية من Webhook الموثق" : "Invoice retry requested; the verified webhook remains the source of truth"),
  );
  const createCheckout = trpc.subscriptions.createCheckout.useMutation({
    onSuccess: (result) => {
      setPaidSubscriptionDialog(false);
      window.location.assign(result.checkoutUrl);
    },
    onError: (error) => toast.error(error.message),
  });
  const refreshInstanceOverrides = async () => {
    if (selectedOverrideInstanceId) {
      await utils.subscriptions.overrides.listByInstance.invalidate({ instanceId: selectedOverrideInstanceId });
    }
    await utils.subscriptions.audit.list.invalidate();
  };
  const setInstanceOverride = trpc.subscriptions.overrides.set.useMutation({
    onSuccess: async () => {
      await refreshInstanceOverrides();
      toast.success(ar ? "تم حفظ سياسة الخدمة لهذه النسخة" : "Instance service policy saved");
    },
    onError: (error) => toast.error(error.message),
  });
  const clearInstanceOverride = trpc.subscriptions.overrides.clear.useMutation({
    onSuccess: async () => {
      await refreshInstanceOverrides();
      toast.success(ar ? "عادت الخدمة إلى سياسة الخطة" : "Service now inherits the plan policy");
    },
    onError: (error) => toast.error(error.message),
  });

  const tenants = tenantsQuery.data ?? [];
  const instances = instancesQuery.data ?? [];
  const assignableAdmins = assignableAdminsQuery.data ?? [];
  const sections = sectionsQuery.data ?? [];
  const services = servicesQuery.data ?? [];
  const plans = plansQuery.data ?? [];
  const subscriptions = subscriptionsQuery.data ?? [];
  const invoices = invoicesQuery.data ?? [];
  const audit = auditQuery.data ?? [];
  const webhookEvents = webhookEventsQuery.data ?? [];
  const freePlans = plans.filter((plan) => plan.billingInterval === "free" && plan.isActive);
  const paidPlans = plans.filter((plan) => plan.billingInterval !== "free" && plan.isActive && plan.provider === "stripe" && Boolean(plan.providerPriceId));
  const selectedTenantInstances = useMemo(
    () => instances.filter((instance) => String(instance.tenantId) === selectedTenantId),
    [instances, selectedTenantId],
  );
  const selectedPlan = plans.find((plan) => plan.id === selectedPlanId);
  const selectedOverrideInstance = instances.find((instance) => instance.id === selectedOverrideInstanceId);
  const instanceOverrides = instanceOverridesQuery.data ?? [];
  const anyLoading = summaryQuery.isLoading || tenantsQuery.isLoading || instancesQuery.isLoading;
  const anyError = summaryQuery.error || tenantsQuery.error || instancesQuery.error || assignableAdminsQuery.error || sectionsQuery.error || servicesQuery.error || plansQuery.error;

  const submitTenant = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    createTenant.mutate({
      name: String(data.get("name") ?? ""),
      slug: String(data.get("slug") ?? ""),
      contactName: String(data.get("contactName") ?? "") || null,
      contactEmail: String(data.get("contactEmail") ?? "") || null,
      contactPhone: String(data.get("contactPhone") ?? "") || null,
      billingCurrency: String(data.get("billingCurrency") ?? "BHD"),
      locale: "ar",
      notes: String(data.get("notes") ?? "") || null,
    });
  };

  const submitInstance = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    createInstance.mutate({
      tenantId: Number(instanceTenantId),
      ownerAdminId: instanceOwnerAdminId !== "unassigned" ? Number(instanceOwnerAdminId) : null,
      name: String(data.get("name") ?? ""),
      instanceKey: String(data.get("instanceKey") ?? ""),
      domain: String(data.get("domain") ?? "") || null,
      region: String(data.get("region") ?? "") || null,
      status: "provisioning",
    });
  };

  const submitSection = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    createSection.mutate({
      code: String(data.get("code") ?? ""),
      nameAr: String(data.get("nameAr") ?? ""),
      nameEn: String(data.get("nameEn") ?? "") || null,
      description: String(data.get("description") ?? "") || null,
      sortOrder: Number(data.get("sortOrder") ?? 0),
      isActive: true,
    });
  };

  const submitService = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    createService.mutate({
      sectionId: Number(serviceSectionId),
      code: String(data.get("code") ?? ""),
      nameAr: String(data.get("nameAr") ?? ""),
      nameEn: String(data.get("nameEn") ?? "") || null,
      description: String(data.get("description") ?? "") || null,
      isActive: true,
      isGloballyEnabled: true,
    });
  };

  const submitPlan = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    createPlan.mutate({
      code: String(data.get("code") ?? ""),
      nameAr: String(data.get("nameAr") ?? ""),
      nameEn: String(data.get("nameEn") ?? "") || null,
      description: String(data.get("description") ?? "") || null,
      billingInterval: planInterval,
      price: planInterval === "free" ? 0 : Number(data.get("price") ?? 0),
      currency: String(data.get("currency") ?? "BHD"),
      trialDays: Number(data.get("trialDays") ?? 0),
      isActive: true,
      providerPriceId: String(data.get("providerPriceId") ?? "") || null,
    });
  };

  const submitFreeSubscription = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    createFreeSubscription.mutate({
      tenantId: Number(selectedTenantId),
      instanceId: Number(freeInstanceId),
      planId: Number(freePlanId),
    });
  };

  const submitPaidSubscription = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    createCheckout.mutate({ tenantId: Number(paidTenantId), instanceId: Number(paidInstanceId), planId: Number(paidPlanId) });
  };

  const openPlanServices = (planId: number, currentServices: Array<{ serviceId: number; isIncluded: boolean }>) => {
    setSelectedPlanId(planId);
    setSelectedPlanServices(currentServices.filter((item) => item.isIncluded).map((item) => item.serviceId));
    setPlanServicesDialog(true);
  };

  const openInstanceOverrides = (instanceId: number) => {
    setSelectedOverrideInstanceId(instanceId);
    setInstanceOverridesDialog(true);
  };

  return (
    <AdminLayout>
      <div className="mx-auto max-w-[1500px] space-y-6 p-4 md:p-7" dir={ar ? "rtl" : "ltr"}>
        <section className="relative overflow-hidden rounded-[30px] bg-gradient-to-br from-[#123d5a] via-[#216596] to-[#55a0c9] p-6 text-white shadow-[0_20px_55px_rgba(24,81,119,0.25)] md:p-8">
          <div className="absolute -end-16 -top-20 h-56 w-56 rounded-full bg-white/10 blur-2xl" />
          <div className="relative flex flex-col gap-6 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex items-start gap-4">
              <div className="rounded-2xl bg-white/15 p-3 ring-1 ring-white/20"><Layers3 className="h-8 w-8" /></div>
              <div>
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <Badge className="border-white/20 bg-white/15 text-white hover:bg-white/15">SaaS Control Plane</Badge>
                  <Badge className="border-emerald-200/30 bg-emerald-300/15 text-emerald-50 hover:bg-emerald-300/15">{ar ? "المشرف العام فقط" : "Superadmin only"}</Badge>
                </div>
                <h1 className="text-2xl font-black md:text-3xl">{ar ? "إدارة اشتراكات نظام التوصيل" : "Delivery System Subscriptions"}</h1>
                <p className="mt-2 max-w-3xl text-sm leading-7 text-white/80">{ar ? "تحكم مركزي في العملاء ونسخ النظام والخدمات والخطط والاستحقاقات، مع إبقاء التحصيل المتكرر متوقفاً حتى يكتمل ربط Stripe الموثق." : "Centrally manage tenants, instances, services, plans and entitlements while recurring collection remains disabled until verified Stripe setup is complete."}</p>
              </div>
            </div>
            <Button variant="outline" className="border-white/30 bg-white/10 text-white hover:bg-white/20 hover:text-white" onClick={() => void refreshAll()}>
              <RefreshCw className="h-4 w-4" />{ar ? "تحديث البيانات" : "Refresh data"}
            </Button>
          </div>
        </section>

        {anyError ? (
          <Alert variant="destructive"><AlertTriangle className="h-4 w-4" /><AlertTitle>{ar ? "تعذر تحميل بعض البيانات" : "Some data could not be loaded"}</AlertTitle><AlertDescription>{anyError.message}</AlertDescription></Alert>
        ) : null}

        {anyLoading ? (
          <div className="flex items-center gap-3 rounded-2xl border border-sky-100 bg-sky-50 px-4 py-3 text-sm font-bold text-sky-800" role="status">
            <Loader2 className="h-4 w-4 animate-spin" />
            {ar ? "جارِ تحديث بيانات التحكم المركزي…" : "Refreshing control-plane data…"}
          </div>
        ) : null}

        <Alert className={readinessQuery.data?.configured ? "border-sky-200 bg-sky-50 text-sky-900" : "border-amber-200 bg-amber-50 text-amber-900"}>
          {readinessQuery.data?.configured ? <ShieldCheck className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
          <AlertTitle className="font-extrabold">{ar ? "جاهزية الفوترة المتكررة" : "Recurring billing readiness"}</AlertTitle>
          <AlertDescription className="leading-6">
            {readinessQuery.data?.message ?? (ar ? "جارِ فحص إعدادات مزود الدفع…" : "Checking payment provider configuration…")}
            {!readinessQuery.data?.configured && <span className="mt-1 block font-bold">{ar ? "أضف مفاتيح Stripe من Settings → Payment. لا تُدخل أي مفتاح سري في هذه الصفحة." : "Add Stripe keys from Settings → Payment. Never enter a secret key on this page."}</span>}
          </AlertDescription>
        </Alert>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {[
            { label: ar ? "العملاء" : "Tenants", value: summaryQuery.data?.tenants.total ?? 0, note: `${summaryQuery.data?.tenants.active ?? 0} ${ar ? "نشط" : "active"}`, icon: Users, color: "text-[#216596] bg-sky-50" },
            { label: ar ? "نسخ النظام" : "Instances", value: summaryQuery.data?.instances.total ?? 0, note: `${summaryQuery.data?.instances.provisioning ?? 0} ${ar ? "قيد التجهيز" : "provisioning"}`, icon: ServerCog, color: "text-violet-700 bg-violet-50" },
            { label: ar ? "الاشتراكات" : "Subscriptions", value: summaryQuery.data?.subscriptions.active ?? 0, note: `${summaryQuery.data?.subscriptions.attention ?? 0} ${ar ? "تحتاج متابعة" : "need attention"}`, icon: PackageCheck, color: "text-emerald-700 bg-emerald-50" },
            { label: ar ? "الخدمات المتاحة" : "Enabled services", value: summaryQuery.data?.services.enabled ?? 0, note: `${summaryQuery.data?.services.centrallyDisabled ?? 0} ${ar ? "معطلة مركزياً" : "centrally disabled"}`, icon: Sparkles, color: "text-amber-700 bg-amber-50" },
            { label: ar ? "فشل الفوترة" : "Billing failures", value: (summaryQuery.data?.invoices.failed ?? 0) + (summaryQuery.data?.failedWebhookEvents ?? 0), note: ar ? "فواتير وأحداث Webhook" : "Invoices and webhook events", icon: AlertTriangle, color: "text-rose-700 bg-rose-50" },
          ].map(({ label, value, note, icon: Icon, color }) => (
            <Card key={label} className="border-slate-200 shadow-sm">
              <CardContent className="flex items-start justify-between gap-3 p-5">
                <div><p className="text-sm font-bold text-slate-500">{label}</p><p className="mt-2 text-3xl font-black text-slate-900">{value}</p><p className="mt-1 text-xs text-slate-500">{note}</p></div>
                <span className={`rounded-2xl p-3 ${color}`}><Icon className="h-5 w-5" /></span>
              </CardContent>
            </Card>
          ))}
        </div>

        <Tabs defaultValue="tenants" className="space-y-5">
          <TabsList className="grid h-auto w-full grid-cols-2 rounded-2xl bg-slate-100 p-1 lg:grid-cols-4">
            <TabsTrigger value="tenants" className="min-h-11 rounded-xl">{ar ? "العملاء والنسخ" : "Tenants & Instances"}</TabsTrigger>
            <TabsTrigger value="catalog" className="min-h-11 rounded-xl">{ar ? "الأقسام والخدمات" : "Sections & Services"}</TabsTrigger>
            <TabsTrigger value="plans" className="min-h-11 rounded-xl">{ar ? "الخطط والاشتراكات" : "Plans & Subscriptions"}</TabsTrigger>
            <TabsTrigger value="billing" className="min-h-11 rounded-xl">{ar ? "الفوترة والتدقيق" : "Billing & Audit"}</TabsTrigger>
          </TabsList>

          <TabsContent value="tenants" className="space-y-5">
            <Card className="border-slate-200 shadow-sm">
              <CardHeader className="flex-row items-center justify-between gap-4">
                <div><CardTitle>{ar ? "عملاء النظام" : "System tenants"}</CardTitle><CardDescription>{ar ? "كل عميل كيان مستقل ويمكن ربطه بأكثر من نسخة." : "Each tenant is isolated and can own multiple instances."}</CardDescription></div>
                <Button onClick={() => setTenantDialog(true)} className="bg-[#216596] hover:bg-[#16486b]"><Plus className="h-4 w-4" />{ar ? "عميل جديد" : "New tenant"}</Button>
              </CardHeader>
              <CardContent>
                {tenants.length === 0 ? <EmptyState title={ar ? "لا يوجد عملاء بعد" : "No tenants yet"} description={ar ? "أنشئ أول حساب عميل ثم أضف نسخة مستقلة لنظامه." : "Create the first tenant account, then add an isolated system instance."} /> : (
                  <div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>{ar ? "العميل" : "Tenant"}</TableHead><TableHead>{ar ? "التواصل" : "Contact"}</TableHead><TableHead>{ar ? "النسخ" : "Instances"}</TableHead><TableHead>{ar ? "الاشتراكات" : "Subscriptions"}</TableHead><TableHead>{ar ? "الحالة" : "Status"}</TableHead></TableRow></TableHeader><TableBody>
                    {tenants.map((tenant) => <TableRow key={tenant.id}><TableCell><p className="font-extrabold text-slate-900">{tenant.name}</p><p className="text-xs text-slate-500" dir="ltr">{tenant.slug}</p></TableCell><TableCell><p className="text-sm">{tenant.contactName || "—"}</p><p className="text-xs text-slate-500" dir="ltr">{tenant.contactEmail || tenant.contactPhone || "—"}</p></TableCell><TableCell>{tenant.instanceCount}</TableCell><TableCell>{tenant.subscriptionCount}</TableCell><TableCell><Select value={tenant.status} onValueChange={(status: "active" | "suspended" | "archived") => updateTenant.mutate({ id: tenant.id, status })}><SelectTrigger className="w-36"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="active">{ar ? "نشط" : "Active"}</SelectItem><SelectItem value="suspended">{ar ? "موقوف" : "Suspended"}</SelectItem><SelectItem value="archived">{ar ? "مؤرشف" : "Archived"}</SelectItem></SelectContent></Select></TableCell></TableRow>)}
                  </TableBody></Table></div>
                )}
              </CardContent>
            </Card>

            <Card className="border-slate-200 shadow-sm">
              <CardHeader className="flex-row items-center justify-between gap-4"><div><CardTitle>{ar ? "نسخ النظام المستقلة" : "Isolated system instances"}</CardTitle><CardDescription>{ar ? "تتبع حالة التجهيز والنطاق والمنطقة، واضبط استثناءات الخدمات لكل نسخة." : "Track provisioning, domain and region, and manage service exceptions per instance."}</CardDescription></div><Button variant="outline" onClick={() => setInstanceDialog(true)}><Plus className="h-4 w-4" />{ar ? "نسخة جديدة" : "New instance"}</Button></CardHeader>
              <CardContent>
                {instances.length === 0 ? <EmptyState title={ar ? "لا توجد نسخ" : "No instances"} description={ar ? "أضف نسخة مستقلة بعد إنشاء العميل." : "Add an isolated instance after creating a tenant."} /> : (
                  <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{instances.map((instance) => (
                    <article key={instance.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                      <div className="flex items-start justify-between gap-3"><div><p className="font-extrabold text-slate-900">{instance.name}</p><p className="text-xs text-slate-500">{instance.tenantName}</p></div><StatusBadge status={instance.status} language={language} /></div>
                      <div className="mt-4 space-y-2 text-sm text-slate-600"><p className="flex justify-between gap-3"><span>{ar ? "المعرف" : "Key"}</span><code dir="ltr">{instance.instanceKey}</code></p><p className="flex justify-between gap-3"><span>{ar ? "النطاق" : "Domain"}</span><span dir="ltr" className="truncate">{instance.domain || "—"}</span></p><p className="flex justify-between gap-3"><span>{ar ? "المنطقة" : "Region"}</span><span>{instance.region || "—"}</span></p><p className="flex justify-between gap-3"><span>{ar ? "حساب الإدارة" : "Admin account"}</span><span className="truncate text-end">{instance.ownerAdminId ? (assignableAdmins.find((admin) => admin.id === instance.ownerAdminId)?.name || `#${instance.ownerAdminId}`) : (ar ? "غير مربوط" : "Unassigned")}</span></p></div>
                      <div className="mt-4 grid gap-2 sm:grid-cols-2"><Select value={instance.status} onValueChange={(status: "provisioning" | "active" | "suspended" | "archived") => updateInstance.mutate({ id: instance.id, status })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="provisioning">{ar ? "قيد التجهيز" : "Provisioning"}</SelectItem><SelectItem value="active">{ar ? "نشطة" : "Active"}</SelectItem><SelectItem value="suspended">{ar ? "موقوفة" : "Suspended"}</SelectItem><SelectItem value="archived">{ar ? "مؤرشفة" : "Archived"}</SelectItem></SelectContent></Select><Select value={instance.ownerAdminId ? String(instance.ownerAdminId) : "unassigned"} onValueChange={(value) => updateInstance.mutate({ id: instance.id, ownerAdminId: value === "unassigned" ? null : Number(value) })} disabled={updateInstance.isPending}><SelectTrigger><SelectValue placeholder={ar ? "حساب الإدارة" : "Admin account"} /></SelectTrigger><SelectContent><SelectItem value="unassigned">{ar ? "بدون ربط" : "Unassigned"}</SelectItem>{assignableAdmins.map((admin) => <SelectItem key={admin.id} value={String(admin.id)}>{admin.name}{admin.username ? ` · ${admin.username}` : ""}</SelectItem>)}</SelectContent></Select></div>
                      <Button variant="outline" className="mt-3 w-full" onClick={() => openInstanceOverrides(instance.id)}><Settings2 className="h-4 w-4" />{ar ? "استثناءات الخدمات" : "Service overrides"}</Button>
                    </article>
                  ))}</div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="catalog" className="space-y-5">
            <div className="grid gap-5 xl:grid-cols-[0.8fr_1.4fr]">
              <Card className="border-slate-200 shadow-sm"><CardHeader className="flex-row items-center justify-between gap-4"><div><CardTitle>{ar ? "أقسام النظام" : "System sections"}</CardTitle><CardDescription>{ar ? "تنظيم الخدمات ضمن وحدات واضحة." : "Organize services into clear modules."}</CardDescription></div><Button size="sm" onClick={() => setSectionDialog(true)}><Plus className="h-4 w-4" />{ar ? "قسم" : "Section"}</Button></CardHeader><CardContent className="space-y-3">{sections.length === 0 ? <EmptyState title={ar ? "لا توجد أقسام" : "No sections"} description={ar ? "ابدأ بإضافة قسم مثل الطلبات أو المخزون." : "Start with a section such as orders or inventory."} /> : sections.map((section) => <div key={section.id} className="flex items-center justify-between rounded-2xl border border-slate-200 p-4"><div><p className="font-extrabold text-slate-900">{section.nameAr}</p><p className="text-xs text-slate-500" dir="ltr">{section.code}</p></div><Badge variant="outline" className={section.isActive ? statusClass.active : statusClass.suspended}>{section.isActive ? (ar ? "نشط" : "Active") : (ar ? "موقوف" : "Disabled")}</Badge></div>)}</CardContent></Card>
              <Card className="border-slate-200 shadow-sm"><CardHeader className="flex-row items-center justify-between gap-4"><div><CardTitle>{ar ? "الخدمات والتحكم المركزي" : "Services & global control"}</CardTitle><CardDescription>{ar ? "التعطيل المركزي يتقدم على الخطة وأي استثناء خاص بالنسخة." : "Global disablement overrides every plan and instance override."}</CardDescription></div><Button size="sm" variant="outline" onClick={() => setServiceDialog(true)} disabled={!sections.length}><Plus className="h-4 w-4" />{ar ? "خدمة" : "Service"}</Button></CardHeader><CardContent className="space-y-3">{services.length === 0 ? <EmptyState title={ar ? "لا توجد خدمات" : "No services"} description={ar ? "أضف قسماً أولاً، ثم عرّف الخدمات التي يمكن تضمينها في الخطط." : "Add a section first, then define plan-enabled services."} /> : services.map((service) => <div key={service.id} className="flex flex-col gap-4 rounded-2xl border border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between"><div><div className="flex flex-wrap items-center gap-2"><p className="font-extrabold text-slate-900">{service.nameAr}</p><Badge variant="outline">{service.sectionNameAr}</Badge></div><p className="mt-1 text-xs text-slate-500" dir="ltr">{service.code}</p></div><div className="flex items-center gap-3"><div className="text-end"><p className="text-sm font-bold text-slate-700">{ar ? "متاحة لجميع النسخ" : "Globally available"}</p><p className="text-xs text-slate-500">{service.isGloballyEnabled ? (ar ? "يمكن للخطة منحها" : "Plans may grant it") : (ar ? "محجوبة فوراً" : "Immediately blocked")}</p></div><Switch checked={service.isGloballyEnabled} disabled={toggleService.isPending || !service.isActive} onCheckedChange={(isGloballyEnabled) => toggleService.mutate({ id: service.id, isGloballyEnabled })} aria-label={`${ar ? "تفعيل" : "Toggle"} ${service.nameAr}`} /></div></div>)}</CardContent></Card>
            </div>
          </TabsContent>

          <TabsContent value="plans" className="space-y-5">
            <Card className="border-slate-200 shadow-sm"><CardHeader className="flex-row items-center justify-between gap-4"><div><CardTitle>{ar ? "خطط الخدمة" : "Service plans"}</CardTitle><CardDescription>{ar ? "خطط مجانية أو شهرية أو سنوية، مع قائمة خدمات مستقلة لكل خطة." : "Free, monthly or yearly plans, each with its own services."}</CardDescription></div><Button onClick={() => setPlanDialog(true)} className="bg-[#216596] hover:bg-[#16486b]"><Plus className="h-4 w-4" />{ar ? "خطة جديدة" : "New plan"}</Button></CardHeader><CardContent>{plans.length === 0 ? <EmptyState title={ar ? "لا توجد خطط" : "No plans"} description={ar ? "أنشئ خطة مجانية أو مدفوعة، ثم حدد الخدمات المتاحة فيها." : "Create a free or paid plan, then select its included services."} /> : <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{plans.map((plan) => <article key={plan.id} className="relative overflow-hidden rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"><div className="absolute inset-x-0 top-0 h-1 bg-[linear-gradient(90deg,#216596,#55a0c9)]" /><div className="flex items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wider text-[#216596]" dir="ltr">{plan.code}</p><h3 className="mt-1 text-lg font-black text-slate-900">{plan.nameAr}</h3></div><Switch checked={plan.isActive} onCheckedChange={(isActive) => updatePlan.mutate({ id: plan.id, isActive })} /></div><div className="mt-5 flex items-end gap-1"><span className="text-3xl font-black text-slate-900">{Number(plan.price).toFixed(3)}</span><span className="pb-1 text-sm text-slate-500">{plan.currency} / {plan.billingInterval === "free" ? (ar ? "مجاناً" : "free") : plan.billingInterval === "month" ? (ar ? "شهر" : "month") : (ar ? "سنة" : "year")}</span></div><div className="mt-4 flex items-center justify-between rounded-2xl bg-slate-50 p-3 text-sm"><span>{ar ? "الخدمات المشمولة" : "Included services"}</span><Badge>{plan.services.filter((item) => item.isIncluded).length}</Badge></div>{plan.billingInterval !== "free" && !readinessQuery.data?.configured ? <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold leading-5 text-amber-800">{ar ? "الخطة معرفة، لكن التحصيل التلقائي غير جاهز." : "Plan is defined, but automatic collection is not ready."}</p> : null}<Button variant="outline" className="mt-4 w-full" onClick={() => openPlanServices(plan.id, plan.services)}><Settings2 className="h-4 w-4" />{ar ? "تحديد خدمات الخطة" : "Configure plan services"}</Button></article>)}</div>}</CardContent></Card>

            <Card className="border-slate-200 shadow-sm"><CardHeader className="flex-col items-start justify-between gap-3 sm:flex-row sm:items-center"><div><CardTitle>{ar ? "اشتراكات النسخ" : "Instance subscriptions"}</CardTitle><CardDescription>{ar ? "يمكن تفعيل المجاني يدوياً، أما المدفوع فيبدأ من Checkout ولا يصبح نشطاً قبل Webhook موثق." : "Free plans are manual; paid plans start in Checkout and never become active before a verified webhook."}</CardDescription></div><div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => { setSelectedTenantId(""); setFreeSubscriptionDialog(true); }} disabled={!freePlans.length || !instances.length}><Plus className="h-4 w-4" />{ar ? "اشتراك مجاني" : "Free subscription"}</Button><Button onClick={() => { setPaidTenantId(""); setPaidInstanceId(""); setPaidPlanId(""); setPaidSubscriptionDialog(true); }} disabled={!paidPlans.length || !instances.length || !readinessQuery.data?.configured} className="bg-[#216596] hover:bg-[#16486b]" title={!readinessQuery.data?.configured ? (ar ? "أكمل إعداد Stripe أولاً" : "Complete Stripe setup first") : undefined}><CreditCard className="h-4 w-4" />{ar ? "اشتراك مدفوع" : "Paid subscription"}</Button></div></CardHeader><CardContent>{subscriptions.length === 0 ? <EmptyState title={ar ? "لا توجد اشتراكات" : "No subscriptions"} description={ar ? "فعّل خطة مجانية أو ابدأ Checkout بعد اكتمال إعداد Stripe." : "Activate a free plan or start Checkout after Stripe is configured."} /> : <div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>{ar ? "العميل والنسخة" : "Tenant & instance"}</TableHead><TableHead>{ar ? "الخطة" : "Plan"}</TableHead><TableHead>{ar ? "الدورة" : "Interval"}</TableHead><TableHead>{ar ? "المزود" : "Provider"}</TableHead><TableHead>{ar ? "الحالة" : "Status"}</TableHead></TableRow></TableHeader><TableBody>{subscriptions.map((subscription) => <TableRow key={subscription.id}><TableCell><p className="font-bold text-slate-900">{subscription.tenantName}</p><p className="text-xs text-slate-500">{subscription.instanceName}</p></TableCell><TableCell>{subscription.planName}</TableCell><TableCell>{subscription.billingInterval}</TableCell><TableCell className="uppercase">{subscription.provider}</TableCell><TableCell>{subscription.billingInterval === "free" ? <Select value={subscription.status} onValueChange={(status: "active" | "suspended" | "cancelled") => updateSubscription.mutate({ id: subscription.id, status })}><SelectTrigger className="w-36"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="active">{ar ? "نشط" : "Active"}</SelectItem><SelectItem value="suspended">{ar ? "موقوف" : "Suspended"}</SelectItem><SelectItem value="cancelled">{ar ? "ملغي" : "Cancelled"}</SelectItem></SelectContent></Select> : <StatusBadge status={subscription.status} language={language} />}</TableCell></TableRow>)}</TableBody></Table></div>}</CardContent></Card>
          </TabsContent>

          <TabsContent value="billing" className="space-y-5">
            <div className="grid gap-5 xl:grid-cols-2">
              <Card className="border-slate-200 shadow-sm"><CardHeader><CardTitle className="flex items-center gap-2"><CircleDollarSign className="h-5 w-5 text-[#216596]" />{ar ? "الفواتير المتكررة" : "Recurring invoices"}</CardTitle><CardDescription>{ar ? "السجل يُحدّث من Webhook موثق، وإعادة المحاولة لا تمنح الوصول قبل تأكيد Stripe." : "The ledger is updated by verified webhooks; retrying never grants access before Stripe confirmation."}</CardDescription></CardHeader><CardContent>{invoices.length === 0 ? <EmptyState title={ar ? "لا توجد فواتير" : "No invoices"} description={ar ? "لا توجد دورة تحصيل مفعلة حالياً، لذلك لم تُنشأ فواتير خارجية." : "No collection lifecycle is active, so no external invoices have been created."} /> : <div className="space-y-3">{invoices.map((invoice) => <div key={invoice.id} className="flex flex-col gap-3 rounded-2xl border border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between"><div><p className="font-bold text-slate-900">{invoice.tenantName}</p><p className="text-xs text-slate-500">{invoice.instanceName} · {formatDate(invoice.createdAt, language)}</p><p className="mt-1 text-[11px] text-slate-400" dir="ltr">{invoice.providerInvoiceId}</p></div><div className="flex items-center justify-between gap-3 sm:justify-end"><div className="text-end"><p className="font-mono font-bold" dir="ltr">{Number(invoice.amountDue).toFixed(3)} {invoice.currency}</p><StatusBadge status={invoice.status} language={language} /></div>{invoice.status === "failed" ? <Button variant="outline" size="sm" disabled={retryInvoice.isPending || !readinessQuery.data?.configured} onClick={() => retryInvoice.mutate({ id: invoice.id })} title={!readinessQuery.data?.configured ? (ar ? "أدخل مفاتيح Stripe أولاً" : "Configure Stripe first") : undefined}><RefreshCw className={`h-4 w-4 ${retryInvoice.isPending ? "animate-spin" : ""}`} />{ar ? "إعادة المحاولة" : "Retry"}</Button> : null}</div></div>)}</div>}</CardContent></Card>
              <Card className="border-slate-200 shadow-sm"><CardHeader><CardTitle className="flex items-center gap-2"><FileClock className="h-5 w-5 text-[#216596]" />{ar ? "سجل التدقيق" : "Audit log"}</CardTitle><CardDescription>{ar ? "يوثق من غيّر العملاء والنسخ والخدمات والخطط والاشتراكات." : "Records who changed tenants, instances, services, plans and subscriptions."}</CardDescription></CardHeader><CardContent>{audit.length === 0 ? <EmptyState title={ar ? "لا توجد أحداث تدقيق" : "No audit events"} description={ar ? "ستظهر هنا كل عملية إدارة بعد تنفيذها." : "Every management action will appear here."} /> : <div className="max-h-[520px] space-y-3 overflow-y-auto pe-1">{audit.map((entry) => <div key={entry.id} className="rounded-2xl border border-slate-200 p-4"><div className="flex items-center justify-between gap-3"><div className="flex items-center gap-2"><Activity className="h-4 w-4 text-[#216596]" /><p className="font-bold text-slate-900">{entry.entityType} · {entry.action}</p></div><span className="text-xs text-slate-500">{formatDate(entry.createdAt, language)}</span></div><p className="mt-2 text-xs text-slate-500">Admin #{entry.actorAdminId}{entry.tenantId ? ` · Tenant #${entry.tenantId}` : ""}{entry.instanceId ? ` · Instance #${entry.instanceId}` : ""}</p></div>)}</div>}</CardContent></Card>
              <Card className="border-slate-200 shadow-sm xl:col-span-2"><CardHeader><CardTitle className="flex items-center gap-2"><Activity className="h-5 w-5 text-[#216596]" />{ar ? "أحداث Webhook" : "Webhook events"}</CardTitle><CardDescription>{ar ? "متابعة حالة أحداث Stripe دون عرض الحمولة الخام أو الأسرار." : "Operational Stripe event status without exposing raw payloads or secrets."}</CardDescription></CardHeader><CardContent>{webhookEvents.length === 0 ? <EmptyState title={ar ? "لا توجد أحداث Webhook" : "No webhook events"} description={ar ? "ستظهر الأحداث بعد بدء دورة Stripe الموثقة." : "Events will appear after the verified Stripe lifecycle is enabled."} /> : <div className="max-h-[420px] space-y-3 overflow-y-auto pe-1">{webhookEvents.map((event) => <div key={event.id} className="rounded-2xl border border-slate-200 p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="font-bold text-slate-900" dir="ltr">{event.eventType}</p><p className="text-xs text-slate-500" dir="ltr">{event.providerEventId}</p></div><StatusBadge status={event.status} language={language} /></div><p className="mt-2 text-xs text-slate-500">{formatDate(event.receivedAt, language)}{event.tenantId ? ` · ${ar ? "العميل" : "Tenant"} #${event.tenantId}` : ""}{event.errorMessage ? ` · ${event.errorMessage}` : ""}</p></div>)}</div>}</CardContent></Card>
            </div>
          </TabsContent>
        </Tabs>

        <Dialog open={tenantDialog} onOpenChange={setTenantDialog}><DialogContent className="sm:max-w-2xl" dir={ar ? "rtl" : "ltr"}><form onSubmit={submitTenant}><DialogHeader><DialogTitle>{ar ? "إنشاء عميل جديد" : "Create tenant"}</DialogTitle><DialogDescription>{ar ? "أنشئ الكيان التجاري أولاً، ثم أضف نسخة نظام مستقلة له." : "Create the business entity first, then add an isolated instance."}</DialogDescription></DialogHeader><div className="grid gap-4 py-5 sm:grid-cols-2"><div className="space-y-2"><Label htmlFor="tenant-name">{ar ? "اسم العميل" : "Tenant name"}</Label><Input id="tenant-name" name="name" required minLength={2} /></div><div className="space-y-2"><Label htmlFor="tenant-slug">Slug</Label><Input id="tenant-slug" name="slug" dir="ltr" required pattern="[A-Za-z0-9_-]+" /></div><div className="space-y-2"><Label>{ar ? "اسم مسؤول التواصل" : "Contact name"}</Label><Input name="contactName" /></div><div className="space-y-2"><Label>{ar ? "البريد الإلكتروني" : "Email"}</Label><Input name="contactEmail" type="email" dir="ltr" /></div><div className="space-y-2"><Label>{ar ? "رقم الهاتف" : "Phone"}</Label><Input name="contactPhone" dir="ltr" /></div><div className="space-y-2"><Label>{ar ? "عملة الفوترة" : "Billing currency"}</Label><Input name="billingCurrency" defaultValue="BHD" dir="ltr" maxLength={3} /></div><div className="space-y-2 sm:col-span-2"><Label>{ar ? "ملاحظات" : "Notes"}</Label><Textarea name="notes" /></div></div><FormActions pending={createTenant.isPending} onCancel={() => setTenantDialog(false)} label={ar ? "إنشاء العميل" : "Create tenant"} /></form></DialogContent></Dialog>

        <Dialog open={instanceDialog} onOpenChange={setInstanceDialog}><DialogContent className="sm:max-w-xl" dir={ar ? "rtl" : "ltr"}><form onSubmit={submitInstance}><DialogHeader><DialogTitle>{ar ? "إنشاء نسخة نظام" : "Create system instance"}</DialogTitle><DialogDescription>{ar ? "النسخة معزولة منطقياً وتُربط باشتراك وخدمات العميل المحدد." : "The instance is logically isolated and linked to the selected tenant's subscription."}</DialogDescription></DialogHeader><div className="grid gap-4 py-5"><div className="space-y-2"><Label>{ar ? "العميل" : "Tenant"}</Label><Select name="tenantId" value={instanceTenantId} onValueChange={setInstanceTenantId} required><SelectTrigger><SelectValue placeholder={ar ? "اختر العميل" : "Select tenant"} /></SelectTrigger><SelectContent>{tenants.filter((tenant) => tenant.status !== "archived").map((tenant) => <SelectItem key={tenant.id} value={String(tenant.id)}>{tenant.name}</SelectItem>)}</SelectContent></Select></div><div className="space-y-2"><Label>{ar ? "حساب الإدارة المسؤول" : "Owning admin account"}</Label><Select name="ownerAdminId" value={instanceOwnerAdminId} onValueChange={setInstanceOwnerAdminId}><SelectTrigger><SelectValue placeholder={ar ? "اختر حساباً أو اتركه دون ربط" : "Select an account or leave unassigned"} /></SelectTrigger><SelectContent><SelectItem value="unassigned">{ar ? "بدون ربط حالياً" : "Leave unassigned"}</SelectItem>{assignableAdmins.map((admin) => <SelectItem key={admin.id} value={String(admin.id)}>{admin.name}{admin.username ? ` · ${admin.username}` : ""}</SelectItem>)}</SelectContent></Select></div><div className="grid gap-4 sm:grid-cols-2"><div className="space-y-2"><Label>{ar ? "اسم النسخة" : "Instance name"}</Label><Input name="name" required /></div><div className="space-y-2"><Label>{ar ? "معرف النسخة" : "Instance key"}</Label><Input name="instanceKey" required dir="ltr" pattern="[A-Za-z0-9_-]+" /></div><div className="space-y-2"><Label>{ar ? "النطاق" : "Domain"}</Label><Input name="domain" dir="ltr" placeholder="client.example.com" /></div><div className="space-y-2"><Label>{ar ? "المنطقة" : "Region"}</Label><Input name="region" placeholder="BH" /></div></div></div><FormActions pending={createInstance.isPending} onCancel={() => setInstanceDialog(false)} label={ar ? "إنشاء النسخة" : "Create instance"} /></form></DialogContent></Dialog>

        <Dialog open={sectionDialog} onOpenChange={setSectionDialog}><DialogContent dir={ar ? "rtl" : "ltr"}><form onSubmit={submitSection}><DialogHeader><DialogTitle>{ar ? "إضافة قسم" : "Add section"}</DialogTitle></DialogHeader><div className="grid gap-4 py-5"><div className="space-y-2"><Label>{ar ? "اسم القسم" : "Section name"}</Label><Input name="nameAr" required /></div><div className="space-y-2"><Label>Code</Label><Input name="code" required dir="ltr" pattern="[A-Za-z0-9_-]+" /></div><div className="space-y-2"><Label>{ar ? "الاسم الإنجليزي" : "English name"}</Label><Input name="nameEn" dir="ltr" /></div><div className="space-y-2"><Label>{ar ? "ترتيب العرض" : "Sort order"}</Label><Input name="sortOrder" type="number" min="0" defaultValue="0" /></div><div className="space-y-2"><Label>{ar ? "الوصف" : "Description"}</Label><Textarea name="description" /></div></div><FormActions pending={createSection.isPending} onCancel={() => setSectionDialog(false)} label={ar ? "إضافة القسم" : "Add section"} /></form></DialogContent></Dialog>

        <Dialog open={serviceDialog} onOpenChange={setServiceDialog}><DialogContent className="sm:max-w-xl" dir={ar ? "rtl" : "ltr"}><form onSubmit={submitService}><DialogHeader><DialogTitle>{ar ? "إضافة خدمة" : "Add service"}</DialogTitle><DialogDescription>{ar ? "تكون الخدمة مفعلة مركزياً عند الإنشاء، ويمكن تعطيلها فوراً من الكتالوج." : "The service starts globally enabled and can be disabled immediately from the catalog."}</DialogDescription></DialogHeader><div className="grid gap-4 py-5"><div className="space-y-2"><Label>{ar ? "القسم" : "Section"}</Label><Select name="sectionId" value={serviceSectionId} onValueChange={setServiceSectionId} required><SelectTrigger><SelectValue placeholder={ar ? "اختر القسم" : "Select section"} /></SelectTrigger><SelectContent>{sections.filter((section) => section.isActive).map((section) => <SelectItem key={section.id} value={String(section.id)}>{section.nameAr}</SelectItem>)}</SelectContent></Select></div><div className="grid gap-4 sm:grid-cols-2"><div className="space-y-2"><Label>{ar ? "اسم الخدمة" : "Service name"}</Label><Input name="nameAr" required /></div><div className="space-y-2"><Label>Code</Label><Input name="code" required dir="ltr" pattern="[A-Za-z0-9_-]+" /></div></div><div className="space-y-2"><Label>{ar ? "الاسم الإنجليزي" : "English name"}</Label><Input name="nameEn" dir="ltr" /></div><div className="space-y-2"><Label>{ar ? "الوصف" : "Description"}</Label><Textarea name="description" /></div></div><FormActions pending={createService.isPending} onCancel={() => setServiceDialog(false)} label={ar ? "إضافة الخدمة" : "Add service"} /></form></DialogContent></Dialog>

        <Dialog open={planDialog} onOpenChange={setPlanDialog}><DialogContent className="sm:max-w-2xl" dir={ar ? "rtl" : "ltr"}><form onSubmit={submitPlan}><DialogHeader><DialogTitle>{ar ? "إنشاء خطة" : "Create plan"}</DialogTitle><DialogDescription>{ar ? "أنشئ الخطة أولاً ثم اختر خدماتها من بطاقة الخطة." : "Create the plan first, then choose its services from the plan card."}</DialogDescription></DialogHeader><div className="grid gap-4 py-5 sm:grid-cols-2"><div className="space-y-2"><Label>{ar ? "اسم الخطة" : "Plan name"}</Label><Input name="nameAr" required /></div><div className="space-y-2"><Label>Code</Label><Input name="code" required dir="ltr" pattern="[A-Za-z0-9_-]+" /></div><div className="space-y-2"><Label>{ar ? "دورة الفوترة" : "Billing interval"}</Label><Select value={planInterval} onValueChange={(value: "free" | "month" | "year") => setPlanInterval(value)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="free">{ar ? "مجانية" : "Free"}</SelectItem><SelectItem value="month">{ar ? "شهرية" : "Monthly"}</SelectItem><SelectItem value="year">{ar ? "سنوية" : "Yearly"}</SelectItem></SelectContent></Select></div><div className="space-y-2"><Label>{ar ? "السعر" : "Price"}</Label><Input name="price" type="number" min="0" step="0.001" defaultValue="0" disabled={planInterval === "free"} /></div><div className="space-y-2"><Label>{ar ? "العملة" : "Currency"}</Label><Input name="currency" defaultValue="BHD" maxLength={3} dir="ltr" /></div><div className="space-y-2"><Label>{ar ? "أيام التجربة" : "Trial days"}</Label><Input name="trialDays" type="number" min="0" max="365" defaultValue="0" /></div><div className="space-y-2 sm:col-span-2"><Label>{ar ? "معرّف سعر Stripe" : "Stripe price ID"}</Label><Input name="providerPriceId" dir="ltr" disabled={planInterval === "free"} placeholder="price_..." /></div><div className="space-y-2 sm:col-span-2"><Label>{ar ? "الوصف" : "Description"}</Label><Textarea name="description" /></div></div><FormActions pending={createPlan.isPending} onCancel={() => setPlanDialog(false)} label={ar ? "إنشاء الخطة" : "Create plan"} /></form></DialogContent></Dialog>

        <Dialog open={planServicesDialog} onOpenChange={setPlanServicesDialog}><DialogContent className="sm:max-w-xl" dir={ar ? "rtl" : "ltr"}><DialogHeader><DialogTitle>{ar ? `خدمات خطة ${selectedPlan?.nameAr ?? ""}` : `Services for ${selectedPlan?.nameEn || selectedPlan?.nameAr || "plan"}`}</DialogTitle><DialogDescription>{ar ? "اختر الخدمات الممنوحة عبر الخطة. التعطيل المركزي سيظل أعلى أولوية." : "Choose services granted by this plan. Global disablement always has priority."}</DialogDescription></DialogHeader><div className="max-h-[420px] space-y-3 overflow-y-auto py-4">{services.map((service) => <label key={service.id} className={`flex cursor-pointer items-center gap-3 rounded-2xl border p-4 ${service.isGloballyEnabled ? "border-slate-200" : "border-rose-200 bg-rose-50/60"}`}><Checkbox checked={selectedPlanServices.includes(service.id)} onCheckedChange={(checked) => setSelectedPlanServices((current) => checked ? [...current, service.id] : current.filter((id) => id !== service.id))} /><div className="min-w-0"><p className="font-bold text-slate-900">{service.nameAr}</p><p className="text-xs text-slate-500">{service.sectionNameAr}{!service.isGloballyEnabled ? ` · ${ar ? "معطلة مركزياً" : "globally disabled"}` : ""}</p></div></label>)}</div><DialogFooter className="gap-2"><Button variant="outline" onClick={() => setPlanServicesDialog(false)}>{ar ? "إلغاء" : "Cancel"}</Button><Button className="bg-[#216596] hover:bg-[#16486b]" disabled={!selectedPlanId || setPlanServices.isPending} onClick={() => selectedPlanId && setPlanServices.mutate({ planId: selectedPlanId, services: selectedPlanServices.map((serviceId) => ({ serviceId, isIncluded: true })) })}>{setPlanServices.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}{ar ? "حفظ الخدمات" : "Save services"}</Button></DialogFooter></DialogContent></Dialog>

        <Dialog open={freeSubscriptionDialog} onOpenChange={setFreeSubscriptionDialog}><DialogContent dir={ar ? "rtl" : "ltr"}><form onSubmit={submitFreeSubscription}><DialogHeader><DialogTitle>{ar ? "تفعيل اشتراك مجاني" : "Activate free subscription"}</DialogTitle><DialogDescription>{ar ? "الاشتراك المجاني لا ينشئ عملية تحصيل خارجية." : "A free subscription does not create an external charge."}</DialogDescription></DialogHeader><div className="grid gap-4 py-5"><div className="space-y-2"><Label>{ar ? "العميل" : "Tenant"}</Label><Select name="tenantId" value={selectedTenantId} onValueChange={setSelectedTenantId} required><SelectTrigger><SelectValue placeholder={ar ? "اختر العميل" : "Select tenant"} /></SelectTrigger><SelectContent>{tenants.filter((tenant) => tenant.status === "active").map((tenant) => <SelectItem key={tenant.id} value={String(tenant.id)}>{tenant.name}</SelectItem>)}</SelectContent></Select></div><div className="space-y-2"><Label>{ar ? "نسخة النظام" : "System instance"}</Label><Select name="instanceId" value={freeInstanceId} onValueChange={setFreeInstanceId} required disabled={!selectedTenantId}><SelectTrigger><SelectValue placeholder={ar ? "اختر النسخة" : "Select instance"} /></SelectTrigger><SelectContent>{selectedTenantInstances.filter((instance) => instance.status !== "archived").map((instance) => <SelectItem key={instance.id} value={String(instance.id)}>{instance.name}</SelectItem>)}</SelectContent></Select></div><div className="space-y-2"><Label>{ar ? "الخطة المجانية" : "Free plan"}</Label><Select name="planId" value={freePlanId} onValueChange={setFreePlanId} required><SelectTrigger><SelectValue placeholder={ar ? "اختر الخطة" : "Select plan"} /></SelectTrigger><SelectContent>{freePlans.map((plan) => <SelectItem key={plan.id} value={String(plan.id)}>{plan.nameAr}</SelectItem>)}</SelectContent></Select></div></div><FormActions pending={createFreeSubscription.isPending} onCancel={() => setFreeSubscriptionDialog(false)} label={ar ? "تفعيل الاشتراك" : "Activate subscription"} /></form></DialogContent></Dialog>
        <Dialog open={paidSubscriptionDialog} onOpenChange={setPaidSubscriptionDialog}><DialogContent dir={ar ? "rtl" : "ltr"}><form onSubmit={submitPaidSubscription}><DialogHeader><DialogTitle>{ar ? "بدء اشتراك مدفوع" : "Start paid subscription"}</DialogTitle><DialogDescription>{ar ? "سيتم إنشاء اشتراك معلق ثم فتح Stripe Checkout. لا يصبح نشطاً من العودة وحدها؛ Webhook الموثق هو مصدر الحقيقة." : "A pending subscription will be created and Stripe Checkout opened. A redirect alone never activates it; the verified webhook is the source of truth."}</DialogDescription></DialogHeader><div className="grid gap-4 py-5"><div className="space-y-2"><Label>{ar ? "العميل" : "Tenant"}</Label><Select value={paidTenantId} onValueChange={(value) => { setPaidTenantId(value); setPaidInstanceId(""); }} required><SelectTrigger><SelectValue placeholder={ar ? "اختر العميل" : "Select tenant"} /></SelectTrigger><SelectContent>{tenants.filter((tenant) => tenant.status === "active").map((tenant) => <SelectItem key={tenant.id} value={String(tenant.id)}>{tenant.name}</SelectItem>)}</SelectContent></Select></div><div className="space-y-2"><Label>{ar ? "نسخة النظام" : "System instance"}</Label><Select value={paidInstanceId} onValueChange={setPaidInstanceId} required disabled={!paidTenantId}><SelectTrigger><SelectValue placeholder={ar ? "اختر النسخة" : "Select instance"} /></SelectTrigger><SelectContent>{instances.filter((instance) => String(instance.tenantId) === paidTenantId && instance.status !== "archived").map((instance) => <SelectItem key={instance.id} value={String(instance.id)}>{instance.name}</SelectItem>)}</SelectContent></Select></div><div className="space-y-2"><Label>{ar ? "الخطة المدفوعة" : "Paid plan"}</Label><Select value={paidPlanId} onValueChange={setPaidPlanId} required><SelectTrigger><SelectValue placeholder={ar ? "اختر الخطة" : "Select plan"} /></SelectTrigger><SelectContent>{paidPlans.map((plan) => <SelectItem key={plan.id} value={String(plan.id)}>{plan.nameAr} · {Number(plan.price).toFixed(3)} {plan.currency}/{plan.billingInterval === "month" ? (ar ? "شهر" : "month") : (ar ? "سنة" : "year")}</SelectItem>)}</SelectContent></Select></div></div><DialogFooter className="gap-2"><Button type="button" variant="outline" onClick={() => setPaidSubscriptionDialog(false)} disabled={createCheckout.isPending}>{ar ? "إلغاء" : "Cancel"}</Button><Button type="submit" className="bg-[#216596] hover:bg-[#16486b]" disabled={createCheckout.isPending || !readinessQuery.data?.configured}>{createCheckout.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />}{ar ? "فتح Stripe Checkout" : "Open Stripe Checkout"}</Button></DialogFooter></form></DialogContent></Dialog>

        <Dialog open={instanceOverridesDialog} onOpenChange={setInstanceOverridesDialog}>
          <DialogContent className="sm:max-w-2xl" dir={ar ? "rtl" : "ltr"}>
            <DialogHeader>
              <DialogTitle>{ar ? `خدمات نسخة ${selectedOverrideInstance?.name ?? ""}` : `Services for ${selectedOverrideInstance?.name ?? "instance"}`}</DialogTitle>
              <DialogDescription>{ar ? "اختر وراثة الخطة أو استثناءً خاصاً. تعطيل الخدمة مركزياً وحالة العميل والنسخة والاشتراك تبقى أعلى أولوية." : "Inherit the plan or set an instance exception. Global, tenant, instance and subscription gates always keep higher priority."}</DialogDescription>
            </DialogHeader>
            <div className="max-h-[500px] space-y-3 overflow-y-auto py-4">
              {instanceOverridesQuery.isLoading ? <div className="flex items-center justify-center gap-2 py-12 text-slate-500"><Loader2 className="h-5 w-5 animate-spin" />{ar ? "جارِ تحميل السياسات…" : "Loading policies…"}</div> : services.length === 0 ? <EmptyState title={ar ? "لا توجد خدمات" : "No services"} description={ar ? "أضف خدمات إلى الكتالوج أولاً." : "Add services to the catalog first."} /> : services.map((service) => {
                const override = instanceOverrides.find((item) => item.serviceId === service.id);
                const policy = override ? (override.isEnabled ? "enabled" : "disabled") : "inherit";
                const pending = (setInstanceOverride.isPending && setInstanceOverride.variables?.serviceId === service.id) || (clearInstanceOverride.isPending && clearInstanceOverride.variables?.serviceId === service.id);
                return <div key={service.id} className={`rounded-2xl border p-4 ${service.isGloballyEnabled && service.isActive ? "border-slate-200" : "border-rose-200 bg-rose-50/50"}`}><div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><div className="flex flex-wrap items-center gap-2"><p className="font-extrabold text-slate-900">{service.nameAr}</p><Badge variant="outline">{service.sectionNameAr}</Badge>{!service.isGloballyEnabled || !service.isActive ? <Badge variant="outline" className={statusClass.failed}>{ar ? "محجوبة مركزياً" : "Centrally blocked"}</Badge> : null}</div><p className="mt-1 text-xs text-slate-500" dir="ltr">{service.code}</p></div><Select value={policy} disabled={pending || !selectedOverrideInstanceId} onValueChange={(value) => { if (!selectedOverrideInstanceId) return; if (value === "inherit") clearInstanceOverride.mutate({ instanceId: selectedOverrideInstanceId, serviceId: service.id }); else setInstanceOverride.mutate({ instanceId: selectedOverrideInstanceId, serviceId: service.id, isEnabled: value === "enabled", reason: ar ? "استثناء يدوي من لوحة الاشتراكات" : "Manual override from subscriptions dashboard", expiresAt: null }); }}><SelectTrigger className="w-full sm:w-44"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="inherit">{ar ? "وراثة الخطة" : "Inherit plan"}</SelectItem><SelectItem value="enabled">{ar ? "تفعيل لهذه النسخة" : "Enable for instance"}</SelectItem><SelectItem value="disabled">{ar ? "تعطيل لهذه النسخة" : "Disable for instance"}</SelectItem></SelectContent></Select></div>{override?.reason ? <p className="mt-2 text-xs text-slate-500">{override.reason}</p> : null}</div>;
              })}
            </div>
            <DialogFooter><Button variant="outline" onClick={() => setInstanceOverridesDialog(false)}>{ar ? "إغلاق" : "Close"}</Button></DialogFooter>
          </DialogContent>
        </Dialog>

        <div className="sr-only" aria-live="polite">{toggleService.isPending || updateTenant.isPending || updateInstance.isPending || updatePlan.isPending || updateSubscription.isPending ? (ar ? "جارِ حفظ التغيير" : "Saving change") : ""}</div>
      </div>
    </AdminLayout>
  );
}

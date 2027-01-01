import AdminLayout from "@/components/AdminLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { trpc } from "@/lib/trpc";
import { Banknote, Check, ChevronLeft, CircleHelp, History, Keyboard, Monitor, ReceiptText, Save, Settings2, SlidersHorizontal, Sparkles, Tag, UserRound, WalletCards } from "lucide-react";
import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";

type TabId = "general" | "customers" | "defaults" | "products" | "shortcuts" | "pickup" | "display" | "presentation";
type DisplaySection = "general" | "basket" | "categories";

const DEFAULT_VALUES: Record<string, string> = {
  posSystem: "default",
  costCenter: "branch-1",
  invoiceReceiving: "default-receiving",
  saleCurrency: "hide",
  invoiceScreen: "hide",
  clock: "show",
  postSaleBehavior: "invoice",
  customerChange: "allow",
  basketPriceLanguage: "arabic",
  invoiceStatusPrompt: "hide",
  rounding: "off",
  tips: "show",
  itemRequest: "default",
  incompleteInvoices: "100",
  invoiceDiscount: "allow",
  firstSearchMatch: "off",
  discountAttempts: "3",
  discountLockHours: "3.00",
  discountCode: "",
  manualInvoiceDate: "off",
  customerDetails: "hide",
  customerNameOnInvoice: "show",
  phoneEmailSelector: "hide",
  defaultCustomer: "walk-in",
  defaultCashier: "MASDAR",
  defaultCurrency: "BHD",
  defaultSaleStatus: "completed",
  defaultBranch: "branch-1",
  productLimit: "200",
  zeroQuantityLimit: "99",
  productsPerScreen: "25",
  productIconColor: "default",
  productIconWidth: "100",
  productIconHeight: "100",
  productSort: "sequential",
  productSortBy: "number",
  imageFit: "contain",
  customTitleOne: "GST Reg",
  customValueOne: "123456789",
  customTitleTwo: "VAT Reg",
  customValueTwo: "987654321",
  shortcutAddItem: "Ctrl+F3",
  shortcutToggleMenu: "Ctrl+Shift+A",
  shortcutCreditList: "Ctrl+F2",
  shortcutPrintItems: "F9",
  shortcutPayInvoice: "F4",
  shortcutQuickSale: "F7",
  shortcutCloseInvoice: "F8",
  shortcutStopRegister: "Ctrl+F10",
  shortcutCashier: "Ctrl+Shift+C",
  shortcutTodaySales: "Ctrl+F1",
  shortcutChangeUnit: "",
  shortcutPaymentCash: "",
  shortcutPaymentBenefit: "",
  shortcutPaymentMastercard: "",
  shortcutPaymentVisa: "",
  shortcutPaymentGift: "",
  shortcutPaymentATM: "",
  shortcutPaymentBank: "",
  presentationResults: "25",
  barcodeScanDelay: "45",
  barcodeCameraRepeatDelay: "650",
  presentationSearch: "name-barcode",
  presentationProduct: "barcode-name-english",
  presentationBasket: "vertical",
  presentationOutOfStockSound: "beep",
  presentationCustomer: "walk-in",
  categoryIconWidth: "178",
  categoryIconHeight: "178",
  categoryImageFit: "contain",
  reportManagerPhone: "",
};

const DEFAULT_TOGGLES: Record<string, boolean> = {
  requireCustomerAtSale: false,
  productImages: true,
  productName: true,
  barcodeInIcon: true,
  hoverName: true,
  quickCash: true,
  showBrands: true,
  showBrandIcons: false,
  categoryImages: true,
  categoryName: true,
  categoryHoverName: true,
  categoryVerticalName: false,
  showBlankCategory: true,
  showBlankBrand: true,
};

const MAIN_TABS: { id: TabId; ar: string; en: string; icon: typeof Settings2 }[] = [
  { id: "general", ar: "عام", en: "General", icon: Settings2 },
  { id: "customers", ar: "إعدادات العميل", en: "Customer settings", icon: UserRound },
  { id: "defaults", ar: "العناصر الافتراضية", en: "Default values", icon: Sparkles },
  { id: "products", ar: "الأصناف", en: "Products", icon: Tag },
  { id: "shortcuts", ar: "الاختصارات", en: "Shortcuts", icon: Keyboard },
  { id: "pickup", ar: "الحقول المخصصة للاستلام", en: "Pickup custom fields", icon: ReceiptText },
  { id: "display", ar: "إعدادات شاشة العرض", en: "Display screen", icon: Monitor },
  { id: "presentation", ar: "إعدادات العرض", en: "Presentation settings", icon: SlidersHorizontal },
];

const SELECT_OPTIONS = {
  yesNo: [
    ["show", "نعم", "Yes"],
    ["hide", "لا", "No"],
  ],
  allowOff: [
    ["allow", "نعم", "Yes"],
    ["off", "لا", "No"],
  ],
  default: [
    ["default", "افتراضي", "Default"],
    ["custom", "مخصص", "Custom"],
  ],
} as const;

export default function AdminPOSSettings() {
  const { isAuthenticated, loading } = useAdminAuth();
  const { language, dir } = useLanguage();
  const [, navigate] = useLocation();
  const isArabic = language === "ar";
  const [values, setValues] = useState<Record<string, string>>({ ...DEFAULT_VALUES });
  const [toggles, setToggles] = useState<Record<string, boolean>>({ ...DEFAULT_TOGGLES });
  const [activeTab, setActiveTab] = useState<TabId>("general");
  const [displaySection, setDisplaySection] = useState<DisplaySection>("general");
  const [terminalId, setTerminalId] = useState<number | null>(null);

  const tr = (ar: string, en: string) => (isArabic ? ar : en);
  const setValue = (key: string, value: string) => setValues((current) => ({ ...current, [key]: value }));
  const setToggle = (key: string, value: boolean) => setToggles((current) => ({ ...current, [key]: value }));
  const utils = trpc.useUtils();
  const terminalsQuery = trpc.pos.terminals.useQuery(undefined, { enabled: isAuthenticated });
  const branchesQuery = trpc.branches.list.useQuery(undefined, { enabled: isAuthenticated });
  const terminalSettingsQuery = trpc.pos.settings.useQuery(
    { terminalId: terminalId ?? 0 },
    { enabled: isAuthenticated && terminalId !== null }
  );
  const settingsAuditQuery = trpc.pos.settingsAudit.useQuery(
    { terminalId: terminalId ?? 0 },
    { enabled: isAuthenticated && terminalId !== null }
  );
  const saveSettingsMutation = trpc.pos.saveSettings.useMutation({
    onSuccess: async (_, input) => {
      await Promise.all([
        utils.pos.settings.invalidate({ terminalId: input.terminalId }),
        utils.pos.settingsAudit.invalidate({ terminalId: input.terminalId }),
      ]);
      toast.success(tr("تم حفظ إعدادات المحطة في قاعدة البيانات.", "Terminal settings were saved to the database."));
    },
    onError: (error) => toast.error(error.message || tr("تعذر حفظ إعدادات المحطة.", "Unable to save terminal settings.")),
  });
  const selectedTerminal = terminalsQuery.data?.find((terminal) => terminal.id === terminalId) ?? null;

  useEffect(() => {
    if (!loading && !isAuthenticated) navigate("/admin");
  }, [isAuthenticated, loading, navigate]);

  useEffect(() => {
    const terminals = terminalsQuery.data;
    if (!terminals?.length) {
      setTerminalId(null);
      return;
    }
    setTerminalId((current) => (current && terminals.some((terminal) => terminal.id === current) ? current : terminals[0].id));
  }, [terminalsQuery.data]);

  useEffect(() => {
    if (terminalId === null) return;
    setValues({ ...DEFAULT_VALUES });
    setToggles({ ...DEFAULT_TOGGLES });
  }, [terminalId]);

  useEffect(() => {
    const saved = terminalSettingsQuery.data;
    if (!saved) return;
    setValues({ ...DEFAULT_VALUES, ...saved.values });
    setToggles({ ...DEFAULT_TOGGLES, ...saved.toggles });
  }, [terminalSettingsQuery.data]);

  const saveSettings = () => {
    if (terminalId === null) {
      toast.error(tr("اختر محطة عمل قبل حفظ الإعدادات.", "Choose a terminal before saving settings."));
      return;
    }
    saveSettingsMutation.mutate({ terminalId, values, toggles });
  };

  if (loading) {
    return <AdminLayout><div className="p-6 text-center text-muted-foreground">{tr("جارٍ تحميل إعدادات نقاط البيع...", "Loading POS settings...")}</div></AdminLayout>;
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
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-white/15 ring-1 ring-white/20"><Settings2 className="h-4 w-4" /></span>
                <span className="text-xs font-semibold tracking-wide">{tr("نقاط البيع", "Point of sale")}</span>
              </div>
              <h1 className="text-xl font-bold text-white sm:text-2xl">{tr("إعدادات نقاط البيع", "Point of sale settings")}</h1>
              <p className="mt-1 text-sm text-sky-100">{tr("إعدادات محفوظة لكل محطة عمل بصورة مستقلة للمبيعات والكاشير وشاشة العرض.", "Settings are saved separately for each sales, cashier, and presentation terminal.")}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="border border-white/25 bg-white/10 px-2.5 py-1 text-white hover:bg-white/10"><Check className="me-1 h-3.5 w-3.5" />{selectedTerminal ? tr("حفظ لكل محطة", "Saved per terminal") : tr("جارٍ تحميل المحطات", "Loading terminals")}</Badge>
              <Button onClick={saveSettings} disabled={!selectedTerminal || saveSettingsMutation.isPending || terminalSettingsQuery.isLoading} className="bg-white text-sky-800 hover:bg-sky-50"><Save className="me-1.5 h-4 w-4" />{saveSettingsMutation.isPending ? tr("جارٍ الحفظ...", "Saving...") : tr("حفظ إعدادات المحطة", "Save terminal settings")}</Button>
            </div>
          </div>
        </section>

        <Card className="mt-5 border-sky-100 bg-gradient-to-l from-white to-sky-50/70 shadow-sm">
          <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-slate-800">{tr("محطة العمل", "Workstation")}</p>
              <p className="mt-1 text-xs text-slate-500">{tr("اختر المحطة التي تريد تحميل إعداداتها وتعديلها. لا تؤثر التغييرات في إعدادات المحطات الأخرى.", "Select the terminal whose settings you want to load and edit. Changes do not affect other terminals.")}</p>
            </div>
            <div className="w-full sm:w-80">
              <Select value={terminalId?.toString() ?? ""} onValueChange={(value) => setTerminalId(Number(value))} disabled={terminalsQuery.isLoading || !terminalsQuery.data?.length}>
                <SelectTrigger className="h-11 border-sky-200 bg-white text-start"><SelectValue placeholder={tr("اختر محطة العمل", "Select workstation")} /></SelectTrigger>
                <SelectContent>
                  {terminalsQuery.data?.map((terminal) => <SelectItem key={terminal.id} value={terminal.id.toString()}>{isArabic ? terminal.name : terminal.nameEn || terminal.name} · {terminal.code}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        <Card className="mt-5 overflow-hidden border-slate-200 shadow-sm">
          <CardHeader className="border-b border-slate-100 bg-gradient-to-l from-slate-50 to-white">
            <CardTitle className="flex items-center gap-2 text-base text-slate-800"><span className="grid h-8 w-8 place-items-center rounded-lg bg-sky-100 text-sky-700"><History className="h-4 w-4" /></span>{tr("سجل تدقيق إعدادات المحطة", "Terminal settings audit log")}</CardTitle>
            <CardDescription>{tr("يوضح من غيّر الإعدادات ومتى، مع الحقول التي تم تعديلها للمحطة المحددة.", "Shows who changed this terminal’s settings, when, and which fields changed.")}</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-right text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-4 py-3">{tr("المدير", "Administrator")}</th><th className="px-4 py-3">{tr("وقت التعديل", "Changed at")}</th><th className="px-4 py-3">{tr("الحقول المعدلة", "Changed fields")}</th></tr></thead>
                <tbody>
                  {settingsAuditQuery.data?.length ? settingsAuditQuery.data.map((entry) => {
                    const fields = parseChangedFields(entry.changedFieldsJson);
                    return <tr key={entry.id} className="border-t border-slate-100 text-slate-700"><td className="px-4 py-3 font-semibold">{entry.adminName}</td><td className="px-4 py-3">{new Intl.DateTimeFormat(isArabic ? "ar-BH" : "en-GB", { dateStyle: "medium", timeStyle: "short" }).format(new Date(entry.changedAt))}</td><td className="px-4 py-3"><div className="flex flex-wrap gap-1.5">{fields.slice(0, 5).map((field) => <Badge key={field} variant="outline" className="border-sky-100 bg-sky-50 text-sky-700">{field.replace(/^(values|toggles)\./, "")}</Badge>)}{fields.length > 5 ? <Badge variant="outline" className="border-slate-200 text-slate-500">+{fields.length - 5}</Badge> : null}</div></td></tr>;
                  }) : <tr><td colSpan={3} className="px-4 py-8 text-center text-slate-500">{tr("لا توجد تعديلات مسجلة لهذه المحطة حتى الآن.", "No changes have been recorded for this terminal yet.")}</td></tr>}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        <Tabs value={activeTab} onValueChange={(value) => setActiveTab(value as TabId)} className="mt-5 gap-4">
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm">
            <TabsList className="h-auto w-max min-w-full justify-start gap-1 bg-transparent p-0">
              {MAIN_TABS.map((tab) => {
                const Icon = tab.icon;
                return <TabsTrigger key={tab.id} value={tab.id} className="h-10 flex-none gap-2 rounded-xl px-3 text-xs text-slate-600 data-[state=active]:bg-sky-600 data-[state=active]:text-white data-[state=active]:shadow-sm sm:px-4 sm:text-sm"><Icon className="h-4 w-4" />{isArabic ? tab.ar : tab.en}</TabsTrigger>;
              })}
            </TabsList>
          </div>

          <TabsContent value="general"><SettingsCard title={tr("الإعدادات العامة", "General settings")} description={tr("حدد سلوك نقطة البيع الافتراضي، دورة الفاتورة، والقيود التشغيلية.", "Set default POS behavior, invoice workflow, and operating safeguards.")} icon={Settings2}>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              <SelectField label={tr("نظام نقاط البيع", "POS system")} value={values.posSystem} onChange={(value) => setValue("posSystem", value)} options={[["default", tr("افتراضي", "Default")], ["retail", tr("تجزئة", "Retail")]]} />
              <SelectField label={tr("استقبال الفاتورة", "Invoice receiving")} value={values.invoiceReceiving} onChange={(value) => setValue("invoiceReceiving", value)} options={[["default-receiving", tr("الاستقبال الافتراضي", "Default receiving")], ["counter", tr("شباك المبيعات", "Sales counter")]]} />
              <SelectField label={tr("مركز التكلفة", "Cost center")} value={values.costCenter} onChange={(value) => setValue("costCenter", value)} options={[["branch-1", tr("الفرع رقم 1", "Branch 1")], ["head-office", tr("الإدارة الرئيسية", "Head office")]]} />
              <SelectField label={tr("حذف ما بعد البيع", "After-sale action")} value={values.postSaleBehavior} onChange={(value) => setValue("postSaleBehavior", value)} options={[["invoice", tr("الفاتورة", "Invoice")], ["new-sale", tr("عملية بيع جديدة", "New sale")]]} />
              <SelectField label={tr("إظهار نوع عملة البيع", "Show sale currency")} value={values.saleCurrency} onChange={(value) => setValue("saleCurrency", value)} options={SELECT_OPTIONS.yesNo.map(([value, ar, en]) => [value, tr(ar, en)])} />
              <SelectField label={tr("عرض شاشة قائمة الفاتورة", "Show invoice list screen")} value={values.invoiceScreen} onChange={(value) => setValue("invoiceScreen", value)} options={SELECT_OPTIONS.yesNo.map(([value, ar, en]) => [value, tr(ar, en)])} />
              <SelectField label={tr("اسم اختيار حالة الفاتورة", "Prompt for invoice status")} value={values.invoiceStatusPrompt} onChange={(value) => setValue("invoiceStatusPrompt", value)} options={SELECT_OPTIONS.yesNo.map(([value, ar, en]) => [value, tr(ar, en)])} />
              <SelectField label={tr("السماح بتغيير العميل بعد إضافة الأصناف إلى السلة", "Allow customer changes after adding items")} value={values.customerChange} onChange={(value) => setValue("customerChange", value)} options={SELECT_OPTIONS.allowOff.map(([value, ar, en]) => [value, tr(ar, en)])} />
              <SelectField label={tr("ظهور السعر في السلة", "Price language in basket")} value={values.basketPriceLanguage} onChange={(value) => setValue("basketPriceLanguage", value)} options={[["arabic", tr("عربي", "Arabic")], ["english", tr("إنجليزي", "English")]]} />
              <SelectField label={tr("إظهار الوقت", "Show time")} value={values.clock} onChange={(value) => setValue("clock", value)} options={SELECT_OPTIONS.yesNo.map(([value, ar, en]) => [value, tr(ar, en)])} />
              <SelectField label={tr("التقريب", "Rounding")} value={values.rounding} onChange={(value) => setValue("rounding", value)} options={[["off", tr("تعطيل", "Disabled")], ["five", tr("إلى أقرب 5 فلوس", "To nearest 5 fils")]]} />
              <SelectField label={tr("تلميحات", "Tooltips")} value={values.tips} onChange={(value) => setValue("tips", value)} options={SELECT_OPTIONS.yesNo.map(([value, ar, en]) => [value, tr(ar, en)])} />
              <SelectField label={tr("طلب الصنف", "Item request")} value={values.itemRequest} onChange={(value) => setValue("itemRequest", value)} options={SELECT_OPTIONS.default.map(([value, ar, en]) => [value, tr(ar, en)])} />
              <SelectField label={tr("إضافة الخصم إلى الفاتورة", "Add discount to invoice")} value={values.invoiceDiscount} onChange={(value) => setValue("invoiceDiscount", value)} options={SELECT_OPTIONS.allowOff.map(([value, ar, en]) => [value, tr(ar, en)])} />
              <SelectField label={tr("الإدخال اليدوي لتاريخ الفاتورة", "Manual invoice date entry")} value={values.manualInvoiceDate} onChange={(value) => setValue("manualInvoiceDate", value)} options={SELECT_OPTIONS.yesNo.map(([value, ar, en]) => [value, tr(ar, en)])} />
              <FormField label={tr("عدد الفواتير غير المكتملة (الحد الأعلى 100 فاتورة)", "Incomplete invoices (maximum 100)")}><Input type="number" min="1" max="100" value={values.incompleteInvoices} onChange={(event) => setValue("incompleteInvoices", event.target.value)} /></FormField>
              <SelectField label={tr("اختيار أول صنف مطابق لكلمة البحث تلقائياً", "Auto-select first item matching search")} value={values.firstSearchMatch} onChange={(value) => setValue("firstSearchMatch", value)} options={SELECT_OPTIONS.yesNo.map(([value, ar, en]) => [value, tr(ar, en)])} className="xl:col-span-3" />
              <FormField label={tr("عدد مرات المحاولة لإدخال كود الخصم", "Discount code attempt limit")}><Input type="number" min="1" value={values.discountAttempts} onChange={(event) => setValue("discountAttempts", event.target.value)} /></FormField>
              <FormField label={tr("فترة الحظر بعد تجاوز محاولات إدخال كود الخصم (بالساعات)", "Lockout duration after discount-code attempts (hours)")}><Input type="number" min="0" step="0.25" value={values.discountLockHours} onChange={(event) => setValue("discountLockHours", event.target.value)} /></FormField>
              <FormField label={tr("إدخال الخصم بواسطة كود سري", "Secret code for discount entry")}><Input type="password" value={values.discountCode} onChange={(event) => setValue("discountCode", event.target.value)} placeholder="••••••" /></FormField>
              <FormField label={tr("رقم واتساب مدير تقارير الوردية", "Shift report manager WhatsApp")}><Input dir="ltr" inputMode="tel" value={values.reportManagerPhone} onChange={(event) => setValue("reportManagerPhone", event.target.value)} placeholder="973XXXXXXXX" aria-describedby="pos-report-manager-phone-help" /></FormField>
              <p id="pos-report-manager-phone-help" className="-mt-2 text-xs leading-5 text-slate-500 md:col-span-2 xl:col-span-3">{tr("يُستخدم هذا الرقم تلقائياً لإرسال ملف PDF لسجل اليومية عند إنهاء وردية هذه المحطة.", "This number receives the daily-register PDF automatically when this terminal's shift is closed.")}</p>
            </div>
          </SettingsCard></TabsContent>

          <TabsContent value="customers"><SettingsCard title={tr("إعدادات العميل", "Customer settings")} description={tr("تحكم في ظهور بيانات العميل وكيفية إظهارها داخل الفاتورة.", "Control customer information visibility and the way it appears on invoices.")} icon={UserRound}>
            <div className="grid gap-4 md:grid-cols-3">
              <SelectField label={tr("إظهار تفاصيل العميل", "Show customer details")} value={values.customerDetails} onChange={(value) => setValue("customerDetails", value)} options={SELECT_OPTIONS.yesNo.map(([value, ar, en]) => [value, tr(ar, en)])} />
              <SelectField label={tr("إظهار توضيح العميل في الفاتورة", "Show customer note on invoice")} value={values.customerNameOnInvoice} onChange={(value) => setValue("customerNameOnInvoice", value)} options={SELECT_OPTIONS.yesNo.map(([value, ar, en]) => [value, tr(ar, en)])} />
              <SelectField label={tr("السماح باختيار موبايل وإيميل العميل", "Allow phone and email selection")} value={values.phoneEmailSelector} onChange={(value) => setValue("phoneEmailSelector", value)} options={SELECT_OPTIONS.yesNo.map(([value, ar, en]) => [value, tr(ar, en)])} />
              <div className="md:col-span-3"><ToggleField label={tr("إلزام إدخال بيانات العميل عند عدم اختياره — اسم أو رقم حساب أو هاتف", "Require customer identification when no customer is selected — name, account, or phone")} checked={toggles.requireCustomerAtSale} onChange={(value) => setToggle("requireCustomerAtSale", value)} /></div>
            </div>
          </SettingsCard></TabsContent>

          <TabsContent value="defaults"><SettingsCard title={tr("العناصر الافتراضية", "Default values")} description={tr("حدد الكاشير والعميل وحالة البيع المُستخدمة عند بدء عملية جديدة.", "Choose the cashier, customer, and sale status used when starting a new transaction.")} icon={Sparkles}>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              <SelectField label={tr("العميل الافتراضي", "Default customer")} value={values.defaultCustomer} onChange={(value) => setValue("defaultCustomer", value)} options={[["walk-in", tr("نقداً - CASH (العميل)", "Cash walk-in customer")], ["registered", tr("آخر عميل مسجل", "Last registered customer")]]} />
              <SelectField label={tr("الكاشير الافتراضي", "Default cashier")} value={values.defaultCashier} onChange={(value) => setValue("defaultCashier", value)} options={[["MASDAR", "MASDAR"], ["manager", tr("مدير النظام", "System manager")]]} />
              <SelectField label={tr("العملة الافتراضية", "Default currency")} value={values.defaultCurrency} onChange={(value) => setValue("defaultCurrency", value)} options={[["BHD", "BHD"], ["USD", "USD"]]} />
              <SelectField label={tr("حالة البيع الافتراضية", "Default sales status")} value={values.defaultSaleStatus} onChange={(value) => setValue("defaultSaleStatus", value)} options={[["completed", tr("عملية مكتملة", "Completed")], ["pending", tr("معلقة", "Pending")]]} />
              <div className="space-y-2 text-sm">
                <p className="font-semibold">{tr("الفرع", "Branch")}</p>
                <p>{branchesQuery.data?.find((branch) => branch.id === terminalsQuery.data?.find((terminal) => terminal.id === terminalId)?.branchId)?.name ?? tr("غير مرتبط بفرع", "Not linked to a branch")}</p>
                <a href="/point-of-sale/terminals" className="font-semibold text-sky-700 underline">{tr("تغييره من محطات الكاشير", "Change it in tills")}</a>
              </div>
            </div>
          </SettingsCard></TabsContent>

          <TabsContent value="products"><SettingsCard title={tr("إعدادات الأصناف", "Product settings")} description={tr("اضبط طريقة عرض الأصناف وصورها وترتيبها داخل واجهة نقطة البيع.", "Configure how products, images, and sorting appear in the POS workspace.")} icon={Tag}>
            <div className="grid gap-5 xl:grid-cols-3">
              <div className="space-y-4 xl:col-span-3 xl:grid xl:grid-cols-3 xl:gap-4 xl:space-y-0">
                <FormField label={tr("عرض الأصناف", "Product limit")}><Input type="number" min="1" value={values.productLimit} onChange={(event) => setValue("productLimit", event.target.value)} /></FormField>
                <FormField label={tr("الأصناف التي لها وزن يساوي صفر", "Items with zero weight")}><Input type="number" min="0" value={values.zeroQuantityLimit} onChange={(event) => setValue("zeroQuantityLimit", event.target.value)} /></FormField>
                <RangeField label={tr("عدد الأصناف للعرض في واجهة نقاط البيع", "Products shown in POS screen")} value={values.productsPerScreen} onChange={(value) => setValue("productsPerScreen", value)} min={5} max={50} />
                <SelectField label={tr("أيقون لون الصنف", "Product icon colour")} value={values.productIconColor} onChange={(value) => setValue("productIconColor", value)} options={[["default", tr("افتراضي", "Default")], ["category", tr("حسب التصنيف", "By category")]]} />
                <RangeField label={tr("حجم أيقونات الأصناف — العرض", "Product icon width")} value={values.productIconWidth} onChange={(value) => setValue("productIconWidth", value)} min={60} max={160} />
                <RangeField label={tr("حجم أيقونات الأصناف — الطول", "Product icon height")} value={values.productIconHeight} onChange={(value) => setValue("productIconHeight", value)} min={60} max={160} />
                <SelectField label={tr("الترتيب الافتراضي للأصناف", "Default product sort")} value={values.productSort} onChange={(value) => setValue("productSort", value)} options={[["sequential", tr("تتابعي", "Sequential")], ["alphabetical", tr("أبجدي", "Alphabetical")]]} />
                <SelectField label={tr("الترتيب حسب", "Sort by")} value={values.productSortBy} onChange={(value) => setValue("productSortBy", value)} options={[["number", tr("الرقم", "Number")], ["name", tr("الاسم", "Name")]]} />
                <SelectField label={tr("تنسيق الصورة", "Image fit")} value={values.imageFit} onChange={(value) => setValue("imageFit", value)} options={[["contain", tr("تحدد حسب حجم الأيقونة", "Fit icon size")], ["cover", tr("تعبئة الأيقونة", "Fill icon")]]} />
              </div>
              <div className="xl:col-span-3"><div className="grid gap-2 rounded-2xl border border-slate-100 bg-slate-50/80 p-4 sm:grid-cols-2 xl:grid-cols-4">
                <ToggleField label={tr("صور الأصناف", "Product images")} checked={toggles.productImages} onChange={(value) => setToggle("productImages", value)} />
                <ToggleField label={tr("إظهار اسم الصنف دائماً على أيقونة الصنف", "Always show product name") } checked={toggles.productName} onChange={(value) => setToggle("productName", value)} />
                <ToggleField label={tr("كود الباركود دائماً على أيقونة الصنف", "Always show barcode") } checked={toggles.barcodeInIcon} onChange={(value) => setToggle("barcodeInIcon", value)} />
                <ToggleField label={tr("إظهار الاسم عند تمرير الماوس على أيقونة الصنف", "Show name on hover") } checked={toggles.hoverName} onChange={(value) => setToggle("hoverName", value)} />
              </div></div>
            </div>
          </SettingsCard></TabsContent>

          <TabsContent value="shortcuts"><SettingsCard title={tr("اختصارات لوحة المفاتيح", "Keyboard shortcuts")} description={tr("خصص مفاتيح إجراءات البيع السريعة ووسائل الدفع لتسريع عمل الكاشير.", "Customize fast sale actions and payment keys to speed up cashier work.")} icon={Keyboard}>
            <div className="grid gap-x-5 gap-y-4 md:grid-cols-2 xl:grid-cols-3">
              <ShortcutField label={tr("إدخال عنصر", "Add item")} value={values.shortcutAddItem} onChange={(value) => setValue("shortcutAddItem", value)} />
              <ShortcutField label={tr("إضافة العميل", "Add customer")} value={values.shortcutToggleMenu} onChange={(value) => setValue("shortcutToggleMenu", value)} />
              <ShortcutField label={tr("إدخال العملاء", "Customer entry")} value={values.shortcutCashier} onChange={(value) => setValue("shortcutCashier", value)} />
              <ShortcutField label={tr("إيقاف البيع", "Pause sale")} value={values.shortcutQuickSale} onChange={(value) => setValue("shortcutQuickSale", value)} />
              <ShortcutField label={tr("دفع فاتورة البيع", "Pay sale invoice")} value={values.shortcutPayInvoice} onChange={(value) => setValue("shortcutPayInvoice", value)} />
              <ShortcutField label={tr("قائمة المواد المطبوعة", "Printed item list")} value={values.shortcutPrintItems} onChange={(value) => setValue("shortcutPrintItems", value)} />
              <ShortcutField label={tr("إيقاف التسجيل", "Stop register")} value={values.shortcutStopRegister} onChange={(value) => setValue("shortcutStopRegister", value)} />
              <ShortcutField label={tr("خدمة فاتورة البيع", "Sale invoice service")} value={values.shortcutCloseInvoice} onChange={(value) => setValue("shortcutCloseInvoice", value)} />
              <ShortcutField label={tr("المبيعات المعلقة المفتوحة", "Open suspended sales")} value={values.shortcutCreditList} onChange={(value) => setValue("shortcutCreditList", value)} />
              <ShortcutField label={tr("مبيعات اليوم", "Today's sales")} value={values.shortcutTodaySales} onChange={(value) => setValue("shortcutTodaySales", value)} />
              <ShortcutField label={tr("تغيير الوحدة", "Change unit")} value={values.shortcutChangeUnit} onChange={(value) => setValue("shortcutChangeUnit", value)} />
              <ShortcutField label={tr("فتح قائمة المنتجات", "Open product list")} value={values.shortcutToggleMenu} onChange={(value) => setValue("shortcutToggleMenu", value)} />
              <ShortcutField label={tr("إضافة مصروف", "Add expense")} value={values.shortcutAddItem} onChange={(value) => setValue("shortcutAddItem", value)} />
              <ShortcutField label={tr("فتح تقرير السجل", "Open register report")} value={values.shortcutTodaySales} onChange={(value) => setValue("shortcutTodaySales", value)} />
              <ShortcutField label={tr("فتح قائمة المبيعات", "Open sales list")} value={values.shortcutCreditList} onChange={(value) => setValue("shortcutCreditList", value)} />
            </div>
            <div className="mt-6 border-t border-slate-100 pt-5"><div className="mb-4 flex items-center gap-2"><WalletCards className="h-4 w-4 text-sky-600" /><h3 className="text-sm font-bold text-slate-800">{tr("اختصارات طرق الدفع", "Payment method shortcuts")}</h3></div><div className="grid gap-x-5 gap-y-4 md:grid-cols-2 xl:grid-cols-3">
              <ShortcutField label="Cash نقداً" value={values.shortcutPaymentCash} onChange={(value) => setValue("shortcutPaymentCash", value)} />
              <ShortcutField label="Benefit بنفت" value={values.shortcutPaymentBenefit} onChange={(value) => setValue("shortcutPaymentBenefit", value)} />
              <ShortcutField label="Mastercard ماستر كارد" value={values.shortcutPaymentMastercard} onChange={(value) => setValue("shortcutPaymentMastercard", value)} />
              <ShortcutField label="Visa كارد" value={values.shortcutPaymentVisa} onChange={(value) => setValue("shortcutPaymentVisa", value)} />
              <ShortcutField label={tr("بطاقة هدية", "Gift card")} value={values.shortcutPaymentGift} onChange={(value) => setValue("shortcutPaymentGift", value)} />
              <ShortcutField label="ATM شبكة" value={values.shortcutPaymentATM} onChange={(value) => setValue("shortcutPaymentATM", value)} />
              <ShortcutField label={tr("تحويل بنك السلام", "Bank Al Salam transfer")} value={values.shortcutPaymentBank} onChange={(value) => setValue("shortcutPaymentBank", value)} />
            </div></div>
          </SettingsCard></TabsContent>

          <TabsContent value="pickup"><SettingsCard title={tr("الحقول المخصصة للاستلام", "Pickup custom fields")} description={tr("أضف مسميات وقيمًا تعريفية تظهر مع وثائق الاستلام والفاتورة.", "Add labels and reference values that appear on pickup documents and invoices.")} icon={ReceiptText}>
            <div className="grid gap-4 md:grid-cols-2">
              <FormField label={tr("حقل مخصص 1 العنوان", "Custom field 1 title")}><Input dir="ltr" value={values.customTitleOne} onChange={(event) => setValue("customTitleOne", event.target.value)} /></FormField>
              <FormField label={tr("حقل مخصص 1 القيمة", "Custom field 1 value")}><Input dir="ltr" value={values.customValueOne} onChange={(event) => setValue("customValueOne", event.target.value)} /></FormField>
              <FormField label={tr("حقل مخصص 2 عنوان", "Custom field 2 title")}><Input dir="ltr" value={values.customTitleTwo} onChange={(event) => setValue("customTitleTwo", event.target.value)} /></FormField>
              <FormField label={tr("حقل مخصص 2 القيمة", "Custom field 2 value")}><Input dir="ltr" value={values.customValueTwo} onChange={(event) => setValue("customValueTwo", event.target.value)} /></FormField>
            </div>
          </SettingsCard></TabsContent>

          <TabsContent value="display"><SettingsCard title={tr("إعدادات شاشة العرض", "Display screen settings")} description={tr("جهّز شاشة العرض الموجهة للعميل قبل تشغيل نقطة البيع.", "Prepare the customer-facing display before opening the POS terminal.")} icon={Monitor}>
            <div className="grid gap-4 md:grid-cols-2"><SelectField label={tr("شاشة العرض الافتراضية", "Default display screen")} value={values.invoiceScreen} onChange={(value) => setValue("invoiceScreen", value)} options={[["hide", tr("لا توجد شاشة عرض متصلة", "No display connected")], ["customer", tr("شاشة العميل", "Customer display")]]} /><SelectField label={tr("إظهار ملخص الفاتورة", "Show invoice summary")} value={values.clock} onChange={(value) => setValue("clock", value)} options={SELECT_OPTIONS.yesNo.map(([value, ar, en]) => [value, tr(ar, en)])} /></div>
            <div className="mt-5 rounded-2xl border border-sky-100 bg-sky-50/70 p-4"><div className="flex gap-3"><CircleHelp className="mt-0.5 h-5 w-5 shrink-0 text-sky-600" /><div><p className="font-semibold text-sky-900">{tr("معلومة تشغيلية", "Operational note")}</p><p className="mt-1 text-sm leading-6 text-sky-800">{tr("ستُستخدم هذه القيم عند ربط شاشة عميل فعلية بمحطة البيع. لا تؤثر على سجل المبيعات الحالي.", "These values apply when a real customer display is linked to the POS terminal. They do not affect the current sales ledger.")}</p></div></div></div>
          </SettingsCard></TabsContent>

          <TabsContent value="presentation"><SettingsCard title={tr("إعدادات العرض", "Presentation settings")} description={tr("تحكم في نتائج البحث، سلة البيع، والأقسام الظاهرة للكاشير.", "Control search results, the sale basket, and the categories available to cashiers.")} icon={SlidersHorizontal}>
            <div className="grid gap-5 lg:grid-cols-[220px_minmax(0,1fr)]">
              <aside className="rounded-2xl border border-slate-100 bg-slate-50/80 p-2"><DisplayNav label={tr("عام", "General")} active={displaySection === "general"} onClick={() => setDisplaySection("general")} /><DisplayNav label={tr("سلة البيع", "Sale basket")} active={displaySection === "basket"} onClick={() => setDisplaySection("basket")} /><DisplayNav label={tr("الفئات", "Categories")} active={displaySection === "categories"} onClick={() => setDisplaySection("categories")} /></aside>
              <div className="rounded-2xl border border-slate-100 bg-white p-4 sm:p-5">
                {displaySection === "general" && <div className="mx-auto max-w-2xl space-y-4"><RangeField label={tr("عدد المنتجات الظاهرة عند البحث", "Products shown in search")} value={values.presentationResults} onChange={(value) => setValue("presentationResults", value)} min={5} max={50} /><RangeField label={tr("مدة انتظار قراءة الباركود (مللي ثانية)", "Barcode scan wait time (ms)")} value={values.barcodeScanDelay} onChange={(value) => setValue("barcodeScanDelay", value)} min={25} max={500} /><RangeField label={tr("حساسية تكرار قراءة الكاميرا (مللي ثانية)", "Camera repeat-scan sensitivity (ms)")} value={values.barcodeCameraRepeatDelay} onChange={(value) => setValue("barcodeCameraRepeatDelay", value)} min={300} max={1500} /><SelectField label={tr("تنسيق عرض النتائج في قائمة البحث", "Search results layout")} value={values.presentationSearch} onChange={(value) => setValue("presentationSearch", value)} options={[["name-barcode", tr("اسم الصنف - الباركود - السعر - التوفر", "Name · barcode · price · availability")], ["name-price", tr("اسم الصنف - السعر", "Name · price")]]} /><SelectField label={tr("تنسيق عرض اسم المنتج", "Product name display")} value={values.presentationProduct} onChange={(value) => setValue("presentationProduct", value)} options={[["barcode-name-english", tr("رقم الباركود - اسم المنتج - الاسم باللغة الإنجليزية", "Barcode · product code · English name")], ["name", tr("اسم المنتج", "Product name")]]} /><SelectField label={tr("طريقة إدخال الأصناف للسلة", "How to add items to basket")} value={values.presentationBasket} onChange={(value) => setValue("presentationBasket", value)} options={[["vertical", tr("تلقائي", "Automatic")], ["manual", tr("يدوي", "Manual")]]} /><SelectField label={tr("صوت التنبيه عند عدم العثور على الصنف", "Sound when no product is found")} value={values.presentationOutOfStockSound} onChange={(value) => setValue("presentationOutOfStockSound", value)} options={[["off", tr("بلا صوت", "No sound")], ["beep", tr("تنبيه قصير", "Short beep")]]} /><SelectField label={tr("العميل المحدد عند بدء أي عملية بيع", "Customer selected for a new sale")} value={values.presentationCustomer} onChange={(value) => setValue("presentationCustomer", value)} options={[["walk-in", tr("العميل الافتراضي", "Default customer")], ["last", tr("آخر عميل", "Last customer")]]} /><ToggleField label={tr("إظهار النقد السريع", "Show quick cash")} checked={toggles.quickCash} onChange={(value) => setToggle("quickCash", value)} /></div>}
                {displaySection === "basket" && <div className="mx-auto max-w-2xl space-y-4"><ToggleField label={tr("إظهار الفئات والعلامات التجارية", "Show categories and brands")} checked={toggles.showBrands} onChange={(value) => setToggle("showBrands", value)} /><ToggleField label={tr("إظهار الفئات والعلامات التجارية بشكل عمودي", "Show categories and brands vertically")} checked={toggles.showBrandIcons} onChange={(value) => setToggle("showBrandIcons", value)} /><RangeField label={tr("حجم أيقونات الفئات والعلامات التجارية — العرض", "Category and brand icon width")} value={values.categoryIconWidth} onChange={(value) => setValue("categoryIconWidth", value)} min={80} max={240} /><RangeField label={tr("حجم أيقونات الفئات والعلامات التجارية — الطول", "Category and brand icon height")} value={values.categoryIconHeight} onChange={(value) => setValue("categoryIconHeight", value)} min={80} max={240} /><SelectField label={tr("تنسيق الصورة", "Image fit")} value={values.categoryImageFit} onChange={(value) => setValue("categoryImageFit", value)} options={[["contain", tr("تحدد حسب حجم الأيقونة", "Fit icon size")], ["cover", tr("تعبئة الأيقونة", "Fill icon")]]} /><ToggleField label={tr("إظهار صور الفئات والعلامات التجارية", "Show category and brand images")} checked={toggles.categoryImages} onChange={(value) => setToggle("categoryImages", value)} /><ToggleField label={tr("إظهار اسم الصنف دائماً على أيقونة الفئات", "Always show category name")} checked={toggles.categoryName} onChange={(value) => setToggle("categoryName", value)} /><ToggleField label={tr("إظهار الاسم عند تمرير الماوس", "Show name on hover")} checked={toggles.categoryHoverName} onChange={(value) => setToggle("categoryHoverName", value)} /></div>}
                {displaySection === "categories" && <div className="mx-auto max-w-2xl space-y-4"><ToggleField label={tr("إظهار الفئات والعلامات التجارية", "Show categories and brands")} checked={toggles.showBrands} onChange={(value) => setToggle("showBrands", value)} /><ToggleField label={tr("إظهار الفئات والعلامات التجارية بشكل عمودي", "Show categories and brands vertically")} checked={toggles.categoryVerticalName} onChange={(value) => setToggle("categoryVerticalName", value)} /><RangeField label={tr("حجم أيقونات الفئات والعلامات التجارية — العرض", "Category and brand icon width")} value={values.categoryIconWidth} onChange={(value) => setValue("categoryIconWidth", value)} min={80} max={240} /><RangeField label={tr("حجم أيقونات الفئات والعلامات التجارية — الطول", "Category and brand icon height")} value={values.categoryIconHeight} onChange={(value) => setValue("categoryIconHeight", value)} min={80} max={240} /><SelectField label={tr("تنسيق الصورة", "Image fit")} value={values.categoryImageFit} onChange={(value) => setValue("categoryImageFit", value)} options={[["contain", tr("تحدد حسب حجم الأيقونة", "Fit icon size")], ["cover", tr("تعبئة الأيقونة", "Fill icon")]]} /><ToggleField label={tr("إظهار صور الفئات والعلامات التجارية", "Show category and brand images")} checked={toggles.categoryImages} onChange={(value) => setToggle("categoryImages", value)} /><ToggleField label={tr("إظهار اسم الفئة دائماً على أيقونتها", "Always show category name") } checked={toggles.categoryName} onChange={(value) => setToggle("categoryName", value)} /><ToggleField label={tr("إظهار الاسم عند تمرير الماوس على أيقونة الفئة", "Show name on hover") } checked={toggles.categoryHoverName} onChange={(value) => setToggle("categoryHoverName", value)} /><ToggleField label={tr("إظهار الفئة الفارغة", "Show empty category")} checked={toggles.showBlankCategory} onChange={(value) => setToggle("showBlankCategory", value)} /><ToggleField label={tr("إظهار العلامة التجارية الفارغة", "Show empty brand")} checked={toggles.showBlankBrand} onChange={(value) => setToggle("showBlankBrand", value)} /></div>}
              </div>
            </div>
          </SettingsCard></TabsContent>
        </Tabs>

        <div className="mt-5 flex justify-end"><Button onClick={saveSettings} className="min-w-40 bg-sky-600 text-white shadow-sm hover:bg-sky-700"><Save className="me-1.5 h-4 w-4" />{tr("تحديث الإعدادات", "Update settings")}</Button></div>
      </main>
    </AdminLayout>
  );
}

function SettingsCard({ title, description, icon: Icon, children }: { title: string; description: string; icon: typeof Settings2; children: React.ReactNode }) {
  return <Card className="overflow-hidden border-slate-200 shadow-sm"><CardHeader className="border-b border-slate-100 bg-gradient-to-l from-sky-50/70 to-white"><CardTitle className="flex items-center gap-2 text-base text-slate-800"><span className="grid h-8 w-8 place-items-center rounded-lg bg-sky-100 text-sky-700"><Icon className="h-4 w-4" /></span>{title}</CardTitle><CardDescription className="pt-1">{description}</CardDescription></CardHeader><CardContent className="p-4 sm:p-5">{children}</CardContent></Card>;
}

function FormField({ label, children, className = "" }: { label: string; children: React.ReactNode; className?: string }) {
  return <div className={`space-y-1.5 ${className}`}><Label className="text-xs font-semibold leading-5 text-slate-700">{label} <span className="text-sky-600">*</span></Label>{children}</div>;
}

function SelectField({ label, value, onChange, options, className = "" }: { label: string; value: string; onChange: (value: string) => void; options: readonly (readonly [string, string])[]; className?: string }) {
  return <FormField label={label} className={className}><Select value={value} onValueChange={onChange}><SelectTrigger className="bg-white"><SelectValue /></SelectTrigger><SelectContent>{options.map(([optionValue, optionLabel]) => <SelectItem key={optionValue} value={optionValue}>{optionLabel}</SelectItem>)}</SelectContent></Select></FormField>;
}

function ShortcutField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <FormField label={label}><Input dir="ltr" className="font-mono text-xs" value={value} onChange={(event) => onChange(event.target.value)} /></FormField>;
}

function RangeField({ label, value, onChange, min, max }: { label: string; value: string; onChange: (value: string) => void; min: number; max: number }) {
  return <div className="space-y-2"><div className="flex items-center justify-between gap-3"><Label className="text-xs font-semibold leading-5 text-slate-700">{label}</Label><span className="rounded-md bg-sky-50 px-2 py-0.5 font-mono text-xs font-semibold text-sky-700">{value}</span></div><Input className="h-2 cursor-pointer appearance-none rounded-full border-0 bg-slate-200 p-0 accent-sky-600" type="range" min={min} max={max} value={value} onChange={(event) => onChange(event.target.value)} /></div>;
}

function ToggleField({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return <div className="flex min-h-12 items-center justify-between gap-4 rounded-xl border border-slate-100 bg-white px-3 py-2.5 transition-colors hover:border-sky-100 hover:bg-sky-50/30"><Label className="cursor-pointer text-xs font-semibold leading-5 text-slate-700">{label}</Label><Switch checked={checked} onCheckedChange={onChange} /></div>;
}

function DisplayNav({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return <button type="button" onClick={onClick} className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors ${active ? "bg-sky-600 text-white shadow-sm" : "text-slate-600 hover:bg-white hover:text-sky-700"}`}>{label}{active && <ChevronLeft className="h-4 w-4" />}</button>;
}

function parseChangedFields(value: string) {
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((field): field is string => typeof field === "string") : [];
  } catch {
    return [];
  }
}

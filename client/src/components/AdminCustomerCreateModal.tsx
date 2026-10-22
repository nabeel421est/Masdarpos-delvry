import { useEffect, useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight, FileText, Loader2, Paperclip, Pencil, Plus, Trash2, Upload, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import PhoneInput, { composePhone, splitPhone } from "@/components/PhoneInput";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useLanguage } from "@/contexts/LanguageContext";

type AdminCustomerAttachment = {
  key: string;
  url: string;
  name: string;
  type: string;
  size: number;
};

export type AdminCustomerProfileTarget = {
  id: number;
  name: string;
  phone: string;
  preferredLanguage?: "ar" | "en" | null;
  country: string | null;
  city: string | null;
  area: string | null;
  block: string | null;
  road: string | null;
  building: string | null;
  flat: string | null;
  locationLat: string | null;
  locationLng: string | null;
  adminProfile?: string | null;
};

type TabId = "basic" | "details" | "custom" | "files";

const tabOrder: TabId[] = ["basic", "details", "custom", "files"];

const tabMeta: Record<TabId, { ar: string; en: string; number: string }> = {
  basic: { ar: "البيانات الأساسية", en: "Basic information", number: "01" },
  details: { ar: "التفاصيل الإضافية", en: "Additional details", number: "02" },
  custom: { ar: "الحقول المخصصة", en: "Custom fields", number: "03" },
  files: { ar: "الملفات", en: "Files", number: "04" },
};

function Field({ label, children, required = false }: { label: string; children: React.ReactNode; required?: boolean }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-[13px] font-semibold text-slate-700">
        {label} {required && <span className="text-rose-500">*</span>}
      </Label>
      {children}
    </div>
  );
}

function ToggleField({
  label,
  hint,
  checked,
  onCheckedChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex min-h-20 items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-3 transition-colors hover:border-sky-200 hover:bg-sky-50/45">
      <div className="space-y-0.5">
        <p className="text-sm font-bold text-slate-800">{label}</p>
        <p className="text-xs leading-5 text-slate-500">{hint}</p>
      </div>
      <Switch checked={checked} onCheckedChange={onCheckedChange} aria-label={label} className="data-[state=checked]:bg-[#216596]" />
    </div>
  );
}

export function AdminCustomerCreateModal({
  open,
  onClose,
  onSuccess,
  customer,
}: {
  open: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  customer?: AdminCustomerProfileTarget | null;
}) {
  const { language, dir } = useLanguage();
  const utils = trpc.useUtils();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [activeTab, setActiveTab] = useState<TabId>("basic");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [preferredLanguage, setPreferredLanguage] = useState<"ar" | "en">("ar");
  const [dialCountry, setDialCountry] = useState("BH");
  const [country, setCountry] = useState("البحرين");
  const [city, setCity] = useState("المحرق");
  const [area, setArea] = useState("");
  const [block, setBlock] = useState("");
  const [road, setRoad] = useState("");
  const [building, setBuilding] = useState("");
  const [flat, setFlat] = useState("");
  const [locationLat, setLocationLat] = useState("26.173");
  const [locationLng, setLocationLng] = useState("50.548");
  const [company, setCompany] = useState("");
  const [branch, setBranch] = useState("");
  const [driver, setDriver] = useState("");
  const [salesRep, setSalesRep] = useState("");
  const [customerGroup, setCustomerGroup] = useState("General");
  const [priceGroup, setPriceGroup] = useState("Default");
  const [email, setEmail] = useState("");
  const [taxNumber, setTaxNumber] = useState("");
  const [commercialRegistration, setCommercialRegistration] = useState("");
  const [nationalId, setNationalId] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [showInWarehouses, setShowInWarehouses] = useState(true);
  const [showInPurchases, setShowInPurchases] = useState(false);
  const [deferredEnabled, setDeferredEnabled] = useState(false);
  const [posEnabled, setPosEnabled] = useState(true);
  const [rewardPointsEnabled, setRewardPointsEnabled] = useState(true);
  const [customFields, setCustomFields] = useState<string[]>([]);
  const [attachments, setAttachments] = useState<AdminCustomerAttachment[]>([]);
  const isEditing = Boolean(customer);

  const createMutation = trpc.customers.createAdminProfile.useMutation({
    onSuccess: async () => {
      await utils.customers.list.invalidate();
      toast.success(language === "ar" ? "تمت إضافة العميل بنجاح" : "Customer created successfully");
      onSuccess?.();
    },
    onError: (error) => toast.error(error.message || (language === "ar" ? "تعذر حفظ بيانات العميل" : "Could not save customer")),
  });
  const updateMutation = trpc.customers.updateAdminProfile.useMutation({
    onSuccess: async () => {
      await utils.customers.list.invalidate();
      toast.success(language === "ar" ? "تم حفظ تعديل الملف الإداري" : "Administrative profile updated");
      onSuccess?.();
    },
    onError: (error) => toast.error(error.message || (language === "ar" ? "تعذر حفظ التعديلات" : "Could not save changes")),
  });
  const uploadMutation = trpc.customers.uploadAdminAttachment.useMutation({
    onError: (error) => toast.error(error.message || (language === "ar" ? "تعذر رفع الملف" : "Could not upload file")),
  });

  const resetForm = () => {
    setActiveTab("basic");
    setName("");
    setPhone("");
    setPreferredLanguage("ar");
    setDialCountry("BH");
    setCountry("البحرين");
    setCity("المحرق");
    setArea("");
    setBlock("");
    setRoad("");
    setBuilding("");
    setFlat("");
    setLocationLat("26.173");
    setLocationLng("50.548");
    setCompany("");
    setBranch("");
    setDriver("");
    setSalesRep("");
    setCustomerGroup("General");
    setPriceGroup("Default");
    setEmail("");
    setTaxNumber("");
    setCommercialRegistration("");
    setNationalId("");
    setPostalCode("");
    setDeliveryAddress("");
    setShowInWarehouses(true);
    setShowInPurchases(false);
    setDeferredEnabled(false);
    setPosEnabled(true);
    setRewardPointsEnabled(true);
    setCustomFields([]);
    setAttachments([]);
  };

  useEffect(() => {
    if (!open) return;
    if (!customer) {
      resetForm();
      return;
    }
    let profile: Record<string, unknown> = {};
    try { profile = JSON.parse(customer.adminProfile || "{}"); } catch { profile = {}; }
    const phoneParts = splitPhone(customer.phone);
    setActiveTab("basic");
    setName(customer.name || ""); setPhone(phoneParts.local); setDialCountry(phoneParts.dial); setPreferredLanguage(customer.preferredLanguage === "en" ? "en" : "ar");
    setCountry(customer.country || "البحرين"); setCity(customer.city || "المحرق");
    setArea(customer.area || ""); setBlock(customer.block || ""); setRoad(customer.road || "");
    setBuilding(customer.building || ""); setFlat(customer.flat || "");
    setLocationLat(customer.locationLat || "26.173"); setLocationLng(customer.locationLng || "50.548");
    setCompany(String(profile.company || "")); setBranch(String(profile.branch || ""));
    setDriver(String(profile.driver || "")); setSalesRep(String(profile.salesRep || ""));
    setCustomerGroup(String(profile.customerGroup || "General")); setPriceGroup(String(profile.priceGroup || "Default"));
    setEmail(String(profile.email || "")); setTaxNumber(String(profile.taxNumber || ""));
    setCommercialRegistration(String(profile.commercialRegistration || "")); setNationalId(String(profile.nationalId || ""));
    setPostalCode(String(profile.postalCode || "")); setDeliveryAddress(String(profile.deliveryAddress || ""));
    setShowInWarehouses(profile.showInWarehouses !== false); setShowInPurchases(profile.showInPurchases === true);
    setDeferredEnabled(profile.deferredEnabled === true); setPosEnabled(profile.posEnabled !== false); setRewardPointsEnabled(profile.rewardPointsEnabled !== false);
    setCustomFields(Array.isArray(profile.customFields) ? profile.customFields.filter((item): item is string => typeof item === "string").slice(0, 6) : []);
    setAttachments(Array.isArray(profile.attachments) ? profile.attachments.filter((item): item is AdminCustomerAttachment => Boolean(item && typeof item === "object" && "key" in item && "url" in item && "name" in item && "type" in item && "size" in item)).slice(0, 10) : []);
  }, [open, customer]);

  const close = () => {
    if (createMutation.isPending || updateMutation.isPending || uploadMutation.isPending) return;
    onClose();
  };

  const changeTab = (direction: -1 | 1) => {
    const currentIndex = tabOrder.indexOf(activeTab);
    const next = tabOrder[currentIndex + direction];
    if (next) setActiveTab(next);
  };

  const addCustomField = () => {
    if (customFields.length >= 6) {
      toast.error(language === "ar" ? "الحد الأقصى ستة حقول مخصصة" : "Maximum six custom fields");
      return;
    }
    setCustomFields((items) => [...items, ""]);
  };

  const selectFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    const currentCount = attachments.length;
    const acceptedFiles = Array.from(files).slice(0, Math.max(0, 10 - currentCount));
    if (files.length > acceptedFiles.length) {
      toast.info(language === "ar" ? "يمكن إرفاق عشرة ملفات كحد أقصى" : "A maximum of ten files can be attached");
    }
    for (const file of acceptedFiles) {
      if (!['application/pdf', 'image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
        toast.error(language === "ar" ? `نوع الملف غير مدعوم: ${file.name}` : `Unsupported file type: ${file.name}`);
        continue;
      }
      if (file.size > 5 * 1024 * 1024) {
        toast.error(language === "ar" ? `حجم ${file.name} أكبر من 5 ميغابايت` : `${file.name} exceeds 5 MB`);
        continue;
      }
      try {
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
          reader.onerror = () => reject(new Error("file_read_failed"));
          reader.readAsDataURL(file);
        });
        const uploaded = await uploadMutation.mutateAsync({ name: file.name, mimeType: file.type as "application/pdf" | "image/png" | "image/jpeg" | "image/webp", base64 });
        setAttachments((items) => [...items, uploaded]);
      } catch {
        // يظهر خطأ الرفع بواسطة mutation؛ نحافظ على معالجة التحويل كمسار آمن.
      }
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const latitude = Number(locationLat);
    const longitude = Number(locationLng);
    if (name.trim().length < 2) {
      setActiveTab("basic");
      toast.error(language === "ar" ? "يرجى إدخال اسم العميل كاملاً" : "Please enter the customer name");
      return;
    }
    if (phone.replace(/\D/g, "").length < 8) {
      setActiveTab("basic");
      toast.error(language === "ar" ? "يرجى إدخال رقم هاتف صحيح" : "Please enter a valid phone number");
      return;
    }
    if (!country.trim() || !city.trim()) {
      setActiveTab("basic");
      toast.error(language === "ar" ? "الدولة والمدينة حقول مطلوبة" : "Country and city are required");
      return;
    }
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      setActiveTab("basic");
      toast.error(language === "ar" ? "يرجى إدخال إحداثيات موقع صحيحة" : "Please enter valid location coordinates");
      return;
    }
    const payload = {
      name: name.trim(),
      phone: composePhone(dialCountry, phone.trim()),
      preferredLanguage,
      country: country.trim(),
      city: city.trim(),
      area: area.trim(),
      block: block.trim(),
      road: road.trim(),
      building: building.trim(),
      flat: flat.trim(),
      locationLat: latitude,
      locationLng: longitude,
      profile: {
        company: company.trim(),
        branch: branch.trim(),
        driver: driver.trim(),
        salesRep: salesRep.trim(),
        showInWarehouses,
        showInPurchases,
        deferredEnabled,
        posEnabled,
        rewardPointsEnabled,
        email: email.trim(),
        taxNumber: taxNumber.trim(),
        commercialRegistration: commercialRegistration.trim(),
        nationalId: nationalId.trim(),
        customerGroup: customerGroup.trim() || "General",
        priceGroup: priceGroup.trim() || "Default",
        postalCode: postalCode.trim(),
        deliveryAddress: deliveryAddress.trim(),
        customFields: customFields.map((value) => value.trim()).filter(Boolean),
        attachments,
      },
    };
    if (customer) updateMutation.mutate({ id: customer.id, ...payload });
    else createMutation.mutate(payload);
  };

  const isArabic = language === "ar";
  const currentTabIndex = tabOrder.indexOf(activeTab);
  const inputClass = "h-10 border-slate-200 bg-white text-slate-800 shadow-sm placeholder:text-slate-400 focus-visible:border-sky-500 focus-visible:ring-sky-200";

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !nextOpen && close()}>
      <DialogContent dir={dir} className="max-h-[92vh] max-w-5xl overflow-hidden gap-0 border-0 bg-slate-50 p-0 shadow-2xl sm:rounded-2xl">
        <DialogHeader className="relative overflow-hidden bg-[linear-gradient(135deg,#173f5f_0%,#216596_52%,#3289bc_100%)] px-6 py-5 text-white sm:px-8">
          <span aria-hidden="true" className="absolute -end-14 -top-16 h-44 w-44 rounded-full bg-white/10 blur-2xl" />
          <span aria-hidden="true" className="absolute -bottom-20 start-1/3 h-36 w-64 rounded-full bg-sky-300/15 blur-3xl" />
          <div className="relative flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/20 bg-white/15 shadow-lg shadow-slate-900/15">
              {isEditing ? <Pencil className="h-5 w-5" /> : <UserPlus className="h-5 w-5" />}
            </span>
            <div>
              <DialogTitle className="text-lg font-extrabold tracking-tight">{isEditing ? (isArabic ? "تعديل الملف الإداري" : "Edit administrative profile") : (isArabic ? "إضافة عميل جديد" : "Add new customer")}</DialogTitle>
              <DialogDescription className="mt-0.5 text-sm text-sky-100">
                {isEditing ? (isArabic ? "حدّث البيانات والحقول والمرفقات في ملف واحد" : "Update details, fields, and attachments in one profile") : (isArabic ? "ملف عميل إداري متكامل" : "Complete administrative customer profile")}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <Tabs value={activeTab} onValueChange={(value) => setActiveTab(value as TabId)} className="flex min-h-0 flex-1 flex-col">
            <div className="border-b border-slate-200 bg-white px-4 py-3 sm:px-7">
              <TabsList className="grid h-auto w-full grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1.5 md:grid-cols-4">
                {tabOrder.map((tab) => (
                  <TabsTrigger
                    key={tab}
                    value={tab}
                    className="flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-lg px-2 py-2 text-xs font-bold text-slate-500 transition-all data-[state=active]:bg-[#216596] data-[state=active]:text-white data-[state=active]:shadow-md"
                  >
                    <span className="text-[10px] font-semibold opacity-70">{tabMeta[tab].number}</span>
                    <span>{isArabic ? tabMeta[tab].ar : tabMeta[tab].en}</span>
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-8 sm:py-6">
              <TabsContent value="basic" className="m-0 space-y-5 focus-visible:outline-none">
                <div className="rounded-xl border border-sky-100 bg-[linear-gradient(135deg,#f0f9ff_0%,#f8fbff_100%)] px-4 py-3">
                  <p className="text-sm font-bold text-[#216596]">{isArabic ? "هوية العميل وعنوانه" : "Customer identity and address"}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{isArabic ? "ابدأ بالبيانات الأساسية وموقع التوصيل." : "Start with the essential details and delivery location."}</p>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <Field label={isArabic ? "اسم العميل" : "Customer name"} required><Input value={name} onChange={(event) => setName(event.target.value)} className={inputClass} placeholder={isArabic ? "الاسم الكامل" : "Full name"} /></Field>
                  <Field label={isArabic ? "رقم الهاتف" : "Phone number"} required><PhoneInput dialCountry={dialCountry} onDialCountryChange={setDialCountry} value={phone} onChange={setPhone} inputClassName={inputClass} /></Field>
                  <Field label={isArabic ? "لغة رسائل واتساب" : "WhatsApp message language"}><select value={preferredLanguage} onChange={(event) => setPreferredLanguage(event.target.value as "ar" | "en")} className={`${inputClass} w-full rounded-md border px-3`}><option value="ar">AR</option><option value="en">ENG</option></select></Field>
                  <Field label={isArabic ? "الدولة" : "Country"} required><Input value={country} onChange={(event) => setCountry(event.target.value)} className={inputClass} /></Field>
                  <Field label={isArabic ? "المدينة" : "City"} required><Input value={city} onChange={(event) => setCity(event.target.value)} className={inputClass} /></Field>
                </div>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                  <Field label={isArabic ? "المنطقة" : "Area"}><Input value={area} onChange={(event) => setArea(event.target.value)} className={inputClass} /></Field>
                  <Field label={isArabic ? "المجمع" : "Block"}><Input value={block} onChange={(event) => setBlock(event.target.value)} className={inputClass} /></Field>
                  <Field label={isArabic ? "الطريق" : "Road"}><Input value={road} onChange={(event) => setRoad(event.target.value)} className={inputClass} /></Field>
                  <Field label={isArabic ? "المبنى" : "Building"}><Input value={building} onChange={(event) => setBuilding(event.target.value)} className={inputClass} /></Field>
                  <Field label={isArabic ? "الشقة" : "Flat"}><Input value={flat} onChange={(event) => setFlat(event.target.value)} className={inputClass} /></Field>
                </div>
                <div className="grid gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2">
                  <Field label={isArabic ? "خط العرض" : "Latitude"}><Input dir="ltr" inputMode="decimal" value={locationLat} onChange={(event) => setLocationLat(event.target.value)} className={inputClass} /></Field>
                  <Field label={isArabic ? "خط الطول" : "Longitude"}><Input dir="ltr" inputMode="decimal" value={locationLng} onChange={(event) => setLocationLng(event.target.value)} className={inputClass} /></Field>
                </div>
              </TabsContent>

              <TabsContent value="details" className="m-0 space-y-5 focus-visible:outline-none">
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                  <Field label={isArabic ? "الشركة" : "Company"}><Input value={company} onChange={(event) => setCompany(event.target.value)} className={inputClass} /></Field>
                  <Field label={isArabic ? "الفرع" : "Branch"}><Input value={branch} onChange={(event) => setBranch(event.target.value)} className={inputClass} /></Field>
                  <Field label={isArabic ? "المندوب" : "Driver"}><Input value={driver} onChange={(event) => setDriver(event.target.value)} className={inputClass} /></Field>
                  <Field label={isArabic ? "مندوب المبيعات" : "Sales representative"}><Input value={salesRep} onChange={(event) => setSalesRep(event.target.value)} className={inputClass} /></Field>
                  <Field label={isArabic ? "مجموعة العملاء" : "Customer group"}><Input value={customerGroup} onChange={(event) => setCustomerGroup(event.target.value)} className={inputClass} /></Field>
                  <Field label={isArabic ? "مجموعة الأسعار" : "Price group"}><Input value={priceGroup} onChange={(event) => setPriceGroup(event.target.value)} className={inputClass} /></Field>
                  <Field label={isArabic ? "البريد الإلكتروني" : "Email"}><Input type="email" dir="ltr" value={email} onChange={(event) => setEmail(event.target.value)} className={inputClass} /></Field>
                  <Field label={isArabic ? "الرقم الضريبي" : "Tax number"}><Input dir="ltr" value={taxNumber} onChange={(event) => setTaxNumber(event.target.value)} className={inputClass} /></Field>
                  <Field label={isArabic ? "السجل التجاري" : "Commercial registration"}><Input value={commercialRegistration} onChange={(event) => setCommercialRegistration(event.target.value)} className={inputClass} /></Field>
                  <Field label={isArabic ? "الرقم الوطني" : "National ID"}><Input dir="ltr" value={nationalId} onChange={(event) => setNationalId(event.target.value)} className={inputClass} /></Field>
                  <Field label={isArabic ? "الرمز البريدي" : "Postal code"}><Input dir="ltr" value={postalCode} onChange={(event) => setPostalCode(event.target.value)} className={inputClass} /></Field>
                  <Field label={isArabic ? "عنوان التوصيل" : "Delivery address"}><Input value={deliveryAddress} onChange={(event) => setDeliveryAddress(event.target.value)} className={inputClass} /></Field>
                </div>
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  <ToggleField label={isArabic ? "عرض في المخازن" : "Show in warehouses"} hint={isArabic ? "إتاحة العميل في عمليات المخزون." : "Make this customer available in warehouse records."} checked={showInWarehouses} onCheckedChange={setShowInWarehouses} />
                  <ToggleField label={isArabic ? "عرض في المشتريات" : "Show in purchases"} hint={isArabic ? "إتاحة العميل في معاملات المشتريات." : "Make this customer available in purchase records."} checked={showInPurchases} onCheckedChange={setShowInPurchases} />
                  <ToggleField label={isArabic ? "الحساب الآجل" : "Deferred account"} hint={isArabic ? "تفعيل الشراء الآجل للعميل." : "Enable deferred purchasing for this customer."} checked={deferredEnabled} onCheckedChange={setDeferredEnabled} />
                  <ToggleField label={isArabic ? "نقطة البيع" : "Point of sale"} hint={isArabic ? "إتاحة العميل في شاشة نقطة البيع." : "Allow the customer to be selected in POS."} checked={posEnabled} onCheckedChange={setPosEnabled} />
                  <ToggleField label={isArabic ? "نقاط المكافآت" : "Reward points"} hint={isArabic ? "تفعيل برنامج نقاط المكافآت." : "Enable the rewards program."} checked={rewardPointsEnabled} onCheckedChange={setRewardPointsEnabled} />
                </div>
              </TabsContent>

              <TabsContent value="custom" className="m-0 space-y-5 focus-visible:outline-none">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-100 bg-sky-50/60 px-4 py-3">
                  <div>
                    <p className="text-sm font-bold text-[#216596]">{isArabic ? "الحقول المخصصة" : "Custom fields"}</p>
                    <p className="mt-0.5 text-xs text-slate-500">{isArabic ? "يمكن حفظ ستة حقول نصية إضافية كحد أقصى." : "You can save up to six additional text fields."}</p>
                  </div>
                  <Button type="button" variant="outline" onClick={addCustomField} disabled={customFields.length >= 6} className="border-sky-200 bg-white text-[#216596] hover:bg-sky-50">
                    <Plus className="me-1.5 h-4 w-4" />{isArabic ? "إضافة حقل" : "Add field"}
                  </Button>
                </div>
                {customFields.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-white px-5 py-12 text-center">
                    <FileText className="mx-auto h-8 w-8 text-slate-300" />
                    <p className="mt-3 text-sm font-semibold text-slate-600">{isArabic ? "لا توجد حقول مخصصة" : "No custom fields yet"}</p>
                    <p className="mt-1 text-xs text-slate-400">{isArabic ? "أضف حقلاً لتسجيل أي معلومة إضافية عن العميل." : "Add a field for any additional customer information."}</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {customFields.map((value, index) => (
                      <div key={index} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-xs font-extrabold text-[#216596]">{index + 1}</span>
                        <Input value={value} onChange={(event) => setCustomFields((items) => items.map((item, itemIndex) => itemIndex === index ? event.target.value : item))} className={inputClass} placeholder={isArabic ? "قيمة الحقل المخصص" : "Custom field value"} />
                        <Button type="button" variant="ghost" size="icon" onClick={() => setCustomFields((items) => items.filter((_, itemIndex) => itemIndex !== index))} className="shrink-0 text-rose-500 hover:bg-rose-50 hover:text-rose-600" aria-label={isArabic ? "حذف الحقل" : "Delete field"}><Trash2 className="h-4 w-4" /></Button>
                      </div>
                    ))}
                  </div>
                )}
              </TabsContent>

              <TabsContent value="files" className="m-0 space-y-5 focus-visible:outline-none">
                <input ref={fileInputRef} type="file" className="sr-only" accept="application/pdf,image/png,image/jpeg,image/webp" multiple onChange={(event) => void selectFiles(event.target.files)} />
                <button type="button" onClick={() => fileInputRef.current?.click()} disabled={uploadMutation.isPending || attachments.length >= 10} className="group flex w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed border-sky-200 bg-[linear-gradient(135deg,#f0f9ff_0%,#ffffff_100%)] px-5 py-10 text-center transition-colors hover:border-[#216596] hover:bg-sky-50 disabled:cursor-not-allowed disabled:opacity-60">
                  <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#216596] text-white shadow-lg shadow-sky-200/80 transition-transform group-hover:scale-105"><Upload className="h-5 w-5" /></span>
                  <span className="mt-3 text-sm font-extrabold text-[#216596]">{uploadMutation.isPending ? (isArabic ? "جارٍ رفع الملف..." : "Uploading file...") : (isArabic ? "اضغط لاختيار ملفات" : "Click to choose files")}</span>
                  <span className="mt-1 text-xs text-slate-500">PDF, PNG, JPG, WEBP — {isArabic ? "بحد أقصى 5 ميغابايت للملف" : "up to 5 MB per file"}</span>
                </button>
                <div className="flex items-center justify-between text-xs text-slate-500"><span>{isArabic ? "المرفقات المرفوعة" : "Uploaded attachments"}</span><span className="font-bold text-[#216596]">{attachments.length}/10</span></div>
                {attachments.length > 0 && <div className="space-y-2">{attachments.map((attachment) => <div key={attachment.key} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-500"><Paperclip className="h-4 w-4" /></span><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-slate-700">{attachment.name}</p><p className="mt-0.5 text-xs text-slate-400">{(attachment.size / 1024).toFixed(1)} KB</p></div><Button type="button" variant="ghost" size="icon" onClick={() => setAttachments((items) => items.filter((item) => item.key !== attachment.key))} className="text-rose-500 hover:bg-rose-50 hover:text-rose-600" aria-label={isArabic ? "حذف الملف" : "Remove file"}><Trash2 className="h-4 w-4" /></Button></div>)}</div>}
              </TabsContent>
            </div>
          </Tabs>

          <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-white px-5 py-4 sm:px-8">
            <Button type="button" variant="ghost" onClick={close} disabled={createMutation.isPending || updateMutation.isPending || uploadMutation.isPending} className="text-slate-500 hover:bg-slate-100">{isArabic ? "إلغاء" : "Cancel"}</Button>
            <div className="flex items-center gap-2">
              {currentTabIndex > 0 && <Button type="button" variant="outline" onClick={() => changeTab(-1)} className="border-slate-200 text-slate-600">{isArabic ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}<span className="hidden sm:inline">{isArabic ? "السابق" : "Previous"}</span></Button>}
              {currentTabIndex < tabOrder.length - 1 ? <Button type="button" onClick={() => changeTab(1)} className="bg-[#216596] text-white shadow-md shadow-sky-200 hover:bg-[#174f76]">{isArabic ? "التالي" : "Next"}{isArabic ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}</Button> : <Button type="submit" disabled={createMutation.isPending || updateMutation.isPending || uploadMutation.isPending} className="bg-[linear-gradient(135deg,#216596_0%,#3289bc_100%)] text-white shadow-md shadow-sky-200 hover:brightness-105">{createMutation.isPending || updateMutation.isPending ? <><Loader2 className="h-4 w-4 animate-spin" />{isArabic ? "جارٍ الحفظ" : "Saving"}</> : <><Check className="h-4 w-4" />{isEditing ? (isArabic ? "حفظ التعديلات" : "Save changes") : (isArabic ? "حفظ العميل" : "Save customer")}</>}</Button>}
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default AdminCustomerCreateModal;

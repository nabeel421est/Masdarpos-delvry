import { useAdminAuth } from "@/hooks/useAdminAuth";
import AdminLayout from "@/components/AdminLayout";
import { AdminCustomerCreateModal } from "@/components/AdminCustomerCreateModal";
import { DataTableToolbar } from "@/components/DataTableToolbar";
import { LocationPicker } from "@/components/LocationPicker";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useLanguage } from "@/contexts/LanguageContext";
import { COUNTRIES } from "@/lib/countries";
import PhoneInput, { composePhone, splitPhone } from "@/components/PhoneInput";
import { trpc } from "@/lib/trpc";
import {
  Check,
  ChevronsUpDown,
  History,
  KeyRound,
  Loader2,
  MapPin,
  MessageCircle,
  Package,
  Paperclip,
  Pencil,
  Phone,
  RotateCcw,
  Store,
  Trash2,
  Truck,
  Users,
  WalletCards,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useLocation } from "wouter";

type CustomerRow = {
  id: number;
  name: string;
  phone: string;
  preferredLanguage?: "ar" | "en" | null;
  country: string | null;
  city: string | null;
  flat: string | null;
  building: string | null;
  road: string | null;
  block: string | null;
  area: string | null;
  locationLat: string | null;
  locationLng: string | null;
  createdAt: Date | null;
  ordersCount: number;
  hasDeferredAccount?: boolean;
  deferredBalance?: string | number | null;
  deferredCreditLimit?: string | number | null;
  adminProfile?: string | null;
};

// تحويل قيمة الدولة المخزنة (كود أو اسم عربي/إنجليزي قديم) إلى كود
function toCountryCode(raw: string | null): string {
  if (!raw) return "";
  const matched = COUNTRIES.find((c) => c.code === raw || c.ar === raw || c.en === raw);
  return matched?.code ?? raw;
}

function countryDisplay(raw: string | null, language: string): string {
  if (!raw) return "-";
  const matched = COUNTRIES.find((c) => c.code === raw || c.ar === raw || c.en === raw);
  if (!matched) return raw;
  return language === "ar" ? matched.ar : matched.en;
}

export default function AdminCustomers() {
  const { isAuthenticated, loading } = useAdminAuth();
  const [, navigate] = useLocation();
  const { t, dir, language } = useLanguage();
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "mostOrders" | "leastOrders">("newest");
  const [orderFilter, setOrderFilter] = useState<"all" | "withOrders" | "withoutOrders">("all");
  const [editOpen, setEditOpen] = useState(false);
  const [editing, setEditing] = useState<CustomerRow | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyCustomer, setHistoryCustomer] = useState<CustomerRow | null>(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const [accountCustomer, setAccountCustomer] = useState<CustomerRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CustomerRow | null>(null);
  const [profileCustomer, setProfileCustomer] = useState<CustomerRow | null>(null);
  const [profileAuditCustomer, setProfileAuditCustomer] = useState<CustomerRow | null>(null);

  useEffect(() => {
    if (!loading && !isAuthenticated) navigate("/admin");
  }, [isAuthenticated, loading, navigate]);

  const { data: customers, isLoading } = trpc.customers.list.useQuery(undefined, {
    refetchInterval: 30000,
  });

  const utils = trpc.useUtils();
  // طلبات استرجاع كلمة المرور المعلقة (تُحدَّث كل 15 ثانية)
  const { data: pendingResets } = trpc.customers.pendingPasswordResets.useQuery(undefined, {
    refetchInterval: 15000,
  });
  const cancelResetMutation = trpc.customers.cancelPasswordReset.useMutation({
    onSuccess: () => {
      toast.success(language === "ar" ? "تم إلغاء طلب الاسترجاع" : "Reset request cancelled");
      utils.customers.pendingPasswordResets.invalidate();
    },
    onError: (err) => toast.error(err.message || t("error")),
  });

  // فتح واتساب برسالة رمز التحقق جاهزة للإرسال بنقرة واحدة
  const sendResetViaWhatsApp = (r: { phone: string; resetCode: string | null }) => {
    if (!r.resetCode) return;
    const waNumber = r.phone.replace(/\D/g, "");
    const msg =
      language === "ar"
        ? `رمز التحقق الخاص بك لاسترجاع كلمة المرور: ${r.resetCode} (صالح لمدة 15 دقيقة)`
        : `Your password reset verification code: ${r.resetCode} (valid for 15 minutes)`;
    window.open(`https://wa.me/${waNumber}?text=${encodeURIComponent(msg)}`, "_blank");
  };

  const deleteMutation = trpc.customers.delete.useMutation({
    onSuccess: () => {
      toast.success(language === "ar" ? "تم حذف العميل بنجاح" : "Customer deleted successfully");
      utils.customers.list.invalidate();
      setDeleteTarget(null);
    },
    onError: (err) => {
      toast.error(err.message || (language === "ar" ? "تعذر حذف العميل" : "Failed to delete customer"));
      setDeleteTarget(null);
    },
  });

  const filtered = useMemo(() => {
    if (!customers) return [];
    const q = search.trim().toLowerCase();
    let list = customers;
    if (q) {
      list = list.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.phone.includes(q) ||
          (c.city ?? "").toLowerCase().includes(q) ||
          (c.area ?? "").toLowerCase().includes(q)
      );
    }
    if (orderFilter === "withOrders") list = list.filter((c) => c.ordersCount > 0);
    else if (orderFilter === "withoutOrders") list = list.filter((c) => c.ordersCount === 0);
    const sorted = [...list];
    switch (sortBy) {
      case "newest":
        sorted.sort((a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime());
        break;
      case "oldest":
        sorted.sort((a, b) => new Date(a.createdAt ?? 0).getTime() - new Date(b.createdAt ?? 0).getTime());
        break;
      case "mostOrders":
        sorted.sort((a, b) => b.ordersCount - a.ordersCount);
        break;
      case "leastOrders":
        sorted.sort((a, b) => a.ordersCount - b.ordersCount);
        break;
    }
    return sorted;
  }, [customers, search, sortBy, orderFilter]);

  const addressSummary = (c: CustomerRow) =>
    [c.flat, c.building, c.road, c.block, c.area].filter(Boolean).join("، ") || "-";
  const profileSummary = (raw: string | null | undefined) => {
    try {
      const profile = JSON.parse(raw || "{}") as { customFields?: unknown[]; attachments?: unknown[] };
      return {
        fields: Array.isArray(profile.customFields) ? profile.customFields.filter((field): field is string => typeof field === "string" && Boolean(field.trim())) : [],
        attachments: Array.isArray(profile.attachments)
          ? profile.attachments.filter((attachment): attachment is { name: string; url: string } => Boolean(attachment && typeof attachment === "object" && "name" in attachment && typeof attachment.name === "string" && "url" in attachment && typeof attachment.url === "string"))
          : [],
      };
    } catch {
      return { fields: [] as string[], attachments: [] as { name: string; url: string }[] };
    }
  };

  return (
    <AdminLayout>
      <div className="p-6 space-y-6">
        <div style={{ ["--section-grad" as string]: "var(--grad-customers)" }} className="section-hero p-6 shadow-lg shadow-fuchsia-200/60 flex flex-wrap items-center justify-between gap-3">
          <div className="absolute -top-10 -start-10 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
          <div className="relative">
            <h2 className="text-2xl font-bold">{t("customers")}</h2>
            <p className="text-sm mt-1 text-blue-100">
              {language === "ar"
                ? "عرض بيانات العملاء المسجلين وتعديلها"
                : "View and edit registered customers' data"}
            </p>
          </div>
        </div>

        {/* أدوات الترتيب والتصفية */}
        {pendingResets && pendingResets.length > 0 && (
          <Card className="border border-amber-200 bg-amber-50/70 shadow-sm">
            <CardContent className="p-4 space-y-3">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-amber-100">
                  <KeyRound className="h-4 w-4 text-amber-700" />
                </span>
                <div>
                  <p className="font-semibold text-amber-900">
                    {language === "ar" ? "طلبات استرجاع كلمة المرور المعلقة" : "Pending password reset requests"}
                  </p>
                  <p className="text-xs text-amber-700">
                    {language === "ar"
                      ? "أرسل رمز التحقق للعميل عبر واتساب بنقرة واحدة"
                      : "Send the verification code to the customer via WhatsApp in one click"}
                  </p>
                </div>
                <Badge className="ms-auto bg-amber-600 text-white">{pendingResets.length}</Badge>
              </div>
              <div className="space-y-2">
                {pendingResets.map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-wrap items-center gap-3 rounded-lg bg-white border border-amber-100 p-3"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-sm">{r.name}</p>
                      <p className="text-xs text-muted-foreground" dir="ltr">
                        {r.phone}
                      </p>
                    </div>
                    <Badge variant="outline" className="font-mono tracking-widest text-sm" dir="ltr">
                      {r.resetCode}
                    </Badge>
                    <span className="text-[11px] text-muted-foreground">
                      {language === "ar" ? "ينتهي" : "Expires"}{" "}
                      {r.resetCodeExpiresAt
                        ? new Date(r.resetCodeExpiresAt).toLocaleTimeString(language === "ar" ? "ar" : "en", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : "-"}
                    </span>
                    <div className="ms-auto flex items-center gap-2">
                      <Button
                        size="sm"
                        className="bg-green-600 hover:bg-green-700 text-white gap-1.5"
                        onClick={() => sendResetViaWhatsApp(r)}
                      >
                        <MessageCircle className="h-4 w-4" />
                        {language === "ar" ? "إرسال عبر واتساب" : "Send via WhatsApp"}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-muted-foreground hover:text-red-600"
                        disabled={cancelResetMutation.isPending}
                        onClick={() => cancelResetMutation.mutate({ customerId: r.id })}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        <DataTableToolbar
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder={language === "ar" ? "بحث بالاسم أو الهاتف أو المدينة..." : "Search by name, phone or city..."}
          resultCount={filtered.length}
          resultLabel={language === "ar" ? "عميل" : "customers"}
          totalCount={customers?.length ?? 0}
          totalLabel={language === "ar" ? "إجمالي" : "total"}
          hasActiveFilters={Boolean(search.trim()) || orderFilter !== "all" || sortBy !== "newest"}
          onReset={() => {
            setSearch("");
            setSortBy("newest");
            setOrderFilter("all");
          }}
          dir={dir}
        >
          <div className="flex items-center gap-2">
            <Label className="sr-only" htmlFor="customers-sort">
              {language === "ar" ? "ترتيب حسب" : "Sort by"}
            </Label>
            <Select value={sortBy} onValueChange={(v) => setSortBy(v as typeof sortBy)}>
              <SelectTrigger id="customers-sort" className="h-9 w-44 border-slate-200 bg-white">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="newest">{language === "ar" ? "الأحدث تسجيلاً" : "Newest registered"}</SelectItem>
                <SelectItem value="oldest">{language === "ar" ? "الأقدم تسجيلاً" : "Oldest registered"}</SelectItem>
                <SelectItem value="mostOrders">{language === "ar" ? "الأكثر طلبات" : "Most orders"}</SelectItem>
                <SelectItem value="leastOrders">{language === "ar" ? "الأقل طلبات" : "Fewest orders"}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-2">
            <Label className="sr-only" htmlFor="customers-filter">
              {language === "ar" ? "تصفية" : "Filter"}
            </Label>
            <Select value={orderFilter} onValueChange={(v) => setOrderFilter(v as typeof orderFilter)}>
              <SelectTrigger id="customers-filter" className="h-9 w-44 border-slate-200 bg-white">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{language === "ar" ? "كل العملاء" : "All customers"}</SelectItem>
                <SelectItem value="withOrders">{language === "ar" ? "لديهم طلبات" : "With orders"}</SelectItem>
                <SelectItem value="withoutOrders">{language === "ar" ? "بدون طلبات" : "Without orders"}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </DataTableToolbar>

        {isLoading ? (
          <div className="space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-14 rounded-xl" />
            ))}
          </div>
        ) : !filtered || filtered.length === 0 ? (
          <Card className="border-0 shadow-sm">
            <CardContent className="py-16 text-center">
              <Users className="h-12 w-12 text-muted-foreground mx-auto mb-3" />
              <p className="text-muted-foreground">{t("noData")}</p>
            </CardContent>
          </Card>
        ) : (
          <Card className="overflow-hidden border border-slate-200/80 shadow-sm">
            <CardContent className="overflow-x-auto p-0">
              <Table className="min-w-[1180px]">
                <TableHeader className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur">
                  <TableRow className="border-b border-slate-200 hover:bg-transparent">
                    <TableHead className="text-start font-bold text-slate-700">{language === "ar" ? "الاسم" : "Name"}</TableHead>
                    <TableHead className="text-start font-bold text-slate-700">{language === "ar" ? "الهاتف" : "Phone"}</TableHead>
                    <TableHead className="text-start font-bold text-slate-700">{t("country")}</TableHead>
                    <TableHead className="text-start font-bold text-slate-700">{t("city")}</TableHead>
                    <TableHead className="text-start font-bold text-slate-700">{language === "ar" ? "العنوان" : "Address"}</TableHead>
                    <TableHead className="text-start font-bold text-slate-700">{language === "ar" ? "الموقع" : "Location"}</TableHead>
                    <TableHead className="text-start font-bold text-slate-700">{language === "ar" ? "الطلبات" : "Orders"}</TableHead>
                    <TableHead className="text-start font-bold text-slate-700">{language === "ar" ? "تاريخ التسجيل" : "Registered"}</TableHead>
                    <TableHead className="text-start font-bold text-slate-700">{language === "ar" ? "الملف الإداري" : "Admin profile"}</TableHead>
                    <TableHead className="text-start font-bold text-slate-700">{language === "ar" ? "إجراءات" : "Actions"}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((c) => (
                    <TableRow key={c.id} className="transition-colors hover:bg-sky-50/50 even:bg-slate-50/45">
                      <TableCell className="font-medium whitespace-nowrap">{c.name}</TableCell>
                      <TableCell className="whitespace-nowrap">
                        <span dir="ltr" className="inline-flex items-center gap-1">
                          <Phone className="h-3.5 w-3.5 text-muted-foreground" />
                          {c.phone}
                        </span>
                      </TableCell>
                      <TableCell className="whitespace-nowrap">{countryDisplay(c.country, language)}</TableCell>
                      <TableCell className="whitespace-nowrap">{c.city ?? "-"}</TableCell>
                      <TableCell className="max-w-[220px] truncate" title={addressSummary(c)}>
                        {addressSummary(c)}
                      </TableCell>
                      <TableCell>
                        {c.locationLat && c.locationLng ? (
                          <a
                            href={`https://www.google.com/maps?q=${c.locationLat},${c.locationLng}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-sky-600 hover:underline text-xs whitespace-nowrap"
                          >
                            <MapPin className="h-3.5 w-3.5" />
                            {language === "ar" ? "عرض" : "View"}
                          </a>
                        ) : (
                          <span className="text-muted-foreground text-xs">-</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="inline-flex items-center gap-1">
                          <Package className="h-3 w-3" />
                          {c.ordersCount}
                        </Badge>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {c.createdAt
                          ? new Date(c.createdAt).toLocaleDateString(language === "ar" ? "ar-EG" : "en-US")
                          : "-"}
                      </TableCell>
                      <TableCell>
                        {(() => {
                          const summary = profileSummary(c.adminProfile);
                          if (!summary.fields.length && !summary.attachments.length) return <span className="text-xs text-muted-foreground">—</span>;
                          return <div className="min-w-44 space-y-1.5"><div className="flex flex-wrap gap-1">{summary.fields.slice(0, 2).map((field, index) => <Badge key={`${field}-${index}`} variant="secondary" className="max-w-28 truncate text-[10px]">{field}</Badge>)}</div>{summary.attachments.length > 0 && <div className="flex flex-wrap gap-1.5">{summary.attachments.slice(0, 2).map((attachment, index) => <a key={`${attachment.url}-${index}`} href={attachment.url} target="_blank" rel="noreferrer" className="inline-flex max-w-32 items-center gap-1 rounded-md bg-sky-50 px-1.5 py-1 text-[10px] font-semibold text-sky-700 transition-colors hover:bg-sky-100"><Paperclip className="h-3 w-3 shrink-0" /><span className="truncate">{attachment.name}</span></a>)}{summary.attachments.length > 2 && <span className="inline-flex items-center rounded-md bg-slate-100 px-1.5 py-1 text-[10px] font-bold text-slate-600">+{summary.attachments.length - 2}</span>}</div>}</div>;
                        })()}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1.5">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setEditing(c);
                              setEditOpen(true);
                            }}
                          >
                            <Pencil className="h-3.5 w-3.5 me-1" />
                            {language === "ar" ? "تعديل" : "Edit"}
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="border-sky-200 text-sky-700 hover:bg-sky-50"
                            onClick={() => setProfileCustomer(c)}
                          >
                            <Pencil className="h-3.5 w-3.5 me-1" />
                            {language === "ar" ? "الملف" : "Profile"}
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="border-indigo-200 text-indigo-700 hover:bg-indigo-50"
                            onClick={() => setProfileAuditCustomer(c)}
                          >
                            <History className="h-3.5 w-3.5 me-1" />
                            {language === "ar" ? "تدقيق الملف" : "Profile audit"}
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setHistoryCustomer(c);
                              setHistoryOpen(true);
                            }}
                          >
                            <History className="h-3.5 w-3.5 me-1" />
                            {language === "ar" ? "سجل الطلبات" : "Orders"}
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className={c.hasDeferredAccount ? "border-violet-200 text-violet-700 hover:bg-violet-50" : "text-muted-foreground"}
                            onClick={() => {
                              setAccountCustomer(c);
                              setAccountOpen(true);
                            }}
                          >
                            <WalletCards className="h-3.5 w-3.5 me-1" />
                            {language === "ar" ? "الحساب الآجل" : "Credit account"}
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="text-red-600 hover:text-red-700 hover:bg-red-50 border-red-200"
                            onClick={() => setDeleteTarget(c)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}

        {/* نافذة تعديل بيانات العميل */}
        <Dialog
          open={editOpen}
          onOpenChange={(open) => {
            setEditOpen(open);
            if (!open) setEditing(null);
          }}
        >
          <DialogContent dir={dir} className="max-w-lg max-h-[85vh] overflow-y-auto">
            <DialogHeader className={dir === "rtl" ? "text-right sm:text-right" : "text-left sm:text-left"}>
              <DialogTitle className="flex items-center gap-2">
                <Pencil className="h-4 w-4 text-sky-600" />
                {language === "ar" ? "تعديل بيانات العميل" : "Edit Customer"}
              </DialogTitle>
              <DialogDescription>
                {language === "ar"
                  ? "عدّل بيانات العميل ثم اضغط حفظ التعديلات"
                  : "Edit the customer's details, then press Save Changes"}
              </DialogDescription>
            </DialogHeader>
            {editing && (
              <EditCustomerForm
                customer={editing}
                onShowHistory={() => {
                  setHistoryCustomer(editing);
                  setEditOpen(false);
                  setEditing(null);
                  setHistoryOpen(true);
                }}
                onDone={() => {
                  setEditOpen(false);
                  setEditing(null);
                }}
              />
            )}
          </DialogContent>
        </Dialog>

        <AdminCustomerCreateModal
          open={Boolean(profileCustomer)}
          customer={profileCustomer}
          onClose={() => setProfileCustomer(null)}
          onSuccess={() => {
            if (profileCustomer) utils.customers.adminProfileAudit.invalidate({ customerId: profileCustomer.id });
            setProfileCustomer(null);
          }}
        />

        <Dialog
          open={Boolean(profileAuditCustomer)}
          onOpenChange={(open) => !open && setProfileAuditCustomer(null)}
        >
          <DialogContent dir={dir} className="max-w-4xl max-h-[85vh] overflow-y-auto">
            <DialogHeader className={dir === "rtl" ? "text-right sm:text-right" : "text-left sm:text-left"}>
              <DialogTitle className="flex items-center gap-2">
                <History className="h-4 w-4 text-indigo-600" />
                {language === "ar" ? "سجل تدقيق الملف الإداري" : "Administrative profile audit"}
                {profileAuditCustomer && <span className="text-muted-foreground font-normal">— {profileAuditCustomer.name}</span>}
              </DialogTitle>
              <DialogDescription>
                {language === "ar"
                  ? "يوضح المدير الذي عدّل ملف العميل، وقت التعديل، والحقول التي تغيرت."
                  : "Shows the administrator, timestamp, and the fields changed in this customer profile."}
              </DialogDescription>
            </DialogHeader>
            {profileAuditCustomer && <CustomerAdminProfileAuditPanel customerId={profileAuditCustomer.id} language={language} />}
          </DialogContent>
        </Dialog>

        {/* نافذة سجل طلبات العميل */}
        <Dialog
          open={historyOpen}
          onOpenChange={(open) => {
            setHistoryOpen(open);
            if (!open) setHistoryCustomer(null);
          }}
        >
          <DialogContent dir={dir} className="max-w-3xl max-h-[85vh] overflow-y-auto">
            <DialogHeader className={dir === "rtl" ? "text-right sm:text-right" : "text-left sm:text-left"}>
              <DialogTitle className="flex items-center gap-2">
                <History className="h-4 w-4 text-sky-600" />
                {language === "ar" ? "سجل طلبات العميل" : "Customer Orders History"}
                {historyCustomer && <span className="text-muted-foreground font-normal">— {historyCustomer.name}</span>}
              </DialogTitle>
              <DialogDescription>
                {language === "ar"
                  ? "جميع طلبات العميل بالتفصيل مرتبة من الأحدث"
                  : "All customer orders in detail, newest first"}
              </DialogDescription>
            </DialogHeader>
            {historyCustomer && <CustomerOrdersHistory customerId={historyCustomer.id} />}
          </DialogContent>
        </Dialog>

        <Dialog
          open={accountOpen}
          onOpenChange={(open) => {
            setAccountOpen(open);
            if (!open) setAccountCustomer(null);
          }}
        >
          <DialogContent dir={dir} className="max-w-3xl max-h-[85vh] overflow-y-auto">
            <DialogHeader className={dir === "rtl" ? "text-right sm:text-right" : "text-left sm:text-left"}>
              <DialogTitle className="flex items-center gap-2">
                <WalletCards className="h-4 w-4 text-violet-600" />
                {language === "ar" ? "الحساب الآجل وكشف الحساب" : "Credit Account & Statement"}
                {accountCustomer && <span className="text-muted-foreground font-normal">— {accountCustomer.name}</span>}
              </DialogTitle>
              <DialogDescription>
                {language === "ar" ? "فعّل الحساب، راجع الفواتير الآجلة وسجّل التحصيل أو تسوية الرصيد." : "Enable credit, review deferred invoices, and record collections or balance adjustments."}
              </DialogDescription>
            </DialogHeader>
            {accountCustomer && <DeferredAccountPanel customer={accountCustomer} language={language} />}
          </DialogContent>
        </Dialog>

        {/* نافذة تأكيد حذف العميل */}
        <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
          <AlertDialogContent dir={dir}>
            <AlertDialogHeader className={dir === "rtl" ? "text-right sm:text-right" : "text-left sm:text-left"}>
              <AlertDialogTitle className="flex items-center gap-2">
                <Trash2 className="h-4 w-4 text-red-600" />
                {language === "ar" ? "حذف العميل" : "Delete Customer"}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {language === "ar"
                  ? `هل أنت متأكد من حذف العميل "${deleteTarget?.name ?? ""}"؟ سيتم حذف حسابه نهائياً ولا يمكن التراجع عن هذا الإجراء. لا يمكن حذف عميل لديه طلب نشط.`
                  : `Are you sure you want to delete customer "${deleteTarget?.name ?? ""}"? This action is permanent and cannot be undone. Customers with active orders cannot be deleted.`}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter className={dir === "rtl" ? "sm:justify-start" : ""}>
              <AlertDialogCancel>{language === "ar" ? "إلغاء" : "Cancel"}</AlertDialogCancel>
              <AlertDialogAction
                className="bg-red-600 hover:bg-red-700 text-white"
                disabled={deleteMutation.isPending}
                onClick={(e) => {
                  e.preventDefault();
                  if (deleteTarget) deleteMutation.mutate({ id: deleteTarget.id });
                }}
              >
                {deleteMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : language === "ar" ? (
                  "حذف نهائياً"
                ) : (
                  "Delete"
                )}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </AdminLayout>
  );
}

// ==================== سجل طلبات العميل (للإدارة) ====================
const STATUS_LABELS: Record<string, { ar: string; en: string; cls: string }> = {
  new: { ar: "جديد", en: "New", cls: "bg-blue-100 text-blue-700" },
  accepted: { ar: "مقبول", en: "Accepted", cls: "bg-amber-100 text-amber-700" },
  in_delivery: { ar: "قيد التوصيل", en: "In delivery", cls: "bg-violet-100 text-violet-700" },
  delivered: { ar: "تم التسليم", en: "Delivered", cls: "bg-emerald-100 text-emerald-700" },
  cancelled: { ar: "ملغي", en: "Cancelled", cls: "bg-rose-100 text-rose-700" },
};

const PAYMENT_LABELS: Record<string, { ar: string; en: string }> = {
  deferred: { ar: "آجل", en: "Deferred" },
  card: { ar: "بطاقة", en: "Card" },
  benefit: { ar: "بنفت", en: "Benefit" },
  cash: { ar: "كاش", en: "Cash" },
};

function CustomerOrdersHistory({ customerId }: { customerId: number }) {
  const { language } = useLanguage();
  const { data: orders, isLoading } = trpc.customers.orders.useQuery({ customerId });

  if (isLoading) {
    return (
      <div className="space-y-3 py-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-16 rounded-xl" />
        ))}
      </div>
    );
  }

  if (!orders || orders.length === 0) {
    return (
      <div className="py-12 text-center text-muted-foreground">
        <Package className="h-10 w-10 mx-auto mb-3 opacity-40" />
        <p className="text-sm">{language === "ar" ? "لا توجد طلبات لهذا العميل بعد" : "No orders for this customer yet"}</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {orders.map((o) => {
        const st = STATUS_LABELS[o.status] ?? STATUS_LABELS.new;
        const pm = o.paymentMethod ? PAYMENT_LABELS[o.paymentMethod] : null;
        return (
          <div key={o.id} className="border rounded-xl p-4 space-y-2 bg-card">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-sm" dir="ltr">#{o.orderNumber}</span>
              <div className="flex items-center gap-2">
                <Badge variant="secondary" className="inline-flex items-center gap-1 text-xs">
                  {o.fulfillmentType === "pickup" ? <Store className="h-3 w-3" /> : <Truck className="h-3 w-3" />}
                  {o.fulfillmentType === "pickup"
                    ? language === "ar" ? "استلام من المحل" : "Store pickup"
                    : language === "ar" ? "توصيل" : "Delivery"}
                </Badge>
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${st.cls}`}>
                  {language === "ar" ? st.ar : st.en}
                </span>
              </div>
            </div>
            <p className="text-sm text-muted-foreground line-clamp-2">{o.products}</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span>
                {language === "ar" ? "المندوب: " : "Driver: "}
                <span className="text-foreground">{o.driverName ?? "-"}</span>
              </span>
              <span>
                {language === "ar" ? "رقم الفاتورة: " : "Invoice: "}
                <span className="text-foreground" dir="ltr">{o.invoiceNumber ?? "-"}</span>
              </span>
              <span>
                {language === "ar" ? "طريقة الدفع: " : "Payment: "}
                <span className="text-foreground">{pm ? (language === "ar" ? pm.ar : pm.en) : "-"}</span>
              </span>
              <span>
                {language === "ar" ? "تاريخ الطلب: " : "Created: "}
                <span className="text-foreground">
                  {o.createdAt ? new Date(o.createdAt).toLocaleString(language === "ar" ? "ar-EG" : "en-US") : "-"}
                </span>
              </span>
              {o.deliveredAt && (
                <span>
                  {language === "ar" ? "تاريخ التسليم: " : "Delivered: "}
                  <span className="text-foreground">
                    {new Date(o.deliveredAt).toLocaleString(language === "ar" ? "ar-EG" : "en-US")}
                  </span>
                </span>
              )}
              {o.fulfillmentType !== "pickup" && (
                <span className="col-span-2 sm:col-span-3">
                  {language === "ar" ? "عنوان التوصيل: " : "Address: "}
                  <span className="text-foreground">{o.deliveryAddress}</span>
                </span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ==================== نموذج تعديل بيانات العميل ====================
function EditCustomerForm({
  customer,
  onDone,
  onShowHistory,
}: {
  customer: CustomerRow;
  onDone: () => void;
  onShowHistory: () => void;
}) {
  const { t, language } = useLanguage();
  const utils = trpc.useUtils();

  const [name, setName] = useState(customer.name);
  const initialPhone = useMemo(() => splitPhone(customer.phone), [customer.phone]);
  const [phone, setPhone] = useState(initialPhone.local);
  const [preferredLanguage, setPreferredLanguage] = useState<"ar" | "en">(customer.preferredLanguage === "en" ? "en" : "ar");
  const [dialCountry, setDialCountry] = useState(initialPhone.dial);
  const [country, setCountry] = useState(toCountryCode(customer.country));
  const [countryOpen, setCountryOpen] = useState(false);
  const [city, setCity] = useState(customer.city ?? "");
  const [flat, setFlat] = useState(customer.flat ?? "");
  const [building, setBuilding] = useState(customer.building ?? "");
  const [road, setRoad] = useState(customer.road ?? "");
  const [block, setBlock] = useState(customer.block ?? "");
  const [area, setArea] = useState(customer.area ?? "");
  const [password, setPassword] = useState("");
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(
    customer.locationLat && customer.locationLng
      ? { lat: Number(customer.locationLat), lng: Number(customer.locationLng) }
      : null
  );

  const updateMutation = trpc.customers.update.useMutation({
    onSuccess: () => {
      toast.success(language === "ar" ? "تم حفظ بيانات العميل" : "Customer data saved");
      utils.customers.list.invalidate();
      onDone();
    },
    onError: (err) => toast.error(err.message || t("error")),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      toast.error(language === "ar" ? "الاسم قصير جداً" : "Name is too short");
      return;
    }
    if (phone.trim().length < 8) {
      toast.error(language === "ar" ? "رقم الهاتف غير صالح" : "Invalid phone number");
      return;
    }
    if (!country) {
      toast.error(t("countryRequired"));
      return;
    }
    if (!city.trim()) {
      toast.error(t("cityRequired"));
      return;
    }
    if (!flat.trim() || !building.trim() || !road.trim() || !block.trim() || !area.trim()) {
      toast.error(t("addressFieldsRequired"));
      return;
    }
    if (!location) {
      toast.error(t("locationRequired"));
      return;
    }
    if (password.length > 0 && password.length < 6) {
      toast.error(language === "ar" ? "كلمة المرور يجب أن تكون 6 أحرف على الأقل" : "Password must be at least 6 characters");
      return;
    }
    updateMutation.mutate({
      id: customer.id,
      name: name.trim(),
      phone: composePhone(dialCountry, phone.trim()),
      preferredLanguage,
      country,
      city: city.trim(),
      flat: flat.trim(),
      building: building.trim(),
      road: road.trim(),
      block: block.trim(),
      area: area.trim(),
      locationLat: location.lat,
      locationLng: location.lng,
      password: password || undefined,
    });
  };

  const selectedCountry = COUNTRIES.find((c) => c.code === country);

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* زر عرض سجل طلبات العميل */}
      <Button
        type="button"
        variant="outline"
        className="w-full border-sky-200 text-sky-700 hover:bg-sky-50"
        onClick={onShowHistory}
      >
        <History className="w-4 h-4 me-2" />
        {language === "ar" ? `عرض سجل الطلبات (${customer.ordersCount})` : `View orders history (${customer.ordersCount})`}
      </Button>
      {/* الاسم والهاتف */}
      <div className="space-y-2">
        <Label>{language === "ar" ? "الاسم" : "Name"} *</Label>
        <Input value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div className="space-y-2">
        <Label>{language === "ar" ? "رقم الهاتف" : "Phone"} *</Label>
        <PhoneInput
          dialCountry={dialCountry}
          onDialCountryChange={setDialCountry}
          value={phone}
          onChange={setPhone}
        />
      </div>
      <div className="space-y-2">
        <Label>{language === "ar" ? "لغة رسائل واتساب" : "WhatsApp message language"}</Label>
        <Select value={preferredLanguage} onValueChange={(value) => setPreferredLanguage(value as "ar" | "en")}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="ar">AR</SelectItem><SelectItem value="en">ENG</SelectItem></SelectContent>
        </Select>
      </div>
      {/* اختيار الدولة (قائمة قابلة للبحث) */}
      <div className="space-y-2">
        <Label>{t("country")} *</Label>
        <Popover open={countryOpen} onOpenChange={setCountryOpen}>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="outline"
              role="combobox"
              aria-expanded={countryOpen}
              className="w-full justify-between bg-white font-normal"
            >
              {selectedCountry
                ? language === "ar"
                  ? selectedCountry.ar
                  : selectedCountry.en
                : t("selectCountry")}
              <ChevronsUpDown className="ms-2 h-4 w-4 shrink-0 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
            <Command
              filter={(value, search) => {
                const c = COUNTRIES.find((x) => x.code === value);
                if (!c) return 0;
                const q = search.toLowerCase();
                return c.ar.includes(search) || c.en.toLowerCase().includes(q) ? 1 : 0;
              }}
            >
              <CommandInput placeholder={t("searchCountry")} />
              <CommandList>
                <CommandEmpty>{t("noCountryFound")}</CommandEmpty>
                <CommandGroup>
                  {COUNTRIES.map((c) => (
                    <CommandItem
                      key={c.code}
                      value={c.code}
                      onSelect={(val) => {
                        setCountry(val);
                        setCountryOpen(false);
                      }}
                    >
                      <Check className={`me-2 h-4 w-4 ${country === c.code ? "opacity-100" : "opacity-0"}`} />
                      {language === "ar" ? c.ar : c.en}
                      <span className="ms-auto text-xs text-muted-foreground">
                        {language === "ar" ? c.en : c.ar}
                      </span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
      </div>
      {/* المدينة */}
      <div className="space-y-2">
        <Label>{t("city")} *</Label>
        <Input placeholder={t("enterCity")} value={city} onChange={(e) => setCity(e.target.value)} />
      </div>
      {/* العنوان التفصيلي */}
      <div className="space-y-2">
        <Label>{t("detailedAddress")} *</Label>
        <div className="grid grid-cols-2 gap-2">
          <Input placeholder={t("flat")} value={flat} onChange={(e) => setFlat(e.target.value)} />
          <Input placeholder={t("building")} value={building} onChange={(e) => setBuilding(e.target.value)} />
          <Input placeholder={t("road")} value={road} onChange={(e) => setRoad(e.target.value)} />
          <Input placeholder={t("block")} value={block} onChange={(e) => setBlock(e.target.value)} />
          <Input className="col-span-2" placeholder={t("area")} value={area} onChange={(e) => setArea(e.target.value)} />
        </div>
      </div>
      {/* تحديد الموقع الدقيق على الخريطة */}
      <div className="space-y-2">
        <Label>{t("pickLocation")} *</Label>
        <LocationPicker value={location} onChange={setLocation} hint={t("tapMapToPick")} />
      </div>
      {/* كلمة مرور جديدة (اختياري) */}
      <div className="space-y-2">
        <Label>{language === "ar" ? "كلمة مرور جديدة (اختياري)" : "New password (optional)"}</Label>
        <Input
          type="password"
          placeholder={language === "ar" ? "اتركها فارغة للإبقاء على الحالية" : "Leave empty to keep current"}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>
      <Button type="submit" className="w-full" disabled={updateMutation.isPending}>
        {updateMutation.isPending ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin me-2" />
            {t("loading")}
          </>
        ) : (
          <>
            <Check className="w-4 h-4 me-1" />
            {t("saveChanges")}
          </>
        )}
      </Button>
    </form>
  );
}

function DeferredAccountPanel({ customer, language }: { customer: CustomerRow; language: string }) {
  const utils = trpc.useUtils();
  const [collectionAmount, setCollectionAmount] = useState("");
  const [targetBalance, setTargetBalance] = useState(String(customer.deferredBalance ?? "0"));
  const [creditLimit, setCreditLimit] = useState(String(customer.deferredCreditLimit ?? "0"));
  const [note, setNote] = useState("");
  const { data: statement, isLoading } = trpc.pos.customerAccountStatement.useQuery({ customerId: customer.id });
  const configureMutation = trpc.customers.configureDeferredAccount.useMutation({
    onSuccess: async () => {
      await utils.customers.list.invalidate();
      toast.success(language === "ar" ? "تم تحديث حالة الحساب الآجل" : "Credit account status updated");
    },
    onError: (error) => toast.error(error.message),
  });
  const collectMutation = trpc.pos.collectDeferredPayment.useMutation({
    onSuccess: async () => {
      setCollectionAmount("");
      setNote("");
      await Promise.all([utils.pos.customerAccountStatement.invalidate({ customerId: customer.id }), utils.customers.list.invalidate()]);
      toast.success(language === "ar" ? "تم تسجيل التحصيل وتحديث الرصيد" : "Collection recorded and balance updated");
    },
    onError: (error) => toast.error(error.message),
  });
  const adjustMutation = trpc.pos.adjustDeferredBalance.useMutation({
    onSuccess: async () => {
      setNote("");
      await Promise.all([utils.pos.customerAccountStatement.invalidate({ customerId: customer.id }), utils.customers.list.invalidate()]);
      toast.success(language === "ar" ? "تمت تسوية الرصيد وتوثيق العملية في كشف الحساب" : "Balance adjusted and documented in the statement");
    },
    onError: (error) => toast.error(error.message),
  });

  const balance = Number(customer.deferredBalance ?? 0);
  const accountEnabled = Boolean(customer.hasDeferredAccount);
  const parsedCreditLimit = Number(creditLimit);
  const grantedCreditLimit = Number(customer.deferredCreditLimit ?? 0);
  const creditUsagePercent = grantedCreditLimit > 0
    ? Math.min(100, Math.max(0, (balance / grantedCreditLimit) * 100))
    : 0;
  const creditUsageColor = creditUsagePercent >= 90
    ? "bg-rose-500"
    : creditUsagePercent >= 70
      ? "bg-amber-500"
      : "bg-emerald-500";
  const entryLabels: Record<string, string> = language === "ar"
    ? { deferred_sale: "بيع آجل", payment: "تحصيل", adjustment: "تسوية رصيد" }
    : { deferred_sale: "Deferred sale", payment: "Collection", adjustment: "Balance adjustment" };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-violet-100 bg-gradient-to-l from-violet-50 via-white to-indigo-50 p-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm text-muted-foreground">{language === "ar" ? "الرصيد المستحق الحالي" : "Current outstanding balance"}</p>
            <p className="mt-1 text-3xl font-black tracking-tight text-violet-700">{balance.toFixed(3)} <span className="text-base">BD</span></p>
            <p className="mt-1 text-xs font-semibold text-slate-600">
              {language === "ar"
                ? `المتاح: ${Number(customer.deferredCreditLimit ?? 0) > 0 ? Math.max(0, Number(customer.deferredCreditLimit) - balance).toFixed(3) : "غير محدد"} BD`
                : `Available: ${Number(customer.deferredCreditLimit ?? 0) > 0 ? Math.max(0, Number(customer.deferredCreditLimit) - balance).toFixed(3) : "Unlimited"} BD`}
            </p>
            {grantedCreditLimit > 0 ? (
              <div className="mt-3 w-full max-w-[360px] space-y-1.5" aria-label={language === "ar" ? "نسبة استهلاك الحد الائتماني" : "Credit limit usage"}>
                <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-slate-600">
                  <span>{language === "ar" ? "استهلاك الحد الائتماني" : "Credit limit usage"}</span>
                  <span className={creditUsagePercent >= 90 ? "text-rose-700" : creditUsagePercent >= 70 ? "text-amber-700" : "text-emerald-700"}>
                    {creditUsagePercent.toFixed(0)}%
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Number(creditUsagePercent.toFixed(0))}>
                  <div className={`h-full rounded-full transition-[width] duration-300 ${creditUsageColor}`} style={{ width: `${creditUsagePercent}%` }} />
                </div>
                <p className="text-[10px] font-medium text-slate-500">
                  {language === "ar"
                    ? `${balance.toFixed(3)} من ${grantedCreditLimit.toFixed(3)} BD مستخدمة`
                    : `${balance.toFixed(3)} of ${grantedCreditLimit.toFixed(3)} BD used`}
                </p>
              </div>
            ) : (
              <p className="mt-2 text-[10px] font-medium text-slate-500">
                {language === "ar" ? "لا يوجد حد ائتماني محدد — الاستخدام غير محدود." : "No credit limit set — usage is unlimited."}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-[180px] space-y-1">
              <Label className="text-xs text-violet-800">{language === "ar" ? "الحد الائتماني الممنوح" : "Granted credit limit"}</Label>
              <div className="flex items-center gap-1">
                <Input
                  value={creditLimit}
                  onChange={(event) => setCreditLimit(event.target.value)}
                  inputMode="decimal"
                  min="0"
                  step="0.001"
                  placeholder="0.000"
                  className="h-9 bg-white text-center font-mono"
                  aria-label={language === "ar" ? "الحد الائتماني الممنوح للعميل" : "Granted customer credit limit"}
                />
                <span className="text-xs font-bold text-violet-700">BD</span>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              className="h-9 border-violet-200 text-violet-700 hover:bg-violet-50"
              disabled={configureMutation.isPending || !Number.isFinite(parsedCreditLimit) || parsedCreditLimit < 0}
              onClick={() => configureMutation.mutate({ customerId: customer.id, enabled: accountEnabled, creditLimit: parsedCreditLimit })}
            >
              {language === "ar" ? "حفظ الحد" : "Save limit"}
            </Button>
            <Button
              type="button"
              variant={accountEnabled ? "outline" : "default"}
              className={accountEnabled ? "h-9 border-violet-200 text-violet-700" : "h-9 bg-violet-600 hover:bg-violet-700"}
              disabled={configureMutation.isPending}
              onClick={() => configureMutation.mutate({ customerId: customer.id, enabled: !accountEnabled, creditLimit: Number.isFinite(parsedCreditLimit) && parsedCreditLimit >= 0 ? parsedCreditLimit : 0 })}
            >
              <WalletCards className="h-4 w-4 me-2" />
              {accountEnabled
                ? (language === "ar" ? "الحساب الآجل مفعّل — تعطيل" : "Credit enabled — disable")
                : (language === "ar" ? "تفعيل الحساب الآجل" : "Enable credit account")}
            </Button>
          </div>
        </div>
      </div>

      {!accountEnabled ? (
        <div className="rounded-xl border border-dashed p-5 text-center text-sm text-muted-foreground">
          {language === "ar" ? "فعّل الحساب الآجل أولاً لتسجيل المبيعات الآجلة والتحصيل وكشف الحساب." : "Enable the credit account first to record deferred sales, collections, and account statements."}
        </div>
      ) : (
        <>
          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-xl border bg-card p-4 space-y-3">
              <div className="font-semibold text-sm">{language === "ar" ? "تحصيل دفعة" : "Record collection"}</div>
              <Input inputMode="decimal" placeholder={language === "ar" ? "قيمة الدفعة بالدينار" : "Amount in BD"} value={collectionAmount} onChange={(event) => setCollectionAmount(event.target.value)} />
              <Input placeholder={language === "ar" ? "ملاحظة اختيارية" : "Optional note"} value={note} onChange={(event) => setNote(event.target.value)} />
              <Button
                className="w-full bg-emerald-600 hover:bg-emerald-700"
                disabled={collectMutation.isPending || !Number(collectionAmount) || Number(collectionAmount) <= 0}
                onClick={() => collectMutation.mutate({ customerId: customer.id, amount: Number(collectionAmount), note: note.trim() || undefined })}
              >
                {collectMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : (language === "ar" ? "تسجيل التحصيل" : "Save collection")}
              </Button>
            </div>
            <div className="rounded-xl border bg-card p-4 space-y-3">
              <div className="font-semibold text-sm">{language === "ar" ? "تسوية الرصيد" : "Adjust balance"}</div>
              <Input inputMode="decimal" placeholder={language === "ar" ? "الرصيد المستهدف بالدينار" : "Target balance in BD"} value={targetBalance} onChange={(event) => setTargetBalance(event.target.value)} />
              <Input placeholder={language === "ar" ? "سبب التسوية (اختياري)" : "Adjustment reason (optional)"} value={note} onChange={(event) => setNote(event.target.value)} />
              <Button
                variant="outline"
                className="w-full border-violet-200 text-violet-700 hover:bg-violet-50"
                disabled={adjustMutation.isPending || Number.isNaN(Number(targetBalance)) || Number(targetBalance) < 0}
                onClick={() => adjustMutation.mutate({ customerId: customer.id, targetBalance: Number(targetBalance), note: note.trim() || undefined })}
              >
                {adjustMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : (language === "ar" ? "حفظ التسوية" : "Save adjustment")}
              </Button>
            </div>
          </div>

          <div className="rounded-xl border overflow-hidden">
            <div className="border-b bg-muted/30 px-4 py-3 flex items-center justify-between">
              <span className="font-semibold text-sm">{language === "ar" ? "كشف الحساب" : "Account statement"}</span>
              <Badge variant="secondary">{statement?.length ?? 0}</Badge>
            </div>
            {isLoading ? (
              <div className="p-4 space-y-2"><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /></div>
            ) : statement?.length ? (
              <div className="divide-y">
                {statement.map((entry) => (
                  <div key={entry.id} className="grid grid-cols-[1fr_auto] gap-3 px-4 py-3 text-sm">
                    <div className="min-w-0">
                      <div className="font-medium">{entryLabels[entry.entryType] ?? entry.entryType}</div>
                      <div className="text-xs text-muted-foreground truncate">{entry.note || new Date(entry.createdAt).toLocaleString(language === "ar" ? "ar-BH" : "en-US")}</div>
                    </div>
                    <div className="text-end">
                      <div className={Number(entry.debitAmount) > 0 ? "font-bold text-rose-600" : "font-bold text-emerald-600"}>
                        {Number(entry.debitAmount) > 0 ? "+" : "−"}{Number(entry.debitAmount) > 0 ? Number(entry.debitAmount).toFixed(3) : Number(entry.creditAmount).toFixed(3)} BD
                      </div>
                      <div className="text-xs text-muted-foreground">{language === "ar" ? "الرصيد" : "Balance"}: {Number(entry.balanceAfter).toFixed(3)} BD</div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-7 text-center text-sm text-muted-foreground">{language === "ar" ? "لا توجد حركات في كشف الحساب بعد." : "No account transactions yet."}</div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function CustomerAdminProfileAuditPanel({ customerId, language }: { customerId: number; language: string }) {
  const auditQuery = trpc.customers.adminProfileAudit.useQuery({ customerId });
  const utils = trpc.useUtils();
  const [restoreTarget, setRestoreTarget] = useState<{ id: number; changedAt: Date | string } | null>(null);
  const restoreMutation = trpc.customers.restoreAdminProfile.useMutation({
    onSuccess: async () => {
      await Promise.all([
        auditQuery.refetch(),
        utils.customers.list.invalidate(),
      ]);
      setRestoreTarget(null);
    },
  });
  const parseChangedFields = (raw: string) => {
    try {
      const parsed = JSON.parse(raw) as Array<{ label?: unknown }>;
      return Array.isArray(parsed)
        ? parsed.map((field) => typeof field.label === "string" ? field.label : "").filter(Boolean)
        : [];
    } catch {
      return [] as string[];
    }
  };

  if (auditQuery.isLoading) {
    return <div className="space-y-3"><Skeleton className="h-16 w-full" /><Skeleton className="h-16 w-full" /></div>;
  }

  return (
    <div className="overflow-hidden rounded-xl border border-indigo-100 bg-white">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-start text-sm">
          <thead className="bg-gradient-to-l from-indigo-50 to-slate-50 text-xs text-slate-500">
            <tr>
              <th className="px-4 py-3 font-semibold">{language === "ar" ? "المدير" : "Administrator"}</th>
              <th className="px-4 py-3 font-semibold">{language === "ar" ? "وقت التعديل" : "Changed at"}</th>
              <th className="px-4 py-3 font-semibold">{language === "ar" ? "الحقول المعدلة" : "Changed fields"}</th>
              <th className="px-4 py-3 font-semibold text-end">{language === "ar" ? "الإجراء" : "Action"}</th>
            </tr>
          </thead>
          <tbody>
            {auditQuery.data?.length ? auditQuery.data.map((entry, index) => {
              const fields = parseChangedFields(entry.changedFieldsJson);
              return (
                <tr key={entry.id} className="border-t border-slate-100 text-slate-700">
                  <td className="px-4 py-3 font-semibold">{entry.adminName}</td>
                  <td className="px-4 py-3 whitespace-nowrap text-xs text-slate-600">
                    {new Intl.DateTimeFormat(language === "ar" ? "ar-BH" : "en-GB", { dateStyle: "medium", timeStyle: "short" }).format(new Date(entry.changedAt))}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1.5">
                      {fields.slice(0, 6).map((field) => <Badge key={field} variant="outline" className="border-indigo-100 bg-indigo-50 text-indigo-700">{field}</Badge>)}
                      {fields.length > 6 && <Badge variant="outline" className="border-slate-200 text-slate-500">+{fields.length - 6}</Badge>}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-end">
                    {index > 0 ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                        onClick={() => setRestoreTarget({ id: entry.id, changedAt: entry.changedAt })}
                        disabled={restoreMutation.isPending}
                      >
                        <RotateCcw className="me-1 h-3.5 w-3.5" />
                        {language === "ar" ? "استعادة هذه النسخة" : "Restore this version"}
                      </Button>
                    ) : (
                      <span className="text-xs text-slate-400">{language === "ar" ? "النسخة الحالية" : "Current version"}</span>
                    )}
                  </td>
                </tr>
              );
            }) : (
              <tr>
                <td colSpan={4} className="px-4 py-10 text-center text-sm text-muted-foreground">
                  {language === "ar" ? "لا توجد تعديلات مسجلة على الملف الإداري لهذا العميل حتى الآن." : "No administrative-profile changes have been recorded for this customer yet."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <AlertDialog open={Boolean(restoreTarget)} onOpenChange={(open) => !open && !restoreMutation.isPending && setRestoreTarget(null)}>
        <AlertDialogContent dir={language === "ar" ? "rtl" : "ltr"}>
          <AlertDialogHeader className={language === "ar" ? "text-right sm:text-right" : "text-left sm:text-left"}>
            <AlertDialogTitle>{language === "ar" ? "تأكيد استعادة النسخة السابقة" : "Confirm previous-version restore"}</AlertDialogTitle>
            <AlertDialogDescription>
              {language === "ar"
                ? "سيتم استبدال بيانات الملف الإداري الحالية بهذه النسخة السابقة. ستُسجّل عملية الاستعادة باسمك ووقتها في سجل التدقيق."
                : "The current administrative profile will be replaced with this previous version. The restore will be recorded with your name and timestamp."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {restoreMutation.error && <p className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700">{restoreMutation.error.message}</p>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={restoreMutation.isPending}>{language === "ar" ? "إلغاء" : "Cancel"}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-amber-600 hover:bg-amber-700"
              disabled={!restoreTarget || restoreMutation.isPending}
              onClick={(event) => {
                event.preventDefault();
                if (restoreTarget) restoreMutation.mutate({ customerId, auditId: restoreTarget.id });
              }}
            >
              {restoreMutation.isPending && <Loader2 className="me-1 h-4 w-4 animate-spin" />}
              {language === "ar" ? "تأكيد الاستعادة" : "Confirm restore"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

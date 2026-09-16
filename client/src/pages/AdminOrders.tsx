import { useAdminAuth } from "@/hooks/useAdminAuth";
import AdminLayout from "@/components/AdminLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { LocationPicker } from "@/components/LocationPicker";
import { COUNTRIES } from "@/lib/countries";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { PdfPreviewDialog } from "@/components/PdfPreviewDialog";
import { trpc } from "@/lib/trpc";
import { buildWhatsAppUrl } from "@/lib/whatsapp";
import { playNewOrderTone } from "@/lib/newOrderSound";
import {
  notificationPermission,
  requestNotificationPermission,
  showBrowserNotification,
} from "@/lib/browserNotify";
import { AlertTriangle, ArrowLeftRight, Check, CheckCircle, ChevronLeft, ChevronRight, ChevronsUpDown, Clock, FileText, History, MapPin, MessageCircle, Package, Phone, Plus, Search, User, UserPlus, Volume2, VolumeX, XCircle } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";
import { useLanguage } from "@/contexts/LanguageContext";
import type { TranslationKey } from "@/i18n/translations";

// تفضيل صوت صفحة الطلبات (مفتاح مستقل عن جرس الإشعارات وصفحة الإشراف)
const ORDERS_SOUND_KEY = "orders_page_sound";
function getOrdersSoundPref(): boolean {
  try {
    return localStorage.getItem(ORDERS_SOUND_KEY) !== "off";
  } catch {
    return true;
  }
}

const statusMap: Record<string, { labelKey: TranslationKey; color: string; bar: string; chip: string }> = {
  new: { labelKey: "statusNew", color: "bg-blue-100 text-blue-700 border-blue-200", bar: "bg-blue-500", chip: "data-[active=true]:bg-blue-600 data-[active=true]:text-white data-[active=true]:border-blue-600" },
  accepted: { labelKey: "statusAccepted", color: "bg-yellow-100 text-yellow-700 border-yellow-200", bar: "bg-yellow-400", chip: "data-[active=true]:bg-yellow-500 data-[active=true]:text-white data-[active=true]:border-yellow-500" },
  in_delivery: { labelKey: "statusInDelivery", color: "bg-orange-100 text-orange-700 border-orange-200", bar: "bg-orange-500", chip: "data-[active=true]:bg-orange-600 data-[active=true]:text-white data-[active=true]:border-orange-600" },
  delivered: { labelKey: "statusDelivered", color: "bg-green-100 text-green-700 border-green-200", bar: "bg-green-500", chip: "data-[active=true]:bg-green-600 data-[active=true]:text-white data-[active=true]:border-green-600" },
  cancelled: { labelKey: "statusCancelled", color: "bg-red-100 text-red-700 border-red-200", bar: "bg-red-500", chip: "data-[active=true]:bg-red-600 data-[active=true]:text-white data-[active=true]:border-red-600" },
};

const PAGE_SIZE = 20;
const STATUS_FILTERS = ["all", "new", "accepted", "in_delivery", "delivered", "cancelled"] as const;

/** يبني قائمة أرقام الصفحات المعروضة مع فواصل (...) عند كثرة الصفحات */
function buildPageList(current: number, total: number): (number | "...")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages: (number | "...")[] = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) pages.push("...");
  for (let p = start; p <= end; p++) pages.push(p);
  if (end < total - 1) pages.push("...");
  pages.push(total);
  return pages;
}

export default function AdminOrders() {
  const { isAuthenticated, loading } = useAdminAuth();
  const [, navigate] = useLocation();
  const { t, dir, language } = useLanguage();
  const [selectedOrder, setSelectedOrder] = useState<any>(null);
  const [invoicePreviewOpen, setInvoicePreviewOpen] = useState(false);
  const [invoicePreviewUrl, setInvoicePreviewUrl] = useState<string | null>(null);
  const [selectedDriverId, setSelectedDriverId] = useState<string>("");
  const [reassignDriverId, setReassignDriverId] = useState<string>("");
  const [reassignOpen, setReassignOpen] = useState(false);
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  // نافذة إنشاء طلب جديد من الإدارة
  const [createOpen, setCreateOpen] = useState(false);
  const [newCustomerId, setNewCustomerId] = useState<string>("");
  const [customerSearch, setCustomerSearch] = useState<string>("");
  const [newProducts, setNewProducts] = useState("");
  const [newFulfillment, setNewFulfillment] = useState<"delivery" | "pickup">("delivery");
  const [newNotes, setNewNotes] = useState("");
  const [newDriverId, setNewDriverId] = useState<string>("");
  // تبويب العميل في نافذة الطلب الجديد + نموذج إنشاء عميل جديد
  const [customerTab, setCustomerTab] = useState<"existing" | "new">("existing");
  const [ncName, setNcName] = useState("");
  const [ncPhone, setNcPhone] = useState("");
  const [ncPassword, setNcPassword] = useState("");
  const [ncCountry, setNcCountry] = useState("");
  const [ncCountryOpen, setNcCountryOpen] = useState(false);
  const [ncCity, setNcCity] = useState("");
  const [ncFlat, setNcFlat] = useState("");
  const [ncBuilding, setNcBuilding] = useState("");
  const [ncRoad, setNcRoad] = useState("");
  const [ncBlock, setNcBlock] = useState("");
  const [ncArea, setNcArea] = useState("");
  const [ncLocation, setNcLocation] = useState<{ lat: number; lng: number } | null>(null);

  useEffect(() => {
    if (!loading && !isAuthenticated) navigate("/admin");
  }, [isAuthenticated, loading, navigate]);

  const utils = trpc.useUtils();
  const { data: orders, isLoading } = trpc.orders.listAll.useQuery(undefined, {
    refetchInterval: 5000,
    refetchIntervalInBackground: true,
  });

  // ==== التحديث اللحظي: تنبيه صوتي + toast + إشعار متصفح فور دخول طلب جديد ====
  const [soundEnabled, setSoundEnabled] = useState<boolean>(getOrdersSoundPref);
  const knownOrderIdsRef = useRef<Set<number> | null>(null);
  useEffect(() => {
    if (!orders) return;
    const currentIds = new Set(orders.map((o) => o.id));
    if (knownOrderIdsRef.current === null) {
      // أول تحميل: حفظ المرجع فقط بدون تنبيه
      knownOrderIdsRef.current = currentIds;
      return;
    }
    const fresh = orders.filter(
      (o) => !knownOrderIdsRef.current!.has(o.id) && o.status === "new"
    );
    if (fresh.length > 0) {
      if (getOrdersSoundPref()) playNewOrderTone();
      for (const o of fresh.slice(0, 3)) {
        const desc = `${o.orderNumber}${o.customerName ? ` — ${o.customerName}` : ""}`;
        toast.info(t("newOrderArrivedTitle"), {
          description: desc,
          duration: 10000,
          icon: <Package className="h-5 w-5" />,
        });
        showBrowserNotification(t("newOrderArrivedTitle"), {
          body: desc,
          tag: `orders-page-${o.id}`,
        });
      }
    }
    knownOrderIdsRef.current = currentIds;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orders]);

  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    try {
      localStorage.setItem(ORDERS_SOUND_KEY, next ? "on" : "off");
    } catch {
      /* ignore */
    }
    if (next) {
      void requestNotificationPermission();
      playNewOrderTone();
    }
    toast.success(next ? t("soundOn") : t("soundOff"));
  };

  // طلب إذن إشعارات المتصفح عند أول تفاعل مع الصفحة
  useEffect(() => {
    if (notificationPermission() !== "default") return;
    const ask = () => void requestNotificationPermission();
    window.addEventListener("pointerdown", ask, { once: true });
    return () => window.removeEventListener("pointerdown", ask);
  }, []);

  // إحصائيات اليوم السريعة أعلى الصفحة
  const { data: todayStats } = trpc.orders.todayStats.useQuery(undefined, { refetchInterval: 30000 });
  const { data: drivers } = trpc.drivers.list.useQuery();
  const { data: customersList } = trpc.customers.list.useQuery(undefined, { enabled: createOpen });
  // الطلبات المقبولة المتأخرة عن بدء التوصيل (المدة من الإعدادات)
  const { data: delayedData } = trpc.orders.delayedOrders.useQuery(undefined, { refetchInterval: 60000 });
  const delayedOrders = delayedData?.orders;
  const delayThreshold = delayedData?.thresholdMinutes ?? 15;
  const delayedIds = new Set((delayedOrders ?? []).map((d) => d.id));
  // سجل تحويلات الطلب المفتوح
  const { data: reassignHistory } = trpc.orders.reassignmentHistory.useQuery(
    { orderId: selectedOrder?.id ?? 0 },
    { enabled: !!selectedOrder }
  );
  const acceptMutation = trpc.orders.adminAccept.useMutation({
    onSuccess: () => {
      toast.success(t("orderAccepted"));
      utils.orders.listAll.invalidate();
      setSelectedOrder(null);
    },
    onError: (e) => toast.error(e.message),
  });
  const cancelMutation = trpc.orders.cancel.useMutation({
    onSuccess: () => {
      toast.success(t("orderCancelled"));
      utils.orders.listAll.invalidate();
      setSelectedOrder(null);
    },
    onError: (e) => toast.error(e.message),
  });
  const reassignMutation = trpc.orders.reassign.useMutation({
    onSuccess: () => {
      toast.success(t("reassignSuccess"));
      utils.orders.listAll.invalidate();
      setReassignOpen(false);
      setReassignDriverId("");
      setSelectedOrder(null);
    },
    onError: (e) => toast.error(e.message),
  });
  const createMutation = trpc.orders.adminCreate.useMutation({
    onSuccess: (res) => {
      toast.success(t("orderCreatedSuccess").replace("{number}", res.orderNumber));
      utils.orders.listAll.invalidate();
      utils.orders.todayStats.invalidate();
      setCreateOpen(false);
      setNewCustomerId("");
      setNewProducts("");
      setNewFulfillment("delivery");
      setNewNotes("");
      setNewDriverId("");
    },
    onError: (e) => toast.error(e.message),
  });
  // إنشاء عميل جديد من داخل نافذة الطلب ثم اختياره تلقائياً
  const createCustomerMutation = trpc.customers.adminCreate.useMutation({
    onSuccess: (res) => {
      toast.success(t("customerCreatedSuccess").replace("{name}", res.name));
      utils.customers.list.invalidate();
      setNewCustomerId(String(res.id));
      setCustomerTab("existing");
      // إعادة تصفير نموذج العميل الجديد
      setNcName(""); setNcPhone(""); setNcPassword(""); setNcCountry("");
      setNcCity(""); setNcFlat(""); setNcBuilding(""); setNcRoad("");
      setNcBlock(""); setNcArea(""); setNcLocation(null);
    },
    onError: (e) => toast.error(e.message),
  });

  // معاينة فاتورة PDF لطلب متجر داخل التطبيق؛ لا تعتمد على نافذة منبثقة محجوبة في PWA.
  const invoicePreviewMutation = trpc.coupons.invoicePreviewForOrder.useMutation({
    onSuccess: (res) => {
      const bytes = Uint8Array.from(atob(res.pdfBase64), (c) => c.charCodeAt(0));
      const blob = new Blob([bytes], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      setInvoicePreviewUrl(url);
    },
    onError: (e) => {
      setInvoicePreviewOpen(false);
      toast.error(e.message);
    },
  });

  const handleInvoicePreview = (orderId: number) => {
    setInvoicePreviewUrl(null);
    setInvoicePreviewOpen(true);
    invoicePreviewMutation.mutate({ orderId });
  };

  const closeInvoicePreview = () => {
    setInvoicePreviewOpen(false);
    setInvoicePreviewUrl((currentUrl) => {
      if (currentUrl) URL.revokeObjectURL(currentUrl);
      return null;
    });
  };

  useEffect(() => {
    return () => {
      if (invoicePreviewUrl) URL.revokeObjectURL(invoicePreviewUrl);
    };
  }, [invoicePreviewUrl]);

  const handleCreateCustomer = () => {
    if (
      ncName.trim().length < 2 || ncPhone.trim().length < 8 || ncPassword.length < 6 ||
      !ncCountry || !ncCity.trim() || !ncFlat.trim() || !ncBuilding.trim() ||
      !ncRoad.trim() || !ncBlock.trim() || !ncArea.trim() || !ncLocation
    ) {
      toast.error(t("newCustomerRequiredFields"));
      return;
    }
    createCustomerMutation.mutate({
      name: ncName.trim(),
      phone: ncPhone.trim(),
      password: ncPassword,
      country: ncCountry,
      city: ncCity.trim(),
      flat: ncFlat.trim(),
      building: ncBuilding.trim(),
      road: ncRoad.trim(),
      block: ncBlock.trim(),
      area: ncArea.trim(),
      locationLat: ncLocation.lat,
      locationLng: ncLocation.lng,
    });
  };

  const handleCreateOrder = () => {
    if (!newCustomerId) {
      toast.error(t("selectCustomerRequired"));
      return;
    }
    if (!newProducts.trim()) {
      toast.error(t("productsRequired"));
      return;
    }
    createMutation.mutate({
      customerId: Number(newCustomerId),
      products: newProducts.trim(),
      fulfillmentType: newFulfillment,
      notes: newNotes.trim() || undefined,
      driverId: newDriverId ? Number(newDriverId) : undefined,
    });
  };

  // البحث برقم الطلب أو اسم العميل + التصفية بالحالة
  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (orders ?? []).filter((o) => {
      if (filterStatus !== "all" && o.status !== filterStatus) return false;
      if (!q) return true;
      return (
        (o.orderNumber ?? "").toLowerCase().includes(q) ||
        (o.customerName ?? "").toLowerCase().includes(q)
      );
    });
  }, [orders, filterStatus, searchQuery]);

  // عدادات كل حالة لأزرار التصفية السريعة (تراعي البحث الحالي دون فلتر الحالة)
  const statusCounts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const base = (orders ?? []).filter(
      (o) =>
        !q ||
        (o.orderNumber ?? "").toLowerCase().includes(q) ||
        (o.customerName ?? "").toLowerCase().includes(q)
    );
    const counts: Record<string, number> = { all: base.length };
    for (const o of base) counts[o.status] = (counts[o.status] ?? 0) + 1;
    return counts;
  }, [orders, searchQuery]);

  // ترقيم الصفحات
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  // إعادة الضبط للصفحة الأولى عند تغيير البحث أو الفلتر
  useEffect(() => {
    setPage(1);
  }, [searchQuery, filterStatus]);

  const activeDrivers = drivers?.filter((d) => d.isActive) ?? [];
  const PrevIcon = dir === "rtl" ? ChevronRight : ChevronLeft;
  const NextIcon = dir === "rtl" ? ChevronLeft : ChevronRight;

  return (
    <AdminLayout>
      <div className="p-6 space-y-6">
        <div style={{ ["--section-grad" as string]: "var(--grad-orders)" }} className="section-hero p-6 shadow-lg shadow-blue-200/60 flex items-center justify-between flex-wrap gap-3">
          <div className="absolute -top-10 -start-10 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
          <div className="relative">
            <h2 className="text-2xl font-bold">{t("orders")}</h2>
            <p className="text-sm mt-1 text-blue-100">{t("ordersHistory")}</p>
            <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-medium">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-300 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
              </span>
              {language === "ar" ? "تحديث لحظي كل 5 ثوانٍ" : "Live — refreshes every 5s"}
            </span>
          </div>
          <div className="relative flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="h-9 w-9 bg-white/15 text-white hover:bg-white/25 hover:text-white"
              onClick={toggleSound}
              title={soundEnabled ? t("soundOn") : t("soundOff")}
            >
              {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </Button>
            <span className="text-sm font-medium bg-white/15 rounded-full px-3 py-1">
              {t("ordersCount").replace("{count}", String(filtered.length))}
            </span>
            <Button
              onClick={() => setCreateOpen(true)}
              className="bg-white text-blue-700 hover:bg-blue-50 font-bold shadow-md gap-1.5"
            >
              <Plus className="h-4 w-4" />
              {t("adminNewOrder")}
            </Button>
          </div>
        </div>

        {/* لوحة إحصائيات اليوم السريعة */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl border border-blue-100 bg-blue-50/60 p-4 flex items-center gap-3 shadow-sm">
            <div className="h-10 w-10 rounded-full bg-blue-100 flex items-center justify-center shrink-0">
              <Package className="h-5 w-5 text-blue-600" />
            </div>
            <div className="min-w-0">
              <p className="text-2xl font-bold text-blue-700 leading-none">{todayStats?.newToday ?? 0}</p>
              <p className="text-xs text-blue-600/80 mt-1 truncate">{t("todayNewOrders")}</p>
            </div>
          </div>
          <div className="rounded-xl border border-green-100 bg-green-50/60 p-4 flex items-center gap-3 shadow-sm">
            <div className="h-10 w-10 rounded-full bg-green-100 flex items-center justify-center shrink-0">
              <CheckCircle className="h-5 w-5 text-green-600" />
            </div>
            <div className="min-w-0">
              <p className="text-2xl font-bold text-green-700 leading-none">{todayStats?.deliveredToday ?? 0}</p>
              <p className="text-xs text-green-600/80 mt-1 truncate">{t("todayDeliveredOrders")}</p>
            </div>
          </div>
          <div className="rounded-xl border border-red-100 bg-red-50/60 p-4 flex items-center gap-3 shadow-sm">
            <div className="h-10 w-10 rounded-full bg-red-100 flex items-center justify-center shrink-0">
              <XCircle className="h-5 w-5 text-red-600" />
            </div>
            <div className="min-w-0">
              <p className="text-2xl font-bold text-red-700 leading-none">{todayStats?.cancelledToday ?? 0}</p>
              <p className="text-xs text-red-600/80 mt-1 truncate">{t("todayCancelledOrders")}</p>
            </div>
          </div>
          <div className="rounded-xl border bg-card p-4 flex items-center gap-3 shadow-sm">
            <div className="h-10 w-10 rounded-full bg-muted flex items-center justify-center shrink-0">
              <Clock className="h-5 w-5 text-muted-foreground" />
            </div>
            <div className="min-w-0">
              <p className="text-2xl font-bold leading-none">{todayStats?.totalToday ?? 0}</p>
              <p className="text-xs text-muted-foreground mt-1 truncate">{t("todayTotalOrders")}</p>
            </div>
          </div>
        </div>

        {/* شريط البحث وأزرار التصفية السريعة حسب الحالة */}
        <div className="rounded-xl border bg-card p-3 shadow-sm space-y-3">
          <div className="relative">
            <Search className="absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t("searchOrdersPlaceholder")}
              className="ps-9"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {STATUS_FILTERS.map((s) => {
              const isActive = filterStatus === s;
              const chipColor = s === "all"
                ? "data-[active=true]:bg-primary data-[active=true]:text-primary-foreground data-[active=true]:border-primary"
                : statusMap[s]?.chip ?? "";
              return (
                <button
                  key={s}
                  type="button"
                  data-active={isActive}
                  onClick={() => setFilterStatus(s)}
                  className={`inline-flex items-center gap-1.5 rounded-full border bg-background px-3 py-1 text-xs font-medium transition-colors hover:bg-muted active:scale-[0.97] ${chipColor}`}
                >
                  {s !== "all" && (
                    <span className={`h-2 w-2 rounded-full ${statusMap[s]?.bar}`} />
                  )}
                  {s === "all" ? t("allFilter") : t(statusMap[s].labelKey)}
                  <span className={`text-[10px] rounded-full px-1.5 py-px ${isActive ? "bg-white/25" : "bg-muted"}`}>
                    {statusCounts[s] ?? 0}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* تنبيه الطلبات المتأخرة عن بدء التوصيل */}
        {delayedOrders && delayedOrders.length > 0 && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-red-700 text-sm">
                {t("delayedOrdersAlertDynamic").replace("{minutes}", String(delayThreshold))} ({delayedOrders.length})
              </p>
              <div className="mt-2 space-y-1">
                {delayedOrders.map((d) => (
                  <p key={d.id} className="text-xs text-red-600">
                    <span className="font-bold">{d.orderNumber}</span>
                    {d.driverName ? ` — ${t("driver")}: ${d.driverName}` : ""}
                    {d.delayMinutes != null ? ` — ${t("delayedSince")} ${d.delayMinutes} ${t("minutesUnit")}` : ""}
                  </p>
                ))}
              </div>
            </div>
          </div>
        )}

        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
            {Array.from({ length: 10 }).map((_, i) => <Skeleton key={i} className="h-40 rounded-xl" />)}
          </div>
        ) : filtered.length === 0 ? (
          <Card className="border-0 shadow-sm">
            <CardContent className="py-16 text-center">
              <Package className="h-12 w-12 text-muted-foreground mx-auto mb-3" />
              <p className="text-muted-foreground">{t("noData")}</p>
            </CardContent>
          </Card>
        ) : (
          <>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
            {paginated.map((order) => (
              <Card
                key={order.id}
                className="border-0 shadow-sm cursor-pointer hover:shadow-md hover:-translate-y-0.5 transition-all overflow-hidden p-0 gap-0"
                onClick={() => setSelectedOrder(order)}
              >
                {/* شريط ملون أعلى البطاقة يعكس حالة الطلب */}
                <div className={`h-1.5 w-full flex-shrink-0 ${statusMap[order.status]?.bar ?? "bg-muted"}`} />
                <CardContent className="p-3 flex flex-col gap-1.5 h-full">
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-bold text-primary text-sm truncate">{order.orderNumber}</span>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-full border font-medium whitespace-nowrap ${statusMap[order.status]?.color}`}>
                      {statusMap[order.status] ? t(statusMap[order.status].labelKey) : order.status}
                    </span>
                  </div>
                  {delayedIds.has(order.id) && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full border font-medium bg-red-100 text-red-700 border-red-200 inline-flex items-center gap-1 animate-pulse self-start">
                      <Clock className="h-3 w-3" />
                      {t("delayedBadge")}
                    </span>
                  )}
                  <p className="text-xs font-medium flex items-center gap-1 min-w-0">
                    <User className="h-3 w-3 text-muted-foreground flex-shrink-0" />
                    <span className="truncate">{order.customerName}</span>
                  </p>
                  {order.customerPhone && (
                    <a
                      href={`tel:${order.customerPhone}`}
                      dir="ltr"
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1 text-[10px] font-semibold text-primary bg-primary/10 hover:bg-primary/20 rounded-full px-2 py-0.5 transition-colors self-start"
                    >
                      <Phone className="h-3 w-3 flex-shrink-0" />
                      {order.customerPhone}
                    </a>
                  )}
                  <span className={`inline-block rounded-full px-1.5 py-0.5 text-[10px] font-semibold self-start ${order.fulfillmentType === "pickup" ? "bg-amber-100 text-amber-700" : "bg-sky-100 text-sky-700"}`}>
                    {order.fulfillmentType === "pickup" ? t("pickupFromStore") : t("deliverOrder")}
                  </span>
                  <p className="text-[11px] text-muted-foreground truncate">📍 {order.deliveryAddress}</p>
                  {order.driverName && (
                    <p className="text-[11px] text-blue-600 truncate">🚗 {order.driverName}</p>
                  )}
                  <p className="text-[10px] text-muted-foreground mt-auto pt-1 border-t border-dashed">
                    {new Date(order.createdAt).toLocaleDateString(language)}{" · "}
                    {new Date(order.createdAt).toLocaleTimeString(language, { hour: "2-digit", minute: "2-digit" })}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* ترقيم الصفحات */}
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-1.5 pt-2 flex-wrap">
              <Button
                variant="outline"
                size="sm"
                className="bg-background"
                disabled={currentPage === 1}
                onClick={() => setPage(currentPage - 1)}
              >
                <PrevIcon className="h-4 w-4 me-1" />
                {t("previousPage")}
              </Button>
              {buildPageList(currentPage, totalPages).map((p, i) =>
                p === "..." ? (
                  <span key={`e-${i}`} className="px-1.5 text-muted-foreground text-sm select-none">…</span>
                ) : (
                  <Button
                    key={p}
                    variant={p === currentPage ? "default" : "outline"}
                    size="sm"
                    className={p === currentPage ? "" : "bg-background"}
                    onClick={() => setPage(p)}
                  >
                    {p}
                  </Button>
                )
              )}
              <Button
                variant="outline"
                size="sm"
                className="bg-background"
                disabled={currentPage === totalPages}
                onClick={() => setPage(currentPage + 1)}
              >
                {t("nextPage")}
                <NextIcon className="h-4 w-4 ms-1" />
              </Button>
            </div>
          )}
          </>
        )}
      </div>

      {/* Order Detail Dialog */}
      <Dialog open={!!selectedOrder} onOpenChange={() => setSelectedOrder(null)}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto" dir={dir}>
          <DialogHeader>
            <DialogTitle>{t("orderDetails")} {selectedOrder?.orderNumber}</DialogTitle>
          </DialogHeader>
          {selectedOrder && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="bg-muted/50 rounded-lg p-3">
                  <p className="text-muted-foreground text-xs mb-1">{t("customer")}</p>
                  <p className="font-semibold">{selectedOrder.customerName}</p>
                  {selectedOrder.customerPhone ? (
                    <a
                      href={`tel:${selectedOrder.customerPhone}`}
                      dir="ltr"
                      className="inline-flex items-center gap-1 text-primary font-semibold hover:underline mt-1"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      {selectedOrder.customerPhone}
                    </a>
                  ) : (
                    <p className="text-muted-foreground">—</p>
                  )}
                </div>
                <div className="bg-muted/50 rounded-lg p-3">
                  <p className="text-muted-foreground text-xs mb-1">{t("status")}</p>
                  <span className={`text-xs px-2 py-1 rounded-full border font-medium ${statusMap[selectedOrder.status]?.color}`}>
                    {statusMap[selectedOrder.status] ? t(statusMap[selectedOrder.status].labelKey) : selectedOrder.status}
                  </span>
                </div>
                <div className="bg-muted/50 rounded-lg p-3 col-span-2">
                  <p className="text-muted-foreground text-xs mb-1">{t("items")}</p>
                  {(() => {
                    let storeItems: { name: string; qty: number; price: number; salePrice?: number | null; lineTotal?: number }[] | null = null;
                    if (selectedOrder.storeItems) {
                      try {
                        const parsed = JSON.parse(selectedOrder.storeItems);
                        if (Array.isArray(parsed) && parsed.length > 0) {
                          const normalized = parsed
                            .map((item) => {
                              const price = Number(item?.price);
                              const qty = Number(item?.qty);
                              const salePrice = item?.salePrice == null ? null : Number(item.salePrice);
                              const lineTotal = item?.lineTotal == null ? undefined : Number(item.lineTotal);
                              if (!Number.isFinite(price) || !Number.isFinite(qty)) return null;
                              return {
                                name: typeof item?.name === "string" && item.name.trim() ? item.name : "—",
                                qty,
                                price,
                                salePrice: salePrice != null && Number.isFinite(salePrice) ? salePrice : null,
                                lineTotal: lineTotal != null && Number.isFinite(lineTotal) ? lineTotal : undefined,
                              };
                            })
                            .filter((item): item is NonNullable<typeof item> => item !== null);
                          if (normalized.length > 0) storeItems = normalized;
                        }
                      } catch {
                        // نص غير صالح — نعرض المنتجات كنص عادي
                      }
                    }
                    if (!storeItems) {
                      return <p className="font-medium whitespace-pre-line">{selectedOrder.products}</p>;
                    }
                    const total = storeItems.reduce(
                      (s, i) => s + (i.lineTotal ?? (i.salePrice ?? i.price) * i.qty),
                      0
                    );
                    return (
                      <div className="space-y-2">
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-violet-100 text-violet-700 border border-violet-200">
                          🛒 {t("storeOrderBadge")}
                        </span>
                        <div className="overflow-x-auto rounded-lg border border-border/60 bg-background">
                          <table className="w-full text-xs">
                            <thead>
                              <tr className="bg-muted/60 text-muted-foreground">
                                <th className="text-start px-2.5 py-1.5 font-medium">{t("storeItemName")}</th>
                                <th className="text-center px-2 py-1.5 font-medium">{t("storeItemQty")}</th>
                                <th className="text-end px-2.5 py-1.5 font-medium">{t("storeItemPrice")}</th>
                                <th className="text-end px-2.5 py-1.5 font-medium">{t("storeItemSubtotal")}</th>
                              </tr>
                            </thead>
                            <tbody>
                              {storeItems.map((i, idx) => {
                                const unit = i.salePrice ?? i.price;
                                const line = i.lineTotal ?? unit * i.qty;
                                return (
                                  <tr key={idx} className="border-t border-border/40">
                                    <td className="px-2.5 py-1.5 font-medium">{i.name}</td>
                                    <td className="px-2 py-1.5 text-center font-semibold">×{i.qty}</td>
                                    <td className="px-2.5 py-1.5 text-end" dir="ltr">
                                      {i.salePrice != null ? (
                                        <>
                                          <span className="text-rose-600 font-semibold">{unit.toFixed(3)}</span>{" "}
                                          <span className="line-through text-muted-foreground text-[10px]">
                                            {i.price.toFixed(3)}
                                          </span>
                                        </>
                                      ) : (
                                        unit.toFixed(3)
                                      )}
                                    </td>
                                    <td className="px-2.5 py-1.5 text-end font-semibold" dir="ltr">
                                      {line.toFixed(3)}
                                    </td>
                                  </tr>
                                );
                              })}
                              <tr className="border-t border-border/60 bg-muted/40">
                                <td colSpan={3} className="px-2.5 py-1.5 font-bold">
                                  {t("storeTotal")}
                                </td>
                                <td className="px-2.5 py-1.5 text-end font-bold text-violet-700" dir="ltr">
                                  {total.toFixed(3)} {t("currencyBHD")}
                                </td>
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      </div>
                    );
                  })()}
                </div>
                <div className="bg-muted/50 rounded-lg p-3">
                  <p className="text-muted-foreground text-xs mb-1">{t("fulfillmentType")}</p>
                  <p className="font-medium">
                    {selectedOrder.fulfillmentType === "pickup" ? t("pickupFromStore") : t("deliverOrder")}
                  </p>
                </div>
                <div className="bg-muted/50 rounded-lg p-3">
                  <p className="text-muted-foreground text-xs mb-1">{t("pickupAddress")}</p>
                  <p className="font-medium">{selectedOrder.pickupAddress}</p>
                </div>
                <div className="bg-muted/50 rounded-lg p-3">
                  <p className="text-muted-foreground text-xs mb-1">{t("deliveryAddress")}</p>
                  <p className="font-medium">{selectedOrder.deliveryAddress}</p>
                </div>
                {selectedOrder.notes && (
                  <div className="bg-muted/50 rounded-lg p-3 col-span-2">
                    <p className="text-muted-foreground text-xs mb-1">{t("notes")}</p>
                    <p>{selectedOrder.notes}</p>
                  </div>
                )}
                {selectedOrder.customerAddress && (
                  <div className="bg-muted/50 rounded-lg p-3 col-span-2">
                    <p className="text-muted-foreground text-xs mb-1">{t("detailedAddress")}</p>
                    <p className="font-medium">{selectedOrder.customerAddress}</p>
                  </div>
                )}
                {selectedOrder.customerLat != null && selectedOrder.customerLng != null && (
                  <div className="bg-muted/50 rounded-lg p-3 col-span-2">
                    <p className="text-muted-foreground text-xs mb-1">{t("customerLocation")}</p>
                    <a
                      href={`https://www.google.com/maps?q=${selectedOrder.customerLat},${selectedOrder.customerLng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-primary font-semibold hover:underline"
                    >
                      📍 {t("openInMaps")}
                    </a>
                  </div>
                )}
                {selectedOrder.invoiceNumber && (
                  <div className="bg-muted/50 rounded-lg p-3">
                    <p className="text-muted-foreground text-xs mb-1">{t("invoiceNumber")}</p>
                    <p className="font-semibold" dir="ltr">{selectedOrder.invoiceNumber}</p>
                  </div>
                )}
                {selectedOrder.paymentMethod && (
                  <div className="bg-muted/50 rounded-lg p-3">
                    <p className="text-muted-foreground text-xs mb-1">{t("paymentMethod")}</p>
                    <p className="font-semibold">
                      {selectedOrder.paymentMethod === "deferred" && t("payDeferred")}
                      {selectedOrder.paymentMethod === "card" && t("payCard")}
                      {selectedOrder.paymentMethod === "benefit" && t("payBenefit")}
                      {selectedOrder.paymentMethod === "cash" && t("payCash")}
                    </p>
                  </div>
                )}
              </div>

              {/* معاينة فاتورة PDF لطلبات المتجر — للتحقق من شكلها قبل وصولها للعميل */}
              {selectedOrder.storeItems && (
                <div className="pt-2 border-t">
                  <Button
                    variant="outline"
                    className="w-full bg-blue-50 border-blue-300 text-blue-700 hover:bg-blue-100 hover:text-blue-800"
                    disabled={invoicePreviewMutation.isPending}
                    onClick={() => handleInvoicePreview(selectedOrder.id)}
                  >
                    <FileText className="h-4 w-4 me-2" />
                    {invoicePreviewMutation.isPending ? t("invoicePreviewLoading") : t("invoicePreviewOrder")}
                  </Button>
                </div>
              )}

              {/* أزرار تواصل واتساب السريع للإدارة مع العميل والمندوب */}
              {(selectedOrder.customerPhone || selectedOrder.driverPhone) && (
                <div className="pt-2 border-t space-y-2">
                  <p className="text-sm font-medium inline-flex items-center gap-2">
                    <MessageCircle className="h-4 w-4 text-green-600" />
                    {t("adminQuickContact")}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {selectedOrder.customerPhone && (
                      <a
                        href={buildWhatsAppUrl(
                          selectedOrder.customerPhone,
                          t("whatsappPrefillAdminCustomer").replace("{orderNumber}", selectedOrder.orderNumber)
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-w-0"
                      >
                        <Button
                          size="sm"
                          variant="outline"
                          className="w-full bg-green-50 border-green-300 text-green-700 hover:bg-green-100 hover:text-green-800"
                        >
                          <MessageCircle className="w-3.5 h-3.5 me-1 shrink-0" />
                          <span className="truncate text-xs">{t("whatsappContactCustomer")}</span>
                        </Button>
                      </a>
                    )}
                    {selectedOrder.driverPhone && (
                      <a
                        href={buildWhatsAppUrl(
                          selectedOrder.driverPhone,
                          t("whatsappPrefillAdminDriver").replace("{orderNumber}", selectedOrder.orderNumber)
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-w-0"
                      >
                        <Button
                          size="sm"
                          variant="outline"
                          className="w-full bg-green-50 border-green-300 text-green-700 hover:bg-green-100 hover:text-green-800"
                        >
                          <MessageCircle className="w-3.5 h-3.5 me-1 shrink-0" />
                          <span className="truncate text-xs">{t("whatsappContactDriver")}</span>
                        </Button>
                      </a>
                    )}
                  </div>
                </div>
              )}

              {/* سجل تحويلات الطلب بين المناديب */}
              {reassignHistory && reassignHistory.length > 0 && (
                <div className="pt-2 border-t">
                  <p className="text-sm font-medium inline-flex items-center gap-2 mb-2">
                    <History className="h-4 w-4 text-amber-600" />
                    {t("transferHistory")}
                  </p>
                  <div className="space-y-2">
                    {reassignHistory.map((r) => (
                      <div key={r.id} className="rounded-lg bg-amber-50 border border-amber-100 p-2.5 text-xs">
                        <p className="font-medium text-amber-800">
                          {r.fromDriverName ?? t("noDriver")} ← {r.toDriverName ?? "—"}
                        </p>
                        <p className="text-muted-foreground mt-0.5" dir="ltr" style={{ textAlign: dir === "rtl" ? "right" : "left" }}>
                          {new Date(r.createdAt).toLocaleString(language, {
                            year: "numeric",
                            month: "2-digit",
                            day: "2-digit",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {selectedOrder.status === "new" && (
                <div className="space-y-3 pt-2 border-t">
                  <div>
                    <label className="text-sm font-medium mb-2 block">{t("assignDriver")}</label>
                    <Select value={selectedDriverId} onValueChange={setSelectedDriverId}>
                      <SelectTrigger>
                        <SelectValue placeholder={t("selectDriver")} />
                      </SelectTrigger>
                      <SelectContent>
                        {activeDrivers.map((d) => (
                          <SelectItem key={d.id} value={String(d.id)}>
                            {d.name} — {d.isOnline ? `${t("online")} ✓` : t("offline")}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      className="flex-1"
                      onClick={() =>
                        acceptMutation.mutate({
                          orderId: selectedOrder.id,
                          driverId: selectedDriverId ? Number(selectedDriverId) : undefined,
                        })
                      }
                      disabled={acceptMutation.isPending}
                    >
                      <CheckCircle className="h-4 w-4 me-2" />
                      {t("acceptOrder")}
                    </Button>
                    <Button
                      variant="destructive"
                      onClick={() => cancelMutation.mutate({ orderId: selectedOrder.id })}
                      disabled={cancelMutation.isPending}
                    >
                      <XCircle className="h-4 w-4 me-2" />
                      {t("cancel")}
                    </Button>
                  </div>
                </div>
              )}

              {/* إعادة إسناد الطلب لمندوب آخر (للطلبات المقبولة أو قيد التوصيل) */}
              {(selectedOrder.status === "accepted" || selectedOrder.status === "in_delivery") && (
                <div className="space-y-3 pt-2 border-t">
                  {!reassignOpen ? (
                    <Button
                      variant="outline"
                      className="w-full border-amber-300 text-amber-700 hover:bg-amber-50"
                      onClick={() => setReassignOpen(true)}
                    >
                      <ArrowLeftRight className="h-4 w-4 me-2" />
                      {t("reassignDriver")}
                    </Button>
                  ) : (
                    <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50/50 p-3">
                      <p className="text-sm font-medium inline-flex items-center gap-2">
                        <ArrowLeftRight className="h-4 w-4 text-amber-600" />
                        {t("reassignDriver")}
                      </p>
                      {selectedOrder.driverName && (
                        <p className="text-xs text-muted-foreground">
                          {t("currentDriver")}: <span className="font-semibold text-foreground">{selectedOrder.driverName}</span>
                        </p>
                      )}
                      <p className="text-xs text-muted-foreground">{t("reassignHint")}</p>
                      <Select value={reassignDriverId} onValueChange={setReassignDriverId}>
                        <SelectTrigger className="bg-white">
                          <SelectValue placeholder={t("selectDriver")} />
                        </SelectTrigger>
                        <SelectContent>
                          {activeDrivers
                            .filter((d) => d.id !== selectedOrder.driverId)
                            .map((d) => (
                              <SelectItem key={d.id} value={String(d.id)}>
                                {d.name} — {d.isOnline ? `${t("online")} ✓` : t("offline")}
                              </SelectItem>
                            ))}
                        </SelectContent>
                      </Select>
                      <div className="flex gap-2">
                        <Button
                          className="flex-1 bg-amber-600 hover:bg-amber-700 text-white"
                          disabled={!reassignDriverId || reassignMutation.isPending}
                          onClick={() =>
                            reassignMutation.mutate({
                              orderId: selectedOrder.id,
                              newDriverId: Number(reassignDriverId),
                            })
                          }
                        >
                          <CheckCircle className="h-4 w-4 me-2" />
                          {t("confirmReassign")}
                        </Button>
                        <Button
                          variant="outline"
                          onClick={() => {
                            setReassignOpen(false);
                            setReassignDriverId("");
                          }}
                        >
                          {t("cancel")}
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <PdfPreviewDialog
        open={invoicePreviewOpen}
        url={invoicePreviewUrl}
        loading={invoicePreviewMutation.isPending}
        title={t("invoicePreviewOrder")}
        description={t("invoicePreviewInAppDesc")}
        loadingLabel={t("invoicePreviewLoading")}
        displayLoadingLabel={t("invoicePreviewLoadingDisplay")}
        printLabel={t("invoicePreviewPrint")}
        downloadLabel={t("invoicePreviewDownload")}
        shareLabel={t("invoicePreviewShareWhatsapp")}
        sharingLabel={t("invoicePreviewSharing")}
        shareMessage={t("invoicePreviewShareMessage").replace("{orderNumber}", selectedOrder?.orderNumber ?? "")}
        whatsappPhone={selectedOrder?.customerPhone}
        fileName={`invoice-${selectedOrder?.orderNumber ?? "order"}.pdf`}
        closeLabel={t("invoicePreviewClose")}
        unavailableLabel={t("invoicePreviewUnavailable")}
        dir={dir}
        onClose={closeInvoicePreview}
      />

      {/* نافذة إنشاء طلب جديد من الإدارة */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto" dir={dir}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Plus className="h-5 w-5 text-primary" />
              {t("adminNewOrder")}
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground -mt-2">{t("adminNewOrderDesc")}</p>
          <div className="space-y-4">
            <Tabs value={customerTab} onValueChange={(v) => setCustomerTab(v as "existing" | "new")}>
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="existing" className="gap-1.5">
                  <User className="h-4 w-4" />
                  {t("existingCustomerTab")}
                </TabsTrigger>
                <TabsTrigger value="new" className="gap-1.5">
                  <UserPlus className="h-4 w-4" />
                  {t("newCustomerTab")}
                </TabsTrigger>
              </TabsList>
              <TabsContent value="existing" className="mt-3">
                <div className="space-y-1.5">
                  <Label>{t("selectCustomer")} *</Label>
                  <Select
                    value={newCustomerId}
                    onValueChange={setNewCustomerId}
                    onOpenChange={(open) => {
                      if (!open) setCustomerSearch("");
                    }}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder={t("selectCustomerPlaceholder")} />
                    </SelectTrigger>
                    <SelectContent>
                      {/* حقل بحث بالاسم أو رقم الهاتف */}
                      <div className="sticky top-0 z-10 bg-popover p-2 border-b" onKeyDown={(e) => e.stopPropagation()}>
                        <div className="relative">
                          <Search className="absolute start-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
                          <Input
                            value={customerSearch}
                            onChange={(e) => setCustomerSearch(e.target.value)}
                            placeholder={dir === "rtl" ? "ابحث بالاسم أو رقم الهاتف..." : "Search by name or phone..."}
                            className="h-8 ps-8 text-sm"
                            autoFocus
                          />
                        </div>
                      </div>
                      {(() => {
                        const q = customerSearch.trim().toLowerCase();
                        const filtered = (customersList ?? []).filter((c: any) => {
                          if (!q) return true;
                          return (
                            (c.name || "").toLowerCase().includes(q) ||
                            (c.phone || "").toLowerCase().includes(q)
                          );
                        });
                        if (filtered.length === 0) {
                          return (
                            <div className="py-4 text-center text-xs text-muted-foreground">
                              {dir === "rtl" ? "لا نتائج مطابقة" : "No matching results"}
                            </div>
                          );
                        }
                        return filtered.map((c: any) => (
                          <SelectItem key={c.id} value={String(c.id)}>
                            {c.name} — {c.phone}
                          </SelectItem>
                        ));
                      })()}
                    </SelectContent>
                  </Select>
                </div>
                {(() => {
                  const sc = (customersList ?? []).find((c: any) => String(c.id) === newCustomerId);
                  if (!sc) return null;
                  const addrParts = [
                    sc.flat ? `${t("flat")} ${sc.flat}` : null,
                    sc.building ? `${t("building")} ${sc.building}` : null,
                    sc.road ? `${t("road")} ${sc.road}` : null,
                    sc.block ? `${t("block")} ${sc.block}` : null,
                    sc.area || null,
                    sc.city || null,
                    sc.country || null,
                  ].filter(Boolean);
                  return (
                    <div className="mt-2 rounded-lg border bg-muted/40 p-3 space-y-1.5 text-sm">
                      <div className="flex items-center gap-1.5 font-medium">
                        <User className="h-3.5 w-3.5 text-primary" />
                        {sc.name}
                        <span className="text-muted-foreground font-normal" dir="ltr">{sc.phone}</span>
                      </div>
                      {addrParts.length > 0 && (
                        <div className="flex items-start gap-1.5 text-muted-foreground">
                          <MapPin className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                          <span>{addrParts.join("، ")}</span>
                        </div>
                      )}
                      {sc.locationLat && sc.locationLng ? (
                        <div className="flex items-center gap-1.5 text-xs text-emerald-600">
                          <Check className="h-3.5 w-3.5" />
                          {t("customerHasLocation")}
                        </div>
                      ) : (
                        <div className="text-xs text-amber-600">{t("customerNoLocation")}</div>
                      )}
                    </div>
                  );
                })()}
              </TabsContent>
              <TabsContent value="new" className="mt-3 space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1.5">
                    <Label>{t("newCustomerName")} *</Label>
                    <Input value={ncName} onChange={(e) => setNcName(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>{t("newCustomerPhone")} *</Label>
                    <Input dir="ltr" value={ncPhone} onChange={(e) => setNcPhone(e.target.value)} />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label>{t("newCustomerPassword")} *</Label>
                  <Input type="password" value={ncPassword} onChange={(e) => setNcPassword(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>{t("country")} *</Label>
                  <Popover open={ncCountryOpen} onOpenChange={setNcCountryOpen}>
                    <PopoverTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        role="combobox"
                        aria-expanded={ncCountryOpen}
                        className="w-full justify-between bg-white font-normal"
                      >
                        {(() => {
                          const sel = COUNTRIES.find((c) => c.code === ncCountry);
                          return sel ? (language === "ar" ? sel.ar : sel.en) : t("selectCountry");
                        })()}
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
                                  setNcCountry(val);
                                  setNcCountryOpen(false);
                                }}
                              >
                                <Check className={`me-2 h-4 w-4 ${ncCountry === c.code ? "opacity-100" : "opacity-0"}`} />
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
                <div className="space-y-1.5">
                  <Label>{t("city")} *</Label>
                  <Input placeholder={t("enterCity")} value={ncCity} onChange={(e) => setNcCity(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>{t("detailedAddress")} *</Label>
                  <div className="grid grid-cols-2 gap-2">
                    <Input placeholder={t("flat")} value={ncFlat} onChange={(e) => setNcFlat(e.target.value)} />
                    <Input placeholder={t("building")} value={ncBuilding} onChange={(e) => setNcBuilding(e.target.value)} />
                    <Input placeholder={t("road")} value={ncRoad} onChange={(e) => setNcRoad(e.target.value)} />
                    <Input placeholder={t("block")} value={ncBlock} onChange={(e) => setNcBlock(e.target.value)} />
                    <Input className="col-span-2" placeholder={t("area")} value={ncArea} onChange={(e) => setNcArea(e.target.value)} />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label>{t("pickLocation")} *</Label>
                  <LocationPicker value={ncLocation} onChange={setNcLocation} hint={t("tapMapToPick")} />
                </div>
                <Button
                  type="button"
                  className="w-full"
                  variant="secondary"
                  disabled={createCustomerMutation.isPending}
                  onClick={handleCreateCustomer}
                >
                  <UserPlus className="h-4 w-4 me-1.5" />
                  {createCustomerMutation.isPending ? t("loading") : t("newCustomerTab")}
                </Button>
              </TabsContent>
            </Tabs>
            <div className="space-y-1.5">
              <Label>{t("productsLabel")} *</Label>
              <Textarea
                value={newProducts}
                onChange={(e) => setNewProducts(e.target.value)}
                placeholder={t("productsPlaceholder")}
                rows={3}
              />
            </div>
            <div className="space-y-1.5">
              <Label>{t("fulfillmentType")}</Label>
              <Select value={newFulfillment} onValueChange={(v) => setNewFulfillment(v as "delivery" | "pickup")}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="delivery">{t("fulfillmentDelivery")}</SelectItem>
                  <SelectItem value="pickup">{t("fulfillmentPickup")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>{t("assignDriverOptional")}</Label>
              <Select value={newDriverId || "none"} onValueChange={(v) => setNewDriverId(v === "none" ? "" : v)}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder={t("noDriverAssigned")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{t("noDriverAssigned")}</SelectItem>
                  {(drivers ?? [])
                    .filter((d: any) => d.isActive)
                    .map((d: any) => (
                      <SelectItem key={d.id} value={String(d.id)}>
                        {d.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
              {newDriverId && <p className="text-xs text-muted-foreground">{t("assignDriverHint")}</p>}
            </div>
            <div className="space-y-1.5">
              <Label>{t("notes")}</Label>
              <Input
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                placeholder={t("notesPlaceholder")}
              />
            </div>
            <div className="flex gap-2 pt-1">
              <Button
                className="flex-1"
                disabled={createMutation.isPending}
                onClick={handleCreateOrder}
              >
                {createMutation.isPending ? t("creatingOrder") : t("createOrderBtn")}
              </Button>
              <Button variant="outline" onClick={() => setCreateOpen(false)}>
                {t("cancel")}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}

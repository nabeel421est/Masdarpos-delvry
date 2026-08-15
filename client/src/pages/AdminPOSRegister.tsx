import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { trpc } from "@/lib/trpc";
import {
  Clock3,
  CreditCard,
  GripVertical,
  Home,
  LockKeyhole,
  LogOut,
  Minus,
  PackageSearch,
  Plus,
  ReceiptText,
  Search,
  ShoppingBag,
  Trash2,
  Truck,
  UserRound,
  UserPlus,
  UsersRound,
  WalletCards,
  Zap,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useLocation } from "wouter";

type StoreProduct = {
  id: number;
  name: string;
  nameEn: string | null;
  productCode: string | null;
  barcode: string | null;
  price: string;
  salePrice: string | null;
  saleEndsAt: Date | string | null;
  saleQuantity: number | null;
  saleSoldCount: number | null;
  unitLabel: string | null;
  imageUrl: string | null;
  stockQuantity: number | null;
  category?: string | null;
  categoryId?: number | null;
};

type CartItem = StoreProduct & { quantity: number };

type POSCustomer = {
  id: number;
  name: string;
  phone: string;
  city: string | null;
  area: string | null;
  hasDeferredAccount: boolean;
  deferredBalance: string;
};

type HeldInvoice = {
  id: number;
  createdAt: number;
  cart: CartItem[];
  paymentMethod: string;
  tendered: number;
  saleNote: string;
  customerId: string;
  customerSearch: string;
  discount: string;
  fulfillmentType: "instant" | "delivery";
  driverId: string;
};

const EMPTY_CUSTOMER_FORM = {
  name: "",
  phone: "",
  password: "",
  country: "BH",
  city: "",
  area: "",
  flat: "",
  building: "",
  road: "",
  block: "",
};

const QUICK_CASH = ["0", "5", "10", "50", "100", "200", "300", "400", "500", "1000"];
const PAYMENT_METHODS = [
  { id: "cash", ar: "نقد كاش", en: "Cash", icon: WalletCards },
  { id: "benefit", ar: "نفت Benefit", en: "Benefit", icon: CreditCard },
  { id: "atm", ar: "شبكة ATM", en: "ATM", icon: CreditCard },
  { id: "visa", ar: "فيزا كارد", en: "Visa Card", icon: CreditCard },
  { id: "mastercard", ar: "ماستر كارد", en: "Mastercard", icon: CreditCard },
  { id: "transfer", ar: "تحويل إلى بنك السلام", en: "Bank Transfer", icon: CreditCard },
  { id: "deferred", ar: "حساب آجل", en: "Deferred account", icon: WalletCards },
  { id: "gift", ar: "بطاقة هدية", en: "Gift Card", icon: CreditCard },
];

function money(value: number) {
  return value.toFixed(3);
}

function getLinePricing(item: Pick<StoreProduct, "price" | "salePrice" | "saleEndsAt" | "saleQuantity" | "saleSoldCount"> & { quantity: number }) {
  const baseUnitPrice = Number(item.price || 0);
  const saleUnitPrice = Number(item.salePrice ?? baseUnitPrice);
  const remainingSaleQuantity = item.saleQuantity == null ? null : Math.max(0, item.saleQuantity - Number(item.saleSoldCount ?? 0));
  const hasActiveOffer = Boolean(
    item.salePrice != null
      && saleUnitPrice < baseUnitPrice
      && (!item.saleEndsAt || new Date(item.saleEndsAt).getTime() > Date.now())
      && (remainingSaleQuantity == null || remainingSaleQuantity > 0),
  );
  const offerQuantity = hasActiveOffer ? (remainingSaleQuantity == null ? item.quantity : Math.min(item.quantity, remainingSaleQuantity)) : 0;
  const total = offerQuantity * saleUnitPrice + (item.quantity - offerQuantity) * baseUnitPrice;

  return {
    baseUnitPrice,
    hasActiveOffer,
    offerDiscount: item.quantity * baseUnitPrice - total,
    offerQuantity,
    total,
    unitPrice: item.quantity > 0 ? total / item.quantity : baseUnitPrice,
  };
}

export default function AdminPOSRegister() {
  const { admin, isAuthenticated, loading } = useAdminAuth();
  const { language, dir } = useLanguage();
  const [, navigate] = useLocation();
  const isArabic = language === "ar";
  const tr = (ar: string, en: string) => (isArabic ? ar : en);
  const routeTerminalId = new URLSearchParams(window.location.search).get("terminalId") ?? new URLSearchParams(window.location.search).get("terminal");
  const terminalId = Number(routeTerminalId);
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [tendered, setTendered] = useState(0);
  const [saleNote, setSaleNote] = useState("");
  const [discount, setDiscount] = useState("0");
  const [paymentPanelWidth, setPaymentPanelWidth] = useState(360);
  const [selectedCategoryId, setSelectedCategoryId] = useState("all");
  const [heldInvoices, setHeldInvoices] = useState<HeldInvoice[]>([]);
  const [draftsOpen, setDraftsOpen] = useState(false);
  const [customerSearch, setCustomerSearch] = useState("");
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [customerMenuOpen, setCustomerMenuOpen] = useState(false);
  const [productMenuOpen, setProductMenuOpen] = useState(false);
  const [newCustomerOpen, setNewCustomerOpen] = useState(false);
  const [newCustomer, setNewCustomer] = useState(EMPTY_CUSTOMER_FORM);
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [managerPin, setManagerPin] = useState("");
  const [fulfillmentType, setFulfillmentType] = useState<"instant" | "delivery">("instant");
  const [selectedDriverId, setSelectedDriverId] = useState("");
  const [deliveryTrackerOpen, setDeliveryTrackerOpen] = useState(false);
  const [endShiftDialogOpen, setEndShiftDialogOpen] = useState(false);
  const [closingBalance, setClosingBalance] = useState("");
  const [closingNote, setClosingNote] = useState("");
  const customerPickerRef = useRef<HTMLDivElement>(null);
  const productSearchRef = useRef<HTMLDivElement>(null);

  const registerQuery = trpc.pos.cashRegister.useQuery(
    { terminalId: Number.isFinite(terminalId) && terminalId > 0 ? terminalId : 0 },
    { enabled: isAuthenticated && Number.isFinite(terminalId) && terminalId > 0, refetchInterval: 30_000 },
  );
  const productsQuery = trpc.store.listAll.useQuery(undefined, { enabled: isAuthenticated });
  const categoriesQuery = trpc.store.listActiveCategories.useQuery(undefined, { enabled: isAuthenticated });
  const customersQuery = trpc.customers.list.useQuery(undefined, { enabled: isAuthenticated });
  const driversQuery = trpc.drivers.list.useQuery(undefined, { enabled: isAuthenticated });
  const deliveryOrdersQuery = trpc.pos.deliveryOrders.useQuery(
    { terminalId: Number.isFinite(terminalId) && terminalId > 0 ? terminalId : 0 },
    { enabled: isAuthenticated && Number.isFinite(terminalId) && terminalId > 0, refetchInterval: 15_000 },
  );
  const utils = trpc.useUtils();
  const products = (productsQuery.data ?? []) as StoreProduct[];
  const categories = categoriesQuery.data ?? [];
  const customers = (customersQuery.data ?? []) as POSCustomer[];
  const activeDrivers = (driversQuery.data ?? []).filter((driver) => driver.isActive);
  const deliveryOrders = deliveryOrdersQuery.data ?? [];
  const activeDeliveryCount = deliveryOrders.filter((order) => order.status === "accepted" || order.status === "in_delivery").length;
  const terminal = registerQuery.data?.terminal;
  const openShift = registerQuery.data?.openShift;

  useEffect(() => {
    if (!loading && !isAuthenticated) navigate("/admin");
  }, [isAuthenticated, loading, navigate]);

  useEffect(() => {
    const closeMenusOnExternalClick = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!customerPickerRef.current?.contains(target)) setCustomerMenuOpen(false);
      if (!productSearchRef.current?.contains(target)) setProductMenuOpen(false);
    };
    document.addEventListener("mousedown", closeMenusOnExternalClick);
    return () => document.removeEventListener("mousedown", closeMenusOnExternalClick);
  }, []);

  const categoryProducts = useMemo(() => {
    if (selectedCategoryId === "all") return products;
    const selectedCategory = categories.find((category) => String(category.id) === selectedCategoryId);
    return products.filter((product) => String(product.categoryId ?? "") === selectedCategoryId || (selectedCategory?.name && product.category === selectedCategory.name));
  }, [categories, products, selectedCategoryId]);

  const filteredProducts = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return categoryProducts;
    return categoryProducts
      .filter((product) =>
        [product.name, product.nameEn, product.productCode, product.barcode]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(needle)),
      );
  }, [categoryProducts, search]);

  const visibleProducts = useMemo(() => filteredProducts.slice(0, 8), [filteredProducts]);

  const visibleCustomers = useMemo(() => {
    const needle = customerSearch.trim().toLowerCase();
    if (!needle) return customers.slice(0, 8);
    return customers
      .filter((customer) => [customer.name, customer.phone, customer.city, customer.area].filter(Boolean).some((value) => String(value).toLowerCase().includes(needle)))
      .slice(0, 8);
  }, [customerSearch, customers]);

  const selectedCustomer = customers.find((customer) => String(customer.id) === selectedCustomerId) ?? null;

  const baseSubtotal = cart.reduce((sum, item) => sum + Number(item.price || 0) * item.quantity, 0);
  const subtotal = cart.reduce((sum, item) => sum + getLinePricing(item).total, 0);
  const offersDiscount = Math.max(0, baseSubtotal - subtotal);
  const appliedDiscount = Math.min(subtotal, Math.max(0, Number(discount) || 0));
  const totalDue = Math.max(0, subtotal - appliedDiscount);
  const change = Math.max(0, tendered - totalDue);
  const invoiceRows = useMemo(() => Array.from({ length: Math.max(15, cart.length) }, (_, index) => cart[index] ?? null), [cart]);

  useEffect(() => {
    setTendered(paymentMethod === "deferred" ? 0 : totalDue);
  }, [paymentMethod, totalDue]);

  const addProduct = (product: StoreProduct) => {
    setCart((current) => {
      const existing = current.find((item) => item.id === product.id);
      return existing
        ? current.map((item) => (item.id === product.id ? { ...item, quantity: item.quantity + 1 } : item))
        : [...current, { ...product, quantity: 1 }];
    });
    setSearch("");
    setProductMenuOpen(false);
  };

  const selectCustomer = (customer: POSCustomer) => {
    setSelectedCustomerId(String(customer.id));
    setCustomerSearch(customer.name);
    setCustomerMenuOpen(false);
  };

  const createCustomerMutation = trpc.customers.adminCreate.useMutation({
    onSuccess: (customer) => {
      toast.success(tr(`تمت إضافة العميل ${customer.name} واختياره للفاتورة.`, `${customer.name} was added and selected for the invoice.`));
      void utils.customers.list.invalidate();
      setSelectedCustomerId(String(customer.id));
      setCustomerSearch(customer.name);
      setCustomerMenuOpen(false);
      setNewCustomerOpen(false);
      setNewCustomer(EMPTY_CUSTOMER_FORM);
    },
    onError: (error) => toast.error(error.message),
  });

  const submitNewCustomer = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    createCustomerMutation.mutate({
      ...newCustomer,
      locationLat: 0,
      locationLng: 0,
    });
  };

  const setQuantity = (id: number, delta: number) => {
    setCart((current) =>
      current.map((item) => (item.id === id ? { ...item, quantity: Math.max(1, item.quantity + delta) } : item)),
    );
  };

  const removeItem = (id: number) => setCart((current) => current.filter((item) => item.id !== id));

  const selectPaymentMethod = (methodId: string) => {
    if (methodId === "deferred" && !selectedCustomer?.hasDeferredAccount) {
      toast.error(
        tr(
          "لا يمكن اختيار الدفع الآجل إلا بعد اختيار عميل مفعّل له حساب آجل.",
          "Deferred payment requires selecting a customer with an enabled deferred account.",
        ),
      );
      return;
    }
    setPaymentMethod(methodId);
    setTendered(methodId === "deferred" ? 0 : totalDue);
  };

  const clearInvoice = () => {
    setCart([]);
    setTendered(0);
    setSaleNote("");
    setSelectedCustomerId("");
    setCustomerSearch("");
    setDiscount("0");
    setPaymentMethod("cash");
    setFulfillmentType("instant");
    setSelectedDriverId("");
  };

  const verifyCancellationMutation = trpc.pos.verifyAdminPin.useMutation({
    onSuccess: () => {
      clearInvoice();
      setManagerPin("");
      setCancelDialogOpen(false);
      toast.success(tr("تم إلغاء الفاتورة الحالية.", "The current invoice has been cancelled."));
    },
    onError: (error) => toast.error(error.message),
  });

  const closeCashRegisterMutation = trpc.pos.closeCashRegister.useMutation({
    onSuccess: async () => {
      await Promise.all([
        utils.pos.cashRegister.invalidate({ terminalId }),
        utils.pos.deliveryOrders.invalidate({ terminalId }),
        utils.pos.overdueCashShifts.invalidate(),
        utils.pos.terminalStatusBoard.invalidate(),
        utils.pos.pendingShiftReviews.invalidate(),
      ]);
      setEndShiftDialogOpen(false);
      setClosingBalance("");
      setClosingNote("");
      toast.success(tr("تم إنهاء الوردية وتوثيق الرصيد الختامي.", "The shift was closed and its final balance recorded."));
      navigate("/point-of-sale/terminals");
    },
    onError: (error) => toast.error(error.message || tr("تعذر إنهاء الوردية.", "Unable to close the shift.")),
  });

  const requestInvoiceCancellation = () => {
    const hasInvoiceData = cart.length > 0 || Boolean(selectedCustomerId || saleNote || Number(discount));
    if (!hasInvoiceData) {
      clearInvoice();
      return;
    }
    setManagerPin("");
    setCancelDialogOpen(true);
  };

  const confirmInvoiceCancellation = () => {
    if (!managerPin.trim()) {
      toast.error(tr("أدخل الرقم السري للمتابعة.", "Enter the password to continue."));
      return;
    }
    verifyCancellationMutation.mutate({ pin: managerPin });
  };

  const requestShiftClose = () => {
    setClosingBalance("");
    setClosingNote("");
    setEndShiftDialogOpen(true);
  };

  const confirmShiftClose = () => {
    if (!closingBalance.trim()) {
      toast.error(tr("أدخل الرصيد النقدي الفعلي عند الإغلاق.", "Enter the actual cash balance at closing."));
      return;
    }
    closeCashRegisterMutation.mutate({ terminalId, closingBalance, closingNote: closingNote.trim() || undefined });
  };

  const completeSaleMutation = trpc.pos.completeSale.useMutation({
    onSuccess: (result) => {
      const completionText = result.deferredAmount > 0
        ? tr(`تمت إضافة ${money(result.deferredAmount)} د.ب إلى حساب العميل الآجل.`, `${money(result.deferredAmount)} BHD was added to the customer's deferred account.`)
        : result.orderNumber
          ? tr(`تم إتمام البيع وإسناد طلب التوصيل رقم ${result.orderNumber} للمندوب.`, `Sale completed and delivery order ${result.orderNumber} was assigned.`)
          : tr("تم إتمام البيع بنجاح.", "Sale completed successfully.");
      toast.success(completionText);
      void utils.customers.list.invalidate();
      void utils.pos.cashRegister.invalidate({ terminalId });
      void utils.pos.deliveryOrders.invalidate({ terminalId });
      clearInvoice();
    },
    onError: (error) => toast.error(error.message),
  });

  const completeSale = () => {
    if (!cart.length) {
      toast.error(tr("أضف صنفاً واحداً على الأقل قبل تنفيذ البيع.", "Add at least one item before completing the sale."));
      return;
    }
    if (paymentMethod === "deferred" && !selectedCustomer?.hasDeferredAccount) {
      toast.error(
        tr(
          "الدفع الآجل متاح فقط لعميل لديه حساب آجل مفعّل.",
          "Deferred payment is available only for a customer with an enabled deferred account.",
        ),
      );
      return;
    }
    if (fulfillmentType === "delivery" && !selectedCustomer) {
      toast.error(tr("اختر العميل أولاً قبل إنشاء طلب التوصيل.", "Select the customer before creating a delivery order."));
      return;
    }
    if (fulfillmentType === "delivery" && !selectedDriverId) {
      toast.error(tr("اختر مندوب توصيل للطلب.", "Select a delivery driver for the order."));
      return;
    }
    if (paymentMethod !== "deferred" && tendered < totalDue) {
      toast.error(tr("أدخل مبلغاً مدفوعاً يغطي إجمالي الفاتورة.", "Enter a tendered amount that covers the invoice total."));
      return;
    }
    completeSaleMutation.mutate({
      terminalId,
      customerId: selectedCustomer ? Number(selectedCustomerId) : undefined,
      fulfillmentType,
      driverId: fulfillmentType === "delivery" ? Number(selectedDriverId) : undefined,
      paymentMethod: paymentMethod as "cash" | "benefit" | "atm" | "visa" | "mastercard" | "transfer" | "gift" | "deferred",
      paidAmount: paymentMethod === "deferred" ? 0 : paymentMethod === "cash" ? tendered : totalDue,
      discount: appliedDiscount,
      notes: saleNote || undefined,
      items: cart.map((item) => ({ productId: item.id, quantity: item.quantity })),
    });
  };

  const holdCurrentInvoice = () => {
    if (!cart.length) {
      toast.error(tr("أضف صنفاً واحداً على الأقل قبل حفظ المسودة.", "Add at least one item before holding a draft."));
      return;
    }
    const invoice: HeldInvoice = {
      id: Date.now(),
      createdAt: Date.now(),
      cart,
      paymentMethod,
      tendered,
      saleNote,
      customerId: selectedCustomerId,
      customerSearch,
      discount,
      fulfillmentType,
      driverId: selectedDriverId,
    };
    setHeldInvoices((current) => [invoice, ...current]);
    clearInvoice();
    setDraftsOpen(true);
    toast.success(tr("تم حفظ الفاتورة كمسودة قابلة للاستعادة.", "Invoice saved as a restorable draft."));
  };

  const restoreHeldInvoice = (invoice: HeldInvoice) => {
    setCart(invoice.cart);
    setPaymentMethod(invoice.paymentMethod);
    setTendered(invoice.tendered);
    setSaleNote(invoice.saleNote);
    setSelectedCustomerId(invoice.customerId);
    setCustomerSearch(invoice.customerSearch);
    setDiscount(invoice.discount);
    setFulfillmentType(invoice.fulfillmentType ?? "instant");
    setSelectedDriverId(invoice.driverId ?? "");
    setHeldInvoices((current) => current.filter((entry) => entry.id !== invoice.id));
    setDraftsOpen(false);
    toast.success(tr("تمت استعادة المسودة إلى الفاتورة الحالية.", "Draft restored to the current invoice."));
  };

  const removeHeldInvoice = (id: number) => {
    setHeldInvoices((current) => current.filter((invoice) => invoice.id !== id));
    toast.success(tr("تم حذف المسودة.", "Draft deleted."));
  };

  const startPanelResize = (event: React.PointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = paymentPanelWidth;
    const handleMove = (moveEvent: PointerEvent) => setPaymentPanelWidth(Math.max(290, Math.min(520, startWidth - (moveEvent.clientX - startX))));
    const handleEnd = () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleEnd);
    };
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleEnd);
  };

  if (loading || registerQuery.isLoading) return <div className="min-h-screen bg-[#e5e7e8]" />;

  if (!terminal || !openShift) {
    return (
      <main dir={dir} className="flex min-h-screen items-center justify-center bg-[#eef3f6] p-5">
        <section className="w-full max-w-md rounded-sm border border-[#b7c9d4] bg-white p-8 text-center shadow-xl">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-sm bg-[#e3f0f8] text-[#2f8ac0]">
            <LockKeyhole className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-bold text-slate-800">{tr("لا توجد وردية مفتوحة للمحطة", "No open shift for this terminal")}</h1>
          <p className="mt-2 text-sm text-slate-500">
            {tr("افتح سجل المحطة أولاً للانتقال إلى واجهة البيع.", "Open the terminal register before entering the sales screen.")}
          </p>
          <Button onClick={() => navigate("/point-of-sale/terminals")} className="mt-6 rounded-sm bg-[#3a91c7] hover:bg-[#287eae]">
            {tr("العودة إلى المحطات", "Back to terminals")}
          </Button>
        </section>
      </main>
    );
  }

  return (
    <main dir={dir} className="min-h-screen overflow-x-auto bg-[#e6e7e7] font-sans text-[#4c5960]">
      <div className="min-w-[1280px]">
        <header dir="ltr" className="flex h-9 items-center border-y border-[#6b8592] bg-[#cfd3d3] text-[10px] font-semibold text-[#34434a]">
          <button
            type="button"
            onClick={() => navigate("/point-of-sale/terminals")}
            className="flex h-full items-center justify-center gap-1 border-r border-[#6b8592] bg-[#186a9f] px-3 text-[11px] font-bold text-white transition hover:bg-[#0e5888]"
            aria-label={tr("الرئيسية", "Home")}
          >
            <Home className="h-3.5 w-3.5" />
            <span>{tr("الرئيسية", "Home")}</span>
          </button>
          <div dir={dir} className="flex flex-1 items-center justify-center gap-3">
            <span className="font-bold">{isArabic ? terminal.name : terminal.nameEn || terminal.name}</span>
            <span className="text-[#6c7d84]">{terminal.code} · {tr("وردية مفتوحة", "Open shift")}</span>
          </div>
          <div dir={dir} className="flex h-full items-center gap-2 border-s border-[#aabcc5] px-2.5">
            <div className="flex items-center gap-1.5 text-[#34434a]" title={tr("المستخدم الحالي", "Current user")}>
              <UserRound className="h-3.5 w-3.5 text-[#1e6c9c]" />
              <span className="max-w-28 truncate font-bold">{admin?.name || admin?.username || tr("مستخدم", "User")}</span>
            </div>
            <button type="button" onClick={requestShiftClose} className="flex h-6 items-center gap-1 border border-[#b9556e] bg-[#d95c81] px-2 text-[10px] font-bold text-white transition hover:bg-[#bd3e63]" aria-label={tr("إنهاء الوردية", "End shift")}>
              <LogOut className="h-3.5 w-3.5" />
              <span>{tr("إنهاء الوردية", "End shift")}</span>
            </button>
          </div>
        </header>

        <div dir="ltr" className="grid gap-px bg-[#aebfc8] shadow-[0_1px_2px_rgba(0,0,0,0.18)]" style={{ gridTemplateColumns: `minmax(0,1fr) 84px ${paymentPanelWidth}px 176px` }}>
          <section dir={dir} className="flex min-h-[728px] min-w-0 flex-col bg-white">
            <div className="border-b border-[#b9cbd3] bg-white">
              <div ref={customerPickerRef} dir={dir} className="relative ms-auto flex h-7 w-full max-w-[760px] items-stretch border-b border-s border-[#c6d0d4] bg-white shadow-inner">
                <span className="flex shrink-0 items-center border-e border-[#c6d0d4] bg-[#e8e8e8] px-3 text-xs font-bold text-[#36434a]">{tr("اسم العميل", "Customer")}</span>
                <div className="relative min-w-0 flex-1">
                  <Input value={customerSearch} onChange={(event) => { setCustomerSearch(event.target.value); setSelectedCustomerId(""); setCustomerMenuOpen(true); }} onFocus={() => setCustomerMenuOpen(true)} placeholder={tr("اختر أو ابحث عن عميل", "Select or search a customer")} className="h-full rounded-none border-0 bg-white px-2 text-right text-xs shadow-none focus-visible:ring-0" aria-label={tr("اختيار اسم العميل", "Select customer name")} />
                  {customerMenuOpen && (
                    <div className="absolute inset-x-0 top-[calc(100%+2px)] z-50 max-h-64 overflow-y-auto border border-[#94b5c7] bg-white text-right shadow-xl">
                      <div className="sticky top-0 grid grid-cols-[minmax(0,1fr)_116px_118px] border-b border-[#d7e1e5] bg-[#e7f1f6] px-3 py-1.5 text-[10px] font-bold text-[#527181]">
                        <span>{tr("اسم العميل", "Customer")}</span><span className="text-center">{tr("الهاتف", "Phone")}</span><span className="text-center">{tr("رصيد الآجل", "Deferred balance")}</span>
                      </div>
                      {visibleCustomers.length ? visibleCustomers.map((customer) => (
                        <button key={customer.id} type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => selectCustomer(customer)} className="grid w-full grid-cols-[minmax(0,1fr)_116px_118px] items-center border-b border-[#edf1f2] px-3 py-2 text-xs transition hover:bg-[#e6f3fa]">
                          <span className="truncate text-right font-semibold text-[#34444c]">{customer.name}</span>
                          <span dir="ltr" className="text-center text-[10px] text-[#718188]">{customer.phone}</span>
                          <span dir="ltr" className={`text-center text-[10px] font-bold ${customer.hasDeferredAccount ? "text-[#207e56]" : "text-[#a2adb2]"}`}>{customer.hasDeferredAccount ? money(Number(customer.deferredBalance || 0)) : "—"}</span>
                        </button>
                      )) : <p className="px-3 py-3 text-xs text-[#819097]">{tr("لا توجد نتائج مطابقة", "No matching customers")}</p>}
                    </div>
                  )}
                </div>
                <button type="button" onClick={() => { setCustomerMenuOpen(false); setNewCustomerOpen(true); }} className="flex w-8 shrink-0 items-center justify-center bg-[#2a8bc5] text-white transition hover:bg-[#1775ad]" aria-label={tr("إضافة عميل جديد", "Add new customer")}><UserPlus className="h-4 w-4" /></button>
              </div>
              <div className="flex h-9 items-center px-2">
              <button
                type="button"
                onClick={() => setSearch("")}
                className="flex h-7 w-7 shrink-0 items-center justify-center bg-[#2a8bc5] text-white transition hover:bg-[#1775ad]"
                aria-label={tr("مسح البحث", "Clear search")}
              >
                <Plus className="h-4 w-4" />
              </button>
              <div ref={productSearchRef} className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6d9ebb]" />
                <Input
                  value={search}
                  onChange={(event) => { setSearch(event.target.value); setProductMenuOpen(true); }}
                  onFocus={() => setProductMenuOpen(true)}
                  placeholder={tr("كود الصنف / اسم المنتج", "Item code / product name")}
                  className="h-8 border-0 bg-transparent pe-8 text-right text-xs shadow-none placeholder:text-[#a0adb3] focus-visible:ring-0"
                />
                {productMenuOpen && search.trim() && (
                  <div className="absolute inset-x-0 top-[calc(100%+3px)] z-40 overflow-hidden border border-[#94b5c7] bg-white shadow-xl">
                    <div dir={dir} className="grid grid-cols-[80px_minmax(0,1fr)_74px_130px] bg-[#e7f1f6] px-3 py-1.5 text-[10px] font-bold text-[#527181]">
                      <span className="text-center">{tr("المخزون", "Stock")}</span><span className="text-right">{tr("اسم الصنف", "Item name")}</span><span className="text-center">{tr("الوحدة", "Unit")}</span><span className="text-left">{tr("الباركود", "Barcode")}</span>
                    </div>
                    {visibleProducts.length ? visibleProducts.map((product) => (
                      <button key={product.id} type="button" onClick={() => addProduct(product)} className="grid w-full grid-cols-[80px_minmax(0,1fr)_74px_130px] items-center border-t border-[#e4ecef] px-3 py-2 text-[11px] transition hover:bg-[#e4f3fb]">
                        <span dir="ltr" className="text-center font-bold text-[#2c83b7]">{product.stockQuantity ?? 0}</span>
                        <span dir={dir} className="truncate text-right font-semibold text-[#35454d]">{isArabic ? product.name : product.nameEn || product.name}</span>
                        <span dir={dir} className="text-center font-semibold text-[#52666f]">{product.unitLabel || tr("قطعة", "Piece")}</span>
                        <span dir="ltr" className="text-left font-mono text-[#647982]">{product.barcode || product.productCode || "—"}</span>
                      </button>
                    )) : <p className="px-3 py-3 text-center text-xs text-[#7c8d94]">{tr("لا توجد أصناف مطابقة", "No matching items")}</p>}
                  </div>
                )}
              </div>
              </div>
            </div>

            <div dir="ltr" className="grid grid-cols-[118px_82px_98px_98px_minmax(0,1fr)] bg-[#2f89c2] text-center text-[11px] font-bold text-white">
              <span className="border-r border-white/20 py-1.5">{tr("المجموع", "Total")}</span>
              <span className="border-r border-white/20 py-1.5">{tr("وحدة الصنف", "Item unit")}</span>
              <span className="border-r border-white/20 py-1.5">{tr("السعر", "Price")}</span>
              <span className="border-r border-white/20 py-1.5">{tr("الكمية", "Qty")}</span>
              <span className="py-1.5">{tr("المنتج", "Product")}</span>
            </div>

            <div dir="ltr" className="flex-1 overflow-hidden border-b border-[#c8d4d9]">
              {invoiceRows.map((item, index) => (
                <div
                  key={item ? item.id : `empty-${index}`}
                  className={`grid h-[35px] grid-cols-[118px_82px_98px_98px_minmax(0,1fr)] items-center border-b border-[#d8dddf] text-[11px] ${index % 2 ? "bg-[#e8e8e8]" : "bg-[#fafafa]"}`}
                >
                  {item ? (
                    <>
                      <span className="border-r border-[#d8dddf] text-center font-semibold" dir="ltr">{money(getLinePricing(item).total)}</span>
                      <span className="border-r border-[#d8dddf] text-center" dir={dir}>{item.unitLabel || tr("قطعة", "Piece")}</span>
                      <span className="border-r border-[#d8dddf] text-center" dir="ltr">
                        {getLinePricing(item).hasActiveOffer && <span className="me-1 text-[9px] font-bold text-[#d65a79] line-through">{money(getLinePricing(item).baseUnitPrice)}</span>}
                        <span className={getLinePricing(item).hasActiveOffer ? "font-bold text-[#d65a79]" : ""}>{money(getLinePricing(item).unitPrice)}</span>
                      </span>
                      <div className="flex h-full items-center justify-center gap-1 border-r border-[#d8dddf]" dir="ltr">
                        <button type="button" onClick={() => setQuantity(item.id, -1)} className="grid h-5 w-5 place-items-center text-[#2e89c2] hover:bg-[#d8edf9]" aria-label={tr("إنقاص الكمية", "Decrease quantity")}><Minus className="h-3 w-3" /></button>
                        <span className="w-5 text-center">{item.quantity}</span>
                        <button type="button" onClick={() => setQuantity(item.id, 1)} className="grid h-5 w-5 place-items-center text-[#2e89c2] hover:bg-[#d8edf9]" aria-label={tr("زيادة الكمية", "Increase quantity")}><Plus className="h-3 w-3" /></button>
                      </div>
                      <div dir={dir} className="flex min-w-0 items-center gap-2 px-3 text-right">
                        <button type="button" onClick={() => removeItem(item.id)} className="text-[#df5d87] hover:text-[#bf3d68]" aria-label={tr("حذف الصنف", "Remove item")}><Trash2 className="h-3.5 w-3.5" /></button>
                        <span className="truncate font-semibold">{isArabic ? item.name : item.nameEn || item.name}</span>
                        {getLinePricing(item).hasActiveOffer && <span className="shrink-0 rounded-sm bg-[#fce4eb] px-1 py-0.5 text-[8px] font-bold text-[#c5486b]">{tr("عرض", "Offer")}</span>}
                      </div>
                    </>
                  ) : (
                    <>
                      <span className="border-r border-[#d8dddf]" /><span className="border-r border-[#d8dddf]" /><span className="border-r border-[#d8dddf]" /><span className="border-r border-[#d8dddf]" /><span />
                    </>
                  )}
                </div>
              ))}
            </div>

            <div dir="ltr" className="grid grid-cols-4 border-b border-[#b5c9d2] bg-white text-center text-[10px]">
              <div dir={dir} className="border-r border-[#dde4e7] py-2"><p>{tr("رسوم توصيل", "Delivery fee")}</p><b dir="ltr">0.000</b></div>
              <div dir={dir} className="border-r border-[#dde4e7] py-2"><p>{tr("النظام الضريبي", "Tax")}</p><b dir="ltr">0.000</b></div>
              <label dir={dir} className="border-r border-[#dde4e7] py-1"><p>{tr("الخصم", "Discount")}</p><Input value={discount} onChange={(event) => setDiscount(event.target.value)} inputMode="decimal" className="mx-auto h-5 w-20 rounded-none border-0 bg-transparent p-0 text-center text-[11px] font-bold shadow-none focus-visible:ring-0" aria-label={tr("خصم الفاتورة", "Invoice discount")} /></label>
              <div dir={dir} className="py-2"><p>{tr("خصم العروض", "Offer discount")}</p><b dir="ltr" className={offersDiscount > 0 ? "text-[#c5486b]" : ""}>{money(offersDiscount)}</b></div>
            </div>
            <div dir={dir} className="flex h-11 items-center justify-center bg-white text-center">
              <div>
                <p className="text-[11px] font-bold text-[#263941]">{tr("الإجمالي", "Total")}</p>
                <p dir="ltr" className="text-[27px] font-bold leading-7 text-[#246e9d]">{money(totalDue)}</p>
              </div>
            </div>
            <div dir="ltr" className="grid grid-cols-[1fr_1.7fr] gap-1 bg-[#dce7eb] p-1">
              <button type="button" onClick={requestInvoiceCancellation} className="h-7 bg-[#e15883] text-[11px] font-bold text-white transition hover:bg-[#c9436e]">{tr("إلغاء F4", "Cancel F4")}</button>
              <button type="button" onClick={holdCurrentInvoice} className="h-7 bg-[#2d8dc8] text-[11px] font-bold text-white transition hover:bg-[#1d77b1]">{tr("وقف التنفيذ F7", "Hold F7")}</button>
            </div>
          </section>

          <aside dir={dir} className="min-h-[728px] bg-white pt-1 text-center">
            <div className="bg-[#6e9eb9] py-1 text-[10px] font-semibold text-white">{tr("النقد السريع", "Quick cash")}</div>
            {QUICK_CASH.map((amount) => (
              <button key={amount} type="button" onClick={() => setTendered(Number(amount))} className="block w-full border-b border-white bg-[#79adcf] py-1.5 text-[11px] text-white transition hover:bg-[#3e89bb]" dir="ltr">{amount}</button>
            ))}
            <button type="button" onClick={() => setTendered(0)} className="mt-8 w-[calc(100%-10px)] bg-[#df5d87] py-1 text-[10px] font-semibold text-white transition hover:bg-[#c54670]">{tr("مسح", "Clear")}</button>
          </aside>

          <section dir={dir} className="relative min-h-[728px] bg-white px-3 pt-4">
            <button type="button" onPointerDown={startPanelResize} className="absolute inset-y-0 -start-1.5 z-20 flex w-3 cursor-col-resize items-center justify-center text-[#70a5c5] hover:bg-[#e5f3fa]" aria-label={tr("اسحب لتكبير أو تصغير لوحة الدفع", "Drag to resize payment panel")} title={tr("اسحب يميناً للتصغير ويساراً للتكبير", "Drag right to shrink and left to expand")}><GripVertical className="h-4 w-4" /></button>
            <div className="mb-3 overflow-hidden border border-[#b9cdda] bg-[#f6fbfe]">
              <div className="flex items-center justify-between border-b border-[#d3e1e7] bg-[#e3f1f7] px-2 py-1.5 text-[10px] font-bold text-[#35667f]">
                <span>{tr("تنفيذ الطلب", "Order fulfillment")}</span>
                <span className="text-[#6b8490]">{fulfillmentType === "instant" ? tr("فورية", "Instant") : tr("توصيل طلبات", "Delivery")}</span>
              </div>
              <div className="grid grid-cols-2 gap-1 p-1.5">
                <button type="button" onClick={() => { setFulfillmentType("instant"); setSelectedDriverId(""); }} className={`flex h-9 items-center justify-center gap-1 rounded-sm text-[10px] font-bold transition ${fulfillmentType === "instant" ? "bg-[#2f8fc6] text-white shadow-sm" : "bg-white text-[#51626a] hover:bg-[#e7f3f8]"}`}><Zap className="h-3.5 w-3.5" />{tr("فورية", "Instant")}</button>
                <div className="relative">
                  <button type="button" onClick={() => setFulfillmentType("delivery")} className={`flex h-9 w-full items-center justify-center gap-1 rounded-sm text-[10px] font-bold transition ${fulfillmentType === "delivery" ? "bg-[#2f8fc6] text-white shadow-sm" : "bg-white text-[#51626a] hover:bg-[#e7f3f8]"}`}><Truck className="h-3.5 w-3.5" />{tr("توصيل طلبات", "Delivery")}</button>
                  <button type="button" onClick={(event) => { event.stopPropagation(); setDeliveryTrackerOpen(true); }} className="absolute -end-1.5 -top-1.5 grid h-4.5 min-w-4.5 place-items-center rounded-full border border-white bg-[#df5d87] px-1 text-[9px] font-black leading-none text-white shadow-sm hover:bg-[#c9436e]" aria-label={tr(`عرض ${activeDeliveryCount} طلبات توصيل نشطة`, `Show ${activeDeliveryCount} active delivery orders`)}>{activeDeliveryCount}</button>
                </div>
              </div>
              {fulfillmentType === "delivery" && (
                <div className="border-t border-[#d3e1e7] p-1.5">
                  <label htmlFor="pos-delivery-driver" className="mb-1 block text-[10px] font-semibold text-[#5c727d]">{tr("مندوب التوصيل", "Delivery driver")}</label>
                  <select id="pos-delivery-driver" value={selectedDriverId} onChange={(event) => setSelectedDriverId(event.target.value)} className="h-8 w-full border border-[#bfd0d8] bg-white px-2 text-xs text-[#3e515a] outline-none focus:border-[#2f8fc6]">
                    <option value="">{tr("اختر مندوباً", "Select a driver")}</option>
                    {activeDrivers.map((driver) => <option key={driver.id} value={String(driver.id)}>{driver.name} · {driver.phone}</option>)}
                  </select>
                  {!activeDrivers.length && <p className="mt-1 text-[10px] text-[#bd5268]">{tr("لا يوجد مندوبون مفعّلون حالياً.", "No active drivers are available.")}</p>}
                </div>
              )}
            </div>

            <div dir="ltr" className="grid h-11 grid-cols-[54px_1fr_54px] overflow-hidden border border-[#d2d7d8] text-center">
              <button type="button" onClick={() => setTendered(tendered + 1)} className="bg-[#e8e8e8] text-xl text-[#4e5960] transition hover:bg-[#d9eef8]">+</button>
              <div className="bg-white py-1 text-2xl font-bold text-[#4c5459]" dir="ltr">{money(paymentMethod === "deferred" ? 0 : tendered)}</div>
              <button type="button" onClick={() => setTendered(Math.max(0, tendered - 1))} className="bg-[#e8e8e8] text-xl text-[#4e5960] transition hover:bg-[#d9eef8]">−</button>
            </div>

            <div className="mb-1 mt-3 flex items-center gap-1 px-1 text-[10px] font-bold text-[#4f6b78]"><WalletCards className="h-3.5 w-3.5 text-[#2f8fc6]" />{tr("طرق الدفع", "Payment methods")}</div>
            <div className="mx-auto mt-3 grid max-w-[245px] grid-cols-2 gap-1">
              {PAYMENT_METHODS.map((method) => {
                const Icon = method.icon;
                const active = paymentMethod === method.id;
                return (
                  <button
                    key={method.id}
                    type="button"
                    onClick={() => selectPaymentMethod(method.id)}
                    className={`flex h-8 items-center justify-center gap-1 rounded-md px-1 text-[10px] font-medium transition ${active ? "bg-[#2f8fc6] text-white shadow-sm" : "bg-[#f8f8f8] text-[#4d565b] hover:bg-[#e5f1f7]"}`}
                  >
                    <Icon className="h-3 w-3" />
                    {isArabic ? method.ar : method.en}
                  </button>
                );
              })}
            </div>

            <div className="mt-10 flex items-center justify-between text-[10px] text-[#7c8589]">
              <button type="button" onClick={() => setDraftsOpen(true)} className="relative grid h-7 w-7 place-items-center rounded-sm border border-[#b8d2e1] bg-[#edf7fc] text-[#2f8fc6] transition hover:bg-[#dceff9]" title={tr(`مسودات الفواتير (${heldInvoices.length})`, `Invoice drafts (${heldInvoices.length})`)} aria-label={tr(`مسودات الفواتير (${heldInvoices.length})`, `Invoice drafts (${heldInvoices.length})`)}>
                <ReceiptText className="h-4 w-4" />
                {heldInvoices.length > 0 && <span className="absolute -end-1.5 -top-1.5 grid min-h-4 min-w-4 place-items-center rounded-full bg-[#d95c81] px-1 text-[8px] font-black text-white">{heldInvoices.length}</span>}
              </button>
              <label className="flex items-center gap-1"><input type="checkbox" checked={paymentMethod === "deferred"} onChange={(event) => selectPaymentMethod(event.target.checked ? "deferred" : "cash")} className="h-3.5 w-3.5 accent-[#2f8fc6]" />{tr("آجل", "Credit")}</label>
            </div>

            <div className="mt-2 border border-[#cfd8dc] text-[11px]">
              <div className="grid grid-cols-[1fr_132px] border-b border-[#d7dfe2]"><span className="bg-[#f8fbfc] p-2 text-[#718085]">{tr("الأصناف", "Items")}</span><b dir="ltr" className="border-s border-[#d7dfe2] p-2 text-center font-medium">{cart.length} ({money(totalDue)})</b></div>
              <div className="grid grid-cols-[1fr_132px] border-b border-[#d7dfe2]"><span className="bg-[#f8fbfc] p-2 text-[#718085]">{tr("خصم العروض", "Offer discount")}</span><b dir="ltr" className="border-s border-[#d7dfe2] p-2 text-center font-medium text-[#c5486b]">{money(offersDiscount)}</b></div>
              <div className="grid grid-cols-[1fr_132px] border-b border-[#d7dfe2]"><span className="bg-[#f8fbfc] p-2 text-[#718085]">{tr("خصم الفاتورة", "Invoice discount")}</span><b dir="ltr" className="border-s border-[#d7dfe2] p-2 text-center font-medium">{money(appliedDiscount)}</b></div>
              <div className="grid grid-cols-[1fr_132px] border-b border-[#d7dfe2]"><span className="bg-[#f8fbfc] p-2 text-[#718085]">{tr("إجمالي المستحق", "Amount due")}</span><b dir="ltr" className="border-s border-[#d7dfe2] p-2 text-center font-medium">{money(totalDue)}</b></div>
              <div className="grid grid-cols-[1fr_132px] border-b border-[#d7dfe2]"><span className="bg-[#f8fbfc] p-2 text-[#718085]">{paymentMethod === "deferred" ? tr("المبلغ المضاف للآجل", "Added to deferred") : tr("إجمالي الدفع", "Payment total")}</span><b dir="ltr" className="border-s border-[#d7dfe2] p-2 text-center font-medium">{money(paymentMethod === "deferred" ? totalDue : tendered)}</b></div>
              <div className="grid grid-cols-[1fr_132px]"><span className="bg-[#f8fbfc] p-2 text-sm font-bold text-[#546066]">{paymentMethod === "cash" ? tr("الباقي للعميل", "Customer change") : tr("الباقي", "Change")}</span><b dir="ltr" className="border-s border-[#d7dfe2] p-2 text-center text-base">{money(paymentMethod === "cash" ? change : 0)}</b></div>
            </div>

            <label className="mt-4 block text-[10px] text-[#818c90]" htmlFor="pos-sale-note">{tr("ملاحظة البيع", "Sale note")}</label>
            <textarea id="pos-sale-note" value={saleNote} onChange={(event) => setSaleNote(event.target.value)} className="mt-1 h-[74px] w-full resize-none border border-[#e0e4e5] bg-[#fafafa] p-2 text-xs outline-none focus:border-[#2f8fc6]" />
            <div className="absolute inset-x-3 bottom-2">
              <button type="button" disabled={completeSaleMutation.isPending} onClick={completeSale} className="h-14 w-full bg-[#72a8cd] text-sm font-semibold text-white transition hover:bg-[#4d92c2] disabled:cursor-wait disabled:opacity-70">{completeSaleMutation.isPending ? tr("جارٍ إتمام البيع…", "Completing sale…") : paymentMethod === "deferred" ? tr("إضافة إلى الحساب الآجل", "Add to deferred account") : tr("دفع Shift", "Pay Shift")}</button>
            </div>
          </section>

          <aside dir={dir} className="flex min-h-[728px] min-h-0 flex-col overflow-hidden bg-[#f9faf9]">
            <div className="bg-[#2f89c2] px-2 py-2 text-center text-[11px] font-bold text-white">{tr(`الأصناف (${filteredProducts.length})`, `Items (${filteredProducts.length})`)}</div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
              <div className="space-y-2">
              {filteredProducts.length ? filteredProducts.map((product) => (
                <button key={product.id} type="button" onClick={() => addProduct(product)} className="block w-full overflow-hidden border border-[#bdcbd2] bg-white text-right shadow-sm transition hover:border-[#2f89c2] hover:shadow-md">
                  <div className="h-20 bg-[#eef1f1]">
                    {product.imageUrl ? <img src={product.imageUrl} alt="" className="h-full w-full object-contain" /> : <div className="flex h-full items-center justify-center text-[#aebabe]"><ShoppingBag className="h-8 w-8" /></div>}
                  </div>
                  <div dir="ltr" className="flex items-center justify-between bg-[#2f89c2] px-1 py-0.5 text-[11px] font-bold text-white">
                    <span>{money(getLinePricing({ ...product, quantity: 1 }).unitPrice)}</span>
                    {getLinePricing({ ...product, quantity: 1 }).hasActiveOffer && <span className="rounded-sm bg-white/20 px-1 text-[8px]">{tr("عرض", "Offer")}</span>}
                  </div>
                  {getLinePricing({ ...product, quantity: 1 }).hasActiveOffer && <div dir="ltr" className="bg-[#fdf0f4] px-1 py-0.5 text-left text-[9px] font-semibold text-[#c5486b] line-through">{money(getLinePricing({ ...product, quantity: 1 }).baseUnitPrice)}</div>}
                  <p className="min-h-8 p-1 text-center text-[10px] leading-3 text-[#48555b]">{isArabic ? product.name : product.nameEn || product.name}</p>
                </button>
              )) : <div className="p-4 text-center text-xs text-[#94a1a6]"><PackageSearch className="mx-auto mb-2 h-7 w-7" />{tr("لا توجد أصناف مطابقة", "No matching items")}</div>}
              </div>
            </div>
            <div className="border-t border-[#bdcbd2] bg-white px-1 py-2">
              <div className="mb-1 flex items-center justify-center gap-1 text-[10px] font-semibold text-[#3c6f8e]"><ReceiptText className="h-3.5 w-3.5" />{tr("فئات الأصناف", "Item categories")}</div>
              <div className="flex gap-1 overflow-x-auto pb-1">
                <button type="button" onClick={() => setSelectedCategoryId("all")} className={`shrink-0 border px-2 py-1 text-[10px] transition ${selectedCategoryId === "all" ? "border-[#2f89c2] bg-[#2f89c2] text-white" : "border-[#c5d2d8] bg-white text-[#53666f] hover:bg-[#e7f3f8]"}`}>{tr("الكل", "All")}</button>
                {categories.map((category) => <button key={category.id} type="button" onClick={() => setSelectedCategoryId(String(category.id))} className={`shrink-0 border px-2 py-1 text-[10px] transition ${selectedCategoryId === String(category.id) ? "border-[#2f89c2] bg-[#2f89c2] text-white" : "border-[#c5d2d8] bg-white text-[#53666f] hover:bg-[#e7f3f8]"}`}>{category.name}</button>)}
              </div>
            </div>
          </aside>
        </div>
      </div>

      <Dialog open={deliveryTrackerOpen} onOpenChange={setDeliveryTrackerOpen}>
        <DialogContent dir={dir} className="max-w-2xl border-[#b9cdda] bg-[#f8fbfc] p-0">
          <DialogHeader className="border-b border-[#cfe0e7] bg-[#e3f1f7] px-5 py-4">
            <DialogTitle className="flex items-center gap-2 text-[#2c6787]"><Truck className="h-5 w-5" />{tr("متابعة طلبات التوصيل", "Delivery order tracking")}</DialogTitle>
          </DialogHeader>
          <div className="max-h-[60vh] overflow-y-auto p-4">
            {deliveryOrders.length ? (
              <div className="space-y-2">
                {deliveryOrders.map((order) => {
                  const isDelivered = order.status === "delivered";
                  const assignedAt = order.assignedAt ?? order.createdAt;
                  const elapsedMinutes = Math.max(0, Math.floor((Date.now() - new Date(assignedAt).getTime()) / 60_000));
                  const elapsed = elapsedMinutes >= 60 ? `${Math.floor(elapsedMinutes / 60)} ${tr("ساعة", "h")} ${elapsedMinutes % 60} ${tr("د", "m")}` : `${elapsedMinutes} ${tr("دقيقة", "min")}`;
                  return (
                    <div key={order.saleId} className="grid gap-3 border border-[#cbdbe2] bg-white p-3 text-xs shadow-sm sm:grid-cols-[auto_1fr_auto] sm:items-center">
                      <div className="rounded-sm bg-[#e6f3f9] px-2 py-1 text-center font-black text-[#2675a5]" dir="ltr">{order.orderNumber}</div>
                      <div className="min-w-0">
                        <p className="truncate font-bold text-[#374f5b]">{order.customerName || tr("عميل غير محدد", "Unnamed customer")}</p>
                        <p className="mt-0.5 text-[#74848c]">{tr("المندوب:", "Driver:")} <b className="text-[#4b6470]">{order.driverName || tr("غير مسند", "Unassigned")}</b> · {tr("الإجمالي:", "Total:")} <b dir="ltr">{money(Number(order.total || 0))}</b></p>
                      </div>
                      <div className={`flex items-center justify-center gap-1 rounded-sm px-2 py-1.5 font-bold ${isDelivered ? "bg-[#dff3e8] text-[#24764b]" : "bg-[#fff0d6] text-[#a46613]"}`}>
                        {isDelivered ? <ReceiptText className="h-3.5 w-3.5" /> : <Clock3 className="h-3.5 w-3.5" />}
                        {isDelivered ? tr("تم التسليم", "Delivered") : `${tr("منذ", "For")} ${elapsed}`}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : <div className="py-12 text-center text-sm text-[#7a8a91]"><Truck className="mx-auto mb-2 h-8 w-8 text-[#9bb8c8]" />{tr("لا توجد طلبات توصيل مسجلة لهذه المحطة حالياً.", "No delivery orders are recorded for this terminal yet.")}</div>}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={newCustomerOpen} onOpenChange={setNewCustomerOpen}>
        <DialogContent dir={dir} className="max-h-[88vh] max-w-2xl overflow-y-auto border-[#9cb7c5] bg-[#fbfdfe] p-0">
          <DialogHeader className="border-b border-[#c8d9e2] bg-[#2f89c2] px-6 py-4 text-white">
            <DialogTitle className="flex items-center gap-2 text-base text-white"><UsersRound className="h-5 w-5" />{tr("إضافة عميل جديد", "Add new customer")}</DialogTitle>
          </DialogHeader>
          <form onSubmit={submitNewCustomer} className="space-y-4 p-6">
            <p className="text-xs text-[#65777f]">{tr("أدخل بيانات العميل الأساسية ليظهر مباشرة في حقل الفاتورة.", "Enter the customer details to select them directly on the invoice.")}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                ["name", tr("اسم العميل", "Customer name"), "text"],
                ["phone", tr("رقم الهاتف", "Phone number"), "tel"],
                ["password", tr("كلمة المرور", "Password"), "password"],
                ["country", tr("الدولة", "Country"), "text"],
                ["city", tr("المدينة", "City"), "text"],
                ["area", tr("المنطقة", "Area"), "text"],
                ["block", tr("المجمع", "Block"), "text"],
                ["road", tr("الطريق", "Road"), "text"],
                ["building", tr("المبنى", "Building"), "text"],
                ["flat", tr("الشقة", "Flat"), "text"],
              ].map(([field, label, type]) => (
                <label key={field} className="space-y-1 text-xs font-medium text-[#43545d]">
                  <span>{label}</span>
                  <Input required value={newCustomer[field as keyof typeof EMPTY_CUSTOMER_FORM]} type={type} onChange={(event) => setNewCustomer((current) => ({ ...current, [field]: event.target.value }))} className="h-9 border-[#c9d9e0] bg-white text-sm focus-visible:ring-[#2f89c2]" />
                </label>
              ))}
            </div>
            <div className="flex justify-end gap-2 border-t border-[#e0e9ed] pt-4">
              <Button type="button" variant="outline" onClick={() => setNewCustomerOpen(false)} className="border-[#b5c7d0]">{tr("إلغاء", "Cancel")}</Button>
              <Button type="submit" disabled={createCustomerMutation.isPending} className="bg-[#2f89c2] hover:bg-[#1f73aa]">{createCustomerMutation.isPending ? tr("جارٍ الحفظ…", "Saving…") : tr("حفظ وإضافة للفاتورة", "Save and select")}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={endShiftDialogOpen} onOpenChange={(open) => { if (!closeCashRegisterMutation.isPending) setEndShiftDialogOpen(open); }}>
        <DialogContent dir={dir} className="max-w-md overflow-hidden border-[#b98799] bg-[#fffafb] p-0">
          <DialogHeader className="border-b border-[#edd5dc] bg-[#d95c81] px-6 py-4 text-white">
            <DialogTitle className="flex items-center gap-2 text-base text-white"><LogOut className="h-5 w-5" />{tr("إنهاء الوردية", "End shift")}</DialogTitle>
          </DialogHeader>
          <form onSubmit={(event) => { event.preventDefault(); confirmShiftClose(); }} className="space-y-4 p-6">
            <p className="text-sm leading-6 text-[#5e4a50]">{tr("سيُغلق السجل النقدي لهذه المحطة وتُرسل بيانات الوردية للمراجعة. أدخل الرصيد النقدي الفعلي قبل التأكيد.", "This terminal register will be closed and the shift submitted for review. Enter the actual cash balance before confirming.")}</p>
            <label className="block space-y-1.5 text-xs font-bold text-[#564149]" htmlFor="pos-closing-balance">
              <span>{tr("الرصيد الختامي الفعلي", "Actual closing balance")}</span>
              <Input id="pos-closing-balance" autoFocus value={closingBalance} onChange={(event) => setClosingBalance(event.target.value)} inputMode="decimal" placeholder="0.000" className="h-10 border-[#d7b2bf] bg-white text-sm focus-visible:ring-[#d9587f]" />
            </label>
            <label className="block space-y-1.5 text-xs font-bold text-[#564149]" htmlFor="pos-closing-note">
              <span>{tr("ملاحظة الإغلاق (اختيارية)", "Closing note (optional)")}</span>
              <textarea id="pos-closing-note" value={closingNote} onChange={(event) => setClosingNote(event.target.value)} maxLength={500} className="h-20 w-full resize-none border border-[#d7b2bf] bg-white p-2 text-sm outline-none focus:border-[#d9587f]" />
            </label>
            <div className="flex justify-end gap-2 border-t border-[#f1dbe2] pt-4">
              <Button type="button" variant="outline" disabled={closeCashRegisterMutation.isPending} onClick={() => setEndShiftDialogOpen(false)} className="border-[#caaebb] text-[#69515a]">{tr("تراجع", "Back")}</Button>
              <Button type="submit" disabled={closeCashRegisterMutation.isPending} className="bg-[#d84d76] hover:bg-[#bd365f]">{closeCashRegisterMutation.isPending ? tr("جارٍ الإنهاء…", "Closing…") : tr("تأكيد إنهاء الوردية", "Confirm end shift")}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={cancelDialogOpen} onOpenChange={(open) => { if (!verifyCancellationMutation.isPending) setCancelDialogOpen(open); }}>
        <DialogContent dir={dir} className="max-w-md overflow-hidden border-[#c98ba0] bg-[#fffafb] p-0">
          <DialogHeader className="border-b border-[#f0cbd7] bg-[#e15883] px-6 py-4 text-white">
            <DialogTitle className="flex items-center gap-2 text-base text-white"><LockKeyhole className="h-5 w-5" />{tr("تأكيد إلغاء الفاتورة", "Confirm invoice cancellation")}</DialogTitle>
          </DialogHeader>
          <form onSubmit={(event) => { event.preventDefault(); confirmInvoiceCancellation(); }} className="space-y-4 p-6">
            <p className="text-sm leading-6 text-[#5e4a50]">{tr("لحماية عمليات نقطة البيع، أدخل الرقم السري للمدير الحالي قبل إلغاء الفاتورة ومسح الأصناف المختارة.", "To protect POS activity, enter the current manager password before cancelling the invoice and clearing its items.")}</p>
            <label className="block space-y-1.5 text-xs font-bold text-[#564149]" htmlFor="pos-cancellation-pin">
              <span>{tr("الرقم السري للمدير", "Manager password")}</span>
              <Input id="pos-cancellation-pin" autoFocus type="password" autoComplete="current-password" value={managerPin} onChange={(event) => setManagerPin(event.target.value)} className="h-10 border-[#d7b2bf] bg-white text-sm focus-visible:ring-[#d9587f]" />
            </label>
            <div className="flex justify-end gap-2 border-t border-[#f1dbe2] pt-4">
              <Button type="button" variant="outline" disabled={verifyCancellationMutation.isPending} onClick={() => { setManagerPin(""); setCancelDialogOpen(false); }} className="border-[#caaebb] text-[#69515a]">{tr("تراجع", "Back")}</Button>
              <Button type="submit" disabled={verifyCancellationMutation.isPending} className="bg-[#d84d76] hover:bg-[#bd365f]">{verifyCancellationMutation.isPending ? tr("جارٍ التحقق…", "Verifying…") : tr("تأكيد الإلغاء", "Confirm cancellation")}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={draftsOpen} onOpenChange={setDraftsOpen}>
        <DialogContent dir={dir} className="max-h-[80vh] max-w-xl overflow-y-auto border-[#9cb7c5] bg-[#fbfdfe] p-0">
          <DialogHeader className="border-b border-[#c8d9e2] bg-[#2f89c2] px-6 py-4 text-white">
            <DialogTitle className="flex items-center gap-2 text-base text-white"><ReceiptText className="h-5 w-5" />{tr("مسودات الفواتير", "Invoice drafts")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-2 p-5">
            {heldInvoices.length ? heldInvoices.map((invoice) => (
              <div key={invoice.id} className="flex items-center justify-between gap-3 border border-[#d4e0e5] bg-white p-3 shadow-sm">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[#33474f]">{invoice.customerSearch || tr("عميل نقدي", "Cash customer")}</p>
                  <p dir="ltr" className="mt-1 text-xs text-[#60747c]">{invoice.cart.length} {tr("صنف", "items")} · {money(Math.max(0, invoice.cart.reduce((sum, item) => sum + Number(item.price || 0) * item.quantity, 0) - (Number(invoice.discount) || 0)))}</p>
                  <p className="mt-1 text-[10px] text-[#86949a]">{new Date(invoice.createdAt).toLocaleTimeString(isArabic ? "ar-BH" : "en-US", { hour: "2-digit", minute: "2-digit" })}</p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <Button type="button" size="sm" onClick={() => restoreHeldInvoice(invoice)} className="h-8 rounded-sm bg-[#2f89c2] text-xs hover:bg-[#1f73aa]">{tr("استعادة", "Restore")}</Button>
                  <Button type="button" size="sm" variant="outline" onClick={() => removeHeldInvoice(invoice.id)} className="h-8 rounded-sm border-[#e0a9b9] text-xs text-[#ca4b72] hover:bg-[#fff2f5]">{tr("حذف", "Delete")}</Button>
                </div>
              </div>
            )) : <div className="py-10 text-center text-sm text-[#7c8d94]"><ReceiptText className="mx-auto mb-2 h-7 w-7 text-[#9eb5c2]" />{tr("لا توجد مسودات محفوظة حالياً.", "There are no saved drafts right now.")}</div>}
          </div>
        </DialogContent>
      </Dialog>
    </main>
  );
}

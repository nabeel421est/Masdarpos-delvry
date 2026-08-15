import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { trpc } from "@/lib/trpc";
import {
  ChevronLeft,
  CirclePlus,
  CreditCard,
  LockKeyhole,
  Minus,
  PackageSearch,
  Plus,
  ReceiptText,
  Search,
  ShoppingBag,
  Trash2,
  WalletCards,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useLocation } from "wouter";

type StoreProduct = {
  id: number;
  name: string;
  nameEn: string | null;
  productCode: string | null;
  barcode: string | null;
  price: string;
  unitLabel: string | null;
  imageUrl: string | null;
};

type CartItem = StoreProduct & { quantity: number };

const QUICK_CASH = ["0", "5", "10", "50", "100", "200", "300", "400", "500", "1000"];
const PAYMENT_METHODS = [
  { id: "cash", ar: "نقد كاش", en: "Cash", icon: WalletCards },
  { id: "benefit", ar: "نفت Benefit", en: "Benefit", icon: CreditCard },
  { id: "atm", ar: "شبكة ATM", en: "ATM", icon: CreditCard },
  { id: "visa", ar: "فيزا كارد", en: "Visa Card", icon: CreditCard },
  { id: "mastercard", ar: "ماستر كارد", en: "Mastercard", icon: CreditCard },
  { id: "transfer", ar: "تحويل إلى بنك السلام", en: "Bank Transfer", icon: CreditCard },
  { id: "gift", ar: "بطاقة هدية", en: "Gift Card", icon: CreditCard },
];

function money(value: number) {
  return value.toFixed(3);
}

export default function AdminPOSRegister() {
  const { isAuthenticated, loading } = useAdminAuth();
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
  const [heldCount, setHeldCount] = useState(1);
  const [saleNote, setSaleNote] = useState("");

  const registerQuery = trpc.pos.cashRegister.useQuery(
    { terminalId: Number.isFinite(terminalId) && terminalId > 0 ? terminalId : 0 },
    { enabled: isAuthenticated && Number.isFinite(terminalId) && terminalId > 0, refetchInterval: 30_000 },
  );
  const productsQuery = trpc.store.listAll.useQuery(undefined, { enabled: isAuthenticated });
  const products = (productsQuery.data ?? []) as StoreProduct[];
  const terminal = registerQuery.data?.terminal;
  const openShift = registerQuery.data?.openShift;

  useEffect(() => {
    if (!loading && !isAuthenticated) navigate("/admin");
  }, [isAuthenticated, loading, navigate]);

  const visibleProducts = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return products.slice(0, 8);
    return products
      .filter((product) =>
        [product.name, product.nameEn, product.productCode, product.barcode]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(needle)),
      )
      .slice(0, 8);
  }, [products, search]);

  const subtotal = cart.reduce((sum, item) => sum + Number(item.price || 0) * item.quantity, 0);
  const change = Math.max(0, tendered - subtotal);
  const invoiceRows = useMemo(() => Array.from({ length: Math.max(15, cart.length) }, (_, index) => cart[index] ?? null), [cart]);

  const addProduct = (product: StoreProduct) => {
    setCart((current) => {
      const existing = current.find((item) => item.id === product.id);
      return existing
        ? current.map((item) => (item.id === product.id ? { ...item, quantity: item.quantity + 1 } : item))
        : [...current, { ...product, quantity: 1 }];
    });
  };

  const setQuantity = (id: number, delta: number) => {
    setCart((current) =>
      current.map((item) => (item.id === id ? { ...item, quantity: Math.max(1, item.quantity + delta) } : item)),
    );
  };

  const removeItem = (id: number) => setCart((current) => current.filter((item) => item.id !== id));

  const selectPaymentMethod = (methodId: string) => {
    setPaymentMethod(methodId);
    if (methodId !== "cash") setTendered(subtotal);
  };

  const completeSale = () => {
    if (!cart.length) {
      toast.error(tr("أضف صنفاً واحداً على الأقل قبل تنفيذ البيع.", "Add at least one item before completing the sale."));
      return;
    }
    if (tendered < subtotal) {
      toast.error(tr("أدخل مبلغاً مدفوعاً يغطي إجمالي الفاتورة.", "Enter a tendered amount that covers the invoice total."));
      return;
    }
    toast.success(tr("تم تجهيز البيع للدفع في هذه الوردية.", "Sale prepared for payment in this shift."));
    setCart([]);
    setTendered(0);
    setSaleNote("");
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
            className="flex h-full w-7 items-center justify-center border-r border-[#6b8592] bg-[#186a9f] text-lg text-white transition hover:bg-[#0e5888]"
            aria-label={tr("العودة إلى المحطات", "Back to terminals")}
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div dir={dir} className="flex flex-1 items-center justify-center gap-3">
            <span className="font-bold">{isArabic ? terminal.name : terminal.nameEn || terminal.name}</span>
            <span className="text-[#6c7d84]">{terminal.code} · {tr("وردية مفتوحة", "Open shift")}</span>
          </div>
          <span className="px-3 font-bold text-[#233037]">CASH</span>
        </header>

        <div dir="ltr" className="grid grid-cols-[minmax(0,1fr)_84px_360px_176px] gap-px bg-[#aebfc8] shadow-[0_1px_2px_rgba(0,0,0,0.18)]">
          <section dir={dir} className="flex min-h-[728px] min-w-0 flex-col bg-white">
            <div className="flex h-12 items-center border-b border-[#b9cbd3] bg-white px-2">
              <button
                type="button"
                onClick={() => setSearch("")}
                className="flex h-7 w-7 shrink-0 items-center justify-center bg-[#2a8bc5] text-white transition hover:bg-[#1775ad]"
                aria-label={tr("مسح البحث", "Clear search")}
              >
                <Plus className="h-4 w-4" />
              </button>
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6d9ebb]" />
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder={tr("كود الصنف / اسم المنتج", "Item code / product name")}
                  className="h-8 border-0 bg-transparent pe-8 text-right text-xs shadow-none placeholder:text-[#a0adb3] focus-visible:ring-0"
                />
              </div>
            </div>

            <div dir="ltr" className="grid grid-cols-[118px_82px_98px_98px_minmax(0,1fr)] bg-[#2f89c2] text-center text-[11px] font-bold text-white">
              <span className="border-r border-white/20 py-1.5">{tr("المجموع", "Total")}</span>
              <span className="border-r border-white/20 py-1.5">{tr("الكمية", "Qty")}</span>
              <span className="border-r border-white/20 py-1.5">{tr("السعر", "Price")}</span>
              <span className="border-r border-white/20 py-1.5">{tr("الوحدة", "Unit")}</span>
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
                      <span className="border-r border-[#d8dddf] text-center font-semibold" dir="ltr">{money(Number(item.price || 0) * item.quantity)}</span>
                      <div className="flex h-full items-center justify-center gap-1 border-r border-[#d8dddf]" dir="ltr">
                        <button type="button" onClick={() => setQuantity(item.id, -1)} className="grid h-5 w-5 place-items-center text-[#2e89c2] hover:bg-[#d8edf9]" aria-label={tr("إنقاص الكمية", "Decrease quantity")}><Minus className="h-3 w-3" /></button>
                        <span className="w-5 text-center">{item.quantity}</span>
                        <button type="button" onClick={() => setQuantity(item.id, 1)} className="grid h-5 w-5 place-items-center text-[#2e89c2] hover:bg-[#d8edf9]" aria-label={tr("زيادة الكمية", "Increase quantity")}><Plus className="h-3 w-3" /></button>
                      </div>
                      <span className="border-r border-[#d8dddf] text-center" dir="ltr">{money(Number(item.price || 0))}</span>
                      <span className="border-r border-[#d8dddf] text-center" dir={dir}>{item.unitLabel || tr("قطعة", "Piece")}</span>
                      <div dir={dir} className="flex min-w-0 items-center gap-2 px-3 text-right">
                        <button type="button" onClick={() => removeItem(item.id)} className="text-[#df5d87] hover:text-[#bf3d68]" aria-label={tr("حذف الصنف", "Remove item")}><Trash2 className="h-3.5 w-3.5" /></button>
                        <span className="truncate font-semibold">{isArabic ? item.name : item.nameEn || item.name}</span>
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
              <div dir={dir} className="border-r border-[#dde4e7] py-2"><p>{tr("الخصم", "Discount")}</p><b dir="ltr">0.000</b></div>
              <div dir={dir} className="py-2"><p>{tr("كوبون", "Coupon")}</p><b dir="ltr">0.000</b></div>
            </div>
            <div dir={dir} className="flex h-11 items-center justify-center bg-white text-center">
              <div>
                <p className="text-[11px] font-bold text-[#263941]">{tr("الإجمالي", "Total")}</p>
                <p dir="ltr" className="text-[27px] font-bold leading-7 text-[#246e9d]">{money(subtotal)}</p>
              </div>
            </div>
            <div dir="ltr" className="grid grid-cols-[1fr_1.7fr] gap-1 bg-[#dce7eb] p-1">
              <button type="button" onClick={() => { setCart([]); setTendered(0); setSaleNote(""); }} className="h-7 bg-[#e15883] text-[11px] font-bold text-white transition hover:bg-[#c9436e]">{tr("إلغاء F4", "Cancel F4")}</button>
              <button type="button" onClick={completeSale} className="h-7 bg-[#2d8dc8] text-[11px] font-bold text-white transition hover:bg-[#1d77b1]">{tr("وقف التنفيذ F7", "Complete F7")}</button>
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
            <div dir="ltr" className="grid h-11 grid-cols-[54px_1fr_54px] overflow-hidden border border-[#d2d7d8] text-center">
              <button type="button" onClick={() => setTendered(tendered + 1)} className="bg-[#e8e8e8] text-xl text-[#4e5960] transition hover:bg-[#d9eef8]">+</button>
              <div className="bg-white py-1 text-2xl font-bold text-[#4c5459]" dir="ltr">{money(tendered)}</div>
              <button type="button" onClick={() => setTendered(Math.max(0, tendered - 1))} className="bg-[#e8e8e8] text-xl text-[#4e5960] transition hover:bg-[#d9eef8]">−</button>
            </div>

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

            <div className="mt-20 flex items-center justify-between text-[10px] text-[#7c8589]">
              <button type="button" onClick={() => setHeldCount((value) => value + 1)} className="flex items-center gap-1 text-[#3a91c6] hover:text-[#1f73a8]"><CirclePlus className="h-4 w-4" />{tr("آجل", "Hold")}</button>
              <label className="flex items-center gap-1"><input type="checkbox" className="h-3.5 w-3.5 accent-[#2f8fc6]" />{tr("آجل", "Credit")}</label>
            </div>

            <div className="mt-2 border border-[#cfd8dc] text-[11px]">
              <div className="grid grid-cols-[1fr_132px] border-b border-[#d7dfe2]"><span className="bg-[#f8fbfc] p-2 text-[#718085]">{tr("الأصناف", "Items")}</span><b dir="ltr" className="border-s border-[#d7dfe2] p-2 text-center font-medium">{cart.length} ({money(subtotal)})</b></div>
              <div className="grid grid-cols-[1fr_132px] border-b border-[#d7dfe2]"><span className="bg-[#f8fbfc] p-2 text-[#718085]">{tr("إجمالي المستحق", "Amount due")}</span><b dir="ltr" className="border-s border-[#d7dfe2] p-2 text-center font-medium">{money(subtotal)}</b></div>
              <div className="grid grid-cols-[1fr_132px] border-b border-[#d7dfe2]"><span className="bg-[#f8fbfc] p-2 text-[#718085]">{tr("إجمالي الدفع", "Payment total")}</span><b dir="ltr" className="border-s border-[#d7dfe2] p-2 text-center font-medium">{money(tendered)}</b></div>
              <div className="grid grid-cols-[1fr_132px]"><span className="bg-[#f8fbfc] p-2 text-sm font-bold text-[#546066]">{tr("الباقي", "Change")}</span><b dir="ltr" className="border-s border-[#d7dfe2] p-2 text-center text-base">{money(change)}</b></div>
            </div>

            <label className="mt-4 block text-[10px] text-[#818c90]" htmlFor="pos-sale-note">{tr("ملاحظة البيع", "Sale note")}</label>
            <textarea id="pos-sale-note" value={saleNote} onChange={(event) => setSaleNote(event.target.value)} className="mt-1 h-[74px] w-full resize-none border border-[#e0e4e5] bg-[#fafafa] p-2 text-xs outline-none focus:border-[#2f8fc6]" />
            <div className="absolute inset-x-3 bottom-2">
              <button type="button" onClick={completeSale} className="h-14 w-full bg-[#72a8cd] text-sm font-semibold text-white transition hover:bg-[#4d92c2]">{tr("دفع Shift", "Pay Shift")}</button>
            </div>
          </section>

          <aside dir={dir} className="flex min-h-[728px] flex-col bg-[#f9faf9]">
            <div className="bg-[#2f89c2] px-2 py-2 text-center text-[11px] font-bold text-white">{tr(`الحقول المخصصة (${heldCount})`, `Custom fields (${heldCount})`)}</div>
            <div className="space-y-2 p-2">
              {visibleProducts.length ? visibleProducts.map((product) => (
                <button key={product.id} type="button" onClick={() => addProduct(product)} className="block w-full overflow-hidden border border-[#bdcbd2] bg-white text-right shadow-sm transition hover:border-[#2f89c2] hover:shadow-md">
                  <div className="h-20 bg-[#eef1f1]">
                    {product.imageUrl ? <img src={product.imageUrl} alt="" className="h-full w-full object-contain" /> : <div className="flex h-full items-center justify-center text-[#aebabe]"><ShoppingBag className="h-8 w-8" /></div>}
                  </div>
                  <div dir="ltr" className="bg-[#2f89c2] px-1 py-0.5 text-left text-[11px] font-bold text-white">{money(Number(product.price || 0))}</div>
                  <p className="min-h-8 p-1 text-center text-[10px] leading-3 text-[#48555b]">{isArabic ? product.name : product.nameEn || product.name}</p>
                </button>
              )) : <div className="p-4 text-center text-xs text-[#94a1a6]"><PackageSearch className="mx-auto mb-2 h-7 w-7" />{tr("لا توجد أصناف مطابقة", "No matching items")}</div>}
            </div>
            <div className="mt-auto grid grid-cols-[24px_1fr] border-t border-[#bdcbd2] text-center text-[10px]">
              <div className="border-e border-[#bdcbd2] bg-[#fffde8]" />
              <div className="py-3"><ReceiptText className="mx-auto mb-1 h-4 w-4 text-[#2f89c2]" />{tr("الفئات الأساسية", "Main categories")}</div>
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}

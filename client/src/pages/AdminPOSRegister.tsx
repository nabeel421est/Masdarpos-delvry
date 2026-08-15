import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { trpc } from "@/lib/trpc";
import { Barcode, ChevronLeft, CirclePlus, CreditCard, LockKeyhole, Minus, PackageSearch, Plus, ReceiptText, Search, ShoppingBag, Trash2, WalletCards } from "lucide-react";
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
  const terminalId = Number(new URLSearchParams(window.location.search).get("terminal"));
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [tendered, setTendered] = useState(0);
  const [heldCount, setHeldCount] = useState(1);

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
    return products.filter((product) => [product.name, product.nameEn, product.productCode, product.barcode].filter(Boolean).some((value) => String(value).toLowerCase().includes(needle))).slice(0, 8);
  }, [products, search]);
  const subtotal = cart.reduce((sum, item) => sum + Number(item.price || 0) * item.quantity, 0);
  const change = Math.max(0, tendered - subtotal);

  const addProduct = (product: StoreProduct) => {
    setCart((current) => {
      const existing = current.find((item) => item.id === product.id);
      return existing ? current.map((item) => item.id === product.id ? { ...item, quantity: item.quantity + 1 } : item) : [...current, { ...product, quantity: 1 }];
    });
  };
  const setQuantity = (id: number, delta: number) => setCart((current) => current.map((item) => item.id === id ? { ...item, quantity: Math.max(1, item.quantity + delta) } : item));
  const removeItem = (id: number) => setCart((current) => current.filter((item) => item.id !== id));
  const completeSale = () => {
    if (!cart.length) return toast.error(tr("أضف صنفاً واحداً على الأقل قبل تنفيذ البيع.", "Add at least one item before completing the sale."));
    if (tendered < subtotal) return toast.error(tr("أدخل مبلغاً مدفوعاً يغطي إجمالي الفاتورة.", "Enter a tendered amount that covers the invoice total."));
    toast.success(tr("تم تجهيز البيع للدفع في هذه الوردية.", "Sale prepared for payment in this shift."));
    setCart([]);
    setTendered(0);
  };

  if (loading || registerQuery.isLoading) return <div className="min-h-screen bg-slate-100" />;

  if (!terminal || !openShift) {
    return (
      <main dir={dir} className="flex min-h-screen items-center justify-center bg-[#eef3f6] p-5">
        <section className="w-full max-w-md rounded-sm border border-[#b7c9d4] bg-white p-8 text-center shadow-xl">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-sm bg-[#e3f0f8] text-[#2f8ac0]"><LockKeyhole className="h-7 w-7" /></div>
          <h1 className="text-xl font-bold text-slate-800">{tr("لا توجد وردية مفتوحة للمحطة", "No open shift for this terminal")}</h1>
          <p className="mt-2 text-sm text-slate-500">{tr("افتح سجل المحطة أولاً للانتقال إلى واجهة البيع.", "Open the terminal register before entering the sales screen.")}</p>
          <Button onClick={() => navigate("/point-of-sale/terminals")} className="mt-6 rounded-sm bg-[#3a91c7] hover:bg-[#287eae]">{tr("العودة إلى المحطات", "Back to terminals")}</Button>
        </section>
      </main>
    );
  }

  return (
    <main dir={dir} className="min-h-screen overflow-x-auto bg-[#edf0f2] font-sans text-slate-700">
      <div className="min-w-[1180px]">
        <header className="flex h-9 items-center justify-between border-y border-[#6a92a8] bg-[#d9dedf] px-3 text-[11px] text-slate-700">
          <Button variant="ghost" size="icon" onClick={() => navigate("/point-of-sale/terminals")} className="h-6 w-7 rounded-none bg-[#2477a8] text-white hover:bg-[#1d6590] hover:text-white" aria-label={tr("العودة للمحطات", "Back to terminals")}><ChevronLeft className="h-4 w-4" /></Button>
          <div className="flex items-center gap-4 font-semibold"><span>{terminal.code} · {isArabic ? terminal.name : terminal.nameEn || terminal.name}</span><span className="text-slate-500">{tr("وردية نشطة", "Active shift")}</span></div>
          <span className="font-bold">CASH</span>
        </header>

        <div className="grid grid-cols-[minmax(0,1fr)_84px_350px_164px] gap-px bg-[#bdc9cf]">
          <section className="bg-white">
            <div className="flex h-12 items-center border-b border-[#d0d9de] bg-white px-3">
              <Search className="mx-2 h-4 w-4 text-[#5b99bf]" />
              <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={tr("كود الصنف / اسم المنتج", "Item code / product name")} className="h-7 border-0 text-right shadow-none focus-visible:ring-0" />
              <Button size="icon" className="h-7 w-7 rounded-none bg-[#4496c7] hover:bg-[#2d7eae]" onClick={() => setSearch("")}><Plus className="h-4 w-4" /></Button>
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)_100px_100px_86px_112px] bg-[#3189bf] px-3 py-1.5 text-center text-xs font-bold text-white">
              <span>{tr("المنتج", "Product")}</span><span>{tr("الوحدة", "Unit")}</span><span>{tr("السعر", "Price")}</span><span>{tr("الكمية", "Qty")}</span><span>{tr("المجموع", "Total")}</span>
            </div>
            <div className="min-h-[530px] bg-[repeating-linear-gradient(0deg,#f8f9fa_0,#f8f9fa_27px,#e2e4e5_28px,#e2e4e5_56px)]">
              {cart.map((item) => <div key={item.id} className="grid h-14 grid-cols-[minmax(0,1fr)_100px_100px_86px_112px] items-center border-b border-slate-200 bg-white/70 px-3 text-xs">
                <div className="flex items-center gap-2 overflow-hidden"><button onClick={() => removeItem(item.id)} className="text-rose-500"><Trash2 className="h-3.5 w-3.5" /></button><span className="truncate font-semibold">{isArabic ? item.name : item.nameEn || item.name}</span></div>
                <span className="text-center">{item.unitLabel || tr("قطعة", "Piece")}</span><span className="text-center">{money(Number(item.price || 0))}</span>
                <div className="flex items-center justify-center gap-1"><button onClick={() => setQuantity(item.id, -1)} className="text-[#3189bf]"><Minus className="h-3.5 w-3.5" /></button><span className="w-5 text-center">{item.quantity}</span><button onClick={() => setQuantity(item.id, 1)} className="text-[#3189bf]"><Plus className="h-3.5 w-3.5" /></button></div>
                <span className="text-center font-semibold">{money(Number(item.price || 0) * item.quantity)}</span>
              </div>)}
            </div>
            <div className="grid grid-cols-4 border-t border-[#94abb8] bg-white text-center text-xs">
              <div className="border-l p-2"><p>{tr("رسوم توصيل", "Delivery fee")}</p><b>0.000</b></div><div className="border-l p-2"><p>{tr("النظام الضريبي", "Tax")}</p><b>0.000</b></div><div className="border-l p-2"><p>{tr("الخصم", "Discount")}</p><b>0.000</b></div><div className="p-2"><p>{tr("كوبون", "Coupon")}</p><b>0.000</b></div>
            </div>
            <div className="grid grid-cols-[1fr_1.7fr] gap-1 bg-[#dce6eb] p-1"><Button onClick={() => setCart([])} className="h-8 rounded-sm bg-[#df5d90] text-sm hover:bg-[#c84979]">{tr("إلغاء F4", "Cancel F4")}</Button><Button onClick={completeSale} className="h-8 rounded-sm bg-[#2f90c9] text-sm hover:bg-[#247eaf]">{tr("وقف التنفيذ F7", "Complete F7")}</Button></div>
          </section>

          <aside className="bg-white pt-1 text-center">
            <div className="bg-[#6da2c2] py-1 text-[11px] text-white">{tr("النقد السريع", "Quick cash")}</div>
            {QUICK_CASH.map((amount) => <button key={amount} onClick={() => setTendered(Number(amount))} className="block w-full border-b border-white bg-[#79acd0] py-1.5 text-xs text-white transition hover:bg-[#3e8bbe]">{amount}</button>)}
            <button onClick={() => setTendered(0)} className="mt-8 w-[calc(100%-10px)] rounded-sm bg-[#e36c99] py-1 text-xs text-white">{tr("مسح", "Clear")}</button>
          </aside>

          <section className="relative bg-white px-3 pt-4">
            <div className="flex h-11 overflow-hidden border border-slate-200"><button onClick={() => setTendered(Math.max(0, tendered - 1))} className="w-14 bg-[#e7e7e7] text-xl">−</button><div className="flex-1 py-1 text-center text-2xl font-semibold">{money(tendered)}</div><button onClick={() => setTendered(tendered + 1)} className="w-14 bg-[#e7e7e7] text-xl">+</button></div>
            <div className="mx-auto mt-3 grid max-w-[230px] grid-cols-2 gap-1">{PAYMENT_METHODS.map((method) => { const Icon = method.icon; const active = paymentMethod === method.id; return <button key={method.id} onClick={() => setPaymentMethod(method.id)} className={`flex h-8 items-center justify-center gap-1 rounded-md text-[11px] ${active ? "bg-[#348cc1] text-white" : "bg-[#f7f8f8] text-slate-700"}`}><Icon className="h-3 w-3" />{isArabic ? method.ar : method.en}</button>; })}</div>
            <div className="mt-20 flex items-center justify-between text-xs text-slate-500"><button onClick={() => setHeldCount((value) => value + 1)} className="flex items-center gap-1 text-[#3d94c5]"><CirclePlus className="h-4 w-4" />{tr("آجل", "Hold")}</button><span className="flex items-center gap-1"><input type="checkbox" className="h-3.5 w-3.5" />{tr("آجل", "Credit")}</span></div>
            <div className="mt-3 border border-[#d6dde0] text-sm"><div className="grid grid-cols-2 border-b p-2"><span>{tr("الأصناف", "Items")}</span><b>{cart.length} ({money(subtotal)})</b></div><div className="grid grid-cols-2 border-b p-2"><span>{tr("إجمالي المستحق", "Amount due")}</span><b>{money(subtotal)}</b></div><div className="grid grid-cols-2 border-b p-2"><span>{tr("إجمالي الدفع", "Payment total")}</span><b>{money(tendered)}</b></div><div className="grid grid-cols-2 p-2 text-base"><span>{tr("الباقي", "Change")}</span><b>{money(change)}</b></div></div>
            <label className="mt-5 block text-xs text-slate-500">{tr("ملاحظة البيع", "Sale note")}</label><textarea className="mt-2 h-16 w-full resize-none border border-slate-200 bg-[#fafafa] p-2 text-xs outline-none focus:border-[#3a91c7]" />
            <div className="absolute inset-x-3 bottom-3"><Button onClick={completeSale} className="h-12 w-full rounded-sm bg-[#6fa8cf] text-base hover:bg-[#4f96c4]">{tr("دفع Shift", "Pay Shift")}</Button></div>
          </section>

          <aside className="bg-[#f6f7f6]">
            <div className="bg-[#3189bf] px-3 py-2 text-center text-xs font-bold text-white">{tr(`الحقول المخصصة (${heldCount})`, `Held invoices (${heldCount})`)}</div>
            <div className="space-y-2 p-2">
              {visibleProducts.length ? visibleProducts.map((product) => <button key={product.id} onClick={() => addProduct(product)} className="block w-full overflow-hidden border border-[#cbd6da] bg-white text-right shadow-sm transition hover:border-[#3a91c7]">
                <div className="h-20 bg-[#eef2f2]">{product.imageUrl ? <img src={product.imageUrl} alt="" className="h-full w-full object-contain" /> : <div className="flex h-full items-center justify-center text-slate-300"><ShoppingBag className="h-8 w-8" /></div>}</div>
                <div className="bg-[#368fc4] px-1 py-0.5 text-left text-xs text-white">{money(Number(product.price || 0))}</div><p className="min-h-8 p-1 text-center text-[10px] leading-3">{isArabic ? product.name : product.nameEn || product.name}</p>
              </button>) : <div className="p-4 text-center text-xs text-slate-400"><PackageSearch className="mx-auto mb-2 h-7 w-7" />{tr("لا توجد أصناف مطابقة", "No matching items")}</div>}
            </div>
            <div className="mt-auto grid grid-cols-2 border-t border-[#cbd6da] text-center text-[10px]"><div className="border-l bg-[#fffde8] px-1 py-4 font-semibold">{tr("ميزان", "Scale")}</div><div className="p-2"><ReceiptText className="mx-auto h-4 w-4 text-[#3189bf]" />{tr("الفئات الأساسية", "Main categories")}</div></div>
          </aside>
        </div>
      </div>
    </main>
  );
}

import { useEffect } from "react";
import { Barcode, ClipboardList, Menu, Plus, ReceiptText } from "lucide-react";
import { useLocation } from "wouter";
import { toast } from "sonner";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useLanguage } from "@/contexts/LanguageContext";
import { usePageMeta } from "@/hooks/usePageMeta";

const MPOS_LOGO_URL = "/manus-storage/mpos-logo_95975785.png";

export default function MasdarPosSale() {
  const { dir } = useLanguage();
  const { isAuthenticated, loading } = useAdminAuth();
  const [, navigate] = useLocation();
  const isArabic = dir === "rtl";
  usePageMeta("masdarPosPortal", "metaDescMasdarPos");

  useEffect(() => {
    if (!loading && !isAuthenticated) navigate("/masdar-pos/login");
  }, [isAuthenticated, loading, navigate]);

  const notifyFutureStep = () => {
    toast.info(isArabic ? "ستتوفر هذه الخطوة ضمن مراحل شاشة البيع القادمة." : "This action will be enabled in the next sale-screen steps.");
  };

  if (loading || !isAuthenticated) {
    return <div className="min-h-[100dvh] bg-white" dir={dir} />;
  }

  const labels = isArabic
    ? {
        cash: "CASH",
        search: "كود المنتج / اسم المنتج",
        product: "المنتج",
        quantity: "الكمية",
        total: "المجموع",
        coupon: "كوبون",
        discount: "الخصم",
        tax: "النظام الضريبي",
        delivery: "رسوم التوصيل",
        grandTotal: "الإجمالي",
        hold: "وقف التنفيذ",
        cancel: "إلغاء",
        pay: "دفع",
      }
    : {
        cash: "CASH",
        search: "Product code / product name",
        product: "Product",
        quantity: "Qty",
        total: "Total",
        coupon: "Coupon",
        discount: "Discount",
        tax: "Tax system",
        delivery: "Delivery fee",
        grandTotal: "Grand total",
        hold: "Hold",
        cancel: "Cancel",
        pay: "Pay",
      };

  return (
    <div className="min-h-[100dvh] bg-black text-slate-950" dir={dir}>
      <main className="relative mx-auto flex min-h-[100dvh] w-full max-w-[520px] flex-col overflow-hidden bg-white shadow-[0_0_34px_rgba(0,0,0,0.34)]">
        <header className="grid h-[82px] shrink-0 grid-cols-[1fr_1fr_1fr] border-b-2 border-[#1d5f8e] bg-[#216596]" aria-label="MPos sale toolbar">
          <button
            type="button"
            onClick={() => navigate("/masdar-pos")}
            className="flex items-center justify-center border-e border-white/20 bg-[#235f8b] transition-colors hover:bg-[#1e537a] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white"
            aria-label={isArabic ? "العودة إلى بوابة MPos" : "Back to MPos portal"}
          >
            <span className="grid h-[60px] w-[60px] place-items-center overflow-hidden rounded-full bg-[#dceff1] shadow-[0_2px_0_rgba(0,0,0,0.14)]">
              <img src={MPOS_LOGO_URL} alt="MPos" className="h-[52px] w-[52px] object-contain" />
            </span>
          </button>
          <div className="flex items-center justify-center border-e border-white/20 bg-[#235f8b]" aria-hidden="true">
            <span className="grid h-[60px] w-[60px] place-items-center rounded-full bg-[#fc927c] shadow-[0_2px_0_rgba(0,0,0,0.14)]">
              <ReceiptText className="h-8 w-8 text-white" strokeWidth={2.2} />
            </span>
          </div>
          <div className="flex items-center justify-between bg-[#235f8b] px-3">
            <span className="grid h-[62px] w-[50px] place-items-center border-2 border-[#173a27] bg-[#d8f0be] text-[#1c2632]">
              <ClipboardList className="h-8 w-8" strokeWidth={2.2} />
            </span>
            <button
              type="button"
              onClick={() => navigate("/masdar-pos")}
              className="grid h-12 w-12 place-items-center text-white transition-transform duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              aria-label={isArabic ? "القائمة" : "Menu"}
            >
              <Menu className="h-11 w-11" strokeWidth={2.6} />
            </button>
          </div>
        </header>

        <section className="grid h-[64px] shrink-0 grid-cols-[64px_1fr] border-b border-slate-100" aria-label={isArabic ? "إجراءات الفاتورة" : "Invoice actions"}>
          <button type="button" onClick={notifyFutureStep} className="grid place-items-center border-e border-slate-100 text-[#2774a9] transition-colors hover:bg-sky-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2774a9]" aria-label={isArabic ? "إضافة" : "Add"}>
            <Plus className="h-7 w-7" strokeWidth={2.1} />
          </button>
          <div className="flex items-center justify-end px-5 text-[18px] font-medium tracking-wide text-slate-900">{labels.cash}</div>
        </section>

        <section className="grid h-[68px] shrink-0 grid-cols-[68px_1fr] border-b border-slate-200" aria-label={isArabic ? "بحث المنتجات" : "Product search"}>
          <button type="button" onClick={notifyFutureStep} className="grid place-items-center border-e border-slate-200 text-slate-950 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2774a9]" aria-label={isArabic ? "قارئ الباركود" : "Barcode reader"}>
            <Barcode className="h-10 w-10" strokeWidth={1.7} />
          </button>
          <input
            type="text"
            readOnly
            onClick={notifyFutureStep}
            placeholder={labels.search}
            className="w-full border-0 bg-white px-4 text-center text-[20px] font-light text-slate-800 outline-none placeholder:text-slate-400 focus:ring-2 focus:ring-inset focus:ring-[#2774a9]/35"
            aria-label={labels.search}
          />
        </section>

        <section className="grid h-[49px] shrink-0 grid-cols-[1.65fr_1fr_1fr] bg-[#348dcc] text-center text-[19px] font-medium text-white shadow-[0_2px_3px_rgba(28,113,172,0.2)]" aria-label={isArabic ? "عناوين أصناف الفاتورة" : "Invoice item headers"}>
          <div className="flex items-center justify-center">{labels.product}</div>
          <div className="flex items-center justify-center">{labels.quantity}</div>
          <div className="flex items-center justify-center">{labels.total}</div>
        </section>

        <section className="flex-1 bg-white" aria-label={isArabic ? "أصناف الفاتورة" : "Invoice items"} />

        <footer className="shrink-0 border-t border-slate-100 bg-white pt-1" aria-label={isArabic ? "ملخص الفاتورة" : "Invoice summary"}>
          <div className="grid grid-cols-4 divide-x divide-x-reverse divide-slate-100" dir={dir}>
            {[
              [labels.coupon, "0.000", "bg-white"],
              [labels.discount, "0.000", "bg-white"],
              [labels.tax, "0.000", "bg-[#f4f6f6]"],
              [labels.delivery, "0.000", "bg-white"],
            ].map(([label, amount, background]) => (
              <div key={label} className={`flex h-[88px] flex-col items-center justify-center gap-2 ${background}`}>
                <span className="text-[16px] font-medium text-slate-900">{label}</span>
                <span className="font-mono text-[21px] tracking-wide text-slate-900">{amount}</span>
              </div>
            ))}
          </div>
          <div className="flex h-[91px] items-center justify-between px-8" dir={dir}>
            <span className="text-[21px] font-medium text-slate-950">{labels.grandTotal}</span>
            <span className="font-mono text-[48px] font-light leading-none tracking-wide text-[#216596]">0.000</span>
          </div>
          <div className="grid grid-cols-[1fr_1fr] gap-3 border-t-2 border-white bg-[#f3f4f2] p-2" dir={dir}>
            <div className="grid grid-rows-2 gap-2">
              <button type="button" onClick={notifyFutureStep} className="h-[43px] rounded-md bg-[#e1940d] text-[20px] font-medium text-white shadow-[inset_0_-2px_0_rgba(129,75,0,0.2)] transition-transform duration-150 hover:bg-[#cf8506] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a36000] focus-visible:ring-offset-2">{labels.hold}</button>
              <button type="button" onClick={notifyFutureStep} className="h-[43px] rounded-md bg-[#df6693] text-[20px] font-medium text-white shadow-[inset_0_-2px_0_rgba(124,32,70,0.17)] transition-transform duration-150 hover:bg-[#d65585] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#af355f] focus-visible:ring-offset-2">{labels.cancel}</button>
            </div>
            <button type="button" onClick={notifyFutureStep} className="h-full min-h-[94px] rounded-md bg-[#8ac993] text-[23px] font-medium text-white shadow-[inset_0_-2px_0_rgba(40,103,51,0.16)] transition-transform duration-150 hover:bg-[#7aba83] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f9b5a] focus-visible:ring-offset-2">{labels.pay}</button>
          </div>
        </footer>
      </main>
    </div>
  );
}

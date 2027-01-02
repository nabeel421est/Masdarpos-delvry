// مولد الفواتير وملفات PDF — pdfmake مع هوية Tajawal Bold
// يُحمَّل الخط من تخزين المشروع عند أول استخدام ويُخزَّن مؤقتاً في الذاكرة
// pdfmake 0.3: واجهة singleton مع virtual-fs — نسجل الخطوط في نظام ملفات افتراضي
// eslint-disable-next-line @typescript-eslint/no-require-imports
import pdfmake from "pdfmake";
import type { TDocumentDefinitions, Content } from "pdfmake/interfaces";
import bwipjs from "bwip-js";
import { getMposPrintBranding, type MposPrintBranding } from "./mposPrintBranding";
import { DEFAULT_COUPON_CARD_THEME, getCouponCardTheme, type CouponCardTheme } from "./couponCardTheme";
import { storagePut, storageGetSignedUrl } from "./storage";

// Tajawal Bold هو الخط الموحد للفواتير الحرارية وملفات PDF
const TAJAWAL_BOLD_KEY = "Tajawal-Bold_30f4a9a0.ttf";

let fontsLoaded = false;

async function fetchBuffer(url: string): Promise<Buffer> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`font fetch failed: ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

async function loadFonts() {
  if (fontsLoaded) return;
  const boldUrl = await storageGetSignedUrl(TAJAWAL_BOLD_KEY);
  const bold = await fetchBuffer(boldUrl);
  const pm = pdfmake as unknown as {
    virtualfs?: { writeFileSync: (p: string, d: Buffer | ArrayBuffer | string) => void };
    setFonts: (fonts: Record<string, Record<string, string | Buffer>>) => void;
    setLocalAccessPolicy?: (cb: (p: string) => boolean) => void;
    setUrlAccessPolicy?: (cb: (u: string) => boolean) => void;
  };
  // pdfmake 0.3: يجب كتابة الخطوط في نظام الملفات الافتراضي وتمرير أسماء الملفات
  if (!pm.virtualfs) throw new Error("pdfmake virtualfs unavailable");
  pm.virtualfs.writeFileSync("Tajawal-Bold.ttf", bold);
  pm.setFonts({
    Tajawal: {
      normal: "Tajawal-Bold.ttf",
      bold: "Tajawal-Bold.ttf",
      italics: "Tajawal-Bold.ttf",
      bolditalics: "Tajawal-Bold.ttf",
    },
  });
  if (pm.setLocalAccessPolicy) pm.setLocalAccessPolicy(() => false);
  if (pm.setUrlAccessPolicy) pm.setUrlAccessPolicy(() => false);
  fontsLoaded = true;
}

/**
 * معالجة BiDi للنص العربي:
 * pdfmake/pdfkit يرسم النص بالترتيب المنطقي (LTR) دون خوارزمية BiDi،
 * لكن fontkit يعالج التشكيل والاتجاه على مستوى المقطع. المعالجة هنا:
 * NBSP بدل المسافات (تُبتلع بين المقاطع العربية) وعكس حرفي
 * للمقاطع اللاتينية/الأرقام داخل النص العربي.
 */
/** عنوان عربي على سطور قصيرة: المقطع الواحد لا يلتف، والشرطة داخله تعكس ترتيب جزأيه. */
export function arabicLines(text: string, limit = 44): string[] {
  const lines: string[] = [];
  for (const word of text.replace(/\s+[-–—]\s+/g, "، ").split(/\s+/).filter(Boolean)) {
    const last = lines.at(-1);
    if (last !== undefined && last.length + word.length < limit) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

function rtl(text: string): string {
  if (!text) return text;
  // fontkit يعالج تشكيل الحروف و BiDi على مستوى المقطع، لكن المسافة العادية
  // تُبتلع بين المقاطع العربية — نستبدلها بمسافة غير فاصلة للحفاظ عليها.
  // كما أن المقاطع اللاتينية/الأرقام داخل نص عربي تُعرض معكوسة، فنعكسها
  // مسبقاً حرفياً لتظهر صحيحة بعد المعالجة الداخلية.
  const hasArabic = /[\u0600-\u06FF]/.test(text);
  let out = text.replace(/ /g, "\u00A0");
  if (hasArabic) {
    out = out.replace(/[A-Za-z0-9@#&*_+=/\\.,:;()\[\]%-]+/g, (seg) => {
      // لا نعكس المقاطع التي هي علامات ترقيم فقط
      if (!/[A-Za-z0-9]/.test(seg)) return seg;
      return Array.from(seg)
        .reverse()
        .map((ch) => {
          // عكس الأقواس المرآتية
          const mirror: Record<string, string> = { "(": ")", ")": "(", "[": "]", "]": "[" };
          return mirror[ch] ?? ch;
        })
        .join("");
    });
  }
  return out;
}

export type InvoiceItem = {
  name: string;
  nameEn?: string | null;
  qty: number;
  unitPrice: number;
  lineTotal: number;
  taxAmount?: number;
  savedAmount?: number;
  appliedTierLabel?: string | null;
};

export type InvoiceData = {
  orderNumber: string;
  createdAt: Date;
  storeName: string;
  storePhone?: string | null;
  storeAddress?: string | null;
  taxNumber?: string | null;
  commercialRegistration?: string | null;
  branchName?: string | null;
  logoBase64?: string | null;
  customerName: string;
  customerPhone: string;
  deliveryAddress?: string | null;
  fulfillmentType: "delivery" | "pickup";
  paymentMethod: string;
  paymentLines?: Array<{ method: string; amount: number; authRef?: string }>;
  items: InvoiceItem[];
  subtotal: number;
  deliveryFee: number;
  couponCode?: string | null;
  couponDiscount: number;
  manualDiscount?: number;
  rewardDiscount?: number;
  rewardPointsUsed?: number;
  rewardLabel?: string | null;
  earnedPoints?: number;
  pointsBalance?: number;
  taxAmount?: number;
  grandTotal: number;
  changeAmount?: number;
  notes?: string | null;
};

const fmt = (n: number) => `${n.toFixed(3)} د.ب`;

function paymentLineLabel(line: { method: string; amount: number; authRef?: string }) {
  const label = PAYMENT_LABELS[line.method] || line.method;
  const authorization = line.authRef ? ` · رقم التفويض: ${line.authRef}` : "";
  return `• ${label}: ${fmt(line.amount)}${authorization}`;
}

// ألوان هوية المتجر (متوافقة مع الأزرق الأساسي في واجهات النظام)
const BRAND = {
  primary: "#1d4ed8", // blue-700 — اللون الأساسي للهوية
  primaryDark: "#1e40af", // blue-800
  light: "#eff6ff", // blue-50 — خلفيات فاتحة
  border: "#bfdbfe", // blue-200 — حدود
  muted: "#64748b",
  mutedDark: "#475569",
  success: "#16a34a",
};

// شعار الهوية التشغيلية لنقطة البيع. يُستخدم داخل المستندات ليبقى متسقاً
// مع بوابة MPos وأيقونة التطبيق المثبّتة، من دون استبدال شعار المتجر نفسه.
const MPOS_LOGO_URL = "/manus-storage/mpos-logo_95975785.png";

function makeMposPrintIdentity(logoBase64: string | null, branding: MposPrintBranding): Content {
  const alignment = branding.position;
  return {
    stack: [
      logoBase64
        ? { image: `data:image/png;base64,${logoBase64}`, fit: [branding.size, branding.size] as [number, number], alignment }
        : { text: "MPos", bold: true, fontSize: Math.max(12, Math.round(branding.size * 0.31)), color: BRAND.primaryDark, alignment },
      { text: "MPos", fontSize: 8, bold: true, color: BRAND.primaryDark, alignment, margin: [0, 1, 0, 0] as [number, number, number, number] },
      { text: "POINT OF SALE", fontSize: 5, color: BRAND.muted, alignment },
    ],
    margin: [0, 0, 0, 5] as [number, number, number, number],
  };
}

const PAYMENT_LABELS: Record<string, string> = {
  cash: "نقداً عند الاستلام",
  card: "بطاقة (شبكة)",
  benefit: "بنفت",
  atm: "شبكة",
  visa: "فيزا",
  mastercard: "ماستر",
  apple_pay: "Apple Pay",
  transfer: "تحويل بنكي",
  gift: "بطاقة هدية",
  deferred: "دفع آجل",
};

export async function generateInvoicePdf(data: InvoiceData): Promise<Buffer> {
  await loadFonts();
  const [mposLogoBase64, mposPrintBranding] = await Promise.all([
    fetchLogoBase64(MPOS_LOGO_URL),
    getMposPrintBranding(),
  ]);
  const invoiceLogoBase64 = mposPrintBranding.invoiceLogo === "mpos" ? mposLogoBase64 : data.logoBase64;
  const invoiceFontSize = mposPrintBranding.invoiceFontSize;

  const itemRows = data.items.map((it) => [
    { text: fmt(it.lineTotal), alignment: "center" as const },
    { text: fmt(it.taxAmount ?? 0), alignment: "center" as const },
    { text: fmt(it.unitPrice), alignment: "center" as const },
    { text: String(it.qty), alignment: "center" as const },
    {
      stack: [
        { text: rtl(it.name), alignment: "right" as const },
        it.appliedTierLabel ? { text: rtl(`شريحة الكمية: ${it.appliedTierLabel} | سعر الوحدة: ${fmt(it.unitPrice)}${it.savedAmount && it.savedAmount > 0 ? ` | التوفير: ${fmt(it.savedAmount)}` : ""}`), fontSize: 7, color: BRAND.muted, alignment: "right" as const } : "",
      ],
    },
  ]);

  const printablePaymentLines = data.paymentLines?.length
    ? data.paymentLines
    : [{ method: data.paymentMethod, amount: data.grandTotal }];
  const paymentRows = printablePaymentLines.map((line) => [
    { text: line.authRef ? rtl(`تفويض: ${line.authRef}`) : rtl("—"), alignment: "center" as const, color: BRAND.mutedDark },
    { text: fmt(line.amount), alignment: "center" as const, bold: true },
    { text: rtl(PAYMENT_LABELS[line.method] || line.method), alignment: "right" as const },
  ]);

  const totalsRows: Content[] = [];
  const totalLine = (label: string | { text: string }[], value: string, opts?: { bold?: boolean; color?: string }) => ({
    columns: [
      { text: value, alignment: "left" as const, bold: opts?.bold, color: opts?.color, width: "auto" },
      { text: label, alignment: "right" as const, bold: opts?.bold, color: opts?.color, width: "*" },
    ],
    margin: [0, 2, 0, 2] as [number, number, number, number],
  });
  totalsRows.push(totalLine(rtl("المجموع الفرعي"), fmt(data.subtotal)));
  if (data.fulfillmentType === "delivery") {
    totalsRows.push(totalLine(rtl("رسوم التوصيل"), data.deliveryFee > 0 ? fmt(data.deliveryFee) : rtl("مجاناً")));
  }
  if (data.couponDiscount > 0) {
    totalsRows.push(
      totalLine(
        data.couponCode
          ? [{ text: data.couponCode + "  " }, { text: rtl("خصم الكوبون:") }]
          : [{ text: rtl("خصم الكوبون") }],
        `- ${fmt(data.couponDiscount)}`,
        { color: BRAND.success }
      )
    );
  }
  if ((data.manualDiscount ?? 0) > 0) {
    totalsRows.push(totalLine(rtl("الخصم اليدوي | Manual discount"), `- ${fmt(data.manualDiscount ?? 0)}`, { color: BRAND.success }));
  }
  if ((data.rewardDiscount ?? 0) > 0) {
    const pointsLabel = (data.rewardPointsUsed ?? 0) > 0
      ? ` (${data.rewardPointsUsed} نقطة / ${data.rewardPointsUsed} pts)`
      : "";
    totalsRows.push(totalLine(
      rtl(`${data.rewardLabel || "خصم مكافأة الولاء"}${pointsLabel} | Loyalty reward`),
      `- ${fmt(data.rewardDiscount ?? 0)}`,
      { color: BRAND.success, bold: true }
    ));
  }
  if ((data.taxAmount ?? 0) > 0) {
    totalsRows.push(totalLine(rtl("إجمالي الضريبة"), fmt(data.taxAmount ?? 0), { color: BRAND.primary }));
  }
  totalsRows.push({ canvas: [{ type: "line", x1: 0, y1: 4, x2: 200, y2: 4, lineWidth: 1, lineColor: BRAND.border }], alignment: "left" });
  totalsRows.push(totalLine(rtl("الإجمالي المستحق"), fmt(data.grandTotal), { bold: true, color: BRAND.primaryDark }));
  if ((data.changeAmount ?? 0) > 0) {
    totalsRows.push(totalLine(rtl("الباقي للعميل"), fmt(data.changeAmount ?? 0), { bold: true, color: BRAND.success }));
  }

  // تنسيق التاريخ يدوياً بأرقام لاتينية لتفادي مشاكل الاتجاه
  const bh = new Date(data.createdAt.toLocaleString("en-US", { timeZone: "Asia/Bahrain" }));
  const pad2 = (n: number) => String(n).padStart(2, "0");
  const dateStr = `${pad2(bh.getDate())}/${pad2(bh.getMonth() + 1)}/${bh.getFullYear()} ${pad2(bh.getHours())}:${pad2(bh.getMinutes())}`;

  const receiptWidth = 226.77;
  const receiptHeight = 760 + data.items.reduce((sum, item) => sum + 34 + Math.max(0, Math.ceil(item.name.length / 24) - 1) * 11, 0);
  const amountText = (value: number) => value.toFixed(3);
  const receiptLine = (arabic: string, english: string, value: string, color?: string, bold = false) => ({
    columns: [
      { text: value, width: 58, alignment: "left" as const, color, bold },
      { stack: [{ text: rtl(arabic), alignment: "right" as const, bold }, { text: english, alignment: "right" as const, fontSize: 7, color: BRAND.muted }], width: "*" },
    ],
    margin: [0, 2, 0, 2] as [number, number, number, number],
  });
  const dottedRule = (): Content => ({
    canvas: [{ type: "line", x1: 0, y1: 2, x2: receiptWidth - 28, y2: 2, lineWidth: 0.7, dash: { length: 2, space: 2 }, lineColor: "#111827" }],
    margin: [0, 5, 0, 5],
  });
  const receiptItemRows = data.items.map((it) => [
    { text: amountText(it.lineTotal), alignment: "center" as const, fontSize: invoiceFontSize },
    { text: amountText(it.unitPrice), alignment: "center" as const, fontSize: invoiceFontSize },
    { text: String(it.qty), alignment: "center" as const, fontSize: invoiceFontSize },
    {
      stack: [
        { text: rtl(it.name), alignment: "right" as const, fontSize: invoiceFontSize, noWrap: false },
        it.nameEn ? { text: it.nameEn, alignment: "right" as const, fontSize: 7.5, color: BRAND.muted, noWrap: false } : "",
        it.appliedTierLabel ? { text: rtl(it.appliedTierLabel), alignment: "right" as const, fontSize: 7, color: BRAND.muted, noWrap: false } : "",
      ],
    },
  ]);
  const receiptTotalLines = [
    receiptLine("المجموع قبل الضريبة", "Total Before VAT", amountText(data.subtotal)),
    ...(data.taxAmount && data.taxAmount > 0 ? [receiptLine("الضريبة", "VAT", amountText(data.taxAmount), BRAND.primary)] : []),
    ...((data.couponDiscount + (data.manualDiscount ?? 0) + (data.rewardDiscount ?? 0)) > 0
      ? [receiptLine("الخصم", "Discounts", `- ${amountText(data.couponDiscount + (data.manualDiscount ?? 0) + (data.rewardDiscount ?? 0))}`, BRAND.success)]
      : []),
  ];
  const doc: TDocumentDefinitions = {
    pageSize: { width: receiptWidth, height: receiptHeight },
    pageMargins: [14, 16, 14, 16],
    defaultStyle: { font: "Tajawal", fontSize: invoiceFontSize, alignment: "right" },
    content: [
      invoiceLogoBase64 ? { image: `data:image/png;base64,${invoiceLogoBase64}`, fit: [160, 74] as [number, number], alignment: "center" as const, margin: [0, 0, 0, 4] } : { text: rtl(data.storeName), fontSize: 18, bold: true, alignment: "center" as const, color: BRAND.primaryDark },
      { text: rtl(data.storeName), fontSize: 15, bold: true, alignment: "center" as const, color: "#111827", margin: [0, 0, 0, 2] },
      ...(mposPrintBranding.showTaxNumber ? [{ text: [{ text: `VAT no: ${data.taxNumber || "—"}  |  ${data.taxNumber || "—"} ` }, { text: rtl("الرقم الضريبي:") }], fontSize: 7.5, alignment: "center" as const }] : []),
      ...(data.commercialRegistration ? [{ text: [{ text: `CR no: ${data.commercialRegistration}  |  ${data.commercialRegistration} ` }, { text: rtl("السجل التجاري:") }], fontSize: 7.5, alignment: "center" as const }] : []),
      { text: [{ text: rtl("فاتورة مبيعات") }, { text: "  |  SALES RECEIPT" }], fontSize: 13, bold: true, alignment: "center" as const, margin: [0, 5, 0, 3] },
      ...(mposPrintBranding.showContactInfo ? [
        ...(data.branchName ? [{ text: rtl(data.branchName), fontSize: 9, bold: true, alignment: "center" as const }] : []),
        ...arabicLines(data.storeAddress || "").map(line => ({ text: rtl(line), fontSize: 8, alignment: "center" as const })),
        { text: [{ text: `${data.storePhone || "—"} ` }, { text: rtl("هاتف:") }], fontSize: 8, alignment: "center" as const },
      ] : []),
      dottedRule(),
      {
        columns: [
          { width: "*", stack: [{ text: [{ text: "Invoice No: " }, { text: data.orderNumber }], fontSize: 8, alignment: "left" as const }, { text: [{ text: "Date: " }, { text: dateStr }], fontSize: 8, alignment: "left" as const }] },
          { width: "*", stack: [{ text: [{ text: rtl("رقم الفاتورة: ") }, { text: data.orderNumber }], fontSize: 8, alignment: "right" as const }, { text: [{ text: rtl("التاريخ: ") }, { text: dateStr }], fontSize: 8, alignment: "right" as const }] },
        ],
      },
      { text: rtl(`اسم العميل: ${data.customerName || "—"}`), fontSize: 8, margin: [0, 5, 0, 0] },
      { text: rtl(`الملاحظات: ${data.notes || "—"}`), fontSize: 8 },
      dottedRule(),
      {
        table: {
          headerRows: 1,
          widths: [43, 43, 28, "*"],
          body: [
            [
              { stack: [{ text: rtl("الإجمالي"), bold: true }, { text: "Total", bold: true }], alignment: "center" as const },
              { stack: [{ text: rtl("السعر"), bold: true }, { text: "Price", bold: true }], alignment: "center" as const },
              { stack: [{ text: rtl("الكمية"), bold: true }, { text: "Qty", bold: true }], alignment: "center" as const },
              { stack: [{ text: rtl("الصنف"), bold: true }, { text: "Item", bold: true, alignment: "right" as const }], alignment: "right" as const },
            ],
            ...receiptItemRows,
          ],
        },
        layout: { hLineWidth: (i: number) => i === 1 ? 0.7 : 0, vLineWidth: () => 0, hLineColor: () => "#111827", paddingTop: () => 3, paddingBottom: () => 3 },
      },
      dottedRule(),
      { columns: [{ width: "*", text: "" }, { width: 180, stack: receiptTotalLines, alignment: "right" as const }] },
      {
        table: { widths: ["*"], body: [[{ stack: [{ text: rtl("الإجمالي شامل الضريبة"), bold: true }, { text: "Total incl. VAT", bold: true }, { text: `${data.grandTotal.toFixed(3)} BHD`, bold: true, fontSize: 11 }], alignment: "center" as const, margin: [4, 5, 4, 5] as [number, number, number, number] }]] },
        layout: { hLineWidth: () => 0, vLineWidth: () => 0, fillColor: () => "#f1f3f5" },
        margin: [0, 3, 0, 4],
      },
      dottedRule(),
      { text: [{ text: rtl("المبلغ المدفوع") }, { text: " | Paid amount    " }, { text: rtl("رقم التفويض") }, { text: " | Authorization" }], fontSize: 7.5, bold: true, margin: [0, 0, 0, 2] },
      { text: [{ text: rtl("طريقة الدفع: ") }, { text: PAYMENT_LABELS[data.paymentMethod] || data.paymentMethod }, { text: " | Payment" }], fontSize: 8.5 },
      ...printablePaymentLines.map((line) => ({ columns: [{ text: amountText(line.amount), width: 58, alignment: "left" as const }, { stack: [{ text: rtl(PAYMENT_LABELS[line.method] || line.method), alignment: "right" as const }, line.authRef ? { text: `Authorization: ${line.authRef}`, fontSize: 7, alignment: "right" as const } : "",] }], margin: [0, 1, 0, 1] as [number, number, number, number] })),
      { text: [{ text: rtl("إجمالي الدفعات: ") }, { text: `${amountText(printablePaymentLines.reduce((sum, line) => sum + line.amount, 0))} BHD | Total paid` }], fontSize: 8.5, bold: true, margin: [0, 2, 0, 0] },
      ...(data.changeAmount && data.changeAmount > 0 ? [{ text: [{ text: rtl("الباقي للعميل: ") }, { text: `${fmt(data.changeAmount)} | Change` }], fontSize: 8.5, bold: true, color: BRAND.success }] : []),
      dottedRule(),
      { text: rtl("شكراً لتسوقكم معنا"), fontSize: 15, bold: true, color: BRAND.success, alignment: "center" as const, margin: [0, 3, 0, 2] },
      { stack: [{ text: rtl(data.fulfillmentType === "delivery" ? "متوفر التوصيل إلى المنزل" : "يرجى الاحتفاظ بالفاتورة"), alignment: "center" as const }, { text: data.fulfillmentType === "delivery" ? "Home delivery available" : "Please keep your receipt", fontSize: 7.5, alignment: "center" as const }], fontSize: 8 },
      ...((data.earnedPoints ?? 0) > 0 ? [{ stack: [{ text: [{ text: `+ ${data.earnedPoints} ` }, { text: rtl("نقطة مكتسبة") }, { text: " | Earned points" }], alignment: "center" as const }, { text: [{ text: rtl("رصيدك الحالي: ") }, { text: `${data.pointsBalance ?? 0} points | Updated balance` }], fontSize: 7.5, alignment: "center" as const }], fontSize: 8.5, bold: true, color: "#166534", margin: [0, 6, 0, 0] as [number, number, number, number] }] : []),
      { text: data.orderNumber, fontSize: 12, alignment: "center" as const, margin: [0, 9, 0, 0] },
      { canvas: [{ type: "line", x1: 0, y1: 2, x2: receiptWidth - 28, y2: 2, lineWidth: 2, lineColor: BRAND.primary }, { type: "line", x1: 0, y1: 5, x2: receiptWidth - 28, y2: 5, lineWidth: 2, lineColor: BRAND.success }] },
    ],
  };

  const pm = pdfmake as unknown as {
    createPdf: (doc: TDocumentDefinitions) => { getBuffer: () => Promise<Uint8Array> };
  };
  const out = pm.createPdf(doc);
  const buf = await out.getBuffer();
  return Buffer.from(buf);
}

export type CouponCardData = {
  code: string;
  description?: string | null;
  discountType: "percent" | "fixed";
  discountValue: number;
  minOrderTotal?: number | null;
  expiresAt?: Date | null;
  storeName: string;
  storePhone?: string | null;
  logoBase64?: string | null;
  theme?: CouponCardTheme;
};

export type CouponCardPageLayout = "a4" | "letter" | "a5" | "thermal";
export type CouponCardPrintSettings = {
  pageMarginMm: number;
  cardGapMm: number;
  showCutGuides: boolean;
};

export const DEFAULT_COUPON_CARD_PRINT_SETTINGS: CouponCardPrintSettings = {
  pageMarginMm: 8,
  cardGapMm: 4,
  showCutGuides: true,
};

export const COUPON_CARD_PAGE_LAYOUTS: Record<CouponCardPageLayout, {
  width: number;
  height: number;
  columns: number;
  rows: number;
}> = {
  a4: { width: 595.28, height: 841.89, columns: 2, rows: 3 },
  letter: { width: 612, height: 792, columns: 2, rows: 3 },
  a5: { width: 419.53, height: 595.28, columns: 2, rows: 2 },
  thermal: { width: 420, height: 260, columns: 1, rows: 1 },
};

async function couponBarcodeDataUrl(code: string): Promise<string> {
  const png = await bwipjs.toBuffer({
    bcid: "code128",
    text: code,
    scale: 3,
    height: 14,
    includetext: false,
    backgroundcolor: "FFFFFF",
  });
  return `data:image/png;base64,${Buffer.from(png).toString("base64")}`;
}

async function couponCardContent(data: CouponCardData): Promise<Content[]> {
  const width = 420;
  const theme = { ...DEFAULT_COUPON_CARD_THEME, ...data.theme };
  const barcode = await couponBarcodeDataUrl(data.code);
  const expiry = data.expiresAt
    ? new Date(data.expiresAt).toLocaleDateString("en-GB", { timeZone: "Asia/Bahrain" })
    : "No expiry";
  const logo = data.logoBase64
    ? { image: `data:image/png;base64,${data.logoBase64}`, fit: [74, 42] as [number, number], alignment: "left" as const }
    : { text: "M", fontSize: 26, bold: true, color: theme.accentColor, alignment: "left" as const };
  const titleSize = theme.style === "minimal" ? 17 : theme.style === "modern" ? 21 : 19;
  return [
      {
        columns: [
          logo,
          {
            stack: [
              { text: rtl(data.storeName), alignment: "right", fontSize: 12, bold: true, color: "#ffffff" },
              { text: "EXCLUSIVE CUSTOMER BENEFIT", alignment: "right", fontSize: 6, color: theme.accentColor, characterSpacing: 0.7 },
            ],
            width: "*",
          },
        ],
      },
      { text: rtl("بطاقة خصم خاصة"), alignment: "center", fontSize: titleSize, bold: true, color: theme.accentColor, margin: [0, 13, 0, 0] },
      { text: "SPECIAL DISCOUNT CARD", alignment: "center", fontSize: 8, color: "#d8e7f2", characterSpacing: 1.3, margin: [0, 0, 0, 8] },
      {
        stack: [
          { text: rtl("امسح الباركود لتطبيق الخصم مباشرة"), alignment: "center", fontSize: 9, bold: true, color: theme.primaryColor, margin: [0, 2, 0, 5] },
          { image: barcode, fit: [320, 58] as [number, number], alignment: "center" as const, margin: [8, 3, 8, 3] },
          { text: data.code, alignment: "center", fontSize: 11, bold: true, color: theme.primaryColor, characterSpacing: 1.6, margin: [0, 3, 0, 0] },
          { text: "SCAN TO APPLY DISCOUNT", alignment: "center", fontSize: 6.5, color: "#486581", characterSpacing: 0.8 },
        ],
        fillColor: theme.cardColor,
        margin: [42, 0, 42, 7],
      },
      {
        columns: [
          { stack: [{ text: rtl("رمز الخصم"), fontSize: 7, color: "#b9d2e4", alignment: "right" }, { text: data.code, fontSize: 15, bold: true, color: "#ffffff", characterSpacing: 1.6, alignment: "right" }], width: "*" },
          { stack: [{ text: rtl("صالح حتى"), fontSize: 7, color: "#b9d2e4", alignment: "left" }, { text: expiry, fontSize: 11, bold: true, color: "#ffffff", alignment: "left" }], width: 125 },
        ],
      },
      {
        columns: [
          { text: data.description ? rtl(data.description) : rtl("استمتع بتجربة تسوق مميزة معنا"), fontSize: 7.5, color: "#d8e7f2", alignment: "right", width: "*" },
          { text: data.minOrderTotal && data.minOrderTotal > 0 ? `${Number(data.minOrderTotal).toFixed(3)} BHD min.` : "No minimum", fontSize: 7, color: "#d8e7f2", alignment: "left", width: 125 },
        ],
        margin: [0, 7, 0, 0],
      },
      { text: [{ text: rtl("للاستخدام عند الدفع") }, { text: "  •  " }, { text: data.storePhone || "" }], alignment: "center", fontSize: 7, color: theme.accentColor, margin: [0, 12, 0, 0] },
    ];
}

/** محتوى مختصر للبطاقات الشبكية حتى تبقى النصوص والباركود داخل حدود كل بطاقة. */
async function couponGridCardContent(data: CouponCardData, width: number, height: number): Promise<Content[]> {
  const theme = { ...DEFAULT_COUPON_CARD_THEME, ...data.theme };
  const scale = Math.max(0.58, Math.min(1, width / 270, height / 245));
  const barcode = await couponBarcodeDataUrl(data.code);
  const expiry = data.expiresAt
    ? new Date(data.expiresAt).toLocaleDateString("en-GB", { timeZone: "Asia/Bahrain" })
    : "No expiry";
  const fs = (value: number) => Math.max(4.5, Number((value * scale).toFixed(1)));
  return [
    { text: rtl(data.storeName), alignment: "center", fontSize: fs(10), bold: true, color: theme.accentColor, noWrap: true },
    { text: rtl("بطاقة خصم خاصة"), alignment: "center", fontSize: fs(15), bold: true, color: theme.accentColor, margin: [0, fs(5), 0, 0] },
    { text: "SPECIAL DISCOUNT CARD", alignment: "center", fontSize: fs(5.5), color: "#d8e7f2", characterSpacing: 0.6, margin: [0, 0, 0, fs(4)] },
    { image: barcode, fit: [Math.max(130, width - 34), Math.max(28, fs(35))] as [number, number], alignment: "center" as const, margin: [0, fs(2), 0, fs(2)] },
    { text: data.code, alignment: "center", fontSize: fs(9), bold: true, color: theme.accentColor, characterSpacing: 0.8, noWrap: true },
    { text: rtl("امسح لتطبيق الخصم"), alignment: "center", fontSize: fs(6.5), color: "#d8e7f2", margin: [0, fs(2), 0, fs(4)] },
    { columns: [
      { stack: [{ text: rtl("صالح حتى"), fontSize: fs(5), color: "#b9d2e4" }, { text: expiry, fontSize: fs(7), bold: true, color: "#ffffff" }], width: "*" },
      { text: data.minOrderTotal && data.minOrderTotal > 0 ? `${Number(data.minOrderTotal).toFixed(3)} BHD min.` : "No minimum", fontSize: fs(5.5), color: "#d8e7f2", alignment: "right" as const, width: "auto" },
    ] },
    { text: data.description ? rtl(data.description) : rtl("استمتع بتجربة تسوق مميزة معنا"), fontSize: fs(6), color: "#d8e7f2", alignment: "center", noWrap: false, margin: [0, fs(4), 0, 0] },
  ];
}

function couponCardBackground(themeInput?: CouponCardTheme): Content {
  const theme = { ...DEFAULT_COUPON_CARD_THEME, ...themeInput };
  const decorations = theme.style === "minimal"
    ? [{ type: "line" as const, x1: 24, y1: 224, x2: 396, y2: 224, lineWidth: 1, lineColor: theme.accentColor, dash: { length: 3, space: 3 } }]
    : theme.style === "modern"
      ? [
          { type: "ellipse" as const, x: 382, y: 18, r1: 92, r2: 92, color: theme.primaryColor, fillOpacity: 0.78 },
          { type: "ellipse" as const, x: 28, y: 190, r1: 70, r2: 70, color: theme.accentColor, fillOpacity: 0.22 },
          { type: "line" as const, x1: 24, y1: 224, x2: 396, y2: 224, lineWidth: 2, lineColor: theme.accentColor },
        ]
      : [
          { type: "ellipse" as const, x: 382, y: 18, r1: 92, r2: 92, color: theme.primaryColor, fillOpacity: 0.9 },
          { type: "ellipse" as const, x: 28, y: 190, r1: 70, r2: 70, color: theme.primaryColor, fillOpacity: 0.85 },
          { type: "line" as const, x1: 24, y1: 224, x2: 396, y2: 224, lineWidth: 1, lineColor: theme.accentColor, dash: { length: 3, space: 3 } },
        ];
  return { canvas: [{ type: "rect", x: 0, y: 0, w: 420, h: 260, color: theme.backgroundColor }, ...decorations] };
}

/** بطاقة كوبون قابلة للطباعة — تصميم هدية راقٍ مع العربية والإنجليزية. */
export async function generateCouponCardPdf(data: CouponCardData): Promise<Buffer> {
  await loadFonts();
  const theme = data.theme ?? await getCouponCardTheme();
  const themedData = { ...data, theme };
  const doc: TDocumentDefinitions = {
    pageSize: { width: 420, height: 260 },
    pageMargins: [0, 0, 0, 0],
    background: couponCardBackground(theme),
    defaultStyle: { font: "Tajawal", color: "#ffffff" },
    content: [{ stack: await couponCardContent(themedData), margin: [24, 20, 24, 18] as [number, number, number, number] }],
  };
  const pm = pdfmake as unknown as { createPdf: (doc: TDocumentDefinitions) => { getBuffer: () => Promise<Uint8Array> } };
  const out = pm.createPdf(doc);
  return Buffer.from(await out.getBuffer());
}

/** ملف متعدد الصفحات، يوزع البطاقات على شبكة حسب حجم الورق المختار. */
export async function generateCouponCardsPdf(
  data: CouponCardData[],
  pageLayout: CouponCardPageLayout = "a4",
  printSettings: Partial<CouponCardPrintSettings> = {},
): Promise<Buffer> {
  await loadFonts();
  const defaultTheme = data[0]?.theme ?? await getCouponCardTheme();
  const themedData = data.map((coupon) => ({ ...coupon, theme: coupon.theme ?? defaultTheme }));
  const layout = COUPON_CARD_PAGE_LAYOUTS[pageLayout];
  const settings = { ...DEFAULT_COUPON_CARD_PRINT_SETTINGS, ...printSettings };
  const mm = (value: number) => value * 2.83465;
  const pageMargin = pageLayout === "thermal" ? 0 : mm(settings.pageMarginMm);
  const gap = pageLayout === "thermal" ? 0 : mm(settings.cardGapMm);
  const cardWidth = (layout.width - pageMargin * 2 - gap * (layout.columns - 1)) / layout.columns;
  const cardHeight = (layout.height - pageMargin * 2 - gap * (layout.rows - 1)) / layout.rows;
  const cardsPerPage = layout.columns * layout.rows;
  const pages = Array.from({ length: Math.ceil(themedData.length / cardsPerPage) }, (_, pageIndex) =>
    themedData.slice(pageIndex * cardsPerPage, (pageIndex + 1) * cardsPerPage)
  );
  const pageContent: Content[] = [];
  for (let pageIndex = 0; pageIndex < pages.length; pageIndex += 1) {
    const pageCards = pages[pageIndex];
    const cardContents = await Promise.all(pageCards.map((coupon: CouponCardData) => couponGridCardContent(coupon, cardWidth - 10, cardHeight - 10)));
    const rows: Content[][] = [];
    for (let rowIndex = 0; rowIndex < layout.rows; rowIndex += 1) {
      const row: Content[] = [];
      for (let columnIndex = 0; columnIndex < layout.columns; columnIndex += 1) {
        const index = rowIndex * layout.columns + columnIndex;
        row.push({
          stack: cardContents[index] ?? [],
          margin: [gap / 2 + 5, gap / 2 + 5, gap / 2 + 5, gap / 2 + 5] as [number, number, number, number],
          fillColor: defaultTheme.backgroundColor,
        } as Content);
      }
      rows.push(row);
    }
    pageContent.push({
      table: {
        widths: Array.from({ length: layout.columns }, () => cardWidth),
        heights: Array.from({ length: layout.rows }, () => cardHeight),
        body: rows,
      },
      layout: {
        hLineWidth: () => settings.showCutGuides ? 0.45 : 0,
        vLineWidth: () => settings.showCutGuides ? 0.45 : 0,
        hLineColor: () => settings.showCutGuides ? "#94a3b8" : "#ffffff",
        vLineColor: () => settings.showCutGuides ? "#94a3b8" : "#ffffff",
        hLineStyle: () => settings.showCutGuides ? { dash: { length: 2, space: 2 } } : undefined,
        vLineStyle: () => settings.showCutGuides ? { dash: { length: 2, space: 2 } } : undefined,
      },
      ...(pageIndex > 0 ? { pageBreak: "before" as const } : {}),
    } as Content);
  }
  const doc: TDocumentDefinitions = {
    pageSize: { width: layout.width, height: layout.height },
    pageMargins: [pageMargin, pageMargin, pageMargin, pageMargin],
    defaultStyle: { font: "Tajawal", color: "#ffffff" },
    content: pageContent,
  };
  const pm = pdfmake as unknown as { createPdf: (doc: TDocumentDefinitions) => { getBuffer: () => Promise<Uint8Array> } };
  const out = pm.createPdf(doc);
  return Buffer.from(await out.getBuffer());
}

/** رفع فاتورة إلى S3 وإرجاع المسار */
export async function uploadInvoicePdf(orderNumber: string, pdf: Buffer) {
  return storagePut(`invoices/${orderNumber}.pdf`, pdf, "application/pdf");
}

export type PurchaseInvoicePdfData = {
  invoiceNumber: string;
  reference: string;
  createdAt: Date;
  storeName: string;
  storePhone?: string | null;
  storeAddress?: string | null;
  taxNumber?: string | null;
  logoBase64?: string | null;
  supplierName?: string | null;
  supplierPhone?: string | null;
  items: Array<{ productName: string; quantity: number; receivedQuantity: number; purchaseUnitLabel?: string | null; unitCost?: string | number | null }>;
  status: string;
};

/** فاتورة مشتريات رسمية ثنائية اللغة، تُنشأ عند تحويل أمر التوريد المكتمل. */
export async function generatePurchaseInvoicePdf(data: PurchaseInvoicePdfData): Promise<Buffer> {
  await loadFonts();
  const total = data.items.reduce((sum, item) => sum + Number(item.unitCost ?? 0) * item.quantity, 0);
  const receivedTotal = data.items.reduce((sum, item) => sum + Number(item.unitCost ?? 0) * item.receivedQuantity, 0);
  const date = new Date(data.createdAt).toLocaleString("en-GB", { timeZone: "Asia/Bahrain", dateStyle: "short", timeStyle: "short" });
  const rows = data.items.map((item) => [
    { text: fmt(Number(item.unitCost ?? 0) * item.quantity), alignment: "center" as const },
    { text: fmt(Number(item.unitCost ?? 0)), alignment: "center" as const },
    { text: `${item.receivedQuantity}/${item.quantity}${item.purchaseUnitLabel ? `\n${rtl(item.purchaseUnitLabel)}` : ""}`, alignment: "center" as const },
    { text: rtl(item.productName), alignment: "right" as const },
  ]);
  const line = (label: string, value: string, bold = false) => ({ columns: [{ text: value, alignment: "left" as const, bold }, { text: rtl(label), alignment: "right" as const, bold }], margin: [0, 3, 0, 3] as [number, number, number, number] });
  const doc: TDocumentDefinitions = {
    pageSize: "A4",
    pageMargins: [42, 36, 42, 42],
    defaultStyle: { font: "Tajawal", fontSize: 9, color: "#172033" },
    content: [
      { columns: [data.logoBase64 ? { image: `data:image/png;base64,${data.logoBase64}`, fit: [72, 72], width: 82 } : { text: "", width: 82 }, { stack: [{ text: rtl(data.storeName), alignment: "center", fontSize: 22, bold: true, color: BRAND.primaryDark }, data.storeAddress ? { text: rtl(data.storeAddress), alignment: "center", fontSize: 9, color: BRAND.muted } : ""] }], columnGap: 8, margin: [0, 0, 0, 3] },
      { text: rtl("فاتورة مشتريات | PURCHASE INVOICE"), alignment: "center", fontSize: 12, bold: true, color: BRAND.primary },
      { text: [data.taxNumber ? rtl(`الرقم الضريبي: ${data.taxNumber}`) : "", data.storePhone ? `  |  ${data.storePhone}` : ""], alignment: "center", color: BRAND.muted, margin: [0, 4, 0, 14] },
      { canvas: [{ type: "line", x1: 0, y1: 0, x2: 510, y2: 0, lineWidth: 2, lineColor: BRAND.primary }] },
      { columns: [{ stack: [line("رقم الفاتورة | Invoice No.", data.invoiceNumber, true), line("المرجع | Reference", data.reference), line("التاريخ | Date", date)] }, { stack: [line("المورد | Supplier", data.supplierName || "غير محدد", true), line("الهاتف | Phone", data.supplierPhone || "—"), line("الحالة | Status", data.status === "received" ? "مستلم | Received" : data.status)] }], columnGap: 24, margin: [0, 14, 0, 16] },
      { table: { headerRows: 1, widths: ["auto", "auto", 58, "*"], body: [[{ text: rtl("الإجمالي | Total"), bold: true, alignment: "center" }, { text: rtl("تكلفة الوحدة | Unit Cost"), bold: true, alignment: "center" }, { text: rtl("المستلم/المطلوب | Received/Ordered"), bold: true, alignment: "center" }, { text: rtl("الصنف | Item"), bold: true, alignment: "right" }], ...rows] }, layout: { fillColor: (row: number) => row === 0 ? BRAND.light : row % 2 ? "#ffffff" : "#f8fafc", hLineColor: () => BRAND.border, vLineColor: () => "#e2e8f0", paddingLeft: () => 8, paddingRight: () => 8, paddingTop: () => 7, paddingBottom: () => 7 } },
      { stack: [line("إجمالي الطلب | Ordered total", fmt(total)), line("قيمة المستلم | Received value", fmt(receivedTotal)), { canvas: [{ type: "line", x1: 0, y1: 0, x2: 510, y2: 0, lineWidth: 1, lineColor: BRAND.border }] }, line("الإجمالي المستحق | Total", fmt(receivedTotal), true)], margin: [0, 16, 0, 0] },
      { text: rtl("تم إنشاء هذه الفاتورة رسمياً من أمر شراء مكتمل الاستلام. | This invoice was generated from a fully received purchase order."), alignment: "center", fontSize: 8, color: BRAND.muted, margin: [0, 28, 0, 0] },
    ],
  };
  const pm = pdfmake as unknown as { createPdf: (definition: TDocumentDefinitions) => { getBuffer: () => Promise<Uint8Array> } };
  return Buffer.from(await pm.createPdf(doc).getBuffer());
}

export async function uploadPurchaseInvoicePdf(invoiceNumber: string, pdf: Buffer) {
  return storagePut(`purchase-invoices/${invoiceNumber}.pdf`, pdf, "application/pdf");
}

export type ShiftDailyReportData = {
  reportNumber: string;
  createdAt: Date;
  storeName: string;
  storePhone?: string | null;
  storeAddress?: string | null;
  logoBase64?: string | null;
  terminalName: string;
  cashierName: string;
  openedAt: Date;
  openingBalance: number;
  closingBalance: number;
  closingNote?: string | null;
  salesCount: number;
  subtotal: number;
  discountTotal: number;
  total: number;
  cashTotal: number;
  benefitTotal: number;
  cardTotal: number;
  transferTotal: number;
  giftTotal: number;
  deferredTotal: number;
  paidTotal: number;
  changeTotal: number;
};

/** سجل اليومية لنقطة البيع: يعرض بيانات الوردية الفعلية ومطابقة النقدية بصيغة قابلة للطباعة. */
export async function generateShiftDailyReportPdf(data: ShiftDailyReportData): Promise<Buffer> {
  await loadFonts();
  const [mposLogoBase64, mposPrintBranding] = await Promise.all([
    fetchLogoBase64(MPOS_LOGO_URL),
    getMposPrintBranding(),
  ]);
  const formatDate = (date: Date) => {
    const bh = new Date(date.toLocaleString("en-US", { timeZone: "Asia/Bahrain" }));
    const pad = (value: number) => String(value).padStart(2, "0");
    return `${pad(bh.getDate())}/${pad(bh.getMonth() + 1)}/${bh.getFullYear()} ${pad(bh.getHours())}:${pad(bh.getMinutes())}`;
  };
  const expectedCash = data.openingBalance + data.cashTotal;
  const cashDifference = data.closingBalance - expectedCash;
  const value = (amount: number) => fmt(Number(amount || 0));
  const row = (label: string, amount: number, tone: "neutral" | "sale" | "return" | "payment" = "neutral") => [
    {
      text: rtl(label),
      alignment: "right" as const,
      fillColor: tone === "sale" ? "#f5f7f9" : tone === "return" ? "#fee2e2" : tone === "payment" ? "#fefce8" : "#ffffff",
      margin: [8, 4, 8, 4] as [number, number, number, number],
    },
    {
      text: value(amount),
      alignment: "center" as const,
      bold: true,
      fillColor: tone === "sale" ? "#f5f7f9" : tone === "return" ? "#fee2e2" : tone === "payment" ? "#fefce8" : "#ffffff",
      margin: [8, 4, 8, 4] as [number, number, number, number],
    },
  ];
  const section = (label: string, amount: number, fillColor: string) => [
    {
      text: rtl(label),
      alignment: "right" as const,
      bold: true,
      fillColor,
      margin: [8, 5, 8, 5] as [number, number, number, number],
    },
    {
      text: value(amount),
      alignment: "center" as const,
      bold: true,
      fillColor,
      margin: [8, 5, 8, 5] as [number, number, number, number],
    },
  ];
  const doc: TDocumentDefinitions = {
    pageSize: "A4",
    pageMargins: [32, 36, 32, 38],
    defaultStyle: { font: "Tajawal", fontSize: 9, alignment: "right" },
    background: () => ({
      canvas: [
        { type: "rect", x: 0, y: 0, w: 595.28, h: 8, color: BRAND.primary },
        { type: "rect", x: 0, y: 8, w: 595.28, h: 2, color: BRAND.border },
      ],
    }),
    footer: (page, pages) => ({
      text: rtl(`MPos — سجل يومية إلكتروني — صفحة ${page} من ${pages}`),
      alignment: "center",
      fontSize: 7,
      color: BRAND.muted,
      margin: [0, 8, 0, 0],
    }),
    content: [
      makeMposPrintIdentity(mposLogoBase64, mposPrintBranding),
      {
        columns: [
          data.logoBase64 ? { image: `data:image/png;base64,${data.logoBase64}`, fit: [112, 58] as [number, number], width: 120 } : { text: "", width: 120 },
          {
            stack: [
              { text: rtl(data.storeName), bold: true, fontSize: 17, color: "#1f2937", alignment: "right" as const },
              data.storeAddress ? { text: rtl(data.storeAddress), fontSize: 8, color: BRAND.muted, alignment: "right" as const } : "",
              data.storePhone ? { text: rtl(`هاتف: ${data.storePhone}`), fontSize: 8, color: BRAND.muted, alignment: "right" as const } : "",
            ],
          },
        ],
        margin: [0, 0, 0, 8],
      },
      { text: rtl("تقرير السجل اليومي — MPos"), bold: true, fontSize: 15, color: BRAND.primaryDark, alignment: "center" as const, margin: [0, 2, 0, 2] },
      { text: [{ text: data.reportNumber }, { text: "  " }, { text: rtl("رقم السجل:") }], bold: true, color: BRAND.primaryDark, alignment: "center" as const, margin: [0, 0, 0, 9] },
      {
        table: {
          widths: ["*", 125],
          body: [
            [{ text: rtl(`المحطة: ${data.terminalName}`), alignment: "right" as const }, { text: rtl("المستخدم"), bold: true, alignment: "right" as const, fillColor: "#f8fafc" }],
            [{ text: rtl(data.cashierName), alignment: "right" as const }, { text: rtl("اسم المستخدم"), bold: true, alignment: "right" as const, fillColor: "#f8fafc" }],
            [{ text: formatDate(data.openedAt), alignment: "right" as const }, { text: rtl("وقت الافتتاح"), bold: true, alignment: "right" as const, fillColor: "#f8fafc" }],
            [{ text: formatDate(data.createdAt), alignment: "right" as const }, { text: rtl("وقت إنشاء السجل"), bold: true, alignment: "right" as const, fillColor: "#f8fafc" }],
          ],
        },
        layout: { hLineColor: () => "#d6dee3", vLineColor: () => "#d6dee3", paddingTop: () => 4, paddingBottom: () => 4 },
        margin: [0, 0, 0, 10],
      },
      {
        table: {
          widths: ["*", 150],
          body: [
            section("نقدي الصندوق", data.closingBalance, "#fefce8"),
            row("النقد الافتتاحي", data.openingBalance, "payment"),
            row("المبيعات النقدية", data.cashTotal, "payment"),
            row("النقد المتوقع", expectedCash, "payment"),
            row("النقد الفعلي عند الإغلاق", data.closingBalance, "payment"),
            row("فرق المطابقة", cashDifference, "payment"),
            section(`المبيعات (${data.salesCount})`, data.total, "#f5f7f9"),
            row("صافي المبيعات قبل الخصم", data.subtotal, "sale"),
            row("الخصومات", data.discountTotal, "sale"),
            row("إجمالي المبيعات", data.total, "sale"),
            section("المرتجعات المسجلة (0)", 0, "#fee2e2"),
            row("صافي المرتجعات", 0, "return"),
            section("المدفوعات", data.paidTotal, "#fefce8"),
            row("مجموع النقد", data.cashTotal, "payment"),
            row("بنفت وبطاقات إلكترونية", data.benefitTotal + data.cardTotal, "payment"),
            row("حوالات وبطاقات هدايا", data.transferTotal + data.giftTotal, "payment"),
            row("مبيعات آجلة", data.deferredTotal, "payment"),
            row("الباقي المعاد للعملاء", data.changeTotal, "payment"),
          ],
        },
        layout: { hLineColor: () => "#d6dee3", vLineColor: () => "#d6dee3", paddingLeft: () => 0, paddingRight: () => 0 },
      },
      { text: rtl("ملاحظات"), bold: true, margin: [0, 12, 0, 4] as [number, number, number, number] },
      {
        text: rtl(data.closingNote?.trim() || "لا توجد ملاحظات مسجلة."),
        fillColor: "#f5f5f5",
        color: "#475569",
        margin: [8, 8, 8, 48] as [number, number, number, number],
      },
    ],
  };
  const pm = pdfmake as unknown as { createPdf: (definition: TDocumentDefinitions) => { getBuffer: () => Promise<Uint8Array> } };
  return Buffer.from(await pm.createPdf(doc).getBuffer());
}

export async function uploadShiftDailyReportPdf(reportNumber: string, pdf: Buffer) {
  return storagePut(`shift-daily-reports/${reportNumber}.pdf`, pdf, "application/pdf");
}

// كاش لشعار المتجر المحوَّل (base64 PNG) حسب رابط المصدر لتفادي إعادة التحويل لكل فاتورة
let cachedLogo: { sourceUrl: string; base64: string } | null = null;

/**
 * جلب شعار المتجر من رابطه (كما هو مخزن في إعدادات app_logo_url)
 * وتحويله إلى PNG base64 صالح لـ pdfmake (يدعم PNG/JPEG فقط).
 * يعيد null عند غياب الشعار أو فشل الجلب/التحويل — الفاتورة تعمل دونه.
 */
export async function fetchLogoBase64(logoUrl: string | null | undefined): Promise<string | null> {
  if (!logoUrl || !logoUrl.trim()) return null;
  const url = logoUrl.trim();
  if (cachedLogo && cachedLogo.sourceUrl === url) return cachedLogo.base64;
  try {
    // الرابط المخزن قد يكون مسار /manus-storage/... نسبياً — نحوله لرابط موقّع من S3
    let fetchUrl = url;
    if (!/^https?:\/\//i.test(url)) {
      const key = url.replace(/^\/?manus-storage\//, "").replace(/^\//, "");
      fetchUrl = await storageGetSignedUrl(key);
    }
    const res = await fetch(fetchUrl);
    if (!res.ok) return null;
    const raw = Buffer.from(await res.arrayBuffer());
    // تحويل أي صيغة (webp/svg/jpg/png) إلى PNG بحجم مناسب للترويسة
    const { default: sharp } = await import("sharp");
    const png = await sharp(raw, { density: 300 })
      .resize(256, 256, { fit: "inside", withoutEnlargement: true })
      .png()
      .toBuffer();
    const base64 = png.toString("base64");
    cachedLogo = { sourceUrl: url, base64 };
    return base64;
  } catch (err) {
    console.warn("[Invoice] logo fetch/convert failed:", err);
    return null;
  }
}

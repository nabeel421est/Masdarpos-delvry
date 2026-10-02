// مولد فاتورة PDF بالعربية لطلبات المتجر — pdfmake مع خط Cairo
// يُحمَّل الخط من تخزين S3 عند أول استخدام ويُخزَّن مؤقتاً في الذاكرة
// pdfmake 0.3: واجهة singleton مع virtual-fs — نسجل الخطوط في نظام ملفات افتراضي
// eslint-disable-next-line @typescript-eslint/no-require-imports
import pdfmake from "pdfmake";
import type { TDocumentDefinitions, Content } from "pdfmake/interfaces";
import { getMposPrintBranding, type MposPrintBranding } from "./mposPrintBranding";
import { storagePut, storageGetSignedUrl } from "./storage";

// مسارات الخطوط في تخزين المشروع (رُفعت عبر manus-upload-file --webdev)
const FONT_REGULAR_KEY = "Cairo-Regular_48b61ae8.ttf";
const FONT_BOLD_KEY = "Cairo-Bold_9116508c.ttf";

let fontsLoaded = false;

async function fetchBuffer(url: string): Promise<Buffer> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`font fetch failed: ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

async function loadFonts() {
  if (fontsLoaded) return;
  const [regUrl, boldUrl] = await Promise.all([
    storageGetSignedUrl(FONT_REGULAR_KEY),
    storageGetSignedUrl(FONT_BOLD_KEY),
  ]);
  const [regular, bold] = await Promise.all([fetchBuffer(regUrl), fetchBuffer(boldUrl)]);
  const pm = pdfmake as unknown as {
    virtualfs?: { writeFileSync: (p: string, d: Buffer | ArrayBuffer | string) => void };
    setFonts: (fonts: Record<string, Record<string, string | Buffer>>) => void;
    setLocalAccessPolicy?: (cb: (p: string) => boolean) => void;
    setUrlAccessPolicy?: (cb: (u: string) => boolean) => void;
  };
  // pdfmake 0.3: يجب كتابة الخطوط في نظام الملفات الافتراضي وتمرير أسماء الملفات
  if (!pm.virtualfs) throw new Error("pdfmake virtualfs unavailable");
  pm.virtualfs.writeFileSync("Cairo-Regular.ttf", regular);
  pm.virtualfs.writeFileSync("Cairo-Bold.ttf", bold);
  pm.setFonts({
    Cairo: {
      normal: "Cairo-Regular.ttf",
      bold: "Cairo-Bold.ttf",
      italics: "Cairo-Regular.ttf",
      bolditalics: "Cairo-Bold.ttf",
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

  const doc: TDocumentDefinitions = {
    pageSize: "A4",
    pageMargins: [40, 52, 40, 50],
    defaultStyle: { font: "Cairo", fontSize: 10, alignment: "right" },
    // شريط علوي بلون الهوية على امتداد عرض الصفحة
    background: () => ({
      canvas: [
        { type: "rect", x: 0, y: 0, w: 595.28, h: 10, color: BRAND.primary },
        { type: "rect", x: 0, y: 10, w: 595.28, h: 3, color: BRAND.border },
      ],
    }),
    footer: {
      text: rtl("شكراً لتسوقكم معنا — فاتورة مولدة إلكترونياً"),
      alignment: "center",
      fontSize: 8,
      color: BRAND.muted,
      margin: [0, 10, 0, 0],
    },
    content: [
      // الترويسة
      makeMposPrintIdentity(mposLogoBase64, mposPrintBranding),
      {
        columns: [
          data.logoBase64
            ? { image: `data:image/png;base64,${data.logoBase64}`, fit: [64, 64] as [number, number], alignment: "left" as const, width: 70 }
            : { text: "", width: 70 },
          [
            { text: rtl(data.storeName), fontSize: 18, bold: true, color: BRAND.primaryDark, alignment: "right" as const },
            data.storeAddress ? { text: rtl(data.storeAddress), fontSize: 9, color: BRAND.muted, alignment: "right" as const } : "",
            { text: rtl(`هاتف التواصل: ${data.storePhone || "غير محدد"}`), fontSize: 9, color: BRAND.muted, alignment: "right" as const },
            { text: rtl(`الرقم الضريبي: ${data.taxNumber || "غير محدد"}`), fontSize: 10, bold: true, color: BRAND.primaryDark, alignment: "right" as const },
          ],
        ],
        margin: [0, 0, 0, 12],
      },
      { canvas: [{ type: "line", x1: 0, y1: 0, x2: 515, y2: 0, lineWidth: 2, lineColor: BRAND.primary }], margin: [0, 0, 0, 12] },
      // عنوان الفاتورة ورقمها
      {
        columns: [
          [
            { text: rtl(`التاريخ: ${dateStr}`), fontSize: 9, color: BRAND.mutedDark, alignment: "left" as const },
          ],
          [
            { text: rtl("فاتورة طلب"), fontSize: 15, bold: true, alignment: "right" as const },
            {
              // أجزاء منفصلة: المعرف اللاتيني يُعرض كما هو دون معالجة عكس
              text: [{ text: data.orderNumber + "  " }, { text: rtl("رقم الطلب:") }],
              fontSize: 11,
              color: BRAND.primary,
              bold: true,
              alignment: "right" as const,
            },
          ],
        ],
        margin: [0, 0, 0, 12],
      },
      // بيانات العميل
      {
        table: {
          widths: ["*"],
          body: [
            [
              {
                stack: [
                  { text: rtl("بيانات العميل"), bold: true, fontSize: 11, margin: [0, 0, 0, 4] as [number, number, number, number] },
                  { text: rtl(`الاسم: ${data.customerName}`) },
                  { text: rtl(`الهاتف: ${data.customerPhone}`) },
                  {
                    text:
                      data.fulfillmentType === "pickup"
                        ? rtl("طريقة الاستلام: استلام من المحل")
                        : rtl(`عنوان التوصيل: ${data.deliveryAddress || "-"}`),
                  },
                  { text: rtl(`وسيلة الدفع: ${PAYMENT_LABELS[data.paymentMethod] || data.paymentMethod}`) },
                ],
                fillColor: BRAND.light,
                margin: [10, 8, 10, 8] as [number, number, number, number],
              },
            ],
          ],
        },
        layout: "noBorders",
        margin: [0, 0, 0, 14],
      },
      // تفاصيل وسائل الدفع: يظهر كل سطر بمبلغ مستقل ورقم التفويض عند وجوده.
      {
        table: {
          headerRows: 1,
          widths: [150, 105, "*"],
          body: [
            [
              { text: rtl("رقم التفويض"), bold: true, alignment: "center" as const, fillColor: BRAND.primary, color: "#ffffff" },
              { text: rtl("المبلغ المدفوع"), bold: true, alignment: "center" as const, fillColor: BRAND.primary, color: "#ffffff" },
              { text: rtl("وسيلة الدفع"), bold: true, alignment: "right" as const, fillColor: BRAND.primary, color: "#ffffff" },
            ],
            ...paymentRows,
            [
              { text: "", alignment: "center" as const },
              { text: fmt(printablePaymentLines.reduce((sum, line) => sum + line.amount, 0)), alignment: "center" as const, bold: true, color: BRAND.primaryDark },
              { text: rtl("إجمالي الدفعات"), alignment: "right" as const, bold: true, color: BRAND.primaryDark },
            ],
          ],
        },
        layout: {
          hLineWidth: () => 0.5,
          vLineWidth: () => 0.5,
          hLineColor: () => BRAND.border,
          vLineColor: () => BRAND.border,
          paddingTop: () => 5,
          paddingBottom: () => 5,
        },
        margin: [0, 0, 0, 14],
      },
      // جدول الأصناف
      {
        table: {
          headerRows: 1,
          widths: [72, 62, 72, 45, "*"],
          body: [
            [
              { text: rtl("الإجمالي"), bold: true, alignment: "center" as const, fillColor: BRAND.primary, color: "#ffffff" },
              { text: rtl("الضريبة"), bold: true, alignment: "center" as const, fillColor: BRAND.primary, color: "#ffffff" },
              { text: rtl("سعر الوحدة"), bold: true, alignment: "center" as const, fillColor: BRAND.primary, color: "#ffffff" },
              { text: rtl("الكمية"), bold: true, alignment: "center" as const, fillColor: BRAND.primary, color: "#ffffff" },
              { text: rtl("الصنف"), bold: true, alignment: "right" as const, fillColor: BRAND.primary, color: "#ffffff" },
            ],
            ...itemRows,
          ],
        },
        layout: {
          hLineWidth: () => 0.5,
          vLineWidth: () => 0.5,
          hLineColor: () => BRAND.border,
          vLineColor: () => BRAND.border,
          paddingTop: () => 5,
          paddingBottom: () => 5,
        },
        margin: [0, 0, 0, 14],
      },
      // الإجماليات
      {
        columns: [
          { width: "*", text: "" },
          { width: 240, stack: totalsRows },
        ],
      },
      ...((data.earnedPoints ?? 0) > 0
        ? [
            {
              table: {
                widths: ["*"],
                body: [[
                  {
                    text: rtl(`+ ${data.earnedPoints} نقطة مكتسبة من هذه العملية | + ${data.earnedPoints} points earned from this purchase\nرصيد نقاطك الحالي: ${data.pointsBalance ?? 0} نقطة | Your updated points balance: ${data.pointsBalance ?? 0} points\nاستمر في التسوق للاستفادة من مكافآتك القادمة | Keep shopping to unlock more rewards`),
                    alignment: "center" as const,
                    color: "#166534",
                    bold: true,
                    fontSize: 9,
                    margin: [8, 7, 8, 7] as [number, number, number, number],
                  },
                ]],
              },
              layout: {
                hLineWidth: () => 0,
                vLineWidth: () => 0,
                fillColor: () => "#ecfdf5",
              },
              margin: [0, 12, 0, 0] as [number, number, number, number],
            } as Content,
          ]
        : []),
      ...(data.notes
        ? [
            {
              text: rtl(`ملاحظات: ${data.notes}`),
              fontSize: 9,
              color: BRAND.muted,
              margin: [0, 14, 0, 0] as [number, number, number, number],
            } as Content,
          ]
        : []),
    ],
  };

  const pm = pdfmake as unknown as {
    createPdf: (doc: TDocumentDefinitions) => { getBuffer: () => Promise<Uint8Array> };
  };
  const out = pm.createPdf(doc);
  const buf = await out.getBuffer();
  return Buffer.from(buf);
}

/** رفع فاتورة إلى S3 وإرجاع المسار */
export async function uploadInvoicePdf(orderNumber: string, pdf: Buffer) {
  return storagePut(`invoices/${orderNumber}.pdf`, pdf, "application/pdf");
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
    defaultStyle: { font: "Cairo", fontSize: 9, alignment: "right" },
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

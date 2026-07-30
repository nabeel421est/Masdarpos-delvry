// مولد فاتورة PDF بالعربية لطلبات المتجر — pdfmake مع خط Cairo
// يُحمَّل الخط من تخزين S3 عند أول استخدام ويُخزَّن مؤقتاً في الذاكرة
// pdfmake 0.3: واجهة singleton مع virtual-fs — نسجل الخطوط في نظام ملفات افتراضي
// eslint-disable-next-line @typescript-eslint/no-require-imports
import pdfmake from "pdfmake";
import type { TDocumentDefinitions, Content } from "pdfmake/interfaces";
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
};

export type InvoiceData = {
  orderNumber: string;
  createdAt: Date;
  storeName: string;
  storePhone?: string | null;
  storeAddress?: string | null;
  logoBase64?: string | null;
  customerName: string;
  customerPhone: string;
  deliveryAddress?: string | null;
  fulfillmentType: "delivery" | "pickup";
  paymentMethod: string;
  items: InvoiceItem[];
  subtotal: number;
  deliveryFee: number;
  couponCode?: string | null;
  couponDiscount: number;
  grandTotal: number;
  notes?: string | null;
};

const fmt = (n: number) => `${n.toFixed(3)} د.ب`;

const PAYMENT_LABELS: Record<string, string> = {
  cash: "نقداً عند الاستلام",
  card: "بطاقة (شبكة)",
  benefit: "بنفت",
  deferred: "دفع آجل",
};

export async function generateInvoicePdf(data: InvoiceData): Promise<Buffer> {
  await loadFonts();

  const itemRows = data.items.map((it) => [
    { text: fmt(it.lineTotal), alignment: "center" as const },
    { text: fmt(it.unitPrice), alignment: "center" as const },
    { text: String(it.qty), alignment: "center" as const },
    { text: rtl(it.name), alignment: "right" as const },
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
        { color: "#16a34a" }
      )
    );
  }
  totalsRows.push({ canvas: [{ type: "line", x1: 0, y1: 4, x2: 200, y2: 4, lineWidth: 1, lineColor: "#cbd5e1" }], alignment: "left" });
  totalsRows.push(totalLine(rtl("الإجمالي المستحق"), fmt(data.grandTotal), { bold: true }));

  // تنسيق التاريخ يدوياً بأرقام لاتينية لتفادي مشاكل الاتجاه
  const bh = new Date(data.createdAt.toLocaleString("en-US", { timeZone: "Asia/Bahrain" }));
  const pad2 = (n: number) => String(n).padStart(2, "0");
  const dateStr = `${pad2(bh.getDate())}/${pad2(bh.getMonth() + 1)}/${bh.getFullYear()} ${pad2(bh.getHours())}:${pad2(bh.getMinutes())}`;

  const doc: TDocumentDefinitions = {
    pageSize: "A4",
    pageMargins: [40, 40, 40, 50],
    defaultStyle: { font: "Cairo", fontSize: 10, alignment: "right" },
    footer: {
      text: rtl("شكراً لتسوقكم معنا — فاتورة مولدة إلكترونياً"),
      alignment: "center",
      fontSize: 8,
      color: "#94a3b8",
      margin: [0, 10, 0, 0],
    },
    content: [
      // الترويسة
      {
        columns: [
          data.logoBase64
            ? { image: `data:image/png;base64,${data.logoBase64}`, width: 56, alignment: "left" as const }
            : { text: "", width: 56 },
          [
            { text: rtl(data.storeName), fontSize: 18, bold: true, alignment: "right" as const },
            data.storeAddress ? { text: rtl(data.storeAddress), fontSize: 9, color: "#64748b", alignment: "right" as const } : "",
            data.storePhone ? { text: rtl(`هاتف: ${data.storePhone}`), fontSize: 9, color: "#64748b", alignment: "right" as const } : "",
          ],
        ],
        margin: [0, 0, 0, 12],
      },
      { canvas: [{ type: "line", x1: 0, y1: 0, x2: 515, y2: 0, lineWidth: 2, lineColor: "#0f766e" }], margin: [0, 0, 0, 12] },
      // عنوان الفاتورة ورقمها
      {
        columns: [
          [
            { text: rtl(`التاريخ: ${dateStr}`), fontSize: 9, color: "#475569", alignment: "left" as const },
          ],
          [
            { text: rtl("فاتورة طلب"), fontSize: 15, bold: true, alignment: "right" as const },
            {
              // أجزاء منفصلة: المعرف اللاتيني يُعرض كما هو دون معالجة عكس
              text: [{ text: data.orderNumber + "  " }, { text: rtl("رقم الطلب:") }],
              fontSize: 11,
              color: "#0f766e",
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
                fillColor: "#f8fafc",
                margin: [10, 8, 10, 8] as [number, number, number, number],
              },
            ],
          ],
        },
        layout: "noBorders",
        margin: [0, 0, 0, 14],
      },
      // جدول الأصناف
      {
        table: {
          headerRows: 1,
          widths: [80, 80, 45, "*"],
          body: [
            [
              { text: rtl("الإجمالي"), bold: true, alignment: "center" as const, fillColor: "#0f766e", color: "#ffffff" },
              { text: rtl("سعر الوحدة"), bold: true, alignment: "center" as const, fillColor: "#0f766e", color: "#ffffff" },
              { text: rtl("الكمية"), bold: true, alignment: "center" as const, fillColor: "#0f766e", color: "#ffffff" },
              { text: rtl("الصنف"), bold: true, alignment: "right" as const, fillColor: "#0f766e", color: "#ffffff" },
            ],
            ...itemRows,
          ],
        },
        layout: {
          hLineWidth: () => 0.5,
          vLineWidth: () => 0.5,
          hLineColor: () => "#e2e8f0",
          vLineColor: () => "#e2e8f0",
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
      ...(data.notes
        ? [
            {
              text: rtl(`ملاحظات: ${data.notes}`),
              fontSize: 9,
              color: "#64748b",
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

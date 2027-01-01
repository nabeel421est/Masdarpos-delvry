import { calculateClassifiedTax, type TaxMode } from "../services/taxEngine";
import { num, text } from "./client";

const round = (value: number, digits = 3) => Number((Math.round((value + Math.sign(value) * Number.EPSILON) * 10 ** digits) / 10 ** digits).toFixed(digits));
/** توقيت البحرين بالصيغة التي يطلبها Smartlife. */
export const bahrainTime = (date: Date) => new Date(date.getTime() + 3 * 3_600_000).toISOString().slice(0, 19).replace("T", " ");
/** أرقام برنامج كاشير Smartlife تبدأ من 1، فنبدأ بعيداً عنها حتى لا يعدّ فاتورتنا مكررة. */
export const externalId = (saleId: number) => 900_000_000 + saleId;

export type SaleItem = {
  productId?: number | null; name?: string; nameEn?: string | null; quantity?: number; qty?: number; baseQuantity?: number | null;
  lineTotal?: number; taxCategory?: "vat" | "excise" | "exempt" | null; taxType?: "inclusive" | "exclusive" | "exempt" | null;
};
export type RemoteProduct = { id: string; code: string; unit?: string; type?: string };
export type PaymentMap = Record<string, string>;
export type TaxModes = { vat: TaxMode; excise: TaxMode };
export const parseList = <T>(raw: string | null | undefined): T[] => {
  try {
    const value: unknown = JSON.parse(raw || "[]");
    return Array.isArray(value) ? (value as T[]) : [];
  } catch {
    return [];
  }
};

function line(item: SaleItem, product: RemoteProduct, taxes: TaxModes, taxRateIds: Record<string, string>) {
  const quantity = num(item.baseQuantity ?? item.quantity ?? item.qty);
  const category = item.taxCategory ?? "vat";
  const amount = num(item.lineTotal);
  const tax = calculateClassifiedTax([{ amount, taxCategory: category, taxType: item.taxType }], taxes);
  const taxAmount = category === "excise" ? tax.excise.taxAmount : tax.vat.taxAmount;
  const gross = item.taxType === "exclusive" ? amount + taxAmount : amount;
  const rate = taxAmount > 0 ? num(taxes[category === "excise" ? "excise" : "vat"].rate) : 0;
  // التجزئة إلى الوحدة الأساسية قد تعطي كسراً طويلاً، فنبقي ست خانات حتى يساوي المجموع قيمة السطر.
  const price = String(round(gross / quantity, 6));
  return {
    gross, tax: taxAmount,
    remote: {
      id: product.id, option_id: "0", barcode: product.code, name: text(item.name) || product.code, english_name: text(item.nameEn), symbol: "", type: product.type || "standard", base_product_id: "0", price_unit_id: "0",
      price, base_unit_price: price, net_unit_price: String(round((gross - taxAmount) / quantity, 6)), quantity: String(quantity), unit: product.unit || "1",
      tax: `${rate}%`, total_tax: String(round(taxAmount, 4)), comment: "", tax_rate_id: taxRateIds[String(rate)] ?? "0",
      item_order_discount: "0", item_discount: "0", discount: "0", type_discount: "total",
    },
  };
}

type Shared = { products: Map<number, RemoteProduct>; taxes: TaxModes; taxRateIds: Record<string, string>; customerId: string; customerName: string; warehouseId: string; billerId: string };

function document(items: SaleItem[], total: number, shared: Shared) {
  const lines = items.map(item => line(item, shared.products.get(Number(item.productId))!, shared.taxes, shared.taxRateIds));
  const gross = lines.reduce((sum, item) => sum + item.gross, 0);
  const tax = lines.reduce((sum, item) => sum + item.tax, 0);
  const discount = round(Math.max(0, gross - total));
  return {
    customer: shared.customerName, customer_id: Number(shared.customerId), warehouse_id: Number(shared.warehouseId), ...(shared.billerId ? { biller_id: Number(shared.billerId) } : {}),
    total: round(gross - tax), product_tax: round(tax, 4), order_tax: 0, order_tax_id: 0, total_tax: round(tax, 4),
    discount: round(discount), order_discount: round(discount), total_discount: round(discount), shipping: 0, surcharge: 0, representative_id: 0,
    grand_total: round(total), products: lines.map(item => item.remote),
  };
}

export function buildSale(sale: { id: number; invoiceNumber: string; createdAt: Date; total: number; deferred: number; items: SaleItem[]; payments: Array<{ method: string; amount: number }>; notes?: string | null }, methods: PaymentMap, shared: Shared) {
  // العميل قد يدفع نقداً أكثر من الفاتورة ويأخذ الباقي: يُرسل ما بقي في الصندوق فقط.
  let open = round(sale.total - sale.deferred);
  const payments: Array<{ id: string; amount: string; balance: string }> = [];
  for (const payment of sale.payments) {
    if (payment.method === "deferred" || open <= 0) continue;
    const amount = round(Math.min(open, payment.amount));
    if (amount <= 0) continue;
    open = round(open - amount);
    payments.push({ id: methods[payment.method] ?? methods.cash, amount: String(amount), balance: "0" });
  }
  if (open > 0.0005) payments.push({ id: methods[sale.payments.find(payment => payment.method !== "deferred")?.method ?? "cash"] ?? methods.cash, amount: String(open), balance: "0" });
  return {
    ...document(sale.items, sale.total, shared),
    date: bahrainTime(sale.createdAt), e_id: externalId(sale.id), reference: sale.invoiceNumber, notes: [sale.invoiceNumber, text(sale.notes)].filter(Boolean).join(" "), sale_status: "completed",
    payment_status: sale.deferred <= 0.0005 ? "paid" : payments.length ? "partial" : "due", payments,
  };
}

/** مرتجع v1: كميات موجبة ورقم الفاتورة الأصلية، وSmartlife يحسب القيم من أسعارها. */
export function buildReturn(input: { remoteSaleId: string; reference: string; total: number; refundMethod: string | null; items: SaleItem[]; note?: string | null; at: Date }, products: Map<number, RemoteProduct>) {
  return {
    sale_id: input.remoteSaleId, date: bahrainTime(input.at), sale_status: "completed", payment_status: input.refundMethod ? "paid" : "due", discount: 0, notes: [input.reference, text(input.note)].filter(Boolean).join(" "),
    products: JSON.stringify(input.items.map(item => {
      const product = products.get(Number(item.productId))!;
      return { id: product.id, barcode: product.code, quantity: num(item.baseQuantity ?? item.quantity), option_id: 0 };
    })),
    payments: JSON.stringify(input.refundMethod ? [{ id: input.refundMethod, amount: round(input.total) }] : []),
  };
}

/** يوزع التحصيل على فواتير العميل المفتوحة من الأقدم. */
export function allocate(amount: number, sales: Array<{ id: string; due: number }>) {
  let left = round(amount);
  const parts: Array<{ id: string; amount: number }> = [];
  for (const sale of sales) {
    const part = round(Math.min(left, sale.due));
    if (part <= 0) continue;
    parts.push({ id: sale.id, amount: part });
    left = round(left - part);
  }
  return { parts, left };
}

const DIGITS = (value: unknown) => text(value).replace(/\D/g, "");
/** آخر ثمانية أرقام: تتطابق بين 33xxxxxx و97333xxxxxx. */
export const phoneKey = (value: unknown) => {
  const digits = DIGITS(value);
  return digits.length >= 8 ? digits.slice(-8) : "";
};

export function defaultMethods(methods: Array<{ id: string; name: string; type: string }>): PaymentMap {
  const pick = (pattern: RegExp) => methods.find(method => pattern.test(`${method.type} ${method.name}`))?.id;
  const cash = pick(/^cash|نقد/i) ?? methods[0]?.id ?? "";
  const benefit = pick(/benefit|بنفت/i);
  const card = pick(/span|atm|شبكة/i);
  const visa = pick(/^visa|فيزا/i);
  const master = pick(/^master|ماستر/i);
  const other = benefit ?? card ?? cash;
  return { cash, benefit: other, transfer: pick(/wire|bank|تحويل/i) ?? other, apple_pay: other, atm: card ?? other, visa: visa ?? card ?? other, mastercard: master ?? card ?? other, gift: pick(/gift|هدية/i) ?? cash };
}

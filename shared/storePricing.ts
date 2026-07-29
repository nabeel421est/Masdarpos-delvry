/**
 * منطق التسعير المشترك لمتجر العملاء — يُستخدم في الخادم والواجهة معاً.
 *
 * التسعير المتدرّج (التراكمي): كل وحدة تُسعَّر وفق الشريحة التي تقع فيها،
 * فمثلاً بشرائح (1-3 = 1.290، 4-6 = 1.390) تكون 4 حبات = 3×1.290 + 1×1.390 = 5.260.
 * الوحدات التي تتجاوز آخر شريحة تُسعَّر بسعر الأساس (سعر العرض الساري أو السعر الأصلي).
 */
export type PriceTier = { minQty: number; maxQty: number | null; price: number };

/** تفكيك شرائح التسعير من JSON بأمان */
export function parseTiers(raw: string | null | undefined): PriceTier[] | null {
  if (!raw) return null;
  try {
    const arr = JSON.parse(raw) as PriceTier[];
    return Array.isArray(arr) && arr.length > 0 ? arr : null;
  } catch {
    return null;
  }
}

/**
 * الإجمالي التدريجي لكمية معيّنة.
 * @param tiers شرائح مرتبة تصاعدياً حسب minQty (أو null)
 * @param qty الكمية المطلوبة
 * @param fallbackUnit سعر الوحدة خارج الشرائح (سعر العرض الساري أو السعر الأصلي)
 */
export function progressiveTotal(
  tiers: PriceTier[] | null | undefined,
  qty: number,
  fallbackUnit: number
): number {
  if (qty <= 0) return 0;
  if (!tiers || tiers.length === 0) return round3(qty * fallbackUnit);
  const sorted = [...tiers].sort((a, b) => a.minQty - b.minQty);
  let total = 0;
  let covered = 0; // عدد الوحدات المُسعَّرة حتى الآن
  for (const t of sorted) {
    if (covered >= qty) break;
    // نطاق الشريحة كوحدات: من minQty إلى maxQty (أو المفتوحة حتى الكمية المطلوبة)
    const from = Math.max(t.minQty, covered + 1);
    const to = t.maxQty == null ? qty : Math.min(t.maxQty, qty);
    if (to < from) continue;
    // الوحدات الواقعة قبل بداية أول شريحة تُحتسب بسعر الأساس
    if (covered + 1 < from) {
      total += (from - 1 - covered) * fallbackUnit;
      covered = from - 1;
    }
    total += (to - covered) * t.price;
    covered = to;
  }
  // الوحدات المتبقية بعد آخر شريحة بسعر الأساس
  if (covered < qty) total += (qty - covered) * fallbackUnit;
  return round3(total);
}

/** تقريب لثلاث منازل عشرية (عملة BHD) */
export function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

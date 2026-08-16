/**
 * منطق التسعير المشترك للمتجر ونقطة البيع.
 *
 * تسعير الكميات هنا «حسب الشريحة الفعالة»: عند بلوغ كمية شريحة محددة،
 * تُسعَّر كل وحدات السطر بسعر تلك الشريحة، بدلاً من عرض أو اعتماد متوسط
 * أسعار شرائح متعددة. الوحدات خارج أي شريحة تستخدم السعر البديل.
 */
export type PriceTier = { minQty: number; maxQty: number | null; price: number };

export type QuantityTierPricing = {
  tier: PriceTier | null;
  unitPrice: number;
  total: number;
  savings: number;
};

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

/** تعيد الشريحة التي تنطبق على كامل كمية السطر، أو null عند عدم وجود شريحة مناسبة. */
export function getAppliedQuantityTier(tiers: PriceTier[] | null | undefined, qty: number): PriceTier | null {
  if (qty <= 0 || !tiers?.length) return null;
  return [...tiers]
    .sort((a, b) => b.minQty - a.minQty)
    .find((tier) => qty >= tier.minQty && (tier.maxQty == null || qty <= tier.maxQty)) ?? null;
}

/**
 * يحسب السعر الفعلي للسطر وفق الشريحة المناسبة، مع مقدار التوفير قياساً
 * إلى السعر البديل قبل الشريحة (سعر العرض الساري أو السعر الأصلي).
 */
export function resolveQuantityTierPricing(
  tiers: PriceTier[] | null | undefined,
  qty: number,
  fallbackUnit: number,
): QuantityTierPricing {
  const tier = getAppliedQuantityTier(tiers, qty);
  const unitPrice = tier?.price ?? fallbackUnit;
  const total = round3(Math.max(0, qty) * unitPrice);
  return {
    tier,
    unitPrice,
    total,
    savings: round3(Math.max(0, Math.max(0, qty) * fallbackUnit - total)),
  };
}

/**
 * توافق خلفي للاستخدامات القديمة؛ يعكس حالياً التسعير حسب الشريحة الفعالة.
 * ينبغي استخدام resolveQuantityTierPricing عندما تكون تفاصيل الشريحة مطلوبة.
 */
export function progressiveTotal(
  tiers: PriceTier[] | null | undefined,
  qty: number,
  fallbackUnit: number,
): number {
  return resolveQuantityTierPricing(tiers, qty, fallbackUnit).total;
}

/** تقريب لثلاث منازل عشرية (عملة BHD) */
export function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

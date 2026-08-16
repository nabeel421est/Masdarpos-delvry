/**
 * منطق التسعير المشترك للمتجر ونقطة البيع.
 *
 * تسعير الكميات هنا «تراكمي»: كل مجموعة وحدات تحتفظ بسعر شريحتها عند
 * تجاوزها إلى شريحة لاحقة. مثال: 1–3 بسعر 1.390 و4–6 بسعر 1.490 يعني أن
 * كمية 6 تساوي (3×1.390) + (3×1.490)، وليست 6×سعر الشريحة الأخيرة.
 * الوحدات خارج أي شريحة تستخدم السعر البديل.
 */
export type PriceTier = { minQty: number; maxQty: number | null; price: number };

export type QuantityTierPricing = {
  tier: PriceTier | null;
  unitPrice: number;
  total: number;
  savings: number;
  segments: Array<{ fromQty: number; toQty: number; unitPrice: number; quantity: number; total: number }>;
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

/** تعيد الشريحة التي تقع فيها آخر وحدة في السطر، أو null عند عدم وجود شريحة مناسبة. */
export function getAppliedQuantityTier(tiers: PriceTier[] | null | undefined, qty: number): PriceTier | null {
  if (qty <= 0 || !tiers?.length) return null;
  return [...tiers]
    .sort((a, b) => b.minQty - a.minQty)
    .find((tier) => qty >= tier.minQty && (tier.maxQty == null || qty <= tier.maxQty)) ?? null;
}

/**
 * يحسب إجمالي السطر بطريقة تراكمية، مع إرجاع سعر الشريحة الجارية للعرض
 * ومقدار التوفير قياساً إلى السعر البديل (سعر العرض الساري أو السعر الأصلي).
 */
export function resolveQuantityTierPricing(
  tiers: PriceTier[] | null | undefined,
  qty: number,
  fallbackUnit: number,
): QuantityTierPricing {
  const safeQty = Math.max(0, Math.floor(qty));
  const tier = getAppliedQuantityTier(tiers, safeQty);
  const unitPrice = tier?.price ?? fallbackUnit;
  const normalizedTiers = [...(tiers ?? [])]
    .filter((candidate) => candidate.minQty > 0 && candidate.price >= 0)
    .sort((a, b) => a.minQty - b.minQty);
  const segments: QuantityTierPricing["segments"] = [];

  for (let position = 1; position <= safeQty; ) {
    const matchingTier = normalizedTiers.find(
      (candidate) => position >= candidate.minQty && (candidate.maxQty == null || position <= candidate.maxQty),
    );
    const nextTierStart = normalizedTiers.find((candidate) => candidate.minQty > position)?.minQty;
    const segmentEnd = matchingTier
      ? Math.min(safeQty, matchingTier.maxQty ?? safeQty)
      : Math.min(safeQty, nextTierStart != null ? nextTierStart - 1 : safeQty);
    const quantity = segmentEnd - position + 1;
    const segmentUnitPrice = matchingTier?.price ?? fallbackUnit;
    segments.push({
      fromQty: position,
      toQty: segmentEnd,
      unitPrice: segmentUnitPrice,
      quantity,
      total: round3(quantity * segmentUnitPrice),
    });
    position = segmentEnd + 1;
  }

  const total = round3(segments.reduce((sum, segment) => sum + segment.total, 0));
  return {
    tier,
    unitPrice,
    total,
    savings: round3(Math.max(0, safeQty * fallbackUnit - total)),
    segments,
  };
}

/**
 * توافق خلفي للاستخدامات القديمة؛ يعكس حالياً التسعير التراكمي.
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

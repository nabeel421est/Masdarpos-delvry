export type TaxMode = {
  enabled: boolean;
  rate: number;
  pricesInclusive: boolean;
};

export type TaxBreakdown = {
  baseAmount: number;
  taxAmount: number;
  grossAmount: number;
};

export function calculateTax(amount: number, mode: TaxMode): TaxBreakdown {
  const safeAmount = Math.max(0, Number(amount) || 0);
  const rate = Math.max(0, Number(mode.rate) || 0) / 100;
  if (!mode.enabled || rate === 0 || safeAmount === 0) {
    return { baseAmount: round3(safeAmount), taxAmount: 0, grossAmount: round3(safeAmount) };
  }
  const taxAmount = mode.pricesInclusive
    ? safeAmount - safeAmount / (1 + rate)
    : safeAmount * rate;
  const grossAmount = mode.pricesInclusive ? safeAmount : safeAmount + taxAmount;
  return { baseAmount: round3(mode.pricesInclusive ? safeAmount - taxAmount : safeAmount), taxAmount: round3(taxAmount), grossAmount: round3(grossAmount) };
}

export function round3(value: number) {
  return Math.round((Number(value) || 0) * 1000) / 1000;
}

export function formatTaxAmount(value: number) {
  return round3(value).toFixed(3);
}

export function normalizeTaxRate(value: number) {
  return Math.min(100, Math.max(0, Number(value) || 0));
}

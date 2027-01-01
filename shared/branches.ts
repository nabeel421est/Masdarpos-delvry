import type { ErpRefValue } from "./erpSections";

/** حقول الفرع التي تُختار من أقسام أخرى. */
export const BRANCH_REF_FIELDS = [
  { key: "priceGroup", ar: "مجموعة الأسعار", en: "Price group", source: "price-groups" },
  { key: "costCenter", ar: "مركز التكلفة الافتراضي", en: "Default cost center", source: "cost-centers" },
  { key: "inventoryAccount", ar: "حساب المخزون", en: "Inventory account", source: "@accounts" },
] as const;

/** محفوظة مع الفرع كما في Smartlife، ولا تغيّر عمل النظام بعد. */
export type BranchDetails = {
  tobaccoFee?: number | null;
  deferPercent?: number | null;
  stockLocations?: string | null;
  priceGroup?: ErpRefValue | null;
  costCenter?: ErpRefValue | null;
  inventoryAccount?: ErpRefValue | null;
};

export function parseBranchDetails(raw: string | null | undefined): BranchDetails {
  try {
    const value: unknown = JSON.parse(raw || "{}");
    return value && typeof value === "object" ? (value as BranchDetails) : {};
  } catch {
    return {};
  }
}

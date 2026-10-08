import { randomUUID } from "node:crypto";
import { z } from "zod";
import * as db from "./db";

export const COUPON_CARD_THEME_SETTING_KEY = "coupon_card_theme";

export const couponCardThemeSchema = z.object({
  style: z.enum(["luxury", "modern", "minimal"]),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  backgroundColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  cardColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
});

export const couponCardTemplateSchema = couponCardThemeSchema.extend({
  id: z.string().min(1).max(80).optional(),
  name: z.string().trim().min(1).max(80),
});

export type CouponCardTheme = z.infer<typeof couponCardThemeSchema>;
export type CouponCardTemplate = CouponCardTheme & { id: string; name: string };
export type CouponCardTemplatesState = { activeId: string; templates: CouponCardTemplate[] };

export const DEFAULT_COUPON_CARD_THEME: CouponCardTheme = {
  style: "luxury",
  primaryColor: "#102a43",
  accentColor: "#f8d889",
  backgroundColor: "#102a43",
  cardColor: "#fffdf5",
};

const DEFAULT_TEMPLATE: CouponCardTemplate = {
  id: "default-luxury",
  name: "القالب الفاخر",
  ...DEFAULT_COUPON_CARD_THEME,
};

function normalizeState(value: unknown): CouponCardTemplatesState {
  if (value && typeof value === "object" && "templates" in value) {
    const parsed = z.object({
      activeId: z.string().min(1),
      templates: z.array(couponCardTemplateSchema.extend({ id: z.string().min(1) })).min(1).max(30),
    }).safeParse(value);
    if (parsed.success) {
      const activeId = parsed.data.templates.some((item) => item.id === parsed.data.activeId)
        ? parsed.data.activeId
        : parsed.data.templates[0].id;
      return { activeId, templates: parsed.data.templates };
    }
  }
  const legacy = couponCardThemeSchema.safeParse(value);
  if (legacy.success) {
    return {
      activeId: "legacy-default",
      templates: [{ id: "legacy-default", name: "القالب المحفوظ سابقاً", ...legacy.data }],
    };
  }
  return { activeId: DEFAULT_TEMPLATE.id, templates: [DEFAULT_TEMPLATE] };
}

export function parseCouponCardTemplates(raw: string | null | undefined): CouponCardTemplatesState {
  if (!raw?.trim()) return { activeId: DEFAULT_TEMPLATE.id, templates: [DEFAULT_TEMPLATE] };
  try {
    return normalizeState(JSON.parse(raw));
  } catch {
    return { activeId: DEFAULT_TEMPLATE.id, templates: [DEFAULT_TEMPLATE] };
  }
}

export async function getCouponCardTemplates(): Promise<CouponCardTemplatesState> {
  return parseCouponCardTemplates(await db.getAppSetting(COUPON_CARD_THEME_SETTING_KEY));
}

export async function getCouponCardTheme(): Promise<CouponCardTheme> {
  const state = await getCouponCardTemplates();
  const active = state.templates.find((template) => template.id === state.activeId) ?? state.templates[0];
  return {
    style: active.style,
    primaryColor: active.primaryColor,
    accentColor: active.accentColor,
    backgroundColor: active.backgroundColor,
    cardColor: active.cardColor,
  };
}

async function saveState(state: CouponCardTemplatesState) {
  await db.setAppSetting(COUPON_CARD_THEME_SETTING_KEY, JSON.stringify(state));
  return state;
}

export async function saveCouponCardTemplate(input: z.infer<typeof couponCardTemplateSchema>): Promise<CouponCardTemplatesState> {
  const parsed = couponCardTemplateSchema.parse(input);
  const current = await getCouponCardTemplates();
  const id = parsed.id ?? randomUUID();
  const template: CouponCardTemplate = { ...parsed, id };
  const exists = current.templates.some((item) => item.id === id);
  const templates = exists
    ? current.templates.map((item) => item.id === id ? template : item)
    : [...current.templates, template];
  return saveState({ activeId: id, templates });
}

export async function deleteCouponCardTemplate(id: string): Promise<CouponCardTemplatesState> {
  const current = await getCouponCardTemplates();
  if (current.templates.length <= 1) throw new Error("يجب الاحتفاظ بقالب واحد على الأقل");
  const templates = current.templates.filter((item) => item.id !== id);
  if (templates.length === current.templates.length) throw new Error("القالب غير موجود");
  const activeId = current.activeId === id ? templates[0].id : current.activeId;
  return saveState({ activeId, templates });
}

export async function activateCouponCardTemplate(id: string): Promise<CouponCardTemplatesState> {
  const current = await getCouponCardTemplates();
  if (!current.templates.some((item) => item.id === id)) throw new Error("القالب غير موجود");
  return saveState({ ...current, activeId: id });
}

/** توافق رجعي مع الواجهة القديمة: يحفظ التخصيص كقالب نشط. */
export async function setCouponCardTheme(theme: CouponCardTheme): Promise<CouponCardTheme> {
  const current = await saveCouponCardTemplate({ name: "القالب الحالي", ...theme });
  const active = current.templates.find((item) => item.id === current.activeId)!;
  return { style: active.style, primaryColor: active.primaryColor, accentColor: active.accentColor, backgroundColor: active.backgroundColor, cardColor: active.cardColor };
}

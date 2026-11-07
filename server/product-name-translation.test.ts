import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

describe("product name bilingual translation", () => {
  it("exposes a protected translation procedure and safe two-way field wiring", () => {
    const router = readFileSync(resolve(process.cwd(), "server/routers/store.ts"), "utf8");
    const page = readFileSync(resolve(process.cwd(), "client/src/pages/AdminStore.tsx"), "utf8");

    expect(router).toContain("translateProductName: adminSessionProcedure");
    expect(router).toContain('sourceLanguage: z.enum(["ar", "en"])');
    expect(router).toContain('targetLanguage: z.enum(["ar", "en"])');
    expect(router).toContain("translated_product_name");
    expect(router).toContain("maxTokens: 1024");
    expect(page).toContain("scheduleNameTranslation(\"ar\", value)");
    expect(page).toContain("scheduleNameTranslation(\"en\", value)");
    expect(page).toContain("nameEnEditedRef.current");
    expect(page).toContain("nameEditedRef.current");
    expect(page).toContain("nameEditedRef.current = false;");
    expect(page).toContain("nameEnEditedRef.current = false;");
    expect(page).toContain("storeNameTranslationHint");
    expect(page).toContain("descriptionEnEditedRef.current");
    expect(page).toContain("scheduleAuxiliaryTranslation(\"description\"");
    expect(page).toContain("labelEn");
    expect(page).toContain("unitTranslationEnEditedRef.current");
    expect(router).toContain("descriptionEn: z.string().max(500)");
    expect(router).toContain("labelEn: z.string().trim().max(40)");
    expect(router).toContain("labelEn: conversion.labelEn?.trim() || null");
  });
});

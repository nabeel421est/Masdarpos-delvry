import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, inArray } from "drizzle-orm";
import { appSettings, erpRecords } from "../drizzle/schema";
import { APPLIED_SETTINGS, getErpSection, REFERENCE_PREFIX, SYSTEM_SETTINGS_TABS } from "../shared/erpSections";
import { getAppSetting, getDb, setAppSetting } from "./db";
import { getErpSettings, getSalePolicy, returnBlockedAfterDays, saveErpRecord, saveErpSettings } from "./erp";

const keys = SYSTEM_SETTINGS_TABS.map(section => `erp_${section.key}`);
const before = new Map<string, string | null>();
const made: number[] = [];
const clear = async () => (await getDb())!.delete(appSettings).where(inArray(appSettings.settingKey, keys));

beforeAll(async () => {
  for (const key of keys) before.set(key, await getAppSetting(key));
  await clear();
});
afterAll(async () => {
  const db = (await getDb())!;
  for (const id of made) await db.delete(erpRecords).where(eq(erpRecords.id, id));
  await clear();
  for (const [key, value] of before) if (value != null) await setAppSetting(key, value);
});

describe("system settings tabs", () => {
  it("has the eleven SmartLife tabs, and every starting value is a valid choice", () => {
    expect(SYSTEM_SETTINGS_TABS).toHaveLength(11);
    for (const section of SYSTEM_SETTINGS_TABS) {
      expect(new Set(section.fields.map(field => field.key)).size).toBe(section.fields.length);
      for (const field of section.fields) if (field.options) expect(field.options.map(option => option.value), `${section.key}.${field.key}`).toContain(field.initial);
    }
    const known = SYSTEM_SETTINGS_TABS.flatMap(section => section.fields.map(field => `${section.key}.${field.key}`));
    for (const key of [...APPLIED_SETTINGS, ...Object.values(REFERENCE_PREFIX).map(key => `settings-references.${key}`)]) expect(known).toContain(key);
  });

  it("keeps company details out of the public code", () => {
    for (const key of ["siteName", "taxNumber", "email"]) expect(getErpSection("settings-general")!.fields.find(field => field.key === key)!.initial).toBeUndefined();
  });

  it("starts from SmartLife's values, saves every tab, and keeps a cleared field empty", async () => {
    for (const section of SYSTEM_SETTINGS_TABS) await expect(saveErpSettings(section.key, await getErpSettings(section.key))).resolves.toBeTruthy();
    expect((await getErpSettings("settings-sales")).returnDays).toBe(365);
    await saveErpSettings("settings-references", { ...(await getErpSettings("settings-references")), transfersPrefix: "" });
    expect((await getErpSettings("settings-references")).transfersPrefix).toBeUndefined();
    await expect(saveErpSettings("settings-references", { ...(await getErpSettings("settings-references")), digits: 13 })).rejects.toThrow("12");
    await clear();
  });

  it("gives the till its limits", async () => {
    expect(await getSalePolicy()).toEqual({ searchLimit: 20, sellZeroStock: true, blockBelowCost: false });
    await saveErpSettings("settings-operations", { ...(await getErpSettings("settings-operations")), sellZeroStock: "no", blockBelowCost: "yes" });
    expect(await getSalePolicy()).toMatchObject({ sellZeroStock: false, blockBelowCost: true });
    await clear();
  });

  it("closes returns after the chosen days", async () => {
    const old = new Date(Date.now() - 366 * 86_400_000);
    expect(await returnBlockedAfterDays(old)).toBe(365);
    expect(await returnBlockedAfterDays(new Date())).toBeNull();
    const { returnDays: _, ...rest } = await getErpSettings("settings-sales");
    await saveErpSettings("settings-sales", rest);
    expect(await returnBlockedAfterDays(old)).toBeNull();
    await clear();
  });

  it("numbers documents with the chosen start and digits, and locks old ones", async () => {
    await saveErpSettings("settings-references", { ...(await getErpSettings("settings-references")), expensesPrefix: "ZT9", digits: 5 });
    const save = (id?: number) => saveErpRecord({ section: "expenses", id, adminId: 1, data: expense });
    const fields = getErpSection("expenses")!.fields;
    const expense = Object.fromEntries(fields.filter(field => field.required).map(field => [field.key, field.type === "date" ? "2027-01-01" : field.type === "select" ? field.options![0].value : field.type === "ref" ? { id: "1", label: "1" } : field.type === "text" ? "x" : 5]));
    const first = await save();
    const second = await save();
    made.push(first.id, second.id);
    expect([first.reference, second.reference]).toEqual(["ZT9-00001", "ZT9-00002"]);
    await (await getDb())!.update(erpRecords).set({ createdAt: new Date(Date.now() - 400 * 86_400_000) }).where(eq(erpRecords.id, first.id));
    await expect(save(first.id)).rejects.toThrow("365");
    await expect(save(second.id)).resolves.toMatchObject({ reference: "ZT9-00002" });
    await saveErpSettings("settings-general", { ...(await getErpSettings("settings-general")), expenseCostCenter: "yes" });
    await expect(save()).rejects.toThrow("مركز التكلفة");
    await clear();
  });
});

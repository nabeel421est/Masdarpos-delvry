import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("ضوابط مخزون وبيع POS", () => {
  const routersSource = readFileSync(resolve(process.cwd(), "server/routers.ts"), "utf8");
  const storeRouterSource = readFileSync(resolve(process.cwd(), "server/routers/store.ts"), "utf8");
  const dbSource = readFileSync(resolve(process.cwd(), "server/db.ts"), "utf8");
  const schemaSource = readFileSync(resolve(process.cwd(), "drizzle/schema.ts"), "utf8");
  const settingsSource = readFileSync(resolve(process.cwd(), "client/src/pages/AdminSettings.tsx"), "utf8");
  const storePageSource = readFileSync(resolve(process.cwd(), "client/src/pages/AdminStore.tsx"), "utf8");

  it("يحفظ إعداد السماح بالبيع الآجل مع قيمة افتراضية محافظة", () => {
    expect(schemaSource).toContain('allowDeferredSale: boolean("allowDeferredSale").default(true).notNull()');
    expect(storeRouterSource).toContain("allowDeferredSale: z.boolean().default(true)");
    expect(storeRouterSource).toContain("allowDeferredSale: input.allowDeferredSale");
    expect(storePageSource).toContain("allowDeferredSale: form.allowDeferredSale");
  });

  it("يمنع الصنف المحظور من البيع الآجل والمختلط من جهة الخادم", () => {
    expect(routersSource).toContain("const blockedDeferredItem = verifiedItems.find(item => !item.allowDeferredSale);");
    expect(routersSource).toContain("غير مسموح بيعه بالآجل");
  });

  it("يسمح بالرصيد السالب فقط مع صلاحية مخصصة ويسجل القيمة الجديدة", () => {
    expect(routersSource).toContain('hasAdminPermission(ctx.admin, "pos_sell_negative_stock")');
    expect(routersSource).toContain('"pos_sell_negative_stock",');
    expect(settingsSource).toContain('"pos_sell_negative_stock"');
    expect(dbSource).toContain("const soldQuantity = options?.allowNegative");
    expect(dbSource).toContain(": Math.min(requestedBaseQuantity, quantityBefore);");
    expect(routersSource).toContain("allowNegative: hasAdminPermission(ctx.admin, \"pos_sell_negative_stock\")");
  });
});

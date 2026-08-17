import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("بند قائمة العملاء في لوحة الإدارة", () => {
  const layoutSource = readFileSync(
    resolve(process.cwd(), "client/src/components/AdminLayout.tsx"),
    "utf8"
  );

  it("يربط قائمة العملاء بصفحة العملاء الفعلية", () => {
    expect(layoutSource).toContain('adminUsersCustomers: "/customers"');
  });

  it("يعرض لوحة إضافة يسارية بعلامة + داخل بند قائمة العملاء", () => {
    expect(layoutSource).toContain('const isCustomerList = labelKey === "adminUsersCustomers"');
    expect(layoutSource).toContain("absolute inset-y-0 left-0 flex w-10");
    expect(layoutSource).toContain('<Plus className="h-4 w-4 stroke-[3]" />');
    expect(layoutSource).toContain("bg-[linear-gradient(90deg,#4c728b_0%,#36627d_100%)]");
  });
});

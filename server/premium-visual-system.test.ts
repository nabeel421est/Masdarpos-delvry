import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const css = readFileSync(resolve(process.cwd(), "client/src/index.css"), "utf8");
const adminLayout = readFileSync(
  resolve(process.cwd(), "client/src/components/AdminLayout.tsx"),
  "utf8"
);
const button = readFileSync(
  resolve(process.cwd(), "client/src/components/ui/button.tsx"),
  "utf8"
);

describe("premium visual system", () => {
  it("defines the shared gradient surfaces for the admin experience", () => {
    expect(css).toContain('[data-admin-shell="true"]');
    expect(css).toContain('[data-admin-sidebar="true"]');
    expect(css).toContain('[data-admin-topbar="true"]');
    expect(css).toContain('[data-slot="card"]::before');
    expect(css).toContain('[data-slot="table-header"]');
    expect(css).toContain("--grad-brand");
    expect(css).toContain("prefers-reduced-motion: reduce");
  });

  it("marks the shared admin layout and button variants for styling", () => {
    expect(adminLayout).toContain('data-admin-shell="true"');
    expect(adminLayout).toContain('data-admin-sidebar="true"');
    expect(adminLayout).toContain('data-admin-topbar="true"');
    expect(button).toContain('data-variant={variant ?? "default"}');
  });
});

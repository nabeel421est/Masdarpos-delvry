import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

describe("modern visual system contract", () => {
  it("keeps the shared technical visual layer wired into the landing and admin entry pages", () => {
    const css = readFileSync(resolve(process.cwd(), "client/src/index.css"), "utf8");
    const landing = readFileSync(resolve(process.cwd(), "client/src/pages/Landing.tsx"), "utf8");
    const home = readFileSync(resolve(process.cwd(), "client/src/pages/Home.tsx"), "utf8");

    expect(css).toContain(".tech-grid");
    expect(css).toContain(".glass-surface");
    expect(css).toContain(".premium-hover");
    expect(landing).toContain("landing-page");
    expect(landing).toContain("premium-hover");
    expect(home).toContain("login-shell");
    expect(home).toContain("login-card");
  });
});

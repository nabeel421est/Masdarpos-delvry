import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

describe("premium portal splash visuals", () => {
  it("uses the calm layered background system instead of the checkerboard", () => {
    const component = readFileSync(resolve(process.cwd(), "client/src/components/PortalSplashScreen.tsx"), "utf8");
    const styles = readFileSync(resolve(process.cwd(), "client/src/index.css"), "utf8");

    expect(component).toContain('className="portal-splash fixed');
    expect(component).toContain('data-portal={portal}');
    expect(component).toContain('"--splash-accent"');
    expect(component).not.toContain("tech-grid fixed inset-0");
    expect(styles).toContain(".portal-splash::before");
    expect(styles).toContain(".portal-splash::after");
    expect(styles).toContain('.portal-splash[data-portal="customer"]');
    expect(styles).toContain('.portal-splash[data-portal="driver"]');
    expect(styles).toContain("color-mix(in srgb, var(--splash-accent)");
  });
});

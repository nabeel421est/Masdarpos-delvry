import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const landingSource = readFileSync(resolve(process.cwd(), "client/src/pages/Landing.tsx"), "utf8");

describe("Landing page contract", () => {
  it("keeps the branded video, poster, and dynamic page metadata wired", () => {
    expect(landingSource).toContain("Masdar_120s_Intro_AR_Final_a5a4878d.mp4");
    expect(landingSource).toContain("Masdar-landing-poster_af72de7a.jpg");
    expect(landingSource).toContain('usePageMeta("landingTitle", "landingMetaDesc")');
  });

  it("exposes all connected portals and the technical feature sections", () => {
    for (const path of ["/admin", "/customer", "/driver", "/masdar-pos"]) {
      expect(landingSource).toContain(`href: "${path}"`);
    }
    for (const label of ["Barcode", "CloudOff", "Send", "Database", "Electron 22"]) {
      expect(landingSource).toContain(label);
    }
  });
});

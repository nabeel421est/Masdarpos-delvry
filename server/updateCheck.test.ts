import fs from "node:fs";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import express from "express";
import { afterEach, describe, expect, it, vi } from "vitest";
import { registerUpdateCheckRoute } from "./updateCheck";

async function post(script: string) {
  const app = express();
  registerUpdateCheckRoute(app, script);
  const server = app.listen(0);
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/update-check`;
  const first = await fetch(url, { method: "POST" });
  const second = await fetch(url, { method: "POST" });
  server.close();
  return [first.status, second.status];
}

describe("طلب فحص التحديث من GitHub", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("لا يوجد خارج استضافة cPanel", async () => {
    vi.stubEnv("CPANEL_APP", "");
    expect(await post("/bin/true")).toEqual([404, 404]);
  });

  it("يشغّل التحديث مرة واحدة ولا يمرر له مفاتيح التطبيق", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "update-check-"));
    const script = path.join(dir, "update.sh");
    fs.writeFileSync(script, `echo "$1 [$JWT_SECRET]" >>"${dir}/out"`);
    vi.stubEnv("CPANEL_APP", "1");
    vi.stubEnv("JWT_SECRET", "private");

    expect(await post(script)).toEqual([202, 429]);
    await vi.waitFor(() =>
      expect(fs.readFileSync(path.join(dir, "out"), "utf8")).toBe("--wait []\n")
    );
    fs.rmSync(dir, { recursive: true });
  });
});

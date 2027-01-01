import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import bcrypt from "bcryptjs";
import express from "express";
import { nanoid } from "nanoid";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import * as db from "./db";
import { isGithubLoginEnabled, parseGithubAdmins, registerGithubLoginRoutes } from "./githubLogin";

const username = `gh_${nanoid(8)}`;
const realFetch = globalThis.fetch;
let adminId: number;
let server: Server;
let base: string;
let githubId = 42;

const visit = (path: string, cookie = "") =>
  realFetch(`${base}${path}`, { redirect: "manual", headers: { cookie } });

async function start() {
  const response = await visit("/api/auth/github");
  const cookie = response.headers.get("set-cookie")!.split(";")[0];
  const url = new URL(response.headers.get("location")!);
  return { cookie, url, state: url.searchParams.get("state")! };
}

beforeAll(async () => {
  adminId = (await db.createAdmin({
    name: "GitHub test",
    username,
    passwordHash: await bcrypt.hash(nanoid(), 4),
  })) as number;
  const app = express();
  registerGithubLoginRoutes(app);
  server = createServer(app);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  server.close();
  const dbi = await (db as any).getDb();
  await dbi.execute(`DELETE FROM sessions WHERE "userId" = ${adminId} AND "userType" = 'admin'`);
  await dbi.execute(`DELETE FROM admins WHERE id = ${adminId}`);
});

beforeEach(() => {
  githubId = 42;
  vi.stubEnv("GITHUB_CLIENT_ID", "client");
  vi.stubEnv("GITHUB_CLIENT_SECRET", "secret");
  vi.stubEnv("PUBLIC_APP_URL", "https://shop.example/");
  vi.stubEnv("ADMIN_GITHUB_USERS", `42:${username}`);
  vi.stubGlobal("fetch", async (url: string) =>
    Response.json(url.includes("access_token") ? { access_token: "t" } : { id: githubId })
  );
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("دخول الإدارة بحساب GitHub", () => {
  it("يقرأ الأرقام فقط ويتجاهل أسماء الحسابات", () => {
    expect([...parseGithubAdmins("42:admin, someone:admin,,7: sara ")]).toEqual([
      ["42", "admin"],
      ["7", "sara"],
    ]);
  });

  it("معطّل ما لم تكتمل الإعدادات", () => {
    expect(isGithubLoginEnabled()).toBe(true);
    vi.stubEnv("ADMIN_GITHUB_USERS", "");
    expect(isGithubLoginEnabled()).toBe(false);
  });

  it("ينشئ جلسة إدارة صالحة للحساب المصرح له", async () => {
    const { cookie, url, state } = await start();
    expect(url.searchParams.get("redirect_uri")).toBe("https://shop.example/api/auth/github/callback");
    const response = await visit(`/api/auth/github/callback?code=c&state=${state}`, cookie);
    expect(response.headers.get("location")).toBe("/dashboard");
    const token = response.headers.get("set-cookie")!.match(/admin_session=([^;]+)/)![1];
    expect(await db.getSession(token)).toMatchObject({ userType: "admin", userId: adminId });
  });

  it("يرفض حساب GitHub غير المدرج", async () => {
    const { cookie, state } = await start();
    githubId = 43;
    const response = await visit(`/api/auth/github/callback?code=c&state=${state}`, cookie);
    expect(response.headers.get("location")).toBe("/admin?githubError=denied");
    expect(response.headers.get("set-cookie")).not.toContain("admin_session");
  });

  it("يرفض state المزوّر أو غياب الكوكي", async () => {
    const { cookie, state } = await start();
    for (const [query, sent] of [["wrong", cookie], [state, ""]]) {
      const response = await visit(`/api/auth/github/callback?code=c&state=${query}`, sent);
      expect(response.headers.get("location")).toBe("/admin?githubError=failed");
    }
  });

  it("يرفض المدير الموقوف", async () => {
    await db.updateAdminUser(adminId, { isActive: false });
    const { cookie, state } = await start();
    const response = await visit(`/api/auth/github/callback?code=c&state=${state}`, cookie);
    expect(response.headers.get("location")).toBe("/admin?githubError=denied");
  });
});

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { parse as parseCookieHeader } from "cookie";
import type { Express, Request, Response } from "express";
import { nanoid } from "nanoid";
import * as db from "./db";
import { getSessionCookieOptions } from "./_core/cookies";

const FLOW_COOKIE = "github_login_flow";
const FLOW_PATH = "/api/auth/github";
const FLOW_TTL_MS = 10 * 60 * 1000;
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * من يُسمح له بالدخول: ADMIN_GITHUB_USERS="رقم_حساب_GitHub:اسم_مستخدم_الإدارة,..."
 * نستخدم الرقم لأن اسم حساب GitHub قد يتغير ثم يأخذه شخص آخر.
 */
export function parseGithubAdmins(value: string | undefined) {
  const admins = new Map<string, string>();
  for (const entry of (value ?? "").split(",")) {
    const match = entry.trim().match(/^(\d+):(.+)$/);
    if (match) admins.set(match[1], match[2].trim());
  }
  return admins;
}

function getConfig() {
  const clientId = process.env.GITHUB_CLIENT_ID;
  const clientSecret = process.env.GITHUB_CLIENT_SECRET;
  const appUrl = process.env.PUBLIC_APP_URL?.replace(/\/+$/, "");
  const admins = parseGithubAdmins(process.env.ADMIN_GITHUB_USERS);
  if (!clientId || !clientSecret || !appUrl || !admins.size) return null;
  return { clientId, clientSecret, admins, redirectUri: `${appUrl}${FLOW_PATH}/callback` };
}

export const isGithubLoginEnabled = () => getConfig() !== null;

const sameText = (a: string, b: string) => {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
};

async function fetchGithubUserId(
  config: NonNullable<ReturnType<typeof getConfig>>,
  code: string,
  verifier: string
): Promise<string> {
  const signal = AbortSignal.timeout(15_000);
  const tokenResponse = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code,
      redirect_uri: config.redirectUri,
      code_verifier: verifier,
    }),
    signal,
  });
  const token = (await tokenResponse.json()) as { access_token?: string; error?: string };
  if (!token.access_token) throw new Error(`token exchange failed: ${token.error ?? tokenResponse.status}`);
  const userResponse = await fetch("https://api.github.com/user", {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token.access_token}`,
      "User-Agent": "masdar-delivery",
    },
    signal,
  });
  const user = (await userResponse.json()) as { id?: number };
  if (!userResponse.ok || !user.id) throw new Error(`user lookup failed: ${userResponse.status}`);
  return String(user.id);
}

export function registerGithubLoginRoutes(app: Express) {
  app.get(FLOW_PATH, (req: Request, res: Response) => {
    const config = getConfig();
    if (!config) {
      res.redirect(302, "/admin?githubError=failed");
      return;
    }
    const state = randomBytes(32).toString("base64url");
    const verifier = randomBytes(32).toString("base64url");
    res.cookie(FLOW_COOKIE, `${state}.${verifier}`, {
      httpOnly: true,
      // Lax: الكوكي يجب أن يصل مع عودة المتصفح من GitHub.
      sameSite: "lax",
      secure: getSessionCookieOptions(req).secure,
      path: FLOW_PATH,
      maxAge: FLOW_TTL_MS,
    });
    const url = new URL("https://github.com/login/oauth/authorize");
    url.search = new URLSearchParams({
      client_id: config.clientId,
      redirect_uri: config.redirectUri,
      state,
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
      code_challenge_method: "S256",
      allow_signup: "false",
    }).toString();
    res.redirect(302, url.toString());
  });

  app.get(`${FLOW_PATH}/callback`, async (req: Request, res: Response) => {
    const config = getConfig();
    const flow = parseCookieHeader(req.headers.cookie ?? "")[FLOW_COOKIE] ?? "";
    res.clearCookie(FLOW_COOKIE, { path: FLOW_PATH });
    const [expectedState, verifier] = flow.split(".");
    const { code, state } = req.query;
    if (
      !config ||
      typeof code !== "string" ||
      typeof state !== "string" ||
      !expectedState ||
      !verifier ||
      !sameText(state, expectedState)
    ) {
      res.redirect(302, "/admin?githubError=failed");
      return;
    }
    try {
      const githubId = await fetchGithubUserId(config, code, verifier);
      const username = config.admins.get(githubId);
      const admin = username ? await db.getAdminByUsername(username) : undefined;
      if (!admin?.isActive) {
        res.redirect(302, "/admin?githubError=denied");
        return;
      }
      const token = nanoid(64);
      await db.createSession(token, "admin", admin.id);
      res.cookie("admin_session", token, {
        ...getSessionCookieOptions(req),
        maxAge: SESSION_TTL_MS,
      });
      res.redirect(302, "/dashboard");
    } catch (error) {
      console.error("[GitHubLogin]", error instanceof Error ? error.message : "failed");
      res.redirect(302, "/admin?githubError=failed");
    }
  });
}

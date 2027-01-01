import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/** Smartlife (SmartERP) API. v1 is documented at smarterp.top/doc, v3 at smarterp.top/api_doc/v3. */
const baseUrl = () => process.env.SMARTLIFE_URL || "https://smarterp.top";

export type Credentials = { company: string; username: string; password: string };
export type Row = Record<string, unknown>;

/** رد Smartlife بالرفض: إعادة المحاولة كما هي لن تنجح غالباً. */
export class SmartlifeRefused extends Error {}
/** انقطاع أو خطأ عابر: قد يكون الطلب وصل وقد لا يكون. */
export class SmartlifeUnreachable extends Error {}

const key = () => createHash("sha256").update(`smartlife:${process.env.JWT_SECRET ?? ""}`).digest();
export function seal(text: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64");
}
export function unseal(sealed: string) {
  const raw = Buffer.from(sealed, "base64");
  const decipher = createDecipheriv("aes-256-gcm", key(), raw.subarray(0, 12));
  decipher.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
}

export const text = (value: unknown) => (value == null ? "" : String(value).trim());
export const num = (value: unknown) => {
  const parsed = Number(text(value).replace(/,/g, ""));
  return Number.isFinite(parsed) ? parsed : 0;
};
const isRow = (value: unknown): value is Row => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const truthy = (value: unknown) => value === true || ["1", "true"].includes(text(value).toLowerCase());

/** أول قائمة سجلات في الرد، أياً كان اسم الحقل الذي يحملها. */
export function rowsOf(body: unknown, depth = 0): Row[] {
  if (Array.isArray(body)) return body.filter(isRow);
  if (!isRow(body) || depth > 3) return [];
  for (const name of ["data", "rows", "items", "list", ...Object.keys(body)]) {
    const value = body[name];
    if (Array.isArray(value) && value.some(isRow)) return value.filter(isRow);
    if (isRow(value)) {
      const values = Object.values(value);
      // قائمة مفهرسة بالأرقام: {"1": {...}, "2": {...}}
      if (values.length && values.every(isRow) && Object.keys(value).every(index => /^\d+$/.test(index))) return values;
      const inner = rowsOf(value, depth + 1);
      if (inner.length) return inner;
    }
  }
  return [];
}

export function findField(body: unknown, pattern: RegExp, depth = 0): string {
  if (!isRow(body) || depth > 3) return "";
  for (const [name, value] of Object.entries(body)) if (pattern.test(name) && (typeof value === "string" || typeof value === "number") && text(value)) return text(value);
  for (const value of Object.values(body)) {
    const found = findField(value, pattern, depth + 1);
    if (found) return found;
  }
  return "";
}

function messageOf(body: unknown) {
  if (!isRow(body)) return "";
  const details = isRow(body.errors) ? Object.entries(body.errors).map(([name, value]) => `${name}: ${text(value)}`).join("، ") : "";
  return [text(body.msg ?? body.message ?? body.error_message), details].filter(Boolean).join(" ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 300);
}

const V3_FORMATS = ["access_token ", "", "Bearer "];

export class SmartlifeClient {
  private v1Token = "";
  private v3Token = "";
  private v3Prefix: string | null = null;
  constructor(private readonly credentials: Credentials, private readonly base = baseUrl()) {}

  private async send(path: string, init: RequestInit) {
    let response: Response;
    let raw: string;
    try {
      response = await fetch(this.base + path, { ...init, redirect: "manual", signal: AbortSignal.timeout(30_000) });
      raw = await response.text();
    } catch (error) {
      // العنوان يحمل رمز الدخول في v1، فلا يُذكر في الخطأ.
      throw new SmartlifeUnreachable(`تعذر الاتصال بـ Smartlife: ${error instanceof Error ? error.name : "خطأ"}`);
    }
    let body: unknown;
    try {
      body = JSON.parse(raw);
    } catch {
      throw new SmartlifeUnreachable(`رد غير مفهوم من Smartlife (${response.status})`);
    }
    if (response.status >= 500) throw new SmartlifeUnreachable(`خطأ في خادم Smartlife (${response.status}) ${messageOf(body)}`.trim());
    return { status: response.status, body };
  }

  private async login(version: 1 | 3) {
    const { company, username, password } = this.credentials;
    const fields: Record<string, string> = version === 1 ? { company, username, password } : { login_company: company, username, password, app_type: "desktop", app_version: "1.0.0" };
    const path = version === 1 ? "/api/v1.0/login" : "/api/v3/user/login";
    const form = () => this.send(path, { method: "POST", body: new URLSearchParams(fields) });
    let reply = version === 1 ? await form() : await this.send(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(fields) });
    if (version === 3 && isRow(reply.body) && isRow(reply.body.errors)) reply = await form();
    const token = findField(reply.body, /token/i);
    if (!token) throw new SmartlifeRefused(messageOf(reply.body) || "رفض Smartlife بيانات الدخول");
    if (version === 1) this.v1Token = token;
    else {
      this.v3Token = token;
      this.v3Prefix = null;
    }
  }

  async v1(path: string, fields: Record<string, string | number> = {}, method: "GET" | "POST" = "POST"): Promise<unknown> {
    for (let attempt = 0; ; attempt++) {
      if (!this.v1Token) await this.login(1);
      const [route, extra = ""] = path.split("?");
      const query = new URLSearchParams(extra);
      query.set("token", this.v1Token);
      query.set("company", this.credentials.company);
      const { body } = await this.send(`/api/v1.0/${route}?${query}`, method === "GET" ? { method } : { method, body: new URLSearchParams(Object.entries(fields).map(([name, value]) => [name, String(value)])) });
      if (isRow(body) && truthy(body.no_login) && attempt === 0) {
        this.v1Token = "";
        continue;
      }
      if (isRow(body) && truthy(body.error)) throw new SmartlifeRefused(messageOf(body) || "رفض Smartlife الطلب");
      return body;
    }
  }

  async v3(path: string, payload?: unknown): Promise<unknown> {
    const unauthorized = (reply: { status: number; body: unknown }) => reply.status === 401 || (isRow(reply.body) && reply.body.success === false && /token|authoriz|logged|تسجيل الدخول/i.test(messageOf(reply.body)));
    const call = (prefix: string) => this.send(`/api/v3/${path}`, {
      method: payload === undefined ? "GET" : "POST",
      headers: { Authorization: prefix + this.v3Token, ...(payload === undefined ? {} : { "Content-Type": "application/json" }) },
      body: payload === undefined ? undefined : JSON.stringify(payload),
    });
    for (let attempt = 0; ; attempt++) {
      if (!this.v3Token) await this.login(3);
      let reply: { status: number; body: unknown } | undefined;
      for (const prefix of this.v3Prefix === null ? V3_FORMATS : [this.v3Prefix]) {
        reply = await call(prefix);
        if (!unauthorized(reply)) {
          this.v3Prefix = prefix;
          break;
        }
      }
      if (unauthorized(reply!)) {
        this.v3Token = "";
        if (attempt === 0) continue;
        throw new SmartlifeRefused(messageOf(reply!.body) || "رفض Smartlife رمز الدخول");
      }
      const { status, body } = reply!;
      if (status >= 400 || (isRow(body) && (body.success === false || truthy(body.error)))) throw new SmartlifeRefused(messageOf(body) || `رفض Smartlife الطلب (${status})`);
      return body;
    }
  }

  /** كل سجلات قائمة في v3، وصفحاتها بالإزاحة لا برقم الصفحة. */
  async v3All(path: string, limit = 500, maxRows = 100_000): Promise<Row[]> {
    const all = new Map<string, Row>();
    let total = 0;
    for (let offset = 0; offset < maxRows; ) {
      const body = await this.v3(`${path}?limit=${limit}&offset=${offset}`);
      total = num(findField(body, /^total_count$/)) || total;
      const rows = rowsOf(body);
      const before = all.size;
      for (const row of rows) all.set(text(row.id), row);
      if (!rows.length || all.size === before) break;
      offset += rows.length;
      if (total && offset >= total) break;
    }
    // قائمة ناقصة أخطر من عدم التحديث: قد نظن الصنف غير موجود.
    if (total && all.size < total * 0.98) throw new SmartlifeUnreachable(`قرأنا ${all.size} من ${total} سجلاً فقط`);
    return Array.from(all.values());
  }

  /** كل صفحات قائمة في v1. */
  async v1All(path: string, fields: Record<string, string | number> = {}, limit = 1000, maxPages = 30): Promise<Row[]> {
    const all = new Map<string, Row>();
    // الصفحة 0 والصفحة 1 قد تكونان الصفحة نفسها، فلا ننتهي إلا بعد صفحتين بلا جديد.
    for (let page = 0, idle = 0; page < maxPages && idle < 2; page++) {
      const before = all.size;
      const rows = rowsOf(await this.v1(path, { ...fields, page, limit }));
      for (const row of rows) all.set(text(row.id), row);
      idle = all.size === before ? idle + 1 : 0;
      if (!rows.length && page) break;
    }
    return Array.from(all.values());
  }
}

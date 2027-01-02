/**
 * The WhatsApp service on its own, for a small server that may run all day
 * (hosting/whatsapp/install.sh). masdarpos.online calls it over HTTPS with the
 * key in x-api-key; server/whatsappService.ts is the client.
 */
import { createHash, timingSafeEqual } from "node:crypto";
import http from "node:http";
import { localWhatsApp } from "./localWhatsAppService";

const MAX_BODY_BYTES = 25 * 1024 * 1024;
const digest = (value: string) => createHash("sha256").update(value).digest();

class HttpError extends Error {
  constructor(
    public readonly code: number,
    message: string
  ) {
    super(message);
  }
}

async function readJson(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY_BYTES) throw new HttpError(413, "Request is too large");
    chunks.push(chunk as Buffer);
  }
  if (!size) return {};
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (body && typeof body === "object" && !Array.isArray(body)) return body;
  } catch {
    // falls through to the same answer as a body that is not an object
  }
  throw new HttpError(400, "Invalid JSON");
}

function text(body: Record<string, unknown>, key: string, fallback?: string): string {
  const value = body[key];
  if (typeof value === "string" && value) return value;
  if (fallback !== undefined) return fallback;
  throw new HttpError(400, `${key} is required`);
}

export function createWhatsAppServer(apiKey: string, service = localWhatsApp) {
  if (apiKey.length < 24) throw new Error("WHATSAPP_SERVICE_API_KEY must have at least 24 characters");
  const expected = digest(apiKey);

  const routes: Record<string, (body: Record<string, unknown>) => unknown> = {
    "GET /status": () => service.getStatus(),
    "GET /qr": () => service.getQR(),
    "GET /health": () => service.getHealth(),
    "GET /log": () => service.getLog(),
    "POST /connect": async () => {
      await service.reconnect();
      return { success: true };
    },
    "POST /disconnect": async () => {
      await service.disconnect();
      return { success: true };
    },
    "POST /send": async body => {
      await service.send(text(body, "phone"), text(body, "message"), text(body, "type", "manual"));
      return { success: true };
    },
    "POST /send-document": async body => {
      await service.sendDocument(
        text(body, "phone"),
        text(body, "base64"),
        text(body, "fileName"),
        text(body, "caption", ""),
        text(body, "type", "invoice")
      );
      return { success: true };
    },
    "POST /send-bulk": body => {
      const list = Array.isArray(body.recipients) ? body.recipients : [];
      const recipients = list
        .filter(item => item && typeof item.phone === "string" && item.phone)
        .map(item => ({ phone: item.phone as string, name: typeof item.name === "string" ? item.name : undefined }));
      if (!recipients.length) throw new HttpError(400, "recipients is required");
      return service.sendBulk(recipients, text(body, "message"), text(body, "type", "reminder"));
    },
    // Baileys looks after its own files; removing some of them by age breaks the session.
    "POST /cleanup-session": () => ({ removed: 0, kept: 1, total: 1 }),
  };

  return http.createServer(async (req, res) => {
    const reply = (code: number, body: unknown) => {
      if (res.headersSent || res.destroyed) return;
      res.writeHead(code, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
      res.end(JSON.stringify(body));
    };
    try {
      const path = (req.url || "/").split("?")[0];
      // Says only that the program runs, for the installer and the updater.
      if (req.method === "GET" && path === "/ping") return reply(200, { ok: true });
      const given = req.headers["x-api-key"];
      if (typeof given !== "string" || !timingSafeEqual(digest(given), expected)) return reply(401, { error: "Unauthorized" });
      const route = routes[`${req.method} ${path}`];
      if (!route) return reply(404, { error: "Not found" });
      reply(200, await route(req.method === "POST" ? await readJson(req) : {}));
    } catch (error) {
      reply(error instanceof HttpError ? error.code : 500, { error: error instanceof Error ? error.message : "Failed" });
    }
  });
}

import makeWASocket, {
  Browsers,
  DisconnectReason,
  useMultiFileAuthState,
  type WASocket,
} from "@whiskeysockets/baileys";
import QRCode from "qrcode";
import pino from "pino";
import fs from "node:fs/promises";
import path from "node:path";

export type LocalWhatsAppStatus = "disconnected" | "connecting" | "qr" | "connected";

type LogEntry = {
  phone: string;
  message: string;
  status: "sent" | "failed";
  type?: string;
  error?: string;
  at: number;
};

const logger = pino({ level: process.env.WHATSAPP_LOG_LEVEL || "warn" });
const authDir = path.resolve(process.env.WHATSAPP_AUTH_DIR || ".data/whatsapp-auth");
const MAX_LOG_ENTRIES = 500;

class LocalWhatsAppService {
  private socket: WASocket | null = null;
  private status: LocalWhatsAppStatus = "disconnected";
  private qr: string | null = null;
  private number: string | null = null;
  private name: string | null = null;
  private lastError: string | null = null;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private reconnecting = false;
  private started = false;
  private startedAt = Date.now();
  private lastConnectedAt: number | null = null;
  private lastDisconnectAt: number | null = null;
  private reconnectCount = 0;
  private logs: LogEntry[] = [];
  private queue: Promise<unknown> = Promise.resolve();

  async start() {
    if (this.started) return;
    this.started = true;
    this.startedAt = Date.now();
    await fs.mkdir(authDir, { recursive: true });
    await this.connect();
  }

  private async connect() {
    if (this.reconnecting) return;
    this.reconnecting = true;
    this.status = "connecting";
    this.lastError = null;
    try {
      const { state, saveCreds } = await useMultiFileAuthState(authDir);
      const socket = makeWASocket({
        auth: state,
        browser: Browsers.ubuntu("Chrome"),
        logger,
        markOnlineOnConnect: false,
        syncFullHistory: false,
        connectTimeoutMs: 60000,
        defaultQueryTimeoutMs: 60000,
      });
      this.socket = socket;
      socket.ev.on("creds.update", saveCreds);
      socket.ev.on("connection.update", async (update) => {
        const { connection, lastDisconnect, qr } = update;
        if (qr) {
          this.qr = await QRCode.toDataURL(qr, { width: 320, margin: 2 });
          this.status = "qr";
          this.lastError = null;
        }
        if (connection === "open") {
          this.status = "connected";
          this.qr = null;
          this.lastError = null;
          this.number = socket.user?.id?.split(":")[0] || null;
          this.name = socket.user?.name || null;
          this.lastConnectedAt = Date.now();
        } else if (connection === "close") {
          this.socket = null;
          this.status = "disconnected";
          this.lastDisconnectAt = Date.now();
          const code = (lastDisconnect?.error as { output?: { statusCode?: number } } | undefined)?.output?.statusCode;
          if (code === DisconnectReason.loggedOut) {
            this.lastError = "WhatsApp session was logged out. Scan a new QR code to reconnect.";
            await fs.rm(authDir, { recursive: true, force: true }).catch(() => undefined);
            await fs.mkdir(authDir, { recursive: true });
          } else {
            this.lastError = "WhatsApp connection closed; reconnecting automatically.";
          }
          this.scheduleReconnect();
        }
      });
    } catch (error) {
      this.status = "disconnected";
      this.lastError = error instanceof Error ? error.message : "WhatsApp connection failed";
      this.scheduleReconnect();
    } finally {
      this.reconnecting = false;
    }
  }

  private scheduleReconnect() {
    if (this.reconnectTimer) return;
    this.reconnectCount += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.connect();
    }, Math.min(30000, 2000 + this.reconnectCount * 1000));
  }

  private jid(phone: string) {
    const digits = phone.replace(/\D/g, "");
    if (!digits) throw new Error("Invalid phone number");
    return `${digits}@s.whatsapp.net`;
  }

  private addLog(entry: LogEntry) {
    this.logs.unshift(entry);
    if (this.logs.length > MAX_LOG_ENTRIES) this.logs.length = MAX_LOG_ENTRIES;
  }

  getStatus() {
    return {
      status: this.status,
      number: this.number,
      name: this.name,
      error: this.lastError,
      queueLength: 0,
    };
  }

  getQR() {
    return { status: this.status, qr: this.qr, error: this.lastError };
  }

  getHealth() {
    const sent = this.logs.filter((entry) => entry.status === "sent");
    const failed = this.logs.filter((entry) => entry.status === "failed");
    const now = Date.now();
    const dayAgo = now - 24 * 60 * 60 * 1000;
    return {
      ...this.getStatus(),
      consecutiveTimeouts: 0,
      authFileCount: 1,
      sent24h: sent.filter((entry) => entry.at >= dayAgo).length,
      failed24h: failed.filter((entry) => entry.at >= dayAgo).length,
      serviceStartedAt: this.startedAt,
      lastConnectedAt: this.lastConnectedAt,
      lastDisconnectAt: this.lastDisconnectAt,
      lastSentAt: sent[0]?.at ?? null,
      lastFailedAt: failed[0]?.at ?? null,
      sentCount: sent.length,
      failedCount: failed.length,
      reconnectCount: this.reconnectCount,
      forceReconnectCount: 0,
      lastForceReconnectAt: null,
      lastForceReconnectReason: null,
      lastCleanupAt: null,
      lastCleanupRemoved: 0,
    };
  }

  async ensureStarted() {
    if (!this.started) await this.start();
  }

  async reconnect() {
    await this.ensureStarted();
    if (this.socket) await this.socket.ws?.close?.();
    this.socket = null;
    this.qr = null;
    this.status = "connecting";
    await this.connect();
  }

  async disconnect() {
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    await this.socket?.logout().catch(() => undefined);
    this.socket = null;
    this.qr = null;
    this.status = "disconnected";
    this.number = null;
    this.name = null;
  }

  async send(phone: string, message: string, type = "manual") {
    await this.ensureStarted();
    if (this.status !== "connected" || !this.socket) throw new Error("WhatsApp is not connected");
    const entry = { phone, message, type, at: Date.now() };
    try {
      await this.socket.sendMessage(this.jid(phone), { text: message });
      this.addLog({ ...entry, status: "sent" });
    } catch (error) {
      this.addLog({ ...entry, status: "failed", error: error instanceof Error ? error.message : "send failed" });
      throw error;
    }
  }

  async sendDocument(phone: string, base64: string, fileName: string, caption = "", type = "invoice") {
    await this.ensureStarted();
    if (this.status !== "connected" || !this.socket) throw new Error("WhatsApp is not connected");
    await this.socket.sendMessage(this.jid(phone), {
      document: Buffer.from(base64, "base64"),
      mimetype: "application/pdf",
      fileName,
      caption,
    });
    this.addLog({ phone, message: caption, type, status: "sent", at: Date.now() });
  }

  async sendBulk(recipients: { phone: string; name?: string }[], message: string, type = "reminder") {
    let queued = 0;
    for (const recipient of recipients) {
      this.queue = this.queue.then(async () => {
        await this.send(recipient.phone, message.replace(/\{name\}/gi, recipient.name || ""), type);
        queued += 1;
      });
    }
    await this.queue;
    return { queued };
  }

  getLog() {
    return { log: this.logs };
  }
}

export const localWhatsApp = new LocalWhatsAppService();

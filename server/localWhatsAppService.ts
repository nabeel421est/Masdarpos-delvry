import makeWASocket, {
  Browsers,
  DisconnectReason,
  fetchLatestWaWebVersion,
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
const BULK_PAUSE_MS = Number(process.env.WHATSAPP_BULK_PAUSE_MS) || 3000;
const WEB_VERSION_CACHE_MS = 6 * 60 * 60 * 1000;
const MAX_RECONNECT_DELAY_MS = 120000;

class LocalWhatsAppService {
  private socket: WASocket | null = null;
  private status: LocalWhatsAppStatus = "disconnected";
  private qr: string | null = null;
  private number: string | null = null;
  private name: string | null = null;
  private lastError: string | null = null;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private reconnecting = false;
  private generation = 0;
  private manualDisconnect = false;
  private started = false;
  private startedAt = Date.now();
  private lastConnectedAt: number | null = null;
  private lastDisconnectAt: number | null = null;
  private lastConnectionUpdateAt: number | null = null;
  private reconnectCount = 0;
  private logs: LogEntry[] = [];
  private queue: Promise<unknown> = Promise.resolve();
  private queued = 0;
  private connectPromise: Promise<void> | null = null;
  private webVersion: [number, number, number] | null = null;
  private webVersionFetchedAt = 0;
  private webVersionPromise: Promise<[number, number, number] | undefined> | null = null;

  async start() {
    if (this.started) return;
    this.started = true;
    this.manualDisconnect = false;
    this.startedAt = Date.now();
    await fs.mkdir(authDir, { recursive: true });
    await this.connect();
  }

  private async connect() {
    if (this.manualDisconnect) return;
    if (this.connectPromise) return this.connectPromise;
    this.connectPromise = this.openSocket();
    try {
      await this.connectPromise;
    } finally {
      this.connectPromise = null;
    }
  }

  /** Resolve the current Web client once per cache window, with a safe fallback. */
  private async resolveWebVersion() {
    const configured = process.env.WHATSAPP_WEB_VERSION?.match(/^\d+,\d+,\d+$/);
    if (configured) {
      return configured[0].split(",").map(Number) as [number, number, number];
    }

    const now = Date.now();
    if (this.webVersion && now - this.webVersionFetchedAt < WEB_VERSION_CACHE_MS) {
      return this.webVersion;
    }
    if (this.webVersionPromise) return this.webVersionPromise;

    this.webVersionPromise = fetchLatestWaWebVersion()
      .then((result) => {
        if (!result.isLatest || !Array.isArray(result.version) || result.version.length !== 3) {
          logger.warn({ isLatest: result.isLatest }, "WhatsApp Web version is not confirmed latest; using Baileys fallback");
          return undefined;
        }
        const version = result.version as [number, number, number];
        this.webVersion = version;
        this.webVersionFetchedAt = Date.now();
        logger.info({ version: version.join(".") }, "Using current WhatsApp Web version");
        return version;
      })
      .catch((error) => {
        logger.warn({ error: error instanceof Error ? error.message : "version fetch failed" }, "Could not fetch WhatsApp Web version; using Baileys fallback");
        return undefined;
      })
      .finally(() => {
        this.webVersionPromise = null;
      });

    return this.webVersionPromise;
  }

  private async openSocket() {
    if (this.reconnecting || this.manualDisconnect) return;
    this.reconnecting = true;
    this.status = "connecting";
    this.lastError = null;
    const generation = ++this.generation;
    try {
      const { state, saveCreds } = await useMultiFileAuthState(authDir);
      const webVersion = await this.resolveWebVersion();
      const socket = makeWASocket({
        auth: state,
        browser: Browsers.ubuntu("Chrome"),
        logger,
        markOnlineOnConnect: false,
        syncFullHistory: false,
        connectTimeoutMs: 60000,
        defaultQueryTimeoutMs: 60000,
        keepAliveIntervalMs: 20000,
        qrTimeout: 120000,
        ...(webVersion ? { version: webVersion } : {}),
      });
      this.socket = socket;
      socket.ev.on("creds.update", saveCreds);
      socket.ev.on("connection.update", async (update) => {
        // تجاهل أحداث socket قديم وصلت بعد إنشاء socket جديد.
        if (generation !== this.generation || this.socket !== socket) return;
        this.lastConnectionUpdateAt = Date.now();
        const { connection, lastDisconnect, qr } = update;
        if (qr) {
          this.qr = await QRCode.toDataURL(qr, { width: 320, margin: 2 });
          this.status = "qr";
          this.lastError = null;
        }
        if (connection === "open") {
          if (this.reconnectTimer) {
            clearTimeout(this.reconnectTimer);
            this.reconnectTimer = null;
          }
          this.status = "connected";
          this.qr = null;
          this.lastError = null;
          this.reconnectCount = 0;
          this.number = socket.user?.id?.split(":")[0] || null;
          this.name = socket.user?.name || null;
          this.lastConnectedAt = Date.now();
        } else if (connection === "close") {
          this.socket = null;
          this.status = "disconnected";
          this.lastDisconnectAt = Date.now();
          const disconnectError = lastDisconnect?.error as
            | { message?: string; output?: { statusCode?: number } }
            | undefined;
          const code = disconnectError?.output?.statusCode;
          const reason = code ? DisconnectReason[code] || `code ${code}` : "unknown";
          if (code === DisconnectReason.loggedOut) {
            this.lastError = "WhatsApp session was logged out. Scan a new QR code to reconnect.";
            await fs.rm(authDir, { recursive: true, force: true }).catch(() => undefined);
            await fs.mkdir(authDir, { recursive: true });
          } else if (code === DisconnectReason.badSession) {
            this.lastError = "WhatsApp session is invalid. Scan a new QR code to reconnect.";
            await fs.rm(authDir, { recursive: true, force: true }).catch(() => undefined);
            await fs.mkdir(authDir, { recursive: true });
          } else if (code === DisconnectReason.connectionReplaced) {
            this.lastError = "WhatsApp was connected from another device or service. Reconnect from this server after closing the other session.";
          } else {
            this.lastError = `WhatsApp connection closed (${reason}${disconnectError?.message ? `: ${disconnectError.message}` : ""}); reconnecting automatically.`;
          }
          logger.warn({ code, reason, error: disconnectError?.message }, "WhatsApp connection closed");
          if (code === 405 || code === 428) {
            // A version rejection is not a logout. Keep auth files and refresh
            // the cached Web version for the next reconnect attempt.
            this.webVersion = null;
            this.webVersionFetchedAt = 0;
            logger.warn({ code }, "WhatsApp rejected the Web client version; refreshing it for the next reconnect");
          }
          if (!this.manualDisconnect) {
            // لا نترك الخدمة متوقفة بعد connectionReplaced؛ نحاول استعادة الجلسة
            // مع إبقاء ملفات الاعتماد كما هي حتى لا نطلب QR بلا داعٍ.
            this.scheduleReconnect(
              code === DisconnectReason.restartRequired
                ? 500
                : code === DisconnectReason.connectionReplaced
                  ? 60000
                  : undefined,
            );
          }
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

  private scheduleReconnect(delayMs?: number) {
    if (this.reconnectTimer || this.manualDisconnect || this.status === "qr" || this.status === "connecting") return;
    this.reconnectCount += 1;
    const backoff = Math.min(MAX_RECONNECT_DELAY_MS, 2000 * 2 ** Math.min(this.reconnectCount - 1, 6));
    const delay = delayMs ?? backoff;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.connect();
    }, delay);
    this.reconnectTimer.unref?.();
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
      queueLength: this.queued,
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
      lastConnectionUpdateAt: this.lastConnectionUpdateAt,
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
    this.manualDisconnect = false;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    this.generation += 1;
    if (this.socket) await this.socket.ws?.close?.();
    this.socket = null;
    this.qr = null;
    this.status = "connecting";
    await this.connect();
  }

  async disconnect() {
    this.manualDisconnect = true;
    this.generation += 1;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    await this.socket?.logout().catch(() => undefined);
    this.socket = null;
    this.qr = null;
    this.status = "disconnected";
    this.number = null;
    this.name = null;
    this.lastError = null;
  }

  async send(phone: string, message: string, type = "manual") {
    await this.ensureStarted();
    const entry = { phone, message, type, at: Date.now() };
    if (this.status !== "connected" || !this.socket) {
      this.addLog({ ...entry, status: "failed", error: "WhatsApp is not connected" });
      throw new Error("WhatsApp is not connected");
    }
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

  /**
   * Queues the messages and returns at once: a long list takes minutes, and one
   * bad number must not stop the rest. The pause between messages is on purpose,
   * because WhatsApp blocks numbers that send in bursts.
   */
  async sendBulk(recipients: { phone: string; name?: string }[], message: string, type = "reminder") {
    for (const recipient of recipients) {
      this.queued += 1;
      this.queue = this.queue.then(async () => {
        const text = message.replace(/\{name\}/gi, () => recipient.name || "");
        try {
          await this.send(recipient.phone, text, type);
        } catch (error) {
          logger.warn({ error: error instanceof Error ? error.message : "send failed" }, "Queued WhatsApp message failed");
        } finally {
          this.queued -= 1;
        }
        if (this.queued > 0) await new Promise((resolve) => setTimeout(resolve, BULK_PAUSE_MS + Math.random() * BULK_PAUSE_MS));
      });
    }
    return { queued: recipients.length };
  }

  getLog() {
    return { log: this.logs };
  }
}

export const localWhatsApp = new LocalWhatsAppService();

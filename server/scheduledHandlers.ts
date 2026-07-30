import type { Request, Response } from "express";
import { sdk } from "./_core/sdk";
import * as db from "./db";
import { sendDueBroadcasts } from "./scheduledBroadcasts";
import { runWhatsAppHealthCheck } from "./whatsappMonitor";

// معالج الأرشفة التلقائية: يؤرشف الطلبات المسلّمة الأقدم من 90 يوماً
// يُستدعى من كرون Heartbeat عبر POST /api/scheduled/archiveOldOrders
export async function archiveOldOrdersHandler(req: Request, res: Response) {
  try {
    const user = await sdk.authenticateRequest(req);
    if (!user.isCron || !user.taskUid) {
      res.status(403).json({ error: "cron-only" });
      return;
    }
    const result = await db.archiveOldDeliveredOrders(90);
    res.json({ ok: true, archived: result.archived });
  } catch (error) {
    const err = error as Error;
    res.status(500).json({
      error: err.message,
      stack: err.stack,
      context: { url: req.originalUrl },
      timestamp: new Date().toISOString(),
    });
  }
}

// معالج إرسال الإشعارات الجماعية المجدولة المستحقة
// يُستدعى من كرون Heartbeat كل دقيقة عبر POST /api/scheduled/sendDueBroadcasts
export async function sendDueBroadcastsHandler(req: Request, res: Response) {
  try {
    const user = await sdk.authenticateRequest(req);
    if (!user.isCron || !user.taskUid) {
      res.status(403).json({ error: "cron-only" });
      return;
    }
    const result = await sendDueBroadcasts();
    res.json({ ok: true, ...result });
  } catch (error) {
    const err = error as Error;
    res.status(500).json({
      error: err.message,
      stack: err.stack,
      context: { url: req.originalUrl },
      timestamp: new Date().toISOString(),
    });
  }
}

// معالج مراقبة صحة واتساب: يفحص الخدمة ويرسل تنبيهاً للمدير عند المشاكل
// يُستدعى من كرون Heartbeat كل 10 دقائق عبر POST /api/scheduled/whatsappHealthCheck
export async function whatsappHealthCheckHandler(req: Request, res: Response) {
  try {
    const user = await sdk.authenticateRequest(req);
    if (!user.isCron || !user.taskUid) {
      res.status(403).json({ error: "cron-only" });
      return;
    }
    const result = await runWhatsAppHealthCheck();
    res.json({ ...result, handled: true });
  } catch (error) {
    const err = error as Error;
    res.status(500).json({
      error: err.message,
      stack: err.stack,
      context: { url: req.originalUrl },
      timestamp: new Date().toISOString(),
    });
  }
}

import type { Request, Response } from "express";
import { sdk } from "./_core/sdk";
import * as db from "./db";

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

import * as db from "./db";
import { sendDueBroadcasts } from "./scheduledBroadcasts";
import { runWhatsAppHealthCheck } from "./whatsappMonitor";

const MINUTE = 60_000;

function every(intervalMs: number, name: string, job: () => Promise<unknown>) {
  let running = false;
  const timer = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await job();
    } catch (error) {
      console.error(`[Scheduler] ${name} failed:`, error);
    } finally {
      running = false;
    }
  }, intervalMs);
  timer.unref();
}

/**
 * بديل كرون Manus. معطّل افتراضياً حتى لا ترسل نسخة تجريبية، تعمل على بيانات منسوخة،
 * رسائل مكررة للعملاء. فعّله بعد الانتقال النهائي فقط: INTERNAL_SCHEDULER_ENABLED=true
 */
export function startInternalScheduler() {
  if (process.env.INTERNAL_SCHEDULER_ENABLED !== "true") return;
  every(MINUTE, "sendDueBroadcasts", sendDueBroadcasts);
  every(10 * MINUTE, "whatsappHealthCheck", runWhatsAppHealthCheck);
  every(24 * 60 * MINUTE, "archiveOldOrders", () =>
    db.archiveOldDeliveredOrders(90)
  );
  // لا ننتظر يوماً كاملاً بعد كل إعادة تشغيل.
  void db
    .archiveOldDeliveredOrders(90)
    .catch(error => console.error("[Scheduler] archiveOldOrders failed:", error));
}

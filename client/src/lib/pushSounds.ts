// أصوات مخصصة حسب نوع حدث الإشعار (order/message/instruction/general)
// تُشغَّل عبر Web Audio عند استقبال postMessage من الـ Service Worker والتطبيق مفتوح
export type PushKind = "order" | "message" | "instruction" | "general";

function getCtx(): AudioContext | null {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    return new AudioCtx();
  } catch {
    return null;
  }
}

function tone(ctx: AudioContext, freq: number, start: number, duration: number, type: OscillatorType = "sine", volume = 0.3) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.001, ctx.currentTime + start);
  gain.gain.exponentialRampToValueAtTime(volume, ctx.currentTime + start + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + duration);
  osc.start(ctx.currentTime + start);
  osc.stop(ctx.currentTime + start + duration);
}

/** طلب جديد: نغمة صاعدة قوية مكررة (دو-مي-صول-دو) */
function playOrderSound(ctx: AudioContext) {
  for (let r = 0; r < 2; r++) {
    const base = r * 0.85;
    tone(ctx, 523, base, 0.15, "triangle", 0.35);
    tone(ctx, 659, base + 0.15, 0.15, "triangle", 0.35);
    tone(ctx, 784, base + 0.3, 0.15, "triangle", 0.35);
    tone(ctx, 1047, base + 0.45, 0.3, "triangle", 0.4);
  }
}

/** رسالة محادثة: نغمتان قصيرتان لطيفتان */
function playMessageSound(ctx: AudioContext) {
  tone(ctx, 880, 0, 0.12, "sine", 0.3);
  tone(ctx, 1175, 0.14, 0.2, "sine", 0.3);
}

/** تعليمات: ثلاث نبضات تنبيهية متساوية */
function playInstructionSound(ctx: AudioContext) {
  tone(ctx, 740, 0, 0.16, "square", 0.18);
  tone(ctx, 740, 0.24, 0.16, "square", 0.18);
  tone(ctx, 988, 0.48, 0.3, "square", 0.2);
}

/** عام/تجريبي: نغمة واحدة واضحة */
function playGeneralSound(ctx: AudioContext) {
  tone(ctx, 660, 0, 0.2, "sine", 0.3);
  tone(ctx, 880, 0.22, 0.25, "sine", 0.3);
}

/** تشغيل الصوت المناسب حسب نوع الحدث */
export function playPushSound(kind: PushKind) {
  const ctx = getCtx();
  if (!ctx) return;
  switch (kind) {
    case "order":
      playOrderSound(ctx);
      break;
    case "message":
      playMessageSound(ctx);
      break;
    case "instruction":
      playInstructionSound(ctx);
      break;
    default:
      playGeneralSound(ctx);
  }
}

let listenerAttached = false;
/** ربط مستمع رسائل الـ Service Worker لتشغيل الصوت المخصص عند وصول إشعار والتطبيق مفتوح */
export function attachPushSoundListener() {
  if (listenerAttached) return;
  if (!("serviceWorker" in navigator)) return;
  listenerAttached = true;
  navigator.serviceWorker.addEventListener("message", (event) => {
    const msg = event.data as { type?: string; kind?: PushKind; alarm?: string } | null;
    // تنبيه الطلب المتاح ترنّ له شاشة المندوب نفسها (DriverOrderAlarm).
    if (msg && msg.type === "push-received" && !msg.alarm) {
      playPushSound(msg.kind ?? "general");
    }
  });
}


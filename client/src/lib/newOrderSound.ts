// نغمة إشعار "طلب جديد" الموحّدة (الملف المرفوع من المالك) — تُستخدم في لوحة الإدارة وبوابة المندوب
// عند تعذّر تشغيل الملف (حظر المتصفح/فشل التحميل) نعود لنغمة Web Audio احتياطية
export const NEW_ORDER_TONE_URL = "/manus-storage/new-order-tone_ce78bcd0.mp3";

let cachedAudio: HTMLAudioElement | null = null;

function playFallbackBeep() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const playTone = (freq: number, start: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, ctx.currentTime + start);
      gain.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + duration);
      osc.start(ctx.currentTime + start);
      osc.stop(ctx.currentTime + start + duration);
    };
    playTone(880, 0, 0.25);
    playTone(1174.66, 0.18, 0.3);
  } catch {
    // Web Audio غير متاح
  }
}

// تشغيل نغمة الطلب الجديد المرفقة (مع إعادة الاستخدام لنفس عنصر الصوت)
export function playNewOrderTone() {
  try {
    if (!cachedAudio) {
      cachedAudio = new Audio(NEW_ORDER_TONE_URL);
      cachedAudio.preload = "auto";
    }
    cachedAudio.currentTime = 0;
    cachedAudio.volume = 1;
    const p = cachedAudio.play();
    if (p && typeof p.catch === "function") {
      p.catch(() => playFallbackBeep());
    }
  } catch {
    playFallbackBeep();
  }
}

export function stopNewOrderTone() {
  cachedAudio?.pause();
}

/** المتصفح لا يسمح بالرنين إلا بعد لمسة؛ تشغيل صامت عند أول لمسة يفتح الباب للتنبيهات التالية. */
export function unlockNewOrderTone() {
  if (cachedAudio && !cachedAudio.paused) return;
  const audio = (cachedAudio ??= new Audio(NEW_ORDER_TONE_URL));
  audio.preload = "auto";
  audio.muted = true;
  audio.play().then(() => audio.pause()).catch(() => {}).finally(() => { audio.muted = false; });
}

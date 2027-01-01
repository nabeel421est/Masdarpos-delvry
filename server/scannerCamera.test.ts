import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

function fakeStream() {
  const track = {
    readyState: "live",
    stop() {
      track.readyState = "ended";
    },
  };
  return { getTracks: () => [track], getVideoTracks: () => [track] };
}

async function load(userAgent: string) {
  const getUserMedia = vi.fn(async () => fakeStream());
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("document", { hidden: false });
  vi.stubGlobal("navigator", { userAgent, platform: "", maxTouchPoints: 0, mediaDevices: { getUserMedia } });
  vi.resetModules();
  return { getUserMedia, camera: await import("../client/src/lib/scannerCamera") };
}

describe("كاميرا قارئ الباركود", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("على الآيفون تبقى جاهزة بين القراءات، فلا يُطلب الإذن من جديد", async () => {
    const { camera, getUserMedia } = await load("iPhone");
    const first = await camera.openCamera();
    camera.releaseCamera(true);
    vi.advanceTimersByTime(9 * 60_000);
    expect(await camera.openCamera()).toBe(first);
    vi.advanceTimersByTime(60 * 60_000);
    expect(first.getVideoTracks()[0].readyState).toBe("live");
    expect(getUserMedia).toHaveBeenCalledTimes(1);
  });

  it("تُطفأ بعد 10 دقائق بلا قراءة", async () => {
    const { camera } = await load("iPhone");
    const stream = await camera.openCamera();
    camera.releaseCamera(true);
    vi.advanceTimersByTime(10 * 60_000);
    expect(stream.getVideoTracks()[0].readyState).toBe("ended");
  });

  it("تُطفأ فوراً في الشاشات الأخرى والأجهزة الأخرى", async () => {
    for (const [agent, keep] of [["iPhone", false], ["Windows", true]] as const) {
      const { camera } = await load(agent);
      const stream = await camera.openCamera();
      camera.releaseCamera(keep);
      expect(stream.getVideoTracks()[0].readyState).toBe("ended");
    }
  });

  it("طلبان معاً يفتحان الكاميرا مرة واحدة", async () => {
    const { camera, getUserMedia } = await load("iPhone");
    await Promise.all([camera.openCamera(), camera.openCamera()]);
    expect(getUserMedia).toHaveBeenCalledTimes(1);
  });
});

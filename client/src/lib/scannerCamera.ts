/**
 * Camera for the barcode scanner.
 *
 * iOS does not save the camera permission for a home screen app: it asks again
 * once the camera has been off for about a minute (WebKit bugs 215884, 280394).
 * So on iOS a screen that scans all day keeps the camera on between scans.
 * It goes off after IDLE_MS without a scan, and when the app is hidden, because
 * a camera that is on while the phone locks makes iOS ask again.
 * Other systems save the permission, so there the camera goes off at once.
 */
const IDLE_MS = 10 * 60_000;

let shared: MediaStream | null = null;
let pending: Promise<MediaStream> | null = null;
let idleTimer: number | undefined;

export function isIos(): boolean {
  return (
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

function isLive(stream: MediaStream | null): stream is MediaStream {
  return !!stream?.getVideoTracks().some(track => track.readyState === "live");
}

export function turnOffCamera(): void {
  window.clearTimeout(idleTimer);
  shared?.getTracks().forEach(track => track.stop());
  shared = null;
}

export function openCamera(): Promise<MediaStream> {
  window.clearTimeout(idleTimer);
  if (isLive(shared)) return Promise.resolve(shared);
  pending ??= navigator.mediaDevices
    .getUserMedia({
      audio: false,
      video: {
        facingMode: { ideal: "environment" },
        width: { ideal: 1280 },
        height: { ideal: 720 },
        frameRate: { ideal: 30, min: 15 },
      },
    })
    .then(stream => (shared = stream))
    .finally(() => (pending = null));
  return pending;
}

/** The scanner closed. keepReady: the screen is likely to scan again soon. */
export function releaseCamera(keepReady: boolean): void {
  if (!keepReady || !isIos() || document.hidden || !isLive(shared)) {
    turnOffCamera();
    return;
  }
  window.clearTimeout(idleTimer);
  idleTimer = window.setTimeout(turnOffCamera, IDLE_MS);
}

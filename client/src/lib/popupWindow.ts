export type PopupDirection = "rtl" | "ltr";

type PopupWindowOptions = {
  title: string;
  message: string;
  direction?: PopupDirection;
};

/**
 * Opens a same-origin placeholder synchronously from a user gesture. This preserves
 * the browser's popup permission while an asynchronous preview is generated.
 */
export function openPreviewPopup({ title, message, direction = "rtl" }: PopupWindowOptions): Window | null {
  const popup = window.open("about:blank", "_blank", "popup,width=1180,height=820");
  if (!popup) return null;

  try {
    popup.opener = null;
    popup.document.title = title;
    popup.document.documentElement.dir = direction;
    popup.document.documentElement.lang = direction === "rtl" ? "ar" : "en";
    popup.document.body.innerHTML = `
      <main style="min-height:100vh;margin:0;display:grid;place-items:center;background:#f8fafc;color:#0f172a;font-family:Arial,sans-serif">
        <section style="text-align:center;padding:32px;max-width:420px">
          <div style="width:42px;height:42px;border:4px solid #bae6fd;border-top-color:#0284c7;border-radius:50%;margin:0 auto 18px;animation:spin .8s linear infinite"></div>
          <strong style="font-size:18px">${message}</strong>
        </section>
      </main>
      <style>@keyframes spin{to{transform:rotate(360deg)}}</style>`;
  } catch {
    // A usable popup can still navigate even if a browser restricts document access.
  }

  return popup;
}

export function showPopupContent(popup: Window | null, url: string) {
  if (!popup || popup.closed) return false;
  popup.location.replace(url);
  return true;
}

export function closePopup(popup: Window | null) {
  if (popup && !popup.closed) popup.close();
}

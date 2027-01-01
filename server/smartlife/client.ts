/** Smartlife (SmartERP) API. v1 is documented at smarterp.top/doc, v3 at smarterp.top/api_doc/v3. */
export const SMARTLIFE_URL = "https://smarterp.top";

/** هل يصل هذا الخادم إلى Smartlife؟ طلبان بلا أي بيانات دخول. */
export async function reachSmartlife(base = SMARTLIFE_URL) {
  const probe = async (path: string, init?: RequestInit) => {
    const started = Date.now();
    try {
      const response = await fetch(base + path, { ...init, signal: AbortSignal.timeout(15_000) });
      const text = (await response.text()).trim();
      return { path, status: response.status, json: text.startsWith("{"), ms: Date.now() - started, sample: text.slice(0, 120) };
    } catch (error) {
      return { path, status: 0, json: false, ms: Date.now() - started, sample: error instanceof Error ? `${error.message} ${(error.cause as Error | undefined)?.message ?? ""}`.trim() : String(error) };
    }
  };
  const [v1, v3] = await Promise.all([
    probe("/api/v1.0/products/index", { method: "POST" }),
    probe("/api/v3/products/get_products_list"),
  ]);
  return { ok: v1.json && v3.json, v1, v3 };
}

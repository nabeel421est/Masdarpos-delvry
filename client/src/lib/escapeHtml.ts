const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

/** لنصوص المستخدمين التي توضع داخل HTML، مثل أسماء العملاء على علامات الخريطة. */
export const escapeHtml = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, character => ENTITIES[character]);

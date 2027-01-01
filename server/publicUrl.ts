/** رابط الموقع المنشور. على Render يُؤخذ تلقائياً؛ اضبط PUBLIC_APP_URL عند استخدام نطاق خاص. */
export const PUBLIC_APP_URL = (
  process.env.PUBLIC_APP_URL ||
  process.env.RENDER_EXTERNAL_URL ||
  "https://nabeel421est.github.io/Masdarpos-delvry"
).replace(/\/+$/, "");

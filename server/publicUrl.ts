/** رابط الموقع المنشور. اضبط PUBLIC_APP_URL عند الانتقال إلى النطاق الجديد. */
export const PUBLIC_APP_URL = (
  process.env.PUBLIC_APP_URL || "https://delivdash-fptcqsw5.manus.space"
).replace(/\/+$/, "");

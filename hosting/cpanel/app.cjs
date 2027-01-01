// ملف التشغيل على استضافة cPanel المشتركة (Setup Node.js App).
// القيم السرية تُضاف من واجهة cPanel، لا هنا.
const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");

const defaults = {
  NODE_ENV: "production",
  CPANEL_APP: "1",
  PUBLIC_APP_URL: "https://masdarpos.online",
  SUPABASE_URL: "https://pgvahvwusysgwhkqkfzx.supabase.co",
  SUPABASE_STORAGE_BUCKET: "masdar-files",
  // قاعدة MySQL داخل الاستضافة نفسها، لأن الاستضافة تمنع الاتصال بقواعد خارجية.
  DB_NAME: "masdpmep_masdar",
  DB_USER: "masdpmep_masdar",
  DATABASE_POOL_MAX: "4",
  INTERNAL_SCHEDULER_ENABLED: "false",
  // شروط الاستضافة المشتركة تمنع البرامج الدائمة، وربط واتساب يحتاج إليها.
  WHATSAPP_LOCAL_ENABLED: "false",
  // خدمة واتساب على خادم صغير مستقل (hosting/whatsapp). تعمل بعد إضافة WHATSAPP_SERVICE_API_KEY.
  WHATSAPP_SERVICE_URL: "https://wa.masdarpos.online",
};
for (const [key, value] of Object.entries(defaults)) process.env[key] ||= value;

// مفتاح توقيع الجلسات يُولَّد مرة واحدة ويبقى على الخادم.
if (!process.env.JWT_SECRET) {
  const file = path.join(__dirname, ".jwt-secret");
  try {
    fs.writeFileSync(file, crypto.randomBytes(32).toString("hex"), { mode: 0o600, flag: "wx" });
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
  }
  process.env.JWT_SECRET = fs.readFileSync(file, "utf8").trim();
}

import("./scripts/start.mjs").catch(error => {
  console.error("[cPanel]", error);
  const missing = ["DB_PASSWORD", "SUPABASE_SECRET_KEY", "INITIAL_ADMIN_PASSWORD"].filter(
    key => !process.env[key] && !(key === "DB_PASSWORD" && process.env.SUPABASE_DB_PASSWORD)
  );
  const text = String(error && error.message);
  const code = `${(error && error.code) || ""} `;
  let reason = "راجع ملف stderr.log في مجلد التطبيق.";
  if (missing.length) reason = `أضف هذه المتغيرات في Setup Node.js App: ${missing.join("، ")}`;
  else if (/ER_ACCESS_DENIED|Access denied|ER_BAD_DB/i.test(code + text)) reason = "لم تُنشأ قاعدة البيانات أو مستخدمها بعد، أو أن كلمة مرورها غير صحيحة.";
  else if (/timeout|ETIMEDOUT|ECONNREFUSED|EHOSTUNREACH|ENETUNREACH/i.test(code + text))
    reason = "تعذر الوصول إلى خادم قاعدة البيانات في الاستضافة.";
  else if (/INITIAL_ADMIN_PASSWORD/.test(text)) reason = "كلمة مرور الإدارة يجب أن تكون 10 أحرف على الأقل.";
  else if (/Cannot find (package|module)/.test(text)) reason = "اضغط Run NPM Install ثم Restart.";
  http
    .createServer((_req, res) => {
      res.writeHead(503, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
      res.end(`<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><title>مصدر</title>
<body style="font-family:Tahoma,sans-serif;padding:48px;line-height:1.8"><h1>لم يكتمل إعداد النظام</h1><p>${reason}</p></body></html>`);
    })
    .listen(process.env.PORT || 3000);
});

// نقطة تشغيل الخادم المستقل: تجهّز قاعدة البيانات ثم تشغّل النظام.
// 1) تكوّن DATABASE_URL من DB_NAME وDB_USER وDB_PASSWORD إن لم يُضبط.
// 2) تنشئ الجداول الناقصة، ومدير النظام الأول إن كانت قاعدة البيانات فارغة.
// 3) تنسخ الصور من OLD_SITE_URL في الخلفية إن ضُبط.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import bcrypt from "bcryptjs";
import { drizzle } from "drizzle-orm/mysql2";
import { migrate } from "drizzle-orm/mysql2/migrator";
import mysql from "mysql2/promise";

const root = path.resolve(import.meta.dirname, "..");
const env = process.env;

function resolveDatabaseUrl() {
  if (env.DATABASE_URL) return env.DATABASE_URL;
  const { DB_HOST = "127.0.0.1", DB_PORT = "3306", DB_NAME, DB_USER } = env;
  // القيمة نفسها أُدخلت على الاستضافة بالاسم القديم قبل الانتقال إلى MySQL.
  const DB_PASSWORD = env.DB_PASSWORD || env.SUPABASE_DB_PASSWORD;
  if (!DB_NAME || !DB_USER || !DB_PASSWORD) {
    throw new Error("Set DATABASE_URL, or DB_NAME, DB_USER and DB_PASSWORD");
  }
  return `mysql://${DB_USER}:${encodeURIComponent(DB_PASSWORD.trim())}@${DB_HOST}:${DB_PORT}/${DB_NAME}`;
}

async function prepareDatabase(url) {
  const client = await mysql.createConnection(url);
  try {
    await client.query("SET time_zone = '+00:00'");
    // قد تشغّل الاستضافة أكثر من نسخة معاً، فتجهّز نسخة واحدة القاعدة وتنتظر البقية.
    const [[lock]] = await client.query(
      "SELECT GET_LOCK(CONCAT(DATABASE(), '_start'), 120) AS ok"
    );
    if (Number(lock.ok) !== 1)
      throw new Error("Could not get the database setup lock");
    // الترميز الافتراضي في بعض الاستضافات لا يحفظ العربية.
    await client.query(
      "ALTER DATABASE CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
    );
    await migrate(drizzle(client), {
      migrationsFolder: path.join(root, "drizzle"),
    });
    const password = env.INITIAL_ADMIN_PASSWORD;
    const [[admins]] = await client.query("SELECT COUNT(*) AS n FROM admins");
    if (Number(admins.n) > 0) return;
    if (!password || password.length < 10) {
      throw new Error(
        "No admin exists yet: set INITIAL_ADMIN_PASSWORD (at least 10 characters)"
      );
    }
    await client.query(
      "INSERT IGNORE INTO admins (name, username, passwordHash, role) VALUES (?, 'admin', ?, 'superadmin')",
      ["مدير النظام", await bcrypt.hash(password, 10)]
    );
    console.log("[Start] Created the first admin user: admin");
  } finally {
    await client.end();
  }
}

// المفاتيح لا تحوي مسافات؛ النسخ من لوحة Supabase قد يُدخل مسافة داخل المفتاح فيُرفض.
if (env.SUPABASE_SECRET_KEY) {
  env.SUPABASE_SECRET_KEY = env.SUPABASE_SECRET_KEY.replace(/\s+/g, "");
}

try {
  env.DATABASE_URL = resolveDatabaseUrl();
  await prepareDatabase(env.DATABASE_URL);
} catch (error) {
  console.error("[Start]", error.message);
  // على cPanel يعرض app.cjs سبب الخطأ للمسؤول بدل صفحة فارغة.
  if (env.CPANEL_APP) throw error;
  process.exit(1);
}

await import("../dist/index.js");

// يشغّل cPanel التطبيق ويوقفه مراراً، فنتذكر أن النسخ اكتمل.
const copiedMarker = path.join(root, ".files-copied");
if (
  env.OLD_SITE_URL &&
  env.SUPABASE_SECRET_KEY &&
  !fs.existsSync(copiedMarker)
) {
  spawn(
    process.execPath,
    [
      path.join(root, "scripts/copy-manus-files.mjs"),
      "--commit",
      "--skip-installers",
    ],
    { stdio: "inherit", env }
  )
    .on("error", error =>
      console.error("[Start] file copy failed:", error.message)
    )
    .on("exit", code => {
      if (code === 0) fs.writeFile(copiedMarker, "", () => {});
    });
}

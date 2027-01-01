// نقطة تشغيل الخادم المستقل: تجهّز قاعدة البيانات ثم تشغّل النظام.
// 1) تكوّن DATABASE_URL من SUPABASE_DB_PASSWORD إن لم يُضبط.
// 2) تنشئ الجداول الناقصة، ومدير النظام الأول إن كانت قاعدة البيانات فارغة.
// 3) تنسخ الصور من OLD_SITE_URL في الخلفية إن ضُبط.
import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import bcrypt from "bcryptjs";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

const root = path.resolve(import.meta.dirname, "..");
const env = process.env;

// يمنح Node كل عنوان 250 جزءاً من الألف من الثانية فقط، وهذا لا يكفي لقاعدة بيانات في قارة أخرى.
const CONNECT_ATTEMPT_MS = 5_000;
net.setDefaultAutoSelectFamilyAttemptTimeout(CONNECT_ATTEMPT_MS);

/** أخطاء الاتصال المجمّعة (AggregateError) رسالتها فارغة، فنعرض رموزها. */
function describeError(error) {
  const parts = error.errors?.length ? error.errors : [error];
  return [
    ...new Set(
      parts.map(e => [e.code, e.message].filter(Boolean).join(" ") || String(e))
    ),
  ].join("; ");
}

function clientFor(connectionString) {
  const url = new URL(connectionString);
  url.searchParams.delete("sslmode");
  const local = ["localhost", "127.0.0.1"].includes(url.hostname);
  const ca = env.DATABASE_CA_CERT?.replace(/\\n/g, "\n");
  return new pg.Client({
    connectionString: url.toString(),
    connectionTimeoutMillis: 15_000,
    ssl: local ? false : ca ? { ca } : { rejectUnauthorized: false },
  });
}

/** اسم خادم الاتصال المجمّع يختلف بين مشاريع Supabase (aws-0 أو aws-1)، فنجرّب الاثنين. */
async function resolveDatabaseUrl() {
  if (env.DATABASE_URL) return env.DATABASE_URL;
  const { SUPABASE_DB_PASSWORD: password, SUPABASE_URL, SUPABASE_REGION } = env;
  if (!password || !SUPABASE_URL || !SUPABASE_REGION) {
    throw new Error(
      "Set DATABASE_URL, or SUPABASE_DB_PASSWORD with SUPABASE_URL and SUPABASE_REGION"
    );
  }
  const ref = new URL(SUPABASE_URL).hostname.split(".")[0];
  const errors = [];
  for (const prefix of ["aws-1", "aws-0"]) {
    const host = `${prefix}-${SUPABASE_REGION}.pooler.supabase.com`;
    for (const port of [5432, 6543]) {
      const candidate = `postgresql://postgres.${ref}:${encodeURIComponent(password.trim())}@${host}:${port}/postgres`;
      const client = clientFor(candidate);
      client.on("error", () => {});
      try {
        await client.connect();
        await client.end();
        return candidate;
      } catch (error) {
        errors.push(`${host}:${port}: ${describeError(error)}`);
        await client.end().catch(() => {});
      }
    }
  }
  throw new Error(`Could not connect to the database.\n${errors.join("\n")}`);
}

async function prepareDatabase(url) {
  const client = clientFor(url);
  await client.connect();
  try {
    await migrate(drizzle(client), {
      migrationsFolder: path.join(root, "drizzle"),
    });
    const password = env.INITIAL_ADMIN_PASSWORD;
    const { rows } = await client.query(
      "SELECT count(*)::int AS n FROM admins"
    );
    if (rows[0].n > 0) return;
    if (!password || password.length < 10) {
      throw new Error(
        "No admin exists yet: set INITIAL_ADMIN_PASSWORD (at least 10 characters)"
      );
    }
    await client.query(
      `INSERT INTO admins (name, username, "passwordHash", role)
       VALUES ($1, 'admin', $2, 'superadmin') ON CONFLICT (username) DO NOTHING`,
      ["مدير النظام", await bcrypt.hash(password, 10)]
    );
    console.log("[Start] Created the first admin user: admin");
  } finally {
    await client.end();
  }
}

try {
  env.DATABASE_URL = await resolveDatabaseUrl();
  // Render يعطي رابط الخدمة تلقائياً؛ النطاق الخاص يُضبط لاحقاً في PUBLIC_APP_URL.
  if (!env.PUBLIC_APP_URL && env.RENDER_EXTERNAL_URL)
    env.PUBLIC_APP_URL = env.RENDER_EXTERNAL_URL;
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
      `--network-family-autoselection-attempt-timeout=${CONNECT_ATTEMPT_MS}`,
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

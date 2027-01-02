// نسخ ملفات التخزين (/manus-storage/...) من الموقع القديم إلى حاوية Supabase بالمسارات نفسها.
//   OLD_SITE_URL=https://... DATABASE_URL=... SUPABASE_URL=... SUPABASE_SECRET_KEY=... \
//     node scripts/copy-manus-files.mjs [--commit]
// يجمع المسارات من قاعدة البيانات المنقولة ومن الكود. الموقع القديم للقراءة فقط.
// بدون --commit يعرض القائمة فقط. الملف الموجود في الحاوية لا يُستبدل، فإعادة التشغيل آمنة.
import fs from "node:fs";
import path from "node:path";
import mysql from "mysql2/promise";
import "dotenv/config";

// مفاتيح Supabase الجديدة (sb_secret_) ليست JWT، فتُرسل في apikey وحده.
function storageAuthHeaders(key) {
  return key.startsWith("sb_")
    ? { apikey: key }
    : { apikey: key, Authorization: `Bearer ${key}` };
}

const commit = process.argv.includes("--commit");
// مثبتات ويندوز القديمة كبيرة وتتصل بالموقع القديم، فلا حاجة لها على الخادم الجديد.
const skipInstallers = process.argv.includes("--skip-installers");
const env = name => {
  const value = process.env[name];
  if (!value) {
    console.error(`Set ${name}`);
    process.exit(1);
  }
  return value.replace(/\/+$/, "");
};
const databaseUrl = env("DATABASE_URL");
const oldSite = commit ? env("OLD_SITE_URL") : "";
const supabaseUrl = commit ? env("SUPABASE_URL") : "";
const secretKey = commit ? env("SUPABASE_SECRET_KEY") : "";
const bucket = process.env.SUPABASE_STORAGE_BUCKET || "masdar-files";

const keys = new Set();
const collect = text => {
  for (const match of text.matchAll(/\/manus-storage\/([^\s"'`<>()\\?#,$*{}]+)/g)) {
    let key = match[1];
    try {
      key = decodeURIComponent(key);
    } catch {
      // مسار فيه % حرفية؛ نبقيه كما هو.
    }
    if (/[^/.]/.test(key) && !key.split("/").includes("..")) keys.add(key);
  }
};

const root = path.resolve(import.meta.dirname, "..");
for (const dir of ["client", "server"]) {
  if (!fs.existsSync(path.join(root, dir))) continue;
  for (const file of fs.readdirSync(path.join(root, dir), { recursive: true })) {
    if (/\.(tsx?|css|html|yml)$/.test(file) && !/\.test\.ts$/.test(file))
      collect(fs.readFileSync(path.join(root, dir, file), "utf8"));
  }
}

const client = await mysql.createConnection(databaseUrl);
try {
  const [columns] = await client.query(
    `SELECT TABLE_NAME AS tableName, COLUMN_NAME AS columnName FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE()
        AND DATA_TYPE IN ('text', 'mediumtext', 'longtext', 'varchar', 'json')`
  );
  for (const { tableName, columnName } of columns) {
    const [rows] = await client.query(
      "SELECT CAST(?? AS CHAR) AS value FROM ?? WHERE ?? LIKE '%/manus-storage/%'",
      [columnName, tableName, columnName]
    );
    for (const row of rows) collect(String(row.value));
  }
} finally {
  await client.end();
}

const list = [...keys].filter(key => !(skipInstallers && /\.exe$/i.test(key))).sort();
console.log(`عدد الملفات: ${list.length}`);
if (!commit) {
  for (const key of list) console.log(key);
  console.log("عرض فقط. أضف --commit للنسخ.");
  process.exit(0);
}

const encodeKey = key => key.split("/").map(encodeURIComponent).join("/");
const counts = { copied: 0, existing: 0 };
const failed = [];

const authHeaders = storageAuthHeaders(secretKey);

async function copy(key) {
  const objectUrl = `${supabaseUrl}/storage/v1/object/${bucket}/${encodeKey(key)}`;
  // لا ننزّل الملف إن كان منسوخاً من قبل.
  const existing = await fetch(objectUrl, { method: "HEAD", headers: authHeaders });
  if (existing.ok) return "existing";
  const source = await fetch(`${oldSite}/manus-storage/${encodeKey(key)}`, {
    signal: AbortSignal.timeout(300_000),
  });
  if (!source.ok) throw new Error(`download ${source.status}`);
  const type = source.headers.get("content-type") || "application/octet-stream";
  // الموقع القديم يعيد صفحة HTML بدل 404 لبعض المسارات؛ لا ننسخها على أنها ملف.
  if (type.includes("text/html") && !/\.html?$/i.test(key)) throw new Error("got an HTML page");
  const body = await source.blob();
  const response = await fetch(objectUrl, {
    method: "POST",
    headers: { ...authHeaders, "Content-Type": type, "x-upsert": "false" },
    body,
  });
  if (response.ok) return "copied";
  const message = await response.text();
  if (response.status === 409 || /"statusCode"\s*:\s*"409"/.test(message)) return "existing";
  throw new Error(`upload ${response.status}: ${message.slice(0, 200)}`);
}

const queue = [...list];
await Promise.all(
  Array.from({ length: 2 }, async () => {
    for (let key = queue.shift(); key !== undefined; key = queue.shift()) {
      try {
        counts[await copy(key)] += 1;
      } catch (error) {
        failed.push(`${key}: ${error.message}`);
      }
    }
  })
);
console.log(`نُسخ: ${counts.copied}، موجود مسبقاً: ${counts.existing}، فشل: ${failed.length}`);
for (const line of failed) console.error(`✗ ${line}`);
if (failed.length) process.exitCode = 1;

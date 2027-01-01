// نسخ ملفات التخزين (/manus-storage/...) من الموقع القديم إلى حاوية Supabase بالمسارات نفسها.
//   OLD_SITE_URL=https://... DATABASE_URL=... SUPABASE_URL=... SUPABASE_SECRET_KEY=... \
//     node scripts/copy-manus-files.mjs [--commit]
// يجمع المسارات من قاعدة البيانات المنقولة ومن الكود. الموقع القديم للقراءة فقط.
// بدون --commit يعرض القائمة فقط. الملف الموجود في الحاوية لا يُستبدل، فإعادة التشغيل آمنة.
import fs from "node:fs";
import path from "node:path";
import pg from "pg";
import "dotenv/config";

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
const databaseUrl = new URL(env("DATABASE_URL"));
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

databaseUrl.searchParams.delete("sslmode");
const local = ["localhost", "127.0.0.1"].includes(databaseUrl.hostname);
const ca = process.env.DATABASE_CA_CERT?.replace(/\\n/g, "\n");
const client = new pg.Client({
  connectionString: databaseUrl.toString(),
  ssl: local ? false : ca ? { ca } : { rejectUnauthorized: false },
});
await client.connect();
try {
  const { rows: columns } = await client.query(
    `SELECT c.table_name, c.column_name FROM information_schema.columns c
       JOIN information_schema.tables t USING (table_schema, table_name)
      WHERE c.table_schema = 'public' AND t.table_type = 'BASE TABLE'
        AND c.data_type IN ('text', 'character varying', 'json', 'jsonb')`
  );
  for (const { table_name, column_name } of columns) {
    const column = client.escapeIdentifier(column_name);
    const { rows } = await client.query(
      `SELECT ${column}::text AS value FROM ${client.escapeIdentifier(table_name)}
        WHERE ${column}::text LIKE '%/manus-storage/%'`
    );
    for (const row of rows) collect(row.value);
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

const authHeaders = { apikey: secretKey, Authorization: `Bearer ${secretKey}` };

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

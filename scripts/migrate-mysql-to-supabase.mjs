// نقل البيانات من MySQL (Manus) إلى Postgres (Supabase).
//   MYSQL_SOURCE_URL=... DATABASE_URL=... node scripts/migrate-mysql-to-supabase.mjs [--commit]
// المصدر للقراءة فقط. بدون --commit يُنفَّذ كل شيء ثم يُتراجع عنه (تجربة جافة).
// كل النقل داخل معاملة واحدة، ويتوقف إذا كان الهدف يحتوي بيانات.
import mysql from "mysql2/promise";
import pg from "pg";
import "dotenv/config";

const commit = process.argv.includes("--commit");
const { MYSQL_SOURCE_URL, DATABASE_URL } = process.env;
if (!MYSQL_SOURCE_URL || !DATABASE_URL) {
  console.error("Set MYSQL_SOURCE_URL and DATABASE_URL");
  process.exit(1);
}
const BATCH = 500;
const q = name => `"${name.replace(/"/g, '""')}"`;
const isLocal = host => ["localhost", "127.0.0.1"].includes(host);

const sourceUrl = new URL(MYSQL_SOURCE_URL);
const source = await mysql.createConnection({
  host: sourceUrl.hostname,
  port: Number(sourceUrl.port || 3306),
  user: decodeURIComponent(sourceUrl.username),
  password: decodeURIComponent(sourceUrl.password),
  database: sourceUrl.pathname.slice(1),
  ssl: isLocal(sourceUrl.hostname) ? undefined : {},
  dateStrings: true,
  supportBigNumbers: true,
  bigNumberStrings: true,
  charset: "utf8mb4",
});
await source.query("SET time_zone = '+00:00'");
await source.query("SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ");
await source.query("START TRANSACTION READ ONLY");

const targetUrl = new URL(DATABASE_URL);
targetUrl.searchParams.delete("sslmode");
const ca = process.env.DATABASE_CA_CERT?.replace(/\\n/g, "\n");
const target = new pg.Client({
  connectionString: targetUrl.toString(),
  ssl: isLocal(targetUrl.hostname) ? false : ca ? { ca } : { rejectUnauthorized: false },
});
await target.connect();

const convert = (value, type, where) => {
  if (value === null) return null;
  if (type === "boolean") return Number(value) !== 0;
  if (type === "timestamp with time zone") {
    if (String(value).startsWith("0000-00-00")) throw new Error(`Zero date in ${where}`);
    return `${value}+00`;
  }
  return value;
};

try {
  await target.query("BEGIN");
  await target.query("SET LOCAL statement_timeout = 0");
  const { rows: columns } = await target.query(
    `SELECT c.table_name, c.column_name, c.data_type, c.is_identity
       FROM information_schema.columns c
       JOIN information_schema.tables t USING (table_schema, table_name)
      WHERE c.table_schema = 'public' AND t.table_type = 'BASE TABLE'
      ORDER BY c.table_name, c.ordinal_position`
  );
  const tables = Map.groupBy(columns, column => column.table_name);

  const [sourceColumns] = await source.query(
    "SELECT TABLE_NAME AS t, COLUMN_NAME AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE()"
  );
  const sourceTables = Map.groupBy(sourceColumns, column => column.t);
  const problems = [];
  for (const [name, cols] of sourceTables) {
    if (name === "__drizzle_migrations") continue;
    const known = new Set((tables.get(name) ?? []).map(c => c.column_name));
    const missing = cols.filter(c => !known.has(c.c)).map(c => c.c);
    if (!tables.has(name)) problems.push(`جدول غير موجود في الهدف: ${name}`);
    else if (missing.length) problems.push(`أعمدة غير موجودة في الهدف: ${name}(${missing.join(", ")})`);
  }
  if (problems.length) throw new Error(`بيانات كانت ستُفقد:\n${problems.join("\n")}`);

  let total = 0;
  for (const [name, targetCols] of tables) {
    const available = new Set((sourceTables.get(name) ?? []).map(c => c.c));
    if (!available.size) {
      console.warn(`- ${name}: not in source, skipped`);
      continue;
    }
    const existing = await target.query(`SELECT 1 FROM ${q(name)} LIMIT 1`);
    if (existing.rowCount) throw new Error(`الجدول ${name} في الهدف ليس فارغاً`);
    const cols = targetCols.filter(c => available.has(c.column_name));
    const list = cols.map(c => `\`${c.column_name}\``).join(", ");
    const order = available.has("id") ? "ORDER BY `id`" : "";
    let copied = 0;
    for (;;) {
      const [rows] = await source.query(
        `SELECT ${list} FROM \`${name}\` ${order} LIMIT ${BATCH} OFFSET ${copied}`
      );
      if (!rows.length) break;
      const params = [];
      const tuples = rows.map(row => {
        const marks = cols.map(c => {
          params.push(convert(row[c.column_name], c.data_type, `${name}.${c.column_name}`));
          return `$${params.length}`;
        });
        return `(${marks.join(",")})`;
      });
      await target.query(
        `INSERT INTO ${q(name)} (${cols.map(c => q(c.column_name)).join(",")}) VALUES ${tuples.join(",")}`,
        params
      );
      copied += rows.length;
    }
    const [[{ n }]] = await source.query(`SELECT COUNT(*) AS n FROM \`${name}\``);
    const check = await target.query(`SELECT COUNT(*) AS n FROM ${q(name)}`);
    if (Number(n) !== Number(check.rows[0].n))
      throw new Error(`عدد الصفوف مختلف في ${name}: ${n} / ${check.rows[0].n}`);
    for (const c of targetCols.filter(c => c.data_type === "numeric" && available.has(c.column_name))) {
      const [[a]] = await source.query(`SELECT COALESCE(SUM(\`${c.column_name}\`),0) AS s FROM \`${name}\``);
      const b = await target.query(`SELECT COALESCE(SUM(${q(c.column_name)}),0) = $1::numeric AS same FROM ${q(name)}`, [a.s]);
      if (!b.rows[0].same) throw new Error(`مجموع مختلف في ${name}.${c.column_name}`);
    }
    for (const c of targetCols.filter(c => c.is_identity === "YES"))
      await target.query(
        `SELECT setval(pg_get_serial_sequence($1, $2), COALESCE((SELECT MAX(${q(c.column_name)}) FROM ${q(name)}), 0) + 1, false)`,
        [q(name), c.column_name]
      );
    total += copied;
    if (copied) console.log(`✓ ${name}: ${copied}`);
  }
  await target.query(commit ? "COMMIT" : "ROLLBACK");
  console.log(commit ? `تم نقل ${total} صفاً` : `تجربة جافة ناجحة: ${total} صفاً. أضف --commit للتنفيذ.`);
} catch (error) {
  await target.query("ROLLBACK").catch(() => {});
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await source.end();
  await target.end();
}

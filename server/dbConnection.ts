import mysql from "mysql2";
import { drizzle } from "drizzle-orm/mysql2";

function isLocalHost(hostname: string) {
  return ["localhost", "127.0.0.1", "[::1]", ""].includes(hostname);
}

/** ينشئ مجمع اتصالات MySQL. الاتصال المحلي (قاعدة الاستضافة نفسها) لا يحتاج إلى TLS. */
export function createPool(connectionString: string) {
  const url = new URL(connectionString);
  const local = isLocalHost(url.hostname);
  const ca = process.env.DATABASE_CA_CERT?.replace(/\\n/g, "\n");
  const pool = mysql.createPool({
    host: url.hostname,
    port: Number(url.port) || 3306,
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.slice(1),
    charset: "utf8mb4_unicode_ci",
    connectionLimit: Number(process.env.DATABASE_POOL_MAX) || 10,
    enableKeepAlive: true,
    ssl: local ? undefined : ca ? { ca } : {},
  });
  // ساعة خادم الاستضافة ليست UTC بالضرورة، والنظام يحفظ كل الأوقات بتوقيت UTC.
  pool.on("connection", connection => {
    connection.query("SET time_zone = '+00:00'", error => {
      if (error) connection.destroy();
    });
  });
  return pool;
}

export function createDatabase(connectionString: string) {
  return drizzle(createPool(connectionString));
}

/** يتعرف على خطأ القيد الفريد في MySQL حتى لو غلّفه drizzle داخل cause. */
export function isUniqueViolation(error: unknown): boolean {
  for (
    let current = error as { code?: unknown; cause?: unknown } | undefined;
    current;
    current = current.cause as typeof current
  ) {
    if (current.code === "ER_DUP_ENTRY") return true;
  }
  return false;
}

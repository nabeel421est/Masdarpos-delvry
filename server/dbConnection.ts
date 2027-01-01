import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";

// COUNT/SUM على الأعداد الصحيحة يعيدان int8 كنص افتراضياً؛ القيم هنا ضمن المدى الآمن لـ Number.
pg.types.setTypeParser(pg.types.builtins.INT8, value => Number(value));

function isLocalHost(hostname: string) {
  return ["localhost", "127.0.0.1", "[::1]", ""].includes(hostname);
}

/**
 * ينشئ مجمع اتصالات Postgres (Supabase).
 * ضع شهادة Supabase في DATABASE_CA_CERT لتفعيل التحقق الكامل من هوية الخادم؛
 * بدونها يبقى الاتصال مشفراً لكن من دون التحقق من الشهادة.
 */
export function createPool(connectionString: string) {
  const url = new URL(connectionString);
  const local = isLocalHost(url.hostname);
  url.searchParams.delete("sslmode");
  const ca = process.env.DATABASE_CA_CERT?.replace(/\\n/g, "\n");
  if (!local && !ca) {
    console.warn(
      "[Database] DATABASE_CA_CERT is not set: TLS is on but the server certificate is not verified"
    );
  }
  const pool = new pg.Pool({
    connectionString: url.toString(),
    max: Number(process.env.DATABASE_POOL_MAX) || 10,
    ssl: local ? false : ca ? { ca } : { rejectUnauthorized: false },
  });
  // انقطاع اتصال خامل يجب ألا يُسقط الخادم؛ المجمع يستبدله تلقائياً.
  pool.on("error", error =>
    console.warn("[Database] Idle connection error:", error.message)
  );
  return pool;
}

export function createDatabase(connectionString: string) {
  return drizzle(createPool(connectionString));
}

/** يتعرف على خطأ القيد الفريد في Postgres حتى لو غلّفه drizzle داخل cause. */
export function isUniqueViolation(error: unknown): boolean {
  for (
    let current = error as { code?: unknown; cause?: unknown } | undefined;
    current;
    current = current.cause as typeof current
  ) {
    if (current.code === "23505") return true;
  }
  return false;
}

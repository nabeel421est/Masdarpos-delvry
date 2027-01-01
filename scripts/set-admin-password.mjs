// تعيين كلمة مرور مدير:  NEW_ADMIN_PASSWORD=... node scripts/set-admin-password.mjs [username]
import bcrypt from "bcryptjs";
import pg from "pg";
import "dotenv/config";

const password = process.env.NEW_ADMIN_PASSWORD;
const username = process.argv[2] || "admin";
if (!password || password.length < 10) {
  console.error("Set NEW_ADMIN_PASSWORD (at least 10 characters)");
  process.exit(1);
}
const url = new URL(process.env.DATABASE_URL);
url.searchParams.delete("sslmode");
const local = ["localhost", "127.0.0.1"].includes(url.hostname);
const ca = process.env.DATABASE_CA_CERT?.replace(/\\n/g, "\n");
const client = new pg.Client({
  connectionString: url.toString(),
  ssl: local ? false : ca ? { ca } : { rejectUnauthorized: false },
});
await client.connect();
const result = await client.query(
  'UPDATE admins SET "passwordHash" = $1, "updatedAt" = now() WHERE username = $2 RETURNING id, username',
  [await bcrypt.hash(password, 10), username]
);
console.log(result.rowCount ? "Admin updated" : "Admin not found", result.rows);
await client.end();

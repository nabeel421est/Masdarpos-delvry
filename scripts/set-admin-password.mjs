// تعيين كلمة مرور مدير:  NEW_ADMIN_PASSWORD=... node scripts/set-admin-password.mjs [username]
import bcrypt from "bcryptjs";
import mysql from "mysql2/promise";
import "dotenv/config";

const password = process.env.NEW_ADMIN_PASSWORD;
const username = process.argv[2] || "admin";
if (!password || password.length < 10) {
  console.error("Set NEW_ADMIN_PASSWORD (at least 10 characters)");
  process.exit(1);
}
const client = await mysql.createConnection(process.env.DATABASE_URL);
const [result] = await client.query(
  "UPDATE admins SET passwordHash = ?, updatedAt = UTC_TIMESTAMP() WHERE username = ?",
  [await bcrypt.hash(password, 10), username]
);
console.log(result.affectedRows ? `Admin updated: ${username}` : `Admin not found: ${username}`);
await client.end();

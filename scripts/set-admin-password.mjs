// سكربت لتعيين كلمة مرور المدير الافتراضي
import bcrypt from "bcryptjs";
import mysql from "mysql2/promise";
import "dotenv/config";

const password = process.argv[2] || "admin123";
const username = process.argv[3] || "admin";

const hash = await bcrypt.hash(password, 10);
const conn = await mysql.createConnection(process.env.DATABASE_URL);
await conn.execute("UPDATE admins SET passwordHash = ? WHERE username = ?", [hash, username]);
const [rows] = await conn.execute("SELECT id, name, username, isActive FROM admins WHERE username = ?", [username]);
console.log("Admin updated:", JSON.stringify(rows));
await conn.end();

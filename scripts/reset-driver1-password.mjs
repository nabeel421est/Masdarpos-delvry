// إعادة تعيين كلمة مرور المندوب التجريبي driver1 إلى driver123
import bcrypt from "bcryptjs";
import mysql from "mysql2/promise";
import "dotenv/config";

const conn = await mysql.createConnection(process.env.DATABASE_URL);
const hash = await bcrypt.hash("driver123", 10);
await conn.execute("UPDATE drivers SET passwordHash = ? WHERE username = 'driver1'", [hash]);
console.log("driver1 password reset to driver123");
await conn.end();

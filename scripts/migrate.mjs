import mysql from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import { migrate } from "drizzle-orm/mysql2/migrator";

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL 未配置");
}

const client = await mysql.createConnection(process.env.DATABASE_URL);
try {
  await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
  console.log("数据库迁移完成");
} finally {
  await client.end();
}

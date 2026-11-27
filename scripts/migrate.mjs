import mysql from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import { migrate } from "drizzle-orm/mysql2/migrator";

const client = await mysql.createConnection(
  process.env.DATABASE_URL || "mysql://root@127.0.0.1:3306/forge",
);
try {
  await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
  console.log("数据库迁移完成");
} finally {
  await client.end();
}

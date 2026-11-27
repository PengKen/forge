import "server-only";
import { drizzle } from "drizzle-orm/mysql2";
import * as schema from "./schema";

export const db = drizzle(process.env.DATABASE_URL || "mysql://root@127.0.0.1:3306/forge", {
  schema,
  mode: "default",
});

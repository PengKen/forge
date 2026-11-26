import {
  index,
  datetime,
  mediumtext,
  mysqlEnum,
  mysqlTable,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { user } from "./auth-schema";

export * from "./auth-schema";

export const publishedApps = mysqlTable(
  "published_apps",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    slug: varchar("slug", { length: 80 }).notNull().unique(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    sourceProjectId: varchar("source_project_id", { length: 64 }).notNull(),
    title: varchar("title", { length: 120 }).notNull(),
    description: varchar("description", { length: 500 }).notNull(),
    category: varchar("category", { length: 32 }).notNull(),
    html: mediumtext("html").notNull(),
    status: mysqlEnum("status", ["published", "unpublished"])
      .default("published")
      .notNull(),
    publishedAt: datetime("published_at", { fsp: 3 })
      .default(sql`CURRENT_TIMESTAMP(3)`)
      .notNull(),
    createdAt: datetime("created_at", { fsp: 3 })
      .default(sql`CURRENT_TIMESTAMP(3)`)
      .notNull(),
    updatedAt: datetime("updated_at", { fsp: 3 })
      .default(sql`CURRENT_TIMESTAMP(3)`)
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("published_apps_user_project_unique").on(
      table.userId,
      table.sourceProjectId,
    ),
    index("published_apps_user_idx").on(table.userId),
    index("published_apps_status_published_idx").on(
      table.status,
      table.publishedAt,
    ),
  ],
);

export type PublishedAppRecord = typeof publishedApps.$inferSelect;

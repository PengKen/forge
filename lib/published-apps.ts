import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import type { GalleryApp, GalleryCategory } from "./gallery-data";
import { db } from "./db";
import { publishedApps, user, type PublishedAppRecord } from "./db/schema";

export type CloudGalleryApp = GalleryApp & {
  source: "cloud";
  slug: string;
  authorName: string;
  status?: "published" | "unpublished";
};

const toCloudApp = (
  record: PublishedAppRecord,
  authorName: string,
): CloudGalleryApp => ({
  id: record.id,
  slug: record.slug,
  title: record.title,
  description: record.description,
  category: record.category as GalleryCategory,
  html: record.html,
  source: "cloud",
  authorName,
  status: record.status,
  createdAt: record.publishedAt.getTime(),
});

export async function listPublicApps(): Promise<CloudGalleryApp[]> {
  const rows = await db
    .select({ app: publishedApps, authorName: user.name })
    .from(publishedApps)
    .innerJoin(user, eq(publishedApps.userId, user.id))
    .where(eq(publishedApps.status, "published"))
    .orderBy(desc(publishedApps.publishedAt))
    .limit(100);
  return rows.map((row) => toCloudApp(row.app, row.authorName));
}

export async function getPublicAppBySlug(slug: string) {
  const rows = await db
    .select({ app: publishedApps, authorName: user.name })
    .from(publishedApps)
    .innerJoin(user, eq(publishedApps.userId, user.id))
    .where(
      and(eq(publishedApps.slug, slug), eq(publishedApps.status, "published")),
    )
    .limit(1);
  return rows[0] ? toCloudApp(rows[0].app, rows[0].authorName) : null;
}

export async function listOwnedApps(userId: string): Promise<CloudGalleryApp[]> {
  const rows = await db
    .select({ app: publishedApps, authorName: user.name })
    .from(publishedApps)
    .innerJoin(user, eq(publishedApps.userId, user.id))
    .where(eq(publishedApps.userId, userId))
    .orderBy(desc(publishedApps.updatedAt));
  return rows.map((row) => toCloudApp(row.app, row.authorName));
}

type PublishInput = {
  sourceProjectId: string;
  title: string;
  description: string;
  category: GalleryCategory;
  html: string;
};

export async function publishApp(userId: string, input: PublishInput) {
  const existing = await db
    .select()
    .from(publishedApps)
    .where(
      and(
        eq(publishedApps.userId, userId),
        eq(publishedApps.sourceProjectId, input.sourceProjectId),
      ),
    )
    .limit(1);

  if (existing[0]) {
    await db
      .update(publishedApps)
      .set({
        ...input,
        status: "published",
        publishedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(publishedApps.id, existing[0].id));
    return { id: existing[0].id, slug: existing[0].slug, updated: true };
  }

  const id = randomUUID();
  const slug = randomBytes(9).toString("base64url");
  await db.insert(publishedApps).values({
    id,
    slug,
    userId,
    ...input,
  });
  return { id, slug, updated: false };
}

export async function setAppStatus(
  userId: string,
  id: string,
  status: "published" | "unpublished",
) {
  const result = await db
    .update(publishedApps)
    .set({ status, updatedAt: new Date() })
    .where(and(eq(publishedApps.id, id), eq(publishedApps.userId, userId)));
  return result[0].affectedRows > 0;
}

export async function deleteOwnedApp(userId: string, id: string) {
  const result = await db
    .delete(publishedApps)
    .where(and(eq(publishedApps.id, id), eq(publishedApps.userId, userId)));
  return result[0].affectedRows > 0;
}

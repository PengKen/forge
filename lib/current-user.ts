import "server-only";
import { headers } from "next/headers";
import { auth } from "./auth";

export async function getCurrentUser() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });
  return session?.user ?? null;
}

export async function requireUser(requestHeaders?: Headers) {
  const session = await auth.api.getSession({
    headers: requestHeaders || (await headers()),
  });
  if (!session?.user) {
    throw new Error("UNAUTHORIZED");
  }
  return session.user;
}

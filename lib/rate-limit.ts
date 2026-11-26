type Entry = { count: number; resetAt: number };

const globalStore = globalThis as typeof globalThis & {
  forgeRateLimits?: Map<string, Entry>;
};

const store = globalStore.forgeRateLimits || new Map<string, Entry>();
globalStore.forgeRateLimits = store;

export function consumeRateLimit(
  key: string,
  limit = 10,
  windowMs = 60_000,
) {
  const now = Date.now();
  const current = store.get(key);
  if (!current || current.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (current.count >= limit) return false;
  current.count += 1;
  return true;
}

import "server-only";

import { Redis } from "@upstash/redis";

/**
 * Durable last-known-good snapshot of a MusicBrainz release group,
 * backed by Upstash Redis.
 *
 * Why this exists: `getReleaseGroup` is served from Next's data cache,
 * which is **wiped on every deploy**. During a MusicBrainz outage a
 * freshly-deployed instance therefore renders album pages cold, hits
 * MB directly, gets a 503, and the whole album page falls to the error
 * boundary. Upstash is NOT reset by deploys, so a snapshot written on a
 * previous healthy render survives and lets the resolver serve the
 * album from cache instead of erroring. See
 * `lib/release-group-resilient-core.ts` for the resolution order.
 *
 * One JSON blob per release-group MBID. The stored value is the exact
 * parsed release-group object (plain JSON — it came from
 * `JSON.parse` + Zod), so restoring it renders byte-identically to a
 * fresh fetch.
 *
 * TTL: 30 days. Album metadata changes on the order of days (see the
 * `PUBLIC_ENTITY_CACHE` rationale in `next.config.ts`), so a month-old
 * snapshot served during an outage is acceptable, and every healthy
 * render refreshes it. A genuine upstream 404 (merge/delete) is handled
 * by the resolver BEFORE the snapshot is consulted, so a stale snapshot
 * never masks a real removal.
 *
 * Fails open: with no Upstash env vars (local dev without Redis), the
 * read returns null and the write is a no-op — the resolver degrades to
 * its pre-snapshot behavior (live fetch, error boundary on failure).
 */

const TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days

const redis = (() => {
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  if (!url || !token) return null;
  return new Redis({ url, token });
})();

function key(mbid: string): string {
  return `mb-snap:release-group:${mbid.toLowerCase()}`;
}

interface SnapshotEntry<T> {
  /** The parsed release-group object, stored verbatim. */
  rg: T;
  /** Unix seconds — when this snapshot was taken. */
  snapshot_at: number;
}

/**
 * Read the last-known-good snapshot for a release-group MBID. Returns
 * null on miss / expired / Upstash-not-configured / any error — the
 * caller treats null as "no snapshot, go to the error boundary."
 */
export async function getReleaseGroupSnapshot<T>(
  mbid: string,
): Promise<T | null> {
  if (!redis || !mbid) return null;
  try {
    const raw = await redis.get<SnapshotEntry<T> | string | null>(key(mbid));
    if (!raw) return null;
    const entry: SnapshotEntry<T> =
      typeof raw === "string" ? (JSON.parse(raw) as SnapshotEntry<T>) : raw;
    return entry?.rg ?? null;
  } catch {
    return null;
  }
}

/**
 * Write a fresh release-group snapshot. Best-effort and fire-and-forget
 * at the call site — a failure here must never affect the render.
 */
export async function setReleaseGroupSnapshot<T>(
  mbid: string,
  rg: T,
): Promise<void> {
  if (!redis || !mbid || !rg) return;
  try {
    const entry: SnapshotEntry<T> = {
      rg,
      snapshot_at: Math.floor(Date.now() / 1000),
    };
    await redis.set(key(mbid), JSON.stringify(entry), { ex: TTL_SECONDS });
  } catch {
    // Best-effort — the live fetch already succeeded; the snapshot is
    // purely an outage safety net.
  }
}

/**
 * Pure decision logic for resilient release-group resolution. No
 * `server-only`, no MusicBrainz / Redis imports — just the algorithm,
 * dependency-injected so it's unit-testable with `node --test`. The
 * server wrapper (`lib/release-group-resilient.ts`) wires the real
 * MusicBrainz fetcher + Upstash snapshot store into these deps.
 *
 * The problem this solves: the album page awaits `getReleaseGroup`
 * before first paint. That read is served from Next's data cache —
 * but that cache is wiped on every deploy, so during a MusicBrainz
 * outage a freshly-deployed instance renders every album page COLD,
 * calls MB directly, gets a 503, and throws → the whole page falls to
 * the error boundary. A durable Upstash snapshot (which survives
 * deploys) lets us serve the last-known-good release group instead.
 *
 * Resolution order:
 *   1. Live fetch succeeds → return it (fresh) and write a snapshot.
 *   2. Live fetch fails with a genuine 404 → rethrow immediately. A
 *      404 means the release group was merged/deleted upstream; the
 *      caller resolves it to its parent / 404s. Never mask that with a
 *      stale snapshot.
 *   3. Live fetch fails transiently (503/429/timeout/5xx) AND a
 *      snapshot exists → serve the stale snapshot.
 *   4. Transient failure, no snapshot → rethrow. The caller lets this
 *      hit the error boundary, which renders a non-2xx (so the edge
 *      never caches the failure) and self-heals once MB recovers.
 */

export interface RgResilientDeps<T> {
  /** Live upstream fetch (already deadline-wrapped by the caller). */
  fetchLive: (mbid: string) => Promise<T>;
  /** Durable last-known-good read. Returns null on miss. */
  readSnapshot: (mbid: string) => Promise<T | null>;
  /** Fire-and-forget durable write of a fresh result. Not awaited. */
  writeSnapshot: (mbid: string, rg: T) => void;
  /** Does this error mean "genuinely not found" (vs transient)? */
  is404: (err: unknown) => boolean;
}

export interface RgResolved<T> {
  rg: T;
  /** True when served from the durable snapshot (live fetch failed). */
  stale: boolean;
}

export async function resolveRgResilient<T>(
  mbid: string,
  deps: RgResilientDeps<T>,
): Promise<RgResolved<T>> {
  try {
    const rg = await deps.fetchLive(mbid);
    // Fire-and-forget: a snapshot-store hiccup must never fail or slow
    // the render. The write only happens on a fresh success, so the
    // snapshot is only ever replaced by known-good data.
    deps.writeSnapshot(mbid, rg);
    return { rg, stale: false };
  } catch (err) {
    // A 404 is authoritative (merged/deleted) — hand it back so the
    // caller can resolve/redirect/notFound. Don't paper over it with
    // a stale copy.
    if (deps.is404(err)) throw err;
    const snapshot = await deps.readSnapshot(mbid);
    if (snapshot) return { rg: snapshot, stale: true };
    // Transient failure and nothing cached — propagate so the error
    // boundary (non-2xx, uncached, self-healing) takes over.
    throw err;
  }
}

import "server-only";

import { unstable_cache } from "next/cache";
import {
  getUserTopArtists,
  getUserTopArtistsForYear,
} from "@/lib/clients/listenbrainz";
import type { StatRange } from "@/lib/types/stat-range";
import {
  backfillArtistGenres,
  getArtistGenreCachedSet,
  getArtistTopGenres,
} from "@/lib/artist-genre-cache";

/**
 * Listener-fingerprint data layer.
 *
 * Produces 24 radial segments derived from a user's top-24 all-time
 * artists. The visualization is a "burst" / radial-bar SVG where:
 *
 *   - segment angle is constant (360° / 24 = 15° each)
 *   - segment radius (bar height) is relative listen count, square-
 *     rooted to compress the long-tail squash that otherwise leaves
 *     bars 2-24 looking equally short next to a giant bar 1
 *   - segment color is a deterministic hash of the artist's
 *     identity into Achordion's Parachord-aligned 9-color palette
 *     (see `--palette-*` in globals.css), so the same artist
 *     colors the same wedge in everyone's fingerprint AND the
 *     glyph reads as on-brand against the rest of the app
 *
 * Combined, the bar-height profile + color distribution make the
 * glyph recognisable per user at thumbnail size and full size.
 *
 * Stateless: one LB call (`getUserTopArtists`) wrapped in 24h
 * `unstable_cache` per username. No new MB lookups, no Achordion-
 * side storage. Cache slot is shared with whatever other surface
 * pulled the same `top-artists?range=all_time` data first.
 */

/**
 * Parachord-aligned palette mirror of `--palette-*` in globals.css.
 * Pinned here as raw hex so the SVG can render server-side without
 * a getComputedStyle round-trip; if the CSS palette ever changes,
 * update this list in lockstep.
 *
 * Order is the same nine-color set used by Parachord's sidebar /
 * DiceBear avatar backgrounds — keeps the fingerprint visually
 * cohesive with the rest of the Achordion UI.
 */
const PARACHORD_PALETTE = [
  "#7c3aed", // violet (= parachord accent)
  "#ec4899", // pink
  "#06b6d4", // cyan
  "#3b82f6", // blue
  "#10b981", // emerald
  "#f59e0b", // amber
  "#f97316", // orange
  "#ef4444", // red
  "#10c9b4", // teal
] as const;

export interface FingerprintSegment {
  /** 0-1 normalized bar height. Largest bar = 1. */
  height: number;
  /** Hex color picked from the Parachord palette via artist hash. */
  color: string;
  /** Artist name (for the SVG `<title>` accessibility text and the
   *  interactive hover label). */
  artistName: string;
  /** Artist MBID — used to deep-link the wedge to /artist/<mbid>
   *  when the user clicks it in the interactive renderer. Null
   *  when LB returns an artist without an MBID (rare; falls back
   *  to a name-based lookup link). */
  artistMbid: string | null;
  /** Raw listen count — surfaces in the tooltip on hover. */
  listenCount: number;
}

export interface ListenerFingerprint {
  segments: FingerprintSegment[];
  /** Top 5 artist names + play counts — surfaced in the chip's
   *  hover tooltip so users see the per-artist breakdown without
   *  pointing at individual wedges (native SVG `<title>` is too
   *  slow to discover and gets stepped on by the faster IconTooltip
   *  bubble). 5 is enough to read as personality, few enough that
   *  the tooltip fits within the `max-w-[20rem]` IconTooltip cap. */
  topArtists: Array<{ name: string; listenCount: number }>;
  /** Top broad genre buckets (by summed plays, excluding "other"),
   *  derived from the same resolved-genre data used to color the
   *  wedges. Consumers that only want the glyph ignore it; Rewound
   *  uses it for its "top genres" chips so it doesn't need a second
   *  genre pass. */
  topGenres: string[];
}

/** Cap on the number of segments. 24 ≈ one segment per 15° — fine
 *  granularity at full size (~200px) without segments becoming
 *  unreadable noise at thumbnail size (~48px). */
const SEGMENT_COUNT = 24;

/** Deterministic 32-bit hash of a string, FNV-1a. We only need a
 *  modest spread of integers in [0, 360); cryptographic strength is
 *  overkill, and FNV-1a is small + fast + has no dependencies. */
function hashStringFnv1a(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    // 16777619 = FNV prime. >>> 0 keeps the result a 32-bit unsigned int.
    hash = (hash * 16777619) >>> 0;
  }
  return hash;
}

/** Pick a palette color from a seed string via FNV-1a hash. */
function paletteColorFromSeed(seed: string): string {
  return PARACHORD_PALETTE[
    hashStringFnv1a(seed) % PARACHORD_PALETTE.length
  ];
}

/** Wedge color resolution. Prefers the artist's top genre when
 *  the genre cache has an entry — same genre across all profiles
 *  hashes to the same color, which creates a shared visual
 *  vocabulary (two listeners with overlapping indie-rock libraries
 *  see overlapping color clusters in their fingerprints). Falls
 *  back to the artist's MBID / name when no genre is cached so
 *  the glyph stays distinct on cold-cache renders.
 */
function paletteColorFromArtistIdentity(
  mbid: string | null | undefined,
  name: string,
  cachedGenre: string | undefined,
): string {
  if (cachedGenre) return paletteColorFromSeed(cachedGenre);
  const seed = mbid?.trim() || name.trim().toLowerCase();
  return paletteColorFromSeed(seed);
}

async function computeFingerprint(
  name: string,
  range: StatRange | number,
): Promise<ListenerFingerprint | null> {
  // All-time top is the most stable surface and the default for the
  // profile glyph; week / month rotate too quickly to give it a
  // recognisable identity. Rewound passes a calendar year for a year-
  // scoped print of the same glyph.
  //
  // Deliberately NOT caught here: `getUserTopArtists` already maps a
  // genuine empty (HTTP 204) to [], so a real "no listens" year still
  // returns null below (safe to cache). Any OTHER failure — an LB
  // outage / 5xx / timeout — throws, and that throw must propagate out
  // of `unstable_cache` so nothing is cached. Catching it here turned a
  // blip into a null that `unstable_cache` froze for 24h, leaving the
  // glyph empty long after LB recovered (same bug class the Rewound
  // page's throw-instead-of-404 fixed). `getListenerFingerprint`
  // catches the propagated throw and fails open for that one render.
  const artists =
    typeof range === "number"
      ? await getUserTopArtistsForYear(name, range, SEGMENT_COUNT)
      : await getUserTopArtists(name, range, SEGMENT_COUNT);
  if (artists.length < 6) return null;

  const counts = artists.map((a) => a.listen_count);
  const maxCount = Math.max(...counts);
  if (maxCount === 0) return null;

  // Pull the cached top genre per artist (one Upstash MGET) for
  // genre-colored wedges. We ALSO check which MBIDs have any
  // cached entry at all (genre OR "no-genre" sentinel) — the
  // distinction matters for backfill: we want to backfill only
  // the MBIDs we've never looked up before, not the ones we've
  // looked up and confirmed have no MB genre data. Without that
  // distinction, every render re-queued the no-genre artists
  // through MB's 1 req/sec rate limit forever.
  const mbids = artists
    .map((a) => a.artist_mbid)
    .filter((m): m is string => !!m);
  const [genres, cachedSet] = await Promise.all([
    getArtistTopGenres(mbids),
    getArtistGenreCachedSet(mbids),
  ]);

  // sqrt-compression keeps the long-tail visible. Without it, a user
  // whose top artist is 10× their #5 ends up with bars #5-24 reading
  // as identical stumps — pure top-artist information, no shape.
  const segments: FingerprintSegment[] = artists.map((a) => {
    const normalized = Math.sqrt(a.listen_count / maxCount);
    const cachedGenre =
      a.artist_mbid ? genres.get(a.artist_mbid) : undefined;
    return {
      height: normalized,
      color: paletteColorFromArtistIdentity(
        a.artist_mbid,
        a.artist_name,
        cachedGenre,
      ),
      artistName: a.artist_name,
      artistMbid: a.artist_mbid ?? null,
      listenCount: a.listen_count,
    };
  });

  // Backfill: kick off MB lookups ONLY for MBIDs we've never
  // looked up (no entry in `cachedSet`). MBIDs that returned the
  // "no genre" sentinel are skipped — they're already as cached
  // as they're going to be. The helper itself caps per-call at
  // BACKFILL_MAX_PER_CALL (currently 3) to keep the MB rate-limit
  // queue from being monopolised by a single fingerprint compute.
  const missingMbids = mbids.filter((m) => !cachedSet.has(m));
  if (missingMbids.length > 0) {
    void backfillArtistGenres(missingMbids);
  }

  // Pad up to SEGMENT_COUNT with empty wedges so the glyph's
  // geometry is consistent across users (smaller libraries get
  // shorter bars, not fewer of them). Empty wedges render in muted
  // gray via the component (color field unused for height=0).
  while (segments.length < SEGMENT_COUNT) {
    segments.push({
      height: 0,
      color: "",
      artistName: "",
      artistMbid: null,
      listenCount: 0,
    });
  }

  // Top genres by summed plays, keyed on the SAME specific MusicBrainz
  // genre string that seeds each wedge's color (not a broad bucket) —
  // so the chips name exactly the sub-genres the glyph's colors
  // represent (a listener sees "chamber pop" / "indie folk", matching
  // the distinct wedge hues, rather than everything flattened to
  // "pop" / "folk"). Artists with no resolved genre contribute no chip.
  const genrePlays = new Map<string, number>();
  for (const a of artists) {
    const genre = a.artist_mbid ? genres.get(a.artist_mbid) : undefined;
    if (!genre) continue;
    genrePlays.set(genre, (genrePlays.get(genre) ?? 0) + a.listen_count);
  }
  const topGenres = [...genrePlays.entries()]
    .sort((x, y) => y[1] - x[1])
    .slice(0, 5)
    .map(([genre]) => genre);

  return {
    segments,
    topArtists: artists.slice(0, 5).map((a) => ({
      name: a.artist_name,
      listenCount: a.listen_count,
    })),
    topGenres,
  };
}

export async function getListenerFingerprint(
  name: string,
  range: StatRange | number = "all_time",
): Promise<ListenerFingerprint | null> {
  if (!name) return null;
  // `v8` suffix bumps the cache slot — `topGenres` now holds specific
  // sub-genres instead of broad buckets, so the bump evicts any stale
  // bucketed blob immediately rather than waiting out the 24h window.
  // Prior bumps:
  //   v1 → v2  hue → palette color
  //   v2 → v3  topArtistNames → topArtists w/ counts
  //   v3 → v4  segment.artistMbid added for click-through
  //   v4 → v5  color seeds prefer top genre over artist identity
  //   v5 → v6  per-range keying + topGenres field
  //   v6 → v7  don't cache outage-nulls (throw propagates, uncached)
  //   v7 → v8  topGenres = specific sub-genres, not broad buckets
  const cached = unstable_cache(
    () => computeFingerprint(name, range),
    ["listener-fingerprint-v8", name.toLowerCase(), String(range)],
    {
      revalidate: 86400,
      tags: [`listener-fingerprint:${name.toLowerCase()}`],
    },
  );
  try {
    return await cached();
  } catch {
    // An LB stats outage threw out of the cached compute (so nothing
    // was cached). Fail open for this render; the next request retries
    // instead of serving a frozen-empty glyph. Decorative everywhere it
    // is used, so a transient null is harmless.
    return null;
  }
}

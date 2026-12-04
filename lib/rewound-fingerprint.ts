import "server-only";

import { unstable_cache } from "next/cache";
import { getUserTopArtists } from "@/lib/clients/listenbrainz";
import {
  backfillArtistGenres,
  getArtistGenreCachedSet,
  getArtistTopGenres,
} from "@/lib/artist-genre-cache";
import {
  REWOUND_SEGMENT_COUNT,
  buildFingerprintSegments,
  isGenreResolutionComplete,
  type FingerprintSegment,
} from "@/lib/rewound-fingerprint-core";

export {
  GENRE_COLORS,
  buildFingerprintSegments,
  type FingerprintSegment,
} from "@/lib/rewound-fingerprint-core";

/**
 * This-year, genre-coloured variant of the listener fingerprint.
 * Fails open: any LB / genre-cache failure yields "other" genres or
 * an empty list, never a throw.
 */
class IncompleteFingerprint extends Error {
  constructor(public segments: FingerprintSegment[]) {
    super("incomplete rewound fingerprint (not cached)");
  }
}

async function compute(name: string): Promise<FingerprintSegment[]> {
  const artists = await getUserTopArtists(
    name,
    "this_year",
    REWOUND_SEGMENT_COUNT,
  ).catch(() => []);
  if (artists.length === 0) throw new IncompleteFingerprint([]);

  const mbids = artists
    .map((a) => a.artist_mbid)
    .filter((m): m is string => !!m);
  const [genres, cachedSet] = await Promise.all([
    getArtistTopGenres(mbids).catch(() => new Map<string, string>()),
    getArtistGenreCachedSet(mbids).catch(() => new Set<string>()),
  ]);

  // Fire-and-forget backfill for never-looked-up MBIDs (same as the
  // all-time fingerprint); never blocks or throws.
  const missing = mbids.filter((m) => !cachedSet.has(m));
  if (missing.length > 0) {
    try {
      void backfillArtistGenres(missing).catch(() => {});
    } catch {
      /* fail open */
    }
  }

  const segments = buildFingerprintSegments(artists, (a) =>
    a.artist_mbid ? genres.get(a.artist_mbid) : undefined,
  );
  // Throwing keeps unstable_cache from persisting a cold/partial result
  // for 24h; the caller returns the best-effort segments uncached.
  if (!isGenreResolutionComplete(artists, genres, cachedSet)) {
    throw new IncompleteFingerprint(segments);
  }
  return segments;
}

export async function getRewoundFingerprint(
  name: string,
  year: number,
): Promise<FingerprintSegment[]> {
  if (!name) return [];
  const cached = unstable_cache(
    () => compute(name),
    ["rewound-fingerprint-v1", name.toLowerCase(), "this_year", String(year)],
    {
      revalidate: 86400,
      tags: [`rewound-fingerprint:${name.toLowerCase()}`],
    },
  );
  try {
    return await cached();
  } catch (e) {
    return e instanceof IncompleteFingerprint ? e.segments : [];
  }
}

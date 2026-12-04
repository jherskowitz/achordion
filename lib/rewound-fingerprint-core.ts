/**
 * Pure (no I/O, no server-only) core of the Rewound fingerprint.
 * Split from `rewound-fingerprint.ts` so it is unit-testable and safe
 * to import from client components / OG renderers.
 */

export interface FingerprintSegment {
  artist: string;
  plays: number;
  /** Lowercased primary genre bucket, or "other". */
  genre: string;
  /** Hex colour == GENRE_COLORS[genre]. */
  color: string;
  /** 0-1, sqrt(plays / maxPlays). Largest = 1. */
  radius: number;
}

/**
 * Curated genre -> colour map (Parachord palette hex, mirrored from
 * `lib/listener-fingerprint.ts`). Deliberately a handful of broad
 * buckets; anything else maps to "other".
 */
export const GENRE_COLORS: Record<string, string> = {
  rock: "#ef4444",
  pop: "#ec4899",
  "hip hop": "#f59e0b",
  electronic: "#06b6d4",
  jazz: "#3b82f6",
  folk: "#10b981",
  metal: "#7c3aed",
  "r&b": "#f97316",
  other: "#10c9b4",
};

/** Ordered keyword rules: first matching bucket wins. */
const GENRE_RULES: Array<[string, RegExp]> = [
  // "trip hop" is deliberately bucketed with hip hop (nearest broad bucket).
  ["hip hop", /\bhip[\s-]?hop\b|\btrip[\s-]?hop\b|\brap\b|\btrap\b/],
  [
    "electronic",
    /\b(house|techno|edm|trance|dubstep|ambient|downtempo)\b|\belectro(?!acoustic)\w*|\bsynth\w*/,
  ],
  ["metal", /\bmetal\w*/],
  ["rock", /\b(rock|punk|grunge)\w*/],
  ["jazz", /\bjazz\w*/],
  ["folk", /\bfolk\w*|\bsinger-songwriter\b|\bcountry\b/],
  ["r&b", /r&b|\brnb\b|\bsoul\b|\bfunk\w*/],
  ["pop", /\bpop\w*/],
];

/** Map a granular (MusicBrainz) genre name to a GENRE_COLORS bucket. */
export function bucketForGenre(raw: string | null | undefined): string {
  const g = raw?.trim().toLowerCase() ?? "";
  if (!g) return "other";
  for (const [bucket, re] of GENRE_RULES) if (re.test(g)) return bucket;
  return "other";
}

export const REWOUND_SEGMENT_COUNT = 24;

export interface FingerprintArtistInput {
  artist_name: string;
  artist_mbid?: string | null;
  listen_count: number;
}

export function buildFingerprintSegments(
  artists: FingerprintArtistInput[],
  genreOf: (a: {
    artist_mbid: string | null;
    artist_name: string;
  }) => string | null | undefined,
): FingerprintSegment[] {
  const top = artists.slice(0, REWOUND_SEGMENT_COUNT);
  const max = Math.max(0, ...top.map((a) => a.listen_count));
  if (max === 0) return [];
  return top.map((a) => {
    let raw: string | null | undefined;
    try {
      raw = genreOf({
        artist_mbid: a.artist_mbid ?? null,
        artist_name: a.artist_name,
      });
    } catch {
      raw = undefined; // fail open
    }
    const genre = bucketForGenre(raw);
    return {
      artist: a.artist_name,
      plays: a.listen_count,
      genre,
      color: GENRE_COLORS[genre],
      radius: Math.sqrt(a.listen_count / max),
    };
  });
}

/**
 * True when every artist's genre is settled: it resolved to a cached
 * genre, was looked up before (sentinel "no genre" is in cachedSet),
 * or has no MBID to look up. False means backfill is still pending, so
 * the result must not be persisted for long.
 */
export function isGenreResolutionComplete(
  artists: Array<{ artist_mbid?: string | null }>,
  genres: Map<string, string>,
  cachedSet: Set<string>,
): boolean {
  return artists.every(
    (a) => !a.artist_mbid || genres.has(a.artist_mbid) || cachedSet.has(a.artist_mbid),
  );
}

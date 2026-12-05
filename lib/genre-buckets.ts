/**
 * Pure genre-bucketing: map a granular (MusicBrainz) genre name to one
 * of a handful of broad families, used for the Rewound "top genres"
 * labels. No I/O, no server-only — safe on both sides of the boundary.
 */

/** The broad buckets, in a stable order. */
export const GENRE_BUCKETS = [
  "rock",
  "pop",
  "hip hop",
  "electronic",
  "jazz",
  "folk",
  "metal",
  "r&b",
] as const;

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

/** Map a granular genre name to a broad bucket, or "other". */
export function bucketForGenre(raw: string | null | undefined): string {
  const g = raw?.trim().toLowerCase() ?? "";
  if (!g) return "other";
  for (const [bucket, re] of GENRE_RULES) if (re.test(g)) return bucket;
  return "other";
}

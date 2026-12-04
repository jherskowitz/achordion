import "server-only";

import { unstable_cache } from "next/cache";
import { getUserTopArtists } from "@/lib/clients/listenbrainz";
import { getArtistTopGenres } from "@/lib/artist-genre-cache";
import {
  REWOUND_SEGMENT_COUNT,
  buildFingerprintSegments,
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
async function compute(name: string): Promise<FingerprintSegment[]> {
  const artists = await getUserTopArtists(
    name,
    "this_year",
    REWOUND_SEGMENT_COUNT,
  ).catch(() => []);
  if (artists.length === 0) return [];

  const mbids = artists
    .map((a) => a.artist_mbid)
    .filter((m): m is string => !!m);
  const genres = await getArtistTopGenres(mbids).catch(
    () => new Map<string, string>(),
  );

  return buildFingerprintSegments(artists, (a) =>
    a.artist_mbid ? genres.get(a.artist_mbid) : undefined,
  );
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
  return cached();
}

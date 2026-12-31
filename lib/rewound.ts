import "server-only";

import {
  getListeningActivityForYear,
  getUserTopArtistsForYear,
  getUserTopRecordingsForYear,
  getUserTopReleaseGroupsForYear,
} from "@/lib/clients/listenbrainz";
import { getListenerArchetypes } from "@/lib/listener-archetypes";
import { getListenerFingerprint } from "@/lib/listener-fingerprint";
import {
  REWOUND_DEGRADED,
  RewoundUnavailableError,
  classifyRewound,
  type PresenceSource,
  type RewoundData,
} from "@/lib/rewound-core";

export type { RewoundData } from "@/lib/rewound-core";

/**
 * Composes ListenBrainz year stats + listener archetype +
 * the genre fingerprint into one Rewound payload for the current or
 * previous calendar year (see `rewound-years.ts`). Returns null only for a GENUINE empty year; throws
 * `RewoundUnavailableError` when nothing shows data and a presence
 * fetch failed. Archetype + fingerprint are decorative (fail open).
 */
export async function getRewound(
  name: string,
  year: number,
): Promise<RewoundData | null> {
  const [artists, recordings, releaseGroups, activity, archetypes, fingerprint] =
    await Promise.all([
      settle(getUserTopArtistsForYear(name, year, 5)),
      settle(getUserTopRecordingsForYear(name, year, 5)),
      settle(getUserTopReleaseGroupsForYear(name, year, 5)),
      settle(getListeningActivityForYear(name, year)),
      // Decorative: fail open to empty/null, never gate or 500 the page.
      getListenerArchetypes(name).catch(() => []),
      // Same glyph as the profile fingerprint, scoped to this year.
      getListenerFingerprint(name, year).catch(() => null),
    ]);
  const failed: PresenceSource[] = [];
  if (!artists.ok) failed.push("artists");
  if (!recordings.ok) failed.push("recordings");
  if (!releaseGroups.ok) failed.push("releaseGroups");
  if (!activity.ok) failed.push("activity");

  const result = classifyRewound({
    name,
    year,
    artists: artists.value,
    recordings: recordings.value,
    releaseGroups: releaseGroups.value,
    activity: activity.value,
    archetypes,
    // Genre chips ride along with the fingerprint (no extra fetch).
    topGenres: fingerprint?.topGenres ?? [],
    fingerprint,
    failed,
  });
  // Throw (500, error boundary) rather than return null: a null becomes
  // a notFound() soft-404 that the CDN caches for hours.
  if (result === REWOUND_DEGRADED) throw new RewoundUnavailableError();
  return result;
}

async function settle<T>(
  p: Promise<T[]>,
): Promise<{ ok: boolean; value: T[] }> {
  try {
    return { ok: true, value: await p };
  } catch {
    return { ok: false, value: [] };
  }
}

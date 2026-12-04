import "server-only";

import {
  getListeningActivity,
  getUserTopArtists,
  getUserTopRecordings,
  getUserTopReleaseGroups,
} from "@/lib/clients/listenbrainz";
import { getListenerArchetypes } from "@/lib/listener-archetypes";
import { getRewoundFingerprint } from "@/lib/rewound-fingerprint";
import {
  REWOUND_DEGRADED,
  RewoundUnavailableError,
  classifyRewound,
  type PresenceSource,
  type RewoundData,
} from "@/lib/rewound-core";

export type { RewoundData } from "@/lib/rewound-core";

/**
 * Composes live ListenBrainz `this_year` stats + listener archetype +
 * the genre fingerprint into one Rewound payload for the in-progress
 * calendar year. Returns null only for a GENUINE empty year; throws
 * `RewoundUnavailableError` when nothing shows data and a presence
 * fetch failed. Archetype + fingerprint are decorative (fail open).
 */
export async function getRewound(
  name: string,
  year: number,
): Promise<RewoundData | null> {
  const [artists, recordings, releaseGroups, activity, archetypes, fingerprint] =
    await Promise.all([
      settle(getUserTopArtists(name, "this_year", 5)),
      settle(getUserTopRecordings(name, "this_year", 5)),
      settle(getUserTopReleaseGroups(name, "this_year", 5)),
      settle(getListeningActivity(name, "this_year")),
      // Decorative: fail open to empty, never gate or 500 the page.
      getListenerArchetypes(name).catch(() => []),
      getRewoundFingerprint(name, year).catch(() => []),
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

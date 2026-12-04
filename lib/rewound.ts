import "server-only";

import {
  getListeningActivity,
  getUserTopArtists,
  getUserTopRecordings,
  getUserTopReleaseGroups,
} from "@/lib/clients/listenbrainz";
import { getListenerArchetypes } from "@/lib/listener-archetypes";
import { getRewoundFingerprint } from "@/lib/rewound-fingerprint";
import { assembleRewound, type RewoundData } from "@/lib/rewound-core";

export type { RewoundData } from "@/lib/rewound-core";

/**
 * Composes live ListenBrainz `this_year` stats + listener archetype +
 * the genre fingerprint into one Rewound payload for the in-progress
 * calendar year. Each source fails open; returns null when the user
 * has no listens yet this year.
 */
export async function getRewound(
  name: string,
  year: number,
): Promise<RewoundData | null> {
  const [artists, recordings, releaseGroups, activity, archetypes, fingerprint] =
    await Promise.all([
      getUserTopArtists(name, "this_year", 5).catch(() => []),
      getUserTopRecordings(name, "this_year", 5).catch(() => []),
      getUserTopReleaseGroups(name, "this_year", 5).catch(() => []),
      getListeningActivity(name, "this_year").catch(() => []),
      getListenerArchetypes(name).catch(() => []),
      getRewoundFingerprint(name, year).catch(() => []),
    ]);
  return assembleRewound({
    name,
    year,
    artists,
    recordings,
    releaseGroups,
    activity,
    archetypes,
    fingerprint,
  });
}

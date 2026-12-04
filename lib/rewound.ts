import "server-only";

import { getYearInMusic } from "@/lib/clients/listenbrainz";
import { getListenerArchetypes } from "@/lib/listener-archetypes";
import { getRewoundFingerprint } from "@/lib/rewound-fingerprint";
import { assembleRewound, type RewoundData } from "@/lib/rewound-core";

export type { RewoundData } from "@/lib/rewound-core";

/**
 * Composes ListenBrainz Year-in-Music + listener archetype + the
 * genre fingerprint into one Rewound payload. Each source fails open;
 * returns null when there's no Year-in-Music data / zero listens.
 */
export async function getRewound(
  name: string,
  year: number,
): Promise<RewoundData | null> {
  const [yim, archetypes, fingerprint] = await Promise.all([
    getYearInMusic(name, year).catch(() => null),
    getListenerArchetypes(name).catch(() => []),
    getRewoundFingerprint(name, year).catch(() => []),
  ]);
  return assembleRewound({ name, year, yim, archetypes, fingerprint });
}

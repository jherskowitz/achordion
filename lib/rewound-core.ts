/**
 * Pure (no I/O, no server-only) core of the Rewound data assembler
 * (live `this_year` stats for the in-progress calendar year).
 * Split from `rewound.ts` so it is unit-testable under `node --test`
 * and safe to import from client components / OG renderers.
 */
import type { Archetype } from "@/lib/listener-archetypes";
// Type-only import: erased at compile time, so pulling it from the
// server-only fingerprint module does not drag `server-only` into this
// pure/client-safe core (same pattern the interactive glyph uses).
import type { ListenerFingerprint } from "@/lib/listener-fingerprint";

const LIST_LIMIT = 5;

export interface RewoundArtist {
  name: string;
  mbid?: string;
  plays: number;
}

export interface RewoundSong {
  title: string;
  artist: string;
  mbid?: string;
  plays: number;
}

export interface RewoundAlbum {
  title: string;
  artist: string;
  mbid?: string;
  plays: number;
}

export interface RewoundData {
  name: string;
  year: number;
  totalListens: number;
  topArtists: RewoundArtist[];
  topSongs: RewoundSong[];
  topAlbums: RewoundAlbum[];
  songOfYear: RewoundSong | null;
  topGenres: string[];
  archetype: { label: string; blurb: string };
  /** The listener-fingerprint glyph (this-year range), SAME shape and
   *  renderer as the profile fingerprint. Null when there isn't enough
   *  data to draw it. */
  fingerprint: ListenerFingerprint | null;
}

/** Minimal structural shapes of the live `this_year` LB stat rows. */
export interface StatArtistRow {
  artist_name: string;
  artist_mbid?: string | null;
  listen_count: number;
}
export interface StatRecordingRow {
  track_name: string;
  recording_mbid?: string | null;
  artist_name: string;
  listen_count: number;
}
export interface StatReleaseGroupRow {
  release_group_name: string;
  release_group_mbid?: string | null;
  artist_name: string;
  listen_count: number;
}

export interface AssembleRewoundInput {
  name: string;
  year: number;
  artists: StatArtistRow[];
  recordings: StatRecordingRow[];
  releaseGroups: StatReleaseGroupRow[];
  /**
   * Listening-activity buckets; total listens = sum of listen_count.
   * Best-effort: a failed activity fetch passes `[]` and must not gate
   * presence (see `classifyRewound`).
   */
  activity: { listen_count: number }[];
  archetypes: Pick<Archetype, "label" | "why">[];
  /** Precomputed broad genre buckets (from the fingerprint's resolved
   *  genres) — the server wrapper derives these; the pure core just
   *  passes them through. */
  topGenres: string[];
  /** The this-year fingerprint glyph (profile shape), or null. */
  fingerprint: ListenerFingerprint | null;
}

export function assembleRewound(input: AssembleRewoundInput): RewoundData {
  const {
    name,
    year,
    artists,
    recordings,
    releaseGroups,
    activity,
    archetypes,
    topGenres,
    fingerprint,
  } = input;
  const totalListens = activity.reduce((n, b) => n + b.listen_count, 0);

  const topArtists: RewoundArtist[] = artists
    .filter((a) => a.artist_name.trim() !== "")
    .slice(0, LIST_LIMIT)
    .map((a) => ({
      name: a.artist_name,
      mbid: a.artist_mbid ?? undefined,
      plays: a.listen_count,
    }));

  // Every song must carry its artist: drop recordings missing either.
  const validSongs: RewoundSong[] = [];
  for (const r of recordings) {
    const title = r.track_name?.trim();
    const artist = r.artist_name?.trim();
    if (!title || !artist) continue;
    validSongs.push({
      title,
      artist,
      mbid: r.recording_mbid ?? undefined,
      plays: r.listen_count,
    });
  }

  const topAlbums: RewoundAlbum[] = releaseGroups
    .filter((g) => g.release_group_name.trim() !== "" && g.artist_name.trim() !== "")
    .slice(0, LIST_LIMIT)
    .map((g) => ({
      title: g.release_group_name,
      artist: g.artist_name,
      mbid: g.release_group_mbid ?? undefined,
      plays: g.listen_count,
    }));

  const first = archetypes[0];

  return {
    name,
    year,
    totalListens,
    topArtists,
    topSongs: validSongs.slice(0, LIST_LIMIT),
    topAlbums,
    songOfYear: validSongs[0] ?? null,
    topGenres,
    archetype: first
      ? { label: first.label, blurb: first.why }
      : { label: "Listener", blurb: "" },
    fingerprint,
  };
}

/** Names of the presence-determining fetches. */
export type PresenceSource = "artists" | "recordings" | "releaseGroups" | "activity";

/** Result when we can't tell "no listens" from "ListenBrainz is down". */
export const REWOUND_DEGRADED = "degraded" as const;

export interface ClassifyRewoundInput extends AssembleRewoundInput {
  /** Presence fetches that REJECTED (their arrays are passed as []). */
  failed: PresenceSource[];
}

/**
 * Error vs empty vs data. Presence = ANY of listen total, top artists,
 * songs or albums (activity alone never gates). Returns:
 *  - RewoundData when anything shows data (even if a fetch failed),
 *  - null for a GENUINE empty (every presence fetch resolved, all empty),
 *  - REWOUND_DEGRADED when nothing shows data but a presence fetch
 *    rejected, so emptiness is unproven.
 */
export function classifyRewound(
  input: ClassifyRewoundInput,
): RewoundData | null | typeof REWOUND_DEGRADED {
  const data = assembleRewound(input);
  const hasData =
    data.totalListens > 0 ||
    data.topArtists.length > 0 ||
    data.topSongs.length > 0 ||
    data.topAlbums.length > 0;
  if (hasData) return data;
  return input.failed.length > 0 ? REWOUND_DEGRADED : null;
}

export class RewoundUnavailableError extends Error {
  constructor() {
    super("Rewound is temporarily unavailable (upstream fetch failed)");
    this.name = "RewoundUnavailableError";
  }
}

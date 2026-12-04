/**
 * Pure (no I/O, no server-only) core of the Rewound data assembler.
 * Split from `rewound.ts` so it is unit-testable under `node --test`
 * and safe to import from client components / OG renderers.
 */
import type { YearInMusicData } from "@/lib/clients/listenbrainz";
import type { Archetype } from "@/lib/listener-archetypes";
import type { FingerprintSegment } from "@/lib/rewound-fingerprint-core";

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
  fingerprint: FingerprintSegment[];
}

export interface AssembleRewoundInput {
  name: string;
  year: number;
  yim: YearInMusicData | null;
  archetypes: Pick<Archetype, "label" | "why">[];
  fingerprint: FingerprintSegment[];
}

export function assembleRewound(input: AssembleRewoundInput): RewoundData | null {
  const { name, year, yim, archetypes, fingerprint } = input;
  if (!yim) return null;
  const totalListens = yim.total_listen_count ?? 0;
  if (totalListens <= 0) return null;

  const topArtists: RewoundArtist[] = (yim.top_artists ?? [])
    .filter((a) => a.artist_name.trim() !== "")
    .slice(0, LIST_LIMIT)
    .map((a) => ({
      name: a.artist_name,
      mbid: a.artist_mbid ?? undefined,
      plays: a.listen_count,
    }));

  // Every song must carry its artist: drop recordings missing either.
  const validSongs: RewoundSong[] = [];
  for (const r of yim.top_recordings ?? []) {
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

  const topAlbums: RewoundAlbum[] = (yim.top_release_groups ?? [])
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
    topGenres: (yim.top_genres ?? []).map((g) => g.genre).slice(0, LIST_LIMIT),
    archetype: first
      ? { label: first.label, blurb: first.why }
      : { label: "Listener", blurb: "" },
    fingerprint,
  };
}

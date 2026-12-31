"use client";

import Link from "next/link";
import {
  artistHref,
  recordingHref,
  releaseGroupHref,
} from "@/lib/entity-links";
import { CoverArt } from "@/components/achordion/cover-art";
import { ListenerFingerprintInteractive } from "@/components/achordion/listener-fingerprint-interactive";
import { caaReleaseGroupUrl } from "@/lib/clients/coverart";
import type {
  RewoundAlbum,
  RewoundArtist,
  RewoundData,
  RewoundSong,
} from "@/lib/rewound-core";

/**
 * Presentational slides for the Rewound story (slides 1-9; the share
 * card is its own file). Each is a full-bleed panel with a committed
 * accent color. Every artist / song / album name is a click target
 * via the entity-link helpers (AGENTS rule #1), and every song / album
 * row shows its artist name.
 */

const entityLink =
  "underline decoration-current/40 underline-offset-4 hover:decoration-current";

function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <span className="text-[13px] font-semibold tracking-[0.14em] uppercase opacity-90">
      {children}
    </span>
  );
}

/** Ranked list used by the top-artists / top-songs / top-albums slides. */
function RankList({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ol className="mt-1 flex flex-col gap-3.5">{children}</ol>
  );
}

function RankRow({
  n,
  count,
  lead,
  children,
}: {
  n: number;
  count: number;
  /** Optional leading element (e.g. a cover thumbnail). When present the
   *  row centers vertically instead of baseline-aligning. */
  lead?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <li className={`flex gap-3 ${lead ? "items-center" : "items-baseline gap-3.5"}`}>
      <span className="w-5 shrink-0 text-xl font-extrabold tabular-nums opacity-65">
        {n}
      </span>
      {lead}
      <div className="min-w-0 flex-1">{children}</div>
      <span className="shrink-0 text-sm tabular-nums whitespace-nowrap opacity-80">
        {count.toLocaleString("en-US")}
      </span>
    </li>
  );
}

function ArtistName({ artist }: { artist: RewoundArtist }) {
  return (
    <Link
      href={artistHref({ mbid: artist.mbid, name: artist.name })}
      prefetch={false}
      className={`block truncate text-[22px] leading-tight font-bold pointer-coarse:py-0.5 ${entityLink}`}
    >
      {artist.name}
    </Link>
  );
}

function SongName({ song }: { song: RewoundSong }) {
  return (
    <>
      <Link
        href={recordingHref({
          mbid: song.mbid,
          artist: song.artist,
          title: song.title,
        })}
        prefetch={false}
        className={`block truncate text-[22px] leading-tight font-bold pointer-coarse:py-0.5 ${entityLink}`}
      >
        {song.title}
      </Link>
      <Link
        href={artistHref({ name: song.artist })}
        prefetch={false}
        className="mt-0.5 block truncate text-[13px] font-medium opacity-80 hover:underline pointer-coarse:py-0.5"
      >
        {song.artist}
      </Link>
    </>
  );
}

function AlbumName({ album }: { album: RewoundAlbum }) {
  return (
    <>
      <Link
        href={releaseGroupHref({
          mbid: album.mbid,
          artist: album.artist,
          title: album.title,
        })}
        prefetch={false}
        className={`block truncate text-[22px] leading-tight font-bold pointer-coarse:py-0.5 ${entityLink}`}
      >
        {album.title}
      </Link>
      <Link
        href={artistHref({ name: album.artist })}
        prefetch={false}
        className="mt-0.5 block truncate text-[13px] font-medium opacity-80 hover:underline pointer-coarse:py-0.5"
      >
        {album.artist}
      </Link>
    </>
  );
}

export function IntroSlide({
  data,
  isOwn = true,
}: {
  data: RewoundData;
  isOwn?: boolean;
}) {
  return (
    <>
      <Eyebrow>
        Achordion · {isOwn ? "Your" : `${data.name}\u2019s`} year in sound
      </Eyebrow>
      <h1 className="text-[clamp(48px,16vw,72px)] leading-[0.95] font-extrabold tracking-tight text-balance">
        {data.year},
        <br />
        rewound.
      </h1>
      <p className="text-[15px] leading-relaxed opacity-85">
        A look back at everything{" "}
        <Link
          href={`/user/${encodeURIComponent(data.name)}`}
          prefetch={false}
          className={`font-bold ${entityLink}`}
        >
          {data.name}
        </Link>{" "}
        played in {data.year} — pulled from {isOwn ? "your" : "their"} ListenBrainz
        history.
      </p>
      <p className="absolute right-0 bottom-10 left-0 text-center text-[13px] opacity-85">
        Tap right to rewind the year →
      </p>
    </>
  );
}

export function ListensSlide({
  data,
  isOwn = true,
}: {
  data: RewoundData;
  isOwn?: boolean;
}) {
  const hours = Math.round((data.totalListens * 3.5) / 60);
  return (
    <>
      <Eyebrow>{isOwn ? "You" : data.name} pressed play</Eyebrow>
      <div className="text-[clamp(64px,22vw,104px)] leading-none font-extrabold tracking-tight tabular-nums">
        {data.totalListens.toLocaleString("en-US")}
      </div>
      <p className="text-[15px] leading-relaxed opacity-85">
        <b>times</b> in {data.year} — roughly <b>{hours.toLocaleString("en-US")} hours</b>{" "}
        of music.
      </p>
    </>
  );
}

export function TopArtistSlide({
  data,
  isOwn = true,
}: {
  data: RewoundData;
  isOwn?: boolean;
}) {
  const top = data.topArtists[0];
  return (
    <>
      <Eyebrow>
        {isOwn ? "Your" : `${data.name}\u2019s`} #1 artist of {data.year}
      </Eyebrow>
      {top ? (
        <>
          <Link
            href={artistHref({ mbid: top.mbid, name: top.name })}
            prefetch={false}
            className={`block text-[clamp(40px,12vw,64px)] leading-[0.95] font-extrabold tracking-tight text-balance ${entityLink}`}
          >
            {top.name}
          </Link>
          <p className="text-[15px] leading-relaxed opacity-85">
            <b>{top.plays.toLocaleString("en-US")} plays</b> —{" "}
            {isOwn ? "you" : "they"} spent more time here than with any other
            artist in {data.year}.
          </p>
        </>
      ) : (
        <p className="text-[15px] opacity-85">Not enough listens in {data.year}.</p>
      )}
    </>
  );
}

export function TopArtistsSlide({
  data,
  isOwn = true,
}: {
  data: RewoundData;
  isOwn?: boolean;
}) {
  return (
    <>
      <Eyebrow>{isOwn ? "Your" : `${data.name}\u2019s`} top artists</Eyebrow>
      <RankList>
        {data.topArtists.map((a, i) => (
          <RankRow key={`${a.name}-${i}`} n={i + 1} count={a.plays}>
            <ArtistName artist={a} />
          </RankRow>
        ))}
      </RankList>
    </>
  );
}

export function SongOfYearSlide({
  data,
  isOwn = true,
}: {
  data: RewoundData;
  isOwn?: boolean;
}) {
  const song = data.songOfYear;
  return (
    <>
      <Eyebrow>{isOwn ? "Your" : `${data.name}\u2019s`} song of the year</Eyebrow>
      {song ? (
        <>
          <Link
            href={recordingHref({
              mbid: song.mbid,
              artist: song.artist,
              title: song.title,
            })}
            prefetch={false}
            className={`block text-[clamp(30px,8.5vw,42px)] leading-tight font-extrabold tracking-tight text-balance ${entityLink}`}
          >
            {song.title}
          </Link>
          <Link
            href={artistHref({ name: song.artist })}
            prefetch={false}
            className="block text-[15px] font-semibold hover:underline"
          >
            {song.artist}
          </Link>
          <p className="text-[15px] leading-relaxed opacity-85">
            {isOwn ? "You" : "They"} came back to this one{" "}
            <b>{song.plays.toLocaleString("en-US")} times</b> —{" "}
            {isOwn ? "your" : "their"} most-played track of {data.year}.
          </p>
        </>
      ) : (
        <p className="text-[15px] opacity-85">
          Not enough track data to crown a song in {data.year}.
        </p>
      )}
    </>
  );
}

export function TopSongsSlide({
  data,
  isOwn = true,
}: {
  data: RewoundData;
  isOwn?: boolean;
}) {
  return (
    <>
      <Eyebrow>{isOwn ? "Your" : `${data.name}\u2019s`} top songs</Eyebrow>
      <RankList>
        {data.topSongs.map((s, i) => (
          <RankRow key={`${s.title}-${s.artist}-${i}`} n={i + 1} count={s.plays}>
            <SongName song={s} />
          </RankRow>
        ))}
      </RankList>
    </>
  );
}

export function TopAlbumsSlide({
  data,
  isOwn = true,
}: {
  data: RewoundData;
  isOwn?: boolean;
}) {
  return (
    <>
      <Eyebrow>{isOwn ? "Your" : `${data.name}\u2019s`} top albums</Eyebrow>
      <RankList>
        {data.topAlbums.map((a, i) => (
          <RankRow
            key={`${a.title}-${a.artist}-${i}`}
            n={i + 1}
            count={a.plays}
            lead={
              <CoverArt
                src={a.mbid ? caaReleaseGroupUrl(a.mbid) : null}
                alt={`${a.title} cover`}
                className="size-11 shrink-0 rounded-md"
              />
            }
          >
            <AlbumName album={a} />
          </RankRow>
        ))}
      </RankList>
    </>
  );
}

export function ArchetypeSlide({
  data,
  isOwn = true,
}: {
  data: RewoundData;
  isOwn?: boolean;
}) {
  return (
    <>
      <Eyebrow>{isOwn ? "Your" : `${data.name}\u2019s`} listener type</Eyebrow>
      <h2 className="text-[clamp(40px,12vw,64px)] leading-[0.95] font-extrabold tracking-tight text-balance">
        {data.archetype.label}
      </h2>
      {data.archetype.blurb && (
        <p className="text-[15px] leading-relaxed opacity-85">
          {data.archetype.blurb}
        </p>
      )}
      {data.topGenres.length > 0 && (
        <div className="mt-1 flex flex-wrap gap-2">
          {data.topGenres.map((g) => (
            <span
              key={g}
              className="rounded-full border-[1.5px] border-current/55 px-3 py-1.5 text-sm font-semibold"
            >
              {g}
            </span>
          ))}
        </div>
      )}
    </>
  );
}

export function FingerprintSlide({
  data,
  isOwn = true,
}: {
  data: RewoundData;
  isOwn?: boolean;
}) {
  // The SAME glyph as the profile page (`<ListenerFingerprintInteractive>`),
  // scoped to this year — a full radial donut of the year's top artists,
  // colored by genre, clickable per wedge. `null` when there isn't
  // enough listening this year to draw it.
  const fp = data.fingerprint;
  const brightest = fp?.topArtists[0] ?? null;

  return (
    <div className="flex w-full flex-col items-center gap-4 text-center">
      <Eyebrow>
        {isOwn ? "Your" : `${data.name}\u2019s`} {data.year} fingerprint
      </Eyebrow>
      {fp ? (
        <>
          {/* dim kept ≤ the narrowest slide content width so the fixed-
              width glyph never overflows on small phones. */}
          <ListenerFingerprintInteractive
            data={fp}
            dim={224}
            showEyebrow={false}
            tapToReveal
          />
          <p className="max-w-[300px] text-[15px] leading-relaxed opacity-85">
            Each wedge is one of {isOwn ? "your" : "their"} top artists — its{" "}
            <b>height</b> is how much {isOwn ? "you" : "they"} played them, its{" "}
            <b>color</b> is their main genre.
            {brightest ? (
              <>
                {" "}
                {isOwn ? "Your" : "Their"} biggest in {data.year}:{" "}
                <Link
                  href={artistHref({ name: brightest.name })}
                  prefetch={false}
                  className={`font-bold ${entityLink}`}
                >
                  {brightest.name}
                </Link>
                .
              </>
            ) : null}
          </p>
        </>
      ) : (
        <p className="max-w-[300px] text-[15px] leading-relaxed opacity-85">
          Not enough listening in {data.year} to draw {isOwn ? "your" : "their"}{" "}
          fingerprint.
        </p>
      )}
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { artistHref, recordingHref, releaseGroupHref } from "@/lib/entity-links";
import { CoverArt } from "@/components/achordion/cover-art";
import { LazyArtistAvatar } from "@/components/achordion/lazy-artist-avatar";
import { caaReleaseGroupUrl } from "@/lib/clients/coverart";
import type { RewoundData } from "@/lib/rewound-core";

/**
 * The final slide: a branded, shareable summary card plus the two
 * primary actions (copy link, watch again). The card's named entities
 * are still click targets (AGENTS rule #1), and the footer carries the
 * fixed, brand-names-in-full attribution line verbatim.
 */
export function RewoundShareCard({
  data,
  onRestart,
  isOwn = true,
}: {
  data: RewoundData;
  onRestart: () => void;
  /** Flips the first-person action copy ("my Rewound") to neutral
   *  ("this Rewound") when viewing another listener's recap. */
  isOwn?: boolean;
}) {
  const { name, year, totalListens, topArtists, songOfYear, topAlbums } = data;
  const [copied, setCopied] = useState(false);
  // Fallback when the Clipboard API is unavailable/denied: reveal the
  // absolute URL in a selectable field.
  const [fallbackUrl, setFallbackUrl] = useState<string | null>(null);
  const fallbackRef = useRef<HTMLInputElement>(null);
  const copiedTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(copiedTimer.current), []);

  // The canonical, shareable route — SINGULAR `/user/<name>`.
  const sharePath = `/user/${encodeURIComponent(name)}/rewound/${year}`;

  const cardPath = `${sharePath}/card`;

  async function copyLink() {
    const url = `${window.location.origin}${sharePath}`;
    try {
      // Clipboard API is undefined in insecure contexts — fall through
      // to the selectable-field fallback explicitly.
      if (!navigator.clipboard) throw new Error("clipboard unavailable");
      await navigator.clipboard.writeText(url);
      setFallbackUrl(null);
      setCopied(true);
      window.clearTimeout(copiedTimer.current);
      copiedTimer.current = window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
      setFallbackUrl(url);
      window.setTimeout(() => fallbackRef.current?.select(), 0);
    }
  }

  const topArtist = topArtists[0] ?? null;
  const linkCls =
    "underline decoration-white/40 underline-offset-2 hover:decoration-white";

  return (
    <div className="flex w-full max-w-sm flex-col">
      <div className="flex flex-col gap-3 rounded-2xl border border-white/15 bg-white/[0.07] p-4 backdrop-blur-sm">
        <div className="flex items-center justify-between">
          {/* Solid white wordmark — the card sits on a violet gradient,
              so the brand's violet accent letter would read as a muddy
              low-contrast blotch here. */}
          <span className="text-lg font-extrabold tracking-tight">
            achordion
          </span>
          <span className="text-sm font-extrabold tracking-tight opacity-80">
            {year} REWOUND
          </span>
        </div>

        <h2 className="text-2xl leading-tight font-extrabold tracking-tight">
          {name}&rsquo;s year
          <br />
          in music
        </h2>

        <div className="grid grid-cols-2 gap-x-3 gap-y-4">
          <Stat
            label="Top artist"
            lead={
              topArtist ? (
                <LazyArtistAvatar
                  mbid={topArtist.mbid}
                  name={topArtist.name}
                  width={96}
                  className="size-9 shrink-0"
                />
              ) : null
            }
          >
            {topArtist ? (
              <Link
                href={artistHref({ mbid: topArtist.mbid, name: topArtist.name })}
                prefetch={false}
                target="_blank"
                rel="noopener noreferrer"
                className={`block truncate ${linkCls}`}
              >
                {topArtist.name}
              </Link>
            ) : (
              <span className="opacity-70">—</span>
            )}
          </Stat>
          <Stat label="Top song">
            {songOfYear ? (
              <>
                <Link
                  href={recordingHref({
                    mbid: songOfYear.mbid,
                    artist: songOfYear.artist,
                    title: songOfYear.title,
                  })}
                  prefetch={false}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`block truncate ${linkCls}`}
                >
                  {songOfYear.title}
                </Link>
                <Link
                  href={artistHref({ name: songOfYear.artist })}
                  prefetch={false}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-0.5 block truncate text-[11.5px] font-medium opacity-70 hover:underline"
                >
                  {songOfYear.artist}
                </Link>
              </>
            ) : (
              <span className="opacity-70">—</span>
            )}
          </Stat>
          <Stat
            label="Top album"
            lead={
              topAlbums[0] ? (
                <CoverArt
                  src={
                    topAlbums[0].mbid
                      ? caaReleaseGroupUrl(topAlbums[0].mbid)
                      : null
                  }
                  alt={`${topAlbums[0].title} cover`}
                  className="size-9 shrink-0 rounded-md"
                />
              ) : null
            }
          >
            {topAlbums[0] ? (
              <>
                <Link
                  href={releaseGroupHref({
                    mbid: topAlbums[0].mbid,
                    artist: topAlbums[0].artist,
                    title: topAlbums[0].title,
                  })}
                  prefetch={false}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`block truncate ${linkCls}`}
                >
                  {topAlbums[0].title}
                </Link>
                <Link
                  href={artistHref({ name: topAlbums[0].artist })}
                  prefetch={false}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-0.5 block truncate text-[11.5px] font-medium opacity-70 hover:underline"
                >
                  {topAlbums[0].artist}
                </Link>
              </>
            ) : (
              <span className="opacity-70">—</span>
            )}
          </Stat>
          <Stat label="Listens">
            <span className="tabular-nums">
              {totalListens.toLocaleString("en-US")}
            </span>
          </Stat>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-white/15 pt-3 text-[12.5px]">
          <span className="min-w-0 truncate opacity-85">
            {data.archetype.label}
            {data.topGenres.length > 0 ? ` · ${data.topGenres.slice(0, 2).join(" · ")}` : ""}
          </span>
          <Link
            href={sharePath}
            prefetch={false}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 font-semibold text-violet-200 hover:underline"
          >
            {sharePath}
          </Link>
        </div>

        {/* Fixed attribution — brand names spelled out in full, verbatim. */}
        <div className="text-center text-[11px] tracking-wide opacity-75">
          Made by <b className="font-bold opacity-95">Achordion</b> with
          ListenBrainz data · achordion.xyz
        </div>
      </div>

      <div className="mt-3 flex flex-col gap-2">
        <button
          type="button"
          onClick={copyLink}
          aria-label="Copy a link to this Rewound"
          className="min-h-11 w-full rounded-xl bg-white px-4 py-3 text-[15px] font-semibold text-violet-800 pointer-coarse:min-h-12"
        >
          {copied
            ? "Link copied ✓"
            : `Copy link to ${isOwn ? "my" : "this"} Rewound`}
        </button>
        {fallbackUrl && (
          <input
            ref={fallbackRef}
            readOnly
            value={fallbackUrl}
            aria-label="Rewound link — select and copy"
            onFocus={(e) => e.currentTarget.select()}
            className="w-full rounded-xl border border-white/30 bg-black/20 px-3 py-3 text-[13px] text-white pointer-coarse:py-3.5"
          />
        )}
        <a
          href={cardPath}
          download={`${name}-rewound-${year}.png`}
          aria-label={`Download ${
            isOwn ? "your" : "this"
          } Rewound share card as an image`}
          className="flex min-h-11 w-full items-center justify-center rounded-xl bg-white/15 px-4 py-3 text-[15px] font-semibold text-white pointer-coarse:min-h-12"
        >
          Download card
        </a>
        <button
          type="button"
          onClick={onRestart}
          aria-label="Watch the Rewound story again from the start"
          className="min-h-11 w-full rounded-xl bg-white/15 px-4 py-3 text-[15px] font-semibold text-white pointer-coarse:min-h-12"
        >
          Watch again
        </button>
      </div>
    </div>
  );
}

function Stat({
  label,
  lead,
  children,
}: {
  label: string;
  /** Optional leading image (artist avatar / album cover). When present
   *  the value sits to its right and can shrink/truncate beside it. */
  lead?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <div className="text-[11px] font-medium tracking-wide uppercase opacity-70">
        {label}
      </div>
      <div className="mt-1 flex items-center gap-2">
        {lead}
        <div className="min-w-0 flex-1 text-[17px] leading-tight font-bold">
          {children}
        </div>
      </div>
    </div>
  );
}

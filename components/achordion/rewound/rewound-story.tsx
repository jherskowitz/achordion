"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RewoundData } from "@/lib/rewound-core";
import {
  ArchetypeSlide,
  FingerprintSlide,
  IntroSlide,
  ListensSlide,
  SongOfYearSlide,
  TopAlbumsSlide,
  TopArtistSlide,
  TopArtistsSlide,
  TopSongsSlide,
} from "./rewound-slides";
import { RewoundShareCard } from "./rewound-share-card";

/**
 * Achordion Rewound — a swipeable, Spotify-Wrapped-style year-in-review
 * story that ends in a branded, shareable card. Phone-first: a centered
 * "phone story" stage holding a horizontal scroll-snap track of
 * full-bleed slides, story progress bars, tap zones, dot nav, and
 * arrow-key navigation. No autoplay — the viewer drives it.
 *
 * `data` is plain serializable `RewoundData` (AGENTS rule #8); nothing
 * but data crosses the server→client boundary here.
 */

type SlideTone = "light" | "dark";

interface SlideDef {
  key: string;
  /** Inline background (the committed saturated per-slide color). */
  background: string;
  tone: SlideTone;
  render: (data: RewoundData, isOwn: boolean) => React.ReactNode;
  /** `justify-center` by default; the share card pins to the top. */
  align?: "center" | "start";
}

const SLIDES: SlideDef[] = [
  { key: "intro", background: "#7c3aed", tone: "light", render: (d, own) => <IntroSlide data={d} isOwn={own} /> },
  { key: "listens", background: "#db2777", tone: "light", render: (d, own) => <ListensSlide data={d} isOwn={own} /> },
  { key: "top-artist", background: "#0891b2", tone: "light", render: (d, own) => <TopArtistSlide data={d} isOwn={own} /> },
  { key: "top-artists", background: "#059669", tone: "light", render: (d, own) => <TopArtistsSlide data={d} isOwn={own} /> },
  { key: "song-of-year", background: "#d97706", tone: "dark", render: (d, own) => <SongOfYearSlide data={d} isOwn={own} /> },
  { key: "top-songs", background: "#4f46e5", tone: "light", render: (d, own) => <TopSongsSlide data={d} isOwn={own} /> },
  { key: "top-albums", background: "#e11d48", tone: "light", render: (d, own) => <TopAlbumsSlide data={d} isOwn={own} /> },
  { key: "archetype", background: "#ea580c", tone: "light", render: (d, own) => <ArchetypeSlide data={d} isOwn={own} /> },
  {
    key: "fingerprint",
    background: "radial-gradient(120% 85% at 50% 22%, #2a1250 0%, #0c0718 72%)",
    tone: "light",
    render: (d, own) => <FingerprintSlide data={d} isOwn={own} />,
  },
  {
    key: "share",
    background: "linear-gradient(160deg, #7c3aed 0%, #5b21b6 48%, #3b0d6b 100%)",
    tone: "light",
    align: "start",
    render: () => null, // rendered specially (needs the restart callback)
  },
];

const SLIDE_COUNT = SLIDES.length;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true
  );
}

export function RewoundStory({
  data,
  isOwn = true,
  embedded = false,
}: {
  data: RewoundData;
  /** Flips first/second-person copy ("your") to the subject's name /
   *  "their" when the viewer isn't the listener. */
  isOwn?: boolean;
  /** When embedded in a scrolling page (the Year in Music tab) rather
   *  than filling the viewport on the dedicated Rewound route, give the
   *  phone stage a fixed height tall enough that no slide scrolls inside
   *  its own frame — the page scrolls instead. The standalone route
   *  keeps the viewport-relative height. */
  embedded?: boolean;
}) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [current, setCurrent] = useState(0);
  const rafRef = useRef(0);

  const go = useCallback((index: number) => {
    const track = trackRef.current;
    if (!track) return;
    const target = Math.max(0, Math.min(SLIDE_COUNT - 1, index));
    track.scrollTo({
      left: target * track.clientWidth,
      behavior: prefersReducedMotion() ? "auto" : "smooth",
    });
  }, []);

  // Tap-to-advance, as a handler on the track itself (NOT an overlay on
  // top of the content) so interactive content always wins the hit test:
  // a tap that lands on an entity link or a button falls through to it,
  // and only taps on empty slide area advance the story. Left ~40% →
  // previous, right ~40% → next, central band inert. The current index is
  // read from scrollLeft to avoid a stale closure.
  const onTrackClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const el = e.target as HTMLElement;
      if (el.closest("a,button,input")) return; // link / button / field handles it
      const track = trackRef.current;
      if (!track) return;
      const rect = track.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const idx = Math.round(track.scrollLeft / track.clientWidth);
      if (x < rect.width * 0.4) go(idx - 1);
      else if (x > rect.width * 0.6) go(idx + 1);
    },
    [go],
  );

  // Keep `current` in sync with the scroll position (swipe / wheel / drag).
  const onScroll = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      const idx = Math.round(track.scrollLeft / track.clientWidth);
      setCurrent(Math.max(0, Math.min(SLIDE_COUNT - 1, idx)));
    });
  }, []);

  useEffect(() => {
    return () => cancelAnimationFrame(rafRef.current);
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "ArrowRight") {
        e.preventDefault();
        go(current + 1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        go(current - 1);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [current, go]);

  return (
    <div className="flex w-full justify-center px-3 py-6 sm:py-10">
      <section
        aria-label={`${data.name}'s ${data.year} Rewound`}
        aria-roledescription="story"
        className={`relative aspect-[9/19] w-full max-w-[430px] overflow-hidden rounded-[28px] bg-black shadow-2xl ring-1 ring-white/10 ${
          embedded ? "h-[760px]" : "h-[min(80dvh,860px)] max-h-[860px]"
        }`}
      >
        {/* Story progress bars */}
        <div
          aria-hidden="true"
          className="absolute inset-x-3.5 top-3.5 z-20 flex gap-1.5"
        >
          {SLIDES.map((s, i) => (
            <span
              key={s.key}
              className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/30"
            >
              <i
                className="block h-full rounded-full bg-white transition-[width] duration-300 ease-out motion-reduce:transition-none"
                style={{ width: i <= current ? "100%" : "0%" }}
              />
            </span>
          ))}
        </div>

        {/* Scroll-snap slide track. Tap-to-advance lives here (see
            onTrackClick) rather than on an overlay, so entity links and
            the share-card buttons stay tappable on touch. */}
        <div
          ref={trackRef}
          data-rewound-track=""
          onScroll={onScroll}
          onClick={onTrackClick}
          className="flex h-full snap-x snap-mandatory overflow-x-auto scroll-smooth [scrollbar-width:none] motion-reduce:scroll-auto [&::-webkit-scrollbar]:hidden"
        >
          {SLIDES.map((s) => (
            <div
              key={s.key}
              data-rewound-slide={s.key}
              aria-roledescription="slide"
              className={`relative flex h-full w-full shrink-0 snap-start flex-col gap-4 overflow-y-auto px-7 pt-[72px] pb-24 ${
                s.align === "start" ? "justify-start" : "justify-center"
              } ${s.tone === "dark" ? "text-[#140a26]" : "text-[#f7f3ff]"}`}
              style={{ background: s.background, scrollSnapStop: "always" }}
            >
              {/* Decorative soft-light "blobs" — blurred white circles
                  peeking in from the corners give each flat accent slide
                  a bit of depth/texture (from the prototype). Behind the
                  content, non-interactive. The fingerprint slide keeps
                  its own radial gradient, so it opts out.

                  Wrapped in an `inset-0 overflow-hidden` layer: the blobs
                  sit at negative insets and extend past the slide edges,
                  which would make each slide's own box report horizontal
                  overflow (an `overflow-x-hidden` on the SLIDE does NOT
                  fix that — a clipped absolute descendant still counts
                  toward scrollWidth; a same-size clipping wrapper does).
                  The wrapper is exactly slide-sized, so it adds no width
                  of its own while clipping the bleed. */}
              {s.key !== "fingerprint" && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 overflow-hidden"
                >
                  <span className="absolute -top-14 -right-12 size-56 rounded-full bg-white/50 blur-[2px] [mix-blend-mode:soft-light]" />
                  <span className="absolute bottom-10 -left-14 size-40 rounded-full bg-white/35 blur-[2px] [mix-blend-mode:soft-light]" />
                </div>
              )}
              {s.key === "share" ? (
                <RewoundShareCard data={data} onRestart={() => go(0)} isOwn={isOwn} />
              ) : (
                s.render(data, isOwn)
              )}
            </div>
          ))}
        </div>

        {/* Dot nav (the explicit, labelled per-slide controls; tap-to-
            advance is handled on the track, arrows via keydown) */}
        <nav
          aria-label="Slide navigation"
          className="absolute inset-x-0 bottom-4 z-20 flex items-center justify-center gap-2"
        >
          {SLIDES.map((s, i) => (
            <button
              key={s.key}
              type="button"
              onClick={() => go(i)}
              aria-label={`Go to slide ${i + 1} of ${SLIDE_COUNT}`}
              aria-current={i === current ? "true" : undefined}
              className={`size-2.5 rounded-full transition-transform duration-200 motion-reduce:transition-none pointer-coarse:size-3 ${
                i === current ? "scale-125 bg-white" : "bg-white/45"
              }`}
            />
          ))}
        </nav>
      </section>
    </div>
  );
}

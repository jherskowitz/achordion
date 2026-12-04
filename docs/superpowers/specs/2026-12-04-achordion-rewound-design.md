# Achordion Rewound — Design

**Status:** draft for approval · **Date:** 2026-12-04
**Prototype:** https://claude.ai/artifact/LCe4NQpVhGbWFq68qU6rKU (clickable, sample data)

> **AMENDMENT 2026-12-04 — in-progress year (supersedes the getYearInMusic sourcing below).**
> Per user directive ("cover year in progress so people can get it at any time"), Rewound covers the **current in-progress calendar year**, sourced from live `this_year` stat endpoints (`getUserTop{Artists,Recordings,ReleaseGroups}(name, "this_year", 5)`, `getListeningActivity(name, "this_year")` summed for total listens), NOT ListenBrainz's annual `getYearInMusic` recap. `top_genres` is derived from the fingerprint's per-artist resolved genres (already `this_year`). The listener archetype and fingerprint are unchanged. `RewoundData`'s output shape is unchanged, so the story slides and share images are source-agnostic. **Valid year = the current year only** (v1); historical per-year recaps (which would need `getYearInMusic`) are a possible follow-up. Everything below that references `getYearInMusic`/"completed years" is historical context, kept for the record.

## Intent & why

Let any Achordion user generate a shareable, Spotify-Wrapped-style recap of their listening year — **Achordion Rewound** — and make the shared artifact pull new people back. The point is growth: a branded, screenshot-worthy card that carries the Achordion wordmark, a link back, and "made with ListenBrainz data" into someone else's feed. (In brainstorming the user chose the virality angle over the private-delight angle.)

## What already exists (this feature is mostly plumbing, not invention)

- `getYearInMusic(name, year)` → `YearInMusicData` in `lib/clients/listenbrainz.ts`. Works for **any** user (public ListenBrainz data): `top_artists`, `top_recordings`, `top_release_groups`, `top_genres`, `listens_per_day`, `total_listen_count`, etc.
- `lib/listener-fingerprint.ts` — the 24-wedge radial fingerprint data layer. Takes top-24 artists (currently `all_time`); already imports `lib/artist-genre-cache.ts` (`getArtistTopGenres`, `getArtistGenreCachedSet`, `backfillArtistGenres`), so per-artist genre is available.
- `lib/listener-archetypes.ts` + `listener-archetype-chips.tsx` — computes the "Broad Listener"-style listener type.
- `opengraph-image.tsx` per entity route — the `next/og` `ImageResponse` pattern for a dynamic, branded image (edge-sandbox rules in AGENTS.md).
- **`/user/[name]/year-in-music/[year]` is a stub today** (an `EmptyState` placeholder). Rewound replaces/implements it.
- Stat ranges include `this_year`; `getUserTop{Artists,Recordings,ReleaseGroups}(name, range, count)`.

## Goals

- A per-user, public, **story-format** recap: a swipeable run of full-bleed slides, phone-first, ending in a branded share card. Slides: intro · total listens · #1 artist · top 5 artists · song of the year · top 5 songs · top 5 albums · listener type · listener fingerprint (this-year, colored by genre) · share card.
- A **dynamic share image** that carries the branding + `/user/<name>` link + "Made by Achordion with ListenBrainz data" — both as a link-unfurl OG image (1200×630) and a tall, downloadable story card (1080×1920).
- Entry points from the profile + a "Copy link" / "Download card" on the finale.
- Works for **any** public ListenBrainz user with a year of data, not just the signed-in viewer.

## Non-goals / anti-goals

- Not auth-gated to view (it's meant to be shared). Signed-in only gates nothing here.
- No native OS share sheet dependency; "Copy link" + "Download image" are the share path.
- Not a redesign of `/explore/year-in-music` (the self, auth-gated rich page) — that stays.
- Nothing auto-fires; every share is user-initiated.
- Not real-time; a per-year recap.

## Approaches considered

1. **New branded route `/user/[name]/rewound/[year]` + a share-image route, reusing `getYearInMusic`.** A dedicated client story component (scroll-snap slides, like the prototype) + server data assembler + `ImageResponse` for the card. The stub `year-in-music/[year]` redirects here (or is retired). **Chosen** — clean separation, the name matches the brand, and the stub route gives us the slot.
2. Add a `?story` mode to the existing `year-in-music/[year]` page. Rejected: muddies a page that's currently a stub anyway, and buries the shareable mode behind a param.
3. A standalone micro-app / subdomain. Rejected: overkill; loses the shared nav, auth, caching, and OG infra.

## Decisions (my calls — override any)

- **Route:** `/user/[name]/rewound/[year]` — reuses the **existing `/user/` (singular)** segment. ⚠️ **Open:** the user said "we use `/users/<username>`", but the codebase has only `/user/` (singular) and no `/users/` route. If `/users/` is wanted, that's a separate rename-with-redirects change across the app, not part of this feature. **Plan assumes `/user/` until confirmed.**
- **Scope:** any public ListenBrainz user. Self is just `/user/<you>/rewound/<year>`.
- **Share image:** two `ImageResponse` outputs — `opengraph-image.tsx` (1200×630, for unfurls) and a tall card route (1080×1920, for a Download button). Both render the same branded summary.
- **Fingerprint:** reuse `lib/listener-fingerprint.ts`, parameterized to `range: "this_year"`, recolored **by genre** (via `artist-genre-cache`) with a genre legend — per the prototype.
- **Listener type + genres:** reuse `listener-archetypes` + `YearInMusicData.top_genres`, scoped to the year.
- **Caching:** the page and both images are public and cacheable per `(name, year)` — follow the `PUBLIC_ENTITY_CACHE` / `CDN-Cache-Control` pattern in `next.config.ts`. YIM data fetches are already cache-tagged per user.

## Open questions for the user (answer changes the build)

1. **Route:** confirm `/user/<name>/rewound/<year>` (singular, existing) vs. a real `/users/` rename.
2. **Downloadable image in v1?** The OG unfurl image is table stakes; the tall downloadable PNG is the bigger lift. Ship both in v1, or OG-only first?
3. **Entry point / name:** retire the `year-in-music/[year]` stub by redirecting it to `rewound/[year]`, or keep both?

## Constraints (from AGENTS.md)

- Next.js 16 — read `node_modules/next/dist/docs/` before new APIs; middleware is `proxy.ts`.
- OG/`ImageResponse` edge sandbox: inline styles only, no `server-only` imports in the image file, plain `<img>`, must fall through to a generic Achordion card on any data failure, never throw.
- Every artist/album/track name is a link via `lib/entity-links.ts` (on the page, not the image).
- Never abbreviate ListenBrainz / MusicBrainz / MetaBrainz in user-facing copy.
- `fetchWithTimeout`/`mbFetch` for all external calls; fail open.
- Mobile-first + touch affordances (rules #13/#14); `prefers-reduced-motion` respected.
- Extend CSP in `next.config.ts` only if a new external host appears (none expected).

## What's left to the builder

Idiomatic Next 16 App Router + the project's existing component and data-layer patterns. The plan fixes the data shape, the routes, the slide set, the image dimensions, and the copy; the builder writes the components and styles from those.

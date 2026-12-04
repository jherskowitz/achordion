# Achordion Rewound Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship a per-user, public, shareable "Achordion Rewound" — a swipeable year-in-review story plus a branded share image that drives new people back to Achordion.

**Architecture:** One server data assembler (`getRewound`) composes the existing `getYearInMusic` data + listener archetype + a this-year, genre-colored fingerprint into one typed shape. A client story component renders full-bleed scroll-snap slides from it (the prototype is the visual spec). Two `next/og` `ImageResponse` routes render the branded share card (1200×630 unfurl + 1080×1920 downloadable). The route reuses the existing `/user/[name]/…` segment and fills the current stub at `year-in-music`.

**Tech Stack:** Next.js 16 (App Router), TypeScript, Tailwind v4, `next/og` `ImageResponse`, ListenBrainz via `lib/clients/listenbrainz.ts`, Playwright e2e, `node --test` unit tests.

**Spec:** `docs/superpowers/specs/2026-12-04-achordion-rewound-design.md`

## Global Constraints

> **AMENDMENT 2026-12-04 — in-progress year.** `getRewound` sources the **current in-progress calendar year** from live `this_year` stats (`getUserTop{Artists,Recordings,ReleaseGroups}(name,"this_year",5)`; total listens = sum of `getListeningActivity(name,"this_year")`; `topGenres` derived from the fingerprint's resolved genres), NOT `getYearInMusic`. `RewoundData`'s output shape is unchanged. Valid year = the current year only (v1). Task 1's text below and its "YIM field maps" are superseded by this; the `RewoundData` shape, slide set, image dims, and copy still stand.

- Next.js 16: read `node_modules/next/dist/docs/` before any unfamiliar API; middleware is `proxy.ts`.
- `ImageResponse` files: inline styles only; **no `server-only` imports** in the image module; plain `<img>`; must fall through to a generic Achordion-branded card on any data failure and **never throw**.
- Never abbreviate **ListenBrainz** / **MusicBrainz** / **MetaBrainz** in user-facing copy.
- Entity names on the HTML page link via `lib/entity-links.ts` (not in the image).
- All external fetches go through `fetchWithTimeout`/the LB client and **fail open**.
- Mobile-first; respect `prefers-reduced-motion`; touch targets ≥44px (AGENTS.md #13/#14).
- Public, cacheable per `(name, year)` via `CDN-Cache-Control` using the `PUBLIC_ENTITY_CACHE` pattern in `next.config.ts`.
- Fixed share-card copy: footer line **"Made by Achordion with ListenBrainz data · achordion.xyz"**; brand term is **"Rewound"**, never "Wrapped".

**Resolved decisions (locked with the user 2026-12-04):**
- Route **`/user/<name>/rewound/<year>`** (singular — confirmed; no `/users/`).
- Scope: **self-generate** (entry points live on your own profile), but the route is **publicly viewable** so a shared link renders for a logged-out visitor — that public view is the growth mechanism. No "browse other people's Rewounds" surface.
- Download = the **single finale summary card** (1080×1920) only. No per-slide images, no mosaic. (The 1200×630 OG image is separate, for link unfurls.)
- **Replace the `year-in-music/[year]` stub**: `permanentRedirect` it to `rewound/[year]` (Task 3).

## Review Focus

- **User with no / too-little ListenBrainz data for the year** → `getRewound` returns `null`; the page `notFound()`s with a friendly "no Rewound yet for <year>" and the images fall through to the generic card. (Task 1, Task 3, Task 4.)
- **Future / malformed `year` param** (e.g. `/rewound/2099`, `/rewound/abc`) → validated to a supported year set; bad input `notFound()`s rather than fetching garbage. (Task 3.)
- **ListenBrainz down or slow** mid-render → fail open: cached/stale data or the friendly empty state, never a hung render or a 500 (the MB/LB-outage lesson). (Task 1, Task 6.)
- **Artist with no genre in the cache** → the fingerprint wedge falls back to a neutral palette color and an "other" legend bucket, never an uncolored/blank wedge. (Task 2.)
- **A name/title with emoji or RTL/长 characters** in the share image → truncates within the card bounds instead of overflowing the `ImageResponse` canvas. (Task 4.)

---

### Task 1: Rewound data assembler

**Files:**
- Create: `lib/rewound.ts`
- Test: `lib/rewound.test.ts`

**Interfaces:**
- Consumes: `getYearInMusic(name, year)` from `lib/clients/listenbrainz.ts`; `getListenerArchetype(...)` from `lib/listener-archetypes.ts`; `getRewoundFingerprint(name, year)` from Task 2.
- Produces: `getRewound(name: string, year: number): Promise<RewoundData | null>` and the exported `RewoundData` type: `{ name; year; totalListens; topArtists: {name; mbid; plays}[] (≤5); topSongs: {title; artist; mbid; plays}[] (≤5); topAlbums: {title; artist; mbid; plays}[] (≤5); songOfYear; topGenres: string[]; archetype: {label; blurb}; fingerprint: FingerprintSegment[] }`. Returns `null` when YIM data is absent or `totalListens` is 0.

- [ ] **Step 1: Write the failing test** — `lib/rewound.test.ts`: with a mocked `getYearInMusic` returning a fixture, `getRewound("rob", 2026)` resolves to a `RewoundData` whose `topSongs[0]` carries both `title` and non-empty `artist`, `topArtists.length <= 5`, and `fingerprint.length > 0`; with a mocked empty payload it resolves to `null`.
- [ ] **Step 2: Run** `node --test lib/rewound.test.ts` — Expected: FAIL (module/function missing).
- [ ] **Step 3: Implement `getRewound`** in `lib/rewound.ts` — map `YearInMusicData` fields into `RewoundData`, slice lists to 5, derive `songOfYear` from `top_recordings[0]`, pull `topGenres` from `top_genres`, call the archetype + Task-2 fingerprint helpers. Mark `import "server-only"`. Return `null` on missing data. (Every list item must include its artist name — the spec's "worthless without artist" rule.)
- [ ] **Step 4: Run** `node --test lib/rewound.test.ts` — Expected: PASS.
- [ ] **Step 5: Commit** — `feat(rewound): data assembler composing YIM + archetype + fingerprint`.

### Task 2: This-year, genre-colored fingerprint

**Files:**
- Modify: `lib/listener-fingerprint.ts` (add a range param + genre coloring path) OR create `lib/rewound-fingerprint.ts` wrapping it.
- Test: `lib/rewound-fingerprint.test.ts`

**Interfaces:**
- Consumes: `getUserTopArtists(name, range, count)`; `getArtistTopGenres` / `getArtistGenreCachedSet` from `lib/artist-genre-cache.ts`.
- Produces: `getRewoundFingerprint(name: string, year: number): Promise<FingerprintSegment[]>` and `FingerprintSegment = { artist: string; plays: number; genre: string; color: string; radius: number }` (≤24 segments), plus `GENRE_COLORS: Record<string,string>` with an `other` fallback. Consumed by Task 1 and the fingerprint slide (Task 3).

- [ ] **Step 1: Write the failing test** — given a stub of top-24 `this_year` artists and a genre map, `getRewoundFingerprint` returns ≤24 segments where each segment's `color === GENRE_COLORS[segment.genre]`, an artist with no genre gets `genre: "other"` and the `other` color, and `radius` is monotonic with `plays`.
- [ ] **Step 2: Run** `node --test lib/rewound-fingerprint.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** — fetch `getUserTopArtists(name, "this_year", 24)`, resolve each artist's primary genre via the artist-genre cache (fail-open to `"other"`), map genre→color from `GENRE_COLORS`, compute `radius` from √(plays) normalized. Keep the 24h `unstable_cache` wrapper keyed by `(name, "this_year", year)`.
- [ ] **Step 4: Run** `node --test lib/rewound-fingerprint.test.ts` — Expected: PASS.
- [ ] **Step 5: Commit** — `feat(rewound): this-year fingerprint colored by genre`.

### Task 3: Rewound story route + client component

**Files:**
- Create: `app/(app)/user/[name]/rewound/[year]/page.tsx` (server component)
- Create: `components/achordion/rewound/rewound-story.tsx` (`"use client"`) and slide subcomponents under `components/achordion/rewound/`
- Modify: `app/(app)/user/[name]/year-in-music/[year]/page.tsx` → `permanentRedirect` to `rewound/[year]` (retire the stub)
- Test: `tests/e2e/rewound.spec.ts`

**Interfaces:**
- Consumes: `getRewound` (Task 1), `FingerprintSegment` (Task 2). `RewoundData` drives the slides.
- Produces: the route `/user/<name>/rewound/<year>`.

- [ ] **Step 1: Write the failing e2e test** — `tests/e2e/rewound.spec.ts`: `/user/<STABLE_LB_USER>/rewound/2026` returns 200, the body contains the Achordion brand + the word "Rewound", renders the slide track and the final share card with the "Made by Achordion with ListenBrainz data" line; `/user/<user>/rewound/abc` and a far-future year `notFound()` (404). Tolerate a confirmed LB outage by skipping (mirror `catalog.spec.ts`).
- [ ] **Step 2: Run** `npm run e2e -- rewound` — Expected: FAIL (route 404).
- [ ] **Step 3: Implement the page** — `page.tsx`: await `params`, validate `year` against a supported set (reuse the `availableYears()` idea), `getRewound(name, year)` → `notFound()` if `null`, else render `<RewoundStory data={...} />`; add `generateMetadata` (Task 5 wires OG). Build `<RewoundStory>` + slide components from the **prototype** (`docs/.../specs` link) as the visual spec: scroll-snap full-bleed slides, story progress bars, tap zones, arrow keys, the 10 slides (intro · listens · #1 artist · top 5 artists · song of year · top songs · top albums · listener type · fingerprint · share card). Song/album rows include the artist name. Redirect the old stub.
- [ ] **Step 4: Run** `npm run e2e -- rewound` — Expected: PASS.
- [ ] **Step 5: Commit** — `feat(rewound): per-user story route and swipeable slides`.

### Task 4: Branded share images (OG + downloadable card)

**Files:**
- Create: `app/(app)/user/[name]/rewound/[year]/opengraph-image.tsx` (1200×630)
- Create: `app/(app)/user/[name]/rewound/[year]/card/route.tsx` (1080×1920 PNG via `ImageResponse`)
- Test: `tests/e2e/rewound.spec.ts` (extend)

**Interfaces:**
- Consumes: a lightweight summary from `getRewound` (top artist/song/album/listens/type/genres). Reuse the song/album-with-artist values.

- [ ] **Step 1: Write the failing test** — extend the e2e: `GET /user/<user>/rewound/2026/opengraph-image` and `…/card` each return `content-type: image/*` and non-trivial bytes.
- [ ] **Step 2: Run** `npm run e2e -- rewound` — Expected: FAIL.
- [ ] **Step 3: Implement both** — render the branded summary card (wordmark, top artist / top song+artist / top album+artist / listens / listener type / genres, `/user/<name>`, and the fixed attribution line) per the prototype's share card. Inline styles only; truncate long strings; **try/catch → generic Achordion card** on any data miss; no `server-only` imports. The `card` route sets `Content-Disposition: inline` and a cacheable `Cache-Control`.
- [ ] **Step 4: Run** `npm run e2e -- rewound` — Expected: PASS.
- [ ] **Step 5: Commit** — `feat(rewound): dynamic OG + downloadable share card`.

### Task 5: Finale actions, entry points, metadata

**Files:**
- Modify: `components/achordion/rewound/rewound-story.tsx` (share-card slide actions)
- Modify: `app/(app)/user/[name]/rewound/[year]/page.tsx` (`generateMetadata`)
- Modify: a profile/stats surface (e.g. `app/(app)/user/[name]/stats/page.tsx` or the user header) to link into Rewound
- Test: `tests/e2e/rewound.spec.ts` (extend)

**Interfaces:**
- Consumes: the `card` route (Task 4) for the Download action; `RewoundData` for the copy-link URL.

- [ ] **Step 1: Write the failing test** — e2e: the Rewound page's `<head>` has `og:image` pointing at the route's opengraph-image and `og:title`/`twitter:card`; the profile/stats page exposes a visible "Rewound" link to `/user/<name>/rewound/<latest-year>`.
- [ ] **Step 2: Run** `npm run e2e -- rewound` — Expected: FAIL.
- [ ] **Step 3: Implement** — share-card slide: "Copy link" (`navigator.clipboard`, with a visible fallback), "Download card" (links to the `card` route), "Watch again". `generateMetadata` returns per-page `openGraph`/`twitter` (type `music.playlist`/`profile`) so unfurls use the OG image (avoids the root-layout OG leak noted in AGENTS.md). Add the entry link.
- [ ] **Step 4: Run** `npm run e2e -- rewound` — Expected: PASS.
- [ ] **Step 5: Commit** — `feat(rewound): share actions, entry point, OG metadata`.

### Task 6: Caching, resilience, mobile pass

**Files:**
- Modify: `next.config.ts` (add the rewound route + images to `PUBLIC_ENTITY_CACHE` coverage)
- Modify: `components/achordion/rewound/*` (mobile + reduced-motion)
- Test: `tests/e2e/rewound.spec.ts` (final assertions)

- [ ] **Step 1: Write the failing test** — e2e: the rewound route responds with a `CDN-Cache-Control` `s-maxage` header; the page has no horizontal overflow at 390px; `prefers-reduced-motion` disables the auto-advance/scroll animation.
- [ ] **Step 2: Run** `npm run e2e -- rewound` — Expected: FAIL.
- [ ] **Step 3: Implement** — add the `/user/:name/rewound/:year` path (and image paths) to the `PUBLIC_ENTITY_CACHE` headers; confirm `getRewound`/fingerprint fail open (empty state, never throw) under a simulated LB error; mobile gutters/stacking + `prefers-reduced-motion` on the story; verify touch tap zones.
- [ ] **Step 4: Run** `npm run e2e -- rewound && npx --no-install tsc --noEmit` — Expected: PASS + clean.
- [ ] **Step 5: Commit** — `feat(rewound): caching, fail-open, mobile pass`.

---

## Self-review notes

- **Spec coverage:** story slides (T3), share image + attribution + link-back (T4/T5), fingerprint-by-genre this-year (T2), any-public-user + stub replacement (T3), listens/top artists/songs/albums/genres/type (T1). Open spec questions (route singular/plural, downloadable-in-v1, stub retire-vs-keep) are surfaced to the user below, not silently decided.
- **Review Focus** inputs each have an owning task's test (empty data T1/T3, bad year T3, LB-down T6, genre-less artist T2, overflowing name T4).
- **Proportion:** data decisions and fixed copy/dimensions are pinned; component bodies are left to the builder against the prototype.

import type { NextConfig } from "next";

/**
 * Full Content-Security-Policy allowlist (`#4`).
 *
 * Now in **enforcing mode** after a clean report-only walk against
 * production turned up zero violations across the major surfaces
 * (`/`, `/about`, `/faq`, `/donate`, `/apps`, `/explore`, `/charts`
 * + sub-tabs, `/radio`, `/search`, `/login`, `/user/{name}`,
 * `/artist/{mbid}`, `/release-group/{mbid}`, `/recording/{mbid}`).
 * The earlier intermediate state shipped a separate
 * `Content-Security-Policy-Report-Only` header alongside a narrow
 * enforcing `frame-ancestors 'self'`; with the directive set proven
 * safe, both have collapsed into one enforcing header below.
 *
 * Allowlist contents are inventoried from the codebase: every
 * external host the app intentionally talks to lives below. When
 * adding a new third-party API / image source / favicon CDN, extend
 * the right directive here too — otherwise the request gets blocked
 * outright now (no more "report-only" safety net).
 *
 * If a regression ever needs a quick rollback, comment out the
 * directives below and replace with `frame-ancestors 'self'` to
 * revert to the pre-#4 posture.
 */
const CSP = [
  "default-src 'self'",
  // 'unsafe-inline' covers Next 16 inline boot scripts; 'unsafe-eval'
  // covers Turbopack/webpack dev runtimes (no-op effect in prod since
  // bundled output doesn't eval). Vercel telemetry script lives at
  // va.vercel-scripts.com.
  // `https://vercel.live` is the Vercel Toolbar feedback widget
  // (`/_next-live/feedback/feedback.js`). Only injected for
  // logged-in Vercel team members viewing the Production deploy;
  // without it the toolbar's comment / feedback button silently
  // CSP-blocks. No user-facing functionality lost without it.
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://va.vercel-scripts.com https://vercel.live",
  // Tailwind v4 + Radix style props inject runtime inline styles.
  "style-src 'self' 'unsafe-inline'",
  // Fonts: Geist comes via next/font (served from /_next/static, so
  // covered by 'self'); data: covers any inlined fallback metrics.
  "font-src 'self' data:",
  // Image hosts the app actually fetches from. Mirrors next.config
  // remotePatterns + favicons (Google s2 / *.gstatic.com fallback)
  // + Wikidata photos (upload.wikimedia.org) + Wikipedia images
  // (commons.wikimedia.org — image and JSON paths share host;
  // thumb.wikimedia.org — Wikimedia's dedicated thumbnail host, which
  // many /wikipedia/commons/thumb/... URLs now resolve to) +
  // DiceBear avatars + streaming cover art (Apple *.mzstatic.com —
  // is1-5-ssl; Deezer *.dzcdn.net — both surfaced by the Critical
  // Darlings iTunes→Deezer artwork lookup, plus Apple on
  // /charts/apple-music) + Spinbin station logos.
  // data: + blob: cover dynamic SVG / canvas-derived URLs.
  "img-src 'self' data: blob: https://archive.org https://*.archive.org https://coverartarchive.org https://musicbrainz.org https://gravatar.com https://api.dicebear.com https://upload.wikimedia.org https://commons.wikimedia.org https://thumb.wikimedia.org https://www.google.com https://*.gstatic.com https://*.mzstatic.com https://*.dzcdn.net https://jherskowitz.github.io https://assets.fanart.tv https://cdn.bsky.app",
  // Same-origin XHR / fetch / WS plus every external API the
  // server-side code reaches through the browser at any point. The
  // bulk are server-only (LB, MB, Wikidata, Odesli, RSS feeds, Earshot)
  // and don't strictly need to be allowlisted here — but the LB Radio
  // Mode-C-inline `refill` URL is hit FROM Parachord, and DiceBear
  // avatars + s2 favicons are loaded by the browser. Keep the list
  // permissive on the API hosts so a future client-side fetch doesn't
  // get blocked.
  //
  // `ws://127.0.0.1:9876` is Parachord-desktop's localhost presence
  // listener; `useParachordPresence` opens the WS to detect whether
  // the app is running. Browsers treat 127.0.0.1 as a "potentially
  // trustworthy origin" so the mixed-content (https → ws) rule
  // doesn't apply, but CSP is separate — explicit allowance needed.
  "connect-src 'self' ws://127.0.0.1:9876 https://api.listenbrainz.org https://labs.api.listenbrainz.org https://listenbrainz.org https://musicbrainz.org https://api.musicbrainz.org https://www.wikidata.org https://en.wikipedia.org https://commons.wikimedia.org https://upload.wikimedia.org https://api.dicebear.com https://api.song.link https://archive.org https://*.archive.org https://coverartarchive.org https://rss.applemarketingtools.com https://www.earshot-online.com https://jherskowitz.github.io https://va.vercel-scripts.com https://vitals.vercel-insights.com https://webservice.fanart.tv https://vercel.live wss://ws-us3.pusher.com",
  // Iframe whitelist — empty for now since we don't embed anything,
  // but keeping `frame-src 'none'` would block any future LB review
  // embed without warning. Allow same-origin only.
  // `https://vercel.live` is the Vercel Toolbar feedback widget,
  // which loads its UI inside an iframe from vercel.live. Without
  // it the script (already allowlisted in script-src above) loads
  // but can't render its panel. Same rationale as the script-src
  // entry — team-member-only, cosmetic if absent.
  "frame-src 'self' https://vercel.live",
  "frame-ancestors 'self'",
  // No <object>/<embed>/<applet>; closes a small XSS surface.
  "object-src 'none'",
  // Pin form posts to same origin (pairs with the existing referrer
  // policy and base-uri).
  "base-uri 'self'",
  "form-action 'self'",
  // Browsers retry http subresources over https when this is set —
  // safety net for any URL that might have slipped through with a
  // bare http scheme. Vercel terminates TLS for every request anyway.
  "upgrade-insecure-requests",
].join("; ");

const SECURITY_HEADERS = [
  // Enforcing CSP — full directive set documented above. CSP
  // `frame-ancestors 'self'` (already inside the policy) supersedes
  // X-Frame-Options for clickjacking defense, but XFO stays for
  // older embedded webviews.
  { key: "Content-Security-Policy", value: CSP },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  // Disable MIME-type sniffing so a CSS / image response can't be
  // re-interpreted as JS by a permissive browser.
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Strip the path/query from referrers leaving the site, but keep
  // the origin so MetaBrainz / favicon CDNs still get traffic
  // attribution. Strictest policy that doesn't break analytics.
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Lock off browser features Achordion has no business asking for.
  // Anything not in the list is allowed by default; anything listed
  // with `=()` is blocked outright.
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
  // 2-year HSTS with subdomains + preload-eligible. Vercel terminates
  // TLS so this is safe to advertise; the preload flag lets us submit
  // to hstspreload.org once we're sure we'll never serve the apex
  // over plain HTTP again.
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
];

/**
 * Cache-Control for static assets that don't change without a deploy.
 *
 * Vercel's default Cache-Control on responses that don't set their
 * own is `public, max-age=0, must-revalidate` — which forces the
 * browser to re-validate every static image / SVG / favicon on every
 * page load. Lots of needless conditional GETs, slower reloads, and
 * a steady stream of `<img>` re-downloads when the ETag changes.
 *
 * `immutable` is safe for files whose URL contains a content hash
 * (Next bundles, optimized images via `/_next/image` with width+
 * quality params encoded in the URL). For top-level public assets
 * the URL is stable but the file CAN change between deploys, so we
 * use a 1-day max-age + must-revalidate (browser revalidates with
 * an If-None-Match every 24h, gets a fast 304 if unchanged).
 */
const STATIC_ASSET_CACHE = {
  key: "Cache-Control",
  value: "public, max-age=86400, must-revalidate",
};

/**
 * Edge-cache directives for public entity-detail routes (artist,
 * release-group, release, recording, tag) and charts/static pages.
 * Same content for everyone — no per-user state in the rendered
 * HTML — so the edge can serve a single cached response to every
 * visitor for 1 hour, then refresh in the background while still
 * serving stale for up to 24h.
 *
 * **Why `CDN-Cache-Control` instead of plain `Cache-Control`**:
 * Next.js overrides plain `Cache-Control` to `private, no-cache,
 * no-store` for any route it considers dynamically rendered (which
 * includes anything reading `searchParams`, cookies, or headers
 * server-side — `/artist/[mbid]` reads `?type=` to filter the
 * discography, so it's dynamic by Next's reckoning). Setting
 * `Cache-Control` via headers() doesn't survive that override.
 *
 * `CDN-Cache-Control` is the standard CDN-only header that Next
 * does NOT touch. Vercel's edge respects it for the cache decision
 * regardless of what `Cache-Control` says. So:
 *
 *   - Browser sees: whatever Next sets (private, no-cache for
 *     dynamic routes; means back/forward gets a fresh edge fetch).
 *   - Vercel edge sees: `public, s-maxage=3600, ...` — caches the
 *     SSR'd HTML for 1h, serves it to every other visitor in that
 *     window without re-rendering.
 *
 * Critical assumption: site-header auth state is now resolved
 * client-side via `useSession()` (see components/layout/site-header
 * .tsx), which means the SSR output is identical for every visitor
 * — no avatar, no "My Feed" / "My Profile" tabs. Logged-in users
 * get those slots filled in post-hydration via the shared session
 * cookie. If you ever add server-rendered auth-dependent content
 * to one of these routes, REMOVE its entry from this list before
 * shipping.
 */
const PUBLIC_ENTITY_CACHE = {
  key: "CDN-Cache-Control",
  // s-maxage=6h: entity metadata (album/artist/recording titles,
  // credits, tracklists) changes on the order of days, so re-rendering
  // — and re-hitting the 1-req/sec MB API — hourly was wasted work.
  // 6h fresh + 24h stale-while-revalidate means the edge serves an
  // instant cached page to ~6h of visitors per entity and refreshes in
  // the background, cutting both origin renders and MB call volume ~6×.
  // Per-user / fast-moving data already lives in client islands
  // (listener stats, reviews) or live API routes, so it isn't affected
  // by the longer page TTL. The one thing baked into the cached HTML
  // that can lag is the tag-chip set (a tag vote shows on the shared
  // page up to 6h later) — acceptable; votes still write live via the
  // API and the voter's own client updates optimistically. Charts +
  // static pages share this and tolerate 6h fine (charts rotate daily;
  // swr keeps them warm).
  value: "public, s-maxage=21600, stale-while-revalidate=86400",
};

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        // Security headers on every path EXCEPT /embed/*. The
        // global SECURITY_HEADERS set has frame-ancestors 'self' /
        // X-Frame-Options SAMEORIGIN, which would block third-party
        // sites from iframing us — exactly what /embed/<entity>
        // routes are designed to allow. The /embed override below
        // re-enables embedding with a relaxed CSP.
        source: "/((?!embed).*)",
        headers: SECURITY_HEADERS,
      },
      {
        // Embed routes — strip frame-ancestors restriction so any
        // origin can iframe the widget. Other security headers
        // (referrer policy, MIME sniffing, HSTS) still apply.
        // X-Frame-Options is omitted entirely because it can't
        // express "allow any" — modern browsers treat its absence
        // + frame-ancestors * as universal allow.
        source: "/embed/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: CSP.replace(
              "frame-ancestors 'self'",
              "frame-ancestors *",
            ),
          },
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
        ],
      },
      // NOTE: We intentionally do NOT set Cache-Control on
      // `/_next/static/:path*` or `/_next/image`. Vercel already
      // serves both with `public, max-age=31536000, immutable` by
      // default (Next-fingerprinted bundles + the image optimizer's
      // URL-embedded params + quality make a 1-year immutable cache
      // safe), and a custom override here triggers the deploy-time
      // warning "Custom Cache-Control headers detected for the
      // following routes: /_next/static/:path*, /_next/image". For
      // local `next start` runs without Vercel's edge in front, the
      // browser still gets sane caching from Next's own defaults.
      {
        // Top-level public PNG / JPEG / SVG / favicon / OG image.
        // Filenames are stable across deploys but content can
        // change, so 1-day max-age with revalidation gives fast
        // reloads (cache hit) plus a same-day pickup of any update.
        source: "/:file(.*\\.(?:png|jpg|jpeg|webp|svg|ico|gif|avif))",
        headers: [STATIC_ASSET_CACHE],
      },
      // Public entity-detail routes. Each renders the same HTML for
      // every visitor (auth state lives client-side), so the edge
      // can share a single cached response across all visitors. See
      // PUBLIC_ENTITY_CACHE above for the trade-offs.
      {
        source: "/artist/:mbid",
        headers: [PUBLIC_ENTITY_CACHE],
      },
      {
        // /release-group/:mbid stays edge-cacheable because the auth-
        // dependent Reviews section is rendered as a CLIENT ISLAND
        // (`<AlbumReviewsClient>` → `/api/release-group/:mbid/reviews`).
        // The page HTML itself is identical across visitors; per-user
        // review content streams in post-hydration from a `private,
        // no-store` API route. See `app/api/release-group/[mbid]/reviews/`
        // and `components/achordion/album-reviews-client.tsx` for the
        // pattern; replicate when adding any other auth-gated section
        // to a CDN-cached route.
        source: "/release-group/:mbid",
        headers: [PUBLIC_ENTITY_CACHE],
      },
      {
        source: "/release/:mbid",
        headers: [PUBLIC_ENTITY_CACHE],
      },
      {
        source: "/release/:mbid/:rest*",
        headers: [PUBLIC_ENTITY_CACHE],
      },
      {
        source: "/recording/:mbid",
        headers: [PUBLIC_ENTITY_CACHE],
      },
      // Rewound: viewer-agnostic (public ListenBrainz data only; the entry
      // link lives on the per-user profile page, which stays uncached), so
      // it's safe to edge-cache per (name, year). Subpaths cover the card
      // and opengraph-image. Deliberately NOT a broad /user/:name rule.
      {
        source: "/user/:name/rewound/:year",
        headers: [PUBLIC_ENTITY_CACHE],
      },
      {
        source: "/user/:name/rewound/:year/:rest*",
        headers: [PUBLIC_ENTITY_CACHE],
      },
      {
        source: "/tag/:name",
        headers: [PUBLIC_ENTITY_CACHE],
      },
      // Charts pages are also public + identical for everyone.
      {
        source: "/charts",
        headers: [PUBLIC_ENTITY_CACHE],
      },
      {
        source: "/charts/:rest*",
        headers: [PUBLIC_ENTITY_CACHE],
      },
      // Static content pages (about, faq, donate, login).
      {
        source: "/about",
        headers: [PUBLIC_ENTITY_CACHE],
      },
      {
        source: "/faq",
        headers: [PUBLIC_ENTITY_CACHE],
      },
      {
        source: "/donate",
        headers: [PUBLIC_ENTITY_CACHE],
      },
      {
        source: "/apps",
        headers: [PUBLIC_ENTITY_CACHE],
      },
      {
        source: "/login",
        headers: [PUBLIC_ENTITY_CACHE],
      },
      {
        source: "/changelog",
        headers: [PUBLIC_ENTITY_CACHE],
      },
      {
        source: "/explore/critical-darlings",
        headers: [PUBLIC_ENTITY_CACHE],
      },
    ];
  },
  images: {
    // Default 60s is too short for our use — MB / Wikipedia / CAA
    // images don't churn on the timescale of a user reload, and
    // the Next image optimizer caches by URL anyway. 30 days
    // matches what cache-busting platforms like CAA expect.
    minimumCacheTTL: 60 * 60 * 24 * 30,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "coverartarchive.org",
      },
      {
        protocol: "https",
        hostname: "archive.org",
      },
      {
        protocol: "https",
        hostname: "ia.media-imager.archive.org",
      },
      {
        protocol: "https",
        hostname: "musicbrainz.org",
      },
      {
        protocol: "https",
        hostname: "gravatar.com",
      },
    ],
  },
};

export default nextConfig;

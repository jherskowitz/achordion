import { test, expect, type Page } from "@playwright/test";
import { STABLE_LB_USER, visit } from "./_helpers";
import { featuredRewoundYear } from "../../lib/rewound-years";

/**
 * Rewound story smoke. The per-user recap at
 * `/user/<name>/rewound/<year>` is driven by ListenBrainz data, so
 * the happy-path test targets the featured year (computed, never
 * hardcoded) for a stable LB user.
 *
 * Year validation lives entirely on the server: a non-numeric or
 * out-of-range year `notFound()`s before any upstream call, so those
 * two cases are deterministic and don't depend on LB at all. Because
 * the route streams (it inherits `/user/[name]/loading.tsx`), the 404
 * UI is rendered in-stream with a 200 shell status rather than a hard
 * HTTP 404 — the same streaming quirk the catalog release→release-group
 * redirect relies on — so we assert the rendered not-found page and the
 * absence of any story slide, not the status code.
 */

/** In January the current year has too few listens to test against. */
function latestValidRewoundYear(): number {
  return featuredRewoundYear();
}

/** Read a meta tag's content regardless of attribute order. */
function metaContent(html: string, key: string): string | null {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    if (!new RegExp(`(?:property|name)="${key}"`, "i").test(tag)) continue;
    const c = tag.match(/content="([^"]*)"/i);
    if (c) return c[1].replace(/&amp;/g, "&");
  }
  return null;
}

/** Assert a path renders Next's not-found UI and no Rewound story. */
async function expectNotFoundPage(page: Page, path: string): Promise<void> {
  const { response, ownOriginFailures } = await visit(page, path);
  expect(response, `no response for ${path}`).not.toBeNull();
  await expect(page.locator("body")).toContainText(
    /This page could not be found|404/i,
  );
  await expect(
    page.locator("[data-rewound-slide]"),
    `${path} unexpectedly rendered a Rewound story`,
  ).toHaveCount(0);
  expect(
    ownOriginFailures,
    `${path} had same-origin failures:\n  ${ownOriginFailures.join("\n  ")}`,
  ).toEqual([]);
}

test("rewound: valid year renders the story + share card", async ({ page }) => {
  const year = latestValidRewoundYear();
  const path = `/user/${STABLE_LB_USER}/rewound/${year}`;
  const { response, ownOriginFailures } = await visit(page, path);
  expect(response, `no response for ${path}`).not.toBeNull();
  const status = response!.status();

  // A valid-year page 404s only when `getRewound` returns null — i.e.
  // ListenBrainz has no recap for this user/year, or LB was briefly
  // unavailable during the render. Either way that's upstream weather,
  // not a route regression, so we skip rather than red the suite (same
  // tolerance catalog.spec.ts extends to MB/LB outages).
  test.skip(
    status === 404,
    `No Rewound for ${STABLE_LB_USER}/${year} — ListenBrainz unavailable or no recap this run`,
  );

  expect(status, `${path} returned ${status}`).toBe(200);
  const body = page.locator("body");
  // The Achordion brand + the feature name "Rewound".
  await expect(body).toContainText(/Achordion/i);
  await expect(body).toContainText(/Rewound/i);
  // The final share card's fixed attribution line (brand names spelled
  // out in full — never abbreviated).
  await expect(body).toContainText("Made by Achordion with ListenBrainz data");
  // The swipeable slide track renders all ten slides.
  await expect(page.locator('[data-rewound-slide]')).toHaveCount(10);
  expect(
    ownOriginFailures,
    `${path} had same-origin failures:\n  ${ownOriginFailures.join("\n  ")}`,
  ).toEqual([]);
});

test("rewound: slide links win the tap hit-test (not shadowed by tap-to-advance)", async ({
  page,
}) => {
  const year = latestValidRewoundYear();
  const path = `/user/${STABLE_LB_USER}/rewound/${year}`;
  const res = await page.goto(path, { waitUntil: "domcontentloaded" });
  test.skip(
    (res?.status() ?? 0) === 404,
    `No Rewound for ${STABLE_LB_USER}/${year} — ListenBrainz unavailable or no recap this run`,
  );
  // The intro slide's username sits in the left portion of the slide —
  // exactly where the old left tap zone used to intercept pointer
  // events (regression: entity links were untappable on touch). Clicking
  // it must follow the link, not advance the story. Playwright's
  // actionability check would throw "intercepts pointer events" if an
  // overlay still shadowed it.
  const introLink = page.locator(
    `[data-rewound-slide="intro"] a[href="/user/${STABLE_LB_USER}"]`,
  );
  await expect(introLink).toBeVisible();
  await introLink.click();
  await expect(page).toHaveURL(
    new RegExp(`/user/${STABLE_LB_USER}(?:$|[?#/])`),
  );
});

test("rewound: a non-numeric year is not found", async ({ page }) => {
  await expectNotFoundPage(page, `/user/${STABLE_LB_USER}/rewound/abc`);
});

test("rewound: a past year is not found", async ({ page }) => {
  await expectNotFoundPage(page, `/user/${STABLE_LB_USER}/rewound/1999`);
});

test("rewound: a far-future year is not found", async ({ page }) => {
  // Current year + 50 is never the current year, so it's always
  // outside the supported set regardless of when this runs.
  const futureYear = new Date().getFullYear() + 50;
  await expectNotFoundPage(page, `/user/${STABLE_LB_USER}/rewound/${futureYear}`);
});

test("rewound: opengraph image (discovered via og:image) returns a PNG", async ({
  request,
}) => {
  const year = latestValidRewoundYear();
  const page = await request.get(`/user/${STABLE_LB_USER}/rewound/${year}`);
  test.skip(page.status() === 404, "No Rewound this run — upstream unavailable");
  // Next appends a content hash to dynamic opengraph-image routes, so
  // read the real URL out of the page's og:image meta.
  const html = await page.text();
  const m = metaContent(html, "og:image");
  expect(m, "page has no og:image meta").not.toBeNull();
  const url = new URL(m!);
  expect(url.pathname).toContain("/rewound/");
  const res = await request.get(url.pathname);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toMatch(/^image\//);
  expect((await res.body()).length).toBeGreaterThan(2000);
});

test("rewound: story card returns a PNG", async ({ request }) => {
  const year = latestValidRewoundYear();
  const res = await request.get(`/user/${STABLE_LB_USER}/rewound/${year}/card`);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toMatch(/^image\//);
  expect((await res.body()).length).toBeGreaterThan(2000);
});

test("rewound: page head carries og:image, og:title, twitter:card", async ({
  request,
}) => {
  const year = latestValidRewoundYear();
  const res = await request.get(`/user/${STABLE_LB_USER}/rewound/${year}`);
  test.skip(res.status() === 404, "No Rewound this run — upstream unavailable");
  const html = await res.text();
  expect(metaContent(html, "og:image")).toContain("/rewound/");
  expect(metaContent(html, "og:title")).toContain("Rewound");
  expect(metaContent(html, "twitter:card")).toBe("summary_large_image");
});

test("rewound: user profile links to the Year in Music tab", async ({
  page,
}) => {
  await visit(page, `/user/${STABLE_LB_USER}`);
  const link = page.locator(`a[href="/user/${STABLE_LB_USER}/year-in-music"]`);
  await expect(link.first()).toBeVisible();
});

test("rewound: the Year in Music tab embeds the story and shares the standalone page", async ({
  page,
}) => {
  const year = latestValidRewoundYear();
  await visit(page, `/user/${STABLE_LB_USER}/year-in-music`);
  // The year picker renders with or without story data.
  await expect(
    page.locator(`a[href="/user/${STABLE_LB_USER}/year-in-music/${year}"]`),
  ).toBeVisible();
  const slides = page.locator("[data-rewound-slide]");
  test.skip(
    (await slides.count()) === 0,
    "No Rewound this run — upstream unavailable",
  );
  await expect(slides).toHaveCount(10);
  // The share card sits off-screen on the last slide, so assert the link
  // exists rather than that it's visible.
  await expect(
    page.locator(
      `[data-rewound-slide="share"] a[href="/user/${STABLE_LB_USER}/rewound/${year}"]`,
    ),
  ).toHaveCount(1);
});

test("rewound: page and card carry an edge CDN-Cache-Control (s-maxage)", async ({
  request,
}) => {
  const year = latestValidRewoundYear();
  const base = `/user/${STABLE_LB_USER}/rewound/${year}`;
  const res = await request.get(base);
  test.skip(res.status() === 404 && !res.headers()["cdn-cache-control"], "No Rewound this run — upstream unavailable");
  expect(res.headers()["cdn-cache-control"] ?? "").toContain("s-maxage");
  const card = await request.get(`${base}/card`);
  expect(card.headers()["cdn-cache-control"] ?? "").toContain("s-maxage");
});

test("rewound: no horizontal overflow at 390px wide", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const year = latestValidRewoundYear();
  const res = await page.goto(`/user/${STABLE_LB_USER}/rewound/${year}`, {
    waitUntil: "domcontentloaded",
  });
  test.skip((res?.status() ?? 0) === 404, "No Rewound this run — upstream unavailable");
  const slides = page.locator("[data-rewound-slide]");
  await expect(slides).toHaveCount(10);
  const pageOverflow = await page.evaluate(() => {
    const el = document.scrollingElement!;
    return el.scrollWidth - el.clientWidth;
  });
  expect(pageOverflow, "page scrolls horizontally").toBeLessThanOrEqual(0);
  // No slide may overflow its own width either (vertical scroll is fine).
  const slideOverflow = await slides.evaluateAll((els) =>
    els.map((e) => ({
      k: e.getAttribute("data-rewound-slide"),
      d: e.scrollWidth - e.clientWidth,
    })).filter((s) => s.d > 0),
  );
  expect(slideOverflow, "slides with horizontal overflow").toEqual([]);
});

test("rewound: reduced motion disables scroll animation and auto-advance", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const year = latestValidRewoundYear();
  const res = await page.goto(`/user/${STABLE_LB_USER}/rewound/${year}`, {
    waitUntil: "domcontentloaded",
  });
  test.skip((res?.status() ?? 0) === 404, "No Rewound this run — upstream unavailable");
  const track = page.locator("[data-rewound-track]");
  await expect(track).toBeVisible();
  expect(await track.evaluate((e) => getComputedStyle(e).scrollBehavior)).toBe("auto");
  // No autoplay: the track must not move on its own.
  await page.waitForTimeout(1500);
  expect(await track.evaluate((e) => e.scrollLeft)).toBe(0);
});

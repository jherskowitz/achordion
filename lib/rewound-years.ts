/**
 * Supported Rewound years — shared by the Rewound and Year in Music
 * routes, the promo banner, and the e2e tests.
 *
 * Rewound covers the current calendar year plus the previous one, so
 * shared links keep working past New Year. ListenBrainz has no stats
 * range that reaches further back.
 *
 * Pure (Date only, no I/O, no server-only) so it is safe to import
 * from both the server route and the test harness.
 */

export function rewoundYears(now: Date = new Date()): number[] {
  const year = now.getFullYear();
  return [year, year - 1];
}

export function isValidRewoundYear(
  year: number,
  now: Date = new Date(),
): boolean {
  return rewoundYears(now).includes(year);
}

/**
 * The year to promote and open by default. Through January that's the
 * year that just ended, since the new one has almost no listens yet.
 */
export function featuredRewoundYear(now: Date = new Date()): number {
  const [current, previous] = rewoundYears(now);
  return now.getMonth() === 0 ? previous : current;
}

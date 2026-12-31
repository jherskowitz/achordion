/**
 * Picks ListenBrainz stats for a specific calendar year.
 *
 * ListenBrainz only offers relative ranges (`this_year` / `year`), and
 * recomputes them on its own schedule: for a while after New Year,
 * `this_year` still describes the year that just ended and `year` the
 * one before it. So never infer the year from the range name; check the
 * dates in the payload.
 *
 * Pure (fetching is injected), so it runs under `node --test`.
 */
import type { StatRange } from "@/lib/types/stat-range";

/** Ranges that may hold `year`, most likely first. */
export function rangesForYear(
  year: number,
  currentYear: number = new Date().getFullYear(),
): StatRange[] {
  if (year === currentYear) return ["this_year"];
  if (year === currentYear - 1) return ["year", "this_year"];
  return [];
}

/** ListenBrainz stat windows start at midnight UTC on January 1. */
export function startsInYear(fromTs: number, year: number): boolean {
  return new Date(fromTs * 1000).getUTCFullYear() === year;
}

/**
 * Listening-activity payloads include the PREVIOUS year too, for
 * comparison. Summing them unfiltered counts two years of listens.
 */
export function bucketsInYear<T extends { from_ts: number }>(
  buckets: T[],
  year: number,
): T[] {
  return buckets.filter((b) => startsInYear(b.from_ts, year));
}

/**
 * Try each candidate range and return the first that covers the year.
 * `fetchRange` resolves to null for "no stats" (HTTP 204); `select`
 * returns null when the payload describes another year.
 *
 * With no match, a failed fetch rethrows. A past year that only turned
 * up other years' data also throws, since the stats may just not be
 * recomputed yet. Otherwise there are no listens: [].
 */
export async function pickYearStats<P, T>(
  year: number,
  fetchRange: (range: StatRange) => Promise<P | null>,
  select: (payload: P) => T[] | null,
  currentYear: number = new Date().getFullYear(),
): Promise<T[]> {
  let error: unknown;
  let failed = false;
  let sawOtherYear = false;
  for (const range of rangesForYear(year, currentYear)) {
    try {
      const payload = await fetchRange(range);
      if (!payload) continue;
      const rows = select(payload);
      if (rows) return rows;
      sawOtherYear = true;
    } catch (err) {
      failed = true;
      error = err;
    }
  }
  if (failed) throw error;
  if (sawOtherYear && year < currentYear) {
    throw new Error(`ListenBrainz stats for ${year} are not available yet`);
  }
  return [];
}

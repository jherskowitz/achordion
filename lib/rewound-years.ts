/**
 * Supported Rewound years — shared by the route validator
 * (`app/(app)/user/[name]/rewound/[year]/page.tsx`) and the e2e test.
 *
 * Mirrors the `availableYears()` logic on the Year-in-Music page
 * (`app/(app)/explore/year-in-music/page.tsx`): first year 2021,
 * counting down from the last COMPLETE calendar year. ListenBrainz
 * only publishes a year's recap after that year has ended, so the
 * current year is never valid — on 2026-12-04 the newest valid year
 * is 2025.
 *
 * Pure (Date only, no I/O, no server-only) so it is safe to import
 * from both the server route and the test harness.
 */

const REWOUND_FIRST_YEAR = 2021;

export function rewoundYears(): number[] {
  const lastComplete = new Date().getFullYear() - 1;
  const years: number[] = [];
  for (let y = lastComplete; y >= REWOUND_FIRST_YEAR; y--) years.push(y);
  return years;
}

export function isValidRewoundYear(year: number): boolean {
  return Number.isInteger(year) && rewoundYears().includes(year);
}

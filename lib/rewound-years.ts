/**
 * Supported Rewound years — shared by the route validator
 * (`app/(app)/user/[name]/rewound/[year]/page.tsx`) and the e2e test.
 *
 * Rewound covers the in-progress CURRENT calendar year, built from
 * live ListenBrainz `this_year` stats (available any time). Past-year
 * recaps are out of scope for v1.
 *
 * Pure (Date only, no I/O, no server-only) so it is safe to import
 * from both the server route and the test harness.
 */

export function rewoundYears(): number[] {
  return [new Date().getFullYear()];
}

export function isValidRewoundYear(year: number): boolean {
  return year === new Date().getFullYear();
}

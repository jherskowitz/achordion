/**
 * Supported years for the Explore → Year in Music page, newest first.
 *
 * Pure (Date only, no I/O, no server-only) so it is safe to import from
 * the server page AND a unit test — mirrors `lib/rewound-years.ts`.
 *
 * The list spans the CURRENT calendar year down to YIM_FIRST_YEAR. The
 * current year is always offered: ListenBrainz hasn't computed its
 * official Year in Music yet (that lands ~Feb of the following year), so
 * the page serves the current year via Achordion's own Rewound recap
 * (live `this_year` stats). Prior years render ListenBrainz's YIM.
 *
 * (Previously this topped out at last year because of a no-op ternary
 * whose branches both returned `getFullYear() - 1`; the current year was
 * never reachable.)
 */

export const YIM_FIRST_YEAR = 2021;

export function yimYears(currentYear: number = new Date().getFullYear()): number[] {
  const years: number[] = [];
  for (let y = currentYear; y >= YIM_FIRST_YEAR; y--) years.push(y);
  return years;
}

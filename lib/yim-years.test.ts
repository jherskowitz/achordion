// Run with: npm run test:unit   (node --test, native TypeScript)
import test from "node:test";
import assert from "node:assert/strict";
import { YIM_FIRST_YEAR, yimYears } from "./yim-years.ts";

test("yimYears spans the current year down to the first year, newest first", () => {
  assert.deepEqual(yimYears(2026), [2026, 2025, 2024, 2023, 2022, 2021]);
});

test("yimYears always includes the current year (the Rewound slot)", () => {
  assert.equal(yimYears(2026)[0], 2026);
  assert.equal(yimYears(2027)[0], 2027);
});

test("yimYears bottoms out at YIM_FIRST_YEAR", () => {
  const years = yimYears(2026);
  assert.equal(years[years.length - 1], YIM_FIRST_YEAR);
  assert.ok(!years.includes(YIM_FIRST_YEAR - 1));
});

test("yimYears returns just the first year when current === first", () => {
  assert.deepEqual(yimYears(YIM_FIRST_YEAR), [YIM_FIRST_YEAR]);
});

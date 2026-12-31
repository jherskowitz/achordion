// Run with: npm run test:unit   (node --test, native TypeScript)
import test from "node:test";
import assert from "node:assert/strict";
import { featuredRewoundYear, isValidRewoundYear } from "./rewound-years.ts";

const dec31 = new Date(2026, 11, 31, 23, 59);
const jan1 = new Date(2027, 0, 1);

test("a year's Rewound stays valid after New Year", () => {
  assert.ok(isValidRewoundYear(2026, dec31));
  assert.ok(isValidRewoundYear(2026, jan1));
  assert.ok(isValidRewoundYear(2027, jan1));
  assert.ok(!isValidRewoundYear(2027, dec31));
  assert.ok(!isValidRewoundYear(2025, jan1));
  assert.ok(!isValidRewoundYear(NaN, jan1));
});

test("the finished year is featured through January", () => {
  assert.equal(featuredRewoundYear(dec31), 2026);
  assert.equal(featuredRewoundYear(jan1), 2026);
  assert.equal(featuredRewoundYear(new Date(2027, 0, 31, 23)), 2026);
  assert.equal(featuredRewoundYear(new Date(2027, 1, 1)), 2027);
});

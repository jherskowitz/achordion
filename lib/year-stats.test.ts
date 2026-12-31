// Run with: npm run test:unit   (node --test, native TypeScript)
import test from "node:test";
import assert from "node:assert/strict";
import { bucketsInYear, pickYearStats, rangesForYear } from "./year-stats.ts";

const jan1 = (y: number) => Date.UTC(y, 0, 1) / 1000;
type Payload = { from: number; rows: string[] };
const select = (year: number) => (p: Payload) => (p.from === year ? p.rows : null);
const source = (data: Record<string, Payload | null | Error>) => async (range: string) => {
  const v = data[range];
  if (v instanceof Error) throw v;
  return v ?? null;
};

test("only the current and previous year have candidate ranges", () => {
  assert.deepEqual(rangesForYear(2027, 2027), ["this_year"]);
  assert.deepEqual(rangesForYear(2026, 2027), ["year", "this_year"]);
  assert.deepEqual(rangesForYear(2025, 2027), []);
});

test("activity buckets from the comparison year are dropped", () => {
  const buckets = [
    { from_ts: jan1(2025), listen_count: 3060 },
    { from_ts: jan1(2026) - 1, listen_count: 5 },
    { from_ts: jan1(2026), listen_count: 1613 },
  ];
  assert.deepEqual(bucketsInYear(buckets, 2026), [buckets[2]]);
});

test("before the New Year recompute, last year is found under this_year", async () => {
  const fetch = source({
    year: { from: 2025, rows: ["old"] },
    this_year: { from: 2026, rows: ["right"] },
  });
  assert.deepEqual(await pickYearStats(2026, fetch, select(2026), 2027), ["right"]);
  // ...and is never shown as the new year.
  assert.deepEqual(await pickYearStats(2027, fetch, select(2027), 2027), []);
});

test("after the recompute, last year is found under year", async () => {
  const fetch = source({
    year: { from: 2026, rows: ["right"] },
    this_year: { from: 2027, rows: ["new"] },
  });
  assert.deepEqual(await pickYearStats(2026, fetch, select(2026), 2027), ["right"]);
});

test("a past year missing mid-recompute throws, not a false empty", async () => {
  const fetch = source({
    year: { from: 2025, rows: ["old"] },
    this_year: { from: 2027, rows: ["new"] },
  });
  await assert.rejects(pickYearStats(2026, fetch, select(2026), 2027));
});

test("no stats at all is empty; an outage throws unless another range matches", async () => {
  assert.deepEqual(await pickYearStats(2026, source({}), select(2026), 2027), []);
  const down = new Error("down");
  await assert.rejects(pickYearStats(2026, source({ year: down }), select(2026), 2027), down);
  assert.deepEqual(
    await pickYearStats(
      2026,
      source({ year: down, this_year: { from: 2026, rows: ["right"] } }),
      select(2026),
      2027,
    ),
    ["right"],
  );
});

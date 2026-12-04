// Run with: npm run test:unit   (node --test, native TypeScript)
import test from "node:test";
import assert from "node:assert/strict";
import { GENRE_BUCKETS, bucketForGenre } from "./genre-buckets.ts";

test("granular genres map into buckets by keyword, not exact match", () => {
  assert.equal(bucketForGenre("indie rock"), "rock");
  assert.equal(bucketForGenre("Classic Rock "), "rock");
  assert.equal(bucketForGenre("hip-hop"), "hip hop");
  assert.equal(bucketForGenre("synthpop"), "electronic");
  assert.equal(bucketForGenre("deep house"), "electronic");
  assert.equal(bucketForGenre("neo-soul"), "r&b");
  assert.equal(bucketForGenre("dream pop"), "pop");
  assert.equal(bucketForGenre("neo-classical"), "other");
  assert.equal(bucketForGenre(undefined), "other");
  assert.equal(bucketForGenre(null), "other");
  assert.equal(bucketForGenre(""), "other");
  assert.equal(bucketForGenre("   "), "other");
});

test("real-genre cases and word-boundary precision", () => {
  assert.equal(bucketForGenre("trip hop"), "hip hop");
  assert.equal(bucketForGenre("alternative rock"), "rock");
  assert.equal(bucketForGenre("art pop"), "pop");
  assert.equal(bucketForGenre("downtempo"), "electronic");
  assert.equal(bucketForGenre("folk rock"), "rock");
  assert.equal(bucketForGenre("pop punk"), "rock");
  assert.equal(bucketForGenre("electropop"), "electronic");
  // Word-boundary false-positive guards: these must NOT match a bucket.
  assert.equal(bucketForGenre("greenhouse"), "other");
  assert.equal(bucketForGenre("electroacoustic"), "other");
});

test("every rule's bucket is a declared GENRE_BUCKET", () => {
  // Spot-check one representative per bucket resolves into the public set.
  const samples = [
    "rock",
    "pop",
    "hip hop",
    "techno",
    "jazz",
    "folk",
    "death metal",
    "soul",
  ];
  for (const s of samples) {
    assert.ok(
      (GENRE_BUCKETS as readonly string[]).includes(bucketForGenre(s)),
      `"${s}" → "${bucketForGenre(s)}" should be a declared bucket`,
    );
  }
});

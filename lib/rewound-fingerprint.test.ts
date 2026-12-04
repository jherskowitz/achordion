// Run with: npm run test:unit   (node --test, native TypeScript)
import test from "node:test";
import assert from "node:assert/strict";
import {
  GENRE_COLORS,
  bucketForGenre,
  buildFingerprintSegments,
  isGenreResolutionComplete,
} from "./rewound-fingerprint-core.ts";

const artists = [
  { artist_name: "A", artist_mbid: "m-a", listen_count: 400 },
  { artist_name: "B", artist_mbid: "m-b", listen_count: 100 },
  { artist_name: "C", artist_mbid: null, listen_count: 25 },
  { artist_name: "D", artist_mbid: "m-d", listen_count: 4 },
];
const genres: Record<string, string> = { "m-a": "Rock", "m-b": "obscure-microgenre" };
const genreOf = (a: { artist_mbid: string | null; artist_name: string }) =>
  genres[a.artist_mbid ?? a.artist_name];

test("colors each segment from GENRE_COLORS by primary genre", () => {
  const segs = buildFingerprintSegments(artists, genreOf);
  assert.equal(segs.length, 4);
  for (const s of segs) assert.equal(s.color, GENRE_COLORS[s.genre]);
  assert.equal(segs[0].genre, "rock");
});

test("missing or unknown genre falls back to other", () => {
  const segs = buildFingerprintSegments(artists, genreOf);
  for (const i of [1, 2, 3]) {
    assert.equal(segs[i].genre, "other");
    assert.equal(segs[i].color, GENRE_COLORS.other);
  }
});

test("a throwing lookup fails open to other", () => {
  const segs = buildFingerprintSegments(artists, () => {
    throw new Error("cache down");
  });
  assert.ok(segs.every((s) => s.genre === "other"));
});

test("radius is monotonic with plays, max is 1, sqrt-compressed", () => {
  const segs = buildFingerprintSegments(artists, genreOf);
  assert.equal(segs[0].radius, 1);
  assert.equal(segs[1].radius, 0.5);
  for (let i = 1; i < segs.length; i++) {
    assert.ok(segs[i].radius < segs[i - 1].radius);
  }
});

test("caps at 24 segments and handles empty input", () => {
  const many = Array.from({ length: 30 }, (_, i) => ({
    artist_name: `x${i}`,
    artist_mbid: null,
    listen_count: 100 - i,
  }));
  assert.equal(buildFingerprintSegments(many, genreOf).length, 24);
  assert.deepEqual(buildFingerprintSegments([], genreOf), []);
});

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
  const segs = buildFingerprintSegments(
    [{ artist_name: "A", artist_mbid: "x", listen_count: 5 }],
    () => "indie rock",
  );
  assert.equal(segs[0].genre, "rock");
  assert.equal(segs[0].color, GENRE_COLORS.rock);
});

test("real-genre cases and word-boundary precision", () => {
  assert.equal(bucketForGenre("trip hop"), "hip hop");
  assert.equal(bucketForGenre("alternative rock"), "rock");
  assert.equal(bucketForGenre("art pop"), "pop");
  assert.equal(bucketForGenre("downtempo"), "electronic");
  assert.equal(bucketForGenre("folk rock"), "rock");
  assert.equal(bucketForGenre("pop punk"), "rock");
  assert.equal(bucketForGenre("electropop"), "electronic");
  assert.equal(bucketForGenre("greenhouse"), "other");
  assert.equal(bucketForGenre("electroacoustic"), "other");
});

test("genre resolution completeness gates caching", () => {
  const arts = [{ artist_mbid: "a" }, { artist_mbid: "b" }, { artist_mbid: null }];
  assert.equal(isGenreResolutionComplete(arts, new Map(), new Set()), false);
  assert.equal(
    isGenreResolutionComplete(arts, new Map([["a", "rock"]]), new Set(["b"])),
    true,
  );
  assert.equal(isGenreResolutionComplete([], new Map(), new Set()), true);
});

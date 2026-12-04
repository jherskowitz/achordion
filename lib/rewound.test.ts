// Run with: npm run test:unit   (node --test, native TypeScript)
import test from "node:test";
import assert from "node:assert/strict";
import { assembleRewound } from "./rewound-core.ts";

const fingerprint = [
  { artist: "A", plays: 10, genre: "rock", color: "#ef4444", radius: 1 },
];
const archetypes = [
  { id: "x", label: "The Explorer", why: "You roam.", tone: "primary" as const },
];
const yim = {
  total_listen_count: 1234,
  top_artists: Array.from({ length: 8 }, (_, i) => ({
    artist_name: `Artist ${i}`,
    artist_mbid: i % 2 ? null : `m${i}`,
    listen_count: 100 - i,
  })),
  top_recordings: [
    { track_name: "No Artist", listen_count: 99 },
    { track_name: "Real Song", artist_name: "Artist 0", recording_mbid: "r1", listen_count: 50 },
    { track_name: "Blank", artist_name: "  ", listen_count: 40 },
  ],
  top_release_groups: [
    { release_group_name: "Album", release_group_mbid: "g1", artist_name: "Artist 0", listen_count: 70 },
  ],
  top_genres: [{ genre: "rock", genre_count: 5, genre_count_percent: 50 }],
};

test("assembles populated data", () => {
  const r = assembleRewound({ name: "rob", year: 2026, yim, archetypes, fingerprint })!;
  assert.ok(r);
  assert.equal(r.topSongs.length, 1);
  assert.equal(r.topSongs[0].title, "Real Song");
  assert.ok(r.topSongs[0].artist.length > 0);
  assert.equal(r.songOfYear?.title, "Real Song");
  assert.ok(r.topArtists.length <= 5);
  assert.equal(r.topArtists.length, 5);
  assert.equal(r.topAlbums[0].artist, "Artist 0");
  assert.deepEqual(r.topGenres, ["rock"]);
  assert.equal(r.archetype.label, "The Explorer");
  assert.equal(r.archetype.blurb, "You roam.");
  assert.ok(r.fingerprint.length > 0);
});

test("falls back when archetypes empty", () => {
  const r = assembleRewound({ name: "rob", year: 2026, yim, archetypes: [], fingerprint })!;
  assert.deepEqual(r.archetype, { label: "Listener", blurb: "" });
});

test("null for absent or zero-listen data", () => {
  assert.equal(assembleRewound({ name: "r", year: 2026, yim: null, archetypes, fingerprint }), null);
  assert.equal(assembleRewound({ name: "r", year: 2026, yim: {}, archetypes, fingerprint }), null);
  assert.equal(
    assembleRewound({ name: "r", year: 2026, yim: { total_listen_count: 0 }, archetypes, fingerprint }),
    null,
  );
});

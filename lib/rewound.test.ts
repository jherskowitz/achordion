// Run with: npm run test:unit   (node --test, native TypeScript)
import test from "node:test";
import assert from "node:assert/strict";
import { assembleRewound, classifyRewound, REWOUND_DEGRADED } from "./rewound-core.ts";

// The fingerprint is now the profile glyph's shape (ListenerFingerprint),
// not a segment array, and is passed through verbatim. topGenres is ALSO a
// passthrough input now (the server wrapper derives it from the fingerprint's
// resolved genres) — the core no longer computes it.
const fingerprint = {
  segments: [
    { height: 1, color: "#ef4444", artistName: "A", artistMbid: "m-a", listenCount: 10 },
    { height: 0.6, color: "#3b82f6", artistName: "B", artistMbid: "m-b", listenCount: 30 },
  ],
  topArtists: [
    { name: "A", listenCount: 10 },
    { name: "B", listenCount: 30 },
  ],
  topGenres: ["rock", "jazz"],
};
const archetypes = [
  { id: "x", label: "The Explorer", why: "You roam.", tone: "primary" as const },
];
const base = {
  name: "rob",
  year: 2026,
  archetypes,
  fingerprint,
  topGenres: ["rock", "jazz"],
  activity: [{ listen_count: 100 }, { listen_count: 23 }],
  artists: Array.from({ length: 8 }, (_, i) => ({
    artist_name: `Artist ${i}`,
    artist_mbid: i % 2 ? null : `m${i}`,
    listen_count: 100 - i,
  })),
  recordings: [
    { track_name: "", artist_name: "Artist 9", listen_count: 99 },
    { track_name: "No Artist", artist_name: " ", listen_count: 98 },
    { track_name: "Real Song", artist_name: "Artist 0", recording_mbid: "r1", listen_count: 50 },
  ],
  releaseGroups: [
    { release_group_name: "Album", release_group_mbid: "g1", artist_name: "Artist 0", listen_count: 70 },
  ],
};

test("assembles populated data", () => {
  const r = assembleRewound(base);
  assert.ok(r);
  assert.equal(r.totalListens, 123);
  assert.equal(r.topSongs.length, 1);
  assert.equal(r.topSongs[0].title, "Real Song");
  assert.ok(r.topSongs[0].artist.length > 0);
  assert.equal(r.songOfYear?.title, "Real Song");
  assert.equal(r.topArtists.length, 5);
  assert.equal(r.topArtists[1].mbid, undefined);
  assert.equal(r.topAlbums[0].artist, "Artist 0");
  assert.equal(r.archetype.label, "The Explorer");
  assert.equal(r.archetype.blurb, "You roam.");
  // Fingerprint is passed through unchanged (the profile glyph's shape).
  assert.equal(r.fingerprint, fingerprint);
  assert.ok(r.fingerprint && r.fingerprint.segments.length > 0);
});

test("topGenres are passed through verbatim (derived upstream, not here)", () => {
  const r = assembleRewound(base);
  assert.deepEqual(r.topGenres, ["rock", "jazz"]);
  // A different input list flows straight through.
  const r2 = assembleRewound({ ...base, topGenres: ["pop"] });
  assert.deepEqual(r2.topGenres, ["pop"]);
});

test("a null fingerprint survives assembly", () => {
  const r = assembleRewound({ ...base, fingerprint: null });
  assert.equal(r.fingerprint, null);
});

test("falls back when archetypes empty", () => {
  const r = assembleRewound({ ...base, archetypes: [] });
  assert.deepEqual(r.archetype, { label: "Listener", blurb: "" });
  assert.equal(
    assembleRewound({ ...base, recordings: [] }).songOfYear,
    null,
  );
});

const empty = { ...base, artists: [], recordings: [], releaseGroups: [], activity: [] };

test("classify: full data -> RewoundData", () => {
  const r = classifyRewound({ ...base, failed: [] });
  assert.ok(r && r !== REWOUND_DEGRADED);
  assert.equal(r.totalListens, 123);
});

test("classify: all resolved + empty -> null (genuine empty)", () => {
  assert.equal(classifyRewound({ ...empty, failed: [] }), null);
  assert.equal(
    classifyRewound({ ...empty, activity: [{ listen_count: 0 }], failed: [] }),
    null,
  );
});

test("classify: presence fetch rejected + no data -> degraded", () => {
  assert.equal(classifyRewound({ ...empty, failed: ["artists"] }), REWOUND_DEGRADED);
  assert.equal(classifyRewound({ ...empty, failed: ["activity"] }), REWOUND_DEGRADED);
});

test("classify: activity rejected but tops have data -> RewoundData", () => {
  const r = classifyRewound({ ...base, activity: [], failed: ["activity"] });
  assert.ok(r && r !== REWOUND_DEGRADED);
  assert.equal(r.totalListens, 0);
  assert.equal(r.topArtists.length, 5);
  assert.equal(r.topSongs[0].title, "Real Song");
});

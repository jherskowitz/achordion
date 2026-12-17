// Run with: npm run test:unit   (node --test, native TypeScript)
import test from "node:test";
import assert from "node:assert/strict";
import { resolveRgResilient, type RgResilientDeps } from "./release-group-resilient-core.ts";

interface FakeRg {
  id: string;
  title: string;
}

/** Build deps with sensible defaults, overridable per test. Records
 *  writeSnapshot calls so tests can assert on them. */
function makeDeps(
  over: Partial<RgResilientDeps<FakeRg>> = {},
): { deps: RgResilientDeps<FakeRg>; writes: Array<{ mbid: string; rg: FakeRg }> } {
  const writes: Array<{ mbid: string; rg: FakeRg }> = [];
  const deps: RgResilientDeps<FakeRg> = {
    fetchLive: async (mbid) => ({ id: mbid, title: "Live" }),
    readSnapshot: async () => null,
    writeSnapshot: (mbid, rg) => {
      writes.push({ mbid, rg });
    },
    is404: () => false,
    ...over,
  };
  return { deps, writes };
}

test("live fetch success returns fresh rg and writes a snapshot", async () => {
  const { deps, writes } = makeDeps();
  const result = await resolveRgResilient("mbid-1", deps);
  assert.deepEqual(result, { rg: { id: "mbid-1", title: "Live" }, stale: false });
  assert.equal(writes.length, 1);
  assert.deepEqual(writes[0], { mbid: "mbid-1", rg: { id: "mbid-1", title: "Live" } });
});

test("transient failure with a snapshot serves the stale snapshot and does not write", async () => {
  const { deps, writes } = makeDeps({
    fetchLive: async () => {
      throw new Error("MB 503");
    },
    readSnapshot: async (mbid) => ({ id: mbid, title: "Cached" }),
  });
  const result = await resolveRgResilient("mbid-2", deps);
  assert.deepEqual(result, { rg: { id: "mbid-2", title: "Cached" }, stale: true });
  assert.equal(writes.length, 0, "must not overwrite the snapshot when the live fetch failed");
});

test("transient failure with no snapshot rethrows the original error (self-healing floor)", async () => {
  const original = new Error("MB 503");
  const { deps } = makeDeps({
    fetchLive: async () => {
      throw original;
    },
    readSnapshot: async () => null,
  });
  await assert.rejects(() => resolveRgResilient("mbid-3", deps), (e) => e === original);
});

test("genuine 404 rethrows immediately and never consults the snapshot", async () => {
  const notFound = new Error("MB 404");
  let snapshotRead = false;
  const { deps } = makeDeps({
    fetchLive: async () => {
      throw notFound;
    },
    readSnapshot: async () => {
      snapshotRead = true;
      return { id: "x", title: "Cached" };
    },
    is404: (e) => e === notFound,
  });
  await assert.rejects(() => resolveRgResilient("mbid-4", deps), (e) => e === notFound);
  assert.equal(snapshotRead, false, "a 404 (merged/deleted) must not be masked by a stale snapshot");
});

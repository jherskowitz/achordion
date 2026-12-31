// Run with: npm run test:unit   (node --test, native TypeScript)
import test from "node:test";
import assert from "node:assert/strict";
import { readJsonResponse } from "./json-response.ts";

test("a JSON 200 is returned and cacheable", () => {
  const r = readJsonResponse(200, '{"a":1}');
  assert.deepEqual([r.status, r.data, r.cacheable], [200, { a: 1 }, true]);
});

test("a 200 bot-check page becomes an uncacheable 503", () => {
  const r = readJsonResponse(200, "<!DOCTYPE html><title>Verifying your browser</title>");
  assert.deepEqual([r.status, r.data, r.notJson, r.cacheable], [503, undefined, true, false]);
});

test("an empty 200 is treated the same way", () => {
  const r = readJsonResponse(200, "");
  assert.deepEqual([r.status, r.notJson, r.cacheable], [503, true, false]);
});

test("other statuses pass through and are never cached", () => {
  const empty = readJsonResponse(204, "");
  assert.deepEqual([empty.status, empty.notJson, empty.cacheable], [204, false, false]);
  const missing = readJsonResponse(404, '{"error":"nope"}');
  assert.deepEqual([missing.status, missing.data, missing.cacheable], [404, { error: "nope" }, false]);
  assert.equal(readJsonResponse(503, "<html>").status, 503);
});

test("a body over the cache limit is returned but not cached", () => {
  const r = readJsonResponse(200, JSON.stringify(["x".repeat(2 * 1024 * 1024)]));
  assert.deepEqual([r.status, r.notJson, r.cacheable], [200, false, false]);
});

import "server-only";

import { createHash } from "node:crypto";
import { unstable_cache } from "next/cache";
import { cache } from "react";
import { fetchWithTimeout } from "@/lib/fetch-timeout";
import { readJsonResponse } from "@/lib/json-response";

/**
 * Cached `fetch` for JSON APIs that only ever caches real JSON.
 *
 * Next's fetch cache stores any 200 before we see the body. MetaBrainz
 * sometimes answers with a "Verifying your browser" HTML page and a 200,
 * so one brief bot check could break a stat for as long as its cache
 * lasts (up to a day). `unstable_cache` skips results that throw, and a
 * failed background refresh keeps the last good copy.
 *
 * Takes the same `next: { revalidate, tags }` as `fetch`; without a
 * positive `revalidate` nothing is cached. A 200 that isn't JSON comes
 * back as a 503, so callers' existing `!res.ok` handling covers it.
 */
export interface JsonResponse {
  ok: boolean;
  status: number;
  headers: Headers;
  json(): Promise<unknown>;
  text(): Promise<string>;
}

type JsonRequestInit = Omit<RequestInit, "body"> & { body?: string };

/** Carries an uncacheable response out through `unstable_cache`. */
class UncachedResponse extends Error {
  constructor(
    url: string,
    readonly response: JsonResponse,
  ) {
    super(`${response.status} from ${url}, not cached`);
    this.name = "UncachedResponse";
  }
}

/** Shares identical in-flight requests within one render, as `fetch` does. */
const inFlight = cache(() => new Map<string, Promise<JsonResponse>>());

export function fetchJsonCached(
  url: string,
  { next, ...init }: JsonRequestInit,
): Promise<JsonResponse> {
  const load = async (): Promise<unknown> => {
    const res = await fetchWithTimeout(url, { ...init, cache: "no-store" });
    const body = readJsonResponse(res.status, await res.text());
    if (body.notJson) {
      console.warn(`[not-json] 200 without JSON, treated as 503: ${url}`);
    }
    if (body.cacheable) return body.data;
    throw new UncachedResponse(
      url,
      toResponse(body.status, body.data, res.headers, body.text),
    );
  };

  const revalidate = next?.revalidate;
  if (!revalidate) return settle(load());

  // Hashed because Next logs the key when a refresh fails, and it can
  // include a user token.
  const key = createHash("sha256")
    .update(
      JSON.stringify([
        url,
        init.method ?? "GET",
        init.body ?? "",
        new Headers(init.headers).get("authorization") ?? "",
      ]),
    )
    .digest("hex");

  const pending = inFlight();
  const existing = pending.get(key);
  if (existing) return existing;
  const request = settle(
    unstable_cache(load, ["fetch-json", key], { revalidate, tags: next?.tags })(),
  ).finally(() => pending.delete(key));
  pending.set(key, request);
  return request;
}

async function settle(data: Promise<unknown>): Promise<JsonResponse> {
  try {
    return toResponse(200, await data);
  } catch (err) {
    if (err instanceof UncachedResponse) return err.response;
    throw err;
  }
}

function toResponse(
  status: number,
  data: unknown,
  headers = new Headers(),
  text?: string,
): JsonResponse {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers,
    json: async () => {
      if (data === undefined) throw new SyntaxError("Response is not JSON");
      return data;
    },
    text: async () => text ?? JSON.stringify(data),
  };
}

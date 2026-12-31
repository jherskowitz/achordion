/**
 * Decides what an upstream JSON API response is worth. Pure, so it runs
 * under `node --test`; `lib/fetch-json-cached.ts` does the I/O.
 */

/** Next's data cache rejects entries over 2MB (and throws in dev). */
const MAX_CACHEABLE_CHARS = 2 * 1024 * 1024 - 4096;

export interface JsonResponseBody {
  /** Upstream status, or 503 for a "successful" response that isn't JSON. */
  status: number;
  /** Parsed body, or undefined when it isn't JSON. */
  data: unknown;
  text: string;
  /** A 200 whose body isn't JSON, e.g. a bot-check page. */
  notJson: boolean;
  cacheable: boolean;
}

export function readJsonResponse(status: number, text: string): JsonResponseBody {
  let data: unknown;
  let isJson = true;
  try {
    data = JSON.parse(text);
  } catch {
    isJson = false;
  }
  const notJson = status === 200 && !isJson;
  return {
    status: notJson ? 503 : status,
    data,
    text,
    notJson,
    cacheable:
      status === 200 &&
      isJson &&
      // The cache stores the body as a JSON string, so quotes are escaped.
      JSON.stringify(text).length <= MAX_CACHEABLE_CHARS,
  };
}

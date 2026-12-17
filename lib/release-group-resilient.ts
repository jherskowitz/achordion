import "server-only";

import { cache } from "react";
import {
  getReleaseGroup,
  MusicBrainzError,
  withLookupDeadline,
} from "@/lib/clients/musicbrainz";
import {
  getReleaseGroupSnapshot,
  setReleaseGroupSnapshot,
} from "@/lib/rg-snapshot-store";
import {
  resolveRgResilient,
  type RgResolved,
} from "@/lib/release-group-resilient-core";

/** The parsed release-group shape, inferred from the client so this
 *  module doesn't need to name the internal Zod type. */
type ReleaseGroup = Awaited<ReturnType<typeof getReleaseGroup>>;

/**
 * Resilient release-group fetch for the album page + its metadata.
 *
 * Tries the live MusicBrainz read; on a transient failure falls back to
 * a durable Upstash snapshot so the album page keeps rendering through
 * an MB outage (the snapshot survives deploys, unlike Next's data
 * cache). A genuine 404 is rethrown untouched so the page's
 * release→release-group resolution + `notFound()` still run; a
 * transient failure with no snapshot is rethrown so the error boundary
 * (non-2xx, uncached, self-healing) takes over.
 *
 * `cache()`-wrapped so the page body and `generateMetadata` share a
 * single resolution — and a single snapshot write — per request.
 */
export const getReleaseGroupResilient = cache(
  (mbid: string): Promise<RgResolved<ReleaseGroup>> =>
    resolveRgResilient<ReleaseGroup>(mbid, {
      fetchLive: (id) => withLookupDeadline(getReleaseGroup(id)),
      readSnapshot: (id) => getReleaseGroupSnapshot<ReleaseGroup>(id),
      writeSnapshot: (id, rg) => {
        void setReleaseGroupSnapshot(id, rg);
      },
      is404: (e) => e instanceof MusicBrainzError && e.status === 404,
    }),
);

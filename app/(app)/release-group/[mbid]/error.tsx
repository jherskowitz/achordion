"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CoverArt } from "@/components/achordion/cover-art";
import { caaReleaseGroupUrl } from "@/lib/clients/coverart";

/**
 * Album-scoped error boundary — the self-healing degraded floor for
 * `/release-group/<mbid>`.
 *
 * It renders only when `getReleaseGroup` fails transiently AND no
 * durable snapshot exists (see `lib/release-group-resilient.ts`): the
 * common case left is a cold render during a MusicBrainz outage. Unlike
 * a 200 degraded shell — which the path-static `CDN-Cache-Control` in
 * `next.config.ts` would pin at the edge for 6h — an error boundary
 * renders a non-2xx response the edge never caches, so the page
 * recovers the instant MB comes back.
 *
 * We still show the album's cover (derived from the MBID, no fetch) so
 * the page reads as "this album, details loading" rather than a blank
 * failure, plus auto-retry-once + manual retry (same self-heal pattern
 * as the app-level boundary).
 */
export default function AlbumError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [refreshing, setRefreshing] = useState(false);

  // /release-group/<mbid> → <mbid>. The cover URL is fully derivable
  // from it with no fetch, so we can show the right art even here.
  const mbid = pathname?.split("/").filter(Boolean).pop() ?? "";
  const coverSrc = mbid ? caaReleaseGroupUrl(mbid) : null;

  const mbRateLimited = error.digest === "MB_RATE_LIMITED";
  const lbRateLimited = error.digest === "LB_RATE_LIMITED";
  const rateLimited = mbRateLimited || lbRateLimited;
  const rateLimitedService = lbRateLimited ? "ListenBrainz" : "MusicBrainz";

  useEffect(() => {
    console.error(error);
  }, [error]);

  function handleRetry() {
    // reset() alone re-renders the boundary's children, but the segment's
    // data cache still holds the throw. router.refresh() invalidates it so
    // the next reset() actually re-fetches (and this time MB may answer,
    // or a snapshot may have been written by another request).
    setRefreshing(true);
    startTransition(() => {
      router.refresh();
      reset();
    });
    setTimeout(() => setRefreshing(false), 1500);
  }

  // Auto-retry ONCE — the outage is usually brief and self-heals the
  // moment MB answers or any other request warms the snapshot. Guarded
  // by a sessionStorage cooldown so a persistent failure retries at most
  // once, then falls back to the manual UI instead of hammering MB.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const KEY = "album-error-autoretry-ts";
      const last = Number(window.sessionStorage.getItem(KEY) ?? "0");
      if (Date.now() - last > 15000) {
        window.sessionStorage.setItem(KEY, String(Date.now()));
        timer = setTimeout(() => handleRetry(), 1000);
      }
    } catch {
      /* no sessionStorage (private mode) → skip auto-retry, show manual UI */
    }
    return () => {
      if (timer) clearTimeout(timer);
    };
    // Run once per boundary mount; handleRetry is stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isRetrying = pending || refreshing;

  return (
    <section className="mx-auto flex max-w-2xl flex-col items-center gap-6 px-4 py-20 text-center sm:px-6">
      <div className="aspect-square w-40 overflow-hidden rounded-md">
        <CoverArt src={coverSrc} alt="Album cover" />
      </div>
      <p className="text-muted-foreground text-sm tracking-wide uppercase">
        {rateLimited ? "Slow down a sec" : "Hang tight"}
      </p>
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
        This album&apos;s details are taking a moment.
      </h1>
      <p className="text-muted-foreground max-w-prose">
        {rateLimited ? (
          <>
            {rateLimitedService} — one of the open music services powering
            Achordion — is rate-limiting us right now. This page will fill in
            as soon as it answers; try again in a few seconds.
          </>
        ) : (
          <>
            We couldn&apos;t reach MusicBrainz for this album&apos;s track
            listing and credits just now. It&apos;s usually brief — this page
            recovers on its own the moment the data service is back.
          </>
        )}
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button onClick={handleRetry} disabled={isRetrying}>
          {isRetrying ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              Retrying…
            </>
          ) : (
            "Try again"
          )}
        </Button>
        <Button variant="outline" nativeButton={false} render={<Link href="/" />}>
          Back to home
        </Button>
      </div>
      {error.digest ? (
        <p className="text-muted-foreground text-xs">
          Error reference: <code>{error.digest}</code>
        </p>
      ) : null}
    </section>
  );
}

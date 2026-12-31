"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { useSession } from "next-auth/react";
import { featuredRewoundYear } from "@/lib/rewound-years";

/**
 * Site-wide nudge pointing signed-in viewers at the Year in Music page,
 * whose current-year slot is their Rewound. Mounted above `<SiteHeader>`
 * in both the (app) and (content) layouts, alongside the admin
 * announcement banner.
 *
 * The CTA targets `/explore/year-in-music?year=<year>` (the Rewound's new
 * home) rather than linking straight to the per-user story — the Explore
 * page is now the single entry point for "your listening year".
 *
 * Why a pure client island (no server `auth()`):
 * - The banner only makes sense for signed-in viewers (the YIM page is
 *   auth-gated), so it resolves the session client-side to decide
 *   whether to show at all.
 * - Many routes under these layouts are edge-cached and shared across
 *   all visitors (`PUBLIC_ENTITY_CACHE`). A server component reading
 *   `auth()` here would split/poison that cache. Rendering nothing on
 *   the server (and resolving the session client-side via
 *   `useSession`, exactly as `<SiteHeader>` does) keeps the SSR output
 *   byte-identical for every viewer, so the cache stays valid.
 *
 * Signed-out viewers have no own-page to link to, so the banner stays
 * hidden for them (sign-in is pitched elsewhere).
 *
 * Dismissal is persisted per-year in localStorage, so closing it is
 * sticky for the current year's Rewound but a new year re-shows it.
 */
export function RewoundPromoBanner() {
  const { status, data: session } = useSession();
  const username = session?.user?.mbUsername;
  const year = featuredRewoundYear();
  const storageKey = `achordion.rewound-promo-dismissed.${year}`;

  // Default hidden (dismissed) until the mount effect confirms the
  // viewer hasn't closed it — this makes the SSR / first-paint output
  // empty for everyone, which is what keeps the shared edge cache valid.
  const [mounted, setMounted] = useState(false);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect */
    try {
      setDismissed(window.localStorage.getItem(storageKey) === "1");
    } catch {
      // localStorage unavailable (private mode / quota) — show it;
      // dismissal just won't persist across reloads.
      setDismissed(false);
    }
    setMounted(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [storageKey]);

  if (!mounted || status !== "authenticated" || !username || dismissed) {
    return null;
  }

  function dismiss() {
    setDismissed(true);
    try {
      window.localStorage.setItem(storageKey, "1");
    } catch {
      // best-effort; re-appears next load when storage is unavailable
    }
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="border-b border-violet-500/20 bg-gradient-to-r from-violet-600/10 to-fuchsia-600/10 text-violet-900 dark:text-violet-100"
    >
      <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-2 text-sm sm:px-6">
        <span aria-hidden className="shrink-0 text-base leading-5">
          🎧
        </span>
        <p className="min-w-0 flex-1">
          Your <span className="font-semibold">{year} Rewound</span> is
          ready — a shareable recap of your listening year.
        </p>
        <Link
          href={`/explore/year-in-music?year=${year}`}
          prefetch={false}
          className="shrink-0 self-center rounded-full bg-violet-600 px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-white hover:bg-violet-700 pointer-coarse:px-4 pointer-coarse:py-2"
        >
          View yours →
        </Link>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss Rewound banner"
          className="hover:bg-foreground/10 -my-1 -mr-1 inline-flex size-7 shrink-0 items-center justify-center rounded-md transition-colors pointer-coarse:size-9"
        >
          <X className="size-4" />
        </button>
      </div>
    </div>
  );
}

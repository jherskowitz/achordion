import { Suspense } from "react";
import Link from "next/link";
import { rewoundYears } from "@/lib/rewound-years";
import { UserAvatar } from "./user-avatar";
import { auth } from "@/auth";
import { getFollowing, getPlayingNow } from "@/lib/clients/listenbrainz";
import { withLookupDeadline } from "@/lib/clients/musicbrainz";
import { getLbTokenForRequest } from "@/lib/lb-token";
import { Skeleton } from "@/components/ui/skeleton";

// The header shell blocks on three upstream calls (playing-now,
// following, Bluesky profile). They're all non-critical enrichments
// with safe fallbacks (client-polled on-air, default toggle, default
// avatar), so bound each one well under the entity-page deadline: a
// slow or hung ListenBrainz / Bluesky call degrades the header to
// defaults fast instead of stalling it. Combined with the <Suspense>
// the layout now wraps this in, a bad upstream moment can no longer
// hold up the rest of the page.
const HEADER_LOOKUP_DEADLINE_MS = 4000;
import { getBskyDisplayProfile } from "@/lib/bsky-display";
import { BlueskyStrip } from "./bluesky-strip";
import { ListenerBioRow } from "./listener-bio-row";
import { ListenerArchetypeChips } from "./listener-archetype-chips";
import { ListenerMilestones } from "./listener-milestones";
import { ListenerFingerprint } from "./listener-fingerprint";
import { FollowToggle } from "./follow-toggle";
import { LiveOnAirIndicator } from "./live-on-air-indicator";
import { SectionTabs, type SectionTab } from "./section-tabs";
import { UserStatsRadioWidget } from "./user-stats-radio-widget";

function userTabs(name: string): SectionTab[] {
  return [
    { href: `/user/${name}`, label: "Overview" },
    { href: `/user/${name}/listens`, label: "Listens" },
    { href: `/user/${name}/stats`, label: "Stats" },
    { href: `/user/${name}/playlists`, label: "Playlists" },
    { href: `/user/${name}/pins`, label: "Pins" },
    { href: `/user/${name}/taste`, label: "Loves" },
    // Community covers Followers + Following sub-tabs.
    {
      href: `/user/${name}/community`,
      label: "Community",
      exact: false,
    },
  ];
}

export async function UserPageHeader({ name }: { name: string }) {
  const rewoundYear = rewoundYears()[0];
  const session = await auth();
  const viewer = session?.user?.mbUsername;
  const isOwnProfile =
    !!viewer && viewer.toLowerCase() === name.toLowerCase();

  // Fetch initial playing-now in parallel with the rest so the header
  // renders without a flash; LiveOnAirIndicator polls from there.
  const initialPlayingPromise = withLookupDeadline(
    getPlayingNow(name),
    HEADER_LOOKUP_DEADLINE_MS,
  ).catch(() => null);

  let followInitial = false;
  let disabledReason: string | undefined;
  if (viewer && !isOwnProfile) {
    const token = await getLbTokenForRequest();
    if (!token) {
      disabledReason =
        "Add your ListenBrainz token in Settings to follow users.";
    }
    try {
      const following = await withLookupDeadline(
        getFollowing(viewer),
        HEADER_LOOKUP_DEADLINE_MS,
      );
      followInitial = following.some(
        (u) => u.toLowerCase() === name.toLowerCase(),
      );
    } catch {
      // Ignore — toggle defaults to "Follow" and the user's first
      // click will surface a real LB error if anything's actually broken.
    }
  }

  const initialPlaying = await initialPlayingPromise;

  // Bluesky avatar override — when the profile owner has linked a
  // Bluesky account and the viewer's flag is on, render their
  // Bluesky avatar in place of the DiceBear default. Falls back
  // silently when any precondition fails. The same fetch is reused
  // by <BlueskyStrip> below via unstable_cache.
  const bskyDisplay = await withLookupDeadline(
    getBskyDisplayProfile(name, viewer ?? null),
    HEADER_LOOKUP_DEADLINE_MS,
  ).catch(() => null);
  const avatarOverride = bskyDisplay?.avatar ?? undefined;

  return (
    <header className="border-border/60 border-b">
      <div className="mx-auto max-w-7xl px-4 pt-10 pb-0 sm:px-6">
        <div className="relative flex flex-col items-start gap-4 pb-6 sm:flex-row sm:items-start sm:gap-6">
          {/* Avatar offset down on sm+ so its centre aligns with the
              username row rather than the "LISTENBRAINZ USER" eyebrow
              above it. The offset roughly matches the eyebrow's
              line-height + gap. */}
          <UserAvatar
            username={name}
            imageUrl={avatarOverride}
            className="size-16 sm:mt-5 sm:size-20"
            fallbackClassName="text-xl"
          />
          <div className="min-w-0 flex-1">
            <p className="text-muted-foreground text-xs tracking-wide uppercase">
              ListenBrainz user
            </p>
            {/* Username + radio-station icon ride together — radio
                acts as a small affordance hanging off the name, so
                the Follow button can right-justify on the same row
                instead of shoving the radio widget out to the edge. */}
            <div className="flex items-center gap-2">
              <h1 className="truncate text-3xl font-semibold tracking-tight sm:text-4xl">
                {name}
              </h1>
              <UserStatsRadioWidget username={name} />
            </div>
            {/* On-air widget sits directly under the username so a
                currently-playing track reads as part of the user's
                identity (right next to the radio-station icon).
                Bluesky bio drops below it. */}
            <LiveOnAirIndicator
              username={name}
              initialListen={initialPlaying}
              hideListenAlong={isOwnProfile}
              size="default"
              className="mt-2"
            />
            {/* Bio slot — exactly one of two renderers wins:
                  - <BlueskyStrip> shows the linked account's bsky
                    bio when the profile owner has linked one (the
                    editable-bio path).
                  - <ListenerBioRow> falls through to an auto-
                    generated "currently spinning X · N plays this
                    month" sentence composed from LB stats when no
                    bsky link exists.
                Both check the bsky-link state internally; only
                one renders non-null. Each is Suspense-wrapped so a
                slow LB / Bluesky AppView call doesn't block the
                header. */}
            <Suspense fallback={null}>
              <BlueskyStrip name={name} />
            </Suspense>
            <Suspense fallback={null}>
              <ListenerBioRow name={name} />
            </Suspense>
            {/* Listener-archetype chip strip — independent of which
                bio renderer wins above. Computes 0-3 personality
                tags from LB stats. Behind its own
                `listener-archetypes` flag (separate from
                `listener-bio`) so each surface can be dogfooded /
                kill-switched independently. */}
            {/* Shared chip row — archetype + milestone chips wrap
                together as one continuous strip rather than two
                stacked lists. Each child component renders bare
                `<li>` elements (gated on its own flag, returning
                an empty fragment when off / cold) so they slot
                seamlessly into this single `<ul>`. Empty `<ul>` is
                visually invisible; we only pay the layout cost
                when at least one source produces chips. */}
            <ul className="mt-2 flex flex-wrap gap-1.5">
              <Suspense fallback={null}>
                <ListenerArchetypeChips name={name} />
              </Suspense>
              <Suspense fallback={null}>
                <ListenerMilestones name={name} />
              </Suspense>
            </ul>
            {/* Rewound entry point — public route, shown on every
                profile (not gated to the viewer). */}
            <Link
              href={`/user/${encodeURIComponent(name)}/rewound/${rewoundYear}`}
              prefetch={false}
              aria-label={`${rewoundYear} Rewound for ${name}`}
              className="mt-3 inline-flex min-h-8 items-center rounded-full bg-violet-600 px-3.5 text-xs font-semibold text-white hover:bg-violet-700 pointer-coarse:min-h-11 pointer-coarse:px-4 pointer-coarse:text-sm"
            >
              {rewoundYear} Rewound
            </Link>
          </div>
          {/* Listener-fingerprint glyph sits on the right edge of
              the header at the same vertical band as the username,
              providing a data-driven visual identity next to the
              text. Hidden on mobile — the chart's 140px footprint
              + caption + label slot adds ~200px of vertical real
              estate that crowds the username + avatar + chips
              stack on narrow viewports. Surfaces only at sm+ where
              the header has room for it. */}
          <div className="ml-auto hidden shrink-0 self-center sm:flex">
            <Suspense fallback={null}>
              <ListenerFingerprint name={name} size="lg" />
            </Suspense>
          </div>
          {viewer && !isOwnProfile && (
            // Mobile: pin to the top-right corner of the header so
            // the affordance is reachable without scrolling past the
            // username + bsky bio + on-air rows. Desktop (sm+):
            // revert to the natural in-flow position — the flex row
            // already puts the button on the right edge.
            <div className="absolute top-0 right-0 sm:static">
              <FollowToggle
                target={name}
                initiallyFollowing={followInitial}
                disabledReason={disabledReason}
              />
            </div>
          )}
        </div>
        <SectionTabs tabs={userTabs(name)} />
      </div>
    </header>
  );
}

/**
 * Header placeholder shown by the layout's <Suspense> while
 * UserPageHeader resolves. Mirrors the real header's shape (avatar +
 * name block + chip row + fingerprint slot + tabs) so the page doesn't
 * shift when the real header streams in, and — crucially — so the tab
 * content below can render immediately instead of waiting on the
 * header's upstream calls.
 */
export function UserPageHeaderSkeleton() {
  return (
    <header className="border-border/60 border-b" aria-hidden>
      <div className="mx-auto max-w-7xl px-4 pt-10 pb-0 sm:px-6">
        <div className="flex flex-col items-start gap-4 pb-6 sm:flex-row sm:items-start sm:gap-6">
          <Skeleton className="size-16 shrink-0 rounded-full sm:mt-5 sm:size-20" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-3 w-28" />
            <Skeleton className="h-9 w-64 max-w-full" />
            <Skeleton className="h-4 w-44" />
            <div className="flex flex-wrap gap-1.5 pt-1">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-6 w-16 rounded-full" />
              ))}
            </div>
          </div>
          <div className="ml-auto hidden shrink-0 self-center sm:block">
            <Skeleton className="size-32 rounded-full" />
          </div>
        </div>
        <div className="flex gap-4 pb-3">
          {Array.from({ length: 7 }).map((_, i) => (
            <Skeleton key={i} className="h-4 w-16" />
          ))}
        </div>
      </div>
    </header>
  );
}

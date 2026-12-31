import Link from "next/link";
import { auth } from "@/auth";
import { PageShell } from "@/components/achordion/page-shell";
import { EmptyState } from "@/components/achordion/empty-state";
import { Button } from "@/components/ui/button";
import { YearInMusicView } from "@/components/achordion/year-in-music/view";
import { featuredRewoundYear } from "@/lib/rewound-years";
import { yimYears } from "@/lib/yim-years";

import { sectionMetadata } from "@/lib/section-og";

export const metadata = sectionMetadata("explore/year-in-music");

interface PageParams {
  searchParams: Promise<{ year?: string }>;
}

export default async function ExploreYearInMusicPage({ searchParams }: PageParams) {
  const session = await auth();
  const username = session?.user?.mbUsername ?? null;
  const sp = await searchParams;
  const years = yimYears();
  const requested = Number(sp.year);
  const year =
    Number.isFinite(requested) && years.includes(requested)
      ? requested
      : featuredRewoundYear();

  if (!username) {
    return (
      <PageShell className="pt-8">
        <EmptyState
          title="Sign in for your Year in Music"
          description="ListenBrainz computes a yearly recap from your listen history — top artists, tracks, albums, listening calendar, and more."
          hint={
            <Button size="sm" nativeButton={false} render={<Link href="/login" />}>
              Continue with MusicBrainz
            </Button>
          }
        />
      </PageShell>
    );
  }

  return (
    <PageShell className="pt-8">
      <YearInMusicView
        username={username}
        year={year}
        years={years}
        isOwn
        viewer={username}
        hrefFor={(y) => `/explore/year-in-music?year=${y}`}
      />
    </PageShell>
  );
}

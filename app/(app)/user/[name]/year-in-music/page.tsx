import { auth } from "@/auth";
import { PageShell } from "@/components/achordion/page-shell";
import { YearInMusicView } from "@/components/achordion/year-in-music/view";
import { yimYears } from "@/lib/yim-years";

interface PageProps {
  params: Promise<{ name: string }>;
}

export async function generateMetadata({ params }: PageProps) {
  const { name } = await params;
  const title = `${name}'s Year in Music`;
  const description = `${name}'s listening recap on Achordion — top artists, tracks, albums, and more from ListenBrainz.`;
  return {
    title,
    description,
    openGraph: { title, description, type: "profile" as const },
    twitter: { card: "summary_large_image" as const, title, description },
  };
}

/**
 * The no-year entry (what the profile tab links to): shows the current
 * year, which is served by the user's in-progress Rewound. The year
 * picker then routes to `/user/<name>/year-in-music/<year>` for the
 * completed ListenBrainz recaps.
 */
export default async function UserYearInMusicCurrentPage({ params }: PageProps) {
  const { name } = await params;
  const years = yimYears();
  const year = years[0];

  const session = await auth();
  const viewer = session?.user?.mbUsername ?? null;
  const isOwn = !!viewer && viewer.toLowerCase() === name.toLowerCase();

  return (
    <PageShell className="pt-8">
      <YearInMusicView
        username={name}
        year={year}
        years={years}
        isOwn={isOwn}
        viewer={viewer}
        hrefFor={(y) => `/user/${encodeURIComponent(name)}/year-in-music/${y}`}
      />
    </PageShell>
  );
}

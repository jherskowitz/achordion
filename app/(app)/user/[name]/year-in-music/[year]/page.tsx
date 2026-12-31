import { notFound } from "next/navigation";
import { auth } from "@/auth";
import { PageShell } from "@/components/achordion/page-shell";
import { YearInMusicView } from "@/components/achordion/year-in-music/view";
import { yimYears } from "@/lib/yim-years";

interface PageProps {
  params: Promise<{ name: string; year: string }>;
}

export async function generateMetadata({ params }: PageProps) {
  const { name, year } = await params;
  const title = `${name}'s ${year} Year in Music`;
  const description = `${name}'s ${year} listening recap on Achordion — top artists, tracks, albums, and more from ListenBrainz.`;
  return {
    title,
    description,
    openGraph: { title, description, type: "profile" as const },
    twitter: { card: "summary_large_image" as const, title, description },
  };
}

export default async function UserYearInMusicPage({ params }: PageProps) {
  const { name, year: yearParam } = await params;
  const years = yimYears();
  const year = Number(yearParam);
  // A path segment is either a real supported year or a 404 — unlike the
  // Explore page's query param, there's no "default" to fall back to.
  if (!Number.isInteger(year) || !years.includes(year)) notFound();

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

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getRewound } from "@/lib/rewound";
import { isValidRewoundYear } from "@/lib/rewound-years";
import { RewoundStory } from "@/components/achordion/rewound/rewound-story";

interface PageProps {
  params: Promise<{ name: string; year: string }>;
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { name, year } = await params;
  if (!isValidRewoundYear(Number(year))) {
    return { title: "Rewound · Achordion" };
  }
  const title = `${name}'s ${year} Rewound · Achordion`;
  const description = `${name}'s ${year} year in sound — top artists, songs, and albums, pulled from ListenBrainz and wrapped up by Achordion.`;
  // og:image comes from the colocated opengraph-image.tsx.
  return {
    title,
    description,
    openGraph: { title, description, type: "profile" },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function RewoundPage({ params }: PageProps) {
  const { name, year } = await params;
  const yearNum = Number(year);
  // Only the current and previous calendar years are valid; anything
  // else is a 404.
  if (!isValidRewoundYear(yearNum)) notFound();

  const data = await getRewound(name, yearNum);
  if (!data) notFound();

  // This route is in PUBLIC_ENTITY_CACHE — one SSR'd response is shared
  // across every visitor for hours, so the copy must NOT depend on who's
  // viewing (an `auth()` branch here would leak one viewer's "your"/"their"
  // to all). It's also the canonical *share* target, so render the neutral
  // third-person voice ("<name>'s", "their") for everyone. The owner's own
  // second-person ("your") view is the embedded one on their Year in Music
  // tab, which isn't edge-cached.
  return <RewoundStory data={data} isOwn={false} />;
}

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
  const title = `${name}'s ${year} Rewound · Achordion`;
  const description = `${name}'s ${year} year in sound — top artists, songs, and albums, pulled from ListenBrainz and wrapped up by Achordion.`;
  // Task 5 adds `openGraph` (the dynamic share-card image) here.
  return { title, description };
}

export default async function RewoundPage({ params }: PageProps) {
  const { name, year } = await params;
  const yearNum = Number(year);
  // Only completed calendar years are valid (ListenBrainz publishes a
  // recap after the year ends); anything else is a 404.
  if (!isValidRewoundYear(yearNum)) notFound();

  const data = await getRewound(name, yearNum);
  if (!data) notFound();

  return <RewoundStory data={data} />;
}

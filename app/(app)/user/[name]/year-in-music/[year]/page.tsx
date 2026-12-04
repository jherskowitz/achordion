import { permanentRedirect } from "next/navigation";

/**
 * The per-user year recap now lives at `/user/<name>/rewound/<year>`
 * (the Rewound story). This legacy path permanently redirects there so
 * old links keep working.
 */
export default async function YearInMusicRedirect({
  params,
}: {
  params: Promise<{ name: string; year: string }>;
}) {
  const { name, year } = await params;
  permanentRedirect(
    `/user/${encodeURIComponent(name)}/rewound/${encodeURIComponent(year)}`,
  );
}

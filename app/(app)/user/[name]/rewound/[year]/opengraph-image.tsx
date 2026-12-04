import { ImageResponse } from "next/og";
import { OgBrand } from "@/app/_og-brand";
import { getRewound, type RewoundData } from "@/lib/rewound";
import { isValidRewoundYear } from "@/lib/rewound-years";

/**
 * Dynamic Open Graph image for `/user/<name>/rewound/<year>`.
 *
 * 1200×630 text-forward summary. Inline styles only (satori), no
 * server-only-gated client imports, and any data miss falls through to
 * a generic Achordion card — scrapers always need a valid PNG.
 */

export const runtime = "nodejs";
export const contentType = "image/png";
export const size = { width: 1200, height: 630 };
export const alt = "Achordion Rewound";

const FOOTER = "Made by Achordion with ListenBrainz data · achordion.xyz";

function clip(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

interface OgProps {
  params: Promise<{ name: string; year: string }>;
}

export default async function RewoundOg({ params }: OgProps) {
  let data: RewoundData | null = null;
  try {
    const { name: rawName, year: rawYear } = await params;
    const name = decodeURIComponent(rawName);
    const year = Number(rawYear);
    if (isValidRewoundYear(year)) data = await getRewound(name, year);
  } catch {
    data = null;
  }
  if (!data) return fallback();

  const artist = data.topArtists[0];
  const song = data.topSongs[0];
  const album = data.topAlbums[0];
  const genres = data.topGenres.slice(0, 3).join(" · ");
  const stats: Array<[string, string, string?]> = [
    ["Top artist", artist ? clip(artist.name, 30) : "—"],
    [
      "Top song",
      song ? clip(song.title, 30) : "—",
      song ? clip(song.artist, 34) : undefined,
    ],
    [
      "Top album",
      album ? clip(album.title, 30) : "—",
      album ? clip(album.artist, 34) : undefined,
    ],
    ["Listens", data.totalListens.toLocaleString("en-US")],
  ];

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: 56,
        backgroundColor: "#0a0a0a",
        color: "#fafafa",
        fontFamily: "system-ui",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <OgBrand />
        <div
          style={{
            display: "flex",
            fontSize: 30,
            fontWeight: 800,
            color: "#c4b5fd",
          }}
        >
          {`${data.year} REWOUND`}
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <div
          style={{
            display: "flex",
            fontSize: 54,
            fontWeight: 800,
            lineHeight: 1.1,
          }}
        >
          {`${clip(data.name, 24)}’s ${data.year} Rewound`}
        </div>
        <div style={{ display: "flex", fontSize: 26, color: "#a3a3a3" }}>
          {[data.archetype.label, genres].filter(Boolean).join("  ·  ")}
        </div>
      </div>

      <div style={{ display: "flex", gap: 24 }}>
        {stats.map(([label, value, sub]) => (
          <div
            key={label}
            style={{
              display: "flex",
              flexDirection: "column",
              flex: 1,
              gap: 4,
              padding: 20,
              borderRadius: 16,
              backgroundColor: "#171717",
            }}
          >
            <div
              style={{
                display: "flex",
                fontSize: 16,
                color: "#a78bfa",
                textTransform: "uppercase",
                letterSpacing: 1,
              }}
            >
              {label}
            </div>
            <div style={{ display: "flex", fontSize: 26, fontWeight: 700 }}>
              {value}
            </div>
            {sub ? (
              <div style={{ display: "flex", fontSize: 18, color: "#a3a3a3" }}>
                {sub}
              </div>
            ) : null}
          </div>
        ))}
      </div>

      <div style={{ display: "flex", fontSize: 20, color: "#737373" }}>
        {FOOTER}
      </div>
    </div>,
    { ...size },
  );
}

function fallback() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 24,
        backgroundColor: "#0a0a0a",
        color: "#fafafa",
        fontFamily: "system-ui",
      }}
    >
      <OgBrand />
      <div style={{ display: "flex", fontSize: 44, fontWeight: 800 }}>
        Achordion Rewound
      </div>
      <div style={{ display: "flex", fontSize: 20, color: "#737373" }}>
        {FOOTER}
      </div>
    </div>,
    { ...size },
  );
}

import { ImageResponse } from "next/og";
import { OgBrand } from "@/app/_og-brand";
import { getRewound, type RewoundData } from "@/lib/rewound";
import { isValidRewoundYear } from "@/lib/rewound-years";

/**
 * Downloadable 1080×1920 Rewound story card. Same rules as the OG
 * image: inline styles, text-forward, generic branded fallback on any
 * miss — this route never throws and never 500s.
 */

export const runtime = "nodejs";

const SIZE = { width: 1080, height: 1920 };
const FOOTER = "Made by Achordion with ListenBrainz data · achordion.xyz";
const HEADERS = {
  "Content-Disposition": "inline",
  "Cache-Control":
    "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400",
};

function clip(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

function respond(img: ImageResponse): Response {
  const headers = new Headers(img.headers);
  for (const [k, v] of Object.entries(HEADERS)) headers.set(k, v);
  return new Response(img.body, { status: 200, headers });
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ name: string; year: string }> },
): Promise<Response> {
  let data: RewoundData | null = null;
  try {
    const { name: rawName, year: rawYear } = await params;
    const name = decodeURIComponent(rawName);
    const year = Number(rawYear);
    if (isValidRewoundYear(year)) data = await getRewound(name, year);
  } catch {
    data = null;
  }
  if (!data) return respond(fallback());

  const artist = data.topArtists[0];
  const song = data.topSongs[0];
  const album = data.topAlbums[0];
  const genres = data.topGenres.slice(0, 3).join(" · ");
  const stats: Array<[string, string, string?]> = [
    ["Top artist", artist ? clip(artist.name, 26) : "—"],
    [
      "Top song",
      song ? clip(song.title, 26) : "—",
      song ? clip(song.artist, 32) : undefined,
    ],
    [
      "Top album",
      album ? clip(album.title, 26) : "—",
      album ? clip(album.artist, 32) : undefined,
    ],
    ["Listens", data.totalListens.toLocaleString("en-US")],
  ];

  return respond(
    new ImageResponse(
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 88,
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
              fontSize: 40,
              fontWeight: 800,
              color: "#c4b5fd",
            }}
          >
            {`${data.year} REWOUND`}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div
            style={{
              display: "flex",
              fontSize: 92,
              fontWeight: 800,
              lineHeight: 1.05,
            }}
          >
            {`${clip(data.name, 20)}’s year in music`}
          </div>
          <div style={{ display: "flex", fontSize: 40, color: "#c4b5fd" }}>
            {data.archetype.label}
          </div>
          {genres ? (
            <div style={{ display: "flex", fontSize: 32, color: "#a3a3a3" }}>
              {genres}
            </div>
          ) : null}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
          {stats.map(([label, value, sub]) => (
            <div
              key={label}
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 8,
                padding: 32,
                borderRadius: 28,
                backgroundColor: "#171717",
              }}
            >
              <div
                style={{
                  display: "flex",
                  fontSize: 26,
                  color: "#a78bfa",
                  textTransform: "uppercase",
                  letterSpacing: 2,
                }}
              >
                {label}
              </div>
              <div style={{ display: "flex", fontSize: 54, fontWeight: 700 }}>
                {value}
              </div>
              {sub ? (
                <div
                  style={{ display: "flex", fontSize: 32, color: "#a3a3a3" }}
                >
                  {sub}
                </div>
              ) : null}
            </div>
          ))}
        </div>

        <div style={{ display: "flex", fontSize: 28, color: "#737373" }}>
          {FOOTER}
        </div>
      </div>,
      { ...SIZE },
    ),
  );
}

function fallback(): ImageResponse {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 40,
        backgroundColor: "#0a0a0a",
        color: "#fafafa",
        fontFamily: "system-ui",
      }}
    >
      <OgBrand />
      <div style={{ display: "flex", fontSize: 72, fontWeight: 800 }}>
        Achordion Rewound
      </div>
      <div style={{ display: "flex", fontSize: 28, color: "#737373" }}>
        {FOOTER}
      </div>
    </div>,
    { ...SIZE },
  );
}

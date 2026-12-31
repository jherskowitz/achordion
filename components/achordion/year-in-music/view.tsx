import Link from "next/link";
import {
  getYearInMusic,
  type SimilarUser,
} from "@/lib/clients/listenbrainz";
import { EmptyState } from "@/components/achordion/empty-state";
import { TopArtistsList } from "@/components/achordion/top-artists-list";
import { TopTracksList } from "@/components/achordion/top-tracks-list";
import { TrackListActionsMenu } from "@/components/achordion/track-list-actions-menu";
import { OpenInParachordButton } from "@/components/achordion/open-in-parachord-button";
import type { ParachordTrack } from "@/lib/parachord";
import { TopAlbumsGrid } from "@/components/achordion/top-albums-grid";
import { SimilarUsersList } from "@/components/achordion/similar-users-list";
import { resolveBskyAvatarsForUsers } from "@/lib/bsky-display";
import { YearInMusicHero } from "@/components/achordion/year-in-music/hero";
import { YearCalendarHeatmap } from "@/components/achordion/year-in-music/calendar";
import { YearTopGenres } from "@/components/achordion/year-in-music/top-genres";
import { DecadesChart } from "@/components/achordion/year-in-music/decades-chart";
import { ArtistEvolutionChart } from "@/components/achordion/year-in-music/evolution-chart";
import { NewReleasesGrid } from "@/components/achordion/year-in-music/new-releases-grid";
import { YimPlaylistCard } from "@/components/achordion/year-in-music/yim-playlist-card";
import { YearPicker } from "@/components/achordion/year-in-music/year-picker";
import { RewoundStory } from "@/components/achordion/rewound/rewound-story";
import { getRewound } from "@/lib/rewound";
import { isValidRewoundYear } from "@/lib/rewound-years";

/**
 * The body of a Year in Music page, shared by the Explore page (the
 * signed-in viewer's own recap) and the per-user profile page
 * (`/user/<name>/year-in-music`). ListenBrainz YIM is public data, so
 * the same view serves any `username`; `isOwn` only flips the copy
 * ("your" vs "<name>'s"), and `hrefFor` lets each host route the year
 * picker within its own URL space.
 *
 * A year has no official ListenBrainz YIM until some time after it ends,
 * so until then it's served by Achordion's own Rewound recap. Earlier
 * years render ListenBrainz's YIM.
 */
export async function YearInMusicView({
  username,
  year,
  years,
  isOwn,
  viewer,
  hrefFor,
}: {
  username: string;
  year: number;
  years: number[];
  isOwn: boolean;
  viewer: string | null;
  hrefFor: (year: number) => string;
}) {
  const possessive = isOwn ? "your" : `${username}'s`;

  // Year picker lives at the very top of the page, above all content, so
  // switching years is always the first control — the embedded Rewound
  // story below is a tall, self-contained card.
  const topBar = (
    <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-xl font-semibold tracking-tight">Year in Music</h2>
      <YearPicker current={year} years={years} hrefFor={hrefFor} />
    </div>
  );

  // The current year has no official recap yet, so embed Rewound.
  // `getRewound` throws `RewoundUnavailableError` on a degraded upstream
  // (→ error boundary); a genuinely empty year returns null.
  if (year === new Date().getFullYear()) {
    const rewound = await getRewound(username, year);
    return (
      <>
        {topBar}
        {rewound ? (
          <>
            <p className="text-muted-foreground mx-auto mb-4 max-w-2xl text-center text-sm">
              {year} is still in progress — here&rsquo;s {possessive} Rewound
              so far. Pick an earlier year above for the full ListenBrainz
              recap.
            </p>
            <RewoundStory data={rewound} isOwn={isOwn} embedded />
          </>
        ) : (
          <EmptyState
            title={`No Rewound for ${year} yet`}
            description={`${
              isOwn ? "You don\u2019t" : `${username} doesn\u2019t`
            } have enough listens in ${year} yet. Check back as the year fills in, or pick an earlier year.`}
          />
        )}
      </>
    );
  }

  const data = await getYearInMusic(username, year);

  if (!data) {
    // Last year's recap may not be published yet: keep showing Rewound.
    const rewound = isValidRewoundYear(year)
      ? await getRewound(username, year).catch(() => null)
      : null;
    if (rewound) {
      return (
        <>
          {topBar}
          <p className="text-muted-foreground mx-auto mb-4 max-w-2xl text-center text-sm">
            Here&rsquo;s {possessive} {year} Rewound. The full ListenBrainz
            recap will show up here once it&rsquo;s published.
          </p>
          <RewoundStory data={rewound} isOwn={isOwn} embedded />
        </>
      );
    }
    return (
      <>
        {topBar}
        <EmptyState
          title={`No Year in Music for ${year}`}
          description={`ListenBrainz hasn't generated a recap for ${
            isOwn ? "you" : username
          } this year, or there weren't enough listens. Try another year.`}
        />
      </>
    );
  }

  const similarUsers: SimilarUser[] = Object.entries(data.similar_users ?? {})
    .map(([user_name, similarity]) => ({ user_name, similarity }))
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, 24);
  // Bsky avatar overrides for the similar-users grid, resolved in the
  // viewer's context (null for anonymous visitors on a public profile).
  const bskyAvatars = await resolveBskyAvatarsForUsers(
    viewer,
    similarUsers.map((u) => u.user_name),
  );

  return (
    <>
      {topBar}
      <div className="mb-8">
        <YearInMusicHero data={data} year={year} username={username} isOwn={isOwn} />
      </div>

      <div className="space-y-12">
        <section>
          <SectionHeader title="Listening calendar" />
          <YearCalendarHeatmap year={year} days={data.listens_per_day ?? []} />
        </section>

        {data.artist_evolution_activity && data.artist_evolution_activity.length > 0 && (
          <section>
            <SectionHeader
              title="Top artists across the year"
              hint="Stacked monthly listens — top 5 artists."
            />
            <ArtistEvolutionChart rows={data.artist_evolution_activity} topN={5} />
          </section>
        )}

        <div className="grid grid-cols-1 gap-10 lg:grid-cols-2">
          <section>
            <SectionHeader title="Top genres" />
            <YearTopGenres genres={data.top_genres ?? []} limit={12} />
          </section>
          <section>
            <SectionHeader
              title="Most listened release decades"
              hint={`When the music ${
                isOwn ? "you" : username
              } played was first released.`}
            />
            {data.most_listened_year ? (
              <DecadesChart data={data.most_listened_year} mode="decade" />
            ) : (
              <p className="text-muted-foreground text-sm">
                No release-year data.
              </p>
            )}
          </section>
        </div>

        <section>
          <SectionHeader title="Top artists" />
          <TopArtistsList artists={data.top_artists ?? []} />
        </section>

        <section>
          {(() => {
            const yimTracks = (data.top_recordings ?? []).map((r) => ({
              track_name: r.track_name ?? "Unknown track",
              recording_mbid: r.recording_mbid ?? null,
              artist_name: r.artist_name ?? "Unknown artist",
              artist_mbids: r.artist_mbids,
              release_name: r.release_name ?? null,
              release_mbid: r.release_mbid ?? null,
              listen_count: r.listen_count,
              caa_id: r.caa_id ?? null,
              caa_release_mbid: r.caa_release_mbid ?? null,
            }));
            const parachordTracks: ParachordTrack[] = yimTracks.map((t) => ({
              title: t.track_name,
              artist: t.artist_name,
              ...(t.release_name ? { album: t.release_name } : {}),
            }));
            const title = `Year in Music ${year} — Top tracks`;
            return (
              <>
                <SectionHeader title="Top tracks" />
                <div className="mb-4 flex items-center gap-2">
                  <OpenInParachordButton
                    kind="playlist"
                    tracks={parachordTracks}
                    title={title}
                  />
                  <TrackListActionsMenu
                    title={title}
                    tracks={parachordTracks}
                    triggerLabel="YIM top tracks actions"
                  />
                </div>
                <TopTracksList tracks={yimTracks} />
              </>
            );
          })()}
        </section>

        <section>
          <SectionHeader title="Top albums" />
          <TopAlbumsGrid albums={data.top_release_groups ?? []} />
        </section>

        {data.new_releases_of_top_artists && data.new_releases_of_top_artists.length > 0 && (
          <section>
            <SectionHeader
              title={`New releases from ${possessive} top artists`}
              hint={`${data.new_releases_of_top_artists.length} albums dropped in ${year}.`}
            />
            <NewReleasesGrid releases={data.new_releases_of_top_artists} />
          </section>
        )}

        <section>
          <SectionHeader title="Year-end playlists" />
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <YimPlaylistCard
              playlist={data["playlist-top-discoveries-for-year"] ?? null}
              badge="Top discoveries"
            />
            <YimPlaylistCard
              playlist={data["playlist-top-missed-recordings-for-year"] ?? null}
              badge="Top missed"
            />
          </div>
        </section>

        {similarUsers.length > 0 && (
          <section>
            <SectionHeader
              title={`Similar listeners in ${year}`}
              hint="Users with the most overlap this year."
              seeAllHref="/explore/similar-users"
            />
            <SimilarUsersList
              users={similarUsers}
              layout="grid"
              bskyAvatars={bskyAvatars}
            />
          </section>
        )}
      </div>
    </>
  );
}

function SectionHeader({
  title,
  hint,
  seeAllHref,
}: {
  title: string;
  hint?: string;
  seeAllHref?: string;
}) {
  return (
    <header className="mb-4 flex items-baseline justify-between gap-3">
      <h2 className="text-sm font-semibold tracking-wide uppercase">{title}</h2>
      <div className="flex items-baseline gap-3">
        {hint && (
          <p className="text-muted-foreground/70 hidden text-xs sm:block">
            {hint}
          </p>
        )}
        {seeAllHref && (
          <Link
            href={seeAllHref}
            className="text-muted-foreground hover:text-foreground text-xs underline-offset-4 hover:underline"
          >
            See all →
          </Link>
        )}
      </div>
    </header>
  );
}

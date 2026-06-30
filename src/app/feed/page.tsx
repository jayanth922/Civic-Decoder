import Link from "next/link";
import {
  getFeed,
  searchStories,
  getCityInfo,
  lastUpdated,
  type FeedItem,
} from "@/lib/civic";
import { currentUser } from "@clerk/nextjs/server";
import { DEFAULT_PREFS } from "@/lib/prefs";
import { getPrefs } from "@/lib/prefs.server";
import { topicLabel } from "@/lib/topics";
import { formatDate, relativeWhen, categoryMeta } from "@/lib/format";
import { DEFAULT_CITY_SLUG, paperName } from "@/lib/city";
import { Masthead } from "@/components/Masthead";
import { LeadStory, Story, Brief } from "@/components/Story";
import { AskBox } from "@/components/AskBox";
import { DigestSignup } from "@/components/DigestSignup";
import { StorySearch } from "@/components/StorySearch";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const prefs = (await getPrefs()) ?? DEFAULT_PREFS;
  const city = await getCityInfo(prefs.citySlug);
  return { title: paperName(city?.name ?? "Civic") };
}

/** Genuinely upcoming items: a meeting/decision date in the future, soonest first. */
function upcomingItems(items: FeedItem[]): FeedItem[] {
  const now = Date.now();
  return items
    .filter((i) => {
      const d = i.meeting_date ?? i.decided_at;
      return d ? new Date(d).getTime() >= now : false;
    })
    .sort(
      (a, b) =>
        new Date(a.meeting_date ?? a.decided_at!).getTime() -
        new Date(b.meeting_date ?? b.decided_at!).getTime(),
    )
    .slice(0, 5);
}

function reasonFor(item: FeedItem, interests: string[], district: string | null) {
  if (item.category && interests.includes(item.category)) {
    return `Surfaced for your interest in ${topicLabel(item.category)}`;
  }
  if (district && (item.affected_areas ?? []).includes(district)) {
    return `Affects your area (${district})`;
  }
  return null;
}

export default async function FeedPage({
  searchParams,
}: {
  searchParams: Promise<{
    category?: string;
    status?: string;
    area?: string;
    q?: string;
  }>;
}) {
  const sp = await searchParams;
  const prefs = (await getPrefs()) ?? DEFAULT_PREFS;
  const q = sp.q?.trim();
  const user = await currentUser();
  const userEmail = user?.primaryEmailAddress?.emailAddress ?? "";

  let items: FeedItem[] = [];
  let cityName = "San Leandro";
  let updated: string | null = null;
  let dbError = false;

  try {
    const city =
      (await getCityInfo(prefs.citySlug)) ??
      (await getCityInfo(DEFAULT_CITY_SLUG));
    if (city) cityName = city.name;
    const slug = city?.slug ?? prefs.citySlug;

    const [feed, ts] = await Promise.all([
      q
        ? searchStories(slug, q, 30)
        : getFeed({
            citySlug: slug,
            interests: prefs.interests,
            district: prefs.district,
            category: sp.category ?? null,
            status: sp.status ?? null,
            area: sp.area ?? null,
            limit: 40,
          }),
      lastUpdated(slug),
    ]);
    items = feed;
    updated = ts ? relativeWhen(ts) : null;
  } catch {
    dbError = true;
  }

  const [lead, ...rest] = items;
  const upcoming = upcomingItems(items);
  const activeCat = sp.category ?? null;

  return (
    <div className="min-h-screen pb-16">
      <Masthead
        cityName={cityName}
        edition={formatDate(new Date())}
        activeCategory={q ? null : activeCat}
        updated={updated}
      />

      <main className="mx-auto max-w-5xl px-4 pt-6">
        <div className="mb-5">
          <StorySearch initial={q ?? ""} />
        </div>

        {/* Edition context line */}
        <div className="sans mb-5 flex flex-wrap items-center justify-between gap-2 text-[12px] text-ink-faint">
          <span>
            {q ? (
              <>
                Search results for <strong className="text-ink">“{q}”</strong> ·{" "}
                <Link href="/feed" className="underline hover:text-ink">
                  clear
                </Link>
              </>
            ) : activeCat ? (
              <>
                The{" "}
                <strong style={{ color: categoryMeta(activeCat).accent }}>
                  {categoryMeta(activeCat).name}
                </strong>{" "}
                beat ·{" "}
                <Link href="/feed" className="underline hover:text-ink">
                  back to front page
                </Link>
              </>
            ) : user && prefs.interests.length > 0 ? (
              <>Your edition · {prefs.interests.map((i) => topicLabel(i)).join(" · ")}</>
            ) : user ? (
              <>
                Your edition ·{" "}
                <Link href="/onboarding" className="underline hover:text-ink">
                  add your beats
                </Link>
              </>
            ) : (
              <>
                The general edition ·{" "}
                <Link href="/onboarding" className="underline hover:text-ink">
                  sign in to personalize
                </Link>
              </>
            )}
          </span>
          <span>{items.length} stories</span>
        </div>

        {dbError ? (
          <Notice title="The press is offline">
            Database not reachable. Check <code>DATABASE_URL</code>.
          </Notice>
        ) : items.length === 0 ? (
          <Notice title={q ? "No stories matched" : "No stories in this edition"}>
            {q ? (
              <>
                Nothing found for “{q}”.{" "}
                <Link href="/feed" className="underline">
                  Back to the front page
                </Link>
                .
              </>
            ) : (
              <>This city has no decoded stories yet.</>
            )}
          </Notice>
        ) : (
          <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
            <div>
              {lead && !q && (
                <>
                  <LeadStory
                    item={lead}
                    reason={reasonFor(lead, prefs.interests, prefs.district)}
                  />
                  <div className="double-rule my-6" />
                </>
              )}
              <div className="col-rule">
                {(q ? items : rest).map((item) => (
                  <Story
                    key={item.id}
                    item={item}
                    reason={reasonFor(item, prefs.interests, prefs.district)}
                  />
                ))}
              </div>
            </div>

            <aside className="lg:border-l lg:border-rule lg:pl-6">
              <div className="lg:sticky lg:top-4">
                <AskBox citySlug={prefs.citySlug} />

                {upcoming.length > 0 && (
                  <div className="mt-6">
                    <h3 className="kicker border-b-2 border-ink pb-1 text-ink">
                      Coming up at City Hall
                    </h3>
                    <div className="col-rule mt-1">
                      {upcoming.map((item) => (
                        <Brief key={item.id} item={item} />
                      ))}
                    </div>
                  </div>
                )}

                <div className="mt-6">
                  <DigestSignup
                    citySlug={prefs.citySlug}
                    interests={prefs.interests}
                    defaultEmail={userEmail}
                  />
                </div>
              </div>
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}

function Notice({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="border-y-2 border-ink py-10 text-center">
      <h2 className="text-2xl font-semibold text-ink" style={{ fontVariant: "small-caps" }}>
        {title}
      </h2>
      <p className="sans mx-auto mt-2 max-w-md text-[13px] leading-relaxed text-ink-soft [&_code]:bg-paper-2 [&_code]:px-1">
        {children}
      </p>
    </div>
  );
}

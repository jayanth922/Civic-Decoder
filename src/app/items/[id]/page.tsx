import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@clerk/nextjs/server";
import { getItem, isSaved } from "@/lib/civic";
import { Nameplate } from "@/components/Masthead";
import { SectionKicker, StatusTag, AreaTag } from "@/components/Editorial";
import { AskBox } from "@/components/AskBox";
import { SaveButton } from "@/components/SaveButton";
import { formatDate } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const item = (await getItem(Number(id))) as { plain_title?: string; raw_title?: string } | null;
  const t = item?.plain_title ?? item?.raw_title;
  return { title: t ? `${t} — The Civic Decoder` : "The Civic Decoder" };
}

interface ItemRow {
  id: number;
  raw_title: string;
  plain_title: string | null;
  plain_summary: string | null;
  who_affected: string | null;
  affected_areas: string[] | null;
  action_items: string[] | null;
  status: string | null;
  category: string | null;
  decided_at: string | null;
  source_url: string | null;
  attachments: { name: string; url: string }[] | null;
  meeting_body: string | null;
  meeting_date: string | null;
  meeting_title: string | null;
  city_slug: string;
  city_name: string;
}

export default async function ItemPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const numId = Number(id);
  if (!Number.isFinite(numId)) notFound();

  const item = (await getItem(numId)) as ItemRow | null;
  if (!item) notFound();

  const { userId } = await auth();
  const saved = userId ? await isSaved(userId, item.id) : false;
  const areas = Array.isArray(item.affected_areas) ? item.affected_areas : [];
  const actions = Array.isArray(item.action_items) ? item.action_items : [];
  // Only browser-viewable PDFs (defensive — non-PDF links open as broken downloads).
  const docs = (Array.isArray(item.attachments) ? item.attachments : []).filter(
    (d) => /\.pdf$/i.test(d.url),
  );
  const headline = item.plain_title ?? item.raw_title;

  return (
    <div className="min-h-screen pb-16">
      {/* slim header */}
      <header className="mx-auto max-w-3xl px-4 pt-5">
        <div className="sans flex items-center justify-between border-b border-rule pb-1.5 text-[11px] uppercase tracking-wider text-ink-faint">
          <Link href="/feed" className="hover:text-ink">
            ← Front page
          </Link>
          <span>Personalized Civic Edition</span>
        </div>
        <div className="py-3">
          <Nameplate small cityName={item.city_name} />
        </div>
        <div className="double-rule" />
      </header>

      <main className="mx-auto max-w-3xl px-4 pt-6">
        <article>
          <SectionKicker category={item.category} />
          <h1 className="mt-2 text-[2.1rem] font-semibold leading-[1.1] tracking-tight text-ink sm:text-[2.6rem]">
            {headline}
          </h1>

          {/* byline */}
          <p className="sans mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-y border-rule py-2 text-[12px] text-ink-faint">
            <span>
              Decoded from the{" "}
              {item.meeting_body ?? "city"} record
            </span>
            {item.meeting_date && <span>· {formatDate(item.meeting_date)}</span>}
            <StatusTag status={item.status} />
          </p>

          <div className="mt-4">
            <SaveButton itemId={item.id} initialSaved={saved} />
          </div>

          {item.plain_summary && (
            <p className="dropcap mt-5 text-[1.15rem] leading-relaxed text-ink">
              {item.plain_summary}
            </p>
          )}

          {/* who it affects */}
          {item.who_affected && (
            <div className="mt-6 border-l-2 border-accent pl-4">
              <p className="kicker text-ink-faint">Who this affects</p>
              <p className="mt-1 text-[1.05rem] leading-relaxed text-ink">
                {item.who_affected}
              </p>
              {areas.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {areas.map((a) => (
                    <AreaTag key={a} area={a} />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* what you can do */}
          {actions.length > 0 && (
            <div className="mt-6 bg-paper-2 px-5 py-4 ring-1 ring-rule">
              <p className="kicker text-ink-faint">What you can do</p>
              <ul className="mt-2 space-y-1.5">
                {actions.map((a, i) => (
                  <li key={i} className="flex items-baseline gap-2 text-[15px] text-ink">
                    <span className="text-accent">▸</span>
                    {a}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* real documents on file */}
          {docs.length > 0 && (
            <div className="mt-6">
              <p className="kicker text-ink-faint">Documents on file</p>
              <ul className="mt-2 divide-y divide-rule border-y border-rule">
                {docs.map((d, i) => (
                  <li key={i}>
                    <a
                      href={d.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="sans flex items-center gap-2 py-2 text-[14px] text-ink-soft transition hover:text-accent"
                    >
                      <svg className="h-4 w-4 shrink-0 text-ink-faint" viewBox="0 0 20 20" fill="currentColor" aria-hidden>
                        <path fillRule="evenodd" d="M4 4a2 2 0 012-2h5.586A2 2 0 0113 2.586L16.414 6A2 2 0 0117 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4zm7 0v3a1 1 0 001 1h3l-4-4z" clipRule="evenodd" />
                      </svg>
                      <span className="underline-offset-2 hover:underline">{d.name}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* from the record — the verbatim title as published by the city */}
          <div className="mt-8 border-t border-rule pt-4">
            <p className="kicker text-ink-faint">As filed with the city</p>
            <p className="sans mt-2 text-[13px] leading-relaxed text-ink-soft">
              {item.raw_title}
            </p>
            {docs.length > 0 && (
              <p className="sans mt-2 text-[12px] text-ink-faint">
                The official documents for this item are listed above.
              </p>
            )}
          </div>
        </article>

        {/* scoped ask */}
        <div className="mt-10">
          <AskBox
            citySlug={item.city_slug}
            agendaItemId={item.id}
            title="Ask about this story"
            blurb="Questions answered only from this item's record."
          />
        </div>
      </main>
    </div>
  );
}

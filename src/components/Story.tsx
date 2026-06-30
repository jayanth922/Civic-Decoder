import Link from "next/link";
import type { FeedItem } from "@/lib/civic";
import { SectionKicker, StatusTag, AreaTag } from "./Editorial";
import { relativeWhen } from "@/lib/format";

function MetaRow({ item }: { item: FeedItem }) {
  return (
    <div className="sans mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-faint">
      <StatusTag status={item.status} />
      {item.meeting_body && <span>{item.meeting_body}</span>}
      <span>{relativeWhen(item.decided_at ?? item.meeting_date)}</span>
    </div>
  );
}

function Reason({ reason }: { reason?: string | null }) {
  if (!reason) return null;
  return (
    <p className="sans mt-2 text-[11px] italic text-ink-faint">— {reason}</p>
  );
}

/** LEAD: the top story — large headline, drop-capped deck. */
export function LeadStory({
  item,
  reason,
}: {
  item: FeedItem;
  reason?: string | null;
}) {
  const areas = Array.isArray(item.affected_areas) ? item.affected_areas : [];
  return (
    <article className="group">
      <Link href={`/items/${item.id}`} className="block">
        <SectionKicker category={item.category} />
        <h2 className="mt-1.5 text-3xl font-semibold leading-[1.08] tracking-tight text-ink group-hover:text-accent sm:text-[2.6rem]">
          {item.plain_title ?? item.raw_title}
        </h2>
        {item.plain_summary && (
          <p className="dropcap mt-3 text-[1.05rem] leading-relaxed text-ink-soft">
            {item.plain_summary}
          </p>
        )}
      </Link>
      {item.who_affected && (
        <p className="mt-3 text-[15px] leading-relaxed text-ink">
          <span className="kicker mr-1 text-ink-faint">Who it affects</span>
          {item.who_affected}
        </p>
      )}
      <div className="mt-2 flex flex-wrap gap-1.5">
        {areas.slice(0, 4).map((a) => (
          <AreaTag key={a} area={a} />
        ))}
      </div>
      <MetaRow item={item} />
      <Reason reason={reason} />
    </article>
  );
}

/** STANDARD: a column story — medium headline + 2-line deck. */
export function Story({
  item,
  reason,
}: {
  item: FeedItem;
  reason?: string | null;
}) {
  return (
    <article className="group py-4 first:pt-0">
      <Link href={`/items/${item.id}`} className="block">
        <SectionKicker category={item.category} />
        <h3 className="mt-1 text-[1.35rem] font-semibold leading-tight tracking-tight text-ink group-hover:text-accent">
          {item.plain_title ?? item.raw_title}
        </h3>
        {item.plain_summary && (
          <p className="mt-1.5 line-clamp-3 text-[15px] leading-relaxed text-ink-soft">
            {item.plain_summary}
          </p>
        )}
      </Link>
      <MetaRow item={item} />
      <Reason reason={reason} />
    </article>
  );
}

/** BRIEF: compact one-liner for the sidebar "In Brief" rail. */
export function Brief({ item }: { item: FeedItem }) {
  return (
    <Link href={`/items/${item.id}`} className="group block py-3 first:pt-0">
      <SectionKicker category={item.category} />
      <h4 className="mt-0.5 text-[15px] font-semibold leading-snug text-ink group-hover:text-accent">
        {item.plain_title ?? item.raw_title}
      </h4>
      <p className="sans mt-1 text-[11px] text-ink-faint">
        {relativeWhen(item.decided_at ?? item.meeting_date)}
      </p>
    </Link>
  );
}

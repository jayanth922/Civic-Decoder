import { categoryMeta, statusMeta } from "@/lib/format";

/** Colored section eyebrow, e.g. "HOUSING". */
export function SectionKicker({
  category,
  className = "",
}: {
  category?: string | null;
  className?: string;
}) {
  const m = categoryMeta(category);
  return (
    <span className={`kicker ${className}`} style={{ color: m.accent }}>
      {m.name}
    </span>
  );
}

/** Status as a small ruled tag, e.g. "ON THE AGENDA". */
export function StatusTag({ status }: { status?: string | null }) {
  const s = statusMeta(status);
  return (
    <span
      className="kicker inline-flex items-center gap-1.5"
      style={{ color: s.tone }}
    >
      <span
        className="inline-block h-[6px] w-[6px] rounded-full"
        style={{ background: s.tone }}
      />
      {s.label}
    </span>
  );
}

/** Neighborhood / area tag shown beneath a story. District codes (D4) get
 *  rendered as "District 4" and styled as a stronger, filled tag. */
export function AreaTag({ area }: { area: string }) {
  const dist = area.match(/^D(\d{1,2})$/);
  if (dist) {
    return (
      <span className="sans inline-flex items-center gap-1 border border-ink bg-ink px-1.5 py-0.5 text-[11px] font-medium text-paper">
        District {dist[1]}
      </span>
    );
  }
  return (
    <span className="sans inline-flex items-center gap-1 border border-rule px-1.5 py-0.5 text-[11px] text-ink-soft">
      {area}
    </span>
  );
}

/** A thin or thick horizontal rule. */
export function Rule({ thick = false }: { thick?: boolean }) {
  return (
    <hr className={thick ? "double-rule" : "border-t border-rule"} />
  );
}

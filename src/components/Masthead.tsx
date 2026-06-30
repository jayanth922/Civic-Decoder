import Link from "next/link";
import { TOPICS } from "@/lib/topics";
import { formatDate } from "@/lib/format";
import { paperName } from "@/lib/city";
import { CitySearch } from "./CitySearch";
import { AuthMenu } from "./AuthMenu";

export function Nameplate({
  small = false,
  cityName,
}: {
  small?: boolean;
  cityName?: string;
}) {
  const name = cityName ? paperName(cityName) : "The Civic Decoder";
  return (
    <Link href="/feed" className="block text-center">
      <span
        className={`block font-semibold uppercase tracking-tight text-ink ${
          small ? "text-2xl" : "text-4xl sm:text-6xl"
        }`}
        style={{ fontVariant: "small-caps", letterSpacing: small ? "0" : "-0.01em" }}
      >
        {name}
      </span>
    </Link>
  );
}

/**
 * Full masthead for the front page / article pages. The nameplate, edition line,
 * and beat nav all reflect the currently selected city.
 */
export function Masthead({
  cityName,
  edition,
  activeCategory,
  updated,
}: {
  cityName: string;
  edition?: string;
  activeCategory?: string | null;
  updated?: string | null;
}) {
  return (
    <header className="mx-auto max-w-5xl px-4 pt-6">
      {/* top edition line */}
      <div className="sans flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-rule pb-1.5 text-[11px] uppercase tracking-wider text-ink-faint">
        <span className="shrink-0">{edition ?? formatDate(new Date())}</span>
        {updated && (
          <span className="hidden items-center gap-1.5 sm:inline-flex">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
            Updated {updated}
          </span>
        )}
        <span className="flex items-center gap-3">
          <CitySearch />
          <AuthMenu />
        </span>
      </div>

      <div className="py-4">
        <Nameplate cityName={cityName} />
        <p
          className="mt-2 text-center text-[13px] italic text-ink-soft"
          style={{ fontFamily: "var(--font-serif)" }}
        >
          What your city government is about to do — decoded, and made personal.
        </p>
      </div>

      <div className="double-rule" />

      {/* section / beat nav */}
      <nav className="sans flex flex-wrap items-center justify-center gap-x-4 gap-y-1 border-b border-rule py-2 text-[11px] uppercase tracking-wider">
        <BeatLink label="Front Page" href="/feed" active={!activeCategory} />
        {TOPICS.filter((t) => t.slug !== "other").map((t) => (
          <BeatLink
            key={t.slug}
            label={t.label.split(" ")[0]}
            href={`/feed?category=${t.slug}`}
            active={activeCategory === t.slug}
          />
        ))}
      </nav>
    </header>
  );
}

function BeatLink({
  label,
  href,
  active,
}: {
  label: string;
  href: string;
  active?: boolean;
}) {
  return (
    <Link
      href={href}
      className={`transition-colors ${
        active
          ? "font-semibold text-ink underline decoration-accent decoration-2 underline-offset-4"
          : "text-ink-faint hover:text-ink"
      }`}
    >
      {label}
    </Link>
  );
}

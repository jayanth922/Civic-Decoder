import Link from "next/link";
import { Nameplate } from "@/components/Masthead";
import { formatDate } from "@/lib/format";

export default function Home() {
  return (
    <main className="min-h-screen pb-16">
      <div className="mx-auto max-w-4xl px-4 pt-6">
        {/* edition line + nameplate */}
        <div className="sans flex items-center justify-between border-b border-rule pb-1.5 text-[11px] uppercase tracking-wider text-ink-faint">
          <span>{formatDate(new Date())}</span>
          <span className="hidden sm:inline">Vol. 1 · The Inaugural Edition</span>
          <Link href="/feed" className="hover:text-ink">
            Read the edition →
          </Link>
        </div>
        <div className="py-5">
          <Nameplate />
          <p
            className="mt-2 text-center text-[14px] italic text-ink-soft"
            style={{ fontFamily: "var(--font-serif)" }}
          >
            What your city government is about to do — decoded, and made personal.
          </p>
        </div>
        <div className="double-rule" />

        {/* hero: lead manifesto + stats rail */}
        <div className="grid gap-8 pt-8 lg:grid-cols-[1fr_260px]">
          <section>
            <span className="kicker text-accent">The case for this paper</span>
            <h1 className="mt-2 text-4xl font-semibold leading-[1.05] tracking-tight text-ink sm:text-5xl">
              Your city hall still meets every week. The paper that covered it
              is gone.
            </h1>
            <p className="dropcap mt-4 text-[1.1rem] leading-relaxed text-ink-soft">
              Every week your city council decides things that change your rent,
              your commute, and your neighborhood — in language no one has time
              to read. As local newsrooms vanish, those decisions go unwatched.
              The Decoder reads the public record for you, rewrites each item in
              plain English, and puts what affects <em>you</em> on the front
              page. Then you can ask it anything — and every answer comes
              straight from the record, with sources.
            </p>

            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                href="/onboarding"
                className="sans border-2 border-ink bg-ink px-6 py-3 text-[13px] font-semibold uppercase tracking-wider text-paper transition hover:bg-accent hover:border-accent"
              >
                Set your edition →
              </Link>
              <Link
                href="/feed"
                className="sans border-2 border-ink px-6 py-3 text-[13px] font-semibold uppercase tracking-wider text-ink transition hover:bg-paper-2"
              >
                Read today&apos;s front page
              </Link>
            </div>
          </section>

          {/* stats rail */}
          <aside className="lg:border-l lg:border-rule lg:pl-6">
            <h2 className="kicker border-b-2 border-ink pb-1 text-ink">
              By the numbers
            </h2>
            <dl className="col-rule mt-1">
              {[
                ["1,800+", "U.S. communities are now “news deserts” with little local reporting."],
                ["~20%", "Typical local-election turnout — the decisions closest to home draw the least attention."],
                ["100%", "of what we print is traceable to a real, citable city record."],
              ].map(([stat, label]) => (
                <div key={stat} className="py-3 first:pt-0">
                  <dt className="text-3xl font-semibold tracking-tight text-ink">
                    {stat}
                  </dt>
                  <dd className="sans mt-1 text-[12px] leading-relaxed text-ink-soft">
                    {label}
                  </dd>
                </div>
              ))}
            </dl>
          </aside>
        </div>

        {/* how it's made */}
        <div className="double-rule mt-10" />
        <section className="grid gap-6 py-8 sm:grid-cols-3">
          {[
            ["I", "We read the record", "Council agendas, minutes, and budgets, pulled straight from the city's public system."],
            ["II", "We decode it", "Each item becomes a plain-language story: what it means, and who it affects."],
            ["III", "You get what matters", "A front page ranked to your neighborhood and beats — plus ask anything, with sources."],
          ].map(([n, t, d]) => (
            <div key={n}>
              <span className="sans text-[12px] font-bold text-accent">{n}.</span>
              <h3 className="mt-1 text-xl font-semibold tracking-tight text-ink">
                {t}
              </h3>
              <p className="sans mt-1 text-[13px] leading-relaxed text-ink-soft">
                {d}
              </p>
            </div>
          ))}
        </section>

        <footer className="border-t border-rule pt-5 text-center">
          <p className="sans text-[11px] uppercase tracking-wider text-ink-faint">
            Built for H0: Hack the Zero Stack · Next.js on Vercel · Amazon Aurora
            PostgreSQL (pgvector) · Bedrock
          </p>
        </footer>
      </div>
    </main>
  );
}

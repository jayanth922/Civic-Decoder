"use client";

import { useState, useTransition } from "react";
import { TOPICS } from "@/lib/topics";
import { districtsFor } from "@/lib/city";
import { savePrefs } from "@/app/actions";
import { Nameplate } from "@/components/Masthead";
import { CitySearch } from "@/components/CitySearch";

export function OnboardingForm({
  citySlug,
  cityName,
  state,
  districtCount,
  initialDistrict,
  initialInterests,
}: {
  citySlug: string;
  cityName: string;
  state: string;
  districtCount: number;
  initialDistrict: string | null;
  initialInterests: string[];
}) {
  const [district, setDistrict] = useState<string | null>(initialDistrict);
  const [interests, setInterests] = useState<string[]>(initialInterests);
  const [pending, startTransition] = useTransition();
  const districts = districtsFor(districtCount);

  function toggle(slug: string) {
    setInterests((prev) =>
      prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug],
    );
  }

  function submit() {
    startTransition(() => {
      savePrefs({ citySlug, district, interests });
    });
  }

  return (
    <main className="min-h-screen">
      <div className="mx-auto max-w-2xl px-4 pt-6">
        <div className="sans flex items-center justify-between gap-3 border-b border-rule pb-1.5 text-[11px] uppercase tracking-wider text-ink-faint">
          <span>Subscriber Setup</span>
          <CitySearch redirectTo="/onboarding" />
        </div>
        <div className="py-3">
          <Nameplate small cityName={cityName} />
        </div>
        <div className="double-rule" />

        <div className="pt-8">
          <h1 className="text-4xl font-semibold leading-tight tracking-tight text-ink">
            Set your edition
          </h1>
          <p className="mt-2 text-[1.05rem] italic leading-relaxed text-ink-soft">
            Tell us your corner of {cityName} and the beats you follow. We&apos;ll
            put the stories that affect you on the front page.
          </p>

          <Section n="I" title="Your city">
            <div className="flex items-center gap-3">
              <span className="sans border-2 border-ink bg-ink px-4 py-2 text-[13px] font-semibold uppercase tracking-wider text-paper">
                {cityName}
                {state ? `, ${state}` : ""}
              </span>
              <span className="sans text-[12px] italic text-ink-faint">
                use “Change city” up top to switch
              </span>
            </div>
          </Section>

          {districts.length > 0 && (
            <Section n="II" title="Your district" optional>
              <p className="sans mb-2 text-[12px] text-ink-faint">
                Boosts items affecting your part of the city.
              </p>
              <div className="flex flex-wrap gap-1.5">
                {districts.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDistrict((c) => (c === d ? null : d))}
                    className={`sans border px-3 py-1.5 text-[13px] transition ${
                      district === d
                        ? "border-ink bg-ink text-paper"
                        : "border-rule-strong text-ink-soft hover:border-ink"
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </Section>
          )}

          <Section n={districts.length > 0 ? "III" : "II"} title="Your beats">
            <p className="sans mb-2 text-[12px] text-ink-faint">
              Pick the topics you want on your front page.
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {TOPICS.filter((t) => t.slug !== "other").map((t) => {
                const active = interests.includes(t.slug);
                return (
                  <button
                    key={t.slug}
                    type="button"
                    onClick={() => toggle(t.slug)}
                    className={`sans border px-3 py-2.5 text-left text-[14px] transition ${
                      active
                        ? "border-ink bg-paper-2 text-ink ring-1 ring-ink"
                        : "border-rule text-ink-soft hover:border-ink"
                    }`}
                  >
                    <span className="mr-1.5">{t.emoji}</span>
                    {t.label}
                  </button>
                );
              })}
            </div>
          </Section>

          <button
            onClick={submit}
            disabled={pending}
            className="sans mt-8 w-full border-2 border-ink bg-ink py-3.5 text-[13px] font-semibold uppercase tracking-wider text-paper transition hover:bg-accent hover:border-accent disabled:opacity-50"
          >
            {pending ? "Setting the type…" : "Print my edition →"}
          </button>
          <p className="sans mt-3 text-center text-[11px] text-ink-faint">
            Saved to your account — your edition syncs across devices.
          </p>
        </div>
      </div>
    </main>
  );
}

function Section({
  n,
  title,
  optional,
  children,
}: {
  n: string;
  title: string;
  optional?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-8 border-t border-rule pt-5">
      <h2 className="mb-3 flex items-baseline gap-2">
        <span className="sans text-[12px] font-bold text-accent">{n}.</span>
        <span className="text-xl font-semibold tracking-tight text-ink">{title}</span>
        {optional && (
          <span className="sans text-[11px] uppercase tracking-wider text-ink-faint">
            optional
          </span>
        )}
      </h2>
      {children}
    </section>
  );
}

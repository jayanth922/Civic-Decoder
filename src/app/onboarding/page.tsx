import Link from "next/link";
import { auth } from "@clerk/nextjs/server";
import { getCityInfo } from "@/lib/civic";
import { getPrefs } from "@/lib/prefs.server";
import { DEFAULT_CITY_SLUG } from "@/lib/city";
import { OnboardingForm } from "@/components/OnboardingForm";
import { SignInPrompt } from "@/components/SignInPrompt";
import { Nameplate } from "@/components/Masthead";

export const dynamic = "force-dynamic";

export default async function Onboarding() {
  const { userId } = await auth();

  // Personalization is login-only.
  if (!userId) {
    return (
      <main className="min-h-screen">
        <div className="mx-auto max-w-2xl px-4 pt-6">
          <div className="sans flex items-center justify-between border-b border-rule pb-1.5 text-[11px] uppercase tracking-wider text-ink-faint">
            <Link href="/" className="hover:text-ink">
              ← The Civic Decoder
            </Link>
            <span>Your edition</span>
          </div>
          <div className="py-3">
            <Nameplate small />
          </div>
          <div className="double-rule" />
          <div className="pt-10">
            <h1 className="text-3xl font-semibold tracking-tight text-ink">
              Make it yours
            </h1>
            <p className="mt-2 text-[1.05rem] italic text-ink-soft">
              Sign in to choose your beats and district — your personalized
              edition then follows you across devices.
            </p>
            <div className="mt-6">
              <SignInPrompt message="Sign in to personalize your edition." />
            </div>
            <p className="sans mt-4 text-[12px] text-ink-faint">
              No account?{" "}
              <Link href="/feed" className="underline hover:text-ink">
                Keep reading the general edition
              </Link>{" "}
              — no login needed.
            </p>
          </div>
        </div>
      </main>
    );
  }

  const prefs = await getPrefs();
  const city =
    (await getCityInfo(prefs.citySlug)) ??
    (await getCityInfo(DEFAULT_CITY_SLUG));

  return (
    <OnboardingForm
      citySlug={city?.slug ?? prefs.citySlug}
      cityName={city?.name ?? "your city"}
      state={city?.state ?? ""}
      districtCount={city?.district_count ?? 0}
      initialDistrict={prefs.district}
      initialInterests={prefs.interests}
    />
  );
}

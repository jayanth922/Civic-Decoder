import Link from "next/link";
import { auth } from "@clerk/nextjs/server";
import { getSavedItems } from "@/lib/civic";
import { Nameplate } from "@/components/Masthead";
import { Story } from "@/components/Story";
import { SignInPrompt } from "@/components/SignInPrompt";

export const dynamic = "force-dynamic";

export default async function SavedPage() {
  const { userId } = await auth();
  const items = userId ? await getSavedItems(userId) : [];

  return (
    <div className="min-h-screen pb-16">
      <header className="mx-auto max-w-3xl px-4 pt-5">
        <div className="sans flex items-center justify-between border-b border-rule pb-1.5 text-[11px] uppercase tracking-wider text-ink-faint">
          <Link href="/feed" className="hover:text-ink">
            ← Front page
          </Link>
          <span>Your saved stories</span>
        </div>
        <div className="py-3">
          <Nameplate small />
        </div>
        <div className="double-rule" />
      </header>

      <main className="mx-auto max-w-3xl px-4 pt-8">
        <h1 className="text-3xl font-semibold tracking-tight text-ink">
          Saved stories
        </h1>

        {!userId ? (
          <div className="mt-6">
            <SignInPrompt message="Sign in to save stories and follow them across devices." />
          </div>
        ) : items.length === 0 ? (
          <p className="sans mt-4 text-[14px] text-ink-soft">
            You haven&apos;t saved anything yet. Open a story and tap{" "}
            <span className="font-semibold">☆ Save story</span>.{" "}
            <Link href="/feed" className="underline hover:text-ink">
              Back to the front page
            </Link>
            .
          </p>
        ) : (
          <div className="col-rule mt-4">
            {items.map((item) => (
              <Story key={item.id} item={item} />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

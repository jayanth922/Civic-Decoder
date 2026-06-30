"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/** Semantic search over a city's stories (distinct from the Q&A "Ask"). */
export function StorySearch({ initial = "" }: { initial?: string }) {
  const [q, setQ] = useState(initial);
  const router = useRouter();

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const v = q.trim();
        router.push(v ? `/feed?q=${encodeURIComponent(v)}` : "/feed");
      }}
      className="flex items-center gap-2 border border-rule-strong bg-paper-2 px-3 py-2"
    >
      <svg className="h-3.5 w-3.5 shrink-0 text-ink-faint" viewBox="0 0 20 20" fill="currentColor" aria-hidden>
        <path fillRule="evenodd" d="M9 3.5a5.5 5.5 0 100 11 5.5 5.5 0 000-11zM2 9a7 7 0 1112.45 4.39l3.08 3.08a1 1 0 01-1.42 1.42l-3.08-3.08A7 7 0 012 9z" clipRule="evenodd" />
      </svg>
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search stories — e.g. tenant fees, bike lanes"
        className="sans w-full bg-transparent text-[13px] text-ink outline-none placeholder:text-ink-faint/70"
      />
    </form>
  );
}

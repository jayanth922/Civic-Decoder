"use client";

import { useState } from "react";

export function DigestSignup({
  citySlug,
  interests,
  defaultEmail = "",
}: {
  citySlug: string;
  interests: string[];
  defaultEmail?: string;
}) {
  const [email, setEmail] = useState(defaultEmail);
  const [state, setState] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [msg, setMsg] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    setState("loading");
    try {
      const res = await fetch("/api/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), citySlug, interests }),
      });
      const data = await res.json();
      if (data.ok) {
        setState("done");
        setMsg("You're on the list — the weekly digest is rolling out soon.");
      } else {
        setState("error");
        setMsg(data.error ?? "Couldn't sign you up.");
      }
    } catch {
      setState("error");
      setMsg("Something went wrong.");
    }
  }

  return (
    <div className="border-t border-rule pt-4">
      <h3 className="kicker text-ink">The weekly digest · coming soon</h3>
      <p className="sans mt-1 text-[12px] leading-snug text-ink-soft">
        Join the waitlist for a weekly email of new decisions on your beats.
      </p>
      {state === "done" ? (
        <p className="sans mt-2 text-[12px] text-emerald-700">{msg}</p>
      ) : (
        <form onSubmit={submit} className="mt-2 flex items-center gap-2 border-b border-ink pb-1">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@email.com"
            className="sans w-full bg-transparent py-1 text-[13px] text-ink outline-none placeholder:text-ink-faint/70"
          />
          <button
            type="submit"
            disabled={state === "loading"}
            className="sans shrink-0 text-[11px] font-semibold uppercase tracking-wider text-ink hover:text-accent disabled:opacity-40"
          >
            {state === "loading" ? "…" : "Join"}
          </button>
        </form>
      )}
      {state === "error" && (
        <p className="sans mt-1.5 text-[12px] text-accent">{msg}</p>
      )}
    </div>
  );
}

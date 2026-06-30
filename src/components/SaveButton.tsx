"use client";

import { useState } from "react";
import { SignInButton, useUser } from "@clerk/nextjs";

const baseCls =
  "sans inline-flex items-center gap-1.5 border border-ink px-3 py-1.5 text-[12px] font-semibold uppercase tracking-wider transition";

export function SaveButton({
  itemId,
  initialSaved,
}: {
  itemId: number;
  initialSaved: boolean;
}) {
  const { isSignedIn, isLoaded } = useUser();
  const [saved, setSaved] = useState(initialSaved);
  const [busy, setBusy] = useState(false);

  if (!isLoaded) return null;

  if (!isSignedIn) {
    return (
      <SignInButton mode="modal">
        <button className={`${baseCls} text-ink hover:bg-ink hover:text-paper`}>
          ☆ Save story
        </button>
      </SignInButton>
    );
  }

  async function toggle() {
    setBusy(true);
    const next = !saved;
    try {
      const res = await fetch("/api/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          agendaItemId: itemId,
          action: next ? "save" : "unsave",
        }),
      });
      const data = await res.json();
      if (res.ok) setSaved(data.saved);
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      onClick={toggle}
      disabled={busy}
      className={
        saved
          ? `${baseCls} bg-ink text-paper hover:bg-accent hover:border-accent disabled:opacity-50`
          : `${baseCls} text-ink hover:bg-ink hover:text-paper disabled:opacity-50`
      }
    >
      {saved ? "★ Saved" : "☆ Save story"}
    </button>
  );
}

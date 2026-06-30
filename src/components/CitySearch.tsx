"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { setCity } from "@/app/actions";

interface City {
  slug: string;
  name: string;
  state: string | null;
  items: number;
}

export function CitySearch({ redirectTo = "/feed" }: { redirectTo?: string } = {}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [cities, setCities] = useState<City[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [pending, start] = useTransition();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open && cities.length === 0) {
      fetch("/api/cities")
        .then((r) => r.json())
        .then((d) => setCities(d.cities ?? []))
        .catch(() => {});
    }
  }, [open, cities.length]);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const matches = cities.filter((c) =>
    `${c.name} ${c.state ?? ""}`.toLowerCase().includes(q.toLowerCase()),
  );
  const exact = cities.some((c) => c.name.toLowerCase() === q.trim().toLowerCase());

  function pick(slug: string) {
    setStatus(null);
    start(() => setCity(slug, redirectTo));
  }

  async function addCity() {
    const name = q.trim();
    if (!name) return;
    setAdding(true);
    setStatus(`Setting up ${name}… reading its records, this can take ~30s.`);
    try {
      const res = await fetch("/api/add-city", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const data = await res.json();
      if (data.ok) {
        setStatus(`Loaded ${data.name ?? name}. Opening…`);
        pick(data.slug);
      } else {
        setStatus(data.error ?? "Couldn't set up that city.");
      }
    } catch {
      setStatus("Something went wrong. Try again.");
    } finally {
      setAdding(false);
    }
  }

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className="uppercase tracking-wider text-ink-faint transition hover:text-ink"
      >
        Change city ▾
      </button>

      {open && (
        <div className="absolute right-0 z-30 mt-2 w-72 border-2 border-ink bg-paper-2 p-3 text-left shadow-xl">
          <p className="kicker mb-2 text-ink-faint">Read another city&apos;s paper</p>
          <input
            autoFocus
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setStatus(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !exact && q.trim()) addCity();
            }}
            placeholder="Type a city, e.g. Stockton"
            className="sans w-full border border-rule-strong bg-paper px-2.5 py-2 text-[13px] normal-case tracking-normal text-ink outline-none focus:border-ink"
          />

          <div className="mt-2 max-h-56 overflow-auto">
            {matches.map((c) => (
              <button
                key={c.slug}
                onClick={() => pick(c.slug)}
                disabled={pending}
                className="sans flex w-full items-center justify-between px-1 py-1.5 text-left text-[13px] normal-case tracking-normal text-ink hover:bg-paper disabled:opacity-50"
              >
                <span>
                  {c.name}
                  {c.state ? `, ${c.state}` : ""}
                </span>
                <span className="text-[10px] text-ink-faint">{c.items} stories</span>
              </button>
            ))}

            {q.trim() && !exact && (
              <button
                onClick={addCity}
                disabled={adding || pending}
                className="sans mt-1 w-full border border-ink px-2 py-2 text-left text-[13px] font-medium normal-case tracking-normal text-ink hover:bg-ink hover:text-paper disabled:opacity-50"
              >
                {adding ? "Setting up…" : `+ Set up “${q.trim()}”`}
              </button>
            )}
          </div>

          {status && (
            <p className="sans mt-2 text-[12px] normal-case leading-snug tracking-normal text-ink-soft">
              {status}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

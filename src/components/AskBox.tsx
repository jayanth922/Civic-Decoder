"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";

interface Source {
  n: number;
  agendaItemId: number | null;
  title: string;
  sourceUrl: string | null;
  distance: number;
}

const SUGGESTIONS = [
  "Is anything changing for renters?",
  "What's happening with traffic or roads?",
  "How is the city spending money?",
  "Any police oversight news?",
];

/** Render an answer, turning [1][2] into superscript footnote markers. */
function AnswerText({ text, streaming }: { text: string; streaming: boolean }) {
  const parts = text.split(/(\[\d+\])/g);
  return (
    <p className={`text-[1.15rem] leading-[1.7] text-ink ${streaming ? "caret" : ""}`}>
      {parts.map((part, i) => {
        const m = part.match(/^\[(\d+)\]$/);
        if (m) {
          return (
            <a key={i} href={`#src-${m[1]}`} className="footnote-ref">
              {m[1]}
            </a>
          );
        }
        return <span key={i}>{part}</span>;
      })}
    </p>
  );
}

export function AskBox({
  citySlug,
  agendaItemId,
  title = "Ask the Desk",
  blurb = "Put a question to the record. Every answer is drawn straight from real city documents — with sources.",
}: {
  citySlug: string;
  agendaItemId?: number | null;
  title?: string;
  blurb?: string;
}) {
  const [question, setQuestion] = useState("");
  const [open, setOpen] = useState(false);
  const [asked, setAsked] = useState("");
  const [loading, setLoading] = useState(false);
  const [answer, setAnswer] = useState("");
  const [sources, setSources] = useState<Source[]>([]);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // Lock body scroll while the reading overlay is open.
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  async function ask(q: string) {
    const query = q.trim();
    if (!query || busy.current) return;
    busy.current = true;
    setAsked(query);
    setOpen(true);
    setLoading(true);
    setError(null);
    setAnswer("");
    setSources([]);
    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ citySlug, question: query, agendaItemId }),
      });
      if (!res.body) throw new Error("No response stream");
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      let acc = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const evt = JSON.parse(line);
          if (evt.type === "sources") setSources(evt.sources);
          else if (evt.type === "delta") {
            acc += evt.text;
            setAnswer(acc);
          } else if (evt.type === "error") setError(evt.text);
        }
      }
    } catch (e) {
      setError((e as Error).message || "Something went wrong.");
    } finally {
      setLoading(false);
      busy.current = false;
    }
  }

  return (
    <>
      {/* Compact ask bar */}
      <section className="border-y-2 border-ink bg-paper-2 px-5 py-5">
        <div className="flex items-baseline justify-between">
          <h3 className="text-2xl font-semibold tracking-tight text-ink" style={{ fontVariant: "small-caps" }}>
            {title}
          </h3>
          <span className="kicker text-accent">Grounded in the record</span>
        </div>
        <p className="mt-1 text-[15px] italic leading-snug text-ink-soft">{blurb}</p>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            ask(question);
          }}
          className="mt-4 flex items-center gap-3 border-b-2 border-ink pb-1"
        >
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="e.g. Are rents going to be capped?"
            className="sans w-full bg-transparent py-1 text-[15px] text-ink outline-none placeholder:text-ink-faint/70"
          />
          <button
            type="submit"
            disabled={!question.trim()}
            className="sans shrink-0 text-[12px] font-semibold uppercase tracking-wider text-ink transition hover:text-accent disabled:opacity-40"
          >
            Ask ▸
          </button>
        </form>

        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              onClick={() => {
                setQuestion(s);
                ask(s);
              }}
              className="sans text-[12px] italic text-ink-faint underline-offset-2 hover:text-accent hover:underline"
            >
              {s}
            </button>
          ))}
        </div>
      </section>

      {/* Reading overlay */}
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/40 px-4 py-8 backdrop-blur-sm"
          onClick={() => setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Answer: ${asked}`}
            className="relative w-full max-w-2xl border-2 border-ink bg-paper shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* header */}
            <div className="flex items-start justify-between border-b border-rule px-6 py-4">
              <div>
                <span className="kicker text-accent">{title}</span>
                <p className="mt-1 text-[1.3rem] font-semibold leading-snug text-ink">
                  {asked}
                </p>
              </div>
              <button
                onClick={() => setOpen(false)}
                className="sans -mr-1 -mt-1 shrink-0 px-2 py-1 text-[18px] text-ink-faint hover:text-ink"
                aria-label="Close"
              >
                ✕
              </button>
            </div>

            {/* body */}
            <div className="px-6 py-5">
              {loading && !answer && (
                <div className="space-y-2">
                  <div className="h-3 w-3/4 animate-pulse bg-rule" />
                  <div className="h-3 w-full animate-pulse bg-rule" />
                  <div className="h-3 w-2/3 animate-pulse bg-rule" />
                </div>
              )}
              {error && <p className="sans text-[14px] text-accent">{error}</p>}
              {answer && <AnswerText text={answer} streaming={loading} />}

              {sources.length > 0 && !loading && (
                <div className="mt-6 border-t border-rule pt-4">
                  <p className="kicker mb-2 text-ink-faint">Sources</p>
                  <ol className="space-y-1.5">
                    {sources.map((s) => (
                      <li
                        key={s.n}
                        id={`src-${s.n}`}
                        className="flex items-baseline gap-2 text-[14px]"
                      >
                        <span className="sans text-[11px] font-bold text-accent">{s.n}</span>
                        {s.agendaItemId ? (
                          <Link
                            href={`/items/${s.agendaItemId}`}
                            className="text-ink-soft underline-offset-2 hover:text-accent hover:underline"
                            onClick={() => setOpen(false)}
                          >
                            {s.title}
                          </Link>
                        ) : (
                          <span className="text-ink-soft">{s.title}</span>
                        )}
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

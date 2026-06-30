"use client";

import { SignInButton } from "@clerk/nextjs";

export function SignInPrompt({ message }: { message: string }) {
  return (
    <div className="border-y-2 border-ink bg-paper-2 px-5 py-6 text-center">
      <p className="text-[1.05rem] italic text-ink-soft">{message}</p>
      <SignInButton mode="modal">
        <button className="sans mt-3 border-2 border-ink bg-ink px-5 py-2.5 text-[12px] font-semibold uppercase tracking-wider text-paper transition hover:bg-accent hover:border-accent">
          Sign in
        </button>
      </SignInButton>
    </div>
  );
}

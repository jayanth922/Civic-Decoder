"use client";

import Link from "next/link";
import { SignInButton, UserButton, useUser } from "@clerk/nextjs";

/** Sign-in link when logged out, "Saved" + avatar menu when logged in. */
export function AuthMenu() {
  const { isSignedIn, isLoaded } = useUser();
  if (!isLoaded) return null;
  return isSignedIn ? (
    <span className="flex items-center gap-3">
      <Link
        href="/onboarding"
        className="hidden uppercase tracking-wider text-ink-faint transition hover:text-ink sm:inline"
      >
        Edit edition
      </Link>
      <Link
        href="/saved"
        className="uppercase tracking-wider text-ink-faint transition hover:text-ink"
      >
        Saved
      </Link>
      <UserButton appearance={{ elements: { avatarBox: "h-5 w-5" } }} />
    </span>
  ) : (
    <span className="flex items-center gap-3">
      <Link
        href="/"
        className="uppercase tracking-wider text-ink-faint transition hover:text-ink"
      >
        About
      </Link>
      <SignInButton mode="modal">
        <button className="uppercase tracking-wider text-ink-faint transition hover:text-ink">
          Sign in
        </button>
      </SignInButton>
    </span>
  );
}

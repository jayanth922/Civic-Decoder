import type { Metadata } from "next";
import { Newsreader, Geist } from "next/font/google";
import { ClerkProvider } from "@clerk/nextjs";
import "./globals.css";

// Editorial serif for headlines/decks; sans for labels, kickers, UI chrome.
const serif = Newsreader({
  variable: "--font-serif",
  subsets: ["latin"],
  style: ["normal", "italic"],
  display: "swap",
});

const sans = Geist({
  variable: "--font-sans",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "The Civic Decoder — your local government, decoded",
  description:
    "A personalized broadsheet that decodes what your city council is about to do, and how it affects you. Grounded in real city records.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <ClerkProvider>
      <html
        lang="en"
        className={`${serif.variable} ${sans.variable} h-full`}
        data-scroll-behavior="smooth"
      >
        <body className="min-h-full">{children}</body>
      </html>
    </ClerkProvider>
  );
}

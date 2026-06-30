import { clerkMiddleware } from "@clerk/nextjs/server";

// Clerk attaches auth to every request; all routes stay public (no login wall).
export default clerkMiddleware();

export const config = {
  matcher: [
    // Skip static files and Next internals; run on everything else + APIs.
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};

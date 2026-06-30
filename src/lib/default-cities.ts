/**
 * The cities the app guarantees on its own — no manual seeding required.
 *
 * The refresh engine (`/api/refresh`, run daily by Vercel Cron) ensures every
 * city below exists, populates it if empty, and keeps it current. Users can add
 * any other Legistar city on the fly; those persist too. This list is just the
 * always-present default set.
 */
export interface DefaultCity {
  slug: string;
  name: string;
  state: string;
  legistarClient: string;
  districtCount: number;
}

export const DEFAULT_CITIES: DefaultCity[] = [
  { slug: "san-leandro", name: "San Leandro", state: "CA", legistarClient: "sanleandro", districtCount: 6 },
  { slug: "oakland", name: "Oakland", state: "CA", legistarClient: "oakland", districtCount: 7 },
  { slug: "stockton", name: "Stockton", state: "CA", legistarClient: "stockton", districtCount: 6 },
  { slug: "salinas", name: "Salinas", state: "CA", legistarClient: "salinas", districtCount: 6 },
];

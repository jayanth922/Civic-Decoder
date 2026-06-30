/**
 * City helpers (client-safe — constants/pure functions only).
 *
 * The product is multi-city and dynamic: the "current city" comes from the
 * user's choice (cookie) and is looked up in the `cities` table at request
 * time. There is no single pinned city. This module only holds the default
 * landing city and small pure helpers.
 */

/** City shown by default before the user picks one. */
export const DEFAULT_CITY_SLUG = "san-leandro";

export interface CityInfo {
  slug: string;
  name: string;
  state: string | null;
  districtCount: number;
  legistarClient?: string | null;
}

/** Masthead name, e.g. "The San Leandro Decoder". */
export function paperName(cityName: string): string {
  return `The ${cityName} Decoder`;
}

/** District codes for a city, e.g. ["D1".."D6"]; [] when unknown. */
export function districtsFor(count: number): string[] {
  return Array.from({ length: Math.max(0, count) }, (_, i) => `D${i + 1}`);
}

/** Known council-district counts for cities we pre-load (0 = unknown). */
export const KNOWN_DISTRICT_COUNTS: Record<string, number> = {
  sanleandro: 6,
  sanjose: 10,
  oakland: 7,
  stockton: 6,
  salinas: 6,
  sfgov: 11,
};

/** Turn a typed city name into a slug, e.g. "San Leandro" -> "san-leandro". */
export function citySlugify(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

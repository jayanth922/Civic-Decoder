/** Client-safe preference types + constants (no server-only imports). */
import { DEFAULT_CITY_SLUG } from "./city";

export interface Prefs {
  citySlug: string;
  district: string | null;
  interests: string[];
}

export const DEFAULT_PREFS: Prefs = {
  citySlug: DEFAULT_CITY_SLUG,
  district: null,
  interests: [],
};

export const PREFS_COOKIE = "civic_prefs";

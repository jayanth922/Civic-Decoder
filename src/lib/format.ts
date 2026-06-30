/** Presentation helpers for the broadsheet — editorial accents, status, dates. */

// Each "beat" (section) gets a restrained editorial ink accent.
export const CATEGORY_META: Record<
  string,
  { name: string; accent: string }
> = {
  housing: { name: "Housing", accent: "#9a3412" },
  transit: { name: "Transit", accent: "#1d4e6e" },
  parks: { name: "Parks & Environment", accent: "#2f5d3a" },
  safety: { name: "Public Safety", accent: "#7a1f2b" },
  taxes: { name: "Budget & Taxes", accent: "#5b4699" },
  schools: { name: "Schools & Youth", accent: "#3a4ba0" },
  business: { name: "Business", accent: "#1f6b6b" },
  other: { name: "City Hall", accent: "#57534e" },
};

export function categoryMeta(cat?: string | null) {
  return CATEGORY_META[cat ?? "other"] ?? CATEGORY_META.other;
}

export const STATUS_META: Record<string, { label: string; tone: string }> = {
  passed: { label: "Passed", tone: "#2f5d3a" },
  failed: { label: "Failed / Withdrawn", tone: "#7a1f2b" },
  scheduled: { label: "On the agenda", tone: "#9a3412" },
  proposed: { label: "Proposed", tone: "#1d4e6e" },
  deferred: { label: "Deferred", tone: "#57534e" },
  informational: { label: "For information", tone: "#57534e" },
};

export function statusMeta(status?: string | null) {
  return STATUS_META[status ?? "informational"] ?? STATUS_META.informational;
}

export function formatDate(value?: string | Date | null): string {
  if (!value) return "";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", {
    weekday: "short",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

export function shortDate(value?: string | Date | null): string {
  if (!value) return "";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function relativeWhen(value?: string | Date | null): string {
  if (!value) return "";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "";
  const days = Math.round((d.getTime() - Date.now()) / 86400000);
  if (days === 0) return "Today";
  if (days > 0 && days <= 30) return `In ${days} day${days === 1 ? "" : "s"}`;
  if (days < 0 && days >= -45) return `${-days} day${days === -1 ? "" : "s"} ago`;
  return shortDate(d);
}

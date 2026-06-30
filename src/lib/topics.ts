/** Interest taxonomy shared by ingestion (categorization) and onboarding (UI). */
export const TOPICS = [
  { slug: "housing", label: "Housing & Rent", emoji: "🏠" },
  { slug: "transit", label: "Transit & Roads", emoji: "🚌" },
  { slug: "parks", label: "Parks & Environment", emoji: "🌳" },
  { slug: "safety", label: "Public Safety", emoji: "🚓" },
  { slug: "taxes", label: "Taxes & Budget", emoji: "💵" },
  { slug: "schools", label: "Schools & Youth", emoji: "🎓" },
  { slug: "business", label: "Business & Permits", emoji: "🏢" },
  { slug: "other", label: "Other", emoji: "📋" },
] as const;

export type TopicSlug = (typeof TOPICS)[number]["slug"];

export const TOPIC_SLUGS = TOPICS.map((t) => t.slug) as TopicSlug[];

export function topicLabel(slug: string): string {
  return TOPICS.find((t) => t.slug === slug)?.label ?? slug;
}

export function topicEmoji(slug: string): string {
  return TOPICS.find((t) => t.slug === slug)?.emoji ?? "📋";
}

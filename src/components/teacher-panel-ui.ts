/**
 * Pure helpers for the teacher panel: roster filters in the query string and
 * the tag chips editor. Framework-free so they can be unit tested.
 */

export const CLASS_LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;
export const MAX_TAGS = 10;
export const MAX_TAG_LENGTH = 24;
export const MAX_WEEKLY_GOAL = 2000;

export interface RosterFilters {
  classId: string;
  level: string;
  tag: string;
}

type ParamSource = { get(name: string): string | null };

/** Read `?class=&level=&tag=`; unknown levels are ignored. */
export function parseRosterFilters(params: ParamSource): RosterFilters {
  const level = (params.get("level") ?? "").trim();
  return {
    classId: (params.get("class") ?? "").trim(),
    level: (CLASS_LEVELS as readonly string[]).includes(level) ? level : "",
    tag: (params.get("tag") ?? "").trim(),
  };
}

/** Link to the students tab with only the non-empty filters. */
export function rosterHref(filters: Partial<RosterFilters> & { tab?: string } = {}): string {
  const params = new URLSearchParams();
  params.set("tab", filters.tab ?? "students");
  if (filters.classId?.trim()) params.set("class", filters.classId.trim());
  if (filters.level?.trim()) params.set("level", filters.level.trim());
  if (filters.tag?.trim()) params.set("tag", filters.tag.trim());
  return `/app/teach?${params.toString()}`;
}

/** Split typed or pasted text into tag tokens (comma or newline separated). */
export function splitTagInput(raw: string): string[] {
  return raw
    .split(/[,\n\r]+/)
    .map((part) => part.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

export type TagError = "" | "max" | "length";

/**
 * Add one or more tags (comma separated text or a list) to the chips, ignoring
 * duplicates case-insensitively, refusing tags over MAX_TAG_LENGTH characters
 * and stopping at MAX_TAGS.
 */
export function addTags(current: readonly string[], raw: string | readonly string[]): { tags: string[]; error: TagError } {
  const tags = [...current];
  const seen = new Set(tags.map((tag) => tag.toLocaleLowerCase()));
  const tokens = typeof raw === "string" ? splitTagInput(raw) : raw;
  let error: TagError = "";
  for (const item of tokens) {
    const tag = String(item).replace(/\s+/g, " ").trim();
    if (!tag) continue;
    if ([...tag].length > MAX_TAG_LENGTH) {
      if (!error) error = "length";
      continue;
    }
    const key = tag.toLocaleLowerCase();
    if (seen.has(key)) continue;
    if (tags.length >= MAX_TAGS) {
      error = "max";
      break;
    }
    tags.push(tag);
    seen.add(key);
  }
  return { tags, error };
}

/** Remove a tag case-insensitively. */
export function removeTag(current: readonly string[], tag: string): string[] {
  const key = tag.toLocaleLowerCase();
  return current.filter((item) => item.toLocaleLowerCase() !== key);
}

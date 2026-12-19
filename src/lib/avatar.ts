/** Fallback avatars: initials on a colour picked from the user's id. */

const PALETTE = ["#c4553d", "#5f7a61", "#d9a441", "#3d6e8f", "#a8487a", "#7a5f9a", "#2f7f7a", "#8a6a3d"];

export function initials(name: string): string {
  const clean = name.includes("@") ? name.slice(0, name.indexOf("@")) : name;
  const parts = clean
    .replace(/[._-]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "?";
  const letters = parts.length === 1 ? [...parts[0]].slice(0, 2) : [[...parts[0]][0], [...parts[1]][0]];
  return letters.join("").toUpperCase();
}

export function avatarColor(seed: string): string {
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0;
  return PALETTE[hash % PALETTE.length];
}

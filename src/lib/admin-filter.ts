/** Admin list filters: case, accents and ligatures do not matter (see fold.ts). */
import { matchesAnyFolded } from "./fold";

export interface UserFilterRow {
  email: string;
  displayName: string;
  fullName: string;
}

export interface AllowFilterRow {
  email: string;
  addedBy: string;
}

/** Main nickname shown for a user: the display name, else the part of the email before "@". */
const nickname = (user: UserFilterRow) => user.displayName.trim() || user.email.split("@")[0];

export function filterUsers<T extends UserFilterRow>(users: readonly T[], query: string): T[] {
  if (!query.trim()) return [...users];
  return users.filter((u) => matchesAnyFolded([u.email, nickname(u), u.displayName, u.fullName], query));
}

export function filterAllowlist<T extends AllowFilterRow>(items: readonly T[], query: string): T[] {
  if (!query.trim()) return [...items];
  return items.filter((item) => matchesAnyFolded([item.email, item.addedBy], query));
}

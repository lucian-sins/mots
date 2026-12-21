/** The group-page tab each form action comes from, so the redirect lands back where the user was. */
export const ACTION_TAB: Record<string, string> = {
  invite: "people",
  "cancel-invite": "people",
  member: "people",
  rename: "people",
  "share-deck": "decks",
  "feature-deck": "decks",
  challenge: "challenges",
};

/** Where a form post returns to: the group page, on the tab the action belongs to (the tab script reads the hash). */
export function groupBack(groupId: string, action: string | undefined): string {
  const tab = ACTION_TAB[action ?? ""];
  return `/app/groups/${groupId}${tab ? `#${tab}` : ""}`;
}

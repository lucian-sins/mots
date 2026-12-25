/**
 * Which bulk actions a card selection offers (proposal §f): viewers of a shared deck may only copy and export;
 * students who may add words to a class deck can also delete the ones they added.
 */

export type CardAction = "move" | "copy" | "export" | "delete" | "reset";

export const OWNER_ACTIONS: readonly CardAction[] = ["move", "copy", "export", "delete", "reset"];
export const ADDER_ACTIONS: readonly CardAction[] = ["copy", "export", "delete"];
export const VIEWER_ACTIONS: readonly CardAction[] = ["copy", "export"];

export function allowedCardActions(canEdit: boolean, canAdd = canEdit): readonly CardAction[] {
  return canEdit ? OWNER_ACTIONS : canAdd ? ADDER_ACTIONS : VIEWER_ACTIONS;
}

/** Decks a selection can go to: the user's own, other than this one, with the same direction. */
export function moveTargets<T extends { id: string; mode: string }>(decks: readonly T[], current: { id: string; mode: string }): T[] {
  return decks.filter((deck) => deck.id !== current.id && deck.mode === current.mode);
}

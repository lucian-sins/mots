/** Layout rules of the bulk-action bar (proposal §f): max 4 actions, destructive last, overflow to "Más". */

export const MAX_BAR_ACTIONS = 4;

export interface ActionLike {
  destructive?: boolean;
}

/**
 * Split actions into what the bar shows and what goes to the "Más" sheet.
 * Destructive actions are always last in the bar; when there are too many,
 * the extra non-destructive ones spill into `overflow` (before `more`).
 */
export function splitActions<T extends ActionLike>(
  actions: readonly T[],
  more: readonly T[] = [],
  max: number = MAX_BAR_ACTIONS,
): { bar: T[]; overflow: T[] } {
  const normal = actions.filter((action) => !action.destructive);
  const destructive = actions.filter((action) => action.destructive);
  const room = Math.max(0, max - destructive.length);
  const bar = [...normal.slice(0, room), ...destructive].slice(0, max);
  const overflow = [...normal.slice(room), ...destructive.slice(max), ...more];
  return { bar, overflow };
}

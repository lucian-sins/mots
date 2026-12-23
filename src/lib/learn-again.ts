/**
 * Classic cards that come back in the same session, by Anki's rules: a card due again within the
 * "learn ahead" limit is not finished. It is shown as soon as its time is up, before the cards that
 * have not been seen; when nothing else is left it is shown at once instead of making anybody wait.
 */

export const LEARN_AHEAD_MS = 20 * 60_000;

/** The wait an interval label stands for ("<1m", "12m") when the card comes back in this session; null for longer ones. */
export function comesBackIn(label: string): number | null {
  const minutes = /^(<?)(\d+)m$/.exec(label);
  if (!minutes) return null;
  const ms = minutes[1] ? 0 : Number(minutes[2]) * 60_000;
  return ms <= LEARN_AHEAD_MS ? ms : null;
}

/**
 * What the server decided about card `id` reaches the session: the card in play (`index`) gets its new
 * times, and one still in the pile its real due date, or leaves the pile when that is too far away.
 */
export function settle<I, T extends { id: string; backAt?: number; intervals: I }>(
  queue: readonly T[],
  index: number,
  id: string,
  answer: { intervals: I; due: number },
  now: number,
): T[] {
  return queue.flatMap((item, i) => {
    if (i < index || item.id !== id || item.backAt === undefined) return [item];
    if (i > index && answer.due - now > LEARN_AHEAD_MS) return [];
    return [{ ...item, intervals: answer.intervals, backAt: answer.due }];
  });
}

/** `rest` with the card to show now in front. `backAt` = when a returning card is due; the others have none. */
export function nextFirst<T extends { backAt?: number }>(rest: readonly T[], now: number): T[] {
  let pick = -1;
  rest.forEach((item, i) => {
    if (item.backAt === undefined) return;
    if (pick === -1 || item.backAt < (rest[pick].backAt ?? 0)) pick = i;
  });
  const fresh = rest.findIndex((item) => item.backAt === undefined);
  if (pick === -1 || (fresh !== -1 && (rest[pick].backAt ?? 0) > now)) pick = fresh;
  return pick === -1 ? [...rest] : [rest[pick], ...rest.filter((_, i) => i !== pick)];
}

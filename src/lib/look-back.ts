/** Looking back at the solved cards of a session (components/play/look-back.tsx): what it must not change or give away. */

/** The solved cards that can be looked at while `asked` is on the table: not its own earlier one, which shows the answer. */
export function earlierCards<T extends { ids: readonly string[] }>(solved: readonly T[], asked: string): T[] {
  return solved.filter((card) => !card.ids.includes(asked));
}

export interface Stopwatch {
  /** Milliseconds on this clock: only differences mean something. */
  now(): number;
  stop(): void;
  go(): void;
}

/**
 * The clock an answer is timed with. How fast a word was known decides when it comes back, so the
 * clock stands still while earlier cards are looked at.
 */
export function stopwatch(clock: () => number = Date.now): Stopwatch {
  let lost = 0;
  let stoppedAt: number | null = null;
  return {
    now: () => (stoppedAt ?? clock()) - lost,
    stop: () => {
      stoppedAt ??= clock();
    },
    go: () => {
      if (stoppedAt !== null) lost += clock() - stoppedAt;
      stoppedAt = null;
    },
  };
}

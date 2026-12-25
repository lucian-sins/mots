/** The signs of a shared streak (lib/shared-streaks.ts): two halves, the left one mine and the right one theirs. */
import { ICON_PATHS } from "./ui/icons";

interface Halves {
  me: boolean;
  they: boolean;
}

const OPEN = ["M28.34 61.78A30 30 0 0 1 28.34 2.22", "M35.66 2.22A30 30 0 0 1 35.66 61.78"];
const CLOSED = ["M32 62A30 30 0 0 1 32 2", "M32 2A30 30 0 0 1 32 62"];

/** The ring around a face: it closes when both have practised today. */
export function PairRing({ me, they }: Halves) {
  const [left, right] = me && they ? CLOSED : OPEN;
  return (
    <svg class="pair-arc" viewBox="0 0 64 64" width="64" height="64" fill="none" stroke-width="3.5" stroke-linecap="round" aria-hidden="true" focusable="false">
      <path d={left} class={me ? "is-on" : undefined} pathLength={1} />
      <path d={right} class={they ? "is-on" : undefined} pathLength={1} />
    </svg>
  );
}

/** One day of the week: whole with a check, half, empty, or forgiven. */
export function DayMark({ me, they, forgiven }: Halves & { forgiven: boolean }) {
  return (
    <svg viewBox="0 0 28 28" width="28" height="28" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
      {me && they ? (
        <>
          <circle cx="14" cy="14" r="12" class="pair-fill" />
          <path d="M8.8 14.4l3.5 3.5 7-7.3" stroke="#fff" stroke-width="2.4" />
        </>
      ) : (
        <>
          <circle cx="14" cy="14" r="11.25" class="pair-line" />
          {forgiven ? <path d={ICON_PATHS.snow} class="pair-snow" transform="translate(6.2 6.2) scale(.65)" /> : null}
          {me && !forgiven ? <path d="M14 2a12 12 0 0 0 0 24z" class="pair-fill" /> : null}
          {they && !forgiven ? <path d="M14 2a12 12 0 0 1 0 24z" class="pair-fill" /> : null}
        </>
      )}
    </svg>
  );
}

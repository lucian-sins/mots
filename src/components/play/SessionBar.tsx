import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { fmt } from "../../i18n";
import { go } from "../../lib/go";
import { comboTier } from "../../lib/motion";
import { deflate, wobble } from "../../lib/moves";
import { DeckTile, type DeckTileDeck } from "../DeckTile";
import { Icon } from "../ui/icons";
import { useCountUp } from "./fx";

interface Props {
  exitHref: string;
  exitLabel: string;
  /** 0–100; leave out when there is no progress to show (loading, summary). */
  progress?: number;
  /** Accessible name of the bar. */
  progressLabel: string;
  xp?: number;
  /** Localised "{xp} XP" template. */
  xpTemplate: string;
  /** Extra badges (lives) before the XP. */
  badges?: preact.ComponentChildren;
  /** Live combo: the counter shows from x3, wobbles on each increase and deflates when it breaks. */
  combo?: number;
  /** When the last answer was heard (performance.now()): the counter jumps with its chime. */
  comboAt?: number;
  /** Localised "Combo ×{n}" template (screen readers). */
  comboTemplate?: string;
}

function ComboChip({ combo, at, template }: { combo: number; at?: number; template: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const last = useRef(combo);
  const jump = useRef<{ big: boolean; at: number } | null>(null);
  const [shown, setShown] = useState(combo >= 3 ? combo : 0);
  // Once the counter (which may have just appeared) is on the page.
  useLayoutEffect(() => {
    const now = jump.current;
    if (!now || !ref.current) return;
    jump.current = null;
    wobble(ref.current, now.big, now.at);
  });
  useEffect(() => {
    const before = last.current;
    last.current = combo;
    if (combo >= 3) {
      if (combo > before) jump.current = { big: comboTier(combo) > comboTier(before), at: Math.max(at ?? 0, performance.now()) };
      setShown(combo);
      return;
    }
    if (before >= 3) {
      const done = deflate(ref.current);
      const timer = setTimeout(() => setShown(0), done ? 240 : 0);
      return () => clearTimeout(timer);
    }
  }, [combo]);
  if (!shown) return null;
  return (
    <span ref={ref} class={`combo-chip tier-${comboTier(shown)}`}>
      <span class="sr-only">{fmt(template, { n: shown })}</span>
      <Icon name="flame" size={18} />
      <span aria-hidden="true">{shown}</span>
    </span>
  );
}

/**
 * Top row of an immersive session: ✕ (always the same exit), progress bar, XP.
 * `Esc` does the same as ✕. No confirmation: every answer is already saved.
 */
export function SessionBar({ exitHref, exitLabel, progress, xp, xpTemplate, badges, progressLabel, combo = 0, comboAt, comboTemplate = "×{n}" }: Props) {
  const xpShown = useCountUp(xp ?? 0);
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented || event.isComposing) return;
      go(exitHref);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [exitHref]);

  return (
    <div class="session-bar">
      <a class="session-exit" href={exitHref} aria-label={exitLabel} title={exitLabel}>
        <Icon name="close" size={26} />
      </a>
      {progress === undefined ? (
        <span class="session-spacer" />
      ) : (
        <div class="session-progress" role="progressbar" aria-label={progressLabel} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
          <span style={{ transform: `translateX(${progress - 100}%)` }} />
        </div>
      )}
      {(badges || xp !== undefined) && (
        <span class="session-badges">
          {badges}
          <ComboChip combo={combo} at={comboAt} template={comboTemplate} />
          {xp !== undefined && <span class="session-xp">{fmt(xpTemplate, { xp: xpShown })}</span>}
        </span>
      )}
    </div>
  );
}

interface EyebrowProps {
  tile?: DeckTileDeck;
  title: string;
  /** "3 de 10": always readable, whatever the length of the title. */
  place?: string;
  /** There is an earlier card to look at. */
  back?: () => void;
  backLabel: string;
}

/** "‹ [tile] DECK · 3 de 10" under the bar. */
export function SessionEyebrow({ tile, title, place, back, backLabel }: EyebrowProps) {
  return (
    <p class="session-eyebrow">
      {back && (
        // Silent: the card that comes back is heard. It leaves the keyboard to the field that is being written in.
        <button type="button" class="session-back" aria-label={backLabel} title={backLabel} data-sound="" onMouseDown={(e) => e.preventDefault()} onClick={back}>
          <Icon name="arrow-left" size={20} />
        </button>
      )}
      {tile && <DeckTile deck={tile} size={24} />}
      <span class="session-eyebrow-text">{title}</span>
      {place && <span class="session-eyebrow-place">· {place}</span>}
    </p>
  );
}

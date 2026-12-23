import { useEffect, useRef, useState } from "preact/hooks";
import { fmt } from "../../i18n";
import { comboTier, deflate, wobble } from "../../lib/motion";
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
  /** Extra badges (lives) before the XP pill. */
  badges?: preact.ComponentChildren;
  /** Live combo: the counter shows from x3, wobbles on each increase and deflates when it breaks. */
  combo?: number;
  /** Localised "Combo ×{n}" template (screen readers). */
  comboTemplate?: string;
}

function ComboChip({ combo, template }: { combo: number; template: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const last = useRef(0);
  const [shown, setShown] = useState(combo >= 3 ? combo : 0);
  useEffect(() => {
    const before = last.current;
    last.current = combo;
    if (combo >= 3) {
      setShown(combo);
      if (combo > before) wobble(ref.current, comboTier(combo) > comboTier(before));
      return;
    }
    if (before >= 3) {
      const done = deflate(ref.current);
      const timer = setTimeout(() => setShown(0), done ? 260 : 0);
      return () => clearTimeout(timer);
    }
  }, [combo]);
  if (!shown) return null;
  return (
    <span ref={ref} class={`combo-chip tier-${comboTier(shown)}`}>
      <span class="sr-only">{fmt(template, { n: shown })}</span>
      <span aria-hidden="true">🔥 {shown}</span>
    </span>
  );
}

/**
 * Top row of an immersive session: ✕ (always the same exit), progress bar, XP.
 * `Esc` does the same as ✕. No confirmation: every answer is already saved.
 */
export function SessionBar({ exitHref, exitLabel, progress, xp, xpTemplate, badges, progressLabel, combo = 0, comboTemplate = "×{n}" }: Props) {
  const xpShown = useCountUp(xp ?? 0);
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented || event.isComposing) return;
      window.location.assign(exitHref);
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
          <span style={{ width: `${progress}%` }} />
        </div>
      )}
      {(badges || xp !== undefined) && (
        <span class="session-badges">
          {badges}
          <ComboChip combo={combo} template={comboTemplate} />
          {xp !== undefined && <span class="session-xp">{fmt(xpTemplate, { xp: xpShown })}</span>}
        </span>
      )}
    </div>
  );
}

/** "[tile] DECK · 3 de 10" under the bar. */
export function SessionEyebrow({ tile, text }: { tile?: DeckTileDeck; text: string }) {
  return (
    <p class="session-eyebrow">
      {tile && <DeckTile deck={tile} size={24} />}
      <span class="session-eyebrow-text">{text}</span>
    </p>
  );
}

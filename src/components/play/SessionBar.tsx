import { useEffect } from "preact/hooks";
import { fmt } from "../../i18n";
import { DeckTile, type DeckTileDeck } from "../DeckTile";
import { Icon } from "../ui/icons";

interface Props {
  exitHref: string;
  exitLabel: string;
  /** 0–100; leave out when there is no progress to show (loading, summary). */
  progress?: number;
  xp?: number;
  /** Localised "{xp} XP" template. */
  xpTemplate: string;
  /** Extra badges (lives, combo) before the XP pill. */
  badges?: preact.ComponentChildren;
}

/**
 * Top row of an immersive session: ✕ (always the same exit), progress bar, XP.
 * `Esc` does the same as ✕. No confirmation: every answer is already saved.
 */
export function SessionBar({ exitHref, exitLabel, progress, xp, xpTemplate, badges }: Props) {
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
        <div class="session-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
          <span style={{ width: `${progress}%` }} />
        </div>
      )}
      {(badges || xp !== undefined) && (
        <span class="session-badges">
          {badges}
          {xp !== undefined && <span class="session-xp">{fmt(xpTemplate, { xp })}</span>}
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

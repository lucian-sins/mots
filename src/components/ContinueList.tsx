import { useEffect, useState } from "preact/hooks";
import { fmt, type Dict } from "../i18n";
import type { ContinueRow } from "../lib/study-options";
import { DeckTile } from "./DeckTile";
import { Icon } from "./ui/icons";
import { toast } from "./ui/toast";

interface Props {
  rows: ContinueRow[];
  /** Home: just the newest session as one line. */
  compact?: boolean;
  locale: string;
  modeNames: Record<string, { name: string }>;
  labels: Dict["studyMode"];
}

function ago(iso: string, locale: string): string {
  const minutes = Math.round((Date.parse(iso) - Date.now()) / 60_000);
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  if (Math.abs(minutes) < 60) return rtf.format(Math.min(minutes, 0), "minute");
  if (Math.abs(minutes) < 1440) return rtf.format(Math.round(minutes / 60), "hour");
  return rtf.format(Math.round(minutes / 1440), "day");
}

/** Unfinished sessions: deck, game, progress, "Continuar" and a discard ✕ with undo. */
export default function ContinueList({ rows: initial, compact = false, locale, modeNames, labels }: Props) {
  const [rows, setRows] = useState(initial);

  // "✕" in a session sends you here with ?saved=1.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (compact || url.searchParams.get("saved") !== "1") return;
    toast(labels.saved);
    url.searchParams.delete("saved");
    window.history.replaceState(window.history.state, "", url);
  }, []);

  function post(body: Record<string, unknown>) {
    return fetch("/api/study/sessions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  }

  async function discard(row: ContinueRow) {
    setRows((list) => list.filter((r) => r.session.id !== row.session.id));
    await post({ op: "discard", id: row.session.id }).catch(() => undefined);
    toast(labels.discarded, {
      actionLabel: labels.undo,
      onAction: () => {
        setRows((list) => [row, ...list].sort((a, b) => b.session.updatedAt.localeCompare(a.session.updatedAt)));
        void post({ op: "save", ...row.session }).catch(() => undefined);
      },
    });
  }

  const shown = compact ? rows.slice(0, 1) : rows;
  if (shown.length === 0) return null;
  return (
    <section class={compact ? "continue-list continue-list-compact" : "continue-list"} aria-label={labels.continueTitle}>
      {!compact && <h2 class="picker-label">{labels.continueTitle}</h2>}
      {shown.map((row) => {
        const { session, deck } = row;
        const total = session.cardIds.length;
        const name = deck?.name ?? labels.allDecks;
        const mode = modeNames[session.mode].name;
        const title = compact ? fmt(labels.continueRow, { deck: name, mode, done: session.position, total }) : name;
        return (
          <div class="continue-row" key={session.id}>
            {deck ? <DeckTile deck={deck} size={44} /> : <span class="deck-tile deck-tile-all" style={{ "--tile": "44px" }} aria-hidden="true"><img class="inline-icon" src="/icons/set/sparkles.webp" alt="" /></span>}
            <div class="continue-main">
              <span class="continue-title">{title}</span>
              {!compact && <span class="continue-meta">{`${mode} · ${session.position}/${total} · ${ago(session.updatedAt, locale)}`}</span>}
              <span
                class="continue-bar"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={total}
                aria-valuenow={session.position}
                aria-label={labels.resume}
              >
                <span style={{ width: `${Math.round((session.position / Math.max(1, total)) * 100)}%` }} />
              </span>
            </div>
            <a class="btn-primary btn-sm" href={`/app/study/play?resume=${session.id}`}>{labels.resume}</a>
            <button type="button" class="continue-discard" data-sound="trash" aria-label={labels.discard} title={labels.discard} onClick={() => void discard(row)}>
              <Icon name="close" size={22} />
            </button>
          </div>
        );
      })}
    </section>
  );
}

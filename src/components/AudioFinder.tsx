import { useEffect, useState } from "preact/hooks";
import { fmt, type Dict } from "../i18n";
import { refreshWhenCalm } from "../lib/go";
import { onOpenTrigger } from "./ui/api";
import { toast } from "./ui/toast";

/** Fired by the deck menu's "Buscar audios que faltan". */
export const FIND_AUDIO_EVENT = "mots:find-audio";

interface Props {
  deckId: string;
  /** Cards that may be looked up again now (not checked for 7 days). */
  retryable: number;
  labels: Pick<Dict["audio"], "finding" | "foundSome" | "foundNone" | "findFailed">;
}

interface Batch {
  processed: number;
  remaining: number;
  found: number;
  checked: number;
}

/**
 * Looks for the native recordings a deck still lacks. Quietly in the background (cards not
 * checked for 7 days, a couple per request), or with progress when an editor asks
 * ("Buscar audios que faltan" in the menu, or the recording chip in the deck header).
 */
export default function AudioFinder({ deckId, retryable, labels }: Props) {
  const [left, setLeft] = useState<number | null>(null);

  useEffect(() => {
    let running = false;
    /** The deck page was left: the search stops with it. */
    let gone = false;
    async function run(manual: boolean) {
      if (running) return;
      running = true;
      // "Search now" looks at every card not checked since this moment; the quiet run keeps the 7-day window.
      const body = manual ? JSON.stringify({ before: new Date().toISOString() }) : undefined;
      let found = 0;
      let failures = 0;
      let unreachable = false;
      if (manual) setLeft(retryable);
      try {
        while (!gone) {
          let data: Batch;
          try {
            const response = await fetch(`/api/decks/${deckId}/audio`, { method: "POST", body, headers: { "Content-Type": "application/json" } });
            if (!response.ok) throw new Error(String(response.status));
            data = (await response.json()) as Batch;
          } catch {
            if (++failures >= 3) break;
            continue;
          }
          found += data.found;
          if (manual) setLeft(data.remaining);
          // Nothing was checked: Wikimedia Commons is out of reach, going on would only repeat it.
          if (data.processed > 0 && data.checked === 0) {
            unreachable = true;
            break;
          }
          if (data.remaining === 0 || data.processed === 0) break;
        }
      } finally {
        running = false;
        if (manual && !gone) {
          setLeft(null);
          if (unreachable || failures >= 3) toast(labels.findFailed);
          else toast(found > 0 ? fmt(labels.foundSome, { n: found }) : labels.foundNone);
          if (found > 0) {
            setTimeout(() => {
              if (!gone) refreshWhenCalm();
            }, 1200);
          }
        }
      }
    }
    const manual = () => void run(true);
    window.addEventListener(FIND_AUDIO_EVENT, manual);
    const off = onOpenTrigger("find-audio", manual);
    if (retryable > 0) void run(false);
    return () => {
      gone = true;
      window.removeEventListener(FIND_AUDIO_EVENT, manual);
      off();
    };
  }, [deckId]);

  if (left === null) return null;
  return (
    <p class="enrich-status" role="status">
      <span class="enrich-dot" aria-hidden="true" />
      {fmt(labels.finding, { n: left })}
    </p>
  );
}

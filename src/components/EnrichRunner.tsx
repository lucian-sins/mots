import { useEffect, useState } from "preact/hooks";
import { fmt } from "../i18n";
import { refreshWhenCalm } from "../lib/go";

interface Props {
  deckId: string;
  pending: number;
  labels: { completing: string; completed: string };
  /** "verify" for members who may only view the deck: dictionary checks, nothing else. */
  endpoint?: "enrich" | "verify";
}

/** After "too many requests" (counted per minute) the next one waits this long. */
const PAUSE_MS = 15_000;

/** Completes pending cards in the background, a few per request, then refreshes. */
export default function EnrichRunner({ deckId, pending, labels, endpoint = "enrich" }: Props) {
  const [remaining, setRemaining] = useState(pending);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (pending === 0) return;
    let cancelled = false;
    let failures = 0;
    (async () => {
      let left = pending;
      while (!cancelled && left > 0 && failures < 3) {
        try {
          const response = await fetch(`/api/decks/${deckId}/${endpoint}`, { method: "POST" });
          if (response.status === 429) {
            await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
            continue;
          }
          if (!response.ok) {
            failures++;
            continue;
          }
          const data = (await response.json()) as { processed: number; remaining: number };
          left = data.remaining;
          setRemaining(left);
          if (data.processed === 0) break;
        } catch {
          failures++;
        }
      }
      if (!cancelled && left === 0) {
        setDone(true);
        setTimeout(() => {
          if (!cancelled) refreshWhenCalm();
        }, 900);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [deckId, pending, endpoint]);

  if (pending === 0) return null;
  return (
    <p class={`enrich-status ${done ? "is-done" : ""}`} role="status">
      <span class="enrich-dot" aria-hidden="true" />
      {done ? labels.completed : fmt(labels.completing, { n: remaining })}
    </p>
  );
}

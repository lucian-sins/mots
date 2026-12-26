import { useEffect, useState } from "preact/hooks";
import { fmt, plural, type Dict } from "../../i18n";
import { sfx } from "../../lib/sfx";
import { speakText, stopSpeaking } from "../../lib/speech";
import { useCountdown, useLiveGame } from "../live-state";
import { Icon } from "../ui/icons";

interface Props {
  id: string;
  title: string;
  className: string;
  /** "mesmots.app/live" */
  address: string;
  labels: Dict["teach"]["live"];
  someone: string;
}

const SHAPES = ["triangle", "diamond", "circle", "square"] as const;

/** The teacher's screen of a live game, made to be projected. */
export default function LiveHost({ id, title, className, address, labels, someone }: Props) {
  const { state, gone, send } = useLiveGame(id, false);
  const { ready, left } = useCountdown(state);
  const [busy, setBusy] = useState(false);
  const last = !!state && state.q === state.total - 1;

  useEffect(() => {
    // Only the language being learnt is ever said aloud.
    if (state?.phase === "done" && state.top.length > 0) sfx.fanfare();
    if (state?.phase !== "reveal" || !state.answer) return;
    void speakText(state.answer, state.learnt);
    // It is not heard over the next question.
    return () => stopSpeaking();
  }, [state?.phase, state?.q]);

  async function move(op: "next" | "reveal") {
    if (busy || !state) return;
    setBusy(true);
    await send({ op, q: state.q });
    setBusy(false);
  }

  const table = state && state.top.length > 0 && (
    <ol class="live-top">
      {state.top.map((row, i) => (
        <li key={i}><span class="tabular-nums">{i + 1}</span><span class="min-w-0 flex-1 truncate">{row.name || someone}</span><strong class="tabular-nums">{row.points}</strong></li>
      ))}
    </ol>
  );
  return (
    <div class="work live-host">
      <header class="work-top">
        <a href="/app/teach" class="work-exit" aria-label={labels.exit} onClick={() => void fetch(`/api/live/${id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: '{"op":"end"}', keepalive: true }).catch(() => undefined)}><Icon name="close" size={26} /></a>
        <p class="min-w-0 flex-1 truncate text-ink-soft">{title} · {className}</p>
        {state && state.q >= 0 && state.phase !== "done" && <p class="tabular-nums text-ink-soft">{fmt(labels.question, { n: state.q + 1, total: state.total })}</p>}
      </header>
      {state?.phase === "lobby" && (
        <div class="work-center" data-live="lobby">
          <p class="text-xl text-ink-soft">{labels.joinAt}</p>
          <p class="live-address">{address}</p>
          <p class="text-ink-soft">{labels.joinOr}</p>
          <p class="mt-4 font-display text-3xl" role="status">{state.players > 0 ? plural(labels.players, state.players) : labels.waiting}</p>
          <ul class="live-names">{state.names.map((name, i) => <li key={i} class="chip">{name || someone}</li>)}</ul>
          <button type="button" class="btn-primary" disabled={busy || state.players === 0} onClick={() => void move("next")}>{labels.begin}</button>
        </div>
      )}
      {state && (state.phase === "question" || state.phase === "reveal") && (
        <div class="work-question" data-live={state.phase}>
          {state.phase === "question" && <span class="live-clock" aria-hidden="true"><span style={{ transform: `scaleX(${left / (state.seconds * 1000)})` }}></span></span>}
          <h1 class="work-prompt" lang={state.lang}>{state.prompt}</h1>
          <div class="live-options">
            {ready <= 0 && state.options.map((option, i) => (
              <div key={option} lang={state.learnt} class={`live-option live-${i} ${state.phase === "reveal" ? (state.correct === i ? "is-mine" : "is-off") : ""}`}>
                <Icon name={SHAPES[i]} size={36} /> {option}
                {state.phase === "reveal" && <strong class="ml-auto tabular-nums">{state.counts[i] ?? 0}</strong>}
              </div>
            ))}
          </div>
          {state.phase === "question" && <p class="text-center text-ink-soft" role="status">{fmt(labels.answered, { n: state.answered, total: state.players })}</p>}
          {state.phase === "reveal" && table}
          <button type="button" class="btn-primary self-center" disabled={busy} onClick={() => void move(state.phase === "question" ? "reveal" : "next")}>
            {state.phase === "question" ? labels.show : last ? labels.finish : labels.next}
          </button>
        </div>
      )}
      {(state?.phase === "done" || gone) && (
        <div class="work-center" data-live="done">
          <h1 class="font-display text-5xl">{labels.podium}</h1>
          {table}
          <a class="btn-primary" href="/app/teach">{labels.exit}</a>
        </div>
      )}
    </div>
  );
}

import { useEffect, useState } from "preact/hooks";
import { fmt, type Dict } from "../i18n";
import { go } from "../lib/go";
import { buzz, sfx } from "../lib/sfx";
import { useCountdown, useLiveGame } from "./live-state";
import { Icon } from "./ui/icons";

interface Props {
  /** "" = no game yet: wait for one. */
  id: string;
  exitHref: string;
  labels: Dict["classWork"];
}

const SHAPES = ["triangle", "diamond", "circle", "square"] as const;

function Waiting({ labels }: { labels: Props["labels"] }) {
  useEffect(() => {
    const timer = window.setInterval(async () => {
      if (document.hidden) return;
      try {
        const { id } = (await (await fetch("/api/live/open", { cache: "no-store" })).json()) as { id?: string };
        if (id) go(`/app/live/${id}`, { replace: true });
      } catch {
        // offline: the next try
      }
    }, 3000);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <div class="work-center">
      <h1 class="font-display text-3xl">{labels.gameNone}</h1>
      <p class="text-ink-soft">{labels.gameNoneHint}</p>
    </div>
  );
}

function Game({ id, labels }: { id: string; labels: Props["labels"] }) {
  const { state, lost, gone, send } = useLiveGame(id, true);
  const { ready, left } = useCountdown(state);
  // The tap shows at once; the server's word replaces it.
  const [tapped, setTapped] = useState<{ q: number; choice: number } | null>(null);
  const choice = state?.me?.choice ?? (tapped && tapped.q === state?.q ? tapped.choice : null);
  const right = state?.phase === "reveal" && state.correct !== null && state.me?.choice === state.correct;

  useEffect(() => {
    if (state?.phase === "reveal" && state.me?.choice != null) {
      if (right) sfx.correct();
      else sfx.wrong();
      buzz(right ? "right" : "wrong");
    }
    if (state?.phase === "done") sfx.fanfare();
  }, [state?.phase, state?.q]);

  if (gone) return <Waiting labels={labels} />;
  if (!state) return <div class="work-center" aria-busy="true"></div>;
  const rank = state.me && <p class="live-rank">{fmt(labels.gameRank, { rank: state.me.rank, total: state.players, score: state.me.score })}</p>;
  return (
    <>
      {lost && <p class="notice notice-error" role="status">{labels.gameLost}</p>}
      {state.phase === "lobby" && (
        <div class="work-center" data-live="lobby">
          <h1 class="font-display text-4xl">{labels.gameIn}</h1>
          <p class="text-ink-soft">{labels.gameInHint}</p>
        </div>
      )}
      {state.phase === "question" && (
        <div class="work-question" data-live="question">
          <span class="live-clock" aria-hidden="true"><span style={{ transform: `scaleX(${left / (state.seconds * 1000)})` }}></span></span>
          <h1 class="work-prompt" lang={state.lang}>{state.prompt}</h1>
          {ready > 0 ? (
            <p class="text-center text-ink-soft">{labels.gameReady}</p>
          ) : (
            <div class="live-options">
              {state.options.map((option, i) => (
                <button
                  type="button"
                  key={option}
                  lang={state.learnt}
                  class={`live-option live-${i} ${choice === i ? "is-mine" : choice !== null ? "is-off" : ""}`}
                  disabled={choice !== null}
                  onClick={() => {
                    setTapped({ q: state.q, choice: i });
                    buzz("light");
                    void send({ op: "answer", q: state.q, choice: i }).then((ok) => {
                      if (!ok) setTapped(null);
                    });
                  }}
                >
                  <Icon name={SHAPES[i]} size={26} /> {option}
                </button>
              ))}
            </div>
          )}
          <p class="live-sent" role="status">{choice !== null && labels.gameSent}</p>
        </div>
      )}
      {state.phase === "reveal" && (
        <div class={`work-center live-verdict ${right ? "is-right" : ""}`} data-live="reveal" role="status">
          <h1 class="font-display text-4xl">{state.me?.choice == null ? labels.gameLate : right ? fmt(labels.gameRight, { n: state.me.points }) : labels.gameWrong}</h1>
          <p class="text-xl" lang={state.learnt}>{fmt(labels.gameAnswer, { answer: state.answer })}</p>
          {rank}
        </div>
      )}
      {state.phase === "done" && (
        <div class="work-center" data-live="done">
          <h1 class="font-display text-4xl">{labels.gameOver}</h1>
          {rank}
        </div>
      )}
    </>
  );
}

/** The student's phone in a live class game. */
export default function LivePlayer({ id, exitHref, labels }: Props) {
  return (
    <div class="work">
      <header class="work-top"><a href={exitHref} class="work-exit" aria-label={labels.exit}><Icon name="close" size={26} /></a></header>
      {id ? <Game id={id} labels={labels} /> : <Waiting labels={labels} />}
    </div>
  );
}

import { useEffect, useRef, useState } from "preact/hooks";
import type { LiveState } from "../lib/live-game";

/** How often each screen asks how the game goes. */
const EVERY_MS = 1000;

export type Seen = LiveState & { at: number };

/**
 * The state of a live game, asked for about once a second. Answers can cross on the way: only one asked
 * for after the last one shown replaces it. `send` posts something and shows the state that comes back.
 */
export function useLiveGame(id: string, joining: boolean) {
  const [state, setState] = useState<Seen | null>(null);
  const [lost, setLost] = useState(false);
  const [gone, setGone] = useState(false);
  const asked = useRef(0);
  const shown = useRef(0);
  const joined = useRef(!joining);

  async function call(body?: object): Promise<boolean> {
    const turn = ++asked.current;
    try {
      const response = await fetch(
        `/api/live/${id}`,
        body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { cache: "no-store" },
      );
      setLost(false);
      if (response.status === 404 || response.status === 401) setGone(true);
      if (!response.ok) return false;
      const next = (await response.json()) as LiveState;
      if (turn > shown.current) {
        shown.current = turn;
        setState({ ...next, at: performance.now() });
      }
      return true;
    } catch {
      setLost(true);
      return false;
    }
  }

  const over = gone || state?.phase === "done";
  useEffect(() => {
    if (over) return;
    let stopped = false;
    let timer = 0;
    const tick = async () => {
      if (!document.hidden) {
        if (joined.current) await call();
        else joined.current = await call({ op: "join" });
      }
      if (!stopped) timer = window.setTimeout(tick, EVERY_MS);
    };
    void tick();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [over]);

  return { state, lost, gone, send: call };
}

/** Milliseconds left of the question, counted down here between two answers of the server. */
export function useCountdown(state: Seen | null): { ready: number; left: number } {
  const [, draw] = useState(0);
  const running = state?.phase === "question";
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => draw((n) => n + 1), 200);
    return () => window.clearInterval(timer);
  }, [running]);
  if (!state || !running) return { ready: 0, left: 0 };
  const passed = performance.now() - state.at;
  return { ready: Math.max(0, state.readyMs - passed), left: Math.max(0, Math.min(state.seconds * 1000, state.leftMs - passed)) };
}

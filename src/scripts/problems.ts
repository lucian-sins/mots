/**
 * A script that breaks on somebody's device is told to the server (lib/problems.ts): once per problem,
 * five times at most while the page stays open. The head of the page (Base.astro) keeps what breaks before
 * this file has loaded.
 */
import { isNoise, missingFile } from "../lib/problem-noise";

const MOST = 5;
const told = new Set<string>();

function send(message: string, stack = ""): void {
  if (told.size >= MOST || told.has(message)) return;
  told.add(message);
  void fetch("/api/problem", {
    method: "POST",
    keepalive: true,
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: message.slice(0, 1000), stack: stack.slice(0, 4000), page: location.pathname, build: __MOTS_BUILD__ }),
  }).catch(() => undefined);
}

function tell(event: Event): void {
  const detail = (event as CustomEvent<{ error?: unknown; componentUrl?: string } | undefined>).detail;
  const error: unknown =
    event instanceof ErrorEvent ? (event.error ?? event.message) : event instanceof PromiseRejectionEvent ? event.reason : detail?.error;
  const message = error instanceof Error ? `${error.name}: ${error.message}` : typeof error === "string" ? error : "";
  const stack = error instanceof Error ? (error.stack ?? "") : "";
  if (!navigator.onLine || isNoise(message, stack)) return;
  const file = missingFile(message, detail?.componentUrl);
  if (file === null) return send(message, stack);
  // Part of the app did not arrive. A weak signal is nobody's fault; a file that is not there any more is ours.
  if (file) {
    void fetch(file, { cache: "no-store" })
      .then((response) => response.status === 404 && send(`Missing file: ${file.split("/").pop()!.split(".")[0]}`))
      .catch(() => undefined);
  }
}

const kept = (window as Window & { motsProblems?: Event[] }).motsProblems;
if (kept) {
  kept.forEach(tell);
  // The listeners in the head call `push` for each new one.
  kept.push = (...events) => (events.forEach(tell), 0);
}

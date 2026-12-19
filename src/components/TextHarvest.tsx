import { useMemo, useState } from "preact/hooks";
import { type Dict, fmt } from "../i18n";
import { contentWords } from "../lib/french";

interface Props {
  deckId: string;
  known: string[];
  labels: Dict["harvest"];
}

const MAX = 15;

export default function TextHarvest({ deckId, known, labels: t }: Props) {
  const knownSet = useMemo(() => new Set(known.map((k) => k.toLowerCase())), [known]);
  const [text, setText] = useState("");
  const [words, setWords] = useState<string[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ added: number; missing: string[] } | null>(null);
  const [error, setError] = useState("");

  function find() {
    const found = contentWords(text).filter((w) => !knownSet.has(w));
    setWords(found);
    setPicked([]);
    setResult(null);
  }

  function toggle(word: string) {
    setPicked((current) =>
      current.includes(word) ? current.filter((w) => w !== word) : current.length >= MAX ? current : [...current, word],
    );
  }

  async function add() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/decks/${deckId}/harvest`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ words: picked }),
      });
      const data = (await response.json()) as { added?: number; missing?: string[]; error?: string };
      if (!response.ok) {
        setError(data.error ?? "");
        return;
      }
      setResult({ added: data.added ?? 0, missing: data.missing ?? [] });
      setWords((current) => current?.filter((w) => !picked.includes(w)) ?? null);
      setPicked([]);
    } catch {
      setError("…");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div class="panel">
      <h2 class="font-display text-2xl">{t.title}</h2>
      <p class="mt-1 text-sm text-ink-soft">{t.intro}</p>
      <textarea
        class="input mt-3 h-28"
        value={text}
        onInput={(e) => setText((e.currentTarget as HTMLTextAreaElement).value)}
        placeholder={t.placeholder}
        lang="fr"
      />
      <button class="btn-ghost btn-sm mt-3" type="button" onClick={find} disabled={!text.trim()}>
        {t.find}
      </button>
      {words && words.length === 0 && <p class="mt-3 text-sm text-ink-soft">{t.none}</p>}
      {words && words.length > 0 && (
        <div class="mt-4">
          <p class="text-sm text-ink-soft">{t.pick}</p>
          <div class="mt-2 flex flex-wrap gap-2">
            {words.slice(0, 80).map((word) => (
              <button
                key={word}
                type="button"
                class={`word-chip ${picked.includes(word) ? "is-picked" : ""}`}
                onClick={() => toggle(word)}
                aria-pressed={picked.includes(word)}
                lang="fr"
              >
                {word}
              </button>
            ))}
          </div>
          <button class="btn-primary btn-sm mt-4" type="button" onClick={add} disabled={busy || picked.length === 0}>
            {busy ? t.adding : fmt(t.add, { n: picked.length })}
          </button>
        </div>
      )}
      {error && <p class="notice notice-error" role="alert">{error}</p>}
      {result && (
        <div class="notice notice-ok" role="status">
          {fmt(t.added, { n: result.added })}{" "}
          {result.missing.length > 0 && <span>{fmt(t.missing, { words: result.missing.join(", ") })} </span>}
          <a class="underline underline-offset-2" href={`/app/decks/${deckId}`}>{t.reload}</a>
        </div>
      )}
    </div>
  );
}

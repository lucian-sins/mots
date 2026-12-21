import { useState } from "preact/hooks";
import { type Dict, fmt } from "../i18n";

interface ImportResponse {
  added: number;
  skipped: number;
  errors: { line: number; reason: string }[];
}

interface Props {
  deckId: string;
  labels: Dict["import"];
}

export default function ImportPanel({ deckId, labels: t }: Props) {
  const [tsv, setTsv] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<ImportResponse | null>(null);

  async function onFile(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (file.size > 500_000) {
      setError(t.tooLarge);
      return;
    }
    setTsv(await file.text());
    setError("");
    setResult(null);
  }

  async function run(event: Event) {
    event.preventDefault();
    if (!tsv.trim()) {
      setError(t.empty);
      return;
    }
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const response = await fetch(`/api/decks/${deckId}/import`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tsv }),
      });
      const data = (await response.json()) as Partial<ImportResponse> & { error?: string };
      if (!response.ok) {
        setError(data.error ?? t.failed);
        return;
      }
      setResult(data as ImportResponse);
    } catch {
      setError(t.failedNetwork);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div class="rounded-card border border-line bg-white/70 p-6 shadow-card">
      <h2 class="font-display text-2xl">{t.title}</h2>
      <p class="mt-1 text-sm text-ink-soft">
        {fmt(t.intro, {
          format: "text → answer",
          header: "text / answer / source gender / target gender / IPA",
          legacy: "text / type / mode / translation",
        })}
      </p>

      <div class="mt-4 flex flex-wrap items-center gap-3 text-sm">
        <input
          type="file"
          accept=".tsv,.txt,text/tab-separated-values,text/plain"
          onChange={onFile}
          aria-label={t.fileLabel}
        />
        <span class="text-xs text-ink-soft">{t.or}</span>
      </div>

      <textarea
        class="input mt-3 h-36 font-mono text-sm"
        value={tsv}
        onInput={(event) => setTsv((event.currentTarget as HTMLTextAreaElement).value)}
        placeholder={"text\tanswer\tm\tm\t[ˈwɜːd]\nthe dog\tle chien"}
        spellcheck={false}
        aria-label={t.contentLabel}
      />

      <button class="btn-primary mt-3" type="button" onClick={run} disabled={busy}>
        {busy ? t.importing : t.importCards}
      </button>

      {error && (
        <p
          role="alert"
          class="mt-3 rounded-xl border border-terracotta/30 bg-terracotta/10 px-4 py-2 text-sm text-terracotta-deep"
        >
          {error}
        </p>
      )}

      {result && (
        <div class="mt-4 text-sm">
          <p
            role="status"
            class="rounded-xl border border-sage/30 bg-sage/10 px-4 py-2 text-sage-deep"
          >
            {fmt(t.result, { added: result.added, skipped: result.skipped })}{" "}
            <a class="underline underline-offset-2" href={`/app/decks/${deckId}`}>
              {t.reload}
            </a>
          </p>
          {result.errors.length > 0 && (
            <details class="mt-2" open>
              <summary class="cursor-pointer text-ink-soft">
                {fmt(result.errors.length === 1 ? t.lineSkippedOne : t.linesSkipped, {
                  n: result.errors.length,
                })}
              </summary>
              <ul class="mt-2 max-h-48 space-y-1 overflow-auto rounded-xl border border-line bg-paper/60 p-3 text-xs">
                {result.errors.slice(0, 100).map((issue, index) => (
                  <li key={index}>
                    {fmt(t.line, { line: issue.line, reason: issue.reason })}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </div>
  );
}

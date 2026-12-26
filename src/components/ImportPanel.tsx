import { useState } from "preact/hooks";
import { type Dict, fmt } from "../i18n";
import { type Lang, MODE_LANGS, type Mode } from "../lib/lang";

interface ImportResponse {
  added: number;
  skipped: number;
  errors: { line: number; reason: string }[];
}

interface Props {
  deckId: string;
  mode: Mode;
  langNames: Record<Lang, string>;
  labels: Dict["import"];
}

/** Two lines of a list, to see what is meant. */
const SAMPLE: Record<Lang, [string, string]> = {
  fr: ["le chat", "la maison"],
  es: ["el gato", "la casa"],
  en: ["the cat", "the house"],
  pt: ["o gato", "a casa"],
};

export default function ImportPanel({ deckId, mode, langNames, labels: t }: Props) {
  const { source, target } = MODE_LANGS[mode];
  const [tsv, setTsv] = useState("");
  const [fileName, setFileName] = useState("");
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
    setFileName(file.name);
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
    <div class="panel">
      <h2 class="font-display text-2xl">{t.title}</h2>
      <p class="mt-1 text-sm text-ink-soft">{fmt(t.intro, { source: langNames[source], target: langNames[target] })}</p>

      <textarea
        class="input import-list mt-3 h-36"
        value={tsv}
        onInput={(event) => setTsv((event.currentTarget as HTMLTextAreaElement).value)}
        placeholder={[0, 1].map((i) => `${SAMPLE[source][i]}\t${SAMPLE[target][i]}`).join("\n")}
        spellcheck={false}
        aria-label={t.contentLabel}
      />

      <div class="mt-2 flex items-center gap-3 text-sm">
        <label class="btn-ghost btn-sm file-btn">
          <input type="file" class="sr-only" accept=".tsv,.txt,text/tab-separated-values,text/plain" onChange={onFile} />
          {t.fileLabel}
        </label>
        <span class="min-w-0 truncate text-ink-soft">{fileName}</span>
      </div>
      <details class="more-options mt-1">
        <summary>{t.more}</summary>
        <p class="text-sm text-ink-soft">{t.moreBody}</p>
      </details>

      <button class="btn-primary mt-3 w-full" type="button" onClick={run} disabled={busy}>
        {busy ? t.importing : t.importCards}
      </button>

      {error && (
        <p
          role="alert"
          class="notice notice-error"
        >
          {error}
        </p>
      )}

      {result && (
        <div class="mt-4 text-sm">
          <p
            role="status"
            class="notice notice-ok"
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
              <ul class="mt-2 max-h-48 space-y-1 overflow-auto rounded-xl border border-line p-3 text-sm">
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

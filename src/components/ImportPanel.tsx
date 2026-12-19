import { useState } from "preact/hooks";

interface ImportResponse {
  added: number;
  skipped: number;
  errors: { line: number; reason: string }[];
}

interface Props {
  deckId: string;
}

export default function ImportPanel({ deckId }: Props) {
  const [tsv, setTsv] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<ImportResponse | null>(null);

  async function onFile(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (file.size > 500_000) {
      setError("That file is larger than 500 KB.");
      return;
    }
    setTsv(await file.text());
    setError("");
    setResult(null);
  }

  async function run(event: Event) {
    event.preventDefault();
    if (!tsv.trim()) {
      setError("Paste some TSV or choose a file first.");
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
        setError(data.error ?? "Import failed.");
        return;
      }
      setResult(data as ImportResponse);
    } catch {
      setError("Import failed — check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div class="rounded-card border border-line bg-white/70 p-6 shadow-card">
      <h2 class="font-display text-2xl">Import TSV</h2>
      <p class="mt-1 text-sm text-ink-soft">
        One card per line, tab-separated: <code class="rounded bg-cream px-1">text → answer</code>,
        optionally followed by source gender, target gender and IPA. A header row
        (<code class="rounded bg-cream px-1">text / answer / source gender / target gender / IPA</code>)
        is skipped. The old <code class="rounded bg-cream px-1">text / type / mode / translation</code>{" "}
        format also works for decks with the same direction.
      </p>

      <div class="mt-4 flex flex-wrap items-center gap-3 text-sm">
        <input
          type="file"
          accept=".tsv,.txt,text/tab-separated-values,text/plain"
          onChange={onFile}
          aria-label="TSV file"
        />
        <span class="text-xs text-ink-soft">or paste below</span>
      </div>

      <textarea
        class="input mt-3 h-36 font-mono text-sm"
        value={tsv}
        onInput={(event) => setTsv((event.currentTarget as HTMLTextAreaElement).value)}
        placeholder={"gato\tchat\tm\tm\t[ɡato]\nhola\tsalut"}
        spellcheck={false}
        aria-label="TSV content"
      />

      <button class="btn-primary mt-3" type="button" onClick={run} disabled={busy}>
        {busy ? "Importing…" : "Import cards"}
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
            Added {result.added} card{result.added === 1 ? "" : "s"}; skipped {result.skipped}{" "}
            duplicate{result.skipped === 1 ? "" : "s"}.{" "}
            <a class="underline underline-offset-2" href={`/app/decks/${deckId}`}>
              Reload to see them
            </a>
            .
          </p>
          {result.errors.length > 0 && (
            <details class="mt-2" open>
              <summary class="cursor-pointer text-ink-soft">
                {result.errors.length} line{result.errors.length === 1 ? "" : "s"} skipped
              </summary>
              <ul class="mt-2 max-h-48 space-y-1 overflow-auto rounded-xl border border-line bg-paper/60 p-3 text-xs">
                {result.errors.slice(0, 100).map((issue, index) => (
                  <li key={index}>
                    Line {issue.line}: {issue.reason}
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

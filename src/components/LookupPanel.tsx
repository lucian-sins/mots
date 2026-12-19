import { useState } from "preact/hooks";

interface Meaning {
  term: string;
  source: string;
  context: string;
}

interface LookupResult {
  word: string;
  source: { gender: string; ipa: string };
  meanings: Meaning[];
}

interface Props {
  deckId: string;
  mode: "esfr" | "fres";
  sourceLabel: string;
  targetLabel: string;
}

export default function LookupPanel({ deckId, mode, sourceLabel, targetLabel }: Props) {
  const [word, setWord] = useState("");
  const [busy, setBusy] = useState<"lookup" | "add" | null>(null);
  const [error, setError] = useState("");
  const [result, setResult] = useState<LookupResult | null>(null);
  const [picked, setPicked] = useState<Record<number, boolean>>({});

  async function lookup(event: Event) {
    event.preventDefault();
    const query = word.trim();
    if (!query) return;
    setBusy("lookup");
    setError("");
    setResult(null);
    setPicked({});
    try {
      const response = await fetch("/api/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ word: query, mode }),
      });
      const data = (await response.json()) as Partial<LookupResult> & { error?: string };
      if (!response.ok) {
        setError(data.error ?? "Lookup failed.");
        return;
      }
      const lookupResult = data as LookupResult;
      setResult(lookupResult);
      setPicked(lookupResult.meanings.length > 0 ? { 0: true } : {});
    } catch {
      setError("Lookup failed — check your connection and try again.");
    } finally {
      setBusy(null);
    }
  }

  async function addSelected() {
    if (!result) return;
    const selected = result.meanings.filter((_, index) => picked[index]);
    if (selected.length === 0) return;
    setBusy("add");
    setError("");
    try {
      const items = selected.map((meaning) => ({
        text: result.word,
        answer: meaning.term,
        // Source info comes from the lookup that just ran; target gender/IPA
        // are filled on the server (enrich=true).
        sourceGender: result.source.gender,
        targetGender: "",
        ipa: "",
      }));
      const response = await fetch(`/api/decks/${deckId}/cards`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items, enrich: true }),
      });
      const data = (await response.json()) as { added?: number; skipped?: number; error?: string };
      if (!response.ok) {
        setError(data.error ?? "Could not add the cards.");
        setBusy(null);
        return;
      }
      window.location.assign(
        `/app/decks/${deckId}?added=${data.added ?? 0}&skipped=${data.skipped ?? 0}`,
      );
    } catch {
      setError("Could not add the cards — check your connection and try again.");
      setBusy(null);
    }
  }

  const selectedCount = result
    ? result.meanings.filter((_, index) => picked[index]).length
    : 0;

  return (
    <div class="rounded-card border border-line bg-white/70 p-6 shadow-card">
      <h2 class="font-display text-2xl">Add from Wiktionary</h2>
      <p class="mt-1 text-sm text-ink-soft">
        Look up a {sourceLabel} word and pick the meanings you want as cards (one card per
        meaning). Gender and IPA for the {targetLabel} answer are filled in automatically.
      </p>

      <form onSubmit={lookup} class="mt-4 flex gap-2">
        <input
          class="input"
          value={word}
          onInput={(event) => setWord((event.currentTarget as HTMLInputElement).value)}
          placeholder={`${sourceLabel} word…`}
          required
          maxLength={120}
          aria-label={`${sourceLabel} word`}
        />
        <button class="btn-primary" type="submit" disabled={busy !== null}>
          {busy === "lookup" ? "Looking…" : "Look up"}
        </button>
      </form>

      {error && (
        <p
          role="alert"
          class="mt-3 rounded-xl border border-terracotta/30 bg-terracotta/10 px-4 py-2 text-sm text-terracotta-deep"
        >
          {error}
        </p>
      )}

      {result && (
        <div class="mt-5">
          <div class="flex flex-wrap items-center gap-2 text-sm">
            <span class="font-medium">{result.word}</span>
            {result.source.gender && (
              <span class="rounded-full bg-cream px-2 py-0.5 text-xs">
                {result.source.gender === "m" ? "masculine" : "feminine"}
              </span>
            )}
            {result.source.ipa && <span class="font-ipa text-ink-soft">{result.source.ipa}</span>}
          </div>

          {result.meanings.length === 0 ? (
            <p class="mt-3 rounded-xl border border-gold/40 bg-gold/10 px-4 py-3 text-sm">
              No meanings found on Wiktionary. Check the spelling or add the card manually.
            </p>
          ) : (
            <>
              <ul class="mt-3 space-y-2">
                {result.meanings.map((meaning, index) => (
                  <li key={`${meaning.term}-${index}`}>
                    <label class="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-paper/60 px-3 py-2.5 transition hover:border-terracotta/50">
                      <input
                        type="checkbox"
                        class="mt-1 h-4 w-4 accent-[#c4553d]"
                        checked={!!picked[index]}
                        onChange={(event) =>
                          setPicked({
                            ...picked,
                            [index]: (event.currentTarget as HTMLInputElement).checked,
                          })
                        }
                      />
                      <span class="min-w-0">
                        <span class="font-medium text-sage-deep">{meaning.term}</span>
                        <span class="ml-2 text-xs text-ink-soft">({meaning.source})</span>
                        {meaning.context && (
                          <span class="mt-0.5 block text-xs text-ink-soft">{meaning.context}</span>
                        )}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
              <button
                class="btn-primary mt-4 w-full"
                type="button"
                onClick={addSelected}
                disabled={busy !== null || selectedCount === 0}
              >
                {busy === "add"
                  ? "Adding…"
                  : `Add ${selectedCount || ""} card${selectedCount === 1 ? "" : "s"} (with gender & IPA)`}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

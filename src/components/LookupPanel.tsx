import type { Mode } from "../lib/lang";
import { MODE_LANGS } from "../lib/lang";
import { useState } from "preact/hooks";
import { type Dict, fmt } from "../i18n";
import { go } from "../lib/go";
import { Icon } from "./ui/icons";

interface Meaning {
  term: string;
  source: string;
  context: string;
  verified?: boolean;
}

interface LookupResult {
  word: string;
  source: { gender: string; ipa: string; af?: number };
  meanings: Meaning[];
  correctedFrom?: string;
  suggestions?: string[];
}

interface Props {
  deckId: string;
  mode: Mode;
  sourceLabel: string;
  targetLabel: string;
  labels: Dict["lookup"];
}

export default function LookupPanel({ deckId, mode, sourceLabel, targetLabel, labels: t }: Props) {
  const [word, setWord] = useState("");
  const [busy, setBusy] = useState<"lookup" | "add" | null>(null);
  const [error, setError] = useState("");
  const [result, setResult] = useState<LookupResult | null>(null);
  const [picked, setPicked] = useState<Record<number, boolean>>({});

  async function lookup(event: Event) {
    event.preventDefault();
    await lookupWord(word);
  }

  async function lookupWord(raw: string) {
    const query = raw.trim();
    if (!query) return;
    setWord(query);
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
        setError(data.error ?? t.failed);
        return;
      }
      const lookupResult = data as LookupResult;
      setResult(lookupResult);
      setPicked(lookupResult.meanings.length > 0 ? { 0: true } : {});
    } catch {
      setError(t.failedNetwork);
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
        setError(data.error ?? t.addFailed);
        setBusy(null);
        return;
      }
      go(`/app/decks/${deckId}?added=${data.added ?? 0}&skipped=${data.skipped ?? 0}`);
    } catch {
      setError(t.addFailedNetwork);
      setBusy(null);
    }
  }

  const selectedCount = result
    ? result.meanings.filter((_, index) => picked[index]).length
    : 0;
  const { source: sourceLang, target: targetLang } = MODE_LANGS[mode];

  return (
    <div class="panel">
      <h2 class="font-display text-2xl">{t.title}</h2>
      <p class="mt-1 text-sm text-ink-soft">
        {fmt(t.intro, { source: sourceLabel, target: targetLabel })}
      </p>

      <form onSubmit={lookup} class="mt-4 flex gap-2">
        <input
          class="input"
          value={word}
          onInput={(event) => setWord((event.currentTarget as HTMLInputElement).value)}
          placeholder={fmt(t.placeholder, { source: sourceLabel })}
          required
          maxLength={120}
          aria-label={fmt(t.placeholder, { source: sourceLabel })}
        />
        <button class="btn-primary" type="submit" disabled={busy !== null}>
          {busy === "lookup" ? t.looking : t.lookUp}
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
            <span class="font-medium" lang={sourceLang}>{result.word}</span>
            {result.source.gender && result.source.af && (
              <span class={`gender-chip g-${result.source.gender}`}>
                {result.source.gender === "m" ? t.masculine : t.feminine}
              </span>
            )}
            {result.source.ipa && <span class="font-ipa text-ink-soft">{result.source.ipa}</span>}
          </div>

          {result.correctedFrom && (
            <p class="mt-2 text-xs text-ink-soft">{fmt(t.correctedTo, { word: result.word })}</p>
          )}

          {result.suggestions && result.suggestions.length > 0 ? (
            <div class="mt-3" role="group" aria-label={t.didYouMean}>
              <p class="text-sm">{t.didYouMean}</p>
              <div class="mt-2 flex flex-wrap gap-2">
                {result.suggestions.map((suggestion) => (
                  <button key={suggestion} type="button" class="chip-btn" lang={sourceLang} onClick={() => void lookupWord(suggestion)}>
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          ) : result.meanings.length === 0 ? (
            <p class="mt-3 rounded-xl border border-gold/40 bg-gold/10 px-4 py-3 text-sm">
              {t.noMeanings}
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
                        <span class="font-medium text-sage-deep" lang={targetLang}>{meaning.term}</span>
                        <span class="ml-2 text-xs text-ink-soft">({meaning.source})</span>
                        {meaning.verified && (
                          <span class="with-sign ml-2 text-xs font-medium text-sage-deep" title={t.verified}>
                            <Icon name="check" size={14} /> {t.verified}
                          </span>
                        )}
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
                  ? t.adding
                  : selectedCount === 0
                    ? t.addNone
                    : selectedCount === 1
                      ? t.addOne
                      : fmt(t.addMany, { n: selectedCount })}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

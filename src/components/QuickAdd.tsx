import { useEffect, useRef, useState } from "preact/hooks";
import { type Dict, fmt, plural } from "../i18n";
import { go } from "../lib/go";
import { isList, parseEntries } from "../lib/quickadd";
import { sideArticle } from "../lib/articles";
import { Flag } from "./Flag";
import { Icon } from "./ui/icons";
import { type Gender, type Lang, type Mode, MODE_LANGS, flipMode, learntLang, modeOf, otherLang } from "../lib/lang";

interface Props {
  deckId: string;
  mode: Mode;
  labels: Dict["quickAdd"];
  langNames: Record<Lang, string>;
  cardPlurals: Dict["plurals"]["cards"];
}

/**
 * The article of a looked-up word: only when its own dictionary entry verified a noun with a gender, and only next
 * to the meaning it was verified with (le livre: libro, but la livre: libra).
 */
function previewArticle(row: Row, lang: Lang) {
  if (row.translation !== row.options[0]) return { article: "", gender: "" as Gender };
  const shown = sideArticle({ word: row.word, lang, gender: row.vGender ?? "", pos: row.af ? "noun" : "", af: row.af ?? 0 });
  return { article: shown.article, gender: shown.gender };
}

type Status = "loading" | "ok" | "none" | "error";

interface Row {
  id: number;
  word: string;
  /** Read from the article the person typed ("la livre"), never from the dictionary: it says which noun is meant. */
  gender: Gender;
  /** The dictionary's own verdict on the word (lookup): gender and article facts. Previews show an article only with it. */
  vGender?: Gender;
  af?: number;
  translation: string;
  translationGender: Gender;
  options: string[];
  /** Accented forms offered when the typed word was not found as typed. */
  suggestions?: string[];
  status: Status;
}

/** The language somebody types in, kept for the next time (apart for each language they learn). */
const LANG_KEY = "mots.quickadd.lang";
let nextId = 1;

export default function QuickAdd({ deckId, mode, labels: t, langNames, cardPlurals }: Props) {
  const learnt = learntLang(mode);
  const key = learnt === "fr" ? LANG_KEY : `${LANG_KEY}.${learnt}`;
  const [typed, setTyped] = useState<Lang>(() => (mode === "enfr" ? "en" : learnt));
  const [text, setText] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const box = useRef<HTMLTextAreaElement>(null);
  // The learner's own language in this deck (Spanish or English).
  const second = otherLang(mode);
  const other: Lang = typed === learnt ? second : learnt;

  useEffect(() => {
    try {
      const saved = localStorage.getItem(key);
      if (saved === learnt || saved === second) setTyped(saved);
    } catch {
      /* storage unavailable */
    }
  }, []);

  function chooseLang(lang: Lang) {
    setTyped(lang);
    setRows([]);
    try {
      localStorage.setItem(key, lang);
    } catch {
      /* ignore */
    }
  }

  function update(id: number, patch: Partial<Row>) {
    setRows((current) => current.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }

  async function lookUp(row: Row, lang: Lang) {
    // Looking up "chat" from French uses the fr→es direction, and vice versa.
    const fromLearnt = modeOf(learnt, second);
    const lookupMode: Mode = lang === learnt ? fromLearnt : flipMode(fromLearnt);
    try {
      const response = await fetch("/api/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ word: row.word, mode: lookupMode }),
      });
      if (!response.ok) throw new Error(String(response.status));
      const data = (await response.json()) as {
        word?: string;
        source: { gender: string; af?: number };
        meanings: Array<{ term: string }>;
        suggestions?: string[];
      };
      const options = [...new Set(data.meanings.map((m) => m.term.trim()).filter(Boolean))].slice(0, 12);
      const gender = (data.source.gender === "m" || data.source.gender === "f" ? data.source.gender : "") as Gender;
      setRows((current) =>
        current.map((r) =>
          r.id !== row.id
            ? r
            : {
                ...r,
                // The accented form is what gets saved (ecole → école).
                word: data.word?.trim() || r.word,
                suggestions: data.suggestions ?? [],
                options,
                vGender: gender,
                af: data.source.af,
                translation: r.translation || options[0] || "",
                status: options.length ? "ok" : "none",
              },
        ),
      );
    } catch {
      update(row.id, { status: "error" });
    }
  }

  /** A "did you mean" choice: use that spelling and look it up. */
  function pickSuggestion(row: Row, suggestion: string) {
    const next: Row = { ...row, word: suggestion, suggestions: [], status: "loading", options: [], translation: "" };
    setRows((current) => current.map((r) => (r.id === row.id ? next : r)));
    void lookUp(next, typed);
  }

  async function prepare(input: string) {
    const entries = parseEntries(input, typed, other);
    if (entries.length === 0) return;
    setError("");
    const existing = new Set(rows.map((r) => r.word.toLowerCase()));
    const fresh: Row[] = entries
      .filter((e) => !existing.has(e.word.toLowerCase()))
      .map((e) => ({
        id: nextId++,
        ...e,
        options: e.translation ? [e.translation] : [],
        status: e.translation ? "ok" : "loading",
      }));
    setRows((current) => [...current, ...fresh]);
    setText("");
    // A few lookups at a time keeps Wiktionary happy and the list responsive.
    const queue = fresh.filter((r) => r.status === "loading");
    const workers = Array.from({ length: Math.min(3, queue.length) }, async () => {
      for (let row = queue.shift(); row; row = queue.shift()) await lookUp(row, typed);
    });
    await Promise.all(workers);
  }

  async function save() {
    const ready = rows.filter((r) => r.translation.trim());
    if (ready.length === 0) return;
    setSaving(true);
    setError("");
    const typedIsFront = MODE_LANGS[mode].source === typed;
    const items = ready.map((r) =>
      typedIsFront
        ? { text: r.word, answer: r.translation.trim(), sourceGender: r.gender, targetGender: r.translationGender, ipa: "" }
        : { text: r.translation.trim(), answer: r.word, sourceGender: r.translationGender, targetGender: r.gender, ipa: "" },
    );
    try {
      const response = await fetch(`/api/decks/${deckId}/cards`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items, enrich: true }),
      });
      const data = (await response.json()) as { added?: number; skipped?: number; error?: string };
      if (!response.ok) throw new Error(data.error || t.failed);
      go(`/app/decks/${deckId}?added=${data.added ?? 0}&skipped=${data.skipped ?? 0}#cards`);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : t.failed);
      setSaving(false);
    }
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "Enter" && !event.shiftKey && !isList(text)) {
      event.preventDefault();
      if (text.trim()) void prepare(text);
      else if (rows.length) void save();
    }
  }

  function onPaste(event: ClipboardEvent) {
    const pasted = event.clipboardData?.getData("text") ?? "";
    if (isList(pasted)) {
      event.preventDefault();
      void prepare(text ? `${text}\n${pasted}` : pasted);
    }
  }

  const ready = rows.filter((r) => r.translation.trim()).length;
  const loading = rows.some((r) => r.status === "loading");

  return (
    <section class="panel quick-add" aria-labelledby="quick-add-title">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h2 id="quick-add-title" class="font-display text-2xl">{t.title}</h2>
        <div class="typing-in">
          <span id="typing-in">{t.typingIn}</span>
          <div class="segmented segmented-compact" role="radiogroup" aria-labelledby="typing-in">
            {([learnt, second] as Lang[]).map((lang) => (
              <button type="button" role="radio" aria-checked={typed === lang} class="segmented-item" onClick={() => chooseLang(lang)}>
                <Flag lang={lang} size={20} />
                {langNames[lang]}
              </button>
            ))}
          </div>
        </div>
      </div>

      <form
        class="quick-add-box mt-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (text.trim()) void prepare(text);
        }}
      >
        <textarea
          ref={box}
          class="input quick-add-input"
          rows={text.includes("\n") ? Math.min(8, text.split("\n").length + 1) : 1}
          value={text}
          onInput={(event) => setText((event.currentTarget as HTMLTextAreaElement).value)}
          onKeyDown={onKeyDown}
          onPaste={onPaste}
          placeholder={fmt(t.placeholder, { lang: langNames[typed] })}
          aria-label={fmt(t.placeholder, { lang: langNames[typed] })}
          autoCapitalize="off"
          maxLength={8000}
        />
        <button class="btn-primary" type="submit" disabled={!text.trim()}>
          {isList(text) ? t.prepareList : t.find}
        </button>
      </form>
      <p class="mt-2 text-xs text-ink-soft">{t.hint}</p>

      {rows.length > 0 && (
        <div class="mt-5">
          <ul class="qa-list">
            {rows.map((row) => {
              const primaryOptions = row.options.slice(0, 3);
              const extraOptions = row.options.slice(3);
              return (
              <li key={row.id} class="qa-row animate-pop">
                <div class="qa-word">
                  <span class="font-medium">
                    {previewArticle(row, typed).article && (
                      <span
                        class={`qa-article ${previewArticle(row, typed).gender ? `g-${previewArticle(row, typed).gender}` : ""}`}
                        title={row.vGender === "m" ? t.m : row.vGender === "f" ? t.f : undefined}
                      >
                        {previewArticle(row, typed).article}
                        {previewArticle(row, typed).article.endsWith("'") ? "" : " "}
                      </span>
                    )}
                    {row.word}
                  </span>
                </div>
                <span class="qa-arrow" aria-hidden="true">→</span>
                <div class="qa-trans">
                  <input
                    class="input input-sm"
                    value={row.translation}
                    placeholder={row.status === "loading" ? t.searching : fmt(t.typeTranslation, { lang: langNames[other] })}
                    aria-label={fmt(t.translationOf, { word: row.word })}
                    autoCapitalize="off"
                    onInput={(event) => update(row.id, { translation: (event.currentTarget as HTMLInputElement).value })}
                  />
                  {row.suggestions && row.suggestions.length > 0 && !row.translation && (
                    <div class="qa-options" role="group" aria-label={t.didYouMean}>
                      <span class="qa-note">{t.didYouMean}</span>
                      {row.suggestions.map((suggestion) => (
                        <button type="button" class="chip-btn" lang={typed} onClick={() => pickSuggestion(row, suggestion)}>
                          {suggestion}
                        </button>
                      ))}
                    </div>
                  )}
                  {row.status === "loading" && <span class="qa-spinner" aria-hidden="true" />}
                  {row.options.length > 1 && (
                    <div class="qa-options">
                      {primaryOptions.map((option) => (
                        <button
                          key={option}
                          type="button"
                          class={`chip-btn ${option === row.translation ? "chip-on" : ""}`}
                          onClick={() => update(row.id, { translation: option })}
                        >
                          {option}
                        </button>
                      ))}
                    </div>
                  )}
                  {extraOptions.length > 0 && (
                    <details class="qa-more">
                      <summary>{t.moreSenses}</summary>
                      <div class="qa-options">
                        {extraOptions.map((option) => (
                          <button
                            key={option}
                            type="button"
                            class={`chip-btn ${option === row.translation ? "chip-on" : ""}`}
                            onClick={() => update(row.id, { translation: option })}
                          >
                            {option}
                          </button>
                        ))}
                      </div>
                    </details>
                  )}
                  {row.status === "none" && !row.translation && !row.suggestions?.length && <p class="qa-note">{t.notFound}</p>}
                  {row.status === "error" && !row.translation && <p class="qa-note">{t.lookupFailed}</p>}
                </div>
                <button
                  type="button"
                  class="qa-remove"
                  aria-label={fmt(t.remove, { word: row.word })}
                  onClick={() => setRows((current) => current.filter((r) => r.id !== row.id))}
                >
                  <Icon name="close" size={18} />
                </button>
              </li>
              );
            })}
          </ul>

          {error && <p role="alert" class="notice notice-error mt-3">{error}</p>}

          <div class="mt-4 flex flex-wrap items-center gap-3">
            <button class="btn-primary" type="button" onClick={save} disabled={saving || ready === 0}>
              {saving ? t.saving : fmt(t.add, { cards: plural(cardPlurals, ready) })}
            </button>
            <button class="btn-quiet" type="button" onClick={() => setRows([])} disabled={saving}>
              {t.clear}
            </button>
            {loading && <span class="text-sm text-ink-soft">{t.searching}</span>}
            {!loading && ready < rows.length && (
              <span class="text-sm text-ink-soft">{fmt(t.missing, { n: rows.length - ready })}</span>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

import { type ArticleMode, type Mode, defaultArticles } from "../lib/lang";
import { useState } from "preact/hooks";
import type { Dict } from "../i18n";
import { articleChoice } from "./deck-directions";
import { go } from "../lib/go";
import { DeckDirection } from "./DeckDirection";
import { Sheet } from "./ui/Sheet";
import { postJson } from "./ui/api";
import { Icon } from "./ui/icons";

interface Props {
  labels: Dict["deckUi"];
  deckLabels: Dict["deck"];
  articleLabels: Dict["articles"];
  closeLabel: string;
  /** The learner's own language → the one they learn (the picker offers that pair and its flip). */
  defaultMode: Mode;
  openLabel: string;
  /** The way to the kiosk, under the form. */
  readyLabel: string;
  articlesLabel: string;
}

/**
 * "+ Nuevo": the new-deck form in a sheet (proposal §c.2). The trigger is a real
 * link to /app/decks/new, so without JavaScript it opens the same form as a page.
 */
export default function NewDeckSheet({
  labels: t,
  deckLabels,
  articleLabels,
  closeLabel,
  defaultMode,
  openLabel,
  readyLabel,
  articlesLabel,
}: Props) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [mode, setMode] = useState<Mode>(defaultMode);
  const [articleMode, setArticleMode] = useState<ArticleMode>(defaultArticles(defaultMode));
  const [newPerDay, setNewPerDay] = useState("");
  const [reviewsPerDay, setReviewsPerDay] = useState("");
  const [typingMode, setTypingMode] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(event: Event) {
    event.preventDefault();
    if (saving) return;
    if (!name.trim()) return setError(t.nameRequired);
    setSaving(true);
    setError("");
    try {
      const { id } = await postJson<{ id: string }>(
        "/api/decks",
        { name: name.trim(), mode, articleMode },
        t.createFailed,
      );
      if (newPerDay !== "" || reviewsPerDay !== "" || typingMode) {
        const settings: Record<string, unknown> = { typingMode };
        if (newPerDay !== "") settings.newPerDay = newPerDay;
        if (reviewsPerDay !== "") settings.reviewsPerDay = reviewsPerDay;
        await postJson(`/api/decks/${id}/update`, settings, t.createFailed).catch(() => undefined);
      }
      go(`/app/decks/${id}?add=1`);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.createFailed);
      setSaving(false);
    }
  }

  return (
    <>
      <a
        href="/app/decks/new"
        class="btn-ghost btn-plus"
        onClick={(event) => {
          event.preventDefault();
          setOpen(true);
        }}
      >
        <Icon name="plus" size={20} />
        {openLabel}
      </a>
      <Sheet open={open} onClose={() => setOpen(false)} title={t.newDeck} closeLabel={closeLabel}>
        <form class="sheet-form" onSubmit={submit} noValidate>
          <label class="block text-sm font-medium">
            {t.name}
            <input
              class="input mt-1.5"
              name="name"
              value={name}
              maxLength={80}
              required
              placeholder={t.namePlaceholder}
              aria-invalid={error === t.nameRequired}
              data-autofocus
              onInput={(event) => setName((event.currentTarget as HTMLInputElement).value)}
            />
          </label>

          <DeckDirection mode={mode} onChange={setMode} labels={t} />

          <details class="more-options">
            <summary>{t.moreOptions}</summary>
            <div class="more-options-body">
              <label class="block text-sm font-medium">
                {articlesLabel}
                <select class="input mt-1.5" value={articleMode} onChange={(event) => setArticleMode((event.currentTarget as HTMLSelectElement).value as ArticleMode)}>
                  {DECK_ARTICLES.map((m) => (
                    <option key={m} value={m}>{articleChoice(articleLabels, m, mode)}</option>
                  ))}
                </select>
              </label>
              <div class="grid grid-cols-2 gap-3">
                <label class="block text-sm font-medium">
                  {deckLabels.newPerDay}
                  <input class="input mt-1.5" type="number" min="0" max="9999" inputMode="numeric" placeholder="20" value={newPerDay} onInput={(event) => setNewPerDay((event.currentTarget as HTMLInputElement).value)} />
                </label>
                <label class="block text-sm font-medium">
                  {deckLabels.reviewsPerDay}
                  <input class="input mt-1.5" type="number" min="0" max="9999" inputMode="numeric" placeholder="0" value={reviewsPerDay} onInput={(event) => setReviewsPerDay((event.currentTarget as HTMLInputElement).value)} />
                </label>
              </div>
              <label class="toggle">
                <input type="checkbox" role="switch" checked={typingMode} onChange={(event) => setTypingMode((event.currentTarget as HTMLInputElement).checked)} />
                <span class="toggle-track" aria-hidden="true"></span>
                <span>{deckLabels.typingMode}</span>
              </label>
            </div>
          </details>

          {error && <p class="notice notice-error" role="alert">{error}</p>}
          <button class="btn-primary w-full" type="submit" disabled={saving}>{t.createDeck}</button>
          <a href="/app/kiosk" class="btn-quiet">{readyLabel}<Icon name="chevron" size={18} /></a>
        </form>
      </Sheet>
    </>
  );
}

const DECK_ARTICLES = ["definite", "indefinite", "none"] as const;

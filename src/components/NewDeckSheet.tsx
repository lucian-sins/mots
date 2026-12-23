import type { Mode } from "../lib/lang";
import { useState } from "preact/hooks";
import type { Dict } from "../i18n";
import { go } from "../lib/go";
import { DeckDirection } from "./DeckDirection";
import { Sheet } from "./ui/Sheet";
import { postJson } from "./ui/api";

interface Props {
  labels: Dict["deckUi"];
  deckLabels: Dict["deck"];
  articleLabels: Dict["articles"];
  closeLabel: string;
  /** The learner's language → French (the picker offers that pair and its flip). */
  defaultMode: Mode;
  /** "ghost" = the + Nuevo button; "primary" = the empty-state call to action. */
  variant?: "ghost" | "primary";
  openLabel: string;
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
  variant = "ghost",
  openLabel,
  articlesLabel,
}: Props) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [mode, setMode] = useState<Mode>(defaultMode);
  const [articleMode, setArticleMode] = useState("definite");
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
        class={variant === "primary" ? "btn-primary" : "btn-ghost btn-plus"}
        onClick={(event) => {
          event.preventDefault();
          setOpen(true);
        }}
      >
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true" class="nav-icon">
          <path d="M12 5v14M5 12h14" />
        </svg>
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
                <select class="input mt-1.5" value={articleMode} onChange={(event) => setArticleMode((event.currentTarget as HTMLSelectElement).value)}>
                  {DECK_ARTICLES.map((m) => (
                    <option key={m} value={m}>{articleLabels[m]}</option>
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
        </form>
      </Sheet>
    </>
  );
}

const DECK_ARTICLES = ["definite", "indefinite", "none"] as const;

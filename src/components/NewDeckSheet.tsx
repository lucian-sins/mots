import type { Mode } from "../lib/lang";
import { useState } from "preact/hooks";
import type { DeckColorKey } from "../lib/deck-colors";
import type { Dict, Locale } from "../i18n";
import { DeckIdentityPicker } from "./DeckIdentityPicker";
import { Flag } from "./Flag";
import { Sheet } from "./ui/Sheet";
import { postJson } from "./ui/api";
import { directionTilesFor } from "./deck-directions";
import { DEFAULT_DECK_ICON, iconSetValue } from "../lib/icon-set";


interface Props {
  labels: Dict["deckUi"];
  deckLabels: Dict["deck"];
  articleLabels: Dict["articles"];
  closeLabel: string;
  /** Direction of the user's last deck, or the UI language's pair when there is none. */
  defaultMode: Mode;
  /** Interface language, to list its two direction tiles first. */
  locale?: Locale;
  /** The first palette colour no deck of theirs uses yet. */
  defaultColor: DeckColorKey;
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
  defaultColor,
  locale = "es",
  variant = "ghost",
  openLabel,
  articlesLabel,
}: Props) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [mode, setMode] = useState<Mode>(defaultMode);
  const [emoji, setEmoji] = useState(iconSetValue(DEFAULT_DECK_ICON));
  const [color, setColor] = useState<DeckColorKey>(defaultColor);
  const [emojiBad, setEmojiBad] = useState(false);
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
    if (emojiBad) return setError(t.emojiInvalid);
    setSaving(true);
    setError("");
    try {
      const { id } = await postJson<{ id: string }>(
        "/api/decks",
        { name: name.trim(), mode, articleMode, emoji, color },
        t.createFailed,
      );
      if (newPerDay !== "" || reviewsPerDay !== "" || typingMode) {
        const settings: Record<string, unknown> = { typingMode };
        if (newPerDay !== "") settings.newPerDay = newPerDay;
        if (reviewsPerDay !== "") settings.reviewsPerDay = reviewsPerDay;
        await postJson(`/api/decks/${id}/update`, settings, t.createFailed).catch(() => undefined);
      }
      window.location.assign(`/app/decks/${id}?add=1`);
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

          <fieldset class="dir-fieldset">
            <legend class="text-sm font-medium">{t.learn}</legend>
            <div class="dir-tiles">
              {directionTilesFor(locale).map((d) => (
                <label key={d.mode} class="dir-tile">
                  <input type="radio" name="mode" value={d.mode} checked={mode === d.mode} onChange={() => setMode(d.mode)} />
                  <span class="dir-tile-flags">
                    <Flag lang={d.from} size={28} /> <span aria-hidden="true">→</span> <Flag lang={d.to} size={28} />
                  </span>
                  <span class="dir-tile-name">{t[d.name]}</span>
                  <span class="dir-tile-hint">{t[d.hint]}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div>
            <p class="text-sm font-medium">{t.iconColor}</p>
            <DeckIdentityPicker
              deckId={`new-${color}`}
              name={name}
              emoji={emoji}
              color={color}
              onEmoji={setEmoji}
              onColor={setColor}
              onInvalid={setEmojiBad}
              labels={t}
            />
          </div>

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
              <label class="flex items-center gap-2 text-sm font-medium">
                <input class="h-4 w-4 accent-[#c4553d]" type="checkbox" checked={typingMode} onChange={(event) => setTypingMode((event.currentTarget as HTMLInputElement).checked)} />
                {deckLabels.typingMode}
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

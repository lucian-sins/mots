import { useState } from "preact/hooks";
import type { Dict } from "../i18n";
import { articleChoice } from "./deck-directions";
import type { DeckColorKey } from "../lib/deck-colors";
import { MAX_DECK_DESCRIPTION } from "../lib/deck-colors";
import { isCoverKey } from "../lib/deck-covers";
import { go } from "../lib/go";
import type { Mode } from "../lib/lang";
import { DeckDirection } from "./DeckDirection";
import { DeckIdentityPicker } from "./DeckIdentityPicker";
import { Sheet } from "./ui/Sheet";
import { postJson } from "./ui/api";

export interface EditableDeck {
  id: string;
  name: string;
  emoji: string;
  /** The colour shown now (stored or derived). */
  color: DeckColorKey;
  /** A cover key, or '' for a deck that still has its emoji / icon tile. */
  cover: string;
  description: string;
  mode: Mode;
  articleMode: string;
  newPerDay: number;
  reviewsPerDay: number;
  typingMode: boolean;
  pinned: boolean;
}

interface Props {
  open: boolean;
  onClose: () => void;
  deck: EditableDeck;
  /** Owners edit everything; other members only their own limits and typing mode. */
  isOwner: boolean;
  studying: boolean;
  here: string;
  labels: Dict["deckUi"];
  deckLabels: Dict["deck"];
  articleLabels: Dict["articles"];
  articlesLabel: string;
  closeLabel: string;
}

const ARTICLES = ["definite", "indefinite", "none"] as const;

/** Every setting of a deck in one sheet: identity, name, articles, limits, typing mode, pin. */
export function EditDeckSheet({
  open,
  onClose,
  deck,
  isOwner,
  studying,
  here,
  labels: t,
  deckLabels,
  articleLabels,
  articlesLabel,
  closeLabel,
}: Props) {
  const [name, setName] = useState(deck.name);
  const [description, setDescription] = useState(deck.description);
  const [emoji, setEmoji] = useState(deck.emoji);
  const [color, setColor] = useState<DeckColorKey>(deck.color);
  const [emojiBad, setEmojiBad] = useState(false);
  const [mode, setMode] = useState(deck.mode);
  const [articleMode, setArticleMode] = useState(deck.articleMode);
  const [newPerDay, setNewPerDay] = useState(String(deck.newPerDay));
  const [reviewsPerDay, setReviewsPerDay] = useState(String(deck.reviewsPerDay));
  const [typingMode, setTypingMode] = useState(deck.typingMode);
  const [pinned, setPinned] = useState(deck.pinned);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(event: Event) {
    event.preventDefault();
    if (saving) return;
    if (isOwner && !name.trim()) return setError(t.nameRequired);
    if (emojiBad) return setError(t.emojiInvalid);
    setSaving(true);
    setError("");
    try {
      const body: Record<string, unknown> = { newPerDay, reviewsPerDay, typingMode };
      if (isOwner) Object.assign(body, { name: name.trim(), articleMode, emoji, color, description }, mode !== deck.mode ? { mode } : {});
      await postJson(`/api/decks/${deck.id}/update`, body, t.saveFailed);
      if (isOwner && pinned !== deck.pinned) {
        await postJson("/api/decks/bulk", { op: pinned ? "pin" : "unpin", ids: [deck.id] }, t.saveFailed);
      }
      go(`${here}?notice=deck-updated`);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.saveFailed);
      setSaving(false);
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title={isOwner ? t.editDeck : t.editMine} closeLabel={closeLabel}>
      <form class="sheet-form" onSubmit={submit} noValidate>
        {isOwner && (
          <>
            <label class="block text-sm font-medium">
              {t.name}
              <input class="input mt-1.5" value={name} maxLength={80} required data-autofocus onInput={(e) => setName((e.currentTarget as HTMLInputElement).value)} />
            </label>
            <label class="block text-sm font-medium">
              {t.description}
              <input
                class="input mt-1.5"
                value={description}
                maxLength={MAX_DECK_DESCRIPTION}
                placeholder={t.descriptionHint}
                onInput={(e) => setDescription((e.currentTarget as HTMLInputElement).value)}
              />
            </label>
            {!isCoverKey(deck.cover) && (
              <div>
                <p class="text-sm font-medium">{t.iconColor}</p>
                <DeckIdentityPicker
                  deckId={deck.id}
                  name={name}
                  emoji={emoji}
                  color={color}
                  onEmoji={setEmoji}
                  onColor={setColor}
                  onInvalid={setEmojiBad}
                  labels={t}
                />
              </div>
            )}
            <div>
              <DeckDirection mode={mode} onChange={setMode} labels={{ ...t, learn: t.direction }} />
              {mode !== deck.mode && <p class="mt-1.5 text-xs text-ink-soft" role="status">{t.flipNote}</p>}
            </div>
            <label class="block text-sm font-medium">
              {articlesLabel}
              <select class="input mt-1.5" value={articleMode} onChange={(e) => setArticleMode((e.currentTarget as HTMLSelectElement).value)}>
                {ARTICLES.map((m) => (
                  <option key={m} value={m} selected={m === articleMode}>{articleChoice(articleLabels, m, mode)}</option>
                ))}
              </select>
            </label>
          </>
        )}
        <div class="grid grid-cols-2 gap-3">
          <label class="block text-sm font-medium">
            {deckLabels.newPerDay}
            <input class="input mt-1.5" type="number" min="0" max="9999" inputMode="numeric" value={newPerDay} onInput={(e) => setNewPerDay((e.currentTarget as HTMLInputElement).value)} />
          </label>
          <label class="block text-sm font-medium">
            {deckLabels.reviewsPerDay}
            <input class="input mt-1.5" type="number" min="0" max="9999" inputMode="numeric" value={reviewsPerDay} onInput={(e) => setReviewsPerDay((e.currentTarget as HTMLInputElement).value)} />
          </label>
        </div>
        <label class="toggle">
          <input type="checkbox" role="switch" checked={typingMode} onChange={(e) => setTypingMode((e.currentTarget as HTMLInputElement).checked)} />
          <span class="toggle-track" aria-hidden="true"></span>
          <span>{deckLabels.typingMode}</span>
        </label>
        {isOwner && (
          <label class="toggle">
          <input type="checkbox" role="switch" checked={pinned} onChange={(e) => setPinned((e.currentTarget as HTMLInputElement).checked)} />
          <span class="toggle-track" aria-hidden="true"></span>
          <span>{t.pin}</span>
        </label>
        )}
        {error && <p class="notice notice-error" role="alert">{error}</p>}
        <button class="btn-primary w-full" type="submit" disabled={saving}>{t.save}</button>
      </form>
      {!isOwner && studying && (
        <form method="post" action={`/api/decks/${deck.id}/sharing`}>
          <input type="hidden" name="op" value="study" />
          <input type="hidden" name="studying" value="off" />
          <input type="hidden" name="redirect" value={here} />
          <button class="btn-ghost w-full" type="submit">{t.stopStudying}</button>
        </form>
      )}
    </Sheet>
  );
}

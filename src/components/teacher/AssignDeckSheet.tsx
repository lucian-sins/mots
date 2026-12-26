import { useEffect, useState } from "preact/hooks";
import { fmt, plural, translateMessage, type Dict, type Locale } from "../../i18n";
import { Sheet } from "../ui/Sheet";
import { DeckGlyph } from "../DeckGlyph";
import { Icon } from "../ui/icons";
import { DEFAULT_CLASS_ICON, iconSetValue } from "../../lib/icon-set";
import { emojiPrefix } from "../../lib/deck-icons";
import { Options, decksWithClass, type ClassOption, type DeckOption } from "./fields";
import { postTeacher } from "./post";
import { MAX_ASSIGN_CLASSES, MAX_DECK_NOTE } from "./class-access-ui";

export interface AssignClassOption extends ClassOption {
  emoji: string;
}

export interface AssignDeckOption extends DeckOption {
  emoji: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
  classes: AssignClassOption[];
  decks: AssignDeckOption[];
  labels: Dict["teach"]["classes"];
  sharing: Dict["sharing"];
  ui: Dict["ui"];
  locale: Locale;
  networkError: string;
}

/** Teacher panel: share one of the teacher's decks with several active classes in one call. */
export default function AssignDeckSheet({ open, onClose, classes: all, decks: mine, labels, sharing, ui, locale, networkError }: Props) {
  const [deckId, setDeckId] = useState("");
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [permission, setPermission] = useState<"view" | "edit">("edit");
  const [dueAt, setDueAt] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState("");

  useEffect(() => {
    if (!open) return;
    setDeckId("");
    setSelected({});
    setPermission("edit");
    setDueAt("");
    setNote("");
    setBusy(false);
    setError("");
    setResult("");
  }, [open]);

  const decks = decksWithClass(mine, all);
  const lang = decks.find((deck) => deck.id === deckId)?.lang;
  const classes = all.filter((cls) => !lang || cls.lang === lang);
  const selectedIds = classes.filter((cls) => selected[cls.id]).map((cls) => cls.id);
  const canSubmit = !busy && !!deckId && selectedIds.length > 0;

  async function submit() {
    if (!canSubmit) return;
    setError("");
    setResult("");
    if (selectedIds.length > MAX_ASSIGN_CLASSES) {
      setError(fmt(labels.assignDeckTooMany, { max: MAX_ASSIGN_CLASSES }));
      return;
    }
    setBusy(true);
    const body = {
      op: "assign-deck",
      deckId,
      classIds: selectedIds,
      permission,
      ...(dueAt ? { dueAt } : {}),
      ...(note.trim() ? { note: note.trim() } : {}),
    };
    const response = await postTeacher<{ classIds?: string[] }>("/api/teach/classes", body, networkError);
    setBusy(false);
    if (!response.ok) {
      setError(translateMessage(response.error, locale));
      return;
    }
    const count = Array.isArray(response.data.classIds)
      ? response.data.classIds.length
      : selectedIds.length;
    setResult(plural(labels.assignDeckDone, count));
    setSelected({});
    setDueAt("");
    setNote("");
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={labels.assignDeckTitle}
      closeLabel={ui.close}
    >
      <form
        class="teacher-class-form"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <p class="admin-hint">{labels.assignDeckIntro}</p>

        <label class="admin-label" for="assign-deck-picker">
          {labels.assignDeckPicker}
          <select
            id="assign-deck-picker"
            class="input mt-1.5"
            value={deckId}
            disabled={busy || decks.length === 0}
            onChange={(event) => setDeckId((event.target as HTMLSelectElement).value)}
          >
            <option value="">{labels.assignDeckPickerPlaceholder}</option>
            <Options options={decks.map((deck) => ({ ...deck, name: `${emojiPrefix(deck.emoji)}${deck.name}` }))} names={ui.flags} />
          </select>
        </label>
        {decks.length === 0 && <p class="admin-hint">{labels.assignDeckNoDecks}</p>}
        <a href="/app/kiosk" class="btn-quiet btn-quiet-start assign-ready">{labels.assignDeckReady}<Icon name="chevron" size={18} /></a>

        <div class="admin-field">
          <span class="admin-label">{labels.assignDeckClasses}</span>
          {classes.length === 0 ? (
            <p class="admin-hint">{labels.assignDeckNoClasses}</p>
          ) : (
            <ul class="assign-class-list">
              {classes.map((cls) => (
                <li key={cls.id}>
                  <label class="assign-class-option">
                    <input
                      type="checkbox"
                      checked={!!selected[cls.id]}
                      disabled={busy}
                      onChange={(event) =>
                        setSelected((current) => ({
                          ...current,
                          [cls.id]: (event.target as HTMLInputElement).checked,
                        }))
                      }
                    />
                    <span class="assign-class-emoji" aria-hidden="true">
                      <DeckGlyph value={cls.emoji || iconSetValue(DEFAULT_CLASS_ICON)} size={24} />
                    </span>
                    <span class="assign-class-name">{cls.name}</span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div class="admin-field">
          <span class="admin-label">{labels.assignDeckMay}</span>
          <div class="segmented segmented-compact mt-1.5" role="group" aria-label={labels.assignDeckMay}>
            {(["view", "edit"] as const).map((p) => (
              <button key={p} type="button" class="segmented-item" aria-pressed={permission === p} disabled={busy} onClick={() => setPermission(p)}>
                {p === "view" ? sharing.view : sharing.edit}
              </button>
            ))}
          </div>
        </div>

        <div class="grid gap-3 sm:grid-cols-2">
          <label class="admin-label">
            {labels.assignDeckDue}
            <input
              class="input mt-1.5"
              type="date"
              value={dueAt}
              disabled={busy}
              onChange={(event) => setDueAt((event.target as HTMLInputElement).value)}
            />
          </label>
          <label class="admin-label">
            {labels.assignDeckNote}
            <input
              class="input mt-1.5"
              type="text"
              maxlength={MAX_DECK_NOTE}
              value={note}
              placeholder={labels.assignDeckNotePlaceholder}
              disabled={busy}
              onInput={(event) => setNote((event.target as HTMLInputElement).value)}
            />
          </label>
        </div>

        {error && (
          <p class="admin-error" role="alert">
            {error}
          </p>
        )}
        <p class="admin-hint" role="status" aria-live="polite">
          {result}
        </p>

        <div class="teacher-form-actions">
          <button type="submit" class="btn-primary" disabled={!canSubmit}>
            {busy ? labels.assignDeckBusy : labels.assignDeckSubmit}
          </button>
          <button type="button" class="btn-ghost" disabled={busy} onClick={onClose}>
            {ui.close}
          </button>
        </div>
      </form>
    </Sheet>
  );
}

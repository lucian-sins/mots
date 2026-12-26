import { useState } from "preact/hooks";
import { fmt, type Dict } from "../i18n";
import type { WordDeck } from "../lib/class-decks";
import { learntLang, type Lang, type LearntLang } from "../lib/lang";
import QuickAdd from "./QuickAdd";
import { Icon } from "./ui/icons";
import { Sheet } from "./ui/Sheet";

export interface AddToClassLabels {
  /** For a deck of each language. */
  quickAdd: Record<LearntLang, Dict["quickAdd"]>;
  lang: Dict["lang"];
  cards: Dict["plurals"]["cards"];
  close: string;
}

interface Props {
  /** The class decks this person may add words to, the one to start with first. */
  decks: WordDeck[];
  labels: AddToClassLabels;
  /** Among buttons that carry no sign (the teacher's page). */
  plain?: boolean;
}

/** "Añadir palabra": a word heard in class goes to the deck of the class from here, without looking for the deck first. */
export default function AddToClass({ decks, labels: l, plain = false }: Props) {
  const [open, setOpen] = useState(false);
  const [deckId, setDeckId] = useState("");
  const deck = decks.find((d) => d.id === deckId) ?? decks[0];
  if (!deck) return null;
  const t = l.quickAdd[learntLang(deck.mode)];
  return (
    <>
      <button type="button" class={plain ? "btn-ghost" : "btn-ghost btn-plus"} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        {!plain && <Icon name="plus" size={20} />}
        {t.one}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={t.one} closeLabel={l.close}>
        {decks.length > 1 ? (
          <label class="admin-label mt-1">
            {t.deck}
            <select class="input mt-1.5" value={deck.id} onChange={(event) => setDeckId(event.currentTarget.value)}>
              {decks.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          </label>
        ) : (
          <p class="admin-label mt-1">{deck.name}</p>
        )}
        <p class="admin-hint">{fmt(t.forClass, { name: deck.classes.join(", ") })}</p>
        <div class="add-panels mt-4">
          <QuickAdd key={deck.mode} deckId={deck.id} mode={deck.mode} labels={t} langNames={l.lang as Record<Lang, string>} cardPlurals={l.cards} />
        </div>
      </Sheet>
    </>
  );
}

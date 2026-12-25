import { useState } from "preact/hooks";
import { fmt, plural, type Dict } from "../i18n";
import type { WordDeck } from "../lib/class-decks";
import AddToClass, { type AddToClassLabels } from "./AddToClass";
import { DeckCard } from "./DeckCard";
import type { DeckListRow } from "./DeckList";
import { Icon } from "./ui/icons";

export interface ClassDeckRow extends Pick<DeckListRow, "id" | "name" | "emoji" | "color" | "cover" | "mode" | "cardCount" | "due" | "fresh"> {
  /** Already in words: the class, until when, who reminds of it. */
  byline: string[];
}

interface Props {
  /** In the order to show them in (orderClassDecks). */
  decks: ClassDeckRow[];
  /** The ones this student may add words to. */
  wordDecks: WordDeck[];
  labels: { title: string; all: string; plurals: Dict["plurals"]; add: AddToClassLabels };
}

/** With more decks than ALL, the first FIRST and a button for the rest. */
const ALL = 3;
const FIRST = 2;

/** What the student's classes are learning, on top of the home page. The decks are in their practice already. */
export default function ClassDecks({ decks, wordDecks, labels: l }: Props) {
  const [all, setAll] = useState(decks.length <= ALL);
  return (
    <section aria-labelledby="class-decks">
      <div class="section-head">
        <h2 class="section-title" id="class-decks">{l.title}</h2>
        <AddToClass decks={wordDecks} labels={l.add} />
      </div>
      <div class="deck-list deck-list-covers">
        {(all ? decks : decks.slice(0, FIRST)).map((deck) => (
          <DeckCard
            key={deck.id}
            deck={deck}
            mode={deck.mode}
            count={plural(l.plurals.cards, deck.cardCount)}
            due={deck.due > 0 ? plural(l.plurals.due, deck.due) : null}
            fresh={deck.fresh > 0 ? plural(l.plurals.fresh, deck.fresh) : null}
            byline={deck.byline}
            href={`/app/decks/${deck.id}`}
            after={<span class="deck-row-go"><Icon name="chevron" /></span>}
          />
        ))}
      </div>
      {!all && (
        <button type="button" class="btn-quiet btn-quiet-start mt-2" onClick={() => setAll(true)}>
          {fmt(l.all, { n: decks.length })}
        </button>
      )}
    </section>
  );
}

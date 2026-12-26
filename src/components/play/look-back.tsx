/**
 * Looking back at the solved cards of a session, in the games and in the classic cards.
 *
 * Pushed to the right (or with the arrow) the card before comes back onto the table; pushed to the
 * left it goes away again, up to the card in play and no further. That one only waits underneath:
 * what was typed in it stays, its clock stands still, and nothing done here is an answer.
 *
 * While a finger pushes, only the table (table.tsx) has work to do: this component is not rendered again.
 */
import type { ComponentChildren } from "preact";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import type { LearntLang } from "../../lib/lang";
import { earlierCards, stopwatch } from "../../lib/look-back";
import { motionMode, readFx } from "../../lib/motion";
import { buzz } from "../../lib/sfx";
import { play, stopSpeaking } from "../../lib/speech";
import { type Push, type Side, follow, heading, letGo, speedAt, take } from "../../lib/swipe";
import { type Table, useAfterRender } from "./table";

export interface PastCard {
  /** Its number in the session, from 1. */
  n: number;
  /** The cards on it. */
  ids: readonly string[];
  /** Its solved side, a `.game-card`; `saying` while its word is heard. */
  face: (saying: boolean) => ComponentChildren;
  /** What lies under the card: a warning. */
  below?: ComponentChildren;
  /** The word being learnt, said when the card is back on the table. */
  word?: { src: string; text: string; lang: LearntLang };
}

interface Session {
  table: Table;
  /** The solved cards, in order. */
  solved: readonly PastCard[];
  /** The card that is being asked, "" once it is answered. */
  asked: string;
  /** Not now: before the first card and after the last one. */
  closed: boolean;
  /** Not for a moment: an option was picked and the card is about to turn. */
  busy?: boolean;
  /** The card in play is answered: pushed to the left it makes room for the next one. */
  onward?: () => void;
  labels: { previous: string; next: string };
}

/** A finger moves this far before it is pushing a card; a mouse further, or a careless click would. */
const SLOP_PX = 10;
const SLOP_MOUSE_PX = 16;
/** Back at the card in play, the last push or key may have been one too many: it is no answer yet. */
const QUIET_MS = 600;
/** A key that answered a card is not meant for its solved side. */
const TURN_MS = 400;
/** The strip at the edge of an iPhone where a push would leave the page. */
const EDGE_PX = 24;
/** Every move is over by then: the cards beside the one in view are made while nobody waits for a picture. */
const CALM_MS = 450;

interface Held {
  id: number;
  /** What had the keyboard: a mouse takes it away as it is pressed. */
  active: Element | null;
  push: Push;
  y: number;
  /** The way it pushes, once that is known, from where, and whether there is anything that way. */
  way: Side;
  from: number;
  open: boolean;
  x: number;
}

export type LookBack = ReturnType<typeof useLookBack>;

export function useLookBack({ table, solved, asked, closed, busy = false, onward, labels }: Session) {
  /** How many cards back: 0 = the card in play. */
  const [view, setView] = useState(0);
  /** The earlier cards that are on the page, by their numbers: a push finds its neighbour there. */
  const [made, setMade] = useState<readonly number[]>([]);
  const [saying, setSaying] = useState(false);
  const clock = useState(() => stopwatch())[0];
  const after = useAfterRender();
  const finger = useRef<Held | null>(null);
  const liftedAt = useRef(-1);
  const quietUntil = useRef(0);
  const turnedAt = useRef(0);
  const earlier = earlierCards(solved, asked);
  const shut = closed || busy;
  /** The number of the card that lies `back` cards before the one in play. */
  const number = (back: number): number | undefined => earlier[earlier.length - back]?.n;

  useLayoutEffect(() => {
    turnedAt.current = performance.now();
  }, [asked]);

  useEffect(() => {
    const beside = closed ? [] : [view + 1, view, view - 1].map(number).filter((n) => n !== undefined);
    let timer = setTimeout(function make() {
      if (finger.current) timer = setTimeout(make, CALM_MS);
      else setMade((now) => (now.join() === beside.join() ? now : beside));
    }, CALM_MS);
    return () => clearTimeout(timer);
  }, [view, earlier.length, asked, closed]);

  function say(card: PastCard, at: number) {
    if (!card.word || !readFx().voice) return stopSpeaking();
    void play(card.word.src, card.word.text, card.word.lang, "word", { at, auto: true, onStart: () => setSaying(true) }).finally(() => setSaying(false));
  }

  /** Look at the card that lies `to` cards before the one in play; `held`: a finger has brought it here. */
  function look(to: number, held?: Held) {
    if (shut || to === view || to < 0 || to > earlier.length) return;
    const at = table.begin("look");
    const { arrive, lands } = to > view ? table.back(at) : table.on(at, to === 0);
    if (view === 0) {
      clock.stop();
      table.park(held ? held.active : document.activeElement);
    }
    const pressed = document.activeElement?.matches(".is-past .btn-ghost");
    after(() => {
      arrive();
      // A finger needs no button to go on: none is marked for it.
      if (to > 0 && !held) table.enter(!!pressed);
    });
    setView(to);
    if (to > 0) return say(earlier[earlier.length - to], lands + 70);
    stopSpeaking();
    clock.go();
    quietUntil.current = at + QUIET_MS;
    table.unpark();
  }

  // -- a finger ----------------------------------------------------------------------------------

  function push(held: Held, dx: number) {
    held.way = dx < 0 ? -1 : 1;
    held.from = dx;
    const beside = held.way > 0 ? view < earlier.length : view > 0;
    held.open = beside || (held.way < 0 && view === 0 && !!onward);
    table.grab(held.open && !beside);
    try {
      // From here on every move is ours, wherever the finger goes.
      table.root?.setPointerCapture(held.id);
    } catch {
      // it was lifted in the meantime
    }
    if (!beside || motionMode() === "reduced" || table.uncover(held.way)) return;
    // Quicker than we were: it is made now.
    after(() => {
      if (finger.current === held && table.uncover(held.way)) table.hold(held.x);
    });
    setMade((now) => [...now, ...[number(view + held.way)].filter((n) => n !== undefined)]);
  }

  function lift(event: PointerEvent, done: boolean) {
    const held = finger.current;
    if (!held || event.pointerId !== held.id) return;
    finger.current = null;
    if (!held.way) return;
    liftedAt.current = event.timeStamp;
    table.speed = Math.max(0, speedAt(held.push, event.timeStamp) * held.way);
    if (done && held.open && !shut && letGo(held.push, event.timeStamp) === held.way) {
      if (held.way < 0 && view === 0) onward?.();
      else look(view + held.way, held);
      return;
    }
    table.rest(performance.now());
  }

  const hand = {
    onPointerDownCapture(event: PointerEvent) {
      finger.current = null;
      const target = event.target as Element;
      if (shut || !event.isPrimary || event.button !== 0) return;
      // "¿Le o la?" is answered by pushing its card, unless we have only just come back to it.
      if (target.closest(".swipe-card")) {
        if (performance.now() >= quietUntil.current) return;
        event.stopPropagation();
      }
      // In a field, and with a mouse on a sentence, it is text that is picked.
      if (target.closest("input, textarea, select") || (event.pointerType === "mouse" && target.closest(".example"))) return;
      finger.current = { id: event.pointerId, active: document.activeElement, push: take(event.clientX, event.timeStamp), y: event.clientY, way: 0, from: 0, open: false, x: 0 };
    },
    onPointerMove(event: PointerEvent) {
      const held = finger.current;
      if (!held || event.pointerId !== held.id) return;
      const dx = event.clientX - held.push.from;
      const counts = follow(held.push, event.clientX, event.timeStamp);
      if (!held.way) {
        const going = heading(dx, event.clientY - held.y, event.pointerType === "mouse" ? SLOP_MOUSE_PX : SLOP_PX);
        if (going === "page") finger.current = null;
        if (going !== "side") return;
        push(held, dx);
      }
      if (counts && held.open) buzz("light");
      held.x = held.way > 0 ? Math.max(0, dx - held.from) : Math.min(0, dx - held.from);
      table.hold(held.x);
    },
    onPointerUp: (event: PointerEvent) => lift(event, true),
    onPointerCancel: (event: PointerEvent) => lift(event, false),
    /** The button (or the card) where a push began was not clicked. */
    onClickCapture(event: MouseEvent) {
      if (liftedAt.current < 0 || event.timeStamp - liftedAt.current > 80) return;
      event.preventDefault();
      event.stopPropagation();
    },
    onTouchStart(event: TouchEvent) {
      const [touch] = event.touches;
      if (closed || earlier.length === 0 || event.touches.length !== 1 || touch.clientX > EDGE_PX) return;
      if (event.cancelable && !(event.target as Element).closest("button, a, input")) event.preventDefault();
    },
  };

  // -- the keyboard ------------------------------------------------------------------------------

  // Before anybody else: the games listen on the window too, and theirs is not the card in view.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      const field = target?.closest<HTMLInputElement>("input, textarea, select");
      const way: Side = event.key === "ArrowLeft" ? 1 : event.key === "ArrowRight" ? -1 : 0;
      const enter = event.key === "Enter" || event.code === "Space";
      const answers = way !== 0 || enter || /^\d$/.test(event.key);
      const now = performance.now();
      const mine = () => {
        event.preventDefault();
        event.stopPropagation();
      };
      if (view === 0) {
        if (shut) return;
        if (now < quietUntil.current && answers && !field) return mine();
        // In a field with text the arrows move in the text.
        if (!way || field?.value || table.asksForPush || event.repeat) return;
        const open = way > 0 ? earlier.length > 0 : !!onward;
        if (!open) return;
        mine();
        if (now - turnedAt.current < TURN_MS) return;
        if (way > 0) look(1);
        else onward?.();
        return;
      }
      if (event.key === "Escape") {
        mine();
        look(0);
      } else if (way) {
        mine();
        if (!event.repeat) look(view + way);
      } else if (enter) {
        // On a button the key presses it; anywhere else it goes on.
        if (target?.closest("button, a")) return event.stopPropagation();
        mine();
        if (!event.repeat) look(view - 1);
      } else if (answers) mine();
    }
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });

  const seen = view > 0 ? earlier[earlier.length - view] : undefined;
  return {
    view,
    made,
    earlier,
    saying,
    labels,
    hand,
    /** The number of the earlier card in view, 0 for the card in play. */
    n: seen?.n ?? 0,
    away: view > 0,
    /** From the card in play there is one to go back to. */
    open: !closed && view === 0 && earlier.length > 0,
    back: () => look(view + 1),
    on: () => look(view - 1),
    /** What answers are timed with. */
    now: clock.now,
  };
}

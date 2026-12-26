/**
 * The table of a session: the deck that opens it, the card in play with the pile under it, and the
 * moves from one card to the next. Shared by the games (Round) and the classic cards (StudySession).
 *
 * A move has two halves. `table.next(at)` takes a picture of the card in play and sends it off; the
 * function it returns moves the card that takes its place, and runs once that one is rendered
 * (`useAfterRender`). Both start at `at`, the moment the sounds of the move are planned from.
 *
 * The card in play has a layer of its own, and so have the earlier cards (look-back.tsx): the one that
 * is looked at, and its neighbours, which are made ahead and wait out of sight. `data-back` says how
 * many cards back a layer is, `data-at` which one is in view. `data-moves` belongs to the table: a
 * neighbour that a finger or a move brings "over" the card in view, or lets lie "under" it. The layers
 * themselves move, so nothing is made, drawn or measured again while a finger waits for them.
 */
import type { ComponentChildren } from "preact";
import { useEffect, useLayoutEffect, useRef } from "preact/hooks";
import type { Playing } from "../../lib/audio-engine";
import { motionMode } from "../../lib/motion";
import {
  SPRING_MS,
  asideClear,
  asidePose,
  belowPose,
  carryOn,
  comeBack,
  comeUp,
  drawCard,
  dropAway,
  dropDock,
  fadeIn,
  fadeUnder,
  goAside,
  goUnder,
  offTable,
  picture,
  pictures,
  putAside,
  raise,
  riffle,
  settle,
  springBack,
  stackLift,
  tuckUnder,
  turnOver,
} from "../../lib/moves";
import { beat, sfx } from "../../lib/sfx";
import { stopSpeaking } from "../../lib/speech";
import { type Side, lean } from "../../lib/swipe";
import { BACK_LAND_MS, DEAL_LAND_MS, SHUFFLE_CARDS } from "../../lib/timeline";
import { Icon } from "../ui/icons";
import type { LookBack } from "./look-back";

/** The cards are late: the deck rests this long and is shuffled once more. */
const REST_MS = 450;
/** The first picture of a move is there within this time; a page that needs longer is given the rest, up to a point. */
const PICTURE_MS = 12;
const MAX_LATE_MS = 70;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

type Arrival = () => void;

const placeOf = (layer: Element | null) => layer?.querySelector<HTMLElement>(":scope > .game-stage > .card-place") ?? null;
const cardOf = (layer: Element | null) => placeOf(layer)?.querySelector<HTMLElement>(":scope > .game-card") ?? null;
const dockOf = (layer: Element | null) => layer?.querySelector<HTMLElement>(":scope > .game-stage > .session-controls") ?? null;
const heightOf = (layer: Element | null) => placeOf(layer)?.offsetHeight ?? 0;

/** How late this page usually is with the first picture: of a new card, and of one that only comes back into view. */
const late = { card: 0, look: 0 };

export class Table {
  root: HTMLElement | null = null;
  private hurry: () => void = () => undefined;
  private rustle: Playing | null = null;
  /** What a finger has taken: the card in view, and the neighbour that it brings from the side ("over") or uncovers. */
  private hand: { card: HTMLElement; other: HTMLElement | null; over: boolean } | null = null;
  /** How far it has pushed, and how far is off the table. */
  private pushed = 0;
  private far = 1;
  /** How fast it lets go, the way it was pushing: pixels per millisecond. */
  speed = 0;
  /** On a phone cards come in over the edge of the screen; on a wide page they fade in. */
  private wide = false;
  /** The card in play may be pushed on to the next one. */
  private leaves = false;
  /** Ends the move of a neighbour that is still seen. */
  private flight: (() => void) | null = null;
  private focused: HTMLElement | null = null;

  /**
   * The moment a move starts. The page needs a while for its first picture, and a card that had set
   * out at once would by then have to jump: the move begins when it can be seen, and its sounds with it.
   */
  begin(what: keyof typeof late = "card"): number {
    const asked = performance.now();
    requestAnimationFrame(() => {
      const took = performance.now() - asked - PICTURE_MS;
      // (A page in the background shows nothing for a long time. That is not the device.)
      if (took < 4 * MAX_LATE_MS) late[what] = Math.max(0, Math.min(MAX_LATE_MS, (late[what] + took) / 2));
    });
    return asked + late[what];
  }

  private layer(name: "under" | "over"): HTMLElement | null {
    return this.root?.querySelector<HTMLElement>(`:scope > .card-ghosts.is-${name}`) ?? null;
  }

  /** The layer of the card in view. */
  private get here(): HTMLElement | null {
    return this.root?.querySelector<HTMLElement>(':scope > .card-layer[data-at="here"]') ?? null;
  }

  /** The layer of the card in play. */
  private get live(): HTMLElement | null {
    return this.root?.querySelector<HTMLElement>(":scope > .card-layer:not(.is-past)") ?? null;
  }

  /** The place of the card in view, with the pile under it. */
  get place(): HTMLElement | null {
    return placeOf(this.here);
  }

  private get card(): HTMLElement | null {
    return cardOf(this.here);
  }

  /** Whatever was still leaving is gone. */
  private sweep(): void {
    for (const pictures of [this.layer("over"), this.layer("under")]) if (pictures?.firstChild) pictures.replaceChildren();
    this.flight?.();
  }

  /** A picture of the card in view; its buttons fade away with it. */
  private lift(at: number): HTMLElement | null {
    const over = this.layer("over");
    const card = this.card;
    if (!over || !card || motionMode() === "reduced") return null;
    this.sweep();
    const dock = dockOf(this.here);
    if (!dock) return picture(card, over);
    const [buttons, old] = pictures([dock, card], over);
    dropAway(buttons, at);
    return old;
  }

  /**
   * The card in view slides away, and its word with it: whatever is still to be said (a slow recording, a voice that takes
   * its time) is called off, and the rest of what is being said fades before the next card lies there.
   */
  private slide(at: number): void {
    sfx.slide(at);
    stopSpeaking(DEAL_LAND_MS);
  }

  private arrive(run: (card: HTMLElement, here: HTMLElement) => void): Arrival {
    return () => {
      const { here, card } = this;
      if (here && card) run(card, here);
    };
  }

  /** The card in play is turned over: the same card shows its other side. */
  turn(at: number): Arrival {
    this.release();
    const old = this.lift(at);
    sfx.flip(at);
    return this.arrive((card) => turnOver(old, card, at));
  }

  /** The card in play is put aside (or goes back under the pile, `again`) and the next one comes up. */
  next(at: number, again = false): Arrival {
    const { off, speed } = this.release();
    const old = this.lift(at);
    const under = this.layer("under");
    this.slide(at);
    sfx.deal(at + DEAL_LAND_MS);
    if (old) {
      if (again && under) tuckUnder(old, under, at, off);
      else putAside(old, at, { gone: off, speed });
    }
    return this.arrive((card) => {
      comeUp(old, card, at);
      // A finger had uncovered the blank top of the pile: the question appears on it.
      if (off > 0) fadeIn(card, at);
    });
  }

  // -- looking back ------------------------------------------------------------------------------

  /** A finger takes the card in view. `leaves`: pushed to the left it will go. */
  grab(leaves: boolean): void {
    this.sweep();
    this.release();
    const { here, card } = this;
    if (!here || !card) return;
    settle(card);
    this.measure();
    this.leaves = leaves && motionMode() === "full";
    this.hand = { card, other: null, over: false };
    here.dataset.moves = "held";
  }

  /** The card before the one in view (1) or the one after it (-1) is seen from now on. False: it is not on the page yet. */
  uncover(way: Side): boolean {
    const { here, hand } = this;
    const layer = this.root?.querySelector<HTMLElement>(`:scope > .card-layer[data-back="${Number(here?.dataset.back) + way}"]`) ?? null;
    const other = cardOf(layer);
    if (!here || !hand || !layer || !other) return false;
    const over = way > 0;
    // One that lies underneath would stand out at once if it had another height: it fades in.
    const fades = !over && Math.abs(heightOf(layer) - heightOf(here)) > 4;
    this.hand = { ...hand, other, over };
    layer.dataset.moves = over ? "over" : "under";
    // The pile is under that one now.
    if (!over) here.dataset.moves = "bare";
    if (fades) fadeIn(placeOf(layer));
    return true;
  }

  private measure(): void {
    const box = this.place?.getBoundingClientRect();
    if (!box) return;
    this.far = offTable(box);
    this.wide = box.left > 60;
  }

  /** The way a finger has made, from 0 to 1 (off the table). */
  private way(x: number): number {
    return Math.min(1, Math.abs(x) / this.far);
  }

  /** How clear a card is on its way in from the side: over the edge of a phone it needs no fading. */
  private clear(gone: number): number {
    return this.wide ? asideClear(gone) : 1;
  }

  /** The finger is `x` pixels from where it took the card. */
  hold(x: number): void {
    if (!this.hand) return;
    const { card, other, over } = this.hand;
    this.pushed = x;
    if (other && over) {
      const gone = 1 - this.way(x);
      other.style.transform = asidePose(gone, this.far);
      if (this.wide) other.style.opacity = String(this.clear(gone));
      card.style.transform = belowPose(1 - gone);
    } else if (other || (this.leaves && x < 0)) {
      const gone = this.way(x);
      card.style.transform = asidePose(gone, this.far);
      if (other) other.style.transform = belowPose(1 - gone);
    } else {
      card.style.transform = `translate(${lean(x).toFixed(1)}px, 0px) rotate(${(lean(x) / 24).toFixed(2)}deg) scale(1)`;
    }
  }

  /** Every layer is where the page has it. */
  private still(): void {
    for (const layer of this.root?.querySelectorAll<HTMLElement>(":scope > .card-layer[data-moves]") ?? []) delete layer.dataset.moves;
  }

  /** The finger is off the cards. Returns how far it had come, from 0 to 1: with the card before (`back`) or with the one in view (`off`), and how fast it was. */
  private release(): { back: number; off: number; speed: number } {
    const { hand, pushed, speed } = this;
    this.hand = null;
    this.pushed = 0;
    this.speed = 0;
    if (!hand) return { back: 0, off: 0, speed: 0 };
    for (const card of [hand.card, hand.other]) {
      card?.style.removeProperty("transform");
      card?.style.removeProperty("opacity");
    }
    this.still();
    const way = this.way(pushed);
    return { back: hand.over ? way : 0, off: pushed < 0 && (hand.other || this.leaves) ? way : 0, speed };
  }

  /** `layer` is seen until its `moves` are over, though it is not the one in view. */
  private fly(layer: HTMLElement, where: "over" | "under", moves: (Animation | null)[]): void {
    layer.dataset.moves = where;
    const end = () => {
      if (this.flight !== end) return;
      this.flight = null;
      this.still();
      for (const move of moves) move?.cancel();
    };
    this.flight = end;
    Promise.all(moves.map((move) => move?.finished)).then(end, end);
  }

  /** The card before comes back onto the pile. Returns its arrival, and when it lies there. */
  back(at: number): { arrive: Arrival; lands: number } {
    if (!this.hand) this.measure();
    const { back, speed } = this.release();
    this.sweep();
    const from = motionMode() === "full" ? this.here : null;
    const inPlay = this.here === this.live;
    const gone = 1 - back;
    const px = this.far * gone;
    const calm = BACK_LAND_MS * (0.5 + 0.5 * gone);
    const glide = carryOn(px, back > 0 ? speed : (2 * px) / calm, calm, true);
    this.slide(at);
    sfx.deal(at + glide.ms);
    const moves = from ? [goUnder(cardOf(from), at, back, glide.ms), inPlay ? dropDock(dockOf(from), at) : null] : [];
    if (from) this.fly(from, "under", moves);
    const arrive = this.arrive((card, here) => {
      if (from) {
        if (heightOf(from) > heightOf(here) + 4) moves.push(fadeUnder(placeOf(from), at, glide.ms));
        // The card it covers is the top of its pile, but still has its own.
        here.dataset.moves = "bare";
      }
      comeBack(card, at, this.far, { gone, clear: this.clear(gone) }, glide);
      if (inPlay) raise(dockOf(here), at);
    });
    return { arrive, lands: at + glide.ms };
  }

  /** The earlier card in view goes to its side again, and the one after it (`inPlay`: the card in play) comes up. */
  on(at: number, inPlay: boolean): { arrive: Arrival; lands: number } {
    if (!this.hand) this.measure();
    const { off, speed } = this.release();
    this.sweep();
    const from = this.here;
    const old = cardOf(from);
    this.slide(at);
    sfx.deal(at + DEAL_LAND_MS);
    if (from && old && motionMode() === "full") {
      this.fly(from, "over", [goAside(old, at, this.far, { gone: off, speed }), inPlay ? dropDock(dockOf(from), at) : null]);
    }
    const arrive = this.arrive((card, here) => {
      if (off > 0) comeUp(null, card, at, belowPose(1 - off));
      else comeUp(old, card, at);
      if (inPlay) raise(dockOf(here), at);
    });
    return { arrive, lands: at + DEAL_LAND_MS };
  }

  /** Let go too early: everything goes back to where it was. */
  rest(at: number): void {
    const { here, hand } = this;
    if (!here || !hand) return;
    const { card, other, over } = hand;
    const pose = card.style.transform;
    const { back, off } = this.release();
    this.sweep();
    springBack(card, at, pose);
    const layer = other?.closest<HTMLElement>(".card-layer");
    if (!other || !layer) return;
    if (over) return this.fly(layer, "over", [goAside(other, at, this.far, { gone: 1 - back, clear: this.clear(1 - back) })]);
    this.fly(layer, "under", [goUnder(other, at, 1 - off, SPRING_MS)]);
    here.dataset.moves = "bare";
  }

  /** The card in play waits for its player. What had the keyboard in it (`active`, a field that was being written in) gives it up. */
  park(active: Element | null): void {
    this.focused = active instanceof HTMLElement && this.live?.contains(active) ? active : null;
    this.focused?.blur();
  }

  /**
   * Its player is back, and goes on where they were. At once, not with the next render: an iPhone
   * shows its keyboard only for a field that is entered during the touch itself.
   */
  unpark(): void {
    const layer = this.live;
    if (!layer) return;
    layer.inert = false;
    layer.dataset.at = "here";
    if (this.focused?.isConnected) this.focused.focus({ preventScroll: true });
    this.focused = null;
  }

  /** The buttons of the earlier card in view have the keyboard: the one that was just pressed, or the way on. */
  enter(back: boolean): void {
    const [previous, next] = dockOf(this.here)?.querySelectorAll("button") ?? [];
    (back && previous && !previous.disabled ? previous : next)?.focus({ preventScroll: true });
  }

  /** "¿Le o la?" is open: pushing the card, or an arrow key, is an answer to it. */
  get asksForPush(): boolean {
    return !!this.live?.querySelector(".swipe-card");
  }

  /** The first card is taken off the deck. */
  draw(at: number): Arrival {
    const stack = this.root?.querySelector<HTMLElement>(".shuffle-stack");
    const over = this.layer("over");
    const under = this.layer("under");
    sfx.flip(at);
    let deck: { top: HTMLElement; rest: HTMLElement } | null = null;
    if (stack?.lastElementChild instanceof HTMLElement && over && under && motionMode() === "full") {
      const top = picture(stack.lastElementChild, over);
      const rest = picture(stack, under);
      rest.lastElementChild?.remove();
      deck = { top, rest };
    }
    return this.arrive((card) => drawCard(deck, card, at));
  }

  /**
   * Shuffle the deck while the session loads; resolves when the first card can be drawn. The
   * picture and its sound start on the same beat, and `skip()` ends both.
   */
  async shuffle(loading: Promise<unknown>, alive: () => boolean, showing: (on: boolean) => void): Promise<void> {
    if (motionMode() === "reduced") return;
    let ready = false;
    let skipped = false;
    loading.then(
      () => (ready = true),
      () => (ready = true),
    );
    const hurried = new Promise<void>((resolve) => {
      this.hurry = () => {
        skipped = true;
        resolve();
      };
    });
    await nextFrame();
    const stack = this.root?.querySelector<HTMLElement>(".shuffle-stack");
    if (!stack || !alive()) return;
    showing(true);
    while (alive() && !skipped) {
      const at = beat();
      this.rustle = sfx.shuffle(at);
      const cards = riffle(stack, at);
      await Promise.race([cards.done, hurried]);
      if (skipped) {
        cards.stop();
        this.rustle?.stop(50);
      }
      this.rustle = null;
      if (ready || skipped) break;
      await Promise.race([loading, hurried, wait(REST_MS)]);
      if (ready) break;
    }
    if (alive()) showing(false);
  }

  /** A tap or a key during the shuffle: get on with it. */
  skip = (): void => this.hurry();

  /** The page is being left. */
  leave(): void {
    this.hurry();
    this.rustle?.stop(60);
    this.rustle = null;
  }
}

interface TableProps {
  table: Table;
  /** Cards still to come: up to two edges show under the card in play. */
  pile?: number;
  /** The earlier cards, once there are any. */
  look: LookBack;
  children: ComponentChildren;
}

const edges = (cards: number) => Math.max(0, Math.min(2, cards));

export function CardTable({ table, pile = 0, look, children }: TableProps) {
  const { view, made, earlier } = look;
  /** Where the card is that lies `back` cards before the one in play. */
  const layer = (back: number) => ({ "data-back": back, "data-at": back === view ? "here" : "", "data-pile": edges(pile + back), inert: back !== view });
  return (
    <div class="card-table" ref={(el) => void (table.root = el)} {...look.hand}>
      <div class="card-ghosts is-under" aria-hidden="true" />
      <div key="in-play" class="card-layer" {...layer(0)}>
        {children}
      </div>
      {earlier.map((card, i) => {
        const back = earlier.length - i;
        if (back !== view && !made.includes(card.n)) return null;
        return (
          <div key={card.n} class="card-layer is-past" {...layer(back)}>
            <div class="game-stage">
              <div class="card-place">{card.face(look.saying && back === view)}</div>
              {card.below}
              <div class="session-controls session-controls-row">
                <button type="button" class="btn-ghost" onClick={look.back} disabled={back >= earlier.length}>
                  <Icon name="arrow-left" size={20} /> {look.labels.previous}
                </button>
                <button type="button" class="btn-primary" onClick={look.on}>
                  {look.labels.next} <Icon name="arrow-right" size={20} />
                </button>
              </div>
            </div>
          </div>
        );
      })}
      <div class="card-ghosts is-over" aria-hidden="true" />
    </div>
  );
}

const CARDS = Array.from({ length: SHUFFLE_CARDS }, (_, i) => i);

/** The deck on the table: what a session shows from its first paint until its first card. */
export function Deck({ label, shuffling, onSkip }: { label: string; shuffling: boolean; onSkip: () => void }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!event.ctrlKey && !event.metaKey && !event.altKey && event.key !== "Escape" && event.key !== "Tab" && event.key !== "Shift") onSkip();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <div class="game-stage is-opening" onClick={onSkip}>
      <div class="card-place">
        <div class="shuffle-stack" aria-hidden="true">
          {CARDS.map((i) => (
            <span key={i} class="shuffle-card" style={{ top: `${stackLift(i)}px` }} />
          ))}
        </div>
      </div>
      <div class="session-controls">
        <p class={`shuffle-label ${shuffling ? "" : "is-waiting"}`} role="status">
          {shuffling ? label : "…"}
        </p>
      </div>
    </div>
  );
}

/** Returns `after(run)`: `run` is called when this component's next change is on the page, before it is painted. */
export function useAfterRender(): (run: () => void) => void {
  const next = useRef<(() => void) | null>(null);
  useLayoutEffect(() => {
    const run = next.current;
    next.current = null;
    run?.();
  });
  return (run) => {
    next.current = run;
  };
}

/** Returns `later(ms, run)`: a timer that ends with the component. */
export function useLater(): (ms: number, run: () => void) => void {
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  return (ms, run) => {
    const timer = setTimeout(() => {
      timers.current.delete(timer);
      run();
    }, ms);
    timers.current.add(timer);
  };
}

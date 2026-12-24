/**
 * The table of a session: the deck that opens it, the card in play with the pile under it, and the
 * moves from one card to the next. Shared by the games (Round) and the classic cards (StudySession).
 *
 * A move has two halves. `table.next(at)` takes a picture of the card in play and sends it off; the
 * function it returns moves the card that takes its place, and runs once that one is rendered
 * (`useAfterRender`). Both start at `at`, the moment the sounds of the move are planned from.
 *
 * The card in play has a layer of its own. Earlier cards that are looked at (look-back.tsx) come on
 * layers over it; `data-at` says which one is in view ("here") and which one a finger is bringing
 * into view: the one "before" it, from the side, or the one "after" it, from underneath.
 */
import type { ComponentChildren } from "preact";
import { useEffect, useLayoutEffect, useRef } from "preact/hooks";
import type { Playing } from "../../lib/audio-engine";
import { motionMode } from "../../lib/motion";
import {
  SPRING_MS,
  asideClear,
  asidePose,
  backLands,
  belowPose,
  comeBack,
  comeUp,
  drawCard,
  dropAway,
  fadeIn,
  goUnder,
  offTable,
  picture,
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
import { lean } from "../../lib/swipe";
import { DEAL_LAND_MS, SHUFFLE_CARDS } from "../../lib/timeline";
import { Icon } from "../ui/icons";
import type { LookBack } from "./look-back";

/** The cards are late: the deck rests this long and is shuffled once more. */
const REST_MS = 450;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

type Arrival = () => void;
type At = "here" | "before" | "after";

const placeOf = (layer: Element | null) => layer?.querySelector<HTMLElement>(":scope > .game-stage > .card-place") ?? null;
const cardOf = (layer: Element | null) => placeOf(layer)?.querySelector<HTMLElement>(":scope > .game-card") ?? null;
const dockOf = (layer: Element | null) => layer?.querySelector<HTMLElement>(":scope > .game-stage > .session-controls") ?? null;

export class Table {
  root: HTMLElement | null = null;
  private hurry: () => void = () => undefined;
  private rustle: Playing | null = null;
  /** How far a finger has pushed the card in view, and how far is off the table. */
  private pushed = 0;
  private far = 1;
  /** On a phone cards come in over the edge of the screen; on a wide page they fade in. */
  private wide = false;
  /** The card in play may be pushed on to the next one. */
  private leaves = false;
  private focused: HTMLElement | null = null;

  private layer(name: "under" | "over"): HTMLElement | null {
    return this.root?.querySelector<HTMLElement>(`:scope > .card-ghosts.is-${name}`) ?? null;
  }

  private layerAt(at: At): HTMLElement | null {
    return this.root?.querySelector<HTMLElement>(`:scope > .card-layer[data-at="${at}"]`) ?? null;
  }

  /** The layer of the card in play. */
  private get live(): HTMLElement | null {
    return this.root?.querySelector<HTMLElement>(":scope > .card-layer:not(.is-past)") ?? null;
  }

  /** The place of the card in view, with the pile under it. */
  get place(): HTMLElement | null {
    return placeOf(this.layerAt("here"));
  }

  private get card(): HTMLElement | null {
    return cardOf(this.layerAt("here"));
  }

  private sweep(): void {
    this.layer("over")?.replaceChildren();
    this.layer("under")?.replaceChildren();
  }

  /** A picture of the card in view; its buttons fade away with it, unless the next card has the same ones. */
  private lift(at: number, dock = true): HTMLElement | null {
    const over = this.layer("over");
    const card = this.card;
    if (!over || !card || motionMode() === "reduced") return null;
    this.sweep();
    const buttons = dock && dockOf(this.layerAt("here"));
    if (buttons) dropAway(picture(buttons, over), at);
    return picture(card, over);
  }

  private arrive(run: (card: HTMLElement) => void): Arrival {
    return () => {
      if (this.card) run(this.card);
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
    const gone = this.release();
    const old = this.lift(at);
    const under = this.layer("under");
    sfx.slide(at);
    sfx.deal(at + DEAL_LAND_MS);
    if (old) {
      if (again && under) tuckUnder(old, under, at, gone);
      else putAside(old, at, gone);
    }
    return this.arrive((card) => {
      comeUp(old, card, at);
      // A finger had uncovered the blank top of the pile: the question appears on it.
      if (gone > 0) fadeIn(card, at);
    });
  }

  // -- looking back ------------------------------------------------------------------------------

  /** A finger takes the card in view. `leaves`: pushed to the left it will go. */
  grab(leaves: boolean): void {
    this.sweep();
    this.release();
    this.leaves = leaves;
    if (this.card) settle(this.card);
    this.measure();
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
    this.pushed = x;
    const card = this.card;
    const before = cardOf(this.layerAt("before"));
    const after = cardOf(this.layerAt("after"));
    if (!card) return;
    if (before) {
      const gone = 1 - this.way(x);
      before.style.transform = asidePose(gone, this.far);
      before.style.opacity = String(this.clear(gone));
      card.style.transform = belowPose(1 - gone);
    } else if (after || (this.leaves && x < 0 && motionMode() === "full")) {
      const gone = this.way(x);
      card.style.transform = asidePose(gone, this.far);
      if (after) after.style.transform = belowPose(1 - gone);
    } else {
      card.style.transform = `translate(${lean(x).toFixed(1)}px, 0px) rotate(${(lean(x) / 24).toFixed(2)}deg) scale(1)`;
    }
  }

  /** The card after the one in view can be seen from now on. Of another height it would stand out at once: it fades in. */
  uncover(): void {
    const next = placeOf(this.layerAt("after"));
    if (next && Math.abs(next.offsetHeight - (this.place?.offsetHeight ?? 0)) > 4) fadeIn(next);
  }

  /** The finger is off the cards. Returns how far to the left it had brought the one in view, from 0 to 1. */
  private release(): number {
    const x = this.pushed;
    this.pushed = 0;
    for (const layer of this.root?.querySelectorAll(":scope > .card-layer") ?? []) {
      const card = cardOf(layer);
      card?.style.removeProperty("transform");
      card?.style.removeProperty("opacity");
    }
    return this.leaves || this.layerAt("after") ? this.way(Math.min(0, x)) : 0;
  }

  /** The card before comes back onto the pile. Returns its arrival, and when it lies there. */
  back(at: number): { arrive: Arrival; lands: number } {
    const gone = 1 - (this.layerAt("before") ? this.way(this.pushed) : 0);
    this.release();
    this.measure();
    this.sweep();
    const from = this.layerAt("here");
    const [over, under, place, dock] = [this.layer("over"), this.layer("under"), placeOf(from), dockOf(from)];
    const inPlay = from === this.live;
    const lands = backLands(gone);
    sfx.slide(at);
    sfx.deal(at + lands);
    if (over && under && place && motionMode() === "full") {
      if (inPlay && dock) dropAway(picture(dock, over), at);
      const card = cardOf(from);
      if (card) settle(card);
      under.dataset.pile = from?.dataset.pile;
      goUnder(picture(place, under), at, 1 - gone, lands);
    }
    const arrive = this.arrive((card) => {
      comeBack(card, at, gone, this.far, this.clear(gone));
      if (inPlay) raise(dockOf(this.layerAt("here")), at);
    });
    return { arrive, lands: at + lands };
  }

  /** The earlier card in view goes to its side again, and the one after it (`inPlay`: the card in play) comes up. */
  on(at: number, inPlay: boolean): { arrive: Arrival; lands: number } {
    const gone = this.release();
    const old = this.lift(at, inPlay);
    sfx.slide(at);
    sfx.deal(at + DEAL_LAND_MS);
    if (old) putAside(old, at, gone);
    const arrive = this.arrive((card) => {
      if (gone > 0) comeUp(null, card, at, belowPose(1 - gone));
      else comeUp(old, card, at);
      if (inPlay) raise(dockOf(this.layerAt("here")), at);
    });
    return { arrive, lands: at + DEAL_LAND_MS };
  }

  /** Let go too early: everything goes back to where it was. */
  rest(at: number): Arrival {
    const before = cardOf(this.layerAt("before"));
    const after = this.layerAt("after");
    const pose = this.card?.style.transform ?? "";
    const way = this.way(this.pushed);
    this.release();
    this.sweep();
    const [over, under, place] = [this.layer("over"), this.layer("under"), placeOf(after)];
    if (over && before) putAside(picture(before, over), at, 1 - way, this.clear(1 - way));
    if (under && place) {
      under.dataset.pile = after?.dataset.pile;
      goUnder(picture(place, under), at, 1 - way, SPRING_MS);
    }
    return this.arrive((card) => springBack(card, at, pose, !!after));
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
    const [previous, next] = dockOf(this.layerAt("here"))?.querySelectorAll("button") ?? [];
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
  const { view, coming, earlier } = look;
  /** Where the card that lies `back` cards before the one in play is now. */
  const at = (back: number): At | "" => (back === view ? "here" : coming && back === view + coming ? (coming > 0 ? "before" : "after") : "");
  /** The pile under it. A card that comes from the side has none yet, nor one that lets the next card be seen. */
  const under = (back: number) => (at(back) === "before" || (at(back) === "here" && coming < 0 && view > 0) ? 0 : edges(pile + back));
  const shown = [view + 1, view, view - 1].filter((back) => back > 0 && at(back) !== "");
  return (
    <div class="card-table" ref={(el) => void (table.root = el)} {...look.hand}>
      <div class="card-ghosts is-under" aria-hidden="true" />
      <div key="in-play" class="card-layer" data-at={at(0)} data-pile={under(0)} inert={view > 0}>
        {children}
      </div>
      {shown.map((back) => {
        const card = earlier[earlier.length - back];
        return (
          <div key={card.n} class="card-layer is-past" data-at={at(back)} data-pile={under(back)} inert={back !== view}>
            <div class="game-stage">
              <div class="card-place">{card.face(look.saying && back === view)}</div>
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

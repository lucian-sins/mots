/**
 * The table of a session: the deck that opens it, the card in play with the pile under it, and the
 * moves from one card to the next. Shared by the games (Round) and the classic cards (StudySession).
 *
 * A move has two halves. `table.next(at)` takes a picture of the card in play and sends it off; the
 * function it returns moves the card that takes its place, and runs once that one is rendered
 * (`useAfterRender`). Both start at `at`, the moment the sounds of the move are planned from.
 */
import type { ComponentChildren } from "preact";
import { useEffect, useLayoutEffect, useRef } from "preact/hooks";
import type { Playing } from "../../lib/audio-engine";
import { motionMode } from "../../lib/motion";
import { comeUp, drawCard, dropAway, picture, putAside, riffle, stackLift, tuckUnder, turnOver } from "../../lib/moves";
import { beat, sfx } from "../../lib/sfx";
import { DEAL_LAND_MS, SHUFFLE_CARDS } from "../../lib/timeline";

/** The cards are late: the deck rests this long and is shuffled once more. */
const REST_MS = 450;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

type Arrival = () => void;

export class Table {
  root: HTMLElement | null = null;
  private hurry: () => void = () => undefined;
  private rustle: Playing | null = null;

  private layer(name: "under" | "over"): HTMLElement | null {
    return this.root?.querySelector<HTMLElement>(`:scope > .card-ghosts.is-${name}`) ?? null;
  }

  /** The card in play. */
  private get card(): HTMLElement | null {
    return this.root?.querySelector<HTMLElement>(".card-place > .game-card") ?? null;
  }

  /** A picture of the card in play; its buttons fade away with it. */
  private lift(at: number): HTMLElement | null {
    const over = this.layer("over");
    const card = this.card;
    if (!over || !card || motionMode() === "reduced") return null;
    over.replaceChildren();
    this.layer("under")?.replaceChildren();
    const dock = this.root?.querySelector<HTMLElement>(".session-controls");
    if (dock) dropAway(picture(dock, over), at);
    return picture(card, over);
  }

  private arrive(run: (card: HTMLElement) => void): Arrival {
    return () => {
      if (this.card) run(this.card);
    };
  }

  /** The card in play is turned over: the same card shows its other side. */
  turn(at: number): Arrival {
    const old = this.lift(at);
    sfx.flip(at);
    return this.arrive((card) => turnOver(old, card, at));
  }

  /** The card in play is put aside (or goes back under the pile, `again`) and the next one comes up. */
  next(at: number, again = false): Arrival {
    const old = this.lift(at);
    const under = this.layer("under");
    sfx.slide(at);
    sfx.deal(at + DEAL_LAND_MS);
    if (old) {
      if (again && under) tuckUnder(old, under, at);
      else putAside(old, at);
    }
    return this.arrive((card) => comeUp(old, card, at));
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
  children: ComponentChildren;
}

export function CardTable({ table, pile = 0, children }: TableProps) {
  return (
    <div class="card-table" data-pile={Math.max(0, Math.min(2, pile))} ref={(el) => void (table.root = el)}>
      <div class="card-ghosts is-under" aria-hidden="true" />
      {children}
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

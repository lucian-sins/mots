/**
 * Pages fetched ahead (on press, or the tabs while nothing happens) and pages just left, kept in
 * memory for a short while so that a tap or Back shows them at once.
 *
 * A kept page is only shown while it is still true: anything that may have changed the data (every
 * request that is not a plain read) makes the store forget all of them.
 */

export interface Page {
  /** Where the answer came from, after redirects. */
  url: string;
  html: string;
  /** A normal page (not an error page): may be kept for the next visit. */
  ok: boolean;
}

/** A page fetched ahead or left moments ago is shown again without asking the server. */
export const FRESH_MS = 30_000;
/** Going back shows the page as it was left, like any app does, unless something changed since. */
export const BACK_MS = 10 * 60_000;
const MAX_PAGES = 24;

interface Kept {
  at: number;
  /** The state of the data when the request left. */
  epoch: number;
  page: Promise<Page | null>;
}

export class PageStore {
  private kept = new Map<string, Kept>();
  private epoch = 0;

  constructor(
    private readonly read: (href: string) => Promise<Page | null>,
    private readonly now: () => number = () => Date.now(),
  ) {}

  private valid(href: string, maxAge: number): Kept | null {
    const hit = this.kept.get(href);
    return hit && hit.epoch === this.epoch && this.now() - hit.at < maxAge ? hit : null;
  }

  private ask(href: string): Kept {
    const kept: Kept = { at: this.now(), epoch: this.epoch, page: this.read(href).catch(() => null) };
    this.kept.delete(href);
    this.kept.set(href, kept);
    // Oldest first: a Map keeps the order in which the pages were asked for.
    for (const old of this.kept.keys()) {
      if (this.kept.size <= MAX_PAGES) break;
      this.kept.delete(old);
    }
    // A failure or an error page is shown to whoever asked for it, then asked for again.
    void kept.page.then((page) => {
      if (!page?.ok && this.kept.get(href) === kept) this.kept.delete(href);
    });
    return kept;
  }

  /** Fetch a page that will probably be wanted next. */
  warm(href: string): void {
    if (!this.valid(href, FRESH_MS)) this.ask(href);
  }

  /** The page, from memory when it is still true, else from the server. */
  take(href: string, options: { back?: boolean; once?: boolean } = {}): Promise<Page | null> {
    const hit = this.valid(href, options.back ? BACK_MS : FRESH_MS) ?? this.ask(href);
    // A study round is dealt anew on every visit.
    if (options.once) this.kept.delete(href);
    return hit.page;
  }

  /** The data may have changed: nothing kept, and nothing on its way, is shown from memory. */
  forget(): void {
    this.epoch += 1;
    this.kept.clear();
  }
}

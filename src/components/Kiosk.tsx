import { useState } from "preact/hooks";
import { fmt, type Dict } from "../i18n";
import { go } from "../lib/go";
import { KIOSK_LEVELS, type KioskLevel, kioskIconSrc } from "../lib/kiosk-shelf";
import { postJson } from "./ui/api";
import { Icon } from "./ui/icons";
import { toast } from "./ui/toast";

export interface KioskRow {
  key: string;
  level: KioskLevel;
  title: string;
  /** Their own deck when they have taken it, else "". */
  id: string;
}

interface Props {
  decks: KioskRow[];
  /** The level that is open first. */
  start: KioskLevel;
  labels: Dict["kiosk"];
}

/** The shelves of the kiosk: a level at a time, a tile per deck. The + takes it; the tile shows its words first. */
export default function Kiosk({ decks, start, labels: t }: Props) {
  const [level, setLevel] = useState(start);
  const [mine, setMine] = useState<Record<string, string>>(() => Object.fromEntries(decks.filter((deck) => deck.id).map((deck) => [deck.key, deck.id])));
  const [taking, setTaking] = useState<string[]>([]);

  function show(event: MouseEvent, next: KioskLevel) {
    event.preventDefault();
    setLevel(next);
    // Whoever comes back from the words of a deck finds the shelf it was on.
    window.history.replaceState(window.history.state, "", `?level=${next}`);
  }

  async function take({ key, title }: KioskRow) {
    if (taking.includes(key)) return;
    setTaking((now) => [...now, key]);
    try {
      const { id } = await postJson<{ id: string }>("/api/kiosk", { key }, t.failed);
      setMine((now) => ({ ...now, [key]: id }));
      toast(fmt(t.taken, { name: title }), { actionLabel: t.open, onAction: () => go(`/app/decks/${id}`) });
    } catch {
      toast(t.failed);
    } finally {
      setTaking((now) => now.filter((one) => one !== key));
    }
  }

  return (
    <>
      <nav class="segmented page-tabs kiosk-levels" aria-label={t.level}>
        {KIOSK_LEVELS.map((one) => (
          <a key={one} href={`?level=${one}`} class="segmented-item" aria-current={level === one ? "page" : undefined} onClick={(event) => show(event, one)}>
            {t.levels[one]}
          </a>
        ))}
      </nav>
      <ul class="kiosk-shelf">
        {decks.filter((deck) => deck.level === level).map((deck) => {
          const id = mine[deck.key];
          return (
            <li key={deck.key} class="kiosk-deck">
              <a href={id ? `/app/decks/${id}` : `/app/kiosk/${deck.key}`} class="kiosk-deck-link">
                <img src={kioskIconSrc(deck.key)} width={64} height={64} alt="" />
                <span>{deck.title}</span>
                {id ? <span class="sr-only">{t.yours}</span> : null}
              </a>
              {id ? (
                <span class="kiosk-yours" aria-hidden="true"><Icon name="check" size={22} /></span>
              ) : (
                <button type="button" class="kiosk-take" aria-label={fmt(t.take, { name: deck.title })} aria-busy={taking.includes(deck.key)} onClick={() => void take(deck)}>
                  <Icon name="plus" size={22} />
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

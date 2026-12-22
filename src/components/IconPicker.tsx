import { ICON_SET_KEYS, iconSetValue } from "../lib/icon-set";
import { DeckGlyph } from "./DeckGlyph";

interface Props {
  /** Stored value (`img:<key>`); anything else (an old emoji or line icon) leaves nothing selected. */
  value: string;
  onChange: (value: string) => void;
  labels: { group: string; names: Record<(typeof ICON_SET_KEYS)[number], string> };
}

const COLUMNS = 4;

/**
 * The illustrated icon set as a radio group (roving tabindex; arrows move and
 * select). Shared by the deck sheets and the class form; the no-JS Astro forms
 * use IconPickerField.astro, which has the same look.
 */
export function IconPicker({ value, onChange, labels }: Props) {
  const selected = ICON_SET_KEYS.findIndex((key) => iconSetValue(key) === value);

  function onKeyDown(event: KeyboardEvent, index: number) {
    const last = ICON_SET_KEYS.length - 1;
    let next = index;
    if (event.key === "ArrowRight") next = index === last ? 0 : index + 1;
    else if (event.key === "ArrowLeft") next = index === 0 ? last : index - 1;
    else if (event.key === "ArrowDown") next = Math.min(index + COLUMNS, last);
    else if (event.key === "ArrowUp") next = Math.max(index - COLUMNS, 0);
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = last;
    else return;
    event.preventDefault();
    onChange(iconSetValue(ICON_SET_KEYS[next]));
    const group = (event.currentTarget as HTMLElement).parentElement;
    (group?.children[next] as HTMLElement | undefined)?.focus();
  }

  return (
    <div class="icon-pick-grid" role="radiogroup" aria-label={labels.group}>
      {ICON_SET_KEYS.map((key, index) => {
        const checked = index === selected;
        return (
          <button
            key={key}
            type="button"
            role="radio"
            class="icon-pick"
            aria-checked={checked}
            aria-label={labels.names[key]}
            title={labels.names[key]}
            tabIndex={checked || (selected < 0 && index === 0) ? 0 : -1}
            onClick={() => onChange(iconSetValue(key))}
            onKeyDown={(event) => onKeyDown(event, index)}
          >
            <DeckGlyph value={iconSetValue(key)} size={36} />
          </button>
        );
      })}
    </div>
  );
}

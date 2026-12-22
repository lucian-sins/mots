import { COVER_KEYS, RANDOM_COVER, badgeSrc, coverSrcSmall, type CoverKey, COVER_NAMES } from "../lib/deck-covers";
import { iconSetValue } from "../lib/icon-set";
import { DeckGlyph } from "./DeckGlyph";

export interface CoverPickerLabels {
  group: string;
  random: string;
  randomHint: string;
  /** What each scene shows (read after its French title by screen readers). */
  names: Record<CoverKey, string>;
}

interface Props {
  /** The chosen key, "random", or '' (nothing chosen: a deck that has no cover yet). */
  value: string;
  onChange: (value: string) => void;
  labels: CoverPickerLabels;
  /** Offer the "Random" tile (the new-deck default). */
  allowRandom?: boolean;
}

/**
 * The eight covers (scene thumbnail with its badge) and "Random" as a radio group:
 * roving tabindex, arrows move and select. The no-JS Astro forms use
 * CoverPickerField.astro, which looks the same.
 */
export function CoverPicker({ value, onChange, labels, allowRandom = true }: Props) {
  const options: string[] = allowRandom ? [RANDOM_COVER, ...COVER_KEYS] : [...COVER_KEYS];
  const selected = options.indexOf(value);

  function onKeyDown(event: KeyboardEvent, index: number) {
    const last = options.length - 1;
    let next = index;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") next = index === last ? 0 : index + 1;
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = index === 0 ? last : index - 1;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = last;
    else return;
    event.preventDefault();
    onChange(options[next]);
    const group = (event.currentTarget as HTMLElement).parentElement;
    (group?.children[next] as HTMLElement | undefined)?.focus();
  }

  return (
    <div class="cover-pick-grid" role="radiogroup" aria-label={labels.group}>
      {options.map((option, index) => {
        const checked = index === selected;
        const isRandom = option === RANDOM_COVER;
        const key = option as CoverKey;
        return (
          <button
            key={option}
            type="button"
            role="radio"
            class={isRandom ? "cover-pick cover-pick-random" : "cover-pick"}
            aria-checked={checked}
            aria-label={isRandom ? `${labels.random}. ${labels.randomHint}` : `${COVER_NAMES[key]}, ${labels.names[key]}`}
            tabIndex={checked || (selected < 0 && index === 0) ? 0 : -1}
            onClick={() => onChange(option)}
            onKeyDown={(event) => onKeyDown(event, index)}
          >
            <span class="cover-pick-thumb">
              {isRandom ? (
                <DeckGlyph value={iconSetValue("sparkles")} size={32} />
              ) : (
                <>
                  <img class="cover-pick-scene" src={coverSrcSmall(key)} alt="" width={640} height={400} loading="lazy" decoding="async" />
                  <img class="cover-pick-badge" src={badgeSrc(key)} alt="" width={28} height={28} loading="lazy" decoding="async" />
                </>
              )}
            </span>
            <span class="cover-pick-name" aria-hidden="true">{isRandom ? labels.random : COVER_NAMES[key]}</span>
          </button>
        );
      })}
    </div>
  );
}

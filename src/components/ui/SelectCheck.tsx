import { Icon } from "./icons";

interface Props {
  selected: boolean;
  /** While selecting the whole row is the target and the circle is only a visual cue. */
  selecting: boolean;
  /** Accessible name when it is a button (outside selection mode), e.g. "Seleccionar le pain". */
  label: string;
  onToggle: (event: MouseEvent) => void;
}

/**
 * The 26px check circle at the start (phone) or top-right (desktop card) of a
 * row. Outside selection mode it is a real button (hover/focus on desktop) that
 * enters the mode; inside it only mirrors the row's `aria-selected`.
 */
export function SelectCheck({ selected, selecting, label, onToggle }: Props) {
  const className = selected ? "sel-check is-on" : "sel-check";
  if (selecting) {
    return (
      <span class={className} aria-hidden="true">
        {selected ? <Icon name="check" size={16} /> : null}
      </span>
    );
  }
  return (
    <button
      type="button"
      class={`${className} sel-check-btn`}
      aria-label={label}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onToggle(event);
      }}
    />
  );
}

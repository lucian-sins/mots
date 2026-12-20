import { fmt } from "../../i18n";
import type { Dict } from "../../i18n";
import { Icon } from "./icons";

interface Props {
  count: number;
  onExit: () => void;
  onSelectAll: () => void;
  /** Everything is already selected: the "Todas" button is disabled. */
  allSelected?: boolean;
  labels: Dict["ui"];
}

/** Top bar while selecting: ✕ · "3 seleccionadas" (announced politely) · Todas. */
export function SelectionBar({ count, onExit, onSelectAll, allSelected, labels }: Props) {
  const text = fmt(count === 1 ? labels.selected.one : labels.selected.other, { n: count });
  return (
    <div class="selection-bar" role="toolbar" aria-label={labels.actions}>
      <button type="button" class="selection-bar-exit" aria-label={labels.exitSelection} onClick={onExit}>
        <Icon name="close" />
      </button>
      <span class="selection-bar-count" aria-live="polite" aria-atomic="true">
        {text}
      </span>
      <button type="button" class="selection-bar-all" disabled={allSelected} onClick={onSelectAll}>
        {labels.selectAll}
      </button>
    </div>
  );
}

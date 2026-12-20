import type { ComponentChildren } from "preact";
import { useState } from "preact/hooks";
import type { Dict } from "../../i18n";
import { splitActions } from "./actions";
import { Icon } from "./icons";
import { Sheet } from "./Sheet";

export interface BarAction {
  id: string;
  label: string;
  icon: ComponentChildren;
  onSelect: () => void;
  /** Shown last, in the destructive colour. */
  destructive?: boolean;
  disabled?: boolean;
  /** Why it is disabled; shown under the bar ("Solo el dueño puede archivar"). */
  disabledReason?: string;
}

interface Props {
  /** Up to 4 are shown (destructive last); extras move to "Más". */
  actions: BarAction[];
  /** Always in the "Más" sheet. */
  more?: BarAction[];
  labels: Dict["ui"];
}

/**
 * Dark bulk-action bar. Phone: fixed to the bottom, in place of the tab bar.
 * Desktop: a sticky toolbar. At most 4 actions plus "Más"; disabled actions
 * explain themselves instead of vanishing.
 */
export function ActionBar({ actions, more = [], labels }: Props) {
  const [moreOpen, setMoreOpen] = useState(false);
  const { bar, overflow } = splitActions(actions, more);
  const reasons = [...bar, ...overflow]
    .filter((action) => action.disabled && action.disabledReason)
    .map((action) => action.disabledReason as string);

  return (
    <>
      <div class="action-bar" role="toolbar" aria-label={labels.actions}>
        {reasons.length ? (
          <p class="action-bar-reason" id="action-bar-reason">
            {reasons.join(" · ")}
          </p>
        ) : null}
        <div class="action-bar-row">
          {bar.map((action) => (
            <button
              key={action.id}
              type="button"
              class={action.destructive ? "action-bar-btn is-destructive" : "action-bar-btn"}
              disabled={action.disabled}
              aria-describedby={action.disabled && action.disabledReason ? "action-bar-reason" : undefined}
              onClick={action.onSelect}
            >
              {action.icon}
              <span>{action.label}</span>
            </button>
          ))}
          {overflow.length ? (
            <button type="button" class="action-bar-btn" aria-haspopup="dialog" onClick={() => setMoreOpen(true)}>
              <Icon name="more" />
              <span>{labels.more}</span>
            </button>
          ) : null}
        </div>
      </div>
      <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title={labels.more} closeLabel={labels.close}>
        <ul class="sheet-list">
          {overflow.map((action) => (
            <li key={action.id}>
              <button
                type="button"
                class={action.destructive ? "sheet-item is-destructive" : "sheet-item"}
                disabled={action.disabled}
                onClick={() => {
                  setMoreOpen(false);
                  action.onSelect();
                }}
              >
                {action.icon}
                <span>{action.label}</span>
              </button>
              {action.disabled && action.disabledReason ? <p class="sheet-item-reason">{action.disabledReason}</p> : null}
            </li>
          ))}
        </ul>
      </Sheet>
    </>
  );
}

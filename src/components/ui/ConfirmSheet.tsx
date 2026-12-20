import type { ComponentChildren } from "preact";
import type { Dict } from "../../i18n";
import { Sheet } from "./Sheet";

interface Props {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  /** "¿Eliminar 2 decks?" */
  title: string;
  /** What will actually be lost, with real numbers ("Se borrarán 13 tarjetas…"). */
  consequence: ComponentChildren;
  /** Names the damage: "Eliminar 2 decks", never a bare "Aceptar". */
  confirmLabel: string;
  /** The reversible alternative, e.g. "Archivar en su lugar". */
  alternativeLabel?: string;
  onAlternative?: () => void;
  labels: Dict["ui"];
}

/**
 * Confirmation for irreversible actions (proposal §f.3). The consequence is
 * spelled out; focus starts on Cancelar; the destructive button is a ghost
 * (terracotta-deep text and border), never the one filled terracotta button.
 * Closes itself after Confirm or the alternative.
 */
export function ConfirmSheet({
  open,
  onClose,
  onConfirm,
  title,
  consequence,
  confirmLabel,
  alternativeLabel,
  onAlternative,
  labels,
}: Props) {
  return (
    <Sheet open={open} onClose={onClose} title={title} closeLabel={labels.close}>
      <div class="confirm-text">{consequence}</div>
      <div class="confirm-actions">
        {alternativeLabel && onAlternative ? (
          <button
            type="button"
            class="btn-ghost"
            onClick={() => {
              onClose();
              onAlternative();
            }}
          >
            {alternativeLabel}
          </button>
        ) : null}
        <button
          type="button"
          class="btn-destructive"
          onClick={() => {
            onClose();
            onConfirm();
          }}
        >
          {confirmLabel}
        </button>
        <button type="button" class="btn-ghost confirm-cancel" data-autofocus onClick={onClose}>
          {labels.cancel}
        </button>
      </div>
    </Sheet>
  );
}

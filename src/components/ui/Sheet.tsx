import type { ComponentChildren } from "preact";
import { useEffect, useId, useRef } from "preact/hooks";
import { pushLayer, type Layer } from "./history-layer";
import { Icon } from "./icons";

interface Props {
  open: boolean;
  /** Called when the user dismisses the sheet (✕, scrim, Esc, system Back). The parent sets `open` to false. */
  onClose: () => void;
  title: string;
  closeLabel: string;
  children: ComponentChildren;
  /** Fixed area under the scrolling body (buttons). */
  footer?: ComponentChildren;
  class?: string;
}

/**
 * Bottom sheet on phones, centred dialog from 768px. A native `<dialog>` opened
 * with `showModal()`, so the focus trap, inert background and "return focus to
 * the opener" are the browser's. It pushes a history entry while open: Back
 * closes it before it leaves the page. Put `data-autofocus` on the element that
 * should receive focus first (the browser otherwise picks the first focusable).
 */
export function Sheet({ open, onClose, title, closeLabel, children, footer, class: extra }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const layer = useRef<Layer | null>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const pressedScrim = useRef(false);
  const titleId = useId();

  useEffect(() => {
    const el = dialog.current;
    if (!open || !el) return;
    if (!el.open) el.showModal();
    layer.current = pushLayer(() => {
      layer.current = null;
      closeRef.current();
    });
    // The browser focuses the first control (the ✕); start on the dialog itself instead, unless asked.
    (el.querySelector<HTMLElement>("[data-autofocus]") ?? el.querySelector<HTMLElement>(".sheet-panel"))?.focus({
      preventScroll: true,
    });
    return () => {
      layer.current?.release();
      layer.current = null;
      if (el.open) el.close();
    };
  }, [open]);

  return (
    <dialog
      ref={dialog}
      class={extra ? `sheet ${extra}` : "sheet"}
      aria-labelledby={titleId}
      onCancel={(event) => {
        // Esc: let the parent decide; the effect cleanup closes the dialog.
        event.preventDefault();
        onClose();
      }}
      onPointerDown={(event) => {
        pressedScrim.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        // A click on the backdrop targets the <dialog> itself; ignore drags that began inside.
        if (event.target === event.currentTarget && pressedScrim.current) onClose();
        pressedScrim.current = false;
      }}
    >
      <div class="sheet-panel" tabIndex={-1}>
        <div class="sheet-grab" aria-hidden="true" />
        <header class="sheet-head">
          <h2 id={titleId} class="sheet-title">
            {title}
          </h2>
          <button type="button" class="sheet-close" aria-label={closeLabel} onClick={onClose}>
            <Icon name="close" />
          </button>
        </header>
        <div class="sheet-body">{children}</div>
        {footer ? <div class="sheet-foot">{footer}</div> : null}
      </div>
    </dialog>
  );
}

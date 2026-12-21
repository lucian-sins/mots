/**
 * The card sheet on the deck page: tapping a card row opens ONE shared <dialog>
 * filled from that card's <template> (so 500 cards do not mean 500 dialogs).
 * Same shell and history behaviour as ui/Sheet: Back, Esc, ✕ and the scrim close it.
 * Audio buttons inside keep working: global.ts listens on the document.
 */
import { pushLayer, type Layer } from "../components/ui/history-layer";

const dialog = document.getElementById("card-sheet") as HTMLDialogElement | null;

if (dialog) {
  const body = dialog.querySelector<HTMLElement>("[data-card-body]")!;
  const title = dialog.querySelector<HTMLElement>("[data-card-title]")!;
  let layer: Layer | null = null;
  let pressedScrim = false;

  const close = () => {
    layer?.release();
    layer = null;
    if (dialog.open) dialog.close();
  };

  const open = (id: string) => {
    const tpl = document.querySelector<HTMLTemplateElement>(`template[data-card-tpl="${CSS.escape(id)}"]`);
    if (!tpl || dialog.open) return;
    body.replaceChildren(tpl.content.cloneNode(true));
    title.textContent = tpl.dataset.title ?? "";
    title.lang = tpl.dataset.titleLang ?? "";
    dialog.showModal();
    layer = pushLayer(() => {
      layer = null;
      if (dialog.open) dialog.close();
    });
    dialog.querySelector<HTMLElement>(".sheet-panel")?.focus({ preventScroll: true });
    body.scrollTop = 0;
  };

  document.addEventListener("click", (event) => {
    const row = (event.target as HTMLElement | null)?.closest<HTMLElement>("[data-card-open]");
    if (row) open(row.dataset.cardOpen ?? "");
  });
  dialog.querySelector("[data-card-close]")?.addEventListener("click", close);
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    close();
  });
  dialog.addEventListener("pointerdown", (event) => {
    pressedScrim = event.target === dialog;
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog && pressedScrim) close();
    pressedScrim = false;
  });

  const hash = window.location.hash.match(/^#card-(.+)$/);
  if (hash) open(decodeURIComponent(hash[1]));
}

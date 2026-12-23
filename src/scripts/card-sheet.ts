/**
 * The card sheet on the deck page: tapping a card row opens ONE shared <dialog>
 * filled from that card's <template> (so 500 cards do not mean 500 dialogs).
 * Same shell and history behaviour as ui/Sheet: Back, Esc, ✕, the scrim and a pull close it.
 * Audio buttons inside keep working: global.ts listens on the document.
 */
import { pushLayer, type Layer } from "../components/ui/history-layer";
import { dragToClose, sheetOpened, slideAway } from "../components/ui/sheet-motion";
import { onPage } from "./on-page";

interface CardSheet {
  dialog: HTMLDialogElement;
  body: HTMLElement;
  title: HTMLElement;
  /** The card it shows. */
  id: string;
  layer: Layer | null;
}

let sheet: CardSheet | null = null;

const templateOf = (id: string, doc: Document = document) =>
  doc.querySelector<HTMLTemplateElement>(`template[data-card-tpl="${CSS.escape(id)}"]`);

function fill(at: CardSheet, tpl: HTMLTemplateElement): void {
  at.body.replaceChildren(tpl.content.cloneNode(true));
  // The word with its coloured article is the title of the sheet.
  const name = at.body.querySelector("[data-card-name]");
  at.title.replaceChildren(...(name?.childNodes ?? []));
  name?.remove();
}

function shut(at: CardSheet): void {
  if (!at.dialog.open) return;
  slideAway(at.dialog);
  at.dialog.close();
}

function close(): void {
  if (!sheet) return;
  sheet.layer?.release();
  sheet.layer = null;
  shut(sheet);
}

function open(id: string): void {
  const at = sheet;
  const tpl = templateOf(id);
  if (!at || !tpl || at.dialog.open) return;
  fill(at, tpl);
  at.id = id;
  at.dialog.showModal();
  sheetOpened();
  at.layer = pushLayer(() => {
    at.layer = null;
    shut(at);
  });
  at.dialog.querySelector<HTMLElement>(".sheet-panel")?.focus({ preventScroll: true });
  at.body.scrollTop = 0;
}

/** A card changed on the server (a new example sentence): show it in place. */
async function renew(id: string): Promise<void> {
  const response = await fetch(location.pathname + location.search, { headers: { Accept: "text/html" }, credentials: "same-origin" });
  if (!response.ok) throw new Error("page");
  const fresh = templateOf(id, new DOMParser().parseFromString(await response.text(), "text/html"));
  const old = templateOf(id);
  if (!fresh || !old) return;
  const tpl = document.importNode(fresh, true);
  old.replaceWith(tpl);
  if (sheet?.dialog.open && sheet.id === id) fill(sheet, tpl);
}

document.addEventListener("click", (event) => {
  const row = (event.target as HTMLElement | null)?.closest<HTMLElement>("[data-card-open]");
  if (row) open(row.dataset.cardOpen ?? "");
});

window.addEventListener("mots:card-changed", (event) => {
  const { id, done } = (event as CustomEvent<{ id: string; done: () => void }>).detail;
  void renew(id).then(done, done);
});

onPage(() => {
  const dialog = document.getElementById("card-sheet") as HTMLDialogElement | null;
  sheet = dialog && {
    dialog,
    body: dialog.querySelector<HTMLElement>("[data-card-body]")!,
    title: dialog.querySelector<HTMLElement>("[data-card-title]")!,
    id: "",
    layer: null,
  };
  if (!dialog) return;
  let pressedScrim = false;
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
  dragToClose(dialog, close);

  const hash = window.location.hash.match(/^#card-(.+)$/);
  if (hash) open(decodeURIComponent(hash[1]));
});

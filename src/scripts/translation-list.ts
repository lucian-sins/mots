/**
 * The translation field of the card editor is a combo box: its arrow (or the down key) drops the dictionary's
 * other translations, and choosing one writes it in the field together with the genders of that meaning.
 * Typing still works as in any field. The markup is on the deck page (data-combo), once per card template.
 */
import { h, render } from "preact";
import { TranslationOptions, type TranslationOptionsProps } from "../components/TranslationOptions";
import { pushLayer, type Layer } from "../components/ui/history-layer";
import { mainWord } from "../lib/articles";
import { type Lang, MODE_LANGS, type Mode } from "../lib/lang";
import type { TranslationOption } from "../lib/translations";

const TIMEOUT_MS = 20_000;

interface OpenList {
  combo: HTMLElement;
  field: HTMLInputElement;
  box: HTMLElement;
  word: string;
  lang: Lang;
  options: TranslationOptionsProps["options"];
  active: number;
  layer: Layer;
}

let list: OpenList | null = null;
/** What was already asked on this page. */
const known = new Map<string, TranslationOption[]>();

const isMouse = (event: Event) => (event as PointerEvent).pointerType === "mouse";
const same = (a: string, b: string, lang: Lang) => mainWord(a, lang).toLowerCase() === mainWord(b, lang).toLowerCase();
const chosenIn = (at: OpenList) => (Array.isArray(at.options) ? at.options.findIndex((option) => same(option.term, at.field.value, at.lang)) : -1);

function draw(at: OpenList): void {
  const { articleMode, labels, gender } = JSON.parse(at.combo.closest<HTMLElement>("[data-combo-texts]")!.dataset.comboTexts!) as Pick<TranslationOptionsProps, "articleMode" | "labels" | "gender">;
  const id = `${at.field.id}-options`;
  render(h(TranslationOptions, { id, word: at.word, lang: at.lang, options: at.options, chosen: chosenIn(at), active: at.active, articleMode, labels, gender }), at.box);
  if (at.active >= 0) at.field.setAttribute("aria-activedescendant", `${id}-${at.active}`);
  else at.field.removeAttribute("aria-activedescendant");
}

function close(): void {
  const at = list;
  if (!at) return;
  list = null;
  render(null, at.box);
  at.box.hidden = true;
  at.field.setAttribute("aria-expanded", "false");
  at.field.removeAttribute("aria-activedescendant");
  at.layer.release();
}

/** Bring the list, or the row the keys are on, into the part of the sheet that is seen. */
function show(at: OpenList): void {
  const row = at.box.querySelector(at.active >= 0 ? `[data-option="${at.active}"]` : '[aria-selected="true"]');
  row?.scrollIntoView({ block: "nearest" });
  at.box.scrollIntoView({ block: "nearest" });
}

async function ask(word: string, mode: Mode): Promise<TranslationOption[]> {
  const key = `${mode}:${word}`;
  const before = known.get(key);
  if (before) return before;
  const response = await fetch("/api/translations", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ word, mode }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(String(response.status));
  const { options } = (await response.json()) as { options: TranslationOption[] };
  known.set(key, options);
  return options;
}

async function open(combo: HTMLElement): Promise<void> {
  close();
  const field = combo.querySelector<HTMLInputElement>("input")!;
  const mode = combo.dataset.combo as Mode;
  const { source, target } = MODE_LANGS[mode];
  // The word it translates: the one on the card, or what the other field says now.
  const other = combo.dataset.comboOf ? field.form?.elements.namedItem(combo.dataset.comboOf) : null;
  const word = mainWord(other instanceof HTMLInputElement ? other.value : (combo.dataset.comboWord ?? ""), source);
  const at: OpenList = {
    combo,
    field,
    box: combo.querySelector<HTMLElement>("[data-combo-list]")!,
    word,
    lang: target,
    options: word ? "loading" : [],
    active: -1,
    layer: pushLayer(close),
  };
  list = at;
  at.box.hidden = false;
  field.setAttribute("aria-expanded", "true");
  draw(at);
  show(at);
  if (!word) return;
  at.options = await ask(word, mode).catch(() => "failed" as const);
  if (list !== at) return;
  draw(at);
  show(at);
}

function choose(at: OpenList, option: TranslationOption): void {
  const { field } = at;
  field.value = option.term;
  // The genders go with the meaning: le livre – el libro, la livre – la libra.
  const [own, other] = field.name === "answer" ? ["targetGender", "sourceGender"] : ["sourceGender", "targetGender"];
  for (const [name, gender] of [[own, option.gender], [other, option.wordGender]] as const) {
    const select = field.form?.elements.namedItem(name!);
    if (select instanceof HTMLSelectElement) select.value = gender;
  }
  close();
}

const optionAt = (at: OpenList, target: EventTarget | null) => {
  const row = (target as Element | null)?.closest<HTMLElement>("[data-option]");
  return row && Array.isArray(at.options) ? at.options[Number(row.dataset.option)] : undefined;
};

document.addEventListener("click", (event) => {
  const target = event.target as Element | null;
  const arrow = target?.closest("[data-combo-open]");
  if (arrow) {
    const combo = arrow.closest<HTMLElement>("[data-combo]")!;
    if (list?.combo === combo) close();
    else void open(combo);
    // With a mouse the keys go on in the field; on a phone that would bring up the keyboard.
    if (isMouse(event)) {
      const field = combo.querySelector("input")!;
      field.focus({ preventScroll: true });
      field.setSelectionRange(field.value.length, field.value.length);
    }
    return;
  }
  const option = list && optionAt(list, target);
  if (list && option) choose(list, option);
});

document.addEventListener("pointerdown", (event) => {
  if (list && !list.combo.contains(event.target as Node)) close();
});
// Pressing the arrow or a row does not take the focus out of the field.
document.addEventListener("mousedown", (event) => {
  if ((event.target as Element | null)?.closest("[data-combo-open], [data-combo-list]")) event.preventDefault();
});
document.addEventListener("focusin", (event) => {
  if (list && !list.combo.contains(event.target as Node)) close();
});
document.addEventListener("input", (event) => {
  if (list?.field === event.target) close();
});

document.addEventListener(
  "keydown",
  (event) => {
    if (event.key === "Escape" && list) {
      // Only the list: the sheet around it stays.
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }
    // On to the next field, not into the list.
    if (event.key === "Tab") return close();
    const combo = (event.target as Element | null)?.closest<HTMLElement>("[data-combo]");
    if (!combo || !(event.target instanceof HTMLInputElement)) return;
    const down = event.key === "ArrowDown";
    if (!down && event.key !== "ArrowUp" && event.key !== "Enter") return;
    if (!list) {
      if (event.key === "Enter") return;
      event.preventDefault();
      void open(combo);
      return;
    }
    event.preventDefault();
    if (!Array.isArray(list.options) || list.options.length === 0) return;
    if (event.key === "Enter") {
      const option = list.options[list.active];
      if (option) choose(list, option);
      else close();
      return;
    }
    const { length } = list.options;
    const from = list.active >= 0 ? list.active : chosenIn(list);
    list.active = from < 0 ? (down ? 0 : length - 1) : (from + (down ? 1 : -1) + length) % length;
    draw(list);
    show(list);
  },
  true,
);

// The page or the card under an open list was replaced.
document.addEventListener("astro:after-swap", () => {
  list = null;
});

import type { Dict } from "../i18n";
import { MODE_LANGS, learntLang, otherLang, type ArticleMode, type Lang, type Mode } from "../lib/lang";

export { flipMode } from "../lib/lang";

/** Direction tiles shown when creating a deck, in display order. */
export interface DirectionTile {
  mode: Mode;
  from: Lang;
  to: Lang;
  hint: DirectionHintKey;
}

export type DirectionHintKey = "dirEsFrHint" | "dirFrEsHint" | "dirEnFrHint" | "dirFrEnHint" | "dirEsEnHint" | "dirEnEsHint" | "dirEsPtHint" | "dirPtEsHint" | "dirEnPtHint" | "dirPtEnHint";

const ORDER: { mode: Mode; hint: DirectionHintKey }[] = [
  { mode: "esfr", hint: "dirEsFrHint" },
  { mode: "fres", hint: "dirFrEsHint" },
  { mode: "enfr", hint: "dirEnFrHint" },
  { mode: "fren", hint: "dirFrEnHint" },
  { mode: "esen", hint: "dirEsEnHint" },
  { mode: "enes", hint: "dirEnEsHint" },
  { mode: "espt", hint: "dirEsPtHint" },
  { mode: "ptes", hint: "dirPtEsHint" },
  { mode: "enpt", hint: "dirEnPtHint" },
  { mode: "pten", hint: "dirPtEnHint" },
];

export const DIRECTION_TILES: DirectionTile[] = ORDER.map(({ mode, hint }) => ({
  mode,
  from: MODE_LANGS[mode].source,
  to: MODE_LANGS[mode].target,
  hint,
}));

const ARTICLES: Record<Exclude<ArticleMode, "none">, Record<Lang, string>> = {
  definite: { fr: "le/la", es: "el/la", en: "the", pt: "o/a" },
  indefinite: { fr: "un/une", es: "un/una", en: "a/an", pt: "um/uma" },
};

/** One choice of articles for a deck, with those of its two languages: "Definidos (le/la · el/la)". */
export const articleChoice = (labels: Dict["articles"], articles: ArticleMode, mode: Mode): string =>
  articles === "none" ? labels.none : `${labels[articles]} (${ARTICLES[articles][learntLang(mode)]} · ${ARTICLES[articles][otherLang(mode)]})`;

/** Everything the one-row picker shows for a direction. */
export function directionOf(mode: Mode): DirectionTile {
  return DIRECTION_TILES.find((tile) => tile.mode === mode)!;
}

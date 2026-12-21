import { MODE_LANGS, type Lang, type Mode } from "../lib/lang";

/** Direction tiles shown when creating a deck, in display order. */
export interface DirectionTile {
  mode: Mode;
  from: Lang;
  to: Lang;
  name: DirectionNameKey;
  hint: DirectionHintKey;
}

export type DirectionNameKey = "dirEsFr" | "dirFrEs" | "dirEnFr" | "dirFrEn";
export type DirectionHintKey = "dirEsFrHint" | "dirFrEsHint" | "dirEnFrHint" | "dirFrEnHint";

const ORDER: { mode: Mode; name: DirectionNameKey; hint: DirectionHintKey }[] = [
  { mode: "esfr", name: "dirEsFr", hint: "dirEsFrHint" },
  { mode: "fres", name: "dirFrEs", hint: "dirFrEsHint" },
  { mode: "enfr", name: "dirEnFr", hint: "dirEnFrHint" },
  { mode: "fren", name: "dirFrEn", hint: "dirFrEnHint" },
];

export const DIRECTION_TILES: DirectionTile[] = ORDER.map(({ mode, name, hint }) => ({
  mode,
  from: MODE_LANGS[mode].source,
  to: MODE_LANGS[mode].target,
  name,
  hint,
}));

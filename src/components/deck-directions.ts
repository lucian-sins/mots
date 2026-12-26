import { MODE_LANGS, type Lang, type Mode } from "../lib/lang";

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

/** Everything the one-row picker shows for a direction. */
export function directionOf(mode: Mode): DirectionTile {
  return DIRECTION_TILES.find((tile) => tile.mode === mode)!;
}

import { MODE_LANGS, type Lang, type Mode } from "../lib/lang";

/** Direction tiles shown when creating a deck, in display order. */
export interface DirectionTile {
  mode: Mode;
  from: Lang;
  to: Lang;
  hint: DirectionHintKey;
}

export type DirectionHintKey = "dirEsFrHint" | "dirFrEsHint" | "dirEnFrHint" | "dirFrEnHint";

const ORDER: { mode: Mode; hint: DirectionHintKey }[] = [
  { mode: "esfr", hint: "dirEsFrHint" },
  { mode: "fres", hint: "dirFrEsHint" },
  { mode: "enfr", hint: "dirEnFrHint" },
  { mode: "fren", hint: "dirFrEnHint" },
];

export const DIRECTION_TILES: DirectionTile[] = ORDER.map(({ mode, hint }) => ({
  mode,
  from: MODE_LANGS[mode].source,
  to: MODE_LANGS[mode].target,
  hint,
}));

const FLIPPED: Record<Mode, Mode> = { esfr: "fres", fres: "esfr", enfr: "fren", fren: "enfr" };

/** The same pair of languages the other way round (Español → Français ⇄ Français → Español). */
export function flipMode(mode: Mode): Mode {
  return FLIPPED[mode];
}

/** Everything the one-row picker shows for a direction. */
export function directionOf(mode: Mode): DirectionTile {
  return DIRECTION_TILES.find((tile) => tile.mode === mode)!;
}

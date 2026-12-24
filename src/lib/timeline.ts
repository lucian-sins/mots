/**
 * When things happen inside the app's moves, in milliseconds from the start of each one.
 *
 * The picture (moves.ts) and the sound (sound-synth.ts, sfx.ts) both read these numbers, so a
 * card that lands and the tap it makes cannot drift apart: change one and the other follows.
 */

// ---- The opening shuffle: the deck splits, the halves riffle together, the deck is squared ----

export const SHUFFLE_CARDS = 10;
/** The two halves are fully apart. */
export const SHUFFLE_SPLIT_MS = 220;
const RIFFLE_FROM_MS = 330;
const RIFFLE_MS = 440;
/** How long one card takes to fall back on the pile. */
export const SHUFFLE_FALL_MS = 150;
/** The pile is tapped square. */
export const SHUFFLE_SQUARE_MS = 850;
export const SHUFFLE_MS = 960;

/** When card `i` (0 = the bottom one) lands on the pile. The riffle speeds up, as a real one does. */
export function shuffleLanding(i: number, cards = SHUFFLE_CARDS): number {
  const x = cards > 1 ? i / (cards - 1) : 1;
  return RIFFLE_FROM_MS + RIFFLE_MS * (1.3 * x - 0.3 * x * x);
}

// ---- One card ----

/** A dealt card touches the table (it settles for the rest of DEAL_MS). */
export const DEAL_LAND_MS = 150;
export const DEAL_MS = 310;
/** A card turned over is edge-on (the faces swap), lies flat again, and has settled. */
export const FLIP_TURN_MS = 110;
export const FLIP_LAND_MS = 240;
export const FLIP_MS = 310;
/** Halfway down, the new side can be read: what it says about an answer is heard and seen here. */
export const VERDICT_MS = 170;
/** A finished card slides away. */
export const SLIDE_MS = 200;
/** An earlier card comes back from the side and touches the pile; sooner when a finger has brought it a part of the way. */
export const BACK_LAND_MS = 300;

// ---- An answer ----

/** A picked option shows its colour before the card turns over: a glance when right, a look when not. */
export const PICK_MS = 340;
export const PICK_WRONG_MS = 560;
/** The word is said this long after its verdict sounded, and never before the card lies flat. */
export const WORD_AFTER_MS = 320;

// ---- The pairs board ----

export const PAIR_STEP_MS = 50;
export const PAIR_LAND_MS = 170;

// ---- End of the round ----

/** The card lands, then the three result tiles, one after the other, then the day's goal. */
export const SUMMARY_TILES_MS = [300, 400, 500] as const;
export const SUMMARY_GOAL_MS = 600;
/** The XP counts up meanwhile, ticking between those taps. */
export const SUMMARY_TICKS_MS = [250, 350, 450, 550] as const;
/** The closing chord of each tune, from its first note. */
export const FANFARE_CHORD_MS = 420;
export const LEVEL_UP_CHORD_MS = 550;
/** Everything ends together: the chord sounds as the XP reaches its number. */
export const SUMMARY_CHORD_MS = 1060;

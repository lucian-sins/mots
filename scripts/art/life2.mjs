// What moves in the scenes of English and of Brazilian Portuguese, as in life.mjs: drawn at its place in the
// picture (1280 × 800); src/lib/scene-life.ts says where it is cut out and how it moves.
import { C, at, circle, dice, ellipse, group, line, path, poly, range, rect } from "./kit.mjs";
import { cloud } from "./scenes2.mjs";
import { SIGN_BULBS } from "./scenes3.mjs";
import { palmCrown } from "./scenes4.mjs";

// ---- London: a cloud, the hand of the clock, the light of the lamp.
const londonCloud = () => at(626, 132, cloud(178));
const hand = () => line("M414 246.4V221", C.ink, 3);
const lampLight = () => [circle(344, 351, 54, C.butter, { opacity: 0.22 }), circle(344, 351, 34, C.butter, { opacity: 0.28 })];

// ---- Afternoon tea: steam, and a drop that runs down the glass.
const wispAt = (x, y, h) => line(`M${x} ${y}C${x - h * 0.16} ${y - h * 0.17} ${x - h * 0.14} ${y - h * 0.34} ${x} ${y - h * 0.5}S${x + h * 0.16} ${y - h * 0.82} ${x + h * 0.02} ${y - h}`, C.white, 9);
const drop = () => [path("M440 176C437 184 434.5 188 434.5 192A5.5 5.5 0 0 0 445.5 192C445.5 188 443 184 440 176Z", C.white), path("M440 176C443 184 445.5 188 445.5 192A5.5 5.5 0 0 1 440 197.5C443 192 442 184 440 176Z", C.sky)];

// ---- The pier: a gull that hangs in the wind, light on the water.
const flying = () =>
  group([
    path("M-6 2C-30 -10 -52 -34 -86 -30C-62 -26 -46 -8 -30 8Z", C.steel), path("M-86 -30C-78 -31 -70 -30 -64 -27L-70 -24Z", C.ink),
    path("M34 6C22 16 4 20 -12 18C-26 16 -34 8 -34 2C-34 -6 -26 -10 -16 -8C-2 -6 14 -2 34 6Z", C.white), path("M34 6L52 2L46 14Z", C.white), path("M4 2C22 -14 42 -42 78 -44C54 -34 42 -12 20 10Z", C.white), path("M4 2C22 -14 42 -42 78 -44C58 -36 34 -8 20 10Z", C.haze), path("M78 -44C70 -44 62 -41 56 -37L64 -36Z", C.ink),
    path("M-33 -1L-46 4L-33 6Z", C.gold), circle(-26, -1, 2, C.ink),
  ], { transform: "translate(766 84)" });
const water = (seed) => () => { const d = dice(seed); return range(9, (i) => rect(214 + i * 96 + d.between(-20, 26), d.between(622, 772), d.between(34, 70), 4, C.sky, 2, { opacity: 0.8 })); };

// ---- New York: the lamps of the traffic light, steam from the pipe in the street.
const red = () => [circle(848, 220, 17, C.terra, { opacity: 0.35 }), circle(848, 220, 12, C.terra), circle(845, 217, 4, C.coral)];
const green = () => [circle(848, 284, 17, C.moss, { opacity: 0.35 }), circle(848, 284, 12, C.moss), circle(845, 281, 4, C.mist)];
const steam = () => [circle(352, 600, 13, C.white), circle(370, 594, 17, C.white), circle(385, 602, 11, C.white), circle(361, 582, 11, C.white)];

// ---- The diner: every other bulb of the arrow is lit, and so are the stars.
const bulbs = (odd) => () => SIGN_BULBS.filter((_, i) => i % 2 === odd).map(([x, y]) => [circle(x, y, 11, C.butter, { opacity: 0.45 }), circle(x, y, 5.6, C.white)]);
const stars = (seed) => () => { const d = dice(seed); return range(15, () => [d.between(300, 1250), d.between(14, 150), d.between(1.8, 3.4)]).filter(([x]) => x < 890 || x > 1014).map(([x, y, r]) => circle(x, y, r, C.butter)); };

// ---- Rio: the cable car, the crowns of the palms, a boat.
const cableCar = () => [line("M518 292L522 306", C.ink, 3), circle(518, 291, 3.6, C.ink), rect(500, 305, 44, 27, C.terra, 8), path("M532 305H536A8 8 0 0 1 544 313V324A8 8 0 0 1 536 332H528C532 324 533 314 532 305Z", C.brick), rect(505, 311, 14, 10, C.sky, 2), rect(523, 311, 14, 10, C.haze, 2)];
const crownLeft = () => at(384, 242, palmCrown(168));
const crownRight = () => at(1008, 336, palmCrown(132));
const sail = () => [path("M612 556H668L660 570H622Z", C.white), path("M650 556H668L660 570H644Z", C.stone), rect(638, 484, 3, 74, C.wood), path("M643 486C660 508 668 532 670 552H643Z", C.terra), path("M636 496C626 518 618 536 612 552H636Z", C.cream)];

// ---- Salvador: a kite, and ribbons tied to the railing.
const kite = () => [
  line("M452 210C470 250 440 282 462 322C480 352 452 380 470 410", C.navy, 1.6, { opacity: 0.6 }),
  poly([[452, 118], [496, 160], [452, 214], [408, 160]], C.terra), poly([[452, 118], [496, 160], [452, 160]], C.gold), poly([[452, 214], [496, 160], [452, 160]], C.brick), poly([[408, 160], [452, 160], [452, 118]], C.honey), line("M452 118V214M408 160H496", C.wood, 2.4),
  line("M452 214C462 234 442 250 454 270S446 304 458 322", C.terra, 3), ...[[458, 238], [449, 264], [456, 292]].map(([x, y]) => [poly([[x, y], [x - 11, y - 6], [x - 11, y + 6]], C.gold), poly([[x, y], [x + 11, y - 6], [x + 11, y + 6]], C.honey)]),
];
const RIBBONS = [C.terra, C.honey, C.white, C.blue, C.leaf, C.coral, C.lilac, C.gold, C.sage];
const ribbons = (from, count, seed) => () => { const d = dice(seed); return range(count, (i) => { const [x, l, s] = [from + i * 11, d.between(56, 96), d.between(-9, 9)]; const tone = RIBBONS[(i * 4 + seed) % RIBBONS.length]; return [path(`M${x - 4} 646H${x + 4}C${x + 6} ${646 + l * 0.4} ${x + 2 + s} ${646 + l * 0.6} ${x + 5 + s} ${646 + l}L${x + s} ${646 + l - 6}L${x - 5 + s} ${646 + l}C${x - 7 + s} ${646 + l * 0.6} ${x - 3} ${646 + l * 0.4} ${x - 4} 646Z`, tone), rect(x - 5.5, 638, 11, 13, tone, 3)]; }); };

// ---- The kiosk on the beach: the crown of the palm, a cloud.
const crownBehind = () => at(985, 190, palmCrown(150));
const beachCloud = () => at(600, 92, cloud(200));

// ---- The Amazon: the head of the toucan, a blue butterfly, light on the river.
const head = () =>
  group([
    path("M-58 -124C-62 -160 -40 -178 -14 -174C10 -170 18 -146 10 -124C2 -104 -50 -100 -58 -124Z", C.ink), path("M-52 -126C-54 -146 -42 -154 -28 -152C-12 -150 -4 -138 -4 -122C-12 -108 -46 -108 -52 -126Z", C.white),
    path("M-40 -164C-84 -184 -132 -170 -146 -128C-148 -118 -142 -114 -136 -120C-118 -138 -86 -138 -50 -132Z", C.gold), path("M-50 -132C-86 -138 -118 -138 -136 -120C-120 -126 -88 -118 -52 -120Z", C.terra), path("M-146 -128C-143 -140 -138 -149 -131 -156C-126 -146 -126 -136 -130 -126C-134 -123 -138 -118 -141 -117C-146 -117 -148 -122 -146 -128Z", C.ink), path("M-52 -170C-84 -180 -112 -172 -128 -152C-108 -166 -84 -168 -50 -158Z", C.honey),
    circle(-28, -144, 11, C.blue), circle(-28, -144, 6.5, C.ink), circle(-30, -146, 2, C.white),
  ], { transform: "translate(944 386)" });
const wing = (side) => () => group([path("M0 -3C-4 -22 -20 -30 -29 -22C-34 -15 -26 -2 0 2Z", C.blue), path("M0 1C-17 2 -25 10 -20 18C-15 24 -4 18 0 6Z", C.steel), path("M-29 -22C-34 -15 -26 -2 -12 0C-20 -8 -26 -14 -29 -22Z", C.navy), circle(-20, -16, 2.6, C.sky), rect(-1.8, -9, 3.6, 20, C.ink, 1.8)], { transform: `translate(560 520) scale(${side} 1)` });
const riverLight = (seed) => () => [[612, 602, 50], [806, 660, 58], [748, 704, 56], [846, 606, 52], [890, 578, 44], [536, 684, 54], [340, 660, 50], [610, 676, 40], [636, 640, 44], [880, 716, 44]].filter((_, i) => i % 2 === seed).map(([x, y, w]) => rect(x, y, w, 4.5, C.white, 2.2, { opacity: 0.9 }));

// ---- The June festival: flames, the glow round them, sparks, the flags, a paper balloon.
const flame = (k) => `M668 656C${668 - 92 * k} 640 ${668 - 96 * k} ${656 - 82 * k} ${668 - 46 * k} ${656 - 130 * k}C${668 - 44 * k} ${656 - 104 * k} ${668 - 30 * k} ${656 - 96 * k} ${668 - 22 * k} ${656 - 100 * k}C${668 - 34 * k} ${656 - 150 * k} ${668 - 6 * k} ${656 - 186 * k} ${668 + 14 * k} ${656 - 214 * k}C${668 + 10 * k} ${656 - 170 * k} ${668 + 40 * k} ${656 - 150 * k} ${668 + 38 * k} ${656 - 108 * k}C${668 + 48 * k} ${656 - 112 * k} ${668 + 54 * k} ${656 - 124 * k} ${668 + 52 * k} ${656 - 138 * k}C${668 + 92 * k} ${656 - 92 * k} ${668 + 90 * k} 642 668 656Z`;
const fire = () => [path(flame(1.02), C.terra), path(flame(0.76), C.coral)];
const heart = () => [path(flame(0.56), C.honey), path(flame(0.34), C.butter)];
const fireLight = () => [circle(668, 590, 178, C.honey, { opacity: 0.12 }), circle(668, 590, 122, C.honey, { opacity: 0.14 })];
const spark = () => circle(668, 470, 4, C.honey);
/** Little flags of paper with a notch, on a string from (x0, y0) to (x1, y1) that hangs `sag` low. */
const flags = (x0, y0, x1, y1, sag, count, shift) => () => {
  const p = (k) => [x0 + (x1 - x0) * k, y0 + (y1 - y0) * k + sag * 4 * k * (1 - k)];
  const tones = [C.terra, C.honey, C.leaf, C.cream, C.steel, C.coral, C.lilac];
  return [line(`M${range(41, (i) => p(i / 40).map((v) => v.toFixed(1)).join(" ")).join("L")}`, C.cream, 2.4), ...range(count, (i) => { const [x, y] = p((i + 0.5) / count); return [path(`M${x - 15} ${y}H${x + 15}V${y + 40}L${x} ${y + 28}L${x - 15} ${y + 40}Z`, tones[(i + shift) % tones.length]), path(`M${x + 5} ${y}H${x + 15}V${y + 40}L${x + 5} ${y + 32}Z`, C.ink, { opacity: 0.13 })]; })];
};
const balloon = () => [
  path("M804 196L836 246L804 330H778L746 246L778 196Z", C.terra), path("M791 196H804L836 246L804 330H791Z", C.honey), path("M804 196L836 246L804 330L816 246Z", C.gold), path("M778 196L746 246L778 330L766 246Z", C.brick), rect(777, 190, 28, 8, C.cream, 3), rect(780, 328, 22, 7, C.cream, 3),
  path("M791 326C784 320 786 312 791 304C796 312 798 320 791 326Z", C.butter), ...[782, 791, 800].map((x, i) => line(`M${x} 336C${x - 4} 350 ${x + 4} 360 ${x} ${374 - Math.abs(i - 1) * 8}`, [C.honey, C.terra, C.honey][i], 3)),
];

export const LIFE2 = {
  london: { cloud: londonCloud, hand, light: lampLight },
  tea: { wisp: () => wispAt(690, 676, 86), drop },
  pier: { gull: flying, "water-a": water(5), "water-b": water(16) },
  newyork: { red, green, steam },
  diner: { "bulbs-a": bulbs(0), "bulbs-b": bulbs(1), "stars-a": stars(3), "stars-b": stars(8) },
  rio: { car: cableCar, "crown-left": crownLeft, "crown-right": crownRight, sail },
  salvador: { kite, "ribbons-a": ribbons(268, 9, 3), "ribbons-b": ribbons(382, 9, 7) },
  quiosque: { crown: crownBehind, cloud: beachCloud },
  amazonia: { head, "wing-left": wing(1), "wing-right": wing(-1), "light-a": riverLight(0), "light-b": riverLight(1) },
  junina: { glow: fireLight, fire, heart, spark, "flags-a": flags(318, 108, 1022, 150, 74, 17, 0), "flags-b": flags(318, 176, 1022, 108, 116, 17, 3), balloon },
};

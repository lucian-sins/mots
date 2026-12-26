// What moves in the scenes, drawn at its place in the picture (1280 × 800); src/lib/scene-life.ts says
// where it is cut out and how it moves. Each drawing is the part at rest.
import { C, at, circle, clipped, ellipse, group, line, path, poly, range, rect } from "./kit.mjs";
import { LIFE2 } from "./life2.mjs";
import { BULBS, cloud, surf } from "./scenes2.mjs";
import { cypress } from "./things.mjs";

// ---- Le Vieux Port: three boats. The water line of each is the lower edge of its hull.
const sloop = () => [
  // Mast, stays, boom with the sail furled on it.
  line("M684 160L560 636M684 160L826 634", C.ink, 2, { opacity: 0.55 }),
  rect(680, 156, 9, 440, C.tan, 4), rect(685, 156, 4, 440, C.wood, 2),
  line("M650 262H718M684 262L650 262L684 176L718 262", C.ink, 2, { opacity: 0.55 }), rect(646, 259, 76, 5, C.wood, 2.5),
  path("M689 160L736 172L689 186Z", C.terra),
  rect(686, 524, 138, 8, C.wood, 4), path("M690 526C700 506 720 508 740 510S800 512 816 520C822 524 820 528 814 528H694C690 529 689 528 690 526Z", C.cream), path("M692 526C720 518 780 520 818 522C821 525 819 528 814 528H694Z", C.stone), ...[716, 748, 780].map((x) => rect(x, 509, 4, 20, C.brick, 2)),
  path("M684 200C668 330 624 480 574 600L586 604C640 500 682 360 690 214Z", C.white), path("M690 214C682 360 640 500 586 604L596 606C650 520 688 400 692 260Z", C.stone),
  // Cabin.
  path("M620 604L634 566H760L778 604Z", C.white), path("M730 566H760L778 604H738Z", C.stone), ...[650, 682, 714].map((x) => rect(x, 577, 20, 12, C.navy, 6)), rect(628, 561, 138, 7, C.wood, 3.5),
  // Hull.
  path("M536 600H834C830 632 812 660 780 668H596C562 660 544 632 536 600Z", C.navy), path("M760 600H834C830 632 812 660 780 668H716C744 652 758 628 760 600Z", C.deep), rect(536, 600, 298, 9, C.white, 4), path("M548 634H824C820 640 816 646 811 651H560C555 646 551 640 548 634Z", C.terra),
  circle(566, 621, 4, C.gold),
];
const cutter = () => [
  line("M448 222L366 546M448 222L528 546", C.ink, 1.8, { opacity: 0.55 }),
  rect(445, 218, 7, 320, C.tan, 3), rect(449, 218, 3, 320, C.wood, 1.5), path("M452 222L484 230L452 240Z", C.gold),
  path("M440 262C432 360 410 450 380 520L446 524V262Z", C.brick), path("M446 300V524L412 522C432 460 444 380 446 300Z", C.wine),
  path("M456 262C462 350 480 440 516 508L456 516Z", C.terra), path("M456 380L472 512L456 514Z", C.brick),
  path("M358 540H536C532 562 520 578 502 582H390C372 578 362 562 358 540Z", C.white), path("M494 540H536C532 562 520 578 502 582H462C482 572 492 558 494 540Z", C.stone), rect(358, 540, 178, 7, C.sage, 3.5),
];
const trawler = () => [
  // Wheelhouse, mast with a light, a boom for the nets.
  rect(918, 396, 6, 90, C.wood, 3), line("M921 404L1042 552M921 404L838 556", C.ink, 1.8, { opacity: 0.55 }), line("M922 470L1008 424", C.wood, 6), circle(921, 398, 6, C.gold),
  rect(880, 474, 104, 82, C.white, 4), rect(950, 474, 34, 82, C.stone, 4), rect(870, 466, 124, 11, C.terra, 4), rect(950, 466, 44, 11, C.brick, 4), rect(890, 488, 26, 26, C.navy, 3), rect(922, 488, 26, 26, C.navy, 3), poly([[890, 488], [906, 488], [890, 508]], C.blue), poly([[922, 488], [938, 488], [922, 508]], C.blue), rect(956, 488, 20, 26, C.navy, 3), rect(890, 526, 26, 30, C.sage, 2),
  path("M1000 540C1004 520 1026 514 1040 528L1046 556H998Z", C.gold), line("M1006 532L1040 552M1014 524L1044 544M1036 526L1008 552", C.ochre, 2.5),
  path("M816 528C826 540 836 550 850 554H1058C1054 588 1036 612 1008 616H872C840 612 824 578 816 528Z", C.terra), path("M984 554H1058C1054 588 1036 612 1008 616H944C970 602 982 580 984 554Z", C.brick), path("M816 528C826 540 836 550 850 554H1058L1056 564H846C832 560 822 550 817 540Z", C.cream), path("M830 582H1048C1044 590 1040 597 1034 602H843C837 596 833 589 830 582Z", C.navy),
];

// ---- Chalet des Alpes: the cable car and the smoke of the chimney.
const cabin = () => [
  line("M937 176V200M926 178H950", C.navy, 5), circle(928, 177, 5, C.ink), circle(947, 171.5, 5, C.ink), line("M937 200L916 214M937 200L958 214", C.navy, 4),
  rect(904, 212, 66, 52, C.terra, 12), path("M952 212H958A12 12 0 0 1 970 224V252A12 12 0 0 1 958 264H946C952 250 954 230 952 212Z", C.brick), rect(911, 221, 24, 21, C.sky, 4), rect(939, 221, 24, 21, C.haze, 4), rect(904, 248, 66, 4, C.cream),
];
const puff = () => [circle(777, 288, 12, C.white), circle(793, 286, 13, C.white), circle(784, 276, 13, C.white)];

// ---- La Plage: a swimming ring and a small boat, from above. (The last wave is drawn in scenes2.mjs, with the shore.)
const ring = () => [
  ellipse(568, 104, 40, 37, C.navy, { opacity: 0.3 }),
  circle(568, 98, 28, "none", { stroke: C.white, "stroke-width": 19 }),
  ...range(4, (i) => { const p = (deg) => [568 + Math.cos((deg * Math.PI) / 180) * 28, 98 + Math.sin((deg * Math.PI) / 180) * 28].map((n) => n.toFixed(1)).join(" "); return `<path d="M${p(i * 90 + 22)}A28 28 0 0 1 ${p(i * 90 + 66)}" fill="none" stroke="${i === 0 ? C.brick : C.terra}" stroke-width="19"/>`; }),
  line("M548 80A26 26 0 0 1 566 71", C.white, 4, { opacity: 0.85 }),
];
const boat = () => [
  path("M862 78C876 58 916 54 956 62V92C916 100 876 98 862 78Z", C.white), path("M862 78C876 98 916 100 956 92V77Z", C.stone), path("M884 78C894 68 920 66 946 70V86C920 90 894 88 884 78Z", C.tan), rect(912, 68, 6, 20, C.wood),
  path("M892 78C904 50 934 34 960 32C946 48 932 64 926 78Z", C.terra), path("M892 78C906 70 932 48 960 32C946 48 932 64 926 78Z", C.brick), circle(894, 78, 3.5, C.wood),
];

// ---- La Boulangerie and Café Matinal: steam.
const wispAt = (x, y, h) => line(`M${x} ${y}C${x - h * 0.16} ${y - h * 0.17} ${x - h * 0.14} ${y - h * 0.34} ${x} ${y - h * 0.5}S${x + h * 0.16} ${y - h * 0.82} ${x + h * 0.02} ${y - h}`, C.white, 9);

// ---- La Bibliothèque: the chain of the lamp, and dust in its light.
const chain = () => [line("M684 446V520", C.gold, 3.5), circle(684, 528, 8, C.gold), path("M684 520A8 8 0 0 1 684 536C688 532 688 524 684 520Z", C.ochre)];
const mote = () => circle(470, 632, 3.6, C.butter);

// ---- Fenêtre Parisienne: smoke, and the cat's tail in two pieces, so that the tip follows the rest.
const roofSmoke = () => [circle(629, 315, 9, C.white), circle(643, 313, 10, C.white), circle(635, 304, 9.5, C.white)];
const tail = () => line("M580 654C608.6 655.1 626.9 668.3 633 685.9", C.ink, 18);
const tip = () => line("M633 685.9C637.9 700.4 634.6 717.8 622 734C610 750 586 746 584 730", C.ink, 18);

// ---- Le Marché: the light round a bulb, the hand of the scales.
const bulbHalo = () => [circle(610, 233, 31, C.butter, { opacity: 0.32 }), circle(610, 233, 21, C.butter, { opacity: 0.4 })];
const needle = () => line("M880 214L893 199", C.terra, 4);

// ---- Jardin Secret: water that runs (two drawings in turns), and a butterfly.
const water = (from) => () => line("M668 408V352M668 356C652 344 640 368 638 402M668 356C684 344 696 368 698 402", C.haze, 5.2, { "stroke-dasharray": "5 11", "stroke-dashoffset": from });
const wing = (side) => () => group([path("M0 -2C-3 -14 -13 -18 -18 -13C-21 -9 -16 -1 0 1Z", C.butter), path("M0 1C-10 1 -16 6 -13 11C-10 15 -3 12 0 4Z", C.honey), circle(-12, -10, 2.4, C.terra), rect(-1.6, -7, 3.2, 15, C.bark, 1.6)], { transform: `translate(792 576) scale(${side} 1)` });

// ---- Les Bouquinistes: light on the river, a leaf of the plane tree.
const glints = (seed) => () => [[352, 322, 66], [430, 334, 44], [476, 315, 60], [566, 330, 72], [668, 318, 88], [716, 334, 60], [802, 322, 50], [876, 333, 74], [948, 316, 58], [1000, 330, 52], [372, 292, 40], [626, 290, 58], [700, 296, 36], [930, 292, 48], [650, 306, 70]].filter((_, i) => i % 2 === seed).map(([x, y, w]) => rect(x, y, w, 4, C.white, 2, { opacity: 0.85 }));
const planeLeaf = () => group([path("M0 -30L9 -14L26 -20L20 -3L34 8L14 14L10 30L0 22L-10 30L-14 14L-34 8L-20 -3L-26 -20L-9 -14Z", C.gold), line("M0 30V-16M0 6L16 -6M0 6L-16 -6", C.ochre, 2.5)], { transform: "translate(930 92) scale(0.74)" });

// ---- Atelier d'Écriture: a line of loops and the pen that writes it (the notebook lies turned: `tilt`).
const ink = () => {
  const [w, h] = [19 * 0.93, 30 * 0.93];
  return line(`M763.8 453.9${`c${w * 0.7} ${-h * 0.12} ${w * 1.05} ${-h} ${w * 0.55} ${-h}s${-w * 0.35} ${h} ${w * 0.45} ${h}`.repeat(6)}`, C.navy, 3.7);
};
const pen = () => {
  const lying = "rotate(142) scale(1.13 -1.13)";
  return [
    group(path("M104 -11V-15H-135A15 15 0 0 0 -135 15H104V11C124 11 142 5 158 0C142 -5 124 -11 104 -11Z", C.ink), { transform: `translate(1021 360) ${lying}`, opacity: 0.24 }),
    group([path("M26 -15H-135A15 15 0 0 0 -135 15H26Z", C.sage), path("M-150 0A15 15 0 0 0 -135 15H26V0Z", C.pine), rect(-6, -16, 12, 32, C.gold), rect(26, -13, 74, 26, C.sage), rect(26, 0, 74, 13, C.pine), rect(96, -12, 8, 24, C.gold), path("M104 -11C124 -11 142 -5 158 0C142 5 124 11 104 11Z", C.gold), path("M104 0H158C142 5 124 11 104 11Z", C.ochre), line("M122 0H152", C.bark, 2), circle(120, 0, 3, C.bark), rect(-132, -21, 92, 7, C.gold, 3.5)], { transform: `translate(1010.5 344) ${lying}` }),
  ];
};

// ---- Voyage en Train: the land behind the window. Everything is drawn twice, 960 units apart, so it can go round.
const TURN = 960;
const twice = (draw) => [draw, group(draw, { transform: `translate(${TURN} 0)` })];
/** A line of hills that meets itself after `TURN` units. `waves` = [height, how many, where it starts]. */
const hills = (y, waves, foot, tone) => {
  const height = (x) => y - waves.reduce((sum, [a, k, p]) => sum + a * Math.sin(((x * k) / TURN) * 2 * Math.PI + p), 0);
  return path(`M320 ${foot}${range(104, (i) => `L${320 + i * 16} ${height(320 + i * 16).toFixed(1)}`).join("")}V${foot}Z`, tone);
};
const clouds = () => twice([at(462, 214, cloud(150)), at(912, 190, cloud(108)), at(1180, 222, cloud(170))]);
const far = () => hills(300, [[24, 1, 1.4], [15, 2, 4.2], [7, 5, 0.6]], 430, C.lilac);
const near = () => {
  const village = [
    path("M590 420C690 410 726 330 806 316S900 318 946 334S1060 410 1130 420Z", C.sage),
    ...[[790, 320, 34, 26], [820, 308, 40, 34], [880, 314, 36, 30], [912, 326, 34, 24]].map(([x, y, w, h]) => [rect(x, y, w, h, C.cream), rect(x + w * 0.62, y, w * 0.38, h, C.stone), path(`M${x - 4} ${y}L${x + 5} ${y - 12}H${x + w - 5}L${x + w + 4} ${y}Z`, C.terra), rect(x + 7, y + 9, 6, 9, C.navy)]),
    rect(856, 270, 24, 62, C.cream), rect(870, 270, 10, 62, C.stone), path("M852 270L868 240L884 270Z", C.terra), rect(864, 282, 8, 13, C.navy, 4),
  ];
  return [hills(346, [[13, 1, 5], [9, 3, 2.1]], 420, C.moss), twice(village)];
};
const VX = 560;
/** Lavender: rows that meet far away. Moved by one row (7 units there, 74 here) the field is the same again. */
const rows = () => {
  // The far end is 7 units a row; the near end is drawn down to y = 590 and cut at the window.
  const all = (far, near) => range(101, (i) => `M${VX + (i - 34) * 7 + far} 390h${4.5 - far}L${VX + (i - 34) * 74 + 46} 590h${near - 46}Z`).join("");
  return [rect(190, 390, 956, 140, C.leaf), path(all(0, 0), C.lavender), path(all(3, 28), C.plum)];
};
const trees = () => [
  rect(320, 384, 1660, 9, C.sage),
  twice([
    at(400, 402, cypress(112, 34, C.pine, C.forest)), at(434, 398, cypress(82, 27, C.pine, C.forest)), at(720, 396, cypress(96, 30, C.pine, C.forest)), at(958, 404, cypress(124, 36, C.pine, C.forest)),
    rect(742, 370, 56, 26, C.white), rect(778, 370, 20, 26, C.stone), path("M736 371L750 355H792L804 371Z", C.terra), rect(752, 379, 8, 10, C.navy), rect(766, 379, 8, 17, C.blue),
    // An olive grove, a well, one more pair of cypresses.
    ...[[1060, 20], [1104, 23], [1150, 19]].map(([x, r]) => [rect(x - 2.5, 384, 5, 14, C.bark), circle(x + 4, 376, r * 0.8, C.sage), circle(x - 5, 374, r * 0.74, C.leaf)]),
    at(1232, 402, cypress(90, 28, C.pine, C.forest)), at(1262, 400, cypress(116, 34, C.pine, C.forest)),
  ]),
];
const glass = () => [poly([[400, 528], [640, 108], [732, 108], [492, 528]], C.white, { opacity: 0.16 }), poly([[518, 528], [758, 108], [780, 108], [540, 528]], C.white, { opacity: 0.16 })];

// ---- Escaliers de Montmartre: the light of the lamps, leaves.
const lampHalo = () => [circle(377.6, 397, 93, C.butter, { opacity: 0.16 }), circle(377.6, 397, 62, C.butter, { opacity: 0.2 })];
const autumnLeaf = () => path("M406 480C410 471 420 470 428 477C423 485 412 488 406 480Z", C.gold);

// ---- Le Petit Cinéma: every other bulb is lit.
const bulbs = (odd) => () => BULBS.filter((_, i) => i % 2 === odd).map(([x, y]) => [circle(x, y, 13, C.butter, { opacity: 0.45 }), circle(x, y, 6.4, C.white)]);

// ---- Le Moulin: a cloud and the sails: a spar, its lattice and half of it covered with canvas.
const millCloud = () => at(425, 170, cloud(176));
const sails = () => [
  range(4, (i) =>
    group([
      rect(4, -212, 46, 160, C.white), rect(4, -212, 10, 160, C.stone),
      ...range(7, (k) => rect(4, -213 + k * 26.4, 48, 4, C.tan)), rect(48, -213, 5, 162, C.tan), rect(26, -213, 4, 162, C.tan),
      rect(-5, -218, 10, 218, C.wood), rect(1, -218, 4, 218, C.bark),
    ], { transform: `translate(668 238) rotate(${45 + i * 90})` }),
  ),
  circle(668, 238, 17, C.bark), circle(666, 236, 11, C.wood), circle(668, 238, 4, C.ink),
];

// ---- En Montgolfière: three balloons. The great one is blue and gold like the first that ever flew.
/** An envelope `r` big round (0, 0) in vertical slices of two colours, with its basket. */
const plainBalloon = (r, a, b, dark) => {
  const k = r / 100;
  const shape = "M0 -100C62 -100 100 -58 100 -6C100 48 48 92 20 132H-20C-48 92 -100 48 -100 -6C-100 -58 -62 -100 0 -100Z";
  return group([
    line("M-16 132L-12 170M16 132L12 170", C.ink, 2.5),
    clipped(`<path d="${shape}"/>`, [rect(-100, -100, 200, 240, a), path("M0 -104C40 -60 58 40 14 136H-14C-58 40 -40 -60 0 -104Z", b), path("M0 -104C84 -70 100 40 24 136H60L140 0V-104Z", b), path("M0 -104C-84 -70 -100 40 -24 136H-60L-140 0V-104Z", b), path("M0 -104C104 -76 120 40 30 136H60L140 0V-104Z", a), path("M0 -104C-104 -76 -120 40 -30 136H-60L-140 0V-104Z", a), path("M30 -100C84 -60 84 40 20 136H80L140 0V-104Z", dark, { opacity: 0.3 })]),
    rect(-15, 168, 30, 24, C.tan, 4), rect(3, 168, 12, 24, C.wood, 4), rect(-17, 165, 34, 6, C.bark, 3),
  ], { transform: `scale(${k})` });
};
const second = () => at(482, 224, plainBalloon(48, C.terra, C.cream, C.wine));
const little = () => at(958, 246, plainBalloon(27, C.sage, C.honey, C.forest));
const great = () => {
  const shape = "M0 -150C93 -150 150 -87 150 -9C150 72 72 138 30 198H-30C-72 138 -150 72 -150 -9C-150 -87 -93 -150 0 -150Z";
  /** A sun with a round face, `x` from the middle: the sides of the balloon are seen at a slant. */
  const sun = (x, y, s) => group([range(12, (i) => group(path("M-4.5 -17L0 -29L4.5 -17Z", C.gold), { transform: `rotate(${i * 30})` })), circle(0, 0, 18, C.gold), circle(-1.5, -1.5, 14.5, C.honey)], { transform: `translate(${x} ${y}) scale(${s} 1)` });
  const swag = (x0, x1, y) => [path(`M${x0} ${y}Q${(x0 + x1) / 2} ${y + 44} ${x1} ${y}Q${(x0 + x1) / 2} ${y + 24} ${x0} ${y}Z`, C.gold), circle(x0, y, 6, C.honey), circle(x1, y, 6, C.honey)];
  return at(720, 210, [
    // Ropes, fire, basket.
    line("M-28 198L-24 240M28 198L24 240M-10 198L-9 240M10 198L9 240", C.ink, 2.2),
    path("M0 236C-9 226 -6 216 0 206C6 216 9 226 0 236Z", C.terra), path("M0 235C-5 229 -3 222 0 216C3 222 5 229 0 235Z", C.honey),
    path("M-28 238H28L24 274C23 277 21 278 18 278H-18C-21 278 -23 277 -24 274Z", C.tan), path("M8 238H28L24 274C23 277 21 278 18 278H6Z", C.wood), range(3, (j) => range(5, (i) => rect(-22 + i * 9.4 + (j % 2) * 3, 247 + j * 9, 6, 3, C.wood, 1.5))), rect(-31, 234, 62, 8, C.bark, 4), ...[-30, 30].map((x) => [line(`M${x} 240V252`, C.ink, 1.5), path(`M${x - 5} 252H${x + 5}L${x + 4} 266H${x - 4}Z`, C.cream)]),
    clipped(`<path d="${shape}"/>`, [
      rect(-150, -150, 300, 350, C.blue),
      // The side away from the sun.
      path("M40 -150C122 -96 124 60 26 200H120L220 0V-150Z", C.navy),
      // Seams.
      line("M0 -150C-124 -96 -140 60 -30 198M0 -150C-62 -90 -72 70 -12 198M0 -150C62 -90 72 70 12 198M0 -150C124 -96 140 60 30 198", C.deep, 2, { opacity: 0.45 }),
      // The crown, the band with the suns, the swags, the skirt.
      path("M-70 -132Q0 -112 70 -132V-160H-70Z", C.gold), path("M-78 -124Q0 -102 78 -124", "none", { stroke: C.honey, "stroke-width": 4 }),
      path("M-160 -46Q0 -16 160 -46V18Q0 50 -160 18Z", C.cream), path("M60 -30Q112 -34 160 -46V18Q116 32 64 38Z", C.stone), path("M-160 -46Q0 -16 160 -46M-160 18Q0 50 160 18", "none", { stroke: C.gold, "stroke-width": 7 }),
      sun(0, 4, 1), sun(-76, 0, 0.84), sun(76, 0, 0.84), sun(-130, -10, 0.46), sun(130, -10, 0.46),
      swag(-142, -88, 44), swag(-88, -30, 60), swag(-30, 30, 65), swag(30, 88, 60), swag(88, 142, 44),
      path("M-60 148Q0 164 60 148V210H-60Z", C.gold), path("M18 160Q42 156 60 148V210H14Z", C.ochre), path("M-60 148Q0 164 60 148", "none", { stroke: C.honey, "stroke-width": 5 }),
    ]),
    rect(-32, 194, 64, 8, C.bark, 4),
  ]);
};

export const LIFE = {
  "cafe-matinal": { wisp: () => wispAt(616, 476, 86) },
  bibliotheque: { chain, mote },
  fenetre: { puff: roofSmoke, tail, tip },
  marche: { halo: bulbHalo, needle },
  jardin: { "water-a": water(0), "water-b": water(8), "wing-left": wing(1), "wing-right": wing(-1) },
  bouquinistes: { "glints-a": glints(0), "glints-b": glints(1), leaf: planeLeaf },
  atelier: { ink, pen },
  train: { clouds, far, near, rows, trees, glass },
  port: { sloop, cutter, trawler },
  montagne: { cabin, puff },
  plage: { surf, ring, boat },
  boulangerie: { wisp: () => wispAt(656, 362, 86) },
  montmartre: { halo: lampHalo, leaf: autumnLeaf },
  cinema: { "bulbs-a": bulbs(0), "bulbs-b": bulbs(1) },
  moulin: { cloud: millCloud, sails },
  montgolfiere: { great, second, little },
  ...LIFE2,
};

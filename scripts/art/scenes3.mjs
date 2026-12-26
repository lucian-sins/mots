// The five scenes that only decks of English get: London, tea at a rainy window, the pier, New York and the desert.
// Same rules as scenes.mjs: 1280 × 800, composed around x = 668. What moves is not here but in life2.mjs.
import { C, at, circle, clipped, dice, ellipse, group, line, path, poly, range, rect } from "./kit.mjs";
import { cup } from "./things.mjs";
import { cloud } from "./scenes2.mjs";

const W = 1280;
const H = 800;
const MID = 668;

/** A road. */
const asphalt = (y, h) => [rect(0, y, W, h, C.haze), rect(0, y, W, h, C.ink, 0, { opacity: 0.52 })];

/** A round tree with a lit side; its foot stands on (0, 0). */
export const roundTree = (h, [light, tone, dark] = [C.moss, C.sage, C.pine]) => {
  const r = h * 0.36;
  return [
    path(`M${-h * 0.035} 0L${-h * 0.022} ${-h * 0.5}H${h * 0.022}L${h * 0.035} 0Z`, C.bark),
    circle(r * 0.12, -h * 0.64, r, dark), circle(-r * 0.5, -h * 0.56, r * 0.62, tone), circle(r * 0.06, -h * 0.72, r * 0.8, tone), circle(-r * 0.2, -h * 0.8, r * 0.46, light),
  ];
};

/** The clock tower. Its foot stands on (0, 0); the hand that moves is in life2.mjs. */
function clockTower() {
  const out = [rect(-46, -330, 92, 330, C.sand), rect(14, -330, 32, 330, C.stone)];
  for (const x of [-34, -16, 2, 20, 36]) out.push(rect(x - 2, -322, 4, 318, x > 10 ? C.tan : C.stone));
  for (const y of [-272, -214, -156, -98, -40]) out.push(rect(-46, y, 92, 5, C.tan), ...[-25, -7, 11, 28].map((x) => rect(x - 4, y + 14, 8, 27, C.steel, 4)));
  // The room of the clock, wider than the shaft.
  out.push(path("M-46 -330L-54 -344V-440H54V-344L46 -330Z", C.sand), path("M14 -330V-440H54V-344L46 -330Z", C.stone), rect(-58, -450, 116, 12, C.tan), rect(-58, -450, 116, 4, C.sand));
  out.push(circle(0, -392, 40, C.gold), circle(0, -392, 35, C.white), range(12, (i) => group(rect(-1.6, -32, 3.2, i % 3 ? 5 : 9, C.ink), { transform: `translate(0 -392) rotate(${i * 30})` })), line("M0 -392L-13 -378", C.ink, 5));
  // The belfry and its roof.
  out.push(rect(-42, -496, 84, 46, C.sand), rect(14, -496, 28, 46, C.stone), ...[-30, -13, 4, 21].map((x) => path(`M${x} -454V-476A5.5 7 0 0 1 ${x + 11} -476V-454Z`, C.navy)), rect(-48, -502, 96, 8, C.tan));
  out.push(poly([[-44, -502], [44, -502], [20, -556], [-20, -556]], C.blue), poly([[10, -502], [44, -502], [20, -556], [6, -556]], C.navy), ...[-24, 0, 24].map((x) => [path(`M${x - 6} -508V-518L${x} -527L${x + 6} -518V-508Z`, C.gold)]));
  out.push(rect(-20, -574, 40, 18, C.sand), rect(6, -574, 14, 18, C.stone), rect(-24, -578, 48, 5, C.gold), poly([[-20, -578], [20, -578], [0, -654]], C.blue), poly([[4, -578], [20, -578], [0, -654]], C.navy), line("M0 -650V-676", C.gold, 3), circle(0, -676, 4, C.gold));
  return out;
}

/** A terraced house of brick with white window frames; its foot stands on (x, y). */
function terrace(x, y, w, h, [wall, dark], door, bays = 2) {
  const out = [rect(x, y - h, w, h, wall), rect(x + w - 10, y - h, 10, h, dark)];
  const step = w / bays;
  // Chimney with its pots, the parapet.
  out.push(rect(x + w * 0.62, y - h - 62, 54, 66, wall), rect(x + w * 0.62 + 36, y - h - 62, 18, 66, dark), rect(x + w * 0.62 - 4, y - h - 66, 62, 9, C.cream), ...[4, 21, 38].map((dx) => rect(x + w * 0.62 + dx, y - h - 86, 11, 21, C.coral, 2)));
  out.push(rect(x - 4, y - h - 6, w + 8, 14, C.cream), rect(x - 4, y - h + 4, w + 8, 5, C.stone));
  range(Math.floor((h - 150) / 104) + 1, (floor) =>
    range(bays, (i) => {
      const [cx, top] = [x + step * (i + 0.5), y - h + 34 + floor * 104];
      out.push(rect(cx - 25, top - 9, 50, 10, C.cream), rect(cx - 21, top, 42, 64, C.white), rect(cx - 16, top + 5, 32, 25, C.navy), rect(cx - 16, top + 34, 32, 25, C.navy), poly([[cx - 16, top + 5], [cx + 4, top + 5], [cx - 16, top + 26]], C.blue), poly([[cx - 16, top + 34], [cx + 4, top + 34], [cx - 16, top + 55]], C.blue), rect(cx - 1.5, top + 5, 3, 54, C.white), rect(cx - 26, top + 64, 52, 7, C.cream));
    }),
  );
  out.push(rect(x + 14, y - 122, 58, 122, C.cream), path(`M${x + 20} ${y}V${y - 92}A23 23 0 0 1 ${x + 66} ${y - 92}V0Z`.replace("V0Z", `V${y}Z`), door), path(`M${x + 22} ${y - 92}A21 21 0 0 1 ${x + 64} ${y - 92}Z`, C.butter), circle(x + 58, y - 44, 3.4, C.gold));
  return out;
}

/** A red bus with two decks that goes to the left; its wheels stand on y = 0, its front is at x = 0. */
function bus() {
  const glass = (x, y, w, h) => clipped(rect(x, y, w, h, "#000", 6), [rect(x, y, w, h, C.navy), poly([[x + w * 0.05, y + h], [x + w * 0.5, y], [x + w * 0.85, y], [x + w * 0.4, y + h]], C.blue)]);
  const body = "M8 -28V-236C8 -262 20 -274 44 -274H404C420 -274 430 -264 430 -248V-28Z";
  const wheel = (x) => [circle(x, -30, 40, C.wine), circle(x, -30, 31, C.ink), circle(x, -30, 16, C.stone), circle(x, -30, 9, C.steel), circle(x, -30, 3.5, C.ink)];
  return [
    ellipse(222, 3, 232, 11, C.ink, { opacity: 0.4 }),
    path(body, C.terra),
    clipped(`<path d="${body}"/>`, [rect(0, -58, 440, 40, C.brick), rect(0, -274, 440, 9, C.coral), rect(0, -172, 440, 11, C.cream), rect(0, -163, 440, 3, C.stone), rect(414, -274, 20, 260, C.brick)]),
    ...range(6, (i) => glass(i ? 30 + i * 64 : 22, -248, i ? 57 : 65, 58)),
    // A long poster between the decks: a crown of hills under a sun.
    clipped(rect(118, -156, 206, 26, "#000", 3), [rect(118, -156, 206, 26, C.cream), circle(268, -138, 11, C.gold), path("M118 -130V-140C150 -152 176 -146 204 -138S270 -132 324 -146V-130Z", C.sage), rect(130, -150, 46, 5, C.navy, 2.5), rect(182, -150, 22, 5, C.terra, 2.5)]),
    glass(20, -156, 74, 66), ...range(3, (i) => glass(118 + i * 70, -120, 62, 50)),
    // The platform at the back, where one jumps on.
    rect(338, -124, 82, 106, C.wine, 6), poly([[346, -18], [346, -44], [366, -44], [366, -66], [386, -66], [386, -88], [406, -88], [406, -18]], C.ink, { opacity: 0.4 }), rect(376, -124, 6, 104, C.gold, 3), rect(338, -22, 82, 8, C.stone, 2),
    rect(8, -80, 88, 6, C.gold, 3), circle(24, -56, 9, C.butter), circle(24, -56, 9, "none", { stroke: C.gold, "stroke-width": 3 }), rect(2, -34, 26, 10, C.stone, 5),
    wheel(98), wheel(300),
  ];
}

/** A telephone box; it stands on y = 0, its middle at x = 0. */
function phoneBox() {
  const out = [ellipse(6, 1, 74, 9, C.wood, { opacity: 0.35 }), rect(-62, -16, 124, 16, C.wine, 2), rect(-56, -302, 112, 288, C.terra), rect(36, -302, 20, 288, C.brick)];
  out.push(path("M-58 -302C-58 -334 -34 -346 0 -346S58 -334 58 -302Z", C.terra), path("M14 -345C42 -342 58 -330 58 -302H30C32 -320 28 -336 14 -345Z", C.brick), rect(-64, -306, 128, 11, C.brick, 2), rect(-64, -306, 128, 4, C.coral, 2));
  out.push(rect(-46, -288, 92, 24, C.cream, 2), rect(-34, -280, 42, 7, C.ink, 3.5), rect(14, -280, 20, 7, C.ink, 3.5));
  out.push(rect(-42, -254, 84, 214, C.wine, 2), rect(-37, -249, 74, 204, C.butter));
  // The telephone inside.
  out.push(rect(-12, -190, 30, 48, C.ochre, 3), rect(-7, -184, 20, 14, C.bark, 2), line("M-16 -182V-150", C.bark, 6), line("M-16 -150C-16 -130 0 -136 0 -142", C.bark, 2.5));
  for (const x of [-16, 12]) out.push(rect(x, -249, 4, 204, C.terra));
  for (const y of range(7, (i) => -224 + i * 27)) out.push(rect(-37, y, 74, 5, C.terra));
  out.push(rect(30, -148, 5, 26, C.gold, 2.5), poly([[-37, -249], [-6, -249], [-37, -196]], C.white, { opacity: 0.45 }));
  return out;
}

/** A street lamp of iron; it stands on y = 0. */
export const streetLamp = (h, tone = C.forest, dark = C.night) => [
  path(`M-15 0L-10 -26H10L15 0Z`, dark), rect(-10, -60, 20, 36, tone, 3), rect(-4.5, -h + 60, 9, h - 90, tone), rect(0.5, -h + 60, 4, h - 90, dark), rect(-9, -h * 0.5, 18, 8, tone, 4), line(`M-24 ${-h + 78}H24`, tone, 5),
  path(`M-13 ${-h + 62}H13L21 ${-h + 12}H-21Z`, C.butter), path(`M4 ${-h + 62}H13L21 ${-h + 12}H7Z`, C.honey), line(`M-13 ${-h + 62}L-21 ${-h + 12}M13 ${-h + 62}L21 ${-h + 12}M0 ${-h + 62}V${-h + 12}`, tone, 3.5), path(`M-26 ${-h + 13}H26L10 ${-h - 10}H-10Z`, tone), circle(0, -h - 15, 5, tone), rect(-16, -h + 60, 32, 7, tone, 3),
];

/** London: a red bus in front of the clock tower, a telephone box on the pavement. */
function london() {
  const out = [rect(0, 0, W, H, C.sky), path("M0 262C190 226 360 288 560 262S980 214 1280 268V620H0Z", C.haze, { opacity: 0.5 })];
  // Beyond the river: the long roofs, a dome.
  out.push(path("M0 520V396H60V372H84V396H190L204 356L218 396H300V520Z", C.steel, { opacity: 0.55 }));
  out.push(at(212, 540, [rect(-250, -132, 490, 132, C.stone), ...range(12, (i) => [rect(-244 + i * 41, -120, 25, 112, C.sand), rect(-238 + i * 41, -108, 13, 38, C.steel, 6), rect(-238 + i * 41, -56, 13, 38, C.steel, 6), poly([[-250 + i * 41, -132], [-246 + i * 41, -154], [-242 + i * 41, -132]], C.tan)])]));
  out.push(group(clockTower(), { transform: "translate(414 560) scale(0.8)" }));
  out.push(at(484, 560, [rect(0, -148, 210, 148, C.sand), rect(0, -154, 210, 8, C.tan), ...range(5, (i) => [rect(14 + i * 41, -132, 22, 40, C.steel, 9), rect(14 + i * 41, -76, 22, 40, C.steel, 9), rect(40 + i * 41, -164, 7, 164, C.stone), poly([[39 + i * 41, -164], [43.5 + i * 41, -184], [48 + i * 41, -164]], C.tan)])]));
  // The street of houses.
  out.push(terrace(1140, 616, 156, 372, [C.coral, C.terra], C.navy), terrace(980, 616, 160, 330, [C.blush, C.coral], C.pine), terrace(820, 616, 160, 372, [C.tan, C.wood], C.blue), terrace(660, 616, 160, 330, [C.coral, C.terra], C.plum));
  for (const [x, h] of [[40, 190], [150, 220], [282, 176], [560, 168]]) out.push(at(x, 616, roundTree(h)));
  out.push(at(640, 616, roundTree(150)));
  // Pavement over there, the road, the pavement on this side.
  out.push(rect(0, 596, W, 20, C.stone), rect(0, 612, W, 7, C.tan), asphalt(618, 100), rect(0, 618, W, 12, C.ink, 0, { opacity: 0.16 }));
  for (const x of range(10, (i) => -40 + i * 142)) out.push(rect(x, 700, 78, 6, C.white, 1));
  out.push(at(424, 684, bus()));
  out.push(rect(0, 716, W, 10, C.cream), rect(0, 724, W, 9, C.tan), rect(0, 732, W, 68, C.sand));
  for (const x of range(9, (i) => 60 + i * 160)) out.push(poly([[x, 732], [x + 3, 732], [x - 26 + (x - MID) * 0.12, 800], [x - 30 + (x - MID) * 0.12, 800]], C.stone));
  out.push(rect(0, 762, W, 3, C.stone));
  out.push(at(344, 744, [ellipse(4, 0, 34, 6, C.wood, { opacity: 0.35 }), streetLamp(430)]), at(958, 768, phoneBox()));
  // A post box further along.
  out.push(at(1150, 760, [ellipse(4, 1, 44, 7, C.wood, { opacity: 0.35 }), rect(-36, -14, 72, 14, C.ink, 2), rect(-32, -176, 64, 164, C.terra), rect(12, -176, 20, 164, C.brick), path("M-40 -176C-40 -196 -20 -202 0 -202S40 -196 40 -176Z", C.terra), path("M14 -200C32 -198 40 -192 40 -176H18C20 -186 18 -194 14 -200Z", C.brick), rect(-20, -158, 38, 8, C.ink, 2), rect(-16, -138, 30, 34, C.cream, 2), rect(-11, -131, 20, 4, C.navy), rect(-11, -122, 14, 4, C.navy)]));
  return out;
}

/** Afternoon tea on a table by the window, while it rains on the garden (life2.mjs: the rain, drops on the glass, steam). */
function tea() {
  const out = [rect(0, 0, W, H, C.coral), rect(0, 0, W, H, C.blush, 0, { opacity: 0.55 })];
  // Wallpaper: small sprigs in rows.
  for (const j of range(6, (i) => i)) for (const i of range(16, (k) => k)) out.push(at(24 + i * 84 + (j % 2) * 42, 40 + j * 92, [line("M0 14V-8", C.coral, 2.5), path("M0 -4C-10 -8 -13 -16 -10 -21C-3 -20 1 -13 0 -4ZM0 2C9 -1 14 -8 12 -14C5 -14 0 -7 0 2Z", C.coral)]));
  // The garden outside: clouds, hills, a hedge, two apple trees, a wet lawn.
  const view = [rect(300, 40, 740, 470, C.haze), at(470, 190, cloud(300, C.steel)), at(860, 150, cloud(340, C.steel)), at(650, 120, cloud(240, C.steel)), path("M280 330C420 262 560 300 690 286S940 240 1060 300V520H280Z", C.moss), path("M280 372C440 320 600 366 760 340S980 330 1060 352V520H280Z", C.sage)];
  view.push(...[[392, 402, 26], [430, 396, 20], [900, 392, 24], [944, 398, 28]].map(([x, y, r]) => circle(x, y, r, C.pine)), at(560, 412, roundTree(170, [C.sage, C.pine, C.forest])), at(812, 416, roundTree(142, [C.sage, C.pine, C.forest])));
  view.push(...[[536, 304], [566, 286], [584, 320], [548, 330], [796, 322], [824, 312], [812, 340]].map(([x, y]) => circle(x, y, 5.5, C.terra)));
  view.push(rect(280, 408, 780, 110, C.moss), path("M280 440C420 424 560 452 700 436S960 430 1060 446V520H280Z", C.sage, { opacity: 0.6 }));
  // A stone wall with a gate.
  view.push(rect(280, 420, 300, 26, C.stone), rect(756, 420, 300, 26, C.stone), ...range(9, (i) => rect(290 + i * 34 + (i % 2) * 4, 424, 26, 9, C.tan, 3, { opacity: 0.55 })), ...range(9, (i) => rect(766 + i * 34, 432, 24, 9, C.tan, 3, { opacity: 0.55 })), ...range(6, (i) => rect(592 + i * 27, 396, 11, 54, C.white, 4)), rect(586, 408, 166, 7, C.white), rect(586, 432, 166, 7, C.white));
  const rain = dice(9);
  view.push(...range(90, () => { const [x, y, l] = [rain.between(300, 1040), rain.between(50, 480), rain.between(16, 34)]; return line(`M${x} ${y}l${-l * 0.28} ${l}`, C.white, 2, { opacity: 0.42 }); }));
  out.push(rect(288, 28, 764, 500, C.white, 4), clipped(rect(312, 52, 716, 452, "#000"), view));
  // The sash: two halves of three by two panes.
  out.push(...[546, 784].map((x) => rect(x, 52, 10, 452, C.white)), ...[156, 402].map((y) => rect(312, y, 716, 9, C.white)), rect(304, 268, 732, 22, C.white), rect(304, 286, 732, 5, C.stone), rect(312, 52, 716, 6, C.stone), rect(312, 52, 6, 452, C.stone), rect(654, 266, 30, 12, C.gold, 5));
  // Curtains, tied back.
  const curtain = [path("M-40 -20H214C222 130 176 250 96 318C112 380 118 470 116 590H-40Z", C.sage), path("M44 -20C60 140 40 240 10 320C24 400 28 500 26 590H-4C-6 470 -12 390 -20 318C4 210 14 110 6 -20ZM128 -20C128 130 100 240 62 318C78 400 82 500 80 590H54C58 480 50 390 36 318C80 220 96 110 92 -20ZM196 -20C196 110 160 230 92 304L80 296C140 220 166 110 166 -20Z", C.pine), path("M-40 304C20 322 72 322 110 302L114 334C70 352 14 352 -40 336Z", C.gold), path("M60 318C84 316 100 310 110 302L114 334C100 342 82 346 64 347Z", C.ochre)];
  out.push(at(150, 0, curtain), group(curtain, { transform: "translate(1190 0) scale(-1 1)" }), rect(130, 8, 1080, 16, C.wood, 8), rect(130, 18, 1080, 6, C.bark, 3), circle(130, 16, 16, C.gold), circle(1210, 16, 16, C.gold));
  // The sill and the table with its cloth.
  out.push(rect(270, 520, 800, 22, C.white, 3), rect(270, 536, 800, 8, C.stone, 3), rect(0, 560, W, 240, C.haze), rect(0, 560, W, 8, C.sky));
  for (const i of range(22, (k) => k)) out.push(rect(i * 62 - 20, 560, 26, 240, C.steel, 0, { opacity: 0.42 }));
  for (const j of range(4, (k) => k)) out.push(rect(0, 580 + j * 62, W, 26, C.steel, 0, { opacity: 0.42 }));

  // The stand: three plates with sandwiches, scones and small cakes.
  const plate = (y, w) => [ellipse(3, y + 6, w * 0.86, 7, C.ink, { opacity: 0.14 }), path(`M${-w} ${y - 9}H${w}C${w * 0.8} ${y + 6} ${-w * 0.8} ${y + 6} ${-w} ${y - 9}Z`, C.white), path(`M${w * 0.2} ${y - 9}H${w}C${w * 0.86} ${y + 3} ${w * 0.4} ${y + 5} 0 ${y + 3}C${w * 0.1} ${y - 2} ${w * 0.16} ${y - 6} ${w * 0.2} ${y - 9}Z`, C.stone), rect(-w, y - 11, w * 2, 4, C.gold, 2)];
  const scone = (x, y, k = 1) => group([path("M-30 0C-34 -14 -32 -20 -28 -22H28C32 -20 34 -14 30 0Z", C.honey), path("M10 -22H28C32 -20 34 -14 30 0H14C18 -8 16 -16 10 -22Z", C.gold), path("M-30 -20C-36 -36 -20 -44 0 -44S36 -36 30 -20C16 -14 -16 -14 -30 -20Z", C.gold), path("M8 -43.6C28 -42 35 -34 30 -20C24 -17.6 16 -16 10 -16C20 -26 18 -38 8 -43.6Z", C.ochre), line("M-26 -20C-10 -15 10 -15 26 -20", C.white, 5), circle(-10, -33, 3, C.wine), circle(4, -37, 2.6, C.wine), circle(-2, -28, 2.4, C.wine)], { transform: `translate(${x} ${y}) scale(${k})` });
  const sandwich = (x, y) => at(x, y, [path("M-26 0L-2 -34L26 0Z", C.cream), path("M-26 0L-2 -34L2 -28L-14 0Z", C.tan), path("M-10 -8H20L14 -16H-5Z", C.sage), path("M-6 -15H15L11 -20H-2Z", C.coral)]);
  const cake = (x, y, tone, dark, top) => at(x, y, [path("M-19 -16H19L14 0H-14Z", C.tan), ...range(4, (i) => line(`M${-13 + i * 8.6} -14L${-10 + i * 6.6} -2`, C.wood, 2)), path("M-22 -15C-24 -28 -10 -36 0 -36S24 -28 22 -15C12 -10 -12 -10 -22 -15Z", tone), path("M8 -34C20 -31 23 -24 22 -15C18 -13 12 -12 8 -11.6C16 -20 15 -28 8 -34Z", dark), circle(0, -37, 6, top)]);
  const stand = [rect(-3.5, -330, 7, 330, C.gold), rect(0, -330, 3.5, 330, C.ochre), circle(0, -346, 17, "none", { stroke: C.gold, "stroke-width": 6 }), path("M-44 0C-30 -14 30 -14 44 0Z", C.gold), path("M8 -10C26 -8 36 -6 44 0H14Z", C.ochre)];
  stand.push(sandwich(-78, -44), sandwich(-30, -44), sandwich(28, -44), sandwich(80, -44), plate(-34, 124), scone(-52, -150), scone(48, -150, 0.96), scone(-2, -150, 1.02), plate(-142, 96), cake(-38, -250, C.blush, C.coral, C.terra), cake(38, -250, C.leaf, C.moss, C.terra), cake(0, -250, C.white, C.stone, C.terra), plate(-242, 68));
  out.push(at(820, 706, [ellipse(6, 2, 132, 15, C.ink, { opacity: 0.16 }), stand]));

  // The pot, a cup, jam, clotted cream, two sugar lumps.
  const pot = [
    line("M98 -128C152 -142 158 -66 92 -62", C.navy, 17), line("M98 -128C152 -142 158 -66 92 -62", C.blue, 6),
    path("M-88 -96C-120 -100 -124 -136 -150 -150L-168 -140C-150 -112 -140 -62 -84 -50Z", C.navy), path("M-150 -150L-168 -140L-164 -132L-143 -143Z", C.gold),
    path("M-96 -84C-96 -140 -52 -164 0 -164S96 -140 96 -84S52 -6 0 -6S-96 -30 -96 -84Z", C.blue), path("M34 -158C74 -148 96 -124 96 -84C96 -30 52 -6 0 -6C-8 -6 -16 -6.6 -24 -8C40 -24 70 -92 34 -158Z", C.navy),
    path("M-96 -92C-60 -78 60 -78 96 -92V-74C60 -60 -60 -60 -96 -74Z", C.white), ...range(7, (i) => circle(-72 + i * 24, -75 + Math.abs(i - 3) * -1.6, 5, i % 2 ? C.gold : C.terra)),
    path("M-46 -156C-44 -176 44 -176 46 -156C30 -148 -30 -148 -46 -156Z", C.navy), ellipse(0, -160, 46, 7, C.blue), circle(0, -180, 11, C.gold), path("M4 -190A11 11 0 0 1 0 -169C5 -176 7 -184 4 -190Z", C.ochre), rect(-44, -10, 88, 10, C.navy, 5), path("M-70 -116C-64 -134 -50 -144 -36 -148", "none", { stroke: C.haze, "stroke-width": 7, "stroke-linecap": "round" }),
  ];
  out.push(at(536, 716, [ellipse(6, 0, 120, 14, C.ink, { opacity: 0.16 }), pot]));
  out.push(at(690, 764, [ellipse(4, 0, 74, 9, C.ink, { opacity: 0.14 }), cup(148, { band: C.blue, shade: C.stone, saucerShade: C.stone })]));
  out.push(at(386, 764, [ellipse(4, 0, 46, 7, C.ink, { opacity: 0.16 }), rect(-36, -70, 72, 70, C.brick, 12), path("M8 -70H24A12 12 0 0 1 36 -58V-12A12 12 0 0 1 24 0H6C18 -20 18 -50 8 -70Z", C.wine), rect(-26, -50, 40, 28, C.cream, 3), circle(-6, -36, 8, C.terra), rect(-38, -84, 76, 18, C.white, 4), clipped(rect(-38, -84, 76, 18, "#000", 4), [...range(6, (i) => rect(-38 + i * 13, -84, 6.5, 18, C.terra)), rect(-38, -78, 76, 4, C.white, 0, { opacity: 0.6 })])]));
  out.push(at(958, 772, [ellipse(3, 0, 46, 6, C.ink, { opacity: 0.14 }), path("M-40 -28H40C38 -8 24 0 0 0S-38 -8 -40 -28Z", C.white), path("M14 -28H40C38 -8 24 0 0 0C12 -6 16 -16 14 -28Z", C.stone), path("M-34 -28C-30 -44 -12 -40 -6 -48C2 -56 20 -46 18 -40C30 -42 34 -34 34 -28Z", C.butter), path("M-40 -28H40L39 -22H-39Z", C.gold)]));
  return out;
}

/** A gull that stands, looking to the left; its feet are on (0, 0). */
const gull = (k = 1, turn = 1) =>
  group([line("M-3 0V-13M5 0V-13", C.gold, 2.6), path("M30 -30C20 -22 8 -12 -4 -12C-18 -12 -24 -22 -24 -32C-24 -44 -16 -52 -8 -50C0 -49 2 -42 6 -39C14 -34 24 -34 34 -38Z", C.white), path("M34 -38C24 -34 12 -36 4 -32C-2 -28 0 -20 8 -18C18 -20 26 -26 34 -38Z", C.steel), path("M34 -38C31 -33 28 -30 25 -27L20 -30Z", C.ink), path("M-23 -40L-35 -36L-22 -34Z", C.gold), circle(-15, -41, 2, C.ink)], { transform: `scale(${k * turn} ${k})` });

/** The pier: fish and chips from a stall over the sea. */
function pier() {
  const out = [rect(0, 0, W, H, C.sky), path("M0 300C200 270 420 320 640 296S1040 262 1280 306V480H0Z", C.butter, { opacity: 0.6 }), circle(868, 158, 58, C.white)];
  out.push(at(420, 128, cloud(190)), at(1130, 96, cloud(200)), at(110, 238, cloud(230)));
  // The coast far away: white cliffs with grass on top. Then the sea.
  out.push(path("M0 452V372L70 366L96 380L150 374L190 396L236 400L262 424L330 436L352 452Z", C.white), path("M0 372V356C60 350 140 356 190 380L262 410L330 432L262 424L236 400L190 396L150 374L96 380L70 366Z", C.moss), path("M60 372L74 452H40ZM150 380L170 452H130ZM224 402L240 452H210Z", C.sand));
  out.push(rect(0, 450, W, 350, C.steel), rect(0, 450, W, 5, C.haze), path("M0 640C160 622 330 656 520 640S900 618 1280 646V800H0Z", C.blue), path("M0 736C200 722 380 750 600 736S1000 720 1280 742V800H0Z", C.navy));
  const d = dice(12);
  for (const _ of range(26, (i) => i)) out.push(rect(d.between(0, W), d.between(470, 780), d.between(26, 78), 4, C.haze, 2, { opacity: 0.55 }));

  // Iron legs with their braces, and the beams.
  for (const x of range(9, (i) => 28 + i * 160)) {
    out.push(line(`M${x} 600L${x + 160} 726M${x + 160} 600L${x} 726`, C.pine, 4), rect(x - 8, 590, 16, 210, C.sage), rect(x + 1, 590, 7, 210, C.pine), rect(x - 13, 720, 26, 12, C.pine, 2), rect(x - 26, 776, 52, 5, C.white, 2.5, { opacity: 0.75 }));
  }
  out.push(rect(0, 572, W, 24, C.pine), rect(0, 572, W, 6, C.forest), ...range(18, (i) => path(`M${-20 + i * 80} 596C${-6 + i * 80} 596 ${4 + i * 80} 606 ${8 + i * 80} 622C${12 + i * 80} 606 ${22 + i * 80} 596 ${36 + i * 80} 596Z`, C.pine)));
  // The railing, white against the sea.
  out.push(rect(0, 478, W, 8, C.white, 3), rect(0, 510, W, 4, C.white), ...range(33, (i) => rect(6 + i * 40, 482, 4, 66, C.white)), ...range(9, (i) => [rect(20 + i * 160, 468, 14, 80, C.white, 3), circle(27 + i * 160, 464, 8, C.white)]));

  // The helter-skelter: a striped tower with its slide.
  const tower = (y) => 74 - ((y + 330) / 330) * -30 - 30;
  const shape = `M-${tower(0)} 0L-${tower(-330)} -330H${tower(-330)}L${tower(0)} 0Z`;
  out.push(at(396, 546, [
    clipped(`<path d="${shape}"/>`, [rect(-90, -340, 180, 350, C.white), ...range(6, (i) => path(`M-90 ${-300 + i * 64}L90 ${-338 + i * 64}V${-306 + i * 64}L-90 ${-268 + i * 64}Z`, C.terra)), path("M20 -340H90V10H30Z", C.ink, { opacity: 0.13 })]),
    // The slide goes round it.
    ...range(3, (i) => { const y = -258 + i * 96; const a = tower(y) + 16; return [path(`M${-a} ${y}C${-a * 0.4} ${y + 44} ${a * 0.5} ${y + 52} ${a + 6} ${y + 30}V${y + 48}C${a * 0.5} ${y + 72} ${-a * 0.5} ${y + 64} ${-a} ${y + 18}Z`, C.gold), path(`M${-a} ${y + 12}C${-a * 0.4} ${y + 56} ${a * 0.5} ${y + 64} ${a + 6} ${y + 42}V${y + 48}C${a * 0.5} ${y + 72} ${-a * 0.5} ${y + 64} ${-a} ${y + 18}Z`, C.ochre)]; }),
    rect(-54, -346, 108, 18, C.navy, 3), ...range(4, (i) => rect(-42 + i * 25, -384, 6, 40, C.white)), rect(-46, -388, 92, 7, C.navy, 3), path("M-54 -388C-34 -404 -10 -430 0 -462C10 -430 34 -404 54 -388Z", C.terra), path("M0 -462C10 -430 34 -404 54 -388H20C16 -412 8 -440 0 -462Z", C.brick), circle(0, -464, 6, C.gold), rect(-17, -52, 34, 52, C.navy, 4), path("M-17 -46A17 17 0 0 1 17 -46Z", C.butter),
  ]));

  // The stall.
  const stall = [
    rect(-166, -214, 332, 214, C.white), rect(118, -214, 48, 214, C.sand),
    // Inside: shelves, lamps, the fryer under its hood.
    rect(-148, -196, 262, 104, C.navy), rect(-148, -196, 262, 30, C.deep), rect(-140, -146, 118, 5, C.tan), ...[-132, -112, -94, -72, -54, -36].map((x, i) => rect(x, -146 - [22, 26, 20, 24, 18, 26][i], 12, [22, 26, 20, 24, 18, 26][i], [C.terra, C.gold, C.cream, C.sage, C.terra, C.butter][i], 2)),
    path("M20 -196H98L88 -150H30Z", C.steel), path("M66 -196H98L88 -150H62Z", C.blue), rect(18, -122, 84, 30, C.haze, 2), rect(26, -128, 28, 8, C.gold, 2), rect(62, -128, 28, 8, C.gold, 2),
    ...[-100, -20].map((x) => [line(`M${x} -196V-178`, C.gold, 2.5), path(`M${x - 14} -164C${x - 14} -176 ${x + 14} -176 ${x + 14} -164Z`, C.gold), circle(x, -163, 5, C.butter)]),
    // Boards below the counter.
    rect(-166, -84, 332, 84, C.blue), rect(118, -84, 48, 84, C.navy), ...range(11, (i) => rect(-166 + i * 31, -84, 3, 84, C.navy)), rect(-176, -98, 352, 16, C.cream, 3), rect(-176, -87, 352, 5, C.stone, 2),
    // The awning.
    ...range(12, (i) => { const [a, b] = [-160 + i * 26.7, -190 + i * 31.7]; const tone = i % 2 ? C.white : C.terra; const dark = i % 2 ? C.stone : C.brick; return [path(`M${a} -254H${a + 26.7}L${b + 31.7} -196H${b}Z`, tone), path(`M${b} -197H${b + 31.7}V-184A15.85 15 0 0 1 ${b} -184Z`, dark)]; }),
    rect(-164, -262, 328, 11, C.white, 3),
  ];
  // The sign: a fish, seen from far away.
  const fish = [path("M-74 0C-46 -34 10 -38 48 -10L82 -32C76 -12 76 12 82 32L48 10C10 38 -46 34 -74 0Z", C.steel), path("M-74 0C-46 34 10 38 48 10L82 32C79 21 77.5 11 77.5 0C40 6 -30 14 -74 0Z", C.blue), path("M-14 -28C0 -46 22 -46 32 -40C28 -32 24 -26 22 -22C10 -27 -2 -29 -14 -28Z", C.blue), line("M-34 -20C-26 -8 -26 8 -34 20", C.navy, 4), circle(-50, -6, 4.6, C.white), circle(-50, -6, 2.2, C.ink), ...[[-8, -10], [10, -6], [0, 6], [20, 6], [30, -4]].map(([x, y]) => line(`M${x} ${y - 5}C${x + 5} ${y - 2} ${x + 5} ${y + 2} ${x} ${y + 5}`, C.haze, 2.6))];
  stall.push(rect(-72, -276, 8, 24, C.navy), rect(64, -276, 8, 24, C.navy), ellipse(0, -318, 124, 52, C.gold), ellipse(0, -318, 116, 45, C.white), group(fish, { transform: "translate(0 -318) scale(0.96)" }));
  // Chips in paper, on the counter; salt and vinegar.
  const chips = (x, y, k = 1) => group([...[[-15, -10], [-8, 4], [0, -6], [7, 9], [14, -3], [-4, 14], [10, -16]].map(([a, turn], i) => group([rect(-3.6, -36, 7.2, 36, i % 2 ? C.honey : C.gold, 1.5), rect(0.6, -36, 3, 36, i % 2 ? C.gold : C.ochre, 1.5)], { transform: `translate(${a} -30) rotate(${turn})` })), path("M-25 -44L-3 0H5L26 -44C14 -36 -12 -36 -25 -44Z", C.white), path("M8 -38.6C15 -39.6 21 -41.2 26 -44L5 0H0Z", C.stone), line("M-15 -34L-4 -10M-4 -35L1 -10", C.haze, 2.6)], { transform: `translate(${x} ${y}) scale(${k})` });
  stall.push(chips(-120, -98), chips(-64, -98), chips(-8, -98), rect(60, -128, 15, 30, C.bark, 4), rect(63, -138, 9, 12, C.terra, 2), rect(84, -124, 16, 26, C.sky, 3), rect(84, -130, 16, 8, C.steel, 3));
  out.push(at(676, 546, stall));

  // A barrel with a big portion on it, a lamp with a gull, a deck chair.
  out.push(at(922, 546, [path("M-46 -96C-56 -66 -56 -30 -46 0H46C56 -30 56 -66 46 -96Z", C.tan), path("M16 -96C24 -62 24 -34 16 0H46C56 -30 56 -66 46 -96Z", C.wood), ...[-26, -4].map((x) => line(`M${x} -96C${x * 1.2} -64 ${x * 1.2} -32 ${x} 0`, C.wood, 2.5)), path("M-51 -78H51L52.5 -66H-52.5ZM-52.5 -30H52.5L51 -18H-51Z", C.ink, { opacity: 0.8 }), ellipse(0, -96, 50, 9, C.sand)]));
  out.push(at(922, 450, [path("M-62 -4H62L50 14H-50Z", C.white), path("M20 -4H62L50 14H14Z", C.stone), ...range(9, (i) => group(rect(-4, -34, 8, 36, i % 2 ? C.honey : C.gold, 2), { transform: `translate(${-44 + i * 6.4} -2) rotate(${[-24, 6, -12, 16, -4, 22, -16, 8, 30][i]})` })), path("M-30 -6C-22 -26 8 -38 40 -34L66 -52C70 -44 69 -36 64 -28C70 -24 73 -17 73 -9L44 -14C20 -2 -10 2 -30 -6Z", C.gold), path("M-30 -6C-6 -8 22 -14 44 -28L64 -28C70 -24 73 -17 73 -9L44 -14C20 -2 -10 2 -30 -6Z", C.ochre), line("M-6 -18C0 -23 8 -26 16 -27M10 -14C16 -18 22 -20 28 -21", C.butter, 3.6), circle(-14, -11, 2.2, C.butter), circle(32, -27, 2.2, C.butter), path("M-52 -8A17 17 0 0 1 -24 -24L-38 -2Z", C.honey), path("M-47 -9A12 12 0 0 1 -28 -20L-38 -5Z", C.butter)]));
  out.push(at(1150, 546, [line("M-58 0L34 -120M-30 -84L46 0M-46 -16H36", C.wood, 8), path("M-44 -20C-10 -30 14 -60 28 -112L44 -108C32 -46 4 -10 -34 -4Z", C.terra), path("M-34 -16C-4 -28 20 -60 34 -111L39 -109C28 -52 2 -18 -30 -8Z", C.white)]));
  const lamp = (x) => at(x, 546, [rect(-10, -30, 20, 30, C.navy, 3), rect(-4, -330, 8, 310, C.navy), rect(-9, -190, 18, 8, C.navy, 4), line("M-26 -330C-26 -350 26 -350 26 -330", C.navy, 6), circle(-26, -318, 14, C.white), circle(26, -318, 14, C.white), rect(-33, -336, 14, 7, C.navy, 3), rect(19, -336, 14, 7, C.navy, 3), circle(0, -346, 6, C.gold)]);
  out.push(lamp(1018), lamp(240), at(1020, 192, gull(0.95)), at(548, 285, gull(0.8, -1)));

  // The planks of the deck.
  out.push(rect(0, 544, W, 30, C.tan), rect(0, 544, W, 6, C.sand), rect(0, 566, W, 8, C.wood), ...range(27, (i) => rect(20 + i * 48, 550, 2.5, 18, C.wood)));
  return out;
}

/** A yellow cab that goes to the right; its wheels stand on y = 0, its middle is at x = 0. */
const cab = () => {
  const body = "M-206 -34V-74C-206 -90 -194 -96 -176 -98L-128 -104C-104 -142 -76 -158 -34 -160H36C72 -160 96 -142 122 -106L176 -96C198 -92 208 -82 208 -64V-34Z";
  const wheel = (x) => [circle(x, -32, 40, C.wood), circle(x, -32, 32, C.ink), circle(x, -32, 17, C.haze), circle(x, -32, 10, C.steel), circle(x, -32, 3.5, C.ink)];
  return [
    ellipse(4, 3, 226, 11, C.ink, { opacity: 0.45 }),
    // The light on the roof.
    rect(-34, -182, 68, 24, C.white, 5), rect(8, -182, 26, 24, C.stone, 5), rect(-22, -174, 40, 7, C.ink, 3.5),
    path(body, C.honey), clipped(`<path d="${body}"/>`, [rect(-210, -62, 420, 30, C.gold), path("M120 -110L210 -96V-30H150C168 -60 160 -92 120 -110Z", C.gold), rect(-210, -100, 420, 4, C.butter)]),
    path("M-110 -104C-92 -132 -68 -146 -36 -147H-8V-104Z", C.navy), path("M6 -104V-147H34C62 -146 82 -132 102 -104Z", C.navy), poly([[-88, -104], [-56, -145], [-32, -147], [-64, -104]], C.blue), poly([[26, -104], [58, -142], [76, -130], [54, -104]], C.blue),
    // A band of squares, doors, handles, lamps.
    ...range(14, (i) => [rect(-112 + i * 16, -88, 8, 7, C.ink), rect(-104 + i * 16, -81, 8, 7, C.ink)]),
    line("M-1 -100V-36M-112 -100C-116 -76 -112 -56 -104 -40M108 -100C114 -80 112 -60 104 -44", C.ochre, 3), rect(-30, -68, 20, 5, C.ochre, 2.5), rect(76, -68, 20, 5, C.ochre, 2.5),
    circle(192, -76, 9, C.white), rect(-206, -84, 12, 18, C.terra, 3), rect(-216, -46, 44, 12, C.haze, 6), rect(172, -46, 46, 12, C.haze, 6),
    wheel(-128), wheel(130),
  ];
};

/** New York at the end of the day: a yellow cab between the houses, the high towers behind. */
function newYork() {
  const out = [rect(0, 0, W, H, C.lilac), path("M0 170C240 130 420 206 660 172S1060 120 1280 176V800H0Z", C.blush), path("M0 330C220 296 470 356 690 326S1080 290 1280 336V800H0Z", C.butter), circle(800, 300, 66, C.white, { opacity: 0.9 })];
  out.push(at(300, 116, cloud(220, C.paper)), at(960, 96, cloud(180, C.paper)));
  // Towers far away.
  for (const [x, w, h] of [[-10, 90, 300], [90, 70, 380], [170, 100, 262], [420, 58, 250], [486, 74, 318], [742, 70, 300], [826, 60, 384], [900, 90, 270], [1160, 80, 350]]) out.push(rect(x, 620 - h, w, h, C.lavender, 0, { opacity: 0.55 }));
  // One with a crown of steel arches.
  out.push(at(562, 620, [rect(-40, -352, 80, 352, C.lavender), rect(8, -352, 32, 352, C.plum, 0, { opacity: 0.45 }), path("M-34 -352C-34 -414 -14 -440 0 -474C14 -440 34 -414 34 -352Z", C.haze), path("M6 -462C16 -436 34 -412 34 -352H12C16 -400 14 -436 6 -462Z", C.steel), ...range(3, (i) => path(`M${-24 + i * 6} ${-352 - i * 24}A${24 - i * 6} ${26 - i * 4} 0 0 1 ${24 - i * 6} ${-352 - i * 24}`, "none", { stroke: C.white, "stroke-width": 4 })), rect(-1.5, -520, 3, 50, C.steel)]));
  // The great one with its steps.
  const great = [rect(-86, -300, 172, 300, C.lavender), rect(-64, -412, 128, 120, C.lavender), rect(-44, -472, 88, 64, C.lavender), rect(-26, -506, 52, 38, C.lavender), path("M-15 -506L-8 -548H8L15 -506Z", C.lavender), rect(-2.5, -596, 5, 52, C.plum)];
  great.push(...[[30, 56, -300, 300], [22, 42, -412, 120], [14, 30, -472, 64], [8, 18, -506, 38]].map(([x, w, y, h]) => rect(x, y, w, h, C.plum, 0, { opacity: 0.5 })));
  for (const x of [-70, -52, -34, -16, 2, 20, 38, 56]) great.push(rect(x - 3, Math.abs(x) > 60 ? -286 : Math.abs(x) > 40 ? -400 : -462, 7, Math.abs(x) > 60 ? 286 : Math.abs(x) > 40 ? 400 : 462, C.plum, 0, { opacity: 0.34 }));
  const lit = dice(5);
  for (const _ of range(26, (i) => i)) great.push(rect(-73 + Math.floor(lit.next() * 8) * 18, -280 + Math.floor(lit.next() * 15) * 18, 7, 9, C.butter));
  out.push(at(688, 620, great));

  /** A window with its frame; `on` = somebody is at home. */
  const pane = (x, y, w, h, on) => [rect(x - 4, y - 4, w + 8, h + 8, C.cream), rect(x, y, w, h, on ? C.butter : C.deep), on ? "" : poly([[x, y], [x + w * 0.7, y], [x, y + h * 0.6]], C.navy), rect(x, y + h / 2 - 2, w, 4, C.cream), rect(x - 7, y + h + 4, w + 14, 7, C.stone)];
  // Left: a house of brown stone with its steps.
  const brown = [rect(-70, -430, 250, 430, C.brick), rect(150, -430, 30, 430, C.wine), rect(-80, -452, 270, 26, C.wood), rect(-80, -430, 270, 8, C.bark), ...range(9, (i) => rect(-74 + i * 30, -428, 12, 18, C.wood, 2))];
  for (const [j, y] of [-390, -282].entries()) for (const [i, x] of [-52, 12, 76].entries()) brown.push(pane(x, y, 38, 66, (i + j) % 3 === 1));
  brown.push(rect(-70, -196, 220, 8, C.wood), pane(-52, -162, 38, 82, true), pane(12, -162, 38, 82, false));
  brown.push(rect(76, -174, 62, 118, C.wood), path("M72 -170C72 -190 142 -190 142 -170V-164H72Z", C.cream), rect(84, -160, 46, 104, C.pine), rect(90, -152, 34, 38, C.butter, 2), circle(122, -100, 3, C.gold));
  brown.push(...range(6, (i) => [rect(70 - i * 2, -56 + i * 9.4, 74 + i * 12, 10, C.tan), rect(70 - i * 2, -56 + i * 9.4, 74 + i * 12, 3, C.stone)]), line("M70 -96L58 -36V0M144 -96L206 -36V0", C.ink, 5), line("M64 -66V-4M160 -80V-18M182 -58V-6", C.ink, 3));
  out.push(at(254, 628, brown));
  // Right: brick, a stair of iron outside, a tank of water on the roof.
  const brick = [rect(0, -396, 300, 396, C.terra), rect(0, -396, 14, 396, C.coral), rect(-10, -416, 320, 22, C.tan), rect(-10, -398, 320, 6, C.wood)];
  brick.push(at(74, -416, [line("M-28 0L-22 -44M28 0L22 -44M-26 -14L24 -38M26 -14L-24 -38", C.ink, 5), rect(-34, -108, 68, 66, C.wood, 3), rect(8, -108, 26, 66, C.bark, 3), rect(-36, -96, 72, 4, C.ink), rect(-36, -60, 72, 4, C.ink), path("M-40 -106L0 -142L40 -106Z", C.bark), path("M0 -142L40 -106H10Z", C.ink)]));
  for (const [j, y] of [-362, -256, -150].entries()) for (const [i, x] of [26, 92, 158, 224].entries()) brick.push(pane(x, y, 36, 62, (i * 2 + j) % 4 === 1));
  for (const [j, y] of [-290, -184].entries()) brick.push(rect(14, y, 128, 6, C.ink), ...range(9, (i) => rect(16 + i * 15.4, y - 28, 3, 30, C.ink)), rect(14, y - 30, 128, 4, C.ink), line(j ? `M126 ${y}L44 ${y + 98}` : `M30 ${y}L118 ${y + 104}`, C.ink, 7), line(j ? `M116 ${y}L34 ${y + 98}` : `M40 ${y}L128 ${y + 104}`, C.ink, 3));
  brick.push(rect(0, -70, 300, 70, C.pine), rect(14, -60, 116, 60, C.butter), rect(70, -60, 5, 60, C.pine), rect(150, -60, 130, 60, C.butter), ...range(10, (i) => path(`M${i * 31} -88H${i * 31 + 31}V-64A15.5 13 0 0 1 ${i * 31} -64Z`, i % 2 ? C.white : C.sage)));
  out.push(at(888, 628, brick));

  // The street.
  out.push(rect(0, 620, W, 20, C.stone), rect(0, 636, W, 6, C.tan), asphalt(642, 96), rect(0, 642, W, 11, C.ink, 0, { opacity: 0.18 }));
  for (const x of range(12, (i) => -30 + i * 118)) out.push(rect(x, 672, 62, 5, C.honey, 1));
  out.push(at(652, 724, cab()));
  out.push(at(366, 712, [ellipse(3, 0, 34, 7, C.ink, { opacity: 0.4 }), path("M-28 0L-20 -12H20L28 0Z", C.brick), rect(-14, -98, 28, 90, C.white), ...range(3, (i) => rect(-14, -86 + i * 28, 28, 14, C.terra)), rect(5, -98, 9, 90, C.ink, 0, { opacity: 0.16 }), ellipse(0, -98, 14, 4, C.ink)]));
  out.push(rect(0, 736, W, 9, C.cream), rect(0, 743, W, 9, C.tan), rect(0, 750, W, 50, C.stone), ...range(9, (i) => rect(50 + i * 160, 750, 3, 50, C.tan)));
  // A hydrant, a traffic light on its arm (its lamps are in life2.mjs).
  out.push(at(930, 782, [ellipse(4, 0, 32, 5, C.wood, { opacity: 0.4 }), rect(-23, -9, 46, 9, C.brick, 3), rect(-15, -62, 30, 56, C.terra), rect(5, -62, 10, 56, C.brick), path("M-18 -60C-18 -80 18 -80 18 -60Z", C.terra), rect(-21, -64, 42, 7, C.brick, 3), rect(-5, -83, 10, 9, C.brick, 2), rect(-26, -46, 11, 16, C.brick, 3), rect(15, -46, 11, 16, C.brick, 3), circle(0, -38, 8, C.gold)]));
  out.push(at(1016, 790, [rect(-15, -20, 30, 20, C.deep, 3), rect(-6, -600, 12, 590, C.pine), rect(1, -600, 5, 590, C.forest), path("M-2 -596C-60 -612 -130 -612 -190 -604V-596C-130 -602 -60 -602 -2 -582Z", C.pine)]));
  out.push(at(848, 186, [rect(-3, 0, 6, 16, C.forest), rect(-19, 14, 38, 104, C.gold, 7), rect(5, 14, 14, 104, C.ochre, 7), ...[34, 66, 98].map((y) => circle(0, y, 12, C.ink))]));
  return out;
}

/** The bulbs round the arrow of the diner's sign; every other one is lit (life2.mjs). */
export const SIGN_BULBS = [[846, 236], [872, 220], [898, 204], [924, 188], [950, 172], [976, 156], [1000, 164], [1000, 192], [1000, 220], [1000, 248], [974, 258], [948, 272], [922, 286], [896, 300], [870, 314], [846, 308], [838, 272]];

/** A cactus with two arms; its foot stands on (0, 0). */
const cactus = (h, [tone, dark, rib] = [C.sage, C.pine, C.moss]) => {
  const w = h * 0.17;
  const arm = (side, y, up) => [line(`M0 ${y}H${side * w * 1.5}`, side < 0 ? tone : dark, w * 0.62), line(`M${side * w * 1.5} ${y}V${y - up}`, side < 0 ? tone : dark, w * 0.62), line(`M${side * w * 1.5 - w * 0.1} ${y - w * 0.1}V${y - up}`, rib, w * 0.07)];
  return [ellipse(w * 0.5, 0, w * 1.7, w * 0.22, C.wine, { opacity: 0.4 }), arm(-1, -h * 0.42, h * 0.28), arm(1, -h * 0.3, h * 0.34), path(`M${-w / 2} 0V${-h + w / 2}A${w / 2} ${w / 2} 0 0 1 ${w / 2} ${-h + w / 2}V0Z`, tone), path(`M${w * 0.12} 0V${-h + w * 0.02}A${w / 2} ${w / 2} 0 0 1 ${w / 2} ${-h + w / 2}V0Z`, dark), line(`M${-w * 0.26} -6V${-h + w * 0.5}M${-w * 0.04} -6V${-h + w * 0.3}`, rib, w * 0.07)];
};

/** A diner on a road through the desert, when the first stars are out. */
function diner() {
  const out = [rect(0, 0, W, H, C.plum), path("M0 118C220 86 440 146 660 118S1070 78 1280 122V800H0Z", C.lavender), path("M0 226C220 194 440 252 660 226S1070 188 1280 230V800H0Z", C.coral), path("M0 330C220 302 440 356 660 330S1070 294 1280 334V800H0Z", C.honey), circle(556, 420, 84, C.butter)];
  // Mesas: steps of red rock with their shade.
  const mesa = (x, w, h, [a, b, c]) => at(x, 480, [poly([[-w * 0.72, 0], [-w * 0.5, -h * 0.42], [-w * 0.42, -h * 0.44], [-w * 0.36, -h], [w * 0.3, -h], [w * 0.36, -h * 0.5], [w * 0.46, -h * 0.46], [w * 0.72, 0]], a), poly([[w * 0.06, -h], [w * 0.3, -h], [w * 0.36, -h * 0.5], [w * 0.46, -h * 0.46], [w * 0.72, 0], [w * 0.2, 0], [w * 0.12, -h * 0.5]], b), path(`M${-w * 0.385} ${-h * 0.76}H${w * 0.328}L${w * 0.338} ${-h * 0.7}H${-w * 0.392}Z`, c), poly([[-w * 0.22, -h], [-w * 0.17, -h], [-w * 0.2, -h * 0.5], [-w * 0.26, -h * 0.5]], b)]);
  out.push(mesa(1010, 300, 196, [C.terra, C.brick, C.coral]), mesa(150, 330, 214, [C.terra, C.brick, C.coral]), mesa(396, 150, 156, [C.brick, C.wine, C.terra]), mesa(1240, 160, 128, [C.brick, C.wine, C.terra]));
  // The ground, small bushes, the road.
  out.push(path("M0 470C240 456 460 484 700 468S1080 458 1280 474V800H0Z", C.coral), path("M0 520C260 506 520 536 760 518S1120 506 1280 522V800H0Z", C.terra));
  for (const [x, y, k] of [[318, 508, 1], [90, 540, 1.3], [1040, 500, 0.9], [1190, 540, 1.2], [230, 500, 0.8]]) out.push(at(x, y, range(7, (i) => line(`M0 0L${(i - 3) * 8 * k} ${-(24 - Math.abs(i - 3) * 4) * k}`, i % 2 ? C.pine : C.sage, 3.4))));

  // The sign: an arrow on two poles, with a cup and a star.
  out.push(rect(890, 296, 13, 330, C.wine), rect(897, 296, 6, 330, C.bark), rect(950, 262, 13, 364, C.wine), rect(957, 262, 6, 364, C.bark));
  out.push(path("M1012 140V262L858 330L822 300L828 246Z", C.navy), path("M1012 140V262L858 330L852 325L1004 256V145Z", C.deep), path("M988 178V240L868 293L852 288L856 256Z", C.terra));
  out.push(group(cup(58, { body: C.cream, shade: C.sand, band: C.gold, saucer: C.cream }), { transform: "translate(926 264) rotate(-8)" }));
  out.push(group(path(range(5, (i) => { const p = (k, r) => [Math.cos(((i * 72 - 90 + k) * Math.PI) / 180) * r, Math.sin(((i * 72 - 90 + k) * Math.PI) / 180) * r].map((v) => v.toFixed(1)).join(" "); return `${i ? "L" : "M"}${p(0, 34)}L${p(36, 15)}`; }).join("") + "Z", C.gold, { stroke: C.gold, "stroke-width": 6, "stroke-linejoin": "round" }), { transform: "translate(952 106)" }), rect(949, 136, 6, 40, C.wine));
  for (const [x, y] of SIGN_BULBS) out.push(circle(x, y, 5.4, C.honey));

  // The diner: a long car of steel with a red band, its windows lit.
  const long = [ellipse(0, 2, 306, 13, C.wine, { opacity: 0.5 })];
  long.push(path("M-286 0V-150C-286 -190 -262 -206 -226 -206H226C262 -206 286 -190 286 -150V0Z", C.haze), path("M196 -206H226C262 -206 286 -190 286 -150V0H236V-150C236 -186 222 -202 196 -206Z", C.steel));
  long.push(path("M-270 -178C-262 -198 -246 -206 -226 -206H226C246 -206 262 -198 270 -178Z", C.white), path("M206 -206H226C246 -206 262 -198 270 -178H228C226 -192 218 -202 206 -206Z", C.sky), rect(-196, -222, 392, 18, C.steel, 6), rect(-196, -222, 392, 6, C.sky, 3));
  long.push(rect(-296, -176, 592, 12, C.terra, 6), rect(-296, -170, 592, 6, C.brick, 3), rect(-286, -58, 572, 26, C.terra), rect(236, -58, 50, 26, C.brick), ...[-26, -17, -8].map((y) => rect(-286, y, 572, 4, C.steel)));
  const inside = [rect(-300, -152, 600, 84, C.butter), rect(-300, -152, 600, 16, C.honey)];
  inside.push(...[-236, -168, -100, 112, 180, 248].map((x) => [line(`M${x} -152V-128`, C.wine, 2.5), path(`M${x - 15} -114C${x - 15} -130 ${x + 15} -130 ${x + 15} -114Z`, C.terra)]), ...[-252, -202, -152, -102].map((x) => [rect(x - 3, -92, 6, 26, C.steel), rect(x - 15, -98, 30, 9, C.terra, 4.5)]), rect(92, -96, 190, 30, C.brick, 4), ...range(5, (i) => rect(96 + i * 38, -112, 30, 46, C.terra, 6)));
  long.push(clipped([rect(-262, -152, 190, 84, "#000", 8), rect(72, -152, 190, 84, "#000", 8)].join(""), inside));
  for (const x of [-262, 72]) long.push(rect(x, -152, 190, 84, "none", 8, { stroke: C.white, "stroke-width": 7 }), rect(x + 61, -152, 5, 84, C.white), rect(x + 124, -152, 5, 84, C.white));
  long.push(rect(-46, -166, 92, 166, C.steel, 8), rect(-38, -158, 76, 158, C.terra, 5), rect(8, -158, 30, 158, C.brick, 5), path("M-26 -76V-118A26 26 0 0 1 26 -118V-76Z", C.butter), rect(-26, -78, 52, 5, C.cream), rect(18, -56, 6, 24, C.gold, 3), path("M-66 -172H66L54 -190H-54Z", C.white), rect(-66, -174, 132, 7, C.gold, 3), rect(-60, -8, 120, 8, C.stone, 2));
  out.push(at(618, 622, long), rect(700, 372, 22, 30, C.steel), rect(712, 372, 10, 30, C.blue), rect(694, 366, 34, 9, C.haze, 3));

  // The road and a truck that has stopped.
  out.push(rect(0, 640, W, 8, C.sand, 0, { opacity: 0.6 }), asphalt(646, 92), rect(0, 646, W, 9, C.ink, 0, { opacity: 0.2 }), ...range(11, (i) => rect(-20 + i * 128, 690, 70, 6, C.honey, 1)), path("M0 738H1280V800H0Z", C.brick), path("M0 738H1280V746H0Z", C.wine, { opacity: 0.6 }));
  const wheel = (x) => [circle(x, -28, 35, C.forest), circle(x, -28, 29, C.ink), circle(x, -28, 15, C.cream), circle(x, -28, 6, C.steel)];
  out.push(at(486, 716, [
    ellipse(0, 3, 182, 10, C.ink, { opacity: 0.45 }),
    path("M-166 -30V-92H6V-30Z", C.sage), rect(-170, -98, 180, 12, C.moss, 4), rect(-166, -46, 172, 16, C.pine), rect(-150, -78, 140, 22, C.moss, 4, { opacity: 0.55 }),
    path("M2 -30V-126C2 -146 14 -156 34 -156H62C82 -156 92 -146 98 -128L108 -98H150C164 -98 172 -88 172 -72V-30Z", C.sage), path("M108 -98H150C164 -98 172 -88 172 -72V-30H132V-70C132 -86 124 -94 108 -98Z", C.pine), rect(2, -46, 170, 16, C.pine),
    path("M16 -100V-128C16 -136 22 -142 32 -142H58C70 -142 78 -138 82 -126L90 -100Z", C.navy), poly([[22, -100], [48, -141], [66, -141], [42, -100]], C.blue), line("M96 -94V-40", C.forest, 2.5), rect(76, -86, 16, 5, C.cream, 2.5),
    circle(164, -72, 10, C.butter), rect(150, -40, 34, 10, C.haze, 5), rect(-180, -40, 30, 10, C.haze, 5), rect(-172, -76, 8, 16, C.terra, 3),
    // Boxes of oranges in the back.
    ...[-150, -100, -50].map((x) => [rect(x, -128, 44, 32, C.tan, 2), rect(x, -114, 44, 4, C.wood), ...[8, 22, 36].map((dx) => circle(x + dx, -131, 8, C.gold))]),
    wheel(-104), wheel(116),
  ]));
  out.push(at(1000, 768, cactus(236)), at(250, 786, cactus(150)), at(1142, 760, cactus(150)));
  out.push(...[[900, 772, 16], [936, 784, 10], [402, 780, 12]].map(([x, y, r]) => [ellipse(x + 3, y + r * 0.5, r * 1.5, r * 0.4, C.wine, { opacity: 0.6 }), path(`M${x - r * 1.3} ${y + r * 0.5}C${x - r * 1.2} ${y - r * 0.7} ${x + r * 0.9} ${y - r * 0.9} ${x + r * 1.3} ${y + r * 0.5}Z`, C.coral)]));
  return out;
}

export const ENGLISH = { london, tea, pier, newyork: newYork, diner };

// The five scenes that only decks of Brazilian Portuguese get: Rio, Salvador, a kiosk on the beach, the Amazon, a June festival.
// Same rules as scenes.mjs: 1280 × 800, composed around x = 668. What moves is not here but in life2.mjs.
import { C, at, circle, clipped, dice, ellipse, group, line, path, poly, range, rect } from "./kit.mjs";
import { cloud } from "./scenes2.mjs";

const W = 1280;
const H = 800;

/** The leaves of a palm, from the top of its trunk at (0, 0); `r` = how far they reach. */
export const palmCrown = (r, [light, tone, dark] = [C.moss, C.sage, C.pine]) => {
  const leaf = (turn, l, fill, bend = 1) =>
    group([path(`M0 0C${l * 0.3} ${-l * 0.34 * bend} ${l * 0.78} ${-l * 0.26 * bend} ${l} ${l * 0.26}C${l * 0.86} ${l * 0.06} ${l * 0.74} ${l * 0.02} ${l * 0.66} ${l * 0.12}C${l * 0.6} ${-l * 0.02} ${l * 0.5} ${-l * 0.04} ${l * 0.42} ${l * 0.05}C${l * 0.36} ${-l * 0.07} ${l * 0.24} ${-l * 0.08} ${l * 0.18} ${l * 0.02}C${l * 0.12} ${-l * 0.04} ${l * 0.05} ${-l * 0.02} 0 0Z`, fill)], { transform: `rotate(${turn})` });
  const flip = (content) => group(content, { transform: "scale(-1 1)" });
  return [leaf(28, r * 0.86, dark), flip(leaf(30, r * 0.84, dark)), leaf(-64, r * 0.74, dark), flip(leaf(-60, r * 0.72, dark)), leaf(-6, r, tone), flip(leaf(-4, r, tone)), leaf(-38, r * 0.94, light), flip(leaf(-34, r * 0.92, tone)), ...[[-7, 8], [8, 9], [1, 15]].map(([x, y]) => [circle(x * r * 0.012, y * r * 0.012, r * 0.075, C.wood), circle((x - 1.5) * r * 0.012, (y - 1.5) * r * 0.012, r * 0.045, C.tan)])];
};
/** Its trunk, from the foot at (0, 0) to the top at (`lean`, -h). */
export const palmTrunk = (h, lean, w = 20) => {
  const side = (k, s) => { const x = lean * k * k; const half = (w / 2) * (1.25 - 0.55 * k); return `${(x + s * half).toFixed(1)} ${(-h * k).toFixed(1)}`; };
  const steps = range(13, (i) => i / 12);
  return [path(`M${steps.map((k) => side(k, -1)).join("L")}L${steps.slice().reverse().map((k) => side(k, 1)).join("L")}Z`, C.tan), path(`M${steps.map((k) => side(k, 0.1)).join("L")}L${steps.slice().reverse().map((k) => side(k, 1)).join("L")}Z`, C.wood), ...range(Math.floor(h / 30), (i) => { const k = (i + 0.6) / Math.floor(h / 30); const x = lean * k * k; const half = (w / 2) * (1.25 - 0.55 * k); return line(`M${x - half} ${-h * k}Q${x} ${-h * k + 5} ${x + half} ${-h * k}`, C.bark, 2.2, { opacity: 0.6 }); })];
};

/** Rio: the Sugarloaf over the bay, the waves of the promenade in front. */
function rio() {
  const out = [rect(0, 0, W, H, C.sky), path("M0 190C220 156 430 232 660 196S1060 146 1280 200V800H0Z", C.butter, { opacity: 0.75 }), path("M0 300C220 268 440 326 660 300S1070 262 1280 306V800H0Z", C.blush), circle(972, 176, 58, C.white)];
  out.push(at(250, 120, cloud(230)), at(560, 104, cloud(150)), at(1150, 262, cloud(210)));
  // Hills far away, across the bay.
  out.push(path("M0 476V372C60 330 110 340 150 366C190 300 250 292 300 352C330 330 360 336 392 372L450 420H760V476Z", C.haze), path("M760 476C860 380 920 356 980 384C1040 330 1110 322 1168 372C1210 350 1250 352 1280 368V476Z", C.haze));
  // The small hill, the great one: bare rock, with wood at the foot and on the top.
  const small = "M356 476C372 392 404 338 458 326C520 318 566 350 600 402C620 430 640 452 664 476Z";
  out.push(path(small, C.sage), clipped(`<path d="${small}"/>`, [path("M470 320C520 340 540 400 552 480H680V320Z", C.pine), path("M392 400C404 360 430 336 462 330C450 362 440 400 436 440C420 440 404 426 392 400Z", C.tan), ...[[420, 452, 26], [470, 460, 30], [520, 456, 28], [572, 462, 26], [620, 470, 22]].map(([x, y, r]) => circle(x, y, r, C.pine))]), rect(440, 314, 46, 16, C.cream, 3), rect(470, 314, 16, 16, C.stone, 3));
  const loaf = "M604 478C628 420 640 340 662 268C684 196 722 146 772 144C826 142 858 190 876 256C894 326 914 414 952 478Z";
  out.push(path(loaf, C.tan), clipped(`<path d="${loaf}"/>`, [path("M786 140C812 210 818 330 806 480H980V140Z", C.wood), path("M700 212C690 270 684 340 688 400M740 176C728 240 724 330 730 420M842 230C852 300 856 360 852 420", "none", { stroke: C.bark, "stroke-width": 4, opacity: 0.35, "stroke-linecap": "round" }), path("M690 178C716 140 832 138 858 188C840 178 822 176 806 186C786 172 762 174 748 186C730 176 708 172 690 178Z", C.sage), ...[[630, 470, 36], [684, 468, 40], [744, 474, 40], [806, 470, 40], [866, 474, 40], [924, 474, 32]].map(([x, y, r]) => [circle(x, y, r, C.pine), circle(x - r * 0.24, y - r * 0.24, r * 0.62, C.sage)])]));
  out.push(rect(752, 130, 44, 18, C.cream, 3), rect(780, 130, 16, 18, C.stone, 3), line("M470 316C560 262 660 190 762 134", C.ink, 2.6), line("M474 320C566 268 664 196 764 138", C.ink, 1.6, { opacity: 0.6 }));

  // The bay, two white sails (the near one is in life2.mjs), the beach.
  out.push(rect(0, 474, W, 130, C.steel), rect(0, 474, W, 5, C.sky, 0, { opacity: 0.8 }), path("M0 540C180 526 360 556 560 542S980 526 1280 546V620H0Z", C.blue));
  const d = dice(7);
  for (const _ of range(20, (i) => i)) out.push(rect(d.between(0, W), d.between(488, 566), d.between(26, 70), 3.5, C.haze, 2, { opacity: 0.6 }));
  out.push(at(1010, 512, [path("M-20 0H20L14 9H-13Z", C.white), path("M2 -4V-46L20 -4Z", C.white), path("M-2 -4V-36L-16 -4Z", C.cream)]));
  out.push(path("M0 574C160 558 330 592 520 576S900 556 1280 582V660H0Z", C.white), path("M0 584C160 568 330 602 520 586S900 566 1280 592V680H0Z", C.sand), path("M0 600C200 588 380 612 560 600S980 586 1280 606V612C980 592 760 594 560 606S200 594 0 606Z", C.stone));
  const shade = (x, y, a, b, k = 1) => group([ellipse(12, 6, 42, 8, C.wood, { opacity: 0.3 }), rect(-2, -64, 4, 68, C.white), path("M-46 -58C-40 -90 40 -90 46 -58C36 -64 28 -64 23 -58C16 -64 6 -64 0 -58C-6 -64 -16 -64 -23 -58C-28 -64 -36 -64 -46 -58Z", a), path("M0 -82C-12 -76 -20 -68 -23 -58C-16 -64 -6 -64 0 -58C6 -64 16 -64 23 -58C20 -68 12 -76 0 -82Z", b)], { transform: `translate(${x} ${y}) scale(${k})` });
  out.push(shade(470, 640, C.terra, C.white), shade(566, 628, C.gold, C.cream, 0.84), shade(786, 634, C.blue, C.white, 0.94), shade(900, 646, C.terra, C.cream), shade(150, 634, C.sage, C.white, 0.94), shade(1160, 640, C.gold, C.white));

  // The promenade: bands of black and white stone that run like waves.
  out.push(rect(0, 654, W, 10, C.stone), rect(0, 662, W, 138, C.white));
  const band = (y, h, swing, step, shift) => {
    const wave = (yy, s, back) => { const xs = range(Math.ceil(W / (step / 2)) + 3, (i) => -step + i * (step / 2) + shift); const pts = back ? xs.slice().reverse() : xs; return pts.map((x, i) => { const v = Math.round((x - shift) / (step / 2)) % 2 ? 1 : -1; if (i === 0) return `${back ? "L" : "M"}${x} ${yy + v * s}`; const px = pts[i - 1]; const pv = -v; return `C${(px + x) / 2} ${yy + pv * s} ${(px + x) / 2} ${yy + v * s} ${x} ${yy + v * s}`; }).join(""); };
    return path(`${wave(y - h / 2, swing, false)}${wave(y + h / 2, swing * 0.72, true)}Z`, C.ink);
  };
  out.push(clipped(rect(0, 664, W, 136, "#000"), [band(682, 11, 6, 150, 20), band(710, 15, 9, 150, 20), band(744, 20, 12, 150, 20), band(786, 26, 15, 150, 20)]));

  // Two palms (their crowns move: life2.mjs).
  out.push(at(330, 742, [ellipse(8, 0, 40, 8, C.ink, { opacity: 0.25 }), palmTrunk(500, 54, 24), path("M-30 2C-20 -14 24 -14 34 2Z", C.sage)]), at(1052, 716, [ellipse(8, 0, 32, 7, C.ink, { opacity: 0.25 }), palmTrunk(380, -44, 20), path("M-24 2C-16 -12 20 -12 28 2Z", C.sage)]));
  return out;
}

/** Salvador: painted houses round a blue church, drums on the stones, ribbons on a railing. */
function salvador() {
  const out = [rect(0, 0, W, H, C.haze), path("M0 210C200 180 440 246 660 214S1080 176 1280 220V800H0Z", C.sky)];
  out.push(at(330, 118, cloud(200)), at(1010, 92, cloud(220)), at(90, 220, cloud(170)));
  /** A house: its foot at (x, y), a roof of tiles with a white edge, tall windows with shutters, doors with a round top. */
  const house = (x, y, w, h, wall, dark, shutter, bays, floors) => {
    const step = w / bays;
    const parts = [rect(x, y - h, w, h, wall), rect(x + w - 9, y - h, 9, h, dark), path(`M${x - 8} ${y - h}L${x + 6} ${y - h - 34}H${x + w - 6}L${x + w + 8} ${y - h}Z`, C.terra), ...range(Math.floor(w / 13), (i) => line(`M${x + 8 + i * 13} ${y - h - 32}L${x + i * 13.6 - 2} ${y - h - 2}`, C.brick, 2.4)), rect(x - 8, y - h - 2, w + 16, 8, C.white), rect(x - 4, y - h + 6, w + 8, 5, C.white), rect(x, y - h, 7, h, C.white)];
    for (const f of range(floors, (i) => i)) for (const b of range(bays, (i) => i)) {
      const [cx, top] = [x + step * (b + 0.5) + 2, y - h + 28 + f * 104];
      parts.push(path(`M${cx - 22} ${top + 70}V${top + 14}C${cx - 22} ${top - 6} ${cx + 22} ${top - 6} ${cx + 22} ${top + 14}V${top + 70}Z`, C.white), path(`M${cx - 16} ${top + 66}V${top + 16}C${cx - 16} ${top + 1} ${cx + 16} ${top + 1} ${cx + 16} ${top + 16}V${top + 66}Z`, C.navy), rect(cx - 16, top + 18, 11, 48, shutter), rect(cx + 5, top + 18, 11, 48, shutter), ...range(5, (i) => [rect(cx - 14, top + 23 + i * 8.4, 7, 2.4, C.ink, 0, { opacity: 0.25 }), rect(cx + 7, top + 23 + i * 8.4, 7, 2.4, C.ink, 0, { opacity: 0.25 })]), rect(cx - 28, top + 68, 56, 6, C.white));
      if (f === 0 && floors > 1) parts.push(rect(cx - 27, top + 46, 54, 3, C.ink), ...range(8, (i) => rect(cx - 26 + i * 7.2, top + 47, 2.4, 22, C.ink)));
    }
    for (const b of range(bays, (i) => i)) { const cx = x + step * (b + 0.5) + 2; parts.push(path(`M${cx - 25} ${y}V${y - 82}A25 25 0 0 1 ${cx + 25} ${y - 82}V${y}Z`, C.white), path(`M${cx - 18} ${y}V${y - 80}A18 18 0 0 1 ${cx + 18} ${y - 80}V${y}Z`, shutter), rect(cx - 1, y - 97, 2.4, 97, C.ink, 0, { opacity: 0.35 }), path(`M${cx - 18} ${y - 80}A18 18 0 0 1 ${cx + 18} ${y - 80}Z`, C.butter)); }
    return parts;
  };
  out.push(house(-40, 604, 150, 330, C.leaf, C.moss, C.pine, 2, 2), house(110, 604, 140, 300, C.lilac, C.lavender, C.plum, 2, 1), house(250, 604, 160, 344, C.honey, C.gold, C.pine, 2, 2), house(410, 604, 144, 304, C.coral, C.terra, C.navy, 2, 1));
  out.push(house(1180, 604, 150, 330, C.blush, C.coral, C.navy, 2, 2), house(1024, 604, 156, 300, C.honey, C.gold, C.terra, 2, 1), house(880, 604, 144, 344, C.leaf, C.moss, C.brick, 2, 2));

  // The church, blue and white, with its two towers.
  const church = [rect(-150, -330, 300, 330, C.blue), rect(96, -330, 54, 330, C.navy)];
  for (const s of [-1, 1]) {
    const x = s * 118;
    church.push(rect(x - 42, -430, 84, 110, C.blue), rect(x + 14, -430, 28, 110, C.navy), rect(x - 48, -330, 96, 9, C.white), rect(x - 48, -436, 96, 10, C.white), path(`M${x - 16} -346V-392A16 16 0 0 1 ${x + 16} -392V-346Z`, C.white), path(`M${x - 10} -350V-391A10 10 0 0 1 ${x + 10} -391V-350Z`, C.deep), path(`M${x - 8} -374C${x - 8} -388 ${x + 8} -388 ${x + 8} -374L${x + 11} -364H${x - 11}Z`, C.gold), circle(x, -361, 3, C.ochre));
    church.push(path(`M${x - 40} -436C${x - 36} -470 ${x - 18} -478 ${x - 12} -496H${x + 12}C${x + 18} -478 ${x + 36} -470 ${x + 40} -436Z`, C.white), path(`M${x + 6} -496H${x + 12}C${x + 18} -478 ${x + 36} -470 ${x + 40} -436H${x + 18}C${x + 20} -462 ${x + 10} -476 ${x + 6} -496Z`, C.stone), rect(x - 2, -524, 4, 28, C.gold), rect(x - 8, -515, 16, 4, C.gold), rect(x - 48, 0 - 330, 10, 330, C.white), rect(x + 38, -330, 10, 330, C.white));
  }
  church.push(path("M-76 -330C-70 -372 -44 -366 -34 -392C-24 -410 24 -410 34 -392C44 -366 70 -372 76 -330Z", C.white), path("M-62 -330C-58 -362 -36 -358 -26 -382C-18 -396 18 -396 26 -382C36 -358 58 -362 62 -330Z", C.blue), circle(0, -352, 13, C.white), circle(0, -352, 8, C.deep), rect(-166, -334, 332, 9, C.white), rect(-150, -190, 300, 7, C.white));
  church.push(...[-44, 0, 44].map((x) => [path(`M${x - 17} -208V-280A17 15 0 0 1 ${x + 17} -280V-208Z`, C.white), path(`M${x - 11} -212V-279A11 10 0 0 1 ${x + 11} -279V-212Z`, C.navy), rect(x - 1.2, -290, 2.4, 78, C.white), rect(x - 11, -250, 22, 2.4, C.white)]), ...[-118, 118].map((x) => [path(`M${x - 15} -218V-272A15 14 0 0 1 ${x + 15} -272V-218Z`, C.white), path(`M${x - 9} -222V-271A9 9 0 0 1 ${x + 9} -271V-222Z`, C.navy)]));
  church.push(path("M-48 0V-116C-48 -160 48 -160 48 -116V0Z", C.white), path("M-36 0V-114C-36 -146 36 -146 36 -114V0Z", C.pine), path("M0 -138C22 -136 36 -130 36 -114V0H0Z", C.forest), rect(-1.4, -138, 2.8, 138, C.ink), ...[-26, 8].flatMap((x) => [-108, -72, -36].map((y) => rect(x, y, 18, 26, C.ink, 2, { opacity: 0.22 }))), ...[-112, 112].map((x) => [path(`M${x - 24} 0V-82A24 24 0 0 1 ${x + 24} -82V0Z`, C.white), path(`M${x - 17} 0V-80A17 17 0 0 1 ${x + 17} -80V0Z`, C.pine)]), rect(-174, -12, 348, 12, C.cream), rect(-186, -3, 372, 11, C.stone));
  out.push(at(716, 604, church));

  // Round stones.
  out.push(rect(0, 604, W, 196, C.stone), rect(0, 604, W, 8, C.tan));
  const stones = dice(21);
  for (const j of range(8, (i) => i)) { const y = 620 + j * 12 + j * j * 1.9; const size = 13 + j * 3.4; for (const i of range(Math.ceil(W / (size * 2.3)) + 1, (k) => k)) out.push(ellipse(i * size * 2.3 + (j % 2) * size * 1.1, y, size * 0.94, size * 0.36, stones.next() > 0.6 ? C.sand : stones.next() > 0.5 ? C.tan : C.sand, { opacity: stones.next() > 0.5 ? 0.55 : 0.85 })); }

  // Three drums, painted; a berimbau leans on the great one.
  const drum = (x, y, w, h) => { const r = w / 2; const dy = w * 0.13; const side = `M${-r} ${-h}V${-dy * 0.2}C${-r} ${dy} ${r} ${dy} ${r} ${-dy * 0.2}V${-h}Z`; return at(x, y, [ellipse(r * 0.16, dy * 0.6, r * 1.14, dy * 1.05, C.bark, { opacity: 0.4 }), path(side, C.gold), clipped(`<path d="${side}"/>`, [...range(4, (i) => { const y0 = -h + (i * h) / 4 + dy; return path(`M${-r} ${y0}C${-r * 0.5} ${y0 + dy} ${r * 0.5} ${y0 + dy} ${r} ${y0}V${y0 + h / 4}C${r * 0.5} ${y0 + h / 4 + dy} ${-r * 0.5} ${y0 + h / 4 + dy} ${-r} ${y0 + h / 4}Z`, [C.terra, C.gold, C.sage, C.ink][i]); }), rect(r * 0.42, -h, r, h + dy * 2, C.ink, 0, { opacity: 0.2 })]), ...range(7, (i) => { const a = -r + (i * w) / 6; return line(`M${a} ${-h + dy * 0.8 * (1 - Math.abs(i - 3) / 3)}V${dy * 0.7 * (1 - Math.abs(i - 3) / 3) - dy * 0.3}`, C.cream, 2.4, { opacity: 0.8 }); }), ellipse(0, -h, r, dy, C.white), ellipse(0, -h, r, dy, "none", { stroke: C.wood, "stroke-width": 5 }), ellipse(-r * 0.12, -h - dy * 0.1, r * 0.62, dy * 0.56, C.cream)]); };
  out.push(drum(640, 700, 108, 96), drum(836, 712, 96, 84), drum(738, 748, 138, 122));
  out.push(at(918, 752, [line("M0 0C44 -90 34 -214 -34 -296", C.bark, 7), line("M0 0L-34 -296", C.steel, 2), circle(8, -52, 22, C.gold), path("M14 -73A22 22 0 0 1 14 -31C24 -42 24 -62 14 -73Z", C.ochre), ellipse(8, -52, 9, 13, C.bark)]));
  // The railing in the corner (the ribbons that move are in life2.mjs).
  out.push(rect(-10, 640, 508, 8, C.forest, 4), rect(-10, 772, 508, 7, C.forest, 3), ...range(17, (i) => rect(4 + i * 30.5, 642, 5, 134, C.forest)), ...[14, 254, 494].map((x) => [rect(x - 7, 628, 14, 172, C.night, 3), circle(x, 624, 9, C.gold)]));
  return out;
}

/** A green coconut with a straw, `w` wide, standing on (0, 0). */
const coconut = (w, straw = C.terra) => group([line("M10 -92L26 -138", straw, 7), path("M-50 -48C-50 -82 -28 -98 0 -98S50 -82 50 -48S26 0 0 0S-50 -14 -50 -48Z", C.moss), path("M10 -97.5C34 -94 50 -78 50 -48C50 -14 26 0 0 0C-4 0 -8 -.4 -12 -1C22 -12 34 -60 10 -97.5Z", C.sage), ellipse(0, -88, 30, 11, C.cream), ellipse(2, -87, 20, 7, C.white), path("M-34 -40C-34 -56 -30 -64 -24 -70", "none", { stroke: C.leaf, "stroke-width": 7, "stroke-linecap": "round" })], { transform: `scale(${w / 100})` });

/** A kiosk on the beach under a roof of palm leaves: cold coconuts, a football in the sand. */
function kiosk() {
  const out = [rect(0, 0, W, H, C.sky), path("M0 236C210 200 420 268 660 236S1080 200 1280 244V800H0Z", C.butter, { opacity: 0.55 }), circle(388, 150, 60, C.white)];
  out.push(at(1110, 150, cloud(240)), at(170, 262, cloud(190)));
  // An island, the sea, the surf, the sand.
  out.push(path("M0 372C40 326 96 318 146 344C186 320 238 330 268 372Z", C.moss), path("M146 344C186 320 238 330 268 372H176C180 360 168 350 146 344Z", C.sage));
  out.push(rect(0, 370, W, 180, C.haze), rect(0, 370, W, 5, C.white, 0, { opacity: 0.7 }), path("M0 414C170 400 340 430 540 414S960 398 1280 420V560H0Z", C.steel), path("M0 462C170 448 340 478 540 462S960 446 1280 468V560H0Z", C.haze));
  const d = dice(31);
  for (const _ of range(18, (i) => i)) out.push(rect(d.between(0, W), d.between(384, 470), d.between(30, 80), 4, C.white, 2, { opacity: 0.5 }));
  out.push(path("M0 500C140 484 300 524 480 504S820 484 1000 508S1200 500 1280 494V540H0Z", C.white), path("M0 516C140 500 300 540 480 520S820 500 1000 524S1200 516 1280 510V800H0Z", C.stone), path("M0 534C140 518 300 558 480 538S820 518 1000 542S1200 534 1280 528V800H0Z", C.sand), path("M0 706C260 686 480 728 760 704S1120 690 1280 712V800H0Z", C.stone, { opacity: 0.55 }));

  // A palm behind the kiosk (its crown is in life2.mjs).
  out.push(ellipse(944, 606, 54, 8, C.wood, { opacity: 0.3 }), at(930, 606, palmTrunk(416, 55, 22)));

  // A parasol and a chair on the left, boards on the right.
  out.push(at(356, 668, [ellipse(24, 4, 92, 13, C.wood, { opacity: 0.3 }), group([rect(-4, -262, 8, 264, C.white, 3), rect(0, -262, 4, 264, C.stone, 2), path("M-128 -196C-124 -262 -62 -290 0 -290S124 -262 128 -196C108 -210 82 -210 64 -194C44 -210 20 -210 0 -194C-20 -210 -44 -210 -64 -194C-82 -210 -108 -210 -128 -196Z", C.honey), path("M0 -290C-34 -270 -60 -238 -64 -194C-44 -210 -20 -210 0 -194C20 -210 44 -210 64 -194C60 -238 34 -270 0 -290Z", C.white), path("M0 -290C62 -290 124 -262 128 -196C108 -210 82 -210 64 -194C60 -238 34 -270 0 -290Z", C.gold), circle(0, -291, 6, C.terra)], { transform: "rotate(-7)" })]));
  out.push(at(398, 690, [ellipse(10, 2, 66, 8, C.wood, { opacity: 0.32 }), line("M-46 0L22 -64M30 0L-34 -58", C.bark, 6), path("M-58 -98L-30 -40H40L34 -28H-40L-72 -92Z", C.blue), path("M-30 -40H40L34 -28H-40Z", C.navy), line("M-30 -62H34", C.wood, 6)]));
  for (const [x, turn, a, b] of [[1000, 7, C.cream, C.terra], [1052, 13, C.gold, C.sage]]) out.push(group([ellipse(8, 2, 40, 7, C.wood, { opacity: 0.35 }), path("M-26 0C-34 -120 -30 -230 0 -300C30 -230 34 -120 26 0Z", a), path("M4 -290C30 -220 34 -120 26 0H8C16 -100 16 -200 4 -290Z", C.ink, { opacity: 0.12 }), path("M-29 -72H29L28 -46H-28ZM-30 -100H30V-88H-30Z", b), line("M0 -292V-104M0 -44V-4", b, 3)], { transform: `translate(${x} 676) rotate(${turn})` }));

  // The kiosk.
  const hut = [ellipse(20, 4, 268, 17, C.wood, { opacity: 0.34 })];
  for (const x of [-196, 184]) hut.push(rect(x, -330, 16, 330, C.wood, 4), rect(x + 9, -330, 7, 330, C.bark, 3));
  // Behind the counter: a shelf with fruit and bottles, two lamps of straw.
  hut.push(rect(-172, -300, 348, 194, C.pine), rect(-172, -300, 348, 40, C.forest), rect(-156, -186, 316, 8, C.wood, 2), rect(-156, -180, 316, 4, C.bark));
  hut.push(...[[-132, C.gold, C.ochre], [-108, C.gold, C.ochre], [-120, C.honey, C.gold]].map(([x, a, b], i) => [circle(x, i === 2 ? -214 : -198, 13, a), path(`M${x + 3} ${(i === 2 ? -214 : -198) - 12.6}A13 13 0 0 1 ${x} ${(i === 2 ? -214 : -198) + 13}C${x + 8} ${(i === 2 ? -214 : -198) + 4} ${x + 9} ${(i === 2 ? -214 : -198) - 6} ${x + 3} ${(i === 2 ? -214 : -198) - 12.6}Z`, b)]));
  // A pineapple, a papaya, bottles.
  hut.push(at(-66, -186, [...[-22, -10, 2, 14, 26].map((a) => group(path("M0 -46C-7 -60 -5 -74 0 -84C5 -74 7 -60 0 -46Z", a % 4 ? C.moss : C.leaf), { transform: `rotate(${a - 2} 0 -44)` })), path("M-18 -24C-18 -42 -10 -50 0 -50S18 -42 18 -24S10 0 0 0S-18 -6 -18 -24Z", C.gold), path("M4 -49.5C13 -47 18 -38 18 -24C18 -6 10 0 0 0C10 -10 12 -34 4 -49.5Z", C.ochre), line("M-15 -36L10 -4M-17 -20L-2 -2M-6 -48L16 -18M15 -36L-10 -4M17 -20L2 -2M6 -48L-16 -18", C.ochre, 2)]));
  hut.push(...[[-24, C.leaf, 40], [-4, C.cream, 46], [16, C.terra, 38], [36, C.honey, 44]].map(([x, tone, h]) => [rect(x, -186 - h, 14, h, tone, 3), rect(x + 4, -196 - h, 6, 12, tone, 2), rect(x + 8, -186 - h, 6, h, C.ink, 3, { opacity: 0.15 })]), at(92, -186, coconut(40, C.terra)), at(134, -186, coconut(40, C.gold)));
  // The counter of painted boards.
  hut.push(rect(-204, -110, 412, 110, C.honey), ...range(9, (i) => rect(-204 + i * 46, -110, 46, 110, [C.honey, C.sage, C.honey, C.blue, C.honey, C.sage, C.honey, C.blue, C.honey][i])), rect(162, -110, 46, 110, C.ink, 0, { opacity: 0.16 }), ...range(9, (i) => rect(-204 + i * 46, -110, 3, 110, C.ink, 0, { opacity: 0.14 })), rect(-216, -124, 436, 18, C.tan, 5), rect(-216, -112, 436, 6, C.wood, 3));
  hut.push(at(-128, -122, coconut(74)), at(-44, -122, coconut(64, C.gold)), at(118, -122, coconut(74, C.blue)), at(44, -122, [path("M-20 -34H20L14 0H-14Z", C.sky), path("M-18 -24H18L14 0H-14Z", C.leaf), circle(16, -36, 9, C.moss), circle(16, -36, 6, C.leaf), line("M-4 -28L-14 -56", C.terra, 3.5), rect(-10, -20, 10, 10, C.white, 2, { opacity: 0.8 })]));
  // The roof of palm leaves, in three rows.
  const thatch = (y, half, h, tone, dark, seed) => { const r = dice(seed); const n = Math.round((half * 2) / 19); return [path(`M${-half * 0.82} ${y - h}H${half * 0.82}L${half} ${y}H${-half}Z`, tone), ...range(n + 1, (i) => { const x = -half + (i * half * 2) / n; return path(`M${x - 11} ${y - 6}L${x + r.between(-5, 5)} ${y + r.between(14, 26)}L${x + 11} ${y - 6}Z`, i % 3 === 1 ? dark : tone); }), ...range(n, (i) => { const k = -1 + (i * 2) / n; return line(`M${k * half * 0.84} ${y - h + 8}L${k * half * 0.98} ${y - 2}`, dark, 2.6, { opacity: 0.7 }); })]; };
  hut.push(thatch(-290, 262, 62, C.tan, C.wood, 3), thatch(-344, 210, 60, C.stone, C.tan, 5), thatch(-396, 156, 58, C.tan, C.wood, 9), path("M-128 -452C-60 -474 60 -474 128 -452L134 -438H-134Z", C.wood), path("M10 -468C60 -468 100 -462 128 -452L134 -438H10Z", C.bark));
  // Stools.
  for (const x of [-150, -20, 104]) hut.push(at(x, 26, [ellipse(6, 1, 30, 5, C.wood, { opacity: 0.35 }), line("M-14 -58L-22 0M14 -58L22 0M-18 -26H18", C.bark, 6), rect(-28, -72, 56, 16, C.terra, 8), rect(4, -72, 24, 16, C.brick, 8)]));
  out.push(at(690, 676, hut));

  // The ball in the sand, two shells, a bucket of ice with coconuts.
  const patch = (x, y, r, turn) => path(`${range(5, (i) => { const a = ((i * 72 + turn) * Math.PI) / 180; return `${i ? "L" : "M"}${(x + Math.cos(a) * r).toFixed(1)} ${(y + Math.sin(a) * r).toFixed(1)}`; }).join("")}Z`, C.ink);
  out.push(at(510, 748, [ellipse(12, 30, 44, 9, C.wood, { opacity: 0.4 }), circle(0, 0, 34, C.white), clipped(circle(0, 0, 34, "#000"), [path("M16 -34C40 -14 40 24 2 36H40V-34Z", C.stone), patch(-3, -2, 12, -90), patch(-33, -10, 11, 0), patch(-19, 30, 11, 60), patch(22, 26, 11, 20), patch(31, -9, 11, 40), patch(-4, -36, 11, 90), line("M-3 -14V-28M-14 -6L-26 -9M-10 9L-16 22M5 8L15 18M9 -6L22 -9", C.ink, 2.6)])]));
  out.push(at(906, 742, [ellipse(8, 2, 66, 10, C.wood, { opacity: 0.36 }), at(-22, -44, coconut(50, C.gold)), at(24, -42, coconut(52, C.terra)), at(2, -34, coconut(48, C.blue)), path("M-58 -52H58L48 0H-48Z", C.steel), path("M18 -52H58L48 0H16C22 -18 24 -36 18 -52Z", C.blue), rect(-62, -58, 124, 10, C.haze, 5), rect(-50, -28, 98, 5, C.haze, 2, { opacity: 0.6 })]));
  for (const [x, y, a] of [[640, 772, -18], [1096, 756, 20], [250, 760, 10]]) out.push(group([path("M0 12C-18 6 -20 -10 -10 -14C-4 -18 4 -18 10 -14C20 -10 18 6 0 12Z", C.white), line("M0 10V-14M0 10L-10 -11M0 10L10 -11", C.tan, 2)], { transform: `translate(${x} ${y}) rotate(${a})` }));
  return out;
}

/** The Amazon in the early morning: the river between the trees, great round leaves on the water, a toucan. */
function amazon() {
  const out = [rect(0, 0, W, H, C.butter), path("M0 116C220 84 440 146 660 116S1080 80 1280 122V0H0Z", C.blush), circle(604, 218, 78, C.white)];
  // Woods, one behind the other, paler the further they are.
  const wood = (y, tone, seed, size) => { const r = dice(seed); const tops = []; for (let x = -40; x < W + 60; x += size * r.between(0.7, 1.1)) tops.push(ellipse(x, y + r.between(-size * 0.2, size * 0.24), size * r.between(0.62, 0.86), size * r.between(0.44, 0.66), tone)); return [tops, rect(0, y, W, 400, tone)]; };
  out.push(wood(292, C.mist, 3, 70), path("M0 316C220 300 440 334 660 316S1080 300 1280 320V350H0Z", C.white, { opacity: 0.55 }), wood(346, C.leaf, 8, 84), path("M0 376C220 360 440 394 660 376S1080 360 1280 380V402H0Z", C.white, { opacity: 0.35 }), wood(402, C.moss, 14, 96));
  // Palms that stand out of the wood.
  for (const [x, y, h, r] of [[410, 420, 150, 62], [842, 414, 130, 56], [930, 430, 176, 66], [210, 430, 170, 66], [1130, 430, 160, 62]]) out.push(at(x, y, [palmTrunk(h, 8, 10), at(8, -h, palmCrown(r, [C.moss, C.sage, C.pine]))]));
  out.push(wood(452, C.sage, 22, 104));
  // The river comes round the bend; morning light on it.
  out.push(path("M604 456C560 468 520 476 560 494C640 520 820 522 800 556C776 590 420 596 180 640C40 668 0 690 0 690V800H1280V654C1180 620 1040 590 990 562C940 530 900 516 820 502C740 490 690 474 700 456Z", C.haze), path("M604 456C584 466 580 474 610 486C680 508 880 520 850 556C820 594 520 612 330 660C220 690 170 740 160 800H700C700 730 860 660 930 610C980 570 920 530 830 508C760 492 690 474 700 456Z", C.sky), path("M620 460C620 470 640 478 672 486C660 474 664 466 672 458Z", C.white));
  const d = dice(17);
  for (const [x, y] of [[596, 592], [840, 560], [812, 604], [690, 668], [560, 700], [800, 690], [700, 726], [480, 770], [760, 786], [880, 650]]) out.push(rect(x, y, d.between(30, 74), 4, C.white, 2, { opacity: 0.7 }));
  // The banks in front, with ferns.
  out.push(path("M0 560C90 548 190 580 232 632C262 676 200 740 140 800H0Z", C.pine), path("M1280 560C1190 560 1110 596 1092 650C1080 706 1130 760 1160 800H1280Z", C.pine));
  const fern = (x, y, s, turn = 0) => group(range(7, (i) => group(path("M0 0C10 -34 10 -78 0 -112C-10 -78 -10 -34 0 0Z", i % 2 ? C.sage : C.moss), { transform: `rotate(${(i - 3) * 23})` })), { transform: `translate(${x} ${y}) rotate(${turn}) scale(${s})` });
  out.push(fern(120, 640, 1.1, 14), fern(230, 720, 0.9, 10), fern(1170, 640, 1.1, -12), fern(1100, 730, 0.9, -10), fern(40, 760, 1.3), fern(1250, 780, 1.3));

  // Great leaves with a rim, flat on the water, and two flowers.
  const pad = (x, y, r) => at(x, y, [ellipse(r * 0.05, r * 0.13, r * 1.03, r * 0.33, C.steel, { opacity: 0.7 }), path(`M${-r} ${-r * 0.06}C${-r} ${r * 0.42} ${r} ${r * 0.42} ${r} ${-r * 0.06}Z`, C.terra, { opacity: 0.85 }), path(`M${-r} ${-r * 0.06}C${-r} ${r * 0.34} ${r} ${r * 0.34} ${r} ${-r * 0.06}Z`, C.pine), ellipse(0, -r * 0.06, r, r * 0.31, C.sage), ellipse(0, -r * 0.04, r * 0.92, r * 0.26, C.moss), ...range(12, (i) => { const a = (i * Math.PI) / 6 + 0.2; return line(`M0 ${-r * 0.02}L${(Math.cos(a) * r * 0.86).toFixed(1)} ${(-r * 0.04 + Math.sin(a) * r * 0.24).toFixed(1)}`, C.sage, 2.4); })]);
  const flower = (x, y, s) => group([...[-62, -38, 38, 62].map((a) => group(path("M0 0C-13 -16 -13 -40 0 -54C13 -40 13 -16 0 0Z", C.blush), { transform: `rotate(${a})` })), ...[-24, 24, 0].map((a) => group(path("M0 0C-13 -16 -13 -42 0 -58C13 -42 13 -16 0 0Z", a ? C.white : C.coral), { transform: `rotate(${a})` })), ellipse(0, -5, 12, 7, C.gold)], { transform: `translate(${x} ${y}) scale(${s})` });
  out.push(pad(520, 640, 78), pad(742, 616, 56), pad(400, 716, 102), pad(612, 742, 122), pad(860, 768, 98), pad(956, 688, 60), flower(696, 688, 0.94), flower(470, 652, 0.7));

  // The branch and the toucan on it.
  out.push(path("M1290 372C1180 372 1060 402 960 398C900 396 850 412 812 404C850 396 890 380 950 380C1050 382 1160 340 1290 338Z", C.bark), path("M1290 352C1160 352 1060 392 950 388C1060 398 1180 372 1290 372Z", C.ink, { opacity: 0.35 }));
  const broad = (x, y, l, turn, tone, dark) => group([path(`M0 0C${l * 0.16} ${-l * 0.42} ${l * 0.72} ${-l * 0.4} ${l} 0C${l * 0.72} ${l * 0.4} ${l * 0.16} ${l * 0.42} 0 0Z`, tone), path(`M0 0C${l * 0.16} ${l * 0.42} ${l * 0.72} ${l * 0.4} ${l} 0Z`, dark), line(`M0 0H${l * 0.94}`, C.leaf, 2.5)], { transform: `translate(${x} ${y}) rotate(${turn})` });
  out.push(broad(1090, 372, 120, -70, C.sage, C.pine), broad(1130, 366, 130, 58, C.pine, C.forest), broad(1180, 356, 130, -36, C.moss, C.sage), broad(1040, 390, 92, 74, C.sage, C.pine), broad(848, 402, 74, 118, C.sage, C.pine), broad(1230, 350, 120, 40, C.sage, C.pine));
  out.push(at(944, 386, [
    // Tail, body, wing, bib, legs. Its head is in life2.mjs.
    path("M30 -30L70 74L40 84L8 -14Z", C.ink), path("M40 40L70 74L40 84L26 42Z", C.deep), path("M20 6L34 30L12 32L2 8Z", C.terra),
    path("M-50 -118C-58 -72 -40 -18 4 2C36 12 50 -14 46 -52C42 -92 16 -132 -14 -146Z", C.ink), path("M-4 -96C30 -90 50 -58 44 -8C40 6 24 8 10 2C-10 -24 -16 -62 -4 -96Z", C.deep), path("M-52 -128C-56 -92 -46 -66 -24 -64C-6 -66 2 -88 0 -116Z", C.white), path("M-50 -80C-46 -70 -36 -63 -24 -62C-14 -63 -6 -68 -2 -78C-10 -72 -16 -70 -24 -70C-34 -70 -44 -73 -50 -80Z", C.terra),
    line("M-14 0V12M4 4V12M-22 12H-6M-2 12H12", C.steel, 5),
  ]));
  return out;
}

/** A June festival at night: flags across the square, a fire of logs, sweet corn. */
function festival() {
  const out = [rect(0, 0, W, H, C.deep), path("M0 300C220 268 440 332 660 300S1080 264 1280 306V800H0Z", C.navy)];
  const s = dice(44);
  for (const _ of range(46, (i) => i)) out.push(circle(s.between(0, W), s.between(20, 330), s.between(1.4, 3.2), C.butter, { opacity: s.between(0.5, 1).toFixed(2) }));
  out.push(circle(900, 132, 40, C.butter), circle(884, 122, 36, C.deep));
  // Hills, the village: a little church and houses with light in them.
  out.push(path("M0 470C160 400 330 430 470 452S760 392 940 430S1180 440 1280 412V620H0Z", C.pine), path("M0 520C200 480 420 512 640 500S1060 480 1280 508V640H0Z", C.forest));
  const cottage = (x, y, w, h, wall, dark, door) => [rect(x, y - h, w, h, wall), rect(x + w * 0.74, y - h, w * 0.26, h, dark), path(`M${x - 10} ${y - h + 2}L${x + w * 0.14} ${y - h - 42}H${x + w * 0.86}L${x + w + 10} ${y - h + 2}Z`, C.brick), path(`M${x + w * 0.7} ${y - h - 42}H${x + w * 0.86}L${x + w + 10} ${y - h + 2}H${x + w * 0.8}Z`, C.wine), rect(x + w * 0.12, y - 58, 30, 58, door), rect(x + w * 0.48, y - 62, 32, 32, C.butter), rect(x + w * 0.48 + 14.5, y - 62, 3, 32, door), rect(x + w * 0.48, y - 48, 32, 3, door)];
  out.push(cottage(140, 560, 128, 84, C.blue, C.navy, C.gold), cottage(282, 566, 120, 80, C.coral, C.terra, C.navy), cottage(908, 566, 124, 82, C.sage, C.pine, C.terra), cottage(1050, 560, 130, 88, C.honey, C.gold, C.navy));
  out.push(at(668, 562, [rect(-62, -140, 124, 140, C.cream), rect(24, -140, 38, 140, C.stone), path("M-74 -138L0 -206L74 -138Z", C.brick), path("M0 -206L74 -138H30Z", C.wine), rect(-20, -254, 40, 70, C.cream), rect(6, -254, 14, 70, C.stone), path("M-27 -252L0 -292L27 -252Z", C.brick), path("M0 -292L27 -252H10Z", C.wine), rect(-1.6, -316, 3.2, 26, C.gold), rect(-7, -310, 14, 3.2, C.gold), path("M-8 -200V-226A8 8 0 0 1 8 -226V-200Z", C.navy), circle(0, -112, 13, C.butter), path("M-20 0V-50A20 20 0 0 1 20 -50V0Z", C.wood), rect(-1, -70, 2, 70, C.bark), rect(-48, -78, 17, 32, C.butter, 8), rect(31, -78, 17, 32, C.butter, 8)]));
  // The square of beaten earth, warm near the fire.
  out.push(path("M0 556C220 540 460 572 700 556S1080 540 1280 562V800H0Z", C.wood), ellipse(668, 706, 430, 96, C.tan), ellipse(668, 710, 280, 62, C.honey, { opacity: 0.6 }));

  // Two poles with ribbons round them; the strings of flags are in life2.mjs.
  for (const x of [318, 1022]) out.push(ellipse(x + 6, 700, 30, 7, C.bark, { opacity: 0.6 }), rect(x - 7, 96, 14, 604, C.cream, 4), clipped(rect(x - 7, 96, 14, 604, "#000", 4), [...range(16, (i) => poly([[x - 9, 116 + i * 38], [x + 9, 104 + i * 38], [x + 9, 120 + i * 38], [x - 9, 132 + i * 38]], C.terra)), rect(x + 2, 96, 6, 604, C.ink, 0, { opacity: 0.16 })]), circle(x, 90, 11, C.gold));

  // The logs of the fire, laid crosswise. The flames are in life2.mjs.
  const log = (x, y, w) => [rect(x - w / 2, y - 24, w, 24, C.wood, 12), rect(x - w / 2, y - 10, w, 10, C.bark, 5), circle(x - w / 2 + 12, y - 12, 12, C.sand), circle(x - w / 2 + 12, y - 12, 6.5, C.tan), circle(x + w / 2 - 12, y - 12, 12, C.stone), circle(x + w / 2 - 12, y - 12, 6.5, C.wood)];
  const end = (x, y) => [circle(x, y - 12, 13, C.sand), circle(x, y - 12, 7.5, C.tan), circle(x, y - 12, 3, C.wood)];
  out.push(ellipse(668, 744, 170, 18, C.bark, { opacity: 0.55 }), log(668, 742, 270), end(578, 720), end(758, 720), log(668, 698, 232), end(592, 676), end(744, 676), log(668, 654, 196));

  // A stall with corn and popcorn on the left, a table with a cake and a hat on the right.
  const corn = (x, y, turn = 0, k = 1) => group([path("M-12 0C-20 -18 -16 -34 -6 -44C-10 -24 -4 -12 0 0ZM12 0C20 -18 16 -34 6 -44C10 -24 4 -12 0 0Z", C.moss), path("M-10 -12C-12 -44 -8 -64 0 -70C8 -64 12 -44 10 -12C6 -4 -6 -4 -10 -12Z", C.honey), path("M2 -69C9 -62 12 -44 10 -12C8 -7 4 -5 0 -5C5 -24 6 -48 2 -69Z", C.gold), line("M-6 -20V-56M0 -14V-62M6 -20V-56", C.ochre, 1.8, { "stroke-dasharray": "3 4" }), path("M-13 2C-22 -12 -20 -26 -14 -34C-14 -18 -6 -8 0 2ZM13 2C22 -12 20 -26 14 -34C14 -18 6 -8 0 2Z", C.sage)], { transform: `translate(${x} ${y}) rotate(${turn}) scale(${k})` });
  out.push(at(416, 744, [ellipse(6, 2, 96, 12, C.bark, { opacity: 0.55 }), rect(-88, -210, 9, 210, C.tan), rect(79, -210, 9, 210, C.wood), rect(-88, -92, 176, 92, C.terra), rect(52, -92, 36, 92, C.brick), ...range(4, (i) => [path(`M${-88 + i * 44} -92L${-66 + i * 44} -56L${-44 + i * 44} -92Z`, [C.gold, C.cream, C.leaf, C.gold][i])]), rect(-96, -104, 192, 14, C.cream, 4), rect(-96, -95, 192, 5, C.stone, 2), corn(-62, -104, -6), corn(-34, -104, 5), path("M-6 -140H34L28 -104H0Z", C.white), ...range(4, (i) => rect(-3 + i * 9.5, -139, 4.6, 35, C.terra)), ...[[-2, -146], [9, -152], [20, -150], [30, -145], [14, -142], [4, -140], [25, -140]].map(([x, y]) => [circle(x, y, 8, C.white), circle(x + 2, y + 2, 4, C.butter)]), corn(62, -104, 4), path("M-104 -206L-86 -250H86L104 -206Z", C.gold), ...range(3, (i) => path(`M${-68 + i * 69.3} -206L${-57 + i * 57.3} -250H${-28.7 + i * 57.3}L${-34 + i * 69.3} -206Z`, C.cream)), ...range(6, (i) => path(`M${-104 + i * 34.7} -207H${-69.3 + i * 34.7}V-194A17.3 14 0 0 1 ${-104 + i * 34.7} -194Z`, i % 2 ? C.stone : C.ochre))]));
  out.push(at(916, 748, [ellipse(6, 2, 88, 11, C.bark, { opacity: 0.55 }), rect(-78, -78, 156, 78, C.cream), clipped(rect(-78, -78, 156, 78, "#000"), [...range(9, (i) => rect(-78 + i * 34, -78, 17, 78, C.terra, 0, { opacity: 0.75 })), ...range(3, (j) => rect(-78, -78 + j * 34, 156, 17, C.terra, 0, { opacity: 0.45 }))]), rect(44, -78, 34, 78, C.ink, 0, { opacity: 0.14 }), rect(-84, -86, 168, 10, C.white, 3), path("M-66 -90H-2V-120C-2 -128 -66 -128 -66 -120Z", C.gold), path("M-22 -90H-2V-120C-2 -124 -12 -126 -22 -126.5Z", C.ochre), path("M-68 -112C-66 -130 -2 -130 0 -112C-8 -104 -14 -114 -22 -106S-38 -114 -46 -106S-62 -106 -68 -112Z", C.cream), ellipse(40, -90, 42, 8, C.honey), path("M16 -92C16 -130 26 -138 40 -138S64 -130 64 -92Z", C.honey), path("M46 -137.5C60 -134 64 -124 64 -92H50C56 -108 54 -128 46 -137.5Z", C.gold), rect(16, -102, 48, 9, C.terra), rect(50, -102, 14, 9, C.brick)]));
  return out;
}

export const BRAZILIAN = { rio, salvador, quiosque: kiosk, amazonia: amazon, junina: festival };

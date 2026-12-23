// The other eight scenes of the deck covers: the sea, the mountains, the country, and the town in the evening.
// Same rules as scenes.mjs: 1280 × 800, composed around x = 668. What moves is not here but in life.mjs.
import { C, at, circle, clipped, dice, ellipse, group, line, path, poly, range, rect } from "./kit.mjs";
import { croissant } from "./things.mjs";

const W = 1280;
const H = 800;
const MID = 668;

/** A cloud with a flat foot, `w` wide, standing on (0, 0). */
export const cloud = (w, fill = C.white) =>
  group(path("M-82 0C-100 0 -104 -24 -86 -29C-88 -48 -64 -58 -50 -47C-44 -74 -4 -80 10 -57C24 -70 50 -62 52 -42C70 -48 86 -36 82 -22C98 -20 98 0 82 0Z", fill), { transform: `scale(${w / 190})` });

/** One house of the quay. Everything is measured from its foot (`y`). */
function house({ x, w, h, wall, roof = C.navy, slope = C.deep, shut, floors = 4, cols = 2, awning, gable = false, y = 470 }) {
  const top = y - h;
  const rh = gable ? w * 0.52 : 46;
  const out = [];
  if (gable) {
    out.push(path(`M${x} ${top + 1}L${x + w / 2} ${top - rh}L${x + w} ${top + 1}Z`, wall), line(`M${x - 5} ${top + 4}L${x + w / 2} ${top - rh - 3}L${x + w + 5} ${top + 4}`, roof, 8));
    out.push(rect(x + w / 2 - 10, top - rh * 0.5, 20, 25, C.white), rect(x + w / 2 - 7, top - rh * 0.5 + 3, 14, 19, C.navy), rect(x + w / 2 - 1, top - rh * 0.5 + 3, 2, 19, C.white));
  } else {
    out.push(rect(x + w * 0.7, top - rh - 20, 17, 34, C.tan), rect(x + w * 0.7 - 2, top - rh - 22, 21, 6, C.brick));
    out.push(path(`M${x - 4} ${top}L${x + 9} ${top - rh}H${x + w - 9}L${x + w + 4} ${top}Z`, roof), path(`M${x + w * 0.62} ${top - rh}H${x + w - 9}L${x + w + 4} ${top}H${x + w * 0.72}Z`, slope));
    const cx = x + w * 0.4;
    out.push(rect(cx - 13, top - rh + 13, 26, rh - 13, C.white), rect(cx - 9, top - rh + 18, 18, rh - 20, C.navy), rect(cx - 1, top - rh + 18, 2, rh - 20, C.white), path(`M${cx - 17} ${top - rh + 14}L${cx} ${top - rh + 2}L${cx + 17} ${top - rh + 14}Z`, C.white));
  }
  out.push(rect(x, top, w, h, wall));
  const shop = 66;
  const fh = (h - shop - 8) / floors;
  const ww = Math.min(21, (w / cols) * 0.4);
  for (const f of range(floors, (i) => i))
    for (const c of range(cols, (i) => i)) {
      const cx = x + (w * (c + 0.5)) / cols;
      const wy = top + 13 + f * fh;
      const wh = fh * 0.66;
      if (shut) out.push(rect(cx - ww / 2 - 11, wy - 1, 9, wh + 2, shut), rect(cx + ww / 2 + 2, wy - 1, 9, wh + 2, shut));
      out.push(rect(cx - ww / 2 - 2.5, wy - 2.5, ww + 5, wh + 6, C.white), rect(cx - ww / 2, wy, ww, wh, C.navy), poly([[cx - ww / 2, wy], [cx + ww * 0.2, wy], [cx - ww / 2, wy + wh * 0.62]], C.blue), rect(cx - 1.2, wy, 2.4, wh, C.white), rect(cx - ww / 2, wy + wh * 0.42, ww, 2.4, C.white));
    }
  if (!gable) out.push(rect(x - 3, top - 4, w + 6, 8, C.white));
  out.push(rect(x + w - 8, top + 4, 8, h - 4, C.ink, 0, { opacity: 0.12 }));
  // The ground floor: a dark shop with a table's width of light, under its awning.
  out.push(rect(x + 6, y - 54, w - 12, 54, C.night), rect(x + 12, y - 34, (w - 32) * 0.55, 26, C.honey), rect(x + 12 + (w - 32) * 0.62, y - 36, (w - 32) * 0.38, 36, C.pine));
  const n = Math.max(5, Math.round(w / 15) | 1);
  const step = (w + 6) / n;
  range(n, (i) => out.push(poly([[x + (w / n) * i, y - 66], [x + (w / n) * (i + 1) + 0.4, y - 66], [x - 3 + step * (i + 1) + 0.4, y - 42], [x - 3 + step * i, y - 42]], i % 2 ? C.white : awning), path(`M${x - 3 + step * i} ${y - 42.5}h${step + 0.3}v5a${step / 2} 5 0 0 1 ${-step - 0.3} 0Z`, i % 2 ? C.stone : awning === C.terra ? C.brick : awning === C.gold ? C.ochre : awning === C.sage ? C.pine : C.deep)));
  return out;
}

const QUAY = [
  { x: -44, w: 112, h: 262, wall: C.sand, shut: C.sage, awning: C.terra },
  { x: 68, w: 92, h: 306, wall: C.haze, awning: C.gold },
  { x: 160, w: 110, h: 270, wall: C.blush, shut: C.steel, awning: C.navy, cols: 2 },
  { x: 270, w: 88, h: 316, wall: C.cream, roof: C.brick, awning: C.sage, floors: 5, gable: true },
  { x: 358, w: 104, h: 282, wall: C.coral, awning: C.navy, cols: 2, shut: C.cream },
  { x: 462, w: 84, h: 322, wall: C.steel, roof: C.navy, awning: C.gold, floors: 5 },
  { x: 546, w: 112, h: 272, wall: C.butter, roof: C.brick, slope: C.wine, shut: C.blue, awning: C.terra, cols: 2 },
  { x: 658, w: 90, h: 318, wall: C.white, awning: C.navy, floors: 5, roof: C.blue, slope: C.navy },
  { x: 748, w: 104, h: 262, wall: C.leaf, shut: C.pine, awning: C.gold, roof: C.brick, gable: true, floors: 4 },
  { x: 852, w: 92, h: 310, wall: C.blush, awning: C.sage, floors: 5, roof: C.navy },
  { x: 944, w: 110, h: 274, wall: C.haze, shut: C.white, awning: C.terra },
  { x: 1054, w: 90, h: 316, wall: C.sand, roof: C.brick, awning: C.navy, floors: 5, gable: true },
  { x: 1144, w: 104, h: 276, wall: C.coral, shut: C.cream, awning: C.gold },
  { x: 1248, w: 96, h: 300, wall: C.cream, awning: C.sage },
];

/** Le Vieux Port: tall narrow houses round the basin. The boats are in life.mjs: they rock. */
function harbour() {
  const out = [rect(0, 0, W, H, C.sky), at(424, 98, cloud(200)), at(846, 78, cloud(150)), at(120, 120, cloud(170)), at(1160, 104, cloud(160))];
  out.push(QUAY.map(house));

  // The quay and the water under it.
  out.push(rect(0, 470, W, 62, C.stone), rect(0, 470, W, 12, C.cream));
  for (const [y, shift] of [[486, 20], [509, 74]]) {
    out.push(rect(0, y + 20, W, 3, C.tan, 0, { opacity: 0.7 }));
    for (const x of range(13, (i) => shift + i * 108)) out.push(rect(x, y, 3, 21, C.tan, 0, { opacity: 0.7 }));
  }
  out.push(rect(0, 526, W, 10, C.pine));
  for (const x of [210, 470, 806, 1078]) out.push(line(`M${x} 476V528M${x + 20} 476V528M${x} 488H${x + 20}M${x} 501H${x + 20}M${x} 514H${x + 20}`, C.bark, 4));

  // The basin: the houses upside down, as bars that part from each other towards us.
  const water = [rect(0, 534, W, 266, C.steel)];
  const d = dice(14);
  for (const { x, w, h, wall } of QUAY) {
    let y = 534;
    for (let i = 0; y < 534 + h * 0.74; i++) {
      const tall = 13 - i * 0.55;
      const slip = i < 3 ? 0 : d.between(-7, 7);
      const less = i < 3 ? 0 : d.between(0, w * 0.05 * (i - 2));
      water.push(rect(x + less / 2 + slip, y, w - less + (i < 3 ? 0.5 : 0), tall, wall, i < 3 ? 0 : 3, { opacity: 0.62 }));
      y += tall + (i < 2 ? 0 : (i - 1) * 1.7);
    }
  }
  water.push(rect(0, 534, W, 13, C.navy, 0, { opacity: 0.4 }));
  for (let y = 604; y < 792; y += 23) {
    const depth = (y - 534) / 266;
    for (let i = 0; i < 6; i++) water.push(rect(d.between(-60, W), y + d.between(-7, 7), d.between(40, 110) * (0.5 + depth), 3 + depth * 2.4, d.next() < 0.6 ? C.blue : C.haze, 3));
  }
  // The shade of the boats.
  for (const [x, y, w] of [[448, 582, 150], [934, 616, 200], [690, 668, 230]]) for (const i of range(4, (k) => k)) water.push(rect(x - (w / 2) * (1 - i * 0.17) + (i % 2) * 9, y - 1 + i * 11, w * (1 - i * 0.17), 7 - i, C.navy, i ? 3.5 : 0, { opacity: 0.5 - i * 0.07 }));
  out.push(water);
  return out;
}

/** A fir with snow on its branches; its foot stands on (0, 0). */
export const fir = (h, { tone = C.pine, shade = C.forest, snow = C.white } = {}) => {
  const s = h / 100;
  const tier = (y, w, t) => [path(`M0 ${y - t}L${w} ${y}C${w * 0.6} ${y + 5} ${w * 0.3} ${y - 1} 0 ${y + 4}C${-w * 0.3} ${y - 1} ${-w * 0.6} ${y + 5} ${-w} ${y}Z`, tone), path(`M0 ${y - t}L${w} ${y}C${w * 0.6} ${y + 5} ${w * 0.3} ${y - 1} 0 ${y + 4}Z`, shade), path(`M0 ${y - t}L${-w} ${y}C${-w * 0.7} ${y - 6} ${-w * 0.55} ${y - 3} ${-w * 0.4} ${y - 9}C${-w * 0.25} ${y - 5} ${-w * 0.1} ${y - 11} 0 ${y - t * 0.62}Z`, snow)];
  return group([rect(-3, -12, 6, 12, C.bark), tier(-8, 30, 38), tier(-32, 24, 34), tier(-56, 17, 32)], { transform: `scale(${s})` });
};

/** Chalet des Alpes: wood and stone under the snow, the peaks behind. The cable car, the smoke and the snow are in life.mjs. */
function chalet() {
  const out = [rect(0, 0, W, H, C.steel)];
  // Far peaks.
  out.push(poly([[-20, 420], [70, 250], [130, 312], [236, 168], [330, 300], [392, 246], [520, 420]], C.haze), poly([[236, 168], [330, 300], [360, 420], [250, 420], [262, 300], [222, 250]], C.steel, { opacity: 0.55 }));
  out.push(poly([[860, 420], [980, 240], [1034, 296], [1120, 190], [1200, 300], [1300, 220], [1300, 420]], C.haze), poly([[1120, 190], [1200, 300], [1240, 420], [1120, 420], [1138, 310], [1104, 270]], C.steel, { opacity: 0.55 }));
  // The big one: white where the sun comes from, blue behind.
  out.push(poly([[300, 480], [430, 300], [486, 338], [610, 128], [664, 66], [724, 150], [770, 128], [872, 288], [926, 262], [1060, 480]], C.white));
  out.push(poly([[664, 66], [724, 150], [770, 128], [872, 288], [926, 262], [1060, 480], [760, 480], [796, 372], [742, 330], [766, 254], [700, 236], [716, 168], [676, 142]], C.haze));
  out.push(poly([[770, 128], [872, 288], [900, 400], [838, 330], [828, 262], [786, 214]], C.steel), poly([[926, 262], [1060, 480], [962, 480], [930, 372], [942, 320]], C.steel));
  out.push(poly([[486, 338], [520, 282], [536, 350], [508, 402], [540, 480], [452, 480], [470, 400]], C.haze), poly([[610, 128], [628, 206], [596, 262], [618, 330], [570, 296], [580, 214]], C.haze));
  out.push(poly([[300, 480], [382, 366], [436, 402], [470, 372], [520, 420], [566, 384], [640, 440], [700, 400], [760, 480]], C.sky));
  for (const p of [[[556, 356], [586, 338], [580, 382]], [[640, 300], [668, 276], [676, 330], [650, 346]], [[716, 380], [734, 360], [744, 410]]]) out.push(poly(p, C.steel));
  // The cable on its pylon, down into the wood.
  out.push(line("M-10 446L1120 118L1290 60", C.navy, 3.5), line("M1120 118L1106 204M1120 118L1136 204M1111 176H1130M1114 148H1126", C.navy, 5.5), rect(1100, 110, 42, 9, C.navy, 3));
  // The wood below the peaks.
  const d = dice(5);
  out.push(path("M0 470C140 420 260 440 400 452S720 430 900 446S1180 420 1280 452V640H0Z", C.haze));
  for (let i = 0; i < 46; i++) out.push(at(-10 + i * 29 + d.between(-8, 8), 498 + d.between(-10, 12), fir(d.between(62, 98), { tone: C.sage, shade: C.pine, snow: C.sky })));
  out.push(path("M0 516C200 470 330 500 470 520S820 540 980 508S1200 486 1280 506V800H0Z", C.white));
  for (const [x, y, h] of [[344, 580, 170], [408, 566, 128], [300, 596, 210], [952, 566, 150], [1012, 584, 206], [1078, 570, 160], [210, 590, 180], [130, 604, 220], [40, 590, 190], [1150, 590, 214], [1230, 580, 180]]) out.push(ellipse(x + h * 0.14, y, h * 0.34, 7, C.haze), at(x, y, fir(h)));

  // The chalet.
  const wood = (x, y, w, h) => [rect(x, y, w, h, C.wood), range(Math.floor(h / 17), (i) => rect(x, y + 14 + i * 17, w, 3, C.bark, 0, { opacity: 0.5 }))];
  out.push(ellipse(700, 706, 250, 16, C.haze));
  // Chimney.
  out.push(rect(762, 330, 46, 90, C.stone), rect(790, 330, 18, 90, C.tan), rect(756, 324, 58, 12, C.tan), path("M754 326C752 312 768 306 785 306S818 312 816 326Z", C.white));
  out.push(clipped(path("M486 486L672 356L858 486V600H486Z", "#000"), wood(480, 350, 390, 260)), path("M672 356L858 486V600H800V452Z", C.bark, { opacity: 0.35 }));
  // Stone foot.
  out.push(rect(506, 600, 332, 102, C.stone), rect(780, 600, 58, 102, C.tan, 0, { opacity: 0.6 }));
  const s = dice(9);
  for (const y of [606, 630, 654, 678]) for (let x = 512; x < 826; ) { const w = Math.min(s.between(26, 50), 832 - x); out.push(rect(x, y, w - 5, 19, s.pick([C.sand, C.cream, C.tan, C.stone]), 6)); x += w; }
  out.push(rect(780, 600, 58, 102, C.bark, 0, { opacity: 0.16 }));
  // Door and cellar window.
  out.push(rect(560, 620, 62, 82, C.bark, 4), rect(567, 627, 48, 75, C.terra, 2), rect(589, 627, 4, 75, C.brick), rect(572, 634, 14, 20, C.butter, 2), rect(596, 634, 14, 20, C.butter, 2), circle(607, 668, 3.5, C.gold));
  out.push(rect(690, 628, 74, 48, C.bark, 4), rect(696, 634, 62, 36, C.butter), rect(725, 634, 4, 36, C.bark), rect(696, 650, 62, 4, C.bark));
  // Windows with shutters: a heart cut in each.
  const heart = (x, y) => path(`M${x} ${y + 7}C${x - 9} ${y} ${x - 5} ${y - 6} ${x} ${y - 2}C${x + 5} ${y - 6} ${x + 9} ${y} ${x} ${y + 7}Z`, C.butter);
  const pane = (x, y, w, h, shut = 30) => [rect(x - shut - 4, y - 2, shut, h + 4, C.terra, 2), rect(x + w + 4, y - 2, shut, h + 4, C.brick, 2), heart(x - shut / 2 - 4, y + h / 2), heart(x + w + 4 + shut / 2, y + h / 2), rect(x - 4, y - 4, w + 8, h + 8, C.cream), rect(x, y, w, h, C.butter), poly([[x, y], [x + w * 0.6, y], [x, y + h * 0.7]], C.white, { opacity: 0.55 }), rect(x + w / 2 - 2, y, 4, h, C.cream), rect(x, y + h * 0.45, w, 4, C.cream)];
  out.push(pane(652, 414, 40, 44, 22), pane(556, 506, 52, 54), pane(736, 506, 52, 54));
  // Balcony: turned posts and snow on the rail.
  out.push(rect(492, 588, 360, 14, C.bark), rect(492, 598, 360, 5, C.ink, 0, { opacity: 0.35 }));
  for (const x of range(24, (i) => 497 + i * 15.2)) out.push(rect(x, 562, 8, 28, C.tan, 3), rect(x + 5, 562, 3, 28, C.wood, 1.5));
  out.push(rect(488, 556, 368, 8, C.tan, 3), path("M486 558C486 548 500 550 520 549S600 545 672 548S800 545 838 549S858 550 858 558Z", C.white));
  // Roof: a broad eave and half a metre of snow.
  out.push(path("M672 340L446 496L458 514L672 366L886 514L898 496Z", C.bark), path("M672 340L898 496L886 514L672 366Z", C.ink, { opacity: 0.35 }));
  out.push(path("M672 316C660 316 652 322 640 331L444 470C432 480 436 498 450 496C466 494 474 480 488 472L672 348L856 472C870 480 878 494 894 496C908 498 912 480 900 470L704 331C692 322 684 316 672 316Z", C.white), path("M672 316C684 316 692 322 704 331L900 470C912 480 908 498 894 496C878 494 870 480 856 472L672 348Z", C.sky));
  // Skis against the wall, a sledge, a path to the door.
  out.push(group([rect(-5, -118, 9, 118, C.gold, 4.5), rect(8, -114, 9, 114, C.gold, 4.5), rect(-5, -62, 9, 14, C.brick), rect(8, -58, 9, 14, C.brick)], { transform: "translate(646 704) rotate(6)" }));
  out.push(path("M0 726C120 700 250 704 372 740C250 730 120 742 0 770Z", C.sky), path("M1280 716C1120 700 960 712 846 752C980 734 1130 736 1280 764Z", C.sky), path("M0 800C160 764 330 772 470 800Z", C.sky));
  out.push(path("M566 702H616C612 720 640 732 668 748S716 780 716 800H584C590 780 604 768 590 752S562 724 566 702Z", C.sky));
  for (const x of [330, 392, 454]) out.push(rect(x, 696 + (x - 330) * 0.16, 11, 46, C.wood, 2), rect(x + 6, 696 + (x - 330) * 0.16, 5, 46, C.bark, 2), path(`M${x - 4} ${698 + (x - 330) * 0.16}C${x - 5} ${688 + (x - 330) * 0.16} ${x + 16} ${688 + (x - 330) * 0.16} ${x + 15} ${698 + (x - 330) * 0.16}Z`, C.white));
  out.push(line("M322 716L474 740", C.wood, 7), line("M322 711L474 735", C.white, 4));
  return out;
}

const DARKER = { [C.terra]: C.brick, [C.white]: C.stone, [C.cream]: C.stone, [C.blue]: C.navy, [C.gold]: C.ochre, [C.sage]: C.pine, [C.coral]: C.terra, [C.honey]: C.gold };

/** A parasol from above, its shade on the sand beside it. The slices that look away from the sun are darker. */
function parasol(x, y, r, a, b, turn = 0, n = 10) {
  const p = (deg, k) => [Math.cos((deg * Math.PI) / 180) * r * k, Math.sin((deg * Math.PI) / 180) * r * k].map((v) => v.toFixed(1)).join(" ");
  const slice = 360 / n;
  const rim = range(n, (i) => `${i ? "" : `M${p(turn, 1)}`}Q${p(turn + (i + 0.5) * slice, 0.95)} ${p(turn + (i + 1) * slice, 1)}`).join("") + "Z";
  return [
    at(x + r * 0.3, y + r * 0.36, path(rim, C.wood, { opacity: 0.32 })),
    at(x, y, [
      range(n, (i) => {
        const mid = turn + (i + 0.5) * slice;
        const tone = i % 2 ? b : a;
        return path(`M0 0L${p(turn + i * slice, 1)}Q${p(mid, 0.95)} ${p(turn + (i + 1) * slice, 1)}Z`, Math.cos(((mid - 45) * Math.PI) / 180) > 0.18 ? DARKER[tone] : tone);
      }),
      circle(1.5, 2, r * 0.075, C.wood), circle(0, 0, r * 0.065, C.white),
    ]),
  ];
}

/** A towel, `w` × `h`, its stripes across; (x, y) is its middle. */
const towel = (x, y, turn, w, h, ground, stripe, on = "") =>
  group(
    [
      rect(-w / 2 + 6, -h / 2 + 8, w, h, C.wood, 4, { opacity: 0.32 }),
      range(9, (i) => rect(-w / 2 + 3 + (i * (w - 9)) / 8, -h / 2 - 7, 3, h + 14, ground, 1.5)),
      rect(-w / 2, -h / 2, w, h, ground, 4),
      [-0.42, -0.35, -0.24, 0.18, 0.29, 0.36].map((k, i) => rect(-w / 2, k * h, w, i % 3 === 1 ? h * 0.075 : h * 0.03, stripe)),
      on,
    ],
    { transform: `translate(${x} ${y}) rotate(${turn})` },
  );

/** The line where the sea ends: it falls to the left. `dy` below it, in lobes `deep` units deep; the sea above it, or only a band `band` units wide. */
const shore = (dy, deep, step = 118, shift = 0, band = 0) => {
  const base = (x) => 334 - x * 0.135 + dy;
  let d = `M-90 ${band ? base(-90) - band : -40}V${base(-90)}`;
  let x = -90 + shift;
  for (let i = 0; x < 1400; x += step, i++) d += `${i ? "" : `L${x} ${base(x)}`}Q${x + step * 0.5} ${(base(x + step * 0.5) + deep * (i % 2 ? 1.25 : 0.8)).toFixed(1)} ${x + step} ${base(x + step).toFixed(1)}`;
  return `${d}V${band ? base(x) - band : -40}Z`;
};
/** The last of the wave: shallow water with its edge of foam, and as much of the sea as it uncovers. It comes and goes (life.mjs). */
export const surf = () => [path(shore(-16, 34, 118, 0, 60), C.white), path(shore(-32, 32, 118, 0, 75), C.haze), path(shore(-92, 26, 134, 30, 40), C.white), path(shore(-99, 24, 134, 30, 40), C.steel)];

/** La Plage: parasols, towels and the edge of the sea, from above. */
function beach() {
  const out = [rect(0, 0, W, H, C.sand)];
  const d = dice(23);
  for (let i = 0; i < 210; i++) out.push(ellipse(d.between(0, W), d.between(180, H), d.between(2, 5), d.between(1.4, 2.4), i % 3 ? C.stone : C.cream));
  // Wet sand, and the deep water.
  out.push(path(shore(38, 34), C.stone), path(shore(-78, 26, 134, 30), C.steel), path(shore(-196, 30, 170, 60), C.blue));
  for (const [x, y, w] of [[380, 74, 70], [470, 52, 46], [742, 66, 60], [1010, 34, 64], [240, 108, 60], [90, 60, 80], [640, 28, 50]]) out.push(line(`M${x} ${y}q${w * 0.25} -9 ${w * 0.5} 0t${w * 0.5} 0`, C.haze, 4, { opacity: 0.8 }));
  // Somebody went for a swim.
  for (const i of range(15, (k) => k)) {
    const x = 806 - i * 11 + Math.sin(i * 0.5) * 9;
    const y = 560 - i * 21;
    out.push(group(ellipse(0, 0, 4.6, 9, C.tan, { opacity: 0.75 }), { transform: `translate(${x + (i % 2 ? 11 : -11)} ${y}) rotate(${-28})` }));
  }

  out.push(towel(556, 512, -13, 104, 206, C.white, C.blue, [
    // A book left open, and a hat.
    group([rect(-25, -17, 50, 34, C.brick, 2), rect(-23, -15, 22, 30, C.white), rect(1, -15, 22, 30, C.cream), line("M-19 -8H-6M-19 -1H-6M-19 6H-10M6 -8H19M6 -1H19M6 6H14", C.stone, 2.4)], { transform: "translate(6 52) rotate(16)" }),
    at(-4, -50, [circle(4, 6, 35, C.wood, { opacity: 0.3 }), circle(0, 0, 35, C.honey), circle(0, 0, 27, C.gold, { opacity: 0.5 }), circle(0, 0, 19, C.terra), circle(-1, -1, 15.5, C.honey), path("M-1 -16.5A15.5 15.5 0 0 1 -1 14.5C6 8 6 -9 -1 -16.5Z", C.gold)]),
  ]));
  out.push(towel(1022, 470, 10, 96, 196, C.coral, C.cream, group([rect(-13, -26, 11, 46, C.navy, 5.5), rect(5, -22, 11, 46, C.navy, 5.5), line("M-7.5 -14L-12 -2M-7.5 -14L-3 -2M10.5 -10L6 2M10.5 -10L15 2", C.gold, 2.6)], { transform: "translate(-6 40) rotate(-12)" })));
  out.push(towel(742, 700, 84, 98, 200, C.sage, C.cream));
  out.push(towel(330, 742, -20, 96, 196, C.gold, C.white), towel(150, 640, 14, 98, 200, C.blue, C.white), towel(1196, 716, -12, 98, 200, C.white, C.terra));

  // A bucket, a spade, and what was made with them.
  out.push(at(640, 640, [circle(5, 7, 24, C.wood, { opacity: 0.3 }), circle(0, 0, 24, C.terra), circle(0, 0, 18.5, C.brick), circle(-2, -2, 15, C.stone), line("M-24 0A24 24 0 0 0 24 0", C.white, 3)]));
  out.push(group([rect(-3, 0, 6, 40, C.gold, 3), path("M-11 -30C-11 -38 11 -38 11 -30L9 0C6 5 -6 5 -9 0Z", C.blue), path("M2 -36C8 -35 11 -34 11 -30L9 0C8 2 5 3.5 2 4Z", C.navy)], { transform: "translate(684 616) rotate(52)" }));
  const tower = (x, y, r) => [circle(x + 4, y + 5, r, C.wood, { opacity: 0.3 }), circle(x, y, r, C.tan), circle(x - 1.5, y - 1.5, r * 0.74, C.stone), circle(x - 2, y - 2, r * 0.4, C.sand)];
  out.push(rect(448, 356, 62, 58, C.wood, 6, { opacity: 0.3 }), rect(442, 348, 62, 58, C.tan, 6), rect(449, 355, 46, 42, C.stone, 4), tower(442, 348, 15), tower(504, 348, 15), tower(442, 406, 15), tower(504, 406, 15), tower(473, 377, 18), line("M473 377V350", C.wood, 3), path("M473 350L492 356L473 363Z", C.terra));
  // A star from the sea, two shells, a ball.
  const star = (x, y, r, turn) => group([path(range(5, (i) => { const a = (i * 72 - 90) * (Math.PI / 180); const b = a + Math.PI / 5; return `${i ? "L" : "M"}${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}L${(Math.cos(b) * r * 0.44).toFixed(1)} ${(Math.sin(b) * r * 0.44).toFixed(1)}`; }).join("") + "Z", C.coral, { stroke: C.coral, "stroke-width": r * 0.36, "stroke-linejoin": "round" }), circle(0, 0, r * 0.12, C.blush), range(5, (i) => circle(Math.cos((i * 72 - 90) * (Math.PI / 180)) * r * 0.5, Math.sin((i * 72 - 90) * (Math.PI / 180)) * r * 0.5, r * 0.09, C.blush))], { transform: `translate(${x} ${y}) rotate(${turn})` });
  out.push(star(836, 300, 17, 14), star(1168, 330, 15, -20), star(250, 470, 16, 30));
  for (const [x, y, a, k] of [[620, 322, 20, 1], [366, 520, -34, 0.9], [930, 756, 12, 1], [1100, 300, -10, 0.8]]) out.push(group([path("M0 12C-18 6 -20 -10 -10 -14C-4 -18 4 -18 10 -14C20 -10 18 6 0 12Z", C.white), line("M0 10V-14M0 10L-10 -11M0 10L10 -11", C.stone, 2)], { transform: `translate(${x} ${y}) rotate(${a}) scale(${k})` }));

  out.push(parasol(712, 436, 124, C.terra, C.white, 12), parasol(940, 344, 86, C.blue, C.white, 4), parasol(900, 650, 116, C.gold, C.cream, 22), parasol(452, 652, 100, C.sage, C.white, 8));
  out.push(parasol(176, 484, 108, C.coral, C.white, 0), parasol(1166, 566, 104, C.terra, C.cream, 16), parasol(60, 760, 100, C.blue, C.white, 10), parasol(1240, 380, 80, C.sage, C.white, 6));
  // The ball rolled away.
  const wedge = (i) => { const a = (i * 60 + 10) * (Math.PI / 180); const b = a + Math.PI / 3; return `M-6 -7L${(Math.cos(a) * 27).toFixed(1)} ${(Math.sin(a) * 27).toFixed(1)}A27 27 0 0 1 ${(Math.cos(b) * 27).toFixed(1)} ${(Math.sin(b) * 27).toFixed(1)}Z`; };
  out.push(at(588, 746, [circle(8, 10, 27, C.wood, { opacity: 0.3 }), circle(0, 0, 27, C.white), range(6, (i) => path(wedge(i), [C.terra, C.white, C.gold, C.white, C.blue, C.white][i])), path("M19 -19A27 27 0 0 1 -19 19C2 20 20 2 19 -19Z", C.ink, { opacity: 0.16 }), circle(-6, -7, 5, C.white)]));
  return out;
}

/** A baguette standing up, its foot on (0, 0). */
const baguette = (h, w, turn = 0, [crust, under, cut] = [C.gold, C.ochre, C.butter]) =>
  group(
    [
      path(`M${-w / 2} ${-w * 0.5}V${-h + w * 0.8}C${-w / 2} ${-h + w * 0.1} ${-w * 0.2} ${-h} 0 ${-h}S${w / 2} ${-h + w * 0.1} ${w / 2} ${-h + w * 0.8}V${-w * 0.5}C${w / 2} 0 ${-w / 2} 0 ${-w / 2} ${-w * 0.5}Z`, crust),
      path(`M${w * 0.2} ${-h + w * 0.05}C${w * 0.4} ${-h + w * 0.2} ${w / 2} ${-h + w * 0.4} ${w / 2} ${-h + w * 0.8}V${-w * 0.5}C${w / 2} ${-w * 0.2} ${w * 0.3} ${-w * 0.12} ${w * 0.16} ${-w * 0.1}C${w * 0.32} ${-h * 0.4} ${w * 0.32} ${-h * 0.7} ${w * 0.2} ${-h + w * 0.05}Z`, under),
      range(5, (i) => { const y = -h + w * 1.1 + (i * (h - w * 2)) / 5; return path(`M${-w * 0.3} ${y + w * 0.75}C${-w * 0.28} ${y + w * 0.3} ${w * 0.05} ${y} ${w * 0.32} ${y}C${w * 0.26} ${y + w * 0.4} ${-w * 0.02} ${y + w * 0.72} ${-w * 0.3} ${y + w * 0.75}Z`, cut); }),
    ],
    { transform: `rotate(${turn})` },
  );

/** A round loaf on (0, 0), `w` wide, with flour in its cuts. */
const boule = (w, kind = 0, [crust, under, cut] = [C.tan, C.wood, C.cream]) => {
  const s = w / 100;
  const cuts = [
    "M-26 -30C-16 -44 -4 -50 8 -52M-8 -20C2 -36 14 -42 28 -42M-34 -14C-30 -24 -26 -28 -20 -32",
    "M-2 -56C-6 -40 -6 -24 -2 -6M-38 -26C-20 -34 14 -36 36 -28",
    "M-30 -34C-22 -26 -22 -14 -26 -4M-10 -48C-2 -34 -2 -18 -6 -4M14 -52C24 -38 24 -20 18 -4",
  ];
  return group([path("M-46 0C-60 -34 -30 -60 0 -60S60 -34 46 0Z", crust), path("M12 -59C40 -54 58 -30 46 0H20C38 -16 34 -42 12 -59Z", under), line(cuts[kind], cut, 5)], { transform: `scale(${s})` });
};

/** La Boulangerie: loaves on the wall, cakes under glass, a warm one on the counter. */
function bakery() {
  const out = [rect(0, 0, W, H, C.haze)];
  for (const j of range(11, (i) => i)) {
    out.push(rect(0, 92 + j * 38, W, 2.5, C.sky));
    for (const x of range(18, (i) => i * 76 + (j % 2) * 38)) out.push(rect(x, 92 + j * 38, 2.5, 38, C.sky));
  }
  // A frieze of wheat.
  out.push(rect(0, 0, W, 84, C.navy), rect(0, 76, W, 9, C.gold), rect(0, 8, W, 4, C.gold));
  const ear = (x) => at(x, 44, [line("M-30 0H18", C.gold, 3), range(4, (i) => [path(`M${-10 + i * 9} -1C${-8 + i * 9} -10 ${0 + i * 9} -14 ${7 + i * 9} -14C${7 + i * 9} -7 ${0 + i * 9} -1 ${-10 + i * 9} -1Z`, C.honey), path(`M${-10 + i * 9} 1C${-8 + i * 9} 10 ${0 + i * 9} 14 ${7 + i * 9} 14C${7 + i * 9} 7 ${0 + i * 9} 1 ${-10 + i * 9} 1Z`, C.gold)]), path("M24 0C30 -6 38 -6 44 0C38 6 30 6 24 0Z", C.honey)]);
  for (const x of range(12, (i) => 44 + i * 108)) out.push(ear(x));

  // Baguettes standing in their rack.
  const rack = (x, w, count, seed) => {
    const d = dice(seed);
    const tones = [[C.gold, C.ochre, C.butter], [C.ochre, C.wood, C.honey], [C.tan, C.wood, C.cream], [C.honey, C.gold, C.cream]];
    return [
      rect(x + 10, 126, w, 330, C.steel, 6, { opacity: 0.6 }), rect(x, 118, w, 330, C.wood, 6), rect(x + 10, 128, w - 20, 270, C.bark, 3),
      range(count, (i) => at(x + 30 + (i * (w - 60)) / (count - 1), 420, baguette(d.between(222, 272), d.between(27, 32), d.between(-2.4, 2.4), tones[Math.floor(d.next() * 3.4) % 4]))),
      rect(x, 250, w, 13, C.tan, 3), rect(x, 259, w, 5, C.wood), rect(x, 372, w, 76, C.tan, 6), rect(x, 440, w, 8, C.wood, 3), rect(x + 16, 392, w - 32, 34, "none", 4, { stroke: C.wood, "stroke-width": 3 }),
    ];
  };
  out.push(rack(338, 326, 8, 4), rack(-60, 300, 8, 11), rack(1086, 300, 8, 6));
  // Loaves on boards.
  const board = (y) => [rect(716, y + 12, 318, 9, C.steel, 0, { opacity: 0.6 }), rect(706, y, 318, 13, C.wood, 3), rect(706, y, 318, 4, C.tan, 2), ...[752, 966].map((x) => path(`M${x} ${y + 13}H${x + 12}V${y + 34}C${x + 4} ${y + 32} ${x} ${y + 24} ${x} ${y + 13}Z`, C.bark))];
  out.push(board(214), board(326), board(438));
  out.push(at(762, 214, boule(98, 0)), at(866, 214, boule(98, 1, [C.ochre, C.wood, C.butter])), at(970, 214, boule(98, 2)));
  const batard = (x, y, w, [crust, under, cut]) => at(x, y, [path(`M${-w / 2} -14C${-w / 2} -40 ${-w * 0.3} -48 0 -48S${w / 2} -40 ${w / 2} -14C${w / 2} -3 ${w * 0.42} 0 ${w * 0.36} 0H${-w * 0.36}C${-w * 0.42} 0 ${-w / 2} -3 ${-w / 2} -14Z`, crust), path(`M${-w / 2} -14C${-w * 0.2} -8 ${w * 0.3} -10 ${w / 2} -20V-14C${w / 2} -3 ${w * 0.42} 0 ${w * 0.36} 0H${-w * 0.36}C${-w * 0.42} 0 ${-w / 2} -3 ${-w / 2} -14Z`, under), range(4, (i) => path(`M${-w * 0.34 + i * w * 0.19} -20C${-w * 0.34 + i * w * 0.19} -34 ${-w * 0.26 + i * w * 0.19} -40 ${-w * 0.16 + i * w * 0.19} -42C${-w * 0.16 + i * w * 0.19} -30 ${-w * 0.24 + i * w * 0.19} -22 ${-w * 0.34 + i * w * 0.19} -20Z`, cut))]);
  out.push(batard(788, 326, 138, [C.gold, C.ochre, C.butter]), batard(942, 326, 138, [C.tan, C.wood, C.cream]));
  const ringLoaf = (x, y, r) => at(x, y - r, [circle(0, 0, r, C.ochre), circle(-r * 0.05, -r * 0.05, r * 0.92, C.gold), circle(0, 0, r * 0.36, C.steel), circle(r * 0.06, r * 0.06, r * 0.32, C.haze), range(8, (i) => group(path(`M-4 ${-r * 0.86}C6 ${-r * 0.8} 7 ${-r * 0.56} 2 ${-r * 0.46}C-6 ${-r * 0.56} -8 ${-r * 0.74} -4 ${-r * 0.86}Z`, C.butter), { transform: `rotate(${i * 45 + 12})` }))]);
  out.push(ringLoaf(764, 438, 43), at(866, 438, boule(100, 2, [C.ochre, C.wood, C.butter])), at(972, 438, boule(100, 1)));

  // The counter: marble, glass, painted wood.
  out.push(rect(0, 502, W, 298, C.navy));
  const glass = [rect(300, 508, 736, 192, C.cream), rect(300, 508, 736, 14, C.stone), rect(300, 604, 736, 6, C.sky), rect(300, 610, 736, 9, C.stone, 0, { opacity: 0.6 }), rect(300, 692, 736, 8, C.stone)];
  const tart = (x, y) => at(x, y, [path("M-32 -16H32L25 0H-25Z", C.gold), path("M10 -16H32L25 0H8Z", C.ochre), range(6, (i) => line(`M${-24 + i * 9.6} -14L${-20 + i * 8} -2`, C.ochre, 2)), ...[[-20, -20], [-7, -24], [7, -24], [20, -20], [0, -31], [-13, -29], [13, -29]].map(([a, b]) => [circle(a, b, 8.5, C.terra), circle(a - 2.5, b - 2.5, 2.6, C.coral)])]);
  const eclair = (x, y, top, dark) => at(x, y, [rect(-38, -24, 76, 24, C.gold, 12), path("M-38 -10C-20 -4 20 -4 38 -12A12 12 0 0 1 26 0H-26A12 12 0 0 1 -38 -10Z", C.ochre), path("M-34 -15C-34 -27 -26 -29 -20 -29H20C28 -29 34 -26 34 -15C28 -10 22 -17 14 -14S-2 -10 -10 -14S-28 -10 -34 -15Z", top), path("M6 -29H20C28 -29 34 -26 34 -15C30 -12 26 -14 22 -15C22 -20 16 -26 6 -29Z", dark)]);
  const slice = (x, y) => at(x, y, [rect(-28, -44, 56, 9, C.white, 2), line("M-22 -40l8 3l8 -3l8 3l8 -3l8 3l8 -3", C.wood, 1.8), rect(-28, -36, 56, 7, C.ochre), rect(-28, -29, 56, 10, C.butter), rect(-28, -20, 56, 6, C.ochre), rect(-28, -14, 56, 9, C.butter), rect(-28, -6, 56, 6, C.ochre), rect(12, -44, 16, 44, C.ink, 0, { opacity: 0.1 })]);
  const macaron = (x, y, tone, dark) => at(x, y, [path("M-17 -13C-17 -23 17 -23 17 -13Z", tone), path("M4 -20C12 -19 17 -17 17 -13H8C8 -16 7 -18 4 -20Z", dark), rect(-16, -13, 32, 5, C.white, 2), path("M-17 -8H17C17 1 -17 1 -17 -8Z", tone), path("M6 -8H17C17 -2 8 0 2 -.5C5 -3 6 -5 6 -8Z", dark)]);
  const choc = (x, y) => at(x, y, [rect(-36, -32, 72, 32, C.gold, 11), path("M-36 -14C-10 -6 20 -8 36 -18V-11A11 11 0 0 1 25 0H-25A11 11 0 0 1 -36 -11Z", C.ochre), rect(-14, -32, 7, 32, C.ochre), rect(9, -32, 7, 32, C.ochre), circle(-34, -14, 4, C.bark), circle(34, -14, 4, C.bark), path("M-28 -27H-18", C.honey), line("M-28 -26H-19M-4 -26H5", C.butter, 3)]);
  const brioche = (x, y) => at(x, y, [path("M-28 -22H28L18 0H-18Z", C.ochre), range(5, (i) => line(`M${-20 + i * 10} -20L${-13 + i * 6.5} -1`, C.wood, 2)), path("M-31 -20C-34 -38 -14 -44 0 -44S34 -38 31 -20Z", C.gold), path("M12 -43C26 -41 33 -34 31 -20H16C20 -28 20 -38 12 -43Z", C.ochre), circle(0, -46, 13, C.gold), path("M3 -58.6A13 13 0 0 1 1 -33C8 -40 9 -51 3 -58.6Z", C.ochre)]);
  for (const x of [346, 420, 494]) glass.push(tart(x, 604));
  for (const [x, a, b] of [[584, C.bark, C.ink], [672, C.coral, C.terra], [760, C.bark, C.ink]]) glass.push(eclair(x, 604, a, b));
  for (const x of [846, 914]) glass.push(slice(x, 604));
  glass.push(tart(990, 604));
  for (const x of [350, 438, 526]) glass.push(at(x, 677, croissant(82)));
  for (const x of [614, 694]) glass.push(choc(x, 692));
  const cones = [[C.coral, C.terra], [C.leaf, C.moss], [C.lilac, C.lavender], [C.honey, C.gold]];
  for (const [i, x] of [768, 804, 840].entries()) glass.push(macaron(x, 692, ...cones[i]), i < 2 ? macaron(x + 18, 670, ...cones[(i + 3) % 4]) : "");
  glass.push(macaron(804, 648, ...cones[1]));
  for (const x of [904, 976]) glass.push(brioche(x, 692));
  out.push(clipped(rect(300, 508, 736, 192, "#000"), [glass, poly([[330, 700], [452, 508], [506, 508], [384, 700]], C.white, { opacity: 0.26 }), poly([[404, 700], [526, 508], [542, 508], [420, 700]], C.white, { opacity: 0.26 }), poly([[830, 700], [952, 508], [1000, 508], [878, 700]], C.white, { opacity: 0.2 })]));
  out.push(rect(300, 508, 736, 192, "none", 0, { stroke: C.gold, "stroke-width": 7 }));
  out.push(rect(0, 484, W, 18, C.white), rect(0, 500, W, 8, C.stone), ...[90, 214, 700, 1120].map((x) => line(`M${x} 488q20 8 46 5t40 7`, C.stone, 2, { opacity: 0.8 })));
  for (const x of [-40, 1070]) out.push(rect(x, 532, 296, 150, "none", 4, { stroke: C.gold, "stroke-width": 4 }), rect(x + 14, 546, 268, 122, C.deep, 3));
  out.push(rect(0, 716, W, 5, C.gold), ...range(6, (i) => rect(-30 + i * 226, 736, 206, 40, C.deep, 3)), rect(0, 788, W, 12, C.sand));

  // On the marble: rolls in a basket, the loaf that has just come out, a box tied with a ribbon.
  const roll = (x, y, r, turn) => group([ellipse(0, 0, r, r * 0.72, C.ochre), ellipse(-1.5, -2, r * 0.9, r * 0.6, C.gold), line(`M${-r * 0.5} 0Q0 ${-r * 0.5} ${r * 0.5} -1`, C.butter, 4)], { transform: `translate(${x} ${y}) rotate(${turn})` });
  out.push(roll(380, 428, 24, -14), roll(424, 420, 26, 6), roll(466, 430, 24, 16), roll(402, 440, 24, -4), roll(446, 442, 24, 8), path("M346 440H500L488 484H358Z", C.tan), path("M456 440H500L488 484H450Z", C.wood), range(3, (j) => range(8, (i) => rect(358 + j * 2 + i * 15.6 + (j % 2) * 7, 450 + j * 11, 9, 4, i > 5 - (j % 2) ? C.bark : C.wood, 2))), rect(340, 434, 166, 11, C.wood, 5));
  out.push(rect(566, 473, 214, 11, C.wood, 4), rect(566, 473, 214, 4, C.tan, 2), at(662, 474, boule(164, 0, [C.ochre, C.wood, C.cream])));
  out.push(path("M738 474C730 446 742 424 756 424S778 446 772 474Z", C.wood), path("M738 474C732 448 742 430 752 430S770 448 764 474Z", C.butter), circle(748, 448, 3, C.stone), circle(756, 460, 2.6, C.stone), circle(752, 440, 2, C.stone));
  out.push(rect(868, 414, 128, 70, C.blush), rect(960, 414, 36, 70, C.coral, 0, { opacity: 0.55 }), rect(862, 404, 140, 15, C.white, 2), rect(966, 404, 36, 15, C.stone, 2), rect(922, 404, 16, 80, C.terra), path("M930 404C914 380 892 384 896 394C898 402 916 404 930 404C946 380 968 384 964 394C962 402 944 404 930 404Z", C.terra), path("M930 404C946 380 968 384 964 394C962 402 944 404 930 404Z", C.brick), circle(930, 402, 6, C.brick));
  return out;
}

/** A street lamp of Montmartre, `h` tall, its foot on (0, 0); the glass is lit. */
const lamp = (h) => {
  const s = h / 200;
  return group([
    path("M-11 0L-8 -26H8L11 0Z", C.night), rect(-5, -134, 10, 112, C.night), rect(1, -134, 4, 112, C.ink), rect(-8, -84, 16, 6, C.night, 2), line("M-20 -128H20", C.night, 4), rect(-9, -142, 18, 9, C.night, 2),
    path("M-13 -142L-20 -182H20L13 -142Z", C.butter), path("M5 -142L8 -182H20L13 -142Z", C.honey), line("M-13 -142L-20 -182M13 -142L20 -182M0 -142V-182", C.night, 3), path("M-24 -181H24L10 -196H-10Z", C.night), circle(0, -198, 4.5, C.night),
  ], { transform: `scale(${s})` });
};

/** A round tree in its autumn colours, its foot on (0, 0). */
const autumn = (h, tone, light, dark) => {
  const s = h / 200;
  const crown = [[0, -132, 58], [-44, -108, 40], [44, -110, 42], [-22, -158, 40], [26, -160, 38], [0, -96, 44]];
  return group([line("M0 0C-3 -30 3 -50 0 -90M0 -56L-22 -86M0 -66L20 -92", C.bark, 9), crown.map(([x, y, r]) => circle(x + 5, y + 6, r, dark)), crown.map(([x, y, r]) => circle(x - 3, y - 3, r * 0.93, tone)), [[-30, -150, 26], [-50, -118, 20], [-8, -168, 20], [14, -138, 18]].map(([x, y, r]) => circle(x, y, r, light))], { transform: `scale(${s})` });
};

/** Escaliers de Montmartre: the long steps in the evening, and the white church on top. */
function steps() {
  const out = [rect(0, 0, W, H, C.lavender)];
  out.push(path("M0 128C200 92 420 150 640 122S1080 88 1280 130V800H0Z", C.lilac), path("M0 226C220 190 440 250 680 218S1100 196 1280 228V800H0Z", C.blush), path("M0 312C240 282 460 330 690 302S1120 288 1280 312V800H0Z", C.butter));
  // The church: white stone, five pointed domes.
  const dome = (x, foot, w, h) => [rect(x - w * 0.42, foot - h * 0.4, w * 0.84, h * 0.4, C.white), rect(x + w * 0.12, foot - h * 0.4, w * 0.3, h * 0.4, C.haze), range(3, (i) => rect(x - w * 0.28 + i * w * 0.22, foot - h * 0.33, w * 0.1, h * 0.24, C.steel, w * 0.05)), rect(x - w * 0.5, foot - h * 0.44, w, h * 0.06, C.white), path(`M${x - w * 0.46} ${foot - h * 0.43}C${x - w * 0.5} ${foot - h * 0.72} ${x - w * 0.2} ${foot - h * 0.92} ${x} ${foot - h}C${x + w * 0.2} ${foot - h * 0.92} ${x + w * 0.5} ${foot - h * 0.72} ${x + w * 0.46} ${foot - h * 0.43}Z`, C.white), path(`M${x} ${foot - h}C${x + w * 0.2} ${foot - h * 0.92} ${x + w * 0.5} ${foot - h * 0.72} ${x + w * 0.46} ${foot - h * 0.43}H${x + w * 0.1}C${x + w * 0.2} ${foot - h * 0.68} ${x + w * 0.14} ${foot - h * 0.86} ${x} ${foot - h}Z`, C.haze), rect(x - w * 0.07, foot - h * 1.08, w * 0.14, h * 0.1, C.white), line(`M${x} ${foot - h * 1.08}V${foot - h * 1.19}M${x - w * 0.06} ${foot - h * 1.15}H${x + w * 0.06}`, C.white, Math.max(2, w * 0.035))];
  out.push(rect(738, 150, 28, 160, C.white), rect(754, 150, 12, 160, C.haze), rect(745, 166, 8, 34, C.steel, 4), path("M734 152L752 112L770 152Z", C.white), path("M752 112L770 152H756Z", C.haze));
  out.push(dome(668, 268, 92, 172), dome(596, 292, 46, 84), dome(740, 292, 46, 84));
  out.push(rect(572, 286, 192, 82, C.white), rect(728, 286, 36, 82, C.haze), rect(564, 280, 208, 9, C.white), path("M628 286L668 252L708 286Z", C.white), path("M668 252L708 286H684Z", C.haze));
  for (const x of [632, 658, 684]) out.push(path(`M${x} 362V322A10 10 0 0 1 ${x + 20} 322V362Z`, C.steel));
  for (const x of [588, 606, 738]) out.push(rect(x, 308, 9, 26, C.steel, 4.5));

  // The hill on both sides.
  const wide = (y) => 150 + (y - 366) * 1.22;
  out.push(path("M0 470C160 420 380 372 590 366H748C960 374 1140 424 1280 474V800H0Z", C.sage));
  const windows = (x, y, cols, rows, dx, dy, lit) => range(rows, (j) => range(cols, (i) => rect(x + i * dx, y + j * dy, 24, 36, lit.includes(j * cols + i) ? C.honey : C.deep, 2)));
  out.push(rect(-20, 210, 226, 420, C.navy), rect(-20, 200, 236, 14, C.steel), rect(176, 214, 30, 416, C.deep), windows(8, 240, 3, 5, 56, 68, [1, 5, 6, 10]), rect(1092, 236, 220, 420, C.navy), rect(1082, 226, 230, 14, C.steel), rect(1092, 240, 26, 416, C.blue), windows(1140, 266, 3, 5, 56, 68, [0, 4, 8, 9]));
  out.push(path("M0 560C140 520 300 470 480 440L330 800H0Z", C.pine), path("M1280 566C1140 524 1010 474 856 440L1006 800H1280Z", C.pine));

  // The steps: each a light edge and its darker front, taller as they come near.
  const left = (y) => MID - wide(y) / 2;
  const right = (y) => MID + wide(y) / 2;
  out.push(poly([[left(366), 366], [right(366), 366], [right(800), 800], [left(800), 800]], C.stone), poly([[MID + wide(366) * 0.2, 366], [right(366), 366], [right(800), 800], [MID + wide(800) * 0.2, 800]], C.tan, { opacity: 0.55 }));
  let y = 366;
  let tall = 6.4;
  let n = 0;
  while (y < 800) {
    const flat = n === 11 ? tall * 3.2 : tall * 0.52;
    const next = Math.min(800, y + flat);
    out.push(poly([[left(y), y], [right(y), y], [right(next), next], [left(next), next]], C.cream), poly([[MID + wide(y) * 0.2, y], [right(y), y], [right(next), next], [MID + wide(next) * 0.2, next]], C.sand));
    y = next + tall * 0.72;
    tall *= 1.105;
    n++;
  }
  // Low walls, and the two rails in the middle.
  for (const side of [-1, 1]) {
    const edge = (yy, k) => MID + side * (wide(yy) / 2) * k;
    out.push(poly([[edge(366, 1), 366], [edge(366, 1.12), 360], [edge(800, 1.12), 740], [edge(800, 1), 800]], side < 0 ? C.sand : C.tan), poly([[edge(366, 1.12), 360], [edge(366, 1.2), 360], [edge(800, 1.2), 740], [edge(800, 1.12), 740]], C.cream));
  }
  // Trees behind the lamps, small ones first.
  for (const [x, yy, h, tones] of [[552, 380, 84, [C.gold, C.honey, C.ochre]], [788, 380, 88, [C.terra, C.coral, C.brick]], [462, 440, 156, [C.gold, C.honey, C.ochre]], [888, 442, 160, [C.gold, C.honey, C.ochre]], [330, 556, 262, [C.coral, C.blush, C.terra]], [1016, 566, 270, [C.terra, C.coral, C.brick]]]) out.push(ellipse(x + h * 0.06, yy, h * 0.24, h * 0.03, C.forest, { opacity: 0.6 }), at(x, yy, autumn(h, ...tones)));
  for (const k of [-0.34, 0.34]) {
    const posts = [];
    let rail = "";
    for (let yy = 384, step = 26; yy < 790; yy += step, step *= 1.3) {
      const x = MID + (wide(yy) / 2) * k;
      const up = wide(yy) * 0.115;
      posts.push(line(`M${x} ${yy}V${yy - up}`, C.night, 2 + up * 0.075), circle(x, yy - up - up * 0.06, 1.6 + up * 0.07, C.night));
      rail += `${rail ? "L" : "M"}${x.toFixed(1)} ${(yy - up * 0.92).toFixed(1)}`;
    }
    out.push(line(rail, C.night, 5), posts);
  }
  for (const [yy, h] of [[404, 84], [486, 152], [650, 290]]) for (const side of [-1, 1]) out.push(at(MID + side * (wide(yy) / 2) * 1.17, yy - 18, lamp(h)));
  // Leaves that have fallen.
  const d = dice(19);
  const leaf = (x, yy, k, tone, turn) => group(path("M-10 0C-6 -8 4 -9 11 -2C6 5 -4 7 -10 0Z", tone), { transform: `translate(${x} ${yy}) rotate(${turn}) scale(${k})` });
  for (let i = 0; i < 34; i++) { const yy = d.between(430, 792); const k = 0.4 + ((yy - 400) / 400) * 0.9; out.push(leaf(MID + d.between(-0.48, 0.48) * wide(yy), yy, k, d.pick([C.terra, C.gold, C.coral, C.ochre]), d.between(-60, 60))); }
  return out;
}

/** A star with five points and rounded corners, `r` big, on (0, 0). */
const star5 = (r, tone) => path(range(5, (i) => { const p = (k, q) => [Math.cos(((i * 72 - 90 + k) * Math.PI) / 180) * r * q, Math.sin(((i * 72 - 90 + k) * Math.PI) / 180) * r * q].map((v) => v.toFixed(1)).join(" "); return `${i ? "L" : "M"}${p(0, 1)}L${p(36, 0.46)}`; }).join("") + "Z", tone, { stroke: tone, "stroke-width": r * 0.16, "stroke-linejoin": "round" });

/** The bulbs round the signs of the cinema, in order: every other one is lit in turn (life.mjs). */
export const BULBS = [
  ...range(12, (i) => [617, 58 + i * 27]),
  ...range(12, (i) => [719, 58 + (11 - i) * 27]),
  ...range(24, (i) => [369 + i * 26, 393]),
  ...range(24, (i) => [369 + i * 26, 471]),
];

/** Le Petit Cinéma: the front of a neighbourhood cinema at night. */
function cinema() {
  const out = [rect(0, 0, W, H, C.deep)];
  const d = dice(31);
  for (let i = 0; i < 54; i++) out.push(circle(d.between(0, W), d.between(6, 330), d.between(1.2, 2.8), i % 4 ? C.haze : C.butter));
  out.push(circle(904, 92, 40, C.butter), circle(888, 80, 36, C.deep));
  // The houses next door are asleep.
  const lit = (x, y, cols, rows, dx, dy, on) => range(rows, (j) => range(cols, (i) => { const l = on.includes(j * cols + i); return [rect(x + i * dx, y + j * dy, 34, 50, l ? C.honey : C.deep, 2), rect(x + i * dx + 15.5, y + j * dy, 3, 50, C.night), rect(x + i * dx - 4, y + j * dy + 50, 42, 5, C.pine)]; }));
  out.push(rect(-20, 210, 356, 520, C.night), rect(-20, 200, 356, 14, C.pine), path("M-20 200L10 140H300L330 200Z", C.navy), lit(24, 246, 4, 5, 76, 92, [2, 9, 15]));
  out.push(rect(1004, 244, 300, 490, C.night), rect(1004, 234, 300, 14, C.pine), path("M1004 234L1032 178H1300V234Z", C.navy), rect(1140, 140, 40, 50, C.forest), lit(1044, 280, 3, 5, 80, 92, [1, 5, 6]));

  // The front: ribs of brick under a stepped top.
  out.push(rect(486, 110, 364, 60, C.brick), rect(486, 104, 364, 8, C.gold), rect(410, 150, 516, 60, C.brick), rect(410, 144, 516, 8, C.gold), rect(334, 196, 668, 508, C.wine), rect(334, 190, 668, 9, C.gold));
  for (const x of range(23, (i) => 350 + i * 28.6)) out.push(rect(x, 206, 13, 184, C.brick), rect(x + 9, 206, 4, 184, C.wine));
  for (const x of range(7, (i) => 424 + i * 29)) out.push(rect(x, 158, 11, 32, C.wine), rect(1336 - x - 11, 158, 11, 32, C.wine));

  // The upright sign: a strip of film.
  out.push(rect(612, 34, 112, 346, C.gold, 12), rect(604, 370, 128, 14, C.ochre, 4), rect(628, 46, 80, 326, C.ink, 6));
  for (const y of range(16, (i) => 53 + i * 20)) out.push(rect(633, y, 9, 11, C.cream, 2), rect(694, y, 9, 11, C.cream, 2));
  const frames = [C.terra, C.blue, C.gold, C.sage];
  range(4, (i) => out.push(rect(648, 52 + i * 79, 40, 72, frames[i], 3)));
  out.push(at(668, 88, star5(14, C.butter)), circle(668, 167, 15, C.butter), circle(675, 162, 13, C.blue), path("M668 262C648 247 654 232 663 236C666 237 668 240 668 242C668 240 670 237 673 236C682 232 688 247 668 262Z", C.terra), at(668, 325, [circle(0, 0, 9, C.butter), range(8, (i) => group(rect(-1.8, -19, 3.6, 7, C.butter, 1.8), { transform: `rotate(${i * 45})` }))]));
  out.push(at(668, 19, star5(15, C.butter)));

  // The canopy: a lit panel between two rows of bulbs, warm light underneath.
  out.push(rect(350, 384, 636, 96, C.gold, 6), rect(362, 402, 612, 60, C.white, 3), rect(362, 402, 612, 7, C.stone));
  for (const [x, w, tone] of [[430, 74, C.navy], [514, 38, C.navy], [562, 96, C.navy], [682, 54, C.terra], [746, 88, C.terra], [844, 62, C.terra]]) out.push(rect(x, 426, w, 17, tone, 4));
  out.push(at(396, 436, star5(13, C.gold)), at(940, 436, star5(13, C.gold)));
  out.push(poly([[350, 480], [986, 480], [1014, 500], [322, 500]], C.ochre), rect(322, 498, 692, 8, C.bark));
  for (const [x, y] of BULBS) out.push(circle(x, y, 7.5, C.ochre), circle(x - 0.6, y - 0.6, 5.6, C.honey));

  // Under it: posters, glass doors, the ticket window.
  out.push(rect(334, 506, 668, 198, C.brick), poly([[334, 506], [1002, 506], [1002, 530], [334, 552]], C.ink, { opacity: 0.22 }));
  const frame = (x, art) => [rect(x - 8, 526, 104, 148, C.gold, 4), rect(x, 534, 88, 132, C.cream), clipped(rect(x, 534, 88, 132, "#000"), art)];
  out.push(frame(356, [rect(356, 534, 88, 132, C.navy), circle(408, 584, 27, C.butter), circle(399, 577, 5, C.honey), circle(416, 592, 7, C.honey), circle(402, 598, 4, C.honey), ...[[366, 546], [434, 552], [370, 612], [432, 640], [440, 616]].map(([x, y]) => circle(x, y, 2, C.white)), group([path("M0 -20C9 -12 10 2 7 12H-7C-10 2 -9 -12 0 -20Z", C.terra), circle(0, -4, 3.5, C.white), path("M-7 6L-14 17L-6 13ZM7 6L14 17L6 13Z", C.brick), path("M-4 13L0 25L4 13Z", C.honey)], { transform: "translate(382 634) rotate(28)" })]));
  out.push(frame(892, [rect(892, 534, 88, 132, C.haze), path("M892 640L906 622H922L930 634H948L956 616H972L980 628V666H892Z", C.steel), path("M892 652L916 640L944 650L980 640V666H892Z", C.navy), line("M940 594C936 610 944 622 938 636", C.ink, 1.8), path("M940 594C922 584 920 552 940 550S958 584 940 594Z", C.terra), path("M930 560C932 555 936 553 940 553", "none", { stroke: C.coral, "stroke-width": 3.5, "stroke-linecap": "round" })]));
  const doors = (x) => [rect(x - 6, 526, 140, 178, C.gold, 3), ...[0, 66].map((k) => [rect(x + k, 534, 62, 170, C.honey), path(`M${x + k} 534H${x + k + 62}V548C${x + k + 46} 560 ${x + k + 16} 560 ${x + k} 548Z`, C.terra), path(`M${x + k} 534H${x + k + 17}C${x + k + 17} 590 ${x + k + 12} 650 ${x + k + 9} 704H${x + k}Z`, C.terra), path(`M${x + k + 62} 534H${x + k + 47}C${x + k + 47} 590 ${x + k + 52} 650 ${x + k + 55} 704H${x + k + 62}Z`, C.brick), rect(x + k + (k ? 5 : 51), 600, 6, 48, C.bark, 3)])];
  out.push(doors(468), doors(740));
  out.push(rect(606, 522, 124, 182, C.wine), path("M598 524C598 508 630 500 668 500S738 508 738 524Z", C.gold), rect(598, 522, 140, 8, C.ochre), path("M626 636V572A42 42 0 0 1 710 572V636Z", C.butter), path("M682 636V534A42 42 0 0 1 710 572V636Z", C.honey), path("M626 636V572A42 42 0 0 1 710 572V636Z", "none", { stroke: C.gold, "stroke-width": 6 }), rect(648, 606, 40, 30, C.gold, 3), rect(612, 634, 112, 11, C.gold, 3), rect(612, 641, 112, 4, C.ochre), ...[622, 654, 686].map((x) => rect(x, 656, 28, 40, C.brick, 3)));

  // Wet pavement, the carpet, two ropes.
  out.push(rect(0, 704, W, 96, C.navy), rect(0, 704, W, 9, C.steel));
  const p = dice(8);
  for (const [x, w, tone] of [[400, 90, C.gold], [536, 130, C.honey], [806, 130, C.honey], [936, 90, C.gold], [130, 60, C.honey], [1160, 60, C.honey]]) range(6, (i) => out.push(rect(x - w * (0.5 - i * 0.05) + p.between(-10, 10), 722 + i * 13, w * (1 - i * 0.1), 5.5, tone, 3, { opacity: 0.42 - i * 0.045 })));
  out.push(poly([[612, 704], [724, 704], [800, 800], [536, 800]], C.terra), poly([[694, 704], [724, 704], [800, 800], [738, 800]], C.brick), line("M612 704L536 800M724 704L800 800", C.gold, 5));
  const post = (x, y, k) => at(x, y, [ellipse(0, 0, 17, 5, C.ochre), rect(-4, -66, 8, 66, C.gold), rect(1, -66, 3, 66, C.ochre), circle(0, -70, 8, C.gold)], `scale(${k})`);
  out.push(line("M588 658C580 690 550 700 512 684M748 658C756 690 786 700 824 684", C.brick, 8), post(588, 722, 0.92), post(748, 722, 0.92), post(510, 766, 1.2), post(826, 766, 1.2));
  return out;
}

/** A sunflower's head on (0, 0), `r` big. */
const sunflower = (r, turn = 0) => {
  const petal = (l, w) => `M0 0C${-w} ${-l * 0.35} ${-w * 0.8} ${-l * 0.8} 0 ${-l}C${w * 0.8} ${-l * 0.8} ${w} ${-l * 0.35} 0 0Z`;
  return group([range(14, (i) => group(path(petal(r, r * 0.23), C.gold), { transform: `rotate(${turn + i * 25.7})` })), range(14, (i) => group(path(petal(r * 0.86, r * 0.2), C.honey), { transform: `rotate(${turn + 12.8 + i * 25.7})` })), circle(0, 0, r * 0.47, C.bark), circle(-r * 0.03, -r * 0.03, r * 0.37, C.wood), circle(r * 0.02, r * 0.02, r * 0.23, C.bark), r > 20 ? range(12, (i) => circle(Math.cos(i * 0.5236) * r * 0.37, Math.sin(i * 0.5236) * r * 0.37, r * 0.03, C.ochre)) : ""]);
};
const broadLeaf = (l, tone, vein) => [path(`M0 0C${l * 0.1} ${-l * 0.5} ${l * 0.7} ${-l * 0.56} ${l} ${-l * 0.08}C${l * 0.7} ${l * 0.3} ${l * 0.2} ${l * 0.3} 0 0Z`, tone), line(`M${l * 0.06} 0Q${l * 0.5} ${-l * 0.16} ${l * 0.88} ${-l * 0.08}`, vein, Math.max(1.5, l * 0.035))];

/** Le Moulin: the windmill over the sunflowers. The sails and the clouds are in life.mjs. */
function mill() {
  const out = [rect(0, 0, W, H, C.haze), path("M0 260C260 226 460 300 760 262S1120 240 1280 268V600H0Z", C.sky)];
  // White rocks far away, then hills with olive trees.
  out.push(path("M-20 470L40 392L96 372L150 330L214 352L260 318L330 366L392 344L470 402L540 384L620 430L720 398L790 412L870 352L930 366L996 316L1050 346L1110 322L1180 376L1240 358L1300 402V520H-20Z", C.steel));
  out.push(path("M40 392L96 372L150 330L168 372L132 420L96 408L52 440ZM214 352L260 318L272 366L236 410L206 396ZM330 366L392 344L404 384L366 420L338 402ZM470 402L540 384L552 412L500 430ZM720 398L790 412L870 352L886 398L838 436L780 430ZM930 366L996 316L1010 370L968 412L934 400ZM1050 346L1110 322L1120 372L1078 408L1046 388ZM1180 376L1240 358L1252 396L1210 424Z", C.haze));
  out.push(path("M0 470C160 420 330 430 470 462S760 486 900 452S1160 424 1280 456V620H0Z", C.moss));
  const olive = (x, y, r) => [rect(x - r * 0.12, y - r * 0.5, r * 0.24, r * 0.6, C.bark), circle(x + r * 0.1, y - r * 0.9, r * 0.8, C.sage), circle(x - r * 0.5, y - r * 0.7, r * 0.56, C.leaf), circle(x - r * 0.06, y - r * 1.1, r * 0.6, C.leaf), circle(x + r * 0.62, y - r * 0.7, r * 0.5, C.sage)];
  for (const [x, y, r] of [[60, 486, 26], [150, 470, 24], [236, 486, 28], [330, 474, 24], [404, 494, 28], [932, 486, 28], [1006, 470, 24], [1088, 486, 28], [1180, 470, 26], [1256, 488, 28]]) out.push(olive(x, y, r));
  out.push(path("M240 640C380 560 520 532 668 530S960 560 1100 640Z", C.leaf), path("M668 530C820 532 960 560 1100 640H820C800 590 740 550 668 530Z", C.moss, { opacity: 0.7 }), path("M652 556H692C700 580 728 592 722 612S690 640 700 660H626C616 636 660 622 660 602S644 576 652 556Z", C.sand));
  // The tower: whitewashed, a blue door, a cap of old tiles.
  out.push(ellipse(690, 558, 118, 13, C.sage), path("M586 556L608 262H728L750 556C720 566 616 566 586 556Z", C.white), path("M694 262H728L750 556C740 560 726 562 712 563Z", C.stone), path("M676 262H694L712 563C704 564 694 564 686 564Z", C.cream));
  out.push(path("M644 562V498A24 24 0 0 1 692 498V562Z", C.tan), path("M650 562V500A18 18 0 0 1 686 500V562Z", C.blue), path("M668 482A18 18 0 0 1 686 500V562H668Z", C.navy), circle(681, 530, 2.6, C.gold), rect(638, 558, 60, 8, C.stone, 2));
  out.push(rect(652, 392, 32, 40, C.tan, 3), rect(657, 397, 22, 30, C.deep), rect(666.5, 397, 3, 30, C.white), rect(630, 392, 19, 40, C.blue, 2), rect(687, 392, 19, 40, C.navy, 2));
  out.push(path("M592 268C610 226 640 190 668 164C696 190 726 226 744 268C716 280 620 280 592 268Z", C.terra), path("M668 164C696 190 726 226 744 268C732 273 712 276 692 277C700 236 690 196 668 164Z", C.brick), ...[[236, 40], [208, 24]].map(([y, w]) => line(`M${668 - w} ${y}Q668 ${y + 8} ${668 + w} ${y}`, C.brick, 3, { opacity: 0.6 })), line("M668 164V140M656 150H682", C.ink, 3.5), path("M682 144L692 150L682 156Z", C.ink));

  // Sunflowers, row after row towards us.
  const d = dice(29);
  const rows = [[606, 9, 21], [628, 13, 30], [660, 19, 44], [706, 29, 66], [770, 44, 100]];
  rows.forEach(([y, r, step], j) => {
    const next = rows[j + 1]?.[0] ?? 860;
    out.push(rect(0, y + r * 0.5, W, next - y + 30, j % 2 ? C.sage : C.pine));
    const shift = (j * step * 0.37) % step;
    for (let x = -step + shift; x < W + step; x += step) {
      const yy = y + d.between(-r * 0.3, r * 0.3);
      if (r > 11) out.push(at(x, yy + r * 1.1, [group(broadLeaf(r * 1.35, C.moss, C.sage), { transform: "rotate(-24)" }), group(broadLeaf(r * 1.35, C.sage, C.pine), { transform: "scale(-1 1) rotate(-20)" })]));
    }
    for (let x = -step + shift; x < W + step; x += step) out.push(at(x + d.between(-r * 0.2, r * 0.2), y + d.between(-r * 0.35, r * 0.2), sunflower(r, d.between(0, 25))));
  });
  return out;
}

/** En Montgolfière: the valley of the Loire at sunrise. The balloons are in life.mjs: they hang in the air. */
function valley() {
  const out = [rect(0, 0, W, H, C.coral), path("M0 150C260 108 470 190 760 150S1120 118 1280 156V600H0Z", C.blush), path("M0 306C260 270 500 336 780 300S1130 276 1280 308V600H0Z", C.butter), circle(868, 418, 78, C.white, { opacity: 0.6 }), circle(868, 418, 56, C.white)];
  out.push(path("M0 446C120 404 250 398 360 424S560 446 690 424S900 398 1010 420S1190 440 1280 416V560H0Z", C.lilac), path("M0 480C150 446 300 452 440 472S700 484 840 462S1120 452 1280 474V600H0Z", C.lavender));
  out.push(path("M0 512C180 488 420 500 640 508S1080 492 1280 506V800H0Z", C.moss));
  // Fields, each with its furrows.
  const field = (points, tone, furrow, lines) => [poly(points, tone), clipped(poly(points, "#000"), lines.map(([a, b, c, e]) => line(`M${a} ${b}L${c} ${e}`, furrow, 3.5)))];
  const fan = (n, x0, y0, dx0, x1, y1, dx1) => range(n, (i) => [x0 + i * dx0, y0, x1 + i * dx1, y1]);
  out.push(field([[-20, 540], [220, 524], [180, 610], [-20, 640]], C.gold, C.ochre, fan(9, -30, 530, 28, -120, 640, 40)));
  out.push(field([[236, 522], [430, 514], [452, 566], [196, 606]], C.leaf, C.moss, fan(12, 230, 510, 18, 150, 610, 28)));
  out.push(field([[900, 510], [1090, 506], [1180, 566], [930, 560]], C.honey, C.gold, fan(11, 890, 505, 20, 880, 570, 30)));
  out.push(field([[1108, 505], [1300, 510], [1300, 590], [1200, 568]], C.sage, C.pine, fan(8, 1100, 500, 26, 1180, 600, 34)));
  out.push(field([[-20, 660], [170, 626], [250, 720], [60, 820], [-20, 820]], C.sage, C.pine, fan(9, -60, 640, 30, -40, 820, 46)));
  out.push(field([[1010, 700], [1300, 610], [1300, 820], [1070, 820]], C.gold, C.ochre, fan(10, 980, 640, 40, 1040, 830, 54)));
  // The river, and its light.
  out.push(path("M1280 588C1120 580 960 584 860 604S700 636 580 634S360 628 318 660S400 724 560 740S860 756 900 800H1010C1000 742 860 712 690 700S470 676 480 664S640 662 760 646S1040 604 1280 612Z", C.haze), path("M1280 594C1130 588 980 592 880 610S720 642 600 641S390 636 352 660C340 644 420 634 580 634S760 624 860 604S1120 580 1280 588Z", C.white, { opacity: 0.7 }), path("M900 800C860 756 720 746 560 740S330 700 318 664C350 706 480 722 600 728S900 744 936 800Z", C.steel, { opacity: 0.6 }));

  // The castle by the water.
  const tower = (x, foot, w, h, cap) => [rect(x - w / 2, foot - h, w, h, C.white), rect(x + w * 0.12, foot - h, w * 0.38, h, C.stone), rect(x - w / 2 - 3, foot - h - 5, w + 6, 7, C.cream), path(`M${x - w / 2 - 5} ${foot - h - 4}L${x} ${foot - h - cap}L${x + w / 2 + 5} ${foot - h - 4}Z`, C.blue), path(`M${x} ${foot - h - cap}L${x + w / 2 + 5} ${foot - h - 4}H${x + w * 0.1}Z`, C.navy), line(`M${x} ${foot - h - cap}v-12`, C.gold, 2.5), rect(x - 4, foot - h * 0.76, 7, 14, C.navy, 3.5), rect(x - 4, foot - h * 0.4, 7, 14, C.navy, 3.5)];
  out.push(ellipse(566, 620, 170, 12, C.sage), rect(470, 548, 196, 68, C.white), rect(606, 548, 60, 68, C.stone), path("M462 550L486 506H650L674 550Z", C.blue), path("M600 506H650L674 550H606Z", C.navy));
  for (const x of [502, 561, 620]) out.push(rect(x, 516, 15, 24, C.white, 2), rect(x + 4, 521, 7, 15, C.navy), path(`M${x - 3} 518L${x + 7.5} 506L${x + 18} 518Z`, C.white));
  for (const x of [492, 520, 612, 640]) out.push(rect(x, 566, 11, 20, C.navy, 1), rect(x, 594, 11, 14, C.navy, 1));
  out.push(path("M556 616V588A12 12 0 0 1 580 588V616Z", C.bark), tower(468, 618, 38, 84, 58), tower(668, 618, 38, 84, 58), tower(545, 550, 22, 34, 48), tower(592, 550, 22, 34, 48));
  // Poplars along the bank, trees in the fields.
  const poplar = (x, y, h) => [path(`M${x} ${y - h}C${x + h * 0.2} ${y - h * 0.6} ${x + h * 0.18} ${y - h * 0.1} ${x} ${y}C${x - h * 0.18} ${y - h * 0.1} ${x - h * 0.2} ${y - h * 0.6} ${x} ${y - h}Z`, C.sage), path(`M${x} ${y - h}C${x + h * 0.2} ${y - h * 0.6} ${x + h * 0.18} ${y - h * 0.1} ${x} ${y}C${x + h * 0.06} ${y - h * 0.3} ${x + h * 0.08} ${y - h * 0.7} ${x} ${y - h}Z`, C.pine)];
  for (const [x, y, h] of [[728, 634, 74], [752, 630, 88], [778, 626, 78], [804, 620, 90], [832, 612, 76], [404, 620, 70], [380, 628, 82], [356, 638, 74], [1016, 584, 62], [1040, 582, 72], [1064, 581, 64], [1204, 800, 118], [1240, 806, 132], [110, 700, 92], [140, 690, 104]]) out.push(poplar(x, y, h));
  for (const [x, y, r] of [[700, 760, 22], [736, 772, 28], [668, 778, 24], [776, 786, 24], [440, 780, 26], [400, 794, 30], [480, 796, 24]]) out.push(circle(x + 3, y + 3, r, C.pine), circle(x, y, r * 0.94, C.sage), circle(x - r * 0.3, y - r * 0.34, r * 0.5, C.moss));
  return out;
}

export const MORE = { port: harbour, montagne: chalet, plage: beach, boulangerie: bakery, montmartre: steps, cinema, moulin: mill, montgolfiere: valley };

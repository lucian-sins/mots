// The eight scenes of the deck covers: 1280 × 800, composed around x = 668 because the card shows
// the middle of the picture (.cover-card-scene in global.css) with its left edge under the text.
import { C, at, circle, clipped, dice, ellipse, group, line, path, poly, range, rect } from "./kit.mjs";
import { bistroChair, croissant, cup, cypress, openBook, sprig, topiary } from "./things.mjs";

const W = 1280;
const H = 800;
const MID = 668;

/** Café Matinal: a terrace in the morning, straight from the front. */
function cafe() {
  const out = [rect(0, 0, W, H, C.blush)];
  for (const [y, shift] of [[22, 0], [66, 90]]) for (const x of range(8, (i) => i * 180 + shift)) out.push(rect(x, y - 44, 4, 44, C.coral, 0, { opacity: 0.35 }));
  for (const y of [22, 66]) out.push(rect(0, y, W, 4, C.coral, 0, { opacity: 0.35 }));

  // Shop front.
  out.push(rect(0, 84, W, 620, C.forest), rect(0, 84, W, 10, C.gold));
  const inside = [rect(308, 300, 720, 330, C.honey), rect(308, 300, 720, 74, C.gold)];
  const d = dice(7);
  for (const [y, from] of [[458, 0]]) {
    inside.push(rect(308, y, 720, 9, C.ochre));
    for (let x = 322 + from; x < 1010; ) {
      const w = d.between(17, 25);
      const h = d.between(40, 72);
      const tone = d.pick([C.ochre, C.terra, C.sage, C.tan, C.pine, C.brick]);
      inside.push(rect(x, y - h, w, h, tone, 4), rect(x + w * 0.32, y - h - 16, w * 0.36, 19, tone, 2));
      x += w + d.between(9, 18);
    }
  }
  inside.push(rect(308, 540, 720, 90, C.wood), rect(308, 540, 720, 11, C.tan));
  out.push(clipped(rect(308, 300, 720, 316, "#000"), inside));
  for (const x of [308, 548, 788, 1028]) out.push(rect(x - 9, 290, 18, 330, C.pine));
  out.push(rect(290, 610, 756, 20, C.pine));
  for (const x of [322, 562, 802]) out.push(rect(x, 646, 212, 58, C.night, 3));
  for (const x of [-60, 1070]) {
    out.push(rect(x, 300, 270, 404, C.pine));
    for (const i of [0, 1]) out.push(rect(x + 20 + i * 122, 318, 108, 250, C.navy), path(`M${x + 20 + i * 122} 470L${x + 128 + i * 122} 362V424L${x + 20 + i * 122} 532Z`, C.blue), rect(x + 20 + i * 122, 590, 108, 96, C.night, 3));
  }
  // The awning's shade falls on the wood, not on the lit window.
  out.push(path("M0 300H299V360L0 384Z", C.night, { opacity: 0.4 }), path("M1037 300H1280V344L1037 362Z", C.night, { opacity: 0.4 }));
  for (const x of [428, 668, 908]) out.push(rect(x - 2.5, 290, 5, 54, C.bark), path(`M${x - 46} 376C${x - 46} 352 ${x - 25} 340 ${x} 340S${x + 46} 352 ${x + 46} 376Z`, C.cream), path(`M${x + 6} 340C${x + 28} 341 ${x + 46} 353 ${x + 46} 376H${x + 20}C${x + 22} 362 ${x + 18} 348 ${x + 6} 340Z`, C.stone), rect(x - 46, 375, 92, 7, C.white, 3));

  // Awning.
  const n = 15;
  const top = [40, 1296];
  const bottom = [-40, 1376];
  const tx = (i) => top[0] + ((top[1] - top[0]) / n) * i;
  const bx = (i) => bottom[0] + ((bottom[1] - bottom[0]) / n) * i;
  for (let i = 0; i < n; i++) {
    const red = i % 2 === 1;
    const w = bx(1) - bx(0);
    out.push(
      poly([[tx(i), 112], [tx(i + 1) + 0.6, 112], [bx(i + 1) + 0.6, 256], [bx(i), 256]], red ? C.terra : C.cream),
      path(`M${bx(i)} 255H${bx(i + 1) + 0.4}V282C${bx(i + 1)} ${282 + w * 0.42} ${bx(i)} ${282 + w * 0.42} ${bx(i)} 282Z`, red ? C.brick : C.stone),
    );
  }

  // Pavement.
  out.push(rect(0, 704, W, 96, C.sand), rect(0, 704, W, 12, C.stone));
  for (const x of range(6, (i) => 60 + i * 243)) out.push(poly([[x, 716], [x + 6, 716], [x - 24, 800], [x - 32, 800]], C.stone));

  // Terrace.
  out.push(ellipse(322, 744, 92, 11, C.stone), at(306, 744, topiary(78)));
  out.push(ellipse(1050, 744, 92, 11, C.stone), at(1036, 744, topiary(78)));
  out.push(ellipse(700, 782, 330, 15, C.stone));
  out.push(at(476, 774, bistroChair(1.26)), at(860, 774, bistroChair(1.26)));
  out.push(
    line("M668 580V752", C.ink, 16),
    line("M668 748C644 762 612 770 588 780M668 748C692 762 724 770 748 780", C.ink, 14),
    path("M498 552H838V565C838 582 764 592 668 592S498 582 498 565Z", C.stone),
    ellipse(668, 552, 170, 25, C.white),
    ellipse(640, 556, 74, 10, C.sand),
    at(616, 555, cup(128, { saucer: C.terra, saucerShade: C.brick })),
    ellipse(764, 554, 70, 9, C.sand),
    path("M700 545H824C818 556 794 557 762 557S706 556 700 545Z", C.terra),
    ellipse(762, 545, 62, 7, C.white),
    at(762, 527, croissant(94)),
  );
  return out;
}

/** La Bibliothèque: a wall of books, a ladder and a reading lamp. */
function library() {
  const out = [rect(0, 0, W, H, C.night)];
  const d = dice(21);
  const tones = [C.terra, C.brick, C.gold, C.cream, C.sage, C.navy, C.coral, C.moss, C.honey, C.steel, C.wine, C.stone];
  const rows = [[-20, 132], [152, 304], [324, 476], [496, 660]];
  const bays = [[-82, 98], [118, 468], [488, 848], [868, 1218], [1238, 1330]];
  let last = "";
  for (const [y0, y1] of rows) {
    for (const [x0, x1] of bays) {
      out.push(rect(x0, y0, x1 - x0, y1 - y0, C.night));
      let x = x0 + 5;
      while (x < x1 - 20) {
        const w = Math.min(d.between(20, 42), x1 - 5 - x);
        const h = (y1 - y0) * d.between(0.62, 0.9);
        let tone = d.pick(tones);
        while (tone === last) tone = d.pick(tones);
        last = tone;
        const y = y1 - h;
        out.push(rect(x, y, w - 1.5, h, tone, 2));
        const dark = [C.navy, C.brick, C.wine, C.sage, C.terra].includes(tone);
        const kind = d.next();
        if (kind < 0.4) out.push(rect(x, y + 14, w - 1.5, 5, dark ? C.gold : C.brick, 0, { opacity: 0.85 }), rect(x, y1 - 24, w - 1.5, 5, dark ? C.gold : C.brick, 0, { opacity: 0.85 }));
        else if (kind < 0.62 && w > 26) out.push(rect(x + 6, y + 22, w - 13.5, 30, dark ? C.cream : C.pine, 2, { opacity: 0.9 }));
        out.push(rect(x + w - 7, y, 5.5, h, C.ink, 0, { opacity: 0.14 }));
        x += w;
      }
    }
    out.push(rect(0, y1, W, 20, C.pine), rect(0, y1 + 14, W, 6, C.forest));
  }
  for (const x of [98, 468, 848, 1218]) out.push(rect(x, 0, 20, 680, C.pine), rect(x + 14, 0, 6, 680, C.forest));

  // Ladder on its brass rail.
  out.push(rect(0, 142, W, 8, C.gold), rect(0, 148, W, 3, C.ochre));
  for (const y of range(8, (i) => 60 + i * 84)) out.push(rect(908, y, 100, 13, C.tan, 3), rect(908, y + 9, 100, 5, C.wood, 2));
  out.push(path("M896 -20H912L904 700H884Z", C.tan), path("M1004 -20H1020L1032 700H1012Z", C.tan), path("M1013 -20H1020L1032 700H1024Z", C.wood), path("M906 -20H912L904 700H897Z", C.wood));
  out.push(rect(890, 136, 28, 20, C.gold, 4), rect(1000, 136, 28, 20, C.gold, 4));

  // The room is dim; the lamp lights what is under it.
  const cone = "M418 446H746L936 690H228Z";
  out.push(path(`M0 0H${W}V690H0Z${cone}`, C.night, { "fill-rule": "evenodd", opacity: 0.5 }), path(cone, C.butter, { opacity: 0.3 }));

  // Table.
  out.push(rect(0, 676, W, 124, C.wood), rect(0, 676, W, 14, C.tan), rect(0, 690, W, 8, C.bark));
  out.push(path("M239 676H925L936 690H228Z", C.butter));

  // Lamp: brass foot, green glass.
  out.push(ellipse(606, 681, 74, 6, C.honey));
  out.push(path("M528 678C528 656 556 648 582 648S636 656 636 678Z", C.gold), path("M592 648.5C616 650 636 658 636 678H602Z", C.ochre), rect(572, 430, 20, 222, C.gold), rect(583, 430, 9, 222, C.ochre));
  out.push(path("M408 436C408 366 450 326 512 326H652C714 326 756 366 756 436Z", C.sage), path("M424 420C428 372 462 344 514 344H580C506 350 460 374 446 420Z", C.leaf), path("M668 327C722 332 756 372 756 436H712C712 386 698 350 668 327Z", C.pine), rect(396, 430, 372, 17, C.butter, 8), circle(582, 319, 13, C.gold));
  out.push(line("M684 448V520", C.gold, 3.5), circle(684, 528, 8, C.gold));

  // An open book in the light, and three waiting.
  out.push(at(784, 680, openBook(250)));
  out.push(rect(290, 640, 190, 38, C.brick, 5), rect(306, 647, 168, 24, C.cream), rect(290, 640, 26, 38, C.brick, 5), rect(308, 604, 162, 36, C.gold, 5), rect(308, 610, 144, 24, C.cream), rect(434, 604, 36, 36, C.gold, 5), rect(298, 574, 150, 30, C.navy, 5), rect(314, 580, 130, 18, C.cream), rect(298, 574, 26, 30, C.navy, 5));
  return out;
}

/** A row of chimney pots on its stack. */
const chimney = (x, y, w, h, pots, wall = C.cream, shade = C.stone, pot = C.terra, potShade = C.brick) => [
  rect(x, y, w, h, wall),
  rect(x + w * 0.68, y, w * 0.32, h, shade),
  rect(x - 6, y - 10, w + 12, 12, shade),
  range(pots, (i) => {
    const step = w / pots;
    const px = x + step * (i + 0.5);
    return [path(`M${px - step * 0.3} ${y - 10}L${px - step * 0.22} ${y - 46}H${px + step * 0.22}L${px + step * 0.3} ${y - 10}Z`, pot), path(`M${px + step * 0.04} ${y - 10}V${y - 46}H${px + step * 0.22}L${px + step * 0.3} ${y - 10}Z`, potShade), rect(px - step * 0.29, y - 50, step * 0.58, 8, pot, 2)];
  }),
];

/** A dormer window in a zinc roof; (x, y) is the middle of its foot. */
const dormer = (x, y, s = 1, glass = C.navy, wall = C.cream, roof = C.haze) =>
  group(
    [
      path("M-42 0V-84C-42 -112 -22 -126 0 -126S42 -112 42 -84V0Z", roof),
      path("M-32 0V-82C-32 -104 -16 -114 0 -114S32 -104 32 -82V0Z", wall),
      path("M-22 -8V-80C-22 -96 -11 -103 0 -103S22 -96 22 -80V-8Z", glass),
      rect(-2, -104, 4, 98, wall),
      rect(-22, -58, 44, 4, wall),
      path("M0 -126C22 -126 42 -112 42 -84V0H32V-82C32 -104 16 -114 0 -114Z", C.steel),
    ],
    { transform: `translate(${x} ${y}) scale(${s})` },
  );

/** Fenêtre Parisienne: zinc roofs in the evening sun, seen from a room, with the cat. */
function rooftops() {
  const view = [rect(300, 0, 760, 700, C.blush), rect(300, 0, 760, 130, C.sky), path("M300 120H1060V176C940 150 840 196 700 180S430 150 300 184Z", C.sky), circle(792, 262, 104, C.white, { opacity: 0.55 }), circle(792, 262, 78, C.honey)];
  // Far away: a hill with its domes.
  view.push(path("M300 372C380 350 430 300 520 296S660 344 760 352S960 330 1060 344V520H300Z", C.haze));
  view.push(path("M494 300V262C494 236 508 218 520 204C532 218 546 236 546 262V300Z", C.haze), rect(517, 184, 6, 24, C.haze), path("M462 304V280C462 266 470 256 477 248C484 256 492 266 492 280V304ZM548 304V280C548 266 556 256 563 248C570 256 578 266 578 280V304Z", C.haze));
  // Roofs, far to near.
  view.push(path("M300 420L380 356H560L600 420Z", C.steel), path("M600 402L650 342H860L920 402V520H600Z", C.steel), path("M860 342L920 402V520H880L840 342Z", C.blue, { opacity: 0.5 }), rect(300, 418, 310, 100, C.cream), rect(520, 418, 90, 100, C.sand));
  view.push(chimney(404, 330, 78, 60, 3), chimney(700, 306, 96, 46, 4), rect(918, 396, 160, 140, C.cream), path("M900 398L940 338H1080V398Z", C.steel), chimney(968, 300, 74, 44, 3));
  for (const x of [336, 400, 464]) view.push(rect(x, 440, 32, 60, C.navy), rect(x + 14, 440, 4, 60, C.cream));
  view.push(path("M300 640V520L372 448H706L782 520V640Z", C.blue), path("M690 448H706L782 520V640H742V530Z", C.navy), rect(362, 440, 356, 12, C.haze, 3));
  for (const x of range(8, (i) => 344 + i * 52)) view.push(line(`M${x + 20} 456L${x} 524V640`, C.steel, 3, { opacity: 0.55 }));
  view.push(chimney(596, 380, 104, 72, 4), dormer(420, 590, 1.05), dormer(566, 590, 1.05));
  view.push(path("M782 640V506H1080V640Z", C.cream), path("M764 508L806 462H1080V508Z", C.navy), rect(800, 456, 280, 10, C.steel, 3));
  for (const x of [830, 912, 994]) view.push(rect(x, 530, 46, 96, C.navy), rect(x + 21, 530, 4, 96, C.cream), rect(x - 20, 530, 18, 96, C.sage), rect(x + 48, 530, 18, 96, C.sage));

  const out = [rect(0, 0, W, H, C.deep), clipped(rect(376, 0, 584, 640, "#000"), view)];
  // Panelled wall.
  for (const x of [-20, 1130]) out.push(rect(x, 60, 170, 640, "none", 4, { stroke: C.navy, "stroke-width": 6 }));
  // The two leaves, opened towards the room.
  for (const side of [-1, 1]) {
    const hinge = side < 0 ? 376 : 960;
    const edge = hinge + side * 128;
    const lerp = (t, a, b) => a + (b - a) * t;
    const topAt = (t) => lerp(t, 0, -70);
    const footAt = (t) => lerp(t, 640, 728);
    const at2 = (t, v) => [lerp(t, hinge, edge), lerp(v, topAt(t), footAt(t))];
    out.push(poly([[hinge, -10], [edge, -80], [edge, 728], [hinge, 640]], side < 0 ? C.cream : C.sand));
    for (const [v0, v1] of [[0.02, 0.34], [0.375, 0.67], [0.705, 0.955]]) {
      out.push(poly([at2(0.14, v0), at2(0.86, v0), at2(0.86, v1), at2(0.14, v1)], side < 0 ? C.haze : C.steel));
      out.push(poly([at2(0.14, lerp(0.62, v0, v1)), at2(0.86, lerp(0.18, v0, v1)), at2(0.86, lerp(0.42, v0, v1)), at2(0.14, lerp(0.86, v0, v1))], C.sky, { opacity: 0.6 }));
    }
    out.push(poly([[edge, -80], [edge + side * 13, -84], [edge + side * 13, 734], [edge, 728]], side < 0 ? C.stone : C.tan));
  }
  out.push(rect(366, -10, 16, 660, C.cream), rect(954, -10, 16, 660, C.sand));

  // Iron railing.
  const iron = C.ink;
  out.push(rect(382, 500, 572, 11, iron), rect(382, 616, 572, 9, iron));
  for (const x of range(9, (i) => 382 + i * 71.5)) {
    out.push(rect(x - 3, 508, 6, 110, iron));
    if (x < 940) out.push(circle(x + 35.75, 564, 22, "none", { stroke: iron, "stroke-width": 6 }));
  }

  // Sill.
  out.push(path("M350 640H986L1018 690H318Z", C.white), path("M318 690H1018V712H318Z", C.stone), rect(318, 712, 700, 88, C.navy), rect(350, 740, 636, 60, C.deep));

  // Geraniums: round leaves, five heads of flowers.
  const leaf = (x, y, r, tone) => circle(x, y, r, tone);
  for (const [x, y, r] of [[724, 600, 24], [764, 588, 30], [812, 582, 32], [862, 584, 31], [908, 592, 28], [940, 606, 20]]) out.push(leaf(x, y, r, C.pine));
  for (const [x, y, r] of [[738, 610, 22], [784, 604, 25], [834, 602, 26], [884, 606, 24], [926, 614, 18]]) out.push(leaf(x, y, r, C.sage));
  for (const [x, y, r] of [[720, 616, 15], [760, 618, 16], [808, 618, 17], [858, 618, 17], [904, 620, 15]]) out.push(leaf(x, y, r, C.moss));
  for (const [x, y, h] of [[742, 548, 40], [796, 518, 66], [850, 538, 46], [902, 526, 60]]) {
    out.push(line(`M${x} ${y + 6}V${y + h}`, C.sage, 5));
    for (const [dx, dy, r] of [[0, 0, 19], [-17, 7, 14], [17, 7, 14], [-9, -13, 14], [10, -12, 14]]) out.push(circle(x + dx, y + dy, r, C.terra));
    for (const [dx, dy, r] of [[-8, -8, 7], [8, -2, 5], [-16, 4, 5]]) out.push(circle(x + dx, y + dy, r, C.coral));
  }
  out.push(path("M706 628H952L934 678H724Z", C.terra), path("M876 628H952L934 678H868Z", C.brick), rect(698, 616, 262, 19, C.terra, 4), rect(876, 616, 84, 19, C.brick, 4));

  // The cat, looking out.
  out.push(
    ellipse(524, 668, 104, 9, C.stone),
    line("M580 654C632 656 650 698 622 734C610 750 586 746 584 730", C.ink, 18),
    path("M444 668C432 606 452 566 482 540C492 531 500 526 502 518H548C550 526 558 531 568 540C598 566 618 606 606 668Z", C.ink),
    path("M470 486C466 466 468 440 474 424C476 418 482 417 487 421L507 437C518 434 532 434 543 437L563 421C568 417 574 418 576 424C582 440 584 466 580 486C576 514 554 530 525 530S474 514 470 486Z", C.ink),
    path("M462 640C456 604 470 574 494 556C480 584 476 612 480 648Z", C.bark, { opacity: 0.8 }),
  );
  return out;
}

/** Fruit in a tilted crate, seen from the front. `draw` puts one piece at (0, 0). */
function crate(x, y, w, h, bed, stepX, stepY, draw, { wood = C.tan, shade = C.wood } = {}) {
  const pieces = [rect(x, y, w, h, bed)];
  const rows = Math.ceil(h / stepY) + 1;
  for (let j = 0; j < rows; j++) for (let i = -1; i <= Math.ceil(w / stepX); i++) pieces.push(at(x + stepX * (i + 0.5 + (j % 2) * 0.5), y + stepY * (j + 0.42), draw(i, j)));
  return [
    clipped(rect(x, y, w, h, "#000", 4), pieces),
    rect(x, y, w, 12, C.ink, 0, { opacity: 0.22 }),
    rect(x - 7, y - 6, 9, h + 14, shade, 3),
    rect(x + w - 2, y - 6, 9, h + 14, shade, 3),
    rect(x - 7, y + h - 14, w + 14, 26, wood, 4),
    rect(x - 7, y + h + 4, w + 14, 8, shade, 3),
  ];
}

const round = (r, fill, light, shade, top) => () => [circle(0, 0, r, shade), circle(-r * 0.09, -r * 0.09, r * 0.9, fill), ellipse(-r * 0.36, -r * 0.4, r * 0.26, r * 0.18, light, { transform: "rotate(-35)" }), top ?? ""];

/** Le Marché: the greengrocer's stall, three steps of crates that grow towards us. */
function market() {
  const out = [rect(0, 0, W, H, C.night)];

  // Hanging behind: a string of bulbs and the scales.
  const hooks = [-60, 208, 476, 744, 1012, 1300];
  const sag = 64;
  for (let i = 0; i < hooks.length - 1; i++) {
    const [a, b] = [hooks[i], hooks[i + 1]];
    out.push(line(`M${a} 178Q${(a + b) / 2} ${178 + sag * 2} ${b} 178`, C.bark, 4));
    for (const t of [0.2, 0.5, 0.8]) {
      const x = a + (b - a) * t;
      const y = 178 + sag * 4 * t * (1 - t) * 0.5 * 2 * 0.5;
      if (Math.abs(x - 880) < 40) continue;
      out.push(rect(x - 5, y - 2, 10, 13, C.gold), circle(x, y + 23, 25, C.butter, { opacity: 0.2 }), circle(x, y + 23, 14, C.butter));
    }
  }
  out.push(line("M880 150V196", C.gold, 5), circle(880, 214, 34, C.gold), circle(880, 214, 25, C.white), line("M880 214L893 199", C.terra, 4), line("M880 248V262M836 284L880 260L924 284", C.gold, 4.5), path("M820 282H940C935 310 911 318 880 318S825 310 820 282Z", C.gold), path("M880 282H940C935 310 911 318 880 318Z", C.ochre));

  // What is in the crates, one piece around (0, 0).
  const leafTop = path("M-9 -9C-4 -13 4 -13 9 -9L3 -6L6 1L0 -4L-6 1L-3 -6Z", C.pine);
  const tomato = round(26, C.terra, C.coral, C.brick, leafTop);
  const orange = round(27, C.gold, C.butter, C.ochre, circle(3, -4, 2.6, C.ochre));
  const apple = round(26, C.moss, C.mist, C.sage, line("M0 -6C1 -12 4 -15 8 -17", C.bark, 3));
  const plum = round(24, C.plum, C.lavender, C.wine);
  const lemon = () => group([ellipse(0, 0, 30, 21, C.gold), ellipse(-2, -2, 27, 18.5, C.honey), circle(29, 0, 5, C.gold), circle(-29, -1, 5, C.honey), ellipse(-10, -9, 8, 3.5, C.butter)], { transform: "rotate(-18)" });
  const lettuce = () => [circle(0, 0, 37, C.sage), range(9, (i) => circle(Math.cos(i * 0.7) * 28, Math.sin(i * 0.7) * 28, 14, i % 2 ? C.moss : C.leaf)), circle(0, 0, 25, C.leaf), circle(-3, -3, 16, C.mist), line("M-12 10C-6 0 0 -6 8 -12M-2 14C2 6 8 2 14 0", C.moss, 3)];
  const carrot = () => group([path("M-15 -26C-5 -32 5 -32 15 -26C14 -2 7 28 0 50C-7 28 -14 -2 -15 -26Z", C.coral), path("M4 -30C9 -30 12 -28 15 -26C14 -2 7 28 0 50C5 22 7 -4 4 -30Z", C.terra), line("M-9 -10H1M-5 8H3", C.terra, 2.5), line("M0 -28C-3 -40 -12 -46 -18 -50M0 -28C0 -42 1 -48 2 -58M0 -28C4 -40 12 -46 18 -48", C.moss, 7)]);

  const steps = [
    { y: 340, h: 78, w: 196, gap: 20, k: 0.86, cells: [[orange, C.ochre, 50, 40], [tomato, C.brick, 48, 40], [plum, C.wine, 45, 38], [lettuce, C.sage, 62, 50], [lemon, C.ochre, 58, 38], [apple, C.pine, 48, 40], [tomato, C.brick, 48, 40]] },
    { y: 452, h: 112, w: 258, gap: 24, k: 1.12, cells: [[lemon, C.ochre, 58, 38], [apple, C.pine, 48, 40], [orange, C.ochre, 50, 42], [carrot, C.pine, 33, 130], [apple, C.pine, 48, 40], [plum, C.wine, 45, 38], [orange, C.ochre, 50, 42]] },
    { y: 602, h: 142, w: 344, gap: 28, k: 1.5, cells: [[plum, C.wine, 45, 38], [lemon, C.ochre, 58, 38], [tomato, C.brick, 48, 40], [lettuce, C.sage, 62, 50], [orange, C.ochre, 50, 42]] },
  ];
  for (const step of steps) {
    const mid = (step.cells.length - 1) / 2;
    out.push(rect(0, step.y - 8, W, step.h + 60, C.night));
    step.cells.forEach(([draw, bed, sx, sy], i) => {
      const x = MID - step.w / 2 + (i - mid) * (step.w + step.gap);
      if (x > W || x + step.w < 0) return;
      const big = (a, b) => group(draw(a, b), { transform: `scale(${step.k})` });
      out.push(crate(x, step.y, step.w, step.h, bed, sx * step.k, sy * step.k, big));
    });
  }
  // Price cards, left blank on purpose.
  const card = (x, y, k, tone) => at(x, y, [rect(-3, 10, 6, 44, C.bark), rect(-34, -26, 68, 42, C.white, 5), rect(-24, -16, 48, 7, tone, 3.5), rect(-24, -3, 28, 7, C.stone, 3.5)], `scale(${k})`);
  out.push(card(672, 334, 0.8, C.terra), card(1000, 450, 1, C.gold), card(770, 598, 1.3, C.sage));

  // Ground.
  out.push(rect(0, 776, W, 24, C.sand), rect(0, 776, W, 6, C.stone));

  // Canopy.
  const n = 17;
  const w = 1360 / n;
  for (let i = 0; i < n; i++) {
    const x = MID - 680 + i * w;
    const on = i % 2 === 1;
    out.push(rect(x, 0, w + 0.6, 116, on ? C.gold : C.cream), path(`M${x} 115H${x + w + 0.4}V144L${x + w / 2} 178L${x} 144Z`, on ? C.ochre : C.stone));
  }
  return out;
}

/** Leaves scattered inside a shape, light ones on the side of the sun. */
function foliage(shape, box, fill, light, dark, seed, size = 13, count = 90) {
  const d = dice(seed);
  const [x, y, w, h] = box;
  const bits = range(count, () => {
    const px = d.between(x, x + w);
    const py = d.between(y, y + h);
    const sunny = (px - x) / w + (py - y) / h < d.between(0.7, 1.3);
    const a = d.between(-50, 50);
    return group(path(`M0 0C${size * 0.3} ${-size * 0.5} ${size * 0.8} ${-size * 0.4} ${size} 0C${size * 0.7} ${size * 0.3} ${size * 0.3} ${size * 0.3} 0 0Z`, sunny ? light : dark), { transform: `translate(${px} ${py}) rotate(${a})` });
  });
  return clipped(shape, [rect(x, y, w, h, fill), bits]);
}

/** A garden chair of the Luxembourg, seen from the front; its feet stand on y = 0. */
const parkChair = (s = 1, tone = C.sage, shade = C.pine) =>
  group(
    [
      line("M-50 -104L-56 -4M50 -104L56 -4", shade, 7),
      line("M-56 -112V-196C-56 -216 -46 -226 -28 -226H28C46 -226 56 -216 56 -196V-112", tone, 9),
      range(6, (i) => line(`M${-35 + i * 14} -222V-116`, tone, 7.5)),
      path("M-64 -120H64L72 -98C73 -94 70 -91 66 -91H-66C-70 -91 -73 -94 -72 -98Z", tone),
      path("M-70 -99H70L72 -98C73 -94 70 -91 66 -91H-66C-70 -91 -73 -94 -72 -98Z", shade),
      line("M-66 -92L-72 0M66 -92L72 0", tone, 8),
      line("M-80 -150C-80 -158 -74 -160 -66 -160H-58M80 -150C80 -158 74 -160 66 -160H58M-76 -150L-66 -96M76 -150L66 -96", tone, 7),
    ],
    { transform: `scale(${s})` },
  );

/** Jardin Secret: through the arch in the hedge, the fountain. */
function garden() {
  const out = [rect(0, 0, W, H, C.sky)];
  // What the arch shows.
  const view = [rect(400, 100, 540, 560, C.sky), circle(770, 236, 58, C.white)];
  view.push(path("M400 372C440 330 470 320 500 330C520 292 570 290 594 322C620 300 660 300 684 324C716 288 768 294 786 330C820 316 870 330 940 372V460H400Z", C.leaf));
  view.push(path("M400 402C430 376 470 372 498 386C530 360 580 364 602 390C640 372 690 374 716 392C750 366 800 368 826 390C860 376 900 384 940 402V480H400Z", C.moss));
  view.push(rect(400, 444, 540, 220, C.leaf), path("M620 444H716L842 664H494Z", C.sand), path("M668 444H716L842 664H700Z", C.cream));
  // Clipped cones along the walk, smaller as they go.
  for (const [y, k] of [[470, 0.5], [512, 0.74], [580, 1.12]]) {
    const off = 78 + (y - 444) * 0.92;
    for (const side of [-1, 1]) view.push(group([ellipse(12, 2, 44, 7, C.moss), path("M0 -132L34 0H-34Z", C.sage), path("M0 -132L34 0H6Z", C.pine)], { transform: `translate(${668 + side * off} ${y}) scale(${k})` }));
  }
  // Fountain.
  view.push(ellipse(668, 474, 74, 13, C.stone), ellipse(668, 470, 74, 13, C.white), ellipse(668, 470, 60, 9, C.steel), rect(660, 414, 16, 56, C.cream), rect(669, 414, 7, 56, C.stone), path("M632 408H704C700 424 686 428 668 428S636 424 632 408Z", C.white), path("M668 408H704C700 424 686 428 668 428Z", C.stone));
  view.push(line("M668 408V352M668 356C652 344 640 368 638 402M668 356C684 344 696 368 698 402", C.white, 5));

  const arch = "M480 660V336C480 226 562 152 668 152S856 226 856 336V660Z";
  out.push(clipped(`<path d="${arch}"/>`, view));

  // The hedge, and the thickness of the arch.
  const hedge = `M0 40H${W}V660H0Z${arch}`;
  out.push(foliage(`<path d="${hedge}" clip-rule="evenodd"/>`, [0, 40, W, 620], C.pine, C.sage, C.forest, 11, 21, 720));
  out.push(path(`M480 660V336C480 226 562 152 668 152S856 226 856 336V660H832V338C832 240 760 176 668 176S504 240 504 338V660Z`, C.forest));
  for (const x of range(17, (i) => i * 80)) out.push(circle(x, 44, 44, C.pine));
  out.push(foliage(range(17, (i) => `<circle cx="${i * 80}" cy="44" r="44"/>`).join(""), [0, 0, W, 90], C.pine, C.sage, C.forest, 5, 21, 110));

  // Climbing roses round the arch.
  const d = dice(31);
  const rose = (x, y, r, tone, light, deep) => at(x, y, [circle(0, 0, r, deep), circle(-r * 0.08, -r * 0.08, r * 0.9, tone), line(`M${-r * 0.5} ${r * 0.1}A${r * 0.5} ${r * 0.5} 0 1 1 ${r * 0.4} ${r * 0.3}M${-r * 0.1} ${r * 0.12}A${r * 0.2} ${r * 0.2} 0 1 1 ${r * 0.18} ${r * 0.02}`, light, r * 0.16)]);
  const spots = [];
  for (let i = 0; i < 25; i++) {
    const t = i / 24;
    const a = Math.PI * (1 + t);
    const straight = t < 0.2 || t > 0.8;
    const x = straight ? (t < 0.2 ? 458 : 878) : 668 + Math.cos(Math.PI * (1 + (t - 0.2) / 0.6)) * 212;
    const y = straight ? 614 - (t < 0.2 ? t : 1 - t) * 5 * 274 : 340 + Math.sin(Math.PI * (1 + (t - 0.2) / 0.6)) * 208;
    spots.push([x + d.between(-20, 20), y + d.between(-18, 18), d.between(15, 25), a]);
  }
  for (const [x, y, r] of spots) {
    for (const k of [0, 1, 2]) {
      const a = d.between(0, 360);
      out.push(group(path(`M0 0C${r * 0.5} ${-r * 0.7} ${r * 1.4} ${-r * 0.6} ${r * 1.8} 0C${r * 1.3} ${r * 0.5} ${r * 0.5} ${r * 0.4} 0 0Z`, k ? C.moss : C.leaf), { transform: `translate(${x} ${y}) rotate(${a})` }));
    }
    const kind = d.next();
    out.push(kind < 0.5 ? rose(x, y, r, C.coral, C.blush, C.terra) : kind < 0.8 ? rose(x, y, r, C.blush, C.white, C.coral) : rose(x, y, r, C.terra, C.coral, C.brick));
  }

  // Gravel, chairs and two orange-tree boxes.
  out.push(rect(0, 660, W, 140, C.sand), path("M494 660H842L960 800H376Z", C.cream), rect(0, 656, 480, 12, C.forest), rect(856, 656, 424, 12, C.forest));
  const gravel = dice(3);
  for (let i = 0; i < 90; i++) out.push(ellipse(gravel.between(0, W), gravel.between(676, 796), gravel.between(3, 6), 2, C.stone));
  const box = (x) => {
    const w = 118;
    return [
      ellipse(x + 20, 772, 92, 11, C.stone),
      at(x, 672, [rect(-6, -30, 12, 40, C.bark), clipped(circle(0, -86, 78, "#000"), [circle(0, -86, 78, C.pine), circle(-13, -98, 78, C.sage), circle(-34, -118, 60, C.moss)]), range(7, (i) => circle([-44, 10, 46, -18, 30, -50, 4][i], [-96, -132, -88, -66, -50, -58, -98][i], 10, i % 2 ? C.gold : C.honey))]),
      rect(x - w / 2, 672, w, 94, C.white), rect(x + w * 0.16, 672, w * 0.34, 94, C.cream), rect(x - w / 2 + 14, 686, w - 28, 66, "none", 0, { stroke: C.stone, "stroke-width": 4 }), rect(x - w / 2 - 5, 664, 12, 106, C.sage), rect(x + w / 2 - 7, 664, 12, 106, C.pine), circle(x - w / 2 + 1, 660, 9, C.sage), circle(x + w / 2 - 1, 660, 9, C.pine),
    ];
  };
  out.push(box(376), box(964));
  out.push(ellipse(566, 782, 96, 10, C.stone), at(552, 780, parkChair(0.86)), ellipse(792, 782, 96, 10, C.stone), at(778, 780, parkChair(0.86)));
  return out;
}

/** Les Bouquinistes: the green boxes on the quay, the river and its bridge. */
function booksellers() {
  const out = [rect(0, 0, W, H, C.blush), path("M0 92C180 60 300 112 520 92S900 52 1280 96V0H0Z", C.sky), circle(742, 112, 88, C.white, { opacity: 0.4 }), circle(742, 112, 64, C.honey)];
  // The other bank.
  const d = dice(12);
  for (let x = -20; x < W; ) {
    const w = d.between(92, 150);
    const h = d.between(70, 104);
    const y = 216 - h;
    out.push(rect(x, y, w, h + 10, C.haze), path(`M${x} ${y}L${x + 12} ${y - 30}H${x + w - 12}L${x + w} ${y}Z`, C.steel), rect(x + w * 0.62, y - 52, 20, 26, C.haze), rect(x + w * 0.62 + 2, y - 62, 6, 12, C.steel), rect(x + w * 0.62 + 11, y - 62, 6, 12, C.steel));
    for (let i = 0; i < Math.floor(w / 26); i++) for (const row of [0, 1]) if (y + 14 + row * 32 < 142) out.push(rect(x + 13 + i * 25, y + 14 + row * 32, 9, 19, C.steel));
    x += w;
  }
  // River and bridge.
  out.push(rect(0, 216, W, 400, C.steel), rect(0, 216, W, 9, C.stone));
  const deck = 178;
  const piers = [-120, 190, 500, 810, 1120, 1430];
  let bridge = `M0 ${deck}H${W}V300H0Z`;
  for (let i = 0; i < piers.length - 1; i++) {
    const [a, b] = [piers[i] + 22, piers[i + 1] - 22];
    bridge += `M${a} 300C${a} 222 ${a + 60} 204 ${(a + b) / 2} 204S${b} 222 ${b} 300Z`;
  }
  out.push(path(bridge, C.cream, { "fill-rule": "evenodd" }), rect(0, deck - 14, W, 14, C.white), rect(0, deck, W, 7, C.stone));
  for (const x of piers) out.push(path(`M${x - 26} 306V228L${x} 208L${x + 26} 228V306Z`, C.sand), path(`M${x} 208L${x + 26} 228V306H${x}Z`, C.stone), rect(x - 32, 300, 64, 10, C.stone));
  // Light on the water.
  const r = dice(8);
  for (let i = 0; i < 70; i++) out.push(rect(r.between(-40, W), r.between(312, 590), r.between(30, 110), 4, r.next() < 0.6 ? C.haze : C.blue, 2));
  for (const [x, y, w] of [[640, 312, 96], [656, 326, 66], [632, 342, 60]]) out.push(rect(x, y, w, 6, C.honey, 3));

  // Parapet.
  out.push(rect(0, 608, W, 192, C.sand), rect(0, 608, W, 18, C.cream), rect(0, 626, W, 8, C.stone));
  for (const [y, shift] of [[634, 40], [700, 150], [766, 70]]) {
    out.push(rect(0, y + 62, W, 4, C.stone));
    for (const x of range(7, (i) => shift + i * 214)) out.push(rect(x, y, 4, 62, C.stone));
  }

  // Two boxes, open.
  const box = (x, w, seed) => {
    const q = dice(seed);
    const parts = [];
    // Lid, propped up like a little roof, prints pegged under it.
    parts.push(rect(x + 14, 330, 9, 90, C.night), rect(x + w - 23, 330, 9, 90, C.night));
    parts.push(path(`M${x - 18} 344L${x + 8} 300H${x + w - 8}L${x + w + 18} 344Z`, C.sage), rect(x - 18, 344, w + 36, 14, C.pine), path(`M${x + w - 60} 300H${x + w - 8}L${x + w + 18} 344H${x + w - 42}Z`, C.pine, { opacity: 0.55 }));
    parts.push(rect(x, 358, w, 210, C.night));
    // Back row: prints and covers facing us, plain shapes.
    const covers = [
      (a, b2, cw, ch) => [rect(a, b2, cw, ch, C.cream), circle(a + cw / 2, b2 + ch * 0.4, cw * 0.27, C.terra), rect(a, b2 + ch * 0.68, cw, ch * 0.32, C.navy)],
      (a, b2, cw, ch) => [rect(a, b2, cw, ch, C.terra), rect(a + 9, b2 + 9, cw - 18, ch - 18, "none", 0, { stroke: C.cream, "stroke-width": 3 }), circle(a + cw / 2, b2 + ch / 2, cw * 0.17, C.cream)],
      (a, b2, cw, ch) => [rect(a, b2, cw, ch, C.honey), path(`M${a} ${b2 + ch}L${a + cw * 0.4} ${b2 + ch * 0.42}L${a + cw * 0.62} ${b2 + ch * 0.7}L${a + cw * 0.78} ${b2 + ch * 0.52}L${a + cw} ${b2 + ch}Z`, C.sage)],
      (a, b2, cw, ch) => [rect(a, b2, cw, ch, C.steel), path(`M${a} ${b2 + ch * 0.6}C${a + cw * 0.3} ${b2 + ch * 0.45} ${a + cw * 0.6} ${b2 + ch * 0.8} ${a + cw} ${b2 + ch * 0.6}V${b2 + ch}H${a}Z`, C.cream), circle(a + cw * 0.7, b2 + ch * 0.26, cw * 0.13, C.honey)],
      (a, b2, cw, ch) => [rect(a, b2, cw, ch, C.plum), rect(a + cw * 0.18, b2 + ch * 0.2, cw * 0.64, 6, C.blush), rect(a + cw * 0.18, b2 + ch * 0.72, cw * 0.64, 6, C.blush), circle(a + cw / 2, b2 + ch * 0.48, cw * 0.15, C.blush)],
    ];
    let a = x + 16;
    let k = Math.floor(q.between(0, 5));
    while (a < x + w - 60) {
      parts.push(covers[k % covers.length](a, 374, 62, 82));
      a += 74;
      k += 1;
    }
    // Front row: spines, packed.
    let last = "";
    let sx = x + 12;
    while (sx < x + w - 26) {
      const bw = Math.min(q.between(15, 30), x + w - 12 - sx);
      const bh = q.between(66, 92);
      let tone = q.pick([C.terra, C.cream, C.gold, C.navy, C.moss, C.coral, C.brick, C.haze, C.honey, C.stone]);
      while (tone === last) tone = q.pick([C.terra, C.cream, C.gold, C.navy, C.moss, C.coral, C.brick, C.haze, C.honey]);
      last = tone;
      parts.push(rect(sx, 556 - bh, bw - 1.5, bh, tone, 2), rect(sx + bw - 6, 556 - bh, 4.5, bh, C.ink, 0, { opacity: 0.14 }));
      if (q.next() < 0.5) parts.push(rect(sx, 556 - bh + 12, bw - 1.5, 4, C.ink, 0, { opacity: 0.35 }));
      sx += bw;
    }
    // The box itself, with its iron straps.
    parts.push(rect(x - 8, 544, w + 16, 82, C.pine, 3), rect(x - 8, 544, w + 16, 12, C.sage, 3), rect(x - 8, 614, w + 16, 12, C.forest, 3));
    for (const t of [0.16, 0.84]) parts.push(rect(x + w * t - 8, 544, 16, 82, C.forest), circle(x + w * t, 566, 3.5, C.moss), circle(x + w * t, 604, 3.5, C.moss));
    parts.push(rect(x + w / 2 - 17, 556, 34, 24, C.gold, 3), circle(x + w / 2, 568, 4, C.bark));
    parts.push(rect(x + 6, 626, w - 12, 12, C.ink, 0, { opacity: 0.16 }));
    return parts;
  };
  out.push(at(0, 46, [box(-60, 336, 2), box(316, 336, 5), box(692, 336, 9), box(1068, 336, 4)]));

  // A plane tree leans in.
  const leaf = (x, y, k, a, tone, vein) => group([path("M0 -30L9 -14L26 -20L20 -3L34 8L14 14L10 30L0 22L-10 30L-14 14L-34 8L-20 -3L-26 -20L-9 -14Z", tone), line("M0 34V-16M0 6L16 -6M0 6L-16 -6", vein, 2.5)], { transform: `translate(${x} ${y}) rotate(${a}) scale(${k})` });
  out.push(path("M1280 -10V20C1160 10 1040 24 900 4L904 -10Z", C.bark), path("M300 -10C420 22 520 14 640 -10Z", C.bark));
  const f = dice(17);
  for (let i = 0; i < 58; i++) {
    const right = i % 5 !== 0;
    const x = right ? f.between(840, 1290) : f.between(300, 640);
    const reach = right ? 24 + ((x - 840) / 450) * 96 : 40;
    out.push(leaf(x, f.between(-14, reach), f.between(0.62, 1.02), f.between(-70, 70), f.pick([C.sage, C.moss, C.pine, C.leaf]), C.forest));
  }
  return out;
}

/** Atelier d'Écriture: the desk from above. */
function desk() {
  const out = [rect(0, 0, W, H, C.terra)];
  for (const y of range(5, (i) => 96 + i * 168)) out.push(rect(0, y, W, 4, C.brick, 0, { opacity: 0.55 }));
  const table = out.splice(0);
  const dark = { opacity: 0.26 };

  // Letter with its striped border, half under the notebook.
  const letter = [rect(-150, -100, 300, 200, C.white, 4)];
  const band = [];
  for (let i = -14; i < 26; i++) band.push(poly([[-170 + i * 20, -100], [-160 + i * 20, -100], [-172 + i * 20, -86], [-182 + i * 20, -86]], i % 2 ? C.terra : C.blue), poly([[-170 + i * 20, 86], [-160 + i * 20, 86], [-172 + i * 20, 100], [-182 + i * 20, 100]], i % 2 ? C.blue : C.terra));
  letter.push(clipped(rect(-150, -100, 300, 200, "#000", 4), band));
  letter.push(rect(78, -72, 54, 64, C.sand), rect(83, -67, 44, 54, C.haze), circle(105, -46, 11, C.honey), path("M83 -30C94 -42 104 -40 112 -32S122 -30 127 -34V-13H83Z", C.sage), rect(-110, 6, 130, 7, C.stone, 3), rect(-110, 26, 170, 7, C.stone, 3), rect(-110, 46, 96, 7, C.stone, 3));
  out.push(group([group(rect(-150, -100, 300, 200, C.ink, 4), { transform: "translate(10 14)", ...dark }), letter], { transform: "translate(912 188) rotate(11)" }));

  // Coffee.
  out.push(circle(474, 196, 104, C.ink, dark), circle(460, 178, 104, C.white), circle(460, 178, 82, C.sand), circle(464, 182, 62, C.stone), line("M506 138L532 112", C.stone, 19), line("M502 134L528 108", C.white, 19), circle(460, 178, 60, C.white), circle(460, 178, 48, C.bark), path("M424 160C436 138 468 130 490 142C470 144 444 152 432 176C424 174 422 166 424 160Z", C.wood));

  // Notebook.
  const page = [
    rect(-292, -196, 584, 392, C.navy, 16),
    rect(-280, -186, 278, 372, C.white, 6),
    rect(2, -186, 278, 372, C.white, 6),
    path("M-2 -186H-34C-20 -182 -8 -176 -2 -168Z", C.cream),
    rect(-40, -186, 38, 372, C.cream), rect(2, -186, 30, 372, C.cream), rect(-3, -190, 6, 380, C.stone),
  ];
  for (const y of range(11, (i) => -138 + i * 29)) page.push(rect(-268, y, 214, 2.5, C.haze), rect(48, y, 220, 2.5, C.haze));
  page.push(rect(-236, -186, 2.5, 372, C.coral), rect(80, -186, 2.5, 372, C.coral));
  // A line of loops, as in a first writing lesson.
  const loops = (x, y, count, w, h) => {
    let p = `M${x} ${y}`;
    for (let i = 0; i < count; i++) p += `c${w * 0.7} ${-h * 0.12} ${w * 1.05} ${-h} ${w * 0.55} ${-h}s${-w * 0.35} ${h} ${w * 0.45} ${h}`;
    return p;
  };
  page.push(line(loops(-222, -110, 8, 19, 30), C.navy, 4), line(loops(-222, -52, 8, 19, 30), C.navy, 4), line(loops(-222, 6, 4, 19, 30), C.navy, 4), line(loops(94, -110, 8, 19, 30), C.navy, 4), line(loops(94, -52, 5, 19, 30), C.navy, 4));
  page.push(path("M150 186V214L162 204L174 214V186Z", C.gold));
  out.push(group([group(rect(-292, -196, 584, 392, C.ink, 16), { transform: "translate(18 18)", ...dark }), page], { transform: "translate(652 452) rotate(-7)" }));

  // Ink and its cap.
  out.push(rect(388, 634, 128, 128, C.ink, 26, dark), rect(374, 616, 128, 128, C.navy, 26), clipped(rect(374, 616, 128, 128, "#000", 26), [poly([[374, 616], [502, 616], [438, 680]], C.blue), poly([[374, 616], [374, 744], [438, 680]], C.blue, { opacity: 0.6 }), poly([[374, 744], [502, 744], [438, 680]], C.deep)]), circle(438, 680, 42, C.deep), circle(438, 680, 39, C.haze), circle(438, 680, 30, C.night), path("M416 674C418 662 428 656 438 656C430 662 425 668 424 676Z", C.steel), circle(560, 716, 34, C.ink, dark), circle(550, 702, 34, C.gold), circle(550, 702, 24, C.ochre), circle(546, 698, 20, C.honey));

  // Fountain pen, about to go on writing.
  const pen = [path("M26 -15H-135A15 15 0 0 0 -135 15H26Z", C.sage), path("M-150 0A15 15 0 0 0 -135 15H26V0Z", C.pine), rect(-6, -16, 12, 32, C.gold), rect(26, -13, 74, 26, C.sage), rect(26, 0, 74, 13, C.pine), rect(96, -12, 8, 24, C.gold), path("M104 -11C124 -11 142 -5 158 0C142 5 124 11 104 11Z", C.gold), path("M104 0H158C142 5 124 11 104 11Z", C.ochre), line("M122 0H152", C.bark, 2), circle(120, 0, 3, C.bark), rect(-132, -21, 92, 7, C.gold, 3.5)];
  const lying = "rotate(152) scale(1.22 -1.22)";
  out.push(group(path("M104 -11V-15H-135A15 15 0 0 0 -135 15H104V11C124 11 142 5 158 0C142 -5 124 -11 104 -11Z", C.ink), { transform: `translate(938 522) ${lying}`, ...dark }), group(pen, { transform: `translate(926 506) ${lying}` }));

  // Pencil and a branch of eucalyptus.
  const pencil = [rect(-150, -10, 250, 20, C.gold), rect(-150, -3, 250, 13, C.ochre), rect(-150, -3, 250, 6, C.honey), rect(-172, -10, 24, 20, C.haze), rect(-196, -10, 26, 20, C.coral, 5), path("M100 -10L138 0L100 10Z", C.sand), path("M124 -3.7L138 0L124 3.7Z", C.ink)];
  out.push(group([group(path("M-196 -10H100L138 0L100 10H-196Z", C.ink), { transform: "translate(8 14)", ...dark }), pencil], { transform: "translate(872 712) rotate(-14)" }));
  const branch = sprig(300, { pairs: 7, size: 0.17, stem: C.forest, leaf: C.sage, light: C.moss });
  out.push(group([group(sprig(300, { pairs: 7, size: 0.17, stem: C.ink, leaf: C.ink, light: C.ink }), { transform: "translate(14 8)", ...dark }), branch], { transform: "translate(1064 660) rotate(18)" }));
  out.push(group([group(sprig(280, { pairs: 6, size: 0.18, stem: C.ink, leaf: C.ink, light: C.ink }), { transform: "translate(10 14)", ...dark }), sprig(280, { pairs: 6, size: 0.18, stem: C.forest, leaf: C.sage, light: C.moss })], { transform: "translate(256 560) rotate(-12)" }));
  return [table, group(out, { transform: "translate(70 28) scale(0.93)" })];
}

/** Voyage en Train: a compartment, and Provence going by. */
function train() {
  const out = [rect(0, 0, W, H, C.brick), rect(0, 0, W, 60, C.wine)];
  const win = [340, 108, 656, 420, 58];
  const view = [rect(300, 60, 740, 520, C.butter), rect(300, 60, 740, 110, C.sky), path("M300 150C420 176 520 140 680 162S920 184 1040 150V190H300Z", C.butter), path("M300 158C420 184 520 148 680 170S920 192 1040 158V120H300Z", C.sky), circle(812, 236, 56, C.white)];
  view.push(path("M400 214H520C526 200 508 194 498 198C492 180 462 180 456 196C444 190 428 196 430 206C416 202 404 206 400 214Z", C.white));
  view.push(path("M300 330C360 292 420 262 490 268S600 318 668 316S830 254 900 262S1010 306 1040 318V420H300Z", C.lilac));
  view.push(path("M300 356C390 322 450 318 540 340S700 352 790 330S960 318 1040 348V430H300Z", C.moss));
  // Village on its hill.
  view.push(path("M620 392C700 386 730 326 806 314S900 316 940 332S1020 356 1040 366V420H620Z", C.sage));
  for (const [x, y, w, h] of [[790, 318, 34, 26], [820, 306, 40, 34], [880, 312, 36, 30], [912, 324, 34, 24]]) view.push(rect(x, y, w, h, C.cream), rect(x + w * 0.62, y, w * 0.38, h, C.stone), path(`M${x - 4} ${y}L${x + 5} ${y - 12}H${x + w - 5}L${x + w + 4} ${y}Z`, C.terra), rect(x + 7, y + 9, 6, 9, C.navy));
  view.push(rect(856, 268, 24, 62, C.cream), rect(870, 268, 10, 62, C.stone), path("M852 268L868 238L884 268Z", C.terra), rect(864, 280, 8, 13, C.navy, 4));
  // Lavender: rows that meet far away.
  view.push(rect(300, 388, 740, 200, C.leaf));
  const vx = 560;
  const vy = 372;
  for (let i = -16; i <= 16; i++) {
    const a = vx + i * 74;
    view.push(poly([[vx + i * 7, 390], [vx + i * 7 + 4.5, 390], [a + 46, 590], [a, 590]], C.lavender), poly([[vx + i * 7 + 3, 390], [vx + i * 7 + 4.5, 390], [a + 46, 590], [a + 28, 590]], C.plum));
  }
  view.push(rect(300, 384, 740, 9, C.sage));
  view.push(at(400, 402, cypress(112, 34, C.pine, C.forest)), at(434, 398, cypress(82, 27, C.pine, C.forest)), at(720, 396, cypress(96, 30, C.pine, C.forest)), at(958, 404, cypress(124, 36, C.pine, C.forest)));
  view.push(rect(742, 372, 56, 26, C.white), rect(778, 372, 20, 26, C.stone), path("M736 372L750 356H792L804 372Z", C.terra));

  const [x, y, w, h, r] = win;
  out.push(rect(x - 30, y - 30, w + 60, h + 60, C.wine, r + 26), rect(x - 20, y - 20, w + 40, h + 40, C.gold, r + 18), rect(x - 12, y - 12, w + 24, h + 24, C.cream, r + 10));
  out.push(clipped(rect(x, y, w, h, "#000", r), [view, poly([[x + 60, y + h], [x + 300, y], [x + 392, y], [x + 152, y + h]], C.white, { opacity: 0.16 }), poly([[x + 178, y + h], [x + 418, y], [x + 440, y], [x + 200, y + h]], C.white, { opacity: 0.16 })]));

  // Rack with a suitcase and a hat box.
  out.push(rect(0, 60, W, 9, C.gold), rect(0, 66, W, 4, C.ochre));
  out.push(rect(392, -40, 236, 98, C.tan, 10), rect(430, -40, 16, 98, C.wood), rect(574, -40, 16, 98, C.wood), rect(392, 8, 236, 6, C.wood, 0, { opacity: 0.5 }), rect(500, 18, 22, 16, C.gold, 3));
  out.push(rect(668, -40, 170, 98, C.sage, 14), rect(668, -2, 170, 12, C.pine), rect(864, -40, 128, 98, C.navy, 8), rect(864, 24, 128, 8, C.gold));

  // Wood under the window, the table with a book and a cup.
  out.push(rect(0, 590, W, 210, C.wine), rect(0, 590, W, 8, C.gold));

  // Two seats that face each other, seen from the side: shell, upholstery, a cloth over the head, an arm of wood.
  const back = "M58 806L24 368C20 330 42 306 78 306H112C146 306 168 326 172 360L212 660V806Z";
  const cushion = "M96 640H372A42 42 0 0 1 372 724H96Z";
  const seat = [
    rect(112, 716, 254, 90, C.night), rect(112, 716, 254, 14, C.ink, 0, { opacity: 0.35 }),
    path(cushion, C.blue), clipped(`<path d="${cushion}"/>`, [rect(90, 688, 330, 40, C.navy)]),
    path(back, C.navy, { transform: "translate(-15 0)" }),
    clipped(`<path d="${back}"/>`, [rect(0, 300, 240, 510, C.blue), line("M30 516C90 530 150 530 206 512M36 596C96 610 160 610 218 592", C.navy, 5), rect(0, 300, 240, 138, C.navy, 0, { opacity: 0.55 }), rect(0, 300, 240, 126, C.cream), rect(0, 404, 240, 5, C.stone)]),
    rect(316, 566, 18, 76, C.wood), rect(142, 548, 214, 24, C.tan, 12), path("M142 560H356A12 12 0 0 1 344 572H154A12 12 0 0 1 142 560Z", C.wood),
  ];
  out.push(group(seat, { transform: "translate(66 0)" }), group(seat, { transform: "translate(1270 0) scale(-1 1)" }));
  out.push(rect(548, 612, 240, 17, C.tan, 6), rect(548, 621, 240, 8, C.wood, 4), rect(658, 629, 20, 171, C.gold), rect(669, 629, 9, 171, C.ochre));
  out.push(at(614, 612, openBook(118, { cover: C.terra })), at(732, 612, cup(66, { band: C.sage })));
  return out;
}

export const SCENES = {
  "cafe-matinal": cafe,
  bibliotheque: library,
  fenetre: rooftops,
  marche: market,
  jardin: garden,
  bouquinistes: booksellers,
  atelier: desk,
  train,
};

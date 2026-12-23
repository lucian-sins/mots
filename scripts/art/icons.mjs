// The 16 icons people choose for a group, a class or a deck: 64 × 64, on nothing.
import { C, at, circle, clipped, ellipse, group, line, path, poly, range, rect } from "./kit.mjs";
import { croissant } from "./things.mjs";

const book = (x, y, w, h, tone, dark, flip = false) => [
  rect(x, y, w, h, tone, 2.2),
  flip ? rect(x, y + 2.4, w - 7, h - 4.8, C.white) : rect(x + 7, y + 2.4, w - 7, h - 4.8, C.white),
  rect(flip ? x : x + 7, y + h * 0.5 - 0.5, w - 7, 1.1, C.stone),
  flip ? rect(x + w - 7.5, y, 7.5, h, dark, 2.2) : rect(x, y, 7.5, h, dark, 2.2),
];

export const ICONS = {
  "book-open": () => [
    path("M5 16.5C14 13.5 24.5 14.5 32 19.5C39.5 14.5 50 13.5 59 16.5V52C50 49 39.5 50 32 54.5C24.5 50 14 49 5 52Z", C.terra),
    path("M8.5 13C16.5 10.8 25.5 12 32 16.5V50C25.5 46 16.5 45 8.5 47Z", C.white),
    path("M55.5 13C47.5 10.8 38.5 12 32 16.5V50C38.5 46 47.5 45 55.5 47Z", C.cream),
    path("M32 16.5V50C30 48.8 28 47.9 26 47.2V13.6C28.2 14.3 30.2 15.3 32 16.5Z", C.sand),
    line("M13.5 20.5C17 20 20 20.3 22.5 21.1M13.5 27.5C17 27 20 27.3 22.5 28.1M13.5 34.5C17 34 20 34.3 22.5 35.1M50.5 27.5C47 27 44 27.3 41.5 28.1M50.5 34.5C47 34 44 34.3 41.5 35.1", C.stone, 2),
    path("M44 11.4H50V24.5L47 21.8L44 24.5Z", C.sage),
  ],
  books: () => [book(8, 41, 46, 13, C.terra, C.brick), book(12, 27, 42, 13, C.sage, C.pine, true), book(10, 13, 40, 13, C.gold, C.ochre)],
  pen: () =>
    group(
      [
        rect(-6.5, -29, 13, 21, C.terra, 6), path("M0 -29H0.5C3.8 -29 6.5 -26.3 6.5 -23V-8H0Z", C.brick),
        rect(-6.5, -10, 13, 3.6, C.gold), rect(-5.8, -6.4, 11.6, 18, C.terra), rect(0, -6.4, 5.8, 18, C.brick), rect(-5, 11.6, 10, 3, C.gold),
        path("M-4.5 14.6H4.5C5 20 2.5 26 0 31C-2.5 26 -5 20 -4.5 14.6Z", C.honey), path("M0 14.6H4.5C5 20 2.5 26 0 31Z", C.ochre), line("M0 20V28", C.bark, 1.2), circle(0, 19.5, 1.3, C.bark),
        rect(-9, -24, 2.8, 15, C.gold, 1.4),
      ],
      { transform: "translate(32 32) rotate(42)" },
    ),
  croissant: () => at(32, 33, croissant(60)),
  coffee: () => [
    ellipse(30, 50, 25, 5, C.sage), ellipse(30, 48.5, 25, 5, C.moss),
    line("M46 24.5h3.5a7 7 0 0 1 0 14H45", C.terra, 4.2),
    path("M11 18H48V29C48 40.5 41 48 29.5 48S11 40.5 11 29Z", C.terra),
    path("M38 18H48V29C48 40.5 41 48 29.5 48C36.5 42 39 31 38 18Z", C.brick),
    ellipse(29.5, 18, 18.5, 4.8, C.white), ellipse(29.5, 18.4, 15.5, 3.5, C.bark),
  ],
  baguette: () =>
    group(
      [
        path("M-28 0C-28 -7 -22 -9.5 -14 -9.5H14C22 -9.5 28 -7 28 0S22 9.5 14 9.5H-14C-22 9.5 -28 7 -28 0Z", C.gold),
        path("M-28 0C-28 7 -22 9.5 -14 9.5H14C22 9.5 28 7 28 0C26 4 20 4.5 14 4.5H-14C-20 4.5 -26 4 -28 0Z", C.ochre),
        [-15, -5, 5, 15].map((x) => path(`M${x - 5} 3.5C${x - 4} -3 ${x} -6.5 ${x + 5} -7C${x + 4} -1.5 ${x + 1} 2.5 ${x - 5} 3.5Z`, C.butter)),
      ],
      { transform: "translate(32 32) rotate(-42)" },
    ),
  beret: () => [
    line("M33 15C33 12.5 34 10.5 36 9.5", C.pine, 3.6),
    path("M6 33C7 22 19 14 33 14S59 21 59 32C59 39.5 51 43 40 44.5H20C11 43.5 5.5 39.5 6 33Z", C.sage),
    path("M59 32C59 39.5 51 43 40 44.5H22C38 42.5 50 34 51 20.5C56 23.5 59 27.5 59 32Z", C.pine),
    path("M11 31C13 24 20 19 28 18C22 22 18.5 27 18 33C15 33.5 11.5 33 11 31Z", C.moss),
    path("M16 42.5C26 46 38 46 47.5 42.5L46.5 48.5C37.5 52 26.5 52 17 48.5Z", C.terra),
  ],
  bubbles: () => [
    path("M29 24H51C55.4 24 59 27.6 59 32V40C59 44.4 55.4 48 51 48H50V56L41 48H29C24.6 48 21 44.4 21 40V32C21 27.6 24.6 24 29 24Z", C.sage),
    path("M14 8H38C43 8 47 12 47 17V27C47 32 43 36 38 36H25L15 44V36H14C9 36 5 32 5 27V17C5 12 9 8 14 8Z", C.terra),
    [16, 26, 36].map((x) => circle(x, 22, 2.9, C.white)),
  ],
  globe: () => [
    line("M46.5 8.5A24.5 24.5 0 0 1 36 52", C.gold, 3.6),
    rect(29, 50, 7, 5, C.ochre), path("M19 58C19 55 23 53.5 32 53.5S45 55 45 58Z", C.gold),
    clipped(circle(30, 28, 20, "#000"), [
      circle(30, 28, 20, C.steel),
      path("M8 14C16 8 24 9 28 13C31 16 27 18 25 21C22 25 17 23 15 27C13 31 18 33 19 37C20 42 15 46 12 44C4 38 3 20 8 14Z", C.moss),
      path("M36 10C43 11 50 16 52 24C48 23 46 26 42 25C38 24 34 21 34 17C34 14 33 11 36 10Z", C.moss),
      path("M33 31C38 29 44 31 45 35C45 40 40 47 36 48C32 46 33 42 31 39C29 36 29.5 32.5 33 31Z", C.moss),
      path("M50 28A20 20 0 0 1 14 40C24 45 40 40 43 12A20 20 0 0 1 50 28Z", C.deep, { opacity: 0.2 }),
    ]),
  ],
  bicycle: () => [
    [14.5, 49.5].map((x) => [circle(x, 42, 11, "none", { stroke: C.ink, "stroke-width": 3 }), circle(x, 42, 2, C.ink)]),
    line("M14.5 42L24 24.5H43.5L31 42H14.5M31 42L22 20.5M49.5 42L41.5 18.5", C.terra, 3.2),
    line("M41.5 18.5C41.5 16.5 43.5 15.5 46 16", C.ink, 3), line("M17.5 19.5H26", C.ink, 4),
    circle(31, 42, 3.2, C.gold),
    path("M46 19H57L55 28H48Z", C.gold), rect(45, 18, 13, 3, C.ochre, 1.2),
  ],
  cafe: () => [
    line("M32 30V54M32 53L25 57M32 53L39 57", C.pine, 3),
    rect(18, 26, 28, 4.6, C.terra, 2.3),
    line("M9 13C7.5 22 9 30 11 36M11 36L8 56M20.5 37L22 56", C.sage, 3), rect(9, 34, 14, 4, C.terra, 2),
    line("M55 13C56.5 22 55 30 53 36M53 36L56 56M43.5 37L42 56", C.sage, 3), rect(41, 34, 14, 4, C.terra, 2),
    path("M27 17.5H36C36 22.5 34.5 25 31.5 25S27 22.5 27 17.5Z", C.gold), line("M36 19c2.6-.4 2.6 3.2-.6 3", C.gold, 1.7),
  ],
  bulb: () => [
    path("M32 6C20.5 6 12 14.5 12 25.5C12 33 16 37.5 19.5 41.5C21.5 44 22.5 46 22.5 48.5H41.5C41.5 46 42.5 44 44.5 41.5C48 37.5 52 33 52 25.5C52 14.5 43.5 6 32 6Z", C.honey),
    path("M38 6.9C46.5 9.3 52 16.5 52 25.5C52 33 48 37.5 44.5 41.5C42.5 44 41.5 46 41.5 48.5H35C35 38 45 32 38 6.9Z", C.gold),
    line("M20 24C20.5 18.5 24 14.8 29 13.8", C.white, 3), line("M27 31L32 35.5L37 31M32 35.5V48", C.ochre, 2.4),
    rect(23, 48.5, 18, 3.8, C.pine, 1.9), rect(24.5, 53, 15, 3.6, C.sage, 1.8), rect(28, 57, 8, 2.6, C.pine, 1.3),
  ],
  // 14 July: rockets over the river (it used to be a handful of sparkles).
  sparkles: () => {
    const burst = (x, y, r, tone, core, rays) => [
      range(rays, (i) => {
        const a = (Math.PI * 2 * i) / rays + 0.2;
        return [line(`M${x + Math.cos(a) * r * 0.36} ${y + Math.sin(a) * r * 0.36}L${x + Math.cos(a) * r * 0.74} ${y + Math.sin(a) * r * 0.74}`, tone, r * 0.13), circle(x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.095, core)];
      }),
      circle(x, y, r * 0.14, core),
    ];
    return [burst(26, 26, 22, C.terra, C.gold, 12), burst(48, 48, 12.5, C.sage, C.gold, 10)];
  },
  headphones: () => [
    line("M11 40V31C11 18.5 20 10 32 10S53 18.5 53 31V40", C.pine, 5),
    rect(6, 33, 13, 22, C.terra, 6), path("M13 33H13.5C16.5 33 19 35.5 19 38.5V49.5C19 52.5 16.5 55 13.5 55H13Z", C.brick), rect(18, 35, 5, 18, C.gold, 2.5),
    rect(45, 33, 13, 22, C.terra, 6), path("M52 33H52.5C55.5 33 58 35.5 58 38.5V49.5C58 52.5 55.5 55 52.5 55H52Z", C.brick), rect(41, 35, 5, 18, C.gold, 2.5),
  ],
  glasses: () => [
    circle(18, 35, 11.5, C.sky), circle(46, 35, 11.5, C.sky),
    path("M10.5 37L20 26.5L24.5 28L12.5 41ZM38.5 37L48 26.5L52.5 28L40.5 41Z", C.white, { opacity: 0.85 }),
    circle(18, 35, 11.5, "none", { stroke: C.terra, "stroke-width": 4 }), circle(46, 35, 11.5, "none", { stroke: C.terra, "stroke-width": 4 }),
    line("M29 33C30.5 31 33.5 31 35 33", C.terra, 4), line("M6.5 33L4 27.5M57.5 33L60 27.5", C.brick, 4),
  ],
  map: () => [
    poly([[5, 15], [23, 9], [23, 49], [5, 55]], C.cream), poly([[23, 9], [41, 15], [41, 55], [23, 49]], C.sand), poly([[41, 15], [59, 9], [59, 49], [41, 55]], C.cream),
    clipped("<polygon points=\"5,15 23,9 41,15 59,9 59,49 41,55 23,49 5,55\"/>", [path("M0 40C10 34 14 44 23 42C27 46 24 52 26 60H0Z", C.leaf), path("M41 5C46 14 54 16 64 14V0H41Z", C.haze), path("M41 60C44 48 52 46 64 50V64H41Z", C.leaf)]),
    line("M12 26C18 22 22 28 27 30S34 40 40 38C43 37 44.5 34 45.5 32", C.terra, 2.6, { "stroke-dasharray": "0.1 5.2" }), circle(12, 26, 2.8, C.pine),
    path("M47.5 32C43 26.5 40.5 23.5 40.5 19.5A7 7 0 0 1 54.5 19.5C54.5 23.5 52 26.5 47.5 32Z", C.terra), circle(47.5, 19.5, 2.7, C.white),
  ],
};

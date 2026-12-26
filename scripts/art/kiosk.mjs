// The kiosk: one small picture for each ready-made deck (64 × 64, on nothing), and the stand itself (120 × 104), which
// looks like the ones of the language that is being learnt.
import { C, at, circle, clipped, ellipse, group, line, path, poly, range, rect } from "./kit.mjs";
import { ICONS } from "./icons.mjs";

/** Somebody from the chest up, around the middle of the face. */
const person = (x, y, s, skin, hair, top, shade, long = false) =>
  at(x, y, [
    long ? path("M-9 -1C-9 -8 -5 -11 0 -11S9 -8 9 -1V12H-9Z", hair) : "",
    path("M-14 26C-14 14 -8 10 0 10S14 14 14 26Z", top), path("M4 10.3C10 11.2 14 15 14 26H7C8 20 7 14 4 10.3Z", shade),
    rect(-3, 5, 6, 7.5, skin, 2.5), circle(0, 0, 8, skin),
    path(long ? "M-8.6 1C-8.6 -7.5 -5 -10.4 0 -10.4S8.6 -7.5 8.6 1C5 0 1.5 -2.6 0.5 -5.6C-1 -2.6 -5 0 -8.6 1Z" : "M-8.4 0.5C-9.4 -7.5 -5 -10.6 0.5 -10.6S9.4 -7 8.4 0.5C7.4 -3 5 -4.8 1 -4.8C-3.5 -4.8 -7 -3.4 -8.4 0.5Z", hair),
  ], `scale(${s})`);

const mask = (tone, shade, smile) => [
  path("M-15 -14C-6 -10.5 6 -10.5 15 -14C17.5 4 11 18.5 0 21.5C-11 18.5 -17.5 4 -15 -14Z", tone),
  path("M15 -14C17.5 4 11 18.5 0 21.5C7.5 13 10 -1 7.5 -12C10 -12.5 12.6 -13.1 15 -14Z", shade),
  line(smile ? "M-9.5 -2C-8.6 -4.6 -5 -4.6 -4 -2M4 -2C5 -4.6 8.6 -4.6 9.5 -2" : "M-9.5 -4.4C-8.6 -2 -5 -2 -4 -4.4M4 -4.4C5 -2 8.6 -2 9.5 -4.4", C.ink, 2.4),
  smile ? path("M-8 5.5H8C7 11.5 3.5 13.8 0 13.8S-7 11.5 -8 5.5Z", C.ink) : line("M-6.5 13C-4.5 8 4.5 8 6.5 13", C.ink, 2.8),
];

export const KIOSK_ICONS = {
  // -- first steps --------------------------------------------------------------
  hello: ICONS.bubbles,
  calendar: () => [
    rect(7.4, 11, 49.2, 46, C.stone, 6), rect(8, 10, 48, 44, C.white, 6),
    path("M8 16C8 12.7 10.7 10 14 10H50C53.3 10 56 12.7 56 16V23.5H8Z", C.terra), path("M45 10H50C53.3 10 56 12.7 56 16V23.5H45Z", C.brick),
    [20, 44].map((x) => rect(x - 2, 5, 4, 11, C.ink, 2)),
    range(3, (j) => range(5, (i) => rect(13.8 + i * 7.9, 28.2 + j * 8.1, 5, 5, i === 2 && j === 1 ? C.sage : C.sand, 1.2))),
    circle(32.1, 38.8, 6, "none", { stroke: C.sage, "stroke-width": 2 }),
  ],
  colours: () => [
    [19, 32, 45].map((y) => line(`M9 ${y}H55`, C.tan, 2.4)),
    [[19, 3, C.terra, C.brick], [32, 4, C.gold, C.ochre], [45, 2, C.sage, C.pine]].map(([y, left, tone, dark]) =>
      range(5, (i) => { const x = i < left ? 14.6 + i * 7 : 49.4 - (4 - i) * 7; return [ellipse(x, y, 3.3, 5.6, tone), path(`M${x} ${y - 5.6}A3.3 5.6 0 0 1 ${x} ${y + 5.6}C${x + 1.6} ${y + 2} ${x + 1.6} ${y - 2} ${x} ${y - 5.6}Z`, dark)]; })),
    rect(5, 7, 54, 5.4, C.wood, 2.7), rect(5, 52, 54, 5.4, C.wood, 2.7), rect(5, 7, 5.4, 50.4, C.wood, 2.7), rect(53.6, 7, 5.4, 50.4, C.bark, 2.7),
  ],
  family: () => [
    person(20, 22, 1.12, C.blush, C.bark, C.sage, C.pine), person(45, 23, 1.08, "#c58a62", C.ink, C.gold, C.ochre, true),
    person(32.5, 38, 0.86, "#dba57e", C.wood, C.terra, C.brick),
  ],
  home: () => [
    rect(42.5, 9, 7, 15, C.brick, 1), rect(41.5, 8, 9, 3, C.wine, 1),
    path("M12 28H52V56H12Z", C.cream), path("M41 28H52V56H41Z", C.sand),
    path("M32 8L59 30.6C60.4 31.8 59.6 34 57.8 34H6.2C4.4 34 3.6 31.8 5 30.6Z", C.terra), path("M32 8L59 30.6C60.4 31.8 59.6 34 57.8 34H41C40 24 37 14 32 8Z", C.brick),
    path("M27 56V44A5 5 0 0 1 37 44V56Z", C.sage), circle(34.6, 49.5, 1.1, C.gold),
    [15.6, 41.4].map((x) => [rect(x, 40, 7.6, 8.6, C.blue, 1), rect(x + 3.3, 40, 1, 8.6, C.white), rect(x - 0.8, 48.2, 9.2, 2, C.tan, 1)]),
    rect(7, 55.4, 50, 3.2, C.moss, 1.6),
  ],
  food: () => [
    path("M4 38L35 17C44 17.5 50 23 51 31V38Z", C.butter), path("M4 38H51V53C51 54.1 50.1 55 49 55H6C4.9 55 4 54.1 4 53Z", C.gold), path("M4 38H51V41H4Z", C.honey),
    [[13, 47, 3.4, 2.8], [23.5, 50.5, 2.3, 1.9], [30, 45.5, 2.7, 2.2]].map(([x, y, a, b]) => ellipse(x, y, a, b, C.ochre)), ellipse(33, 29, 3.4, 2, C.honey), ellipse(23, 33, 2.4, 1.4, C.honey),
    path("M47.5 36.5C44 33.4 34.5 34 34.5 44.5C34.5 53 41.5 59 47.5 56.6C53.5 59 60.5 53 60.5 44.5C60.5 34 51 33.4 47.5 36.5Z", C.terra),
    path("M51 35.4C56 34.8 60.5 37.6 60.5 44.5C60.5 53 53.5 59 47.5 56.6C55 53.5 56.5 43 51 35.4Z", C.brick), path("M39 44C39 41 40.4 39.2 42.6 38.6", "none", { stroke: C.coral, "stroke-width": 2.4, "stroke-linecap": "round" }),
    line("M47.6 36.5C47.4 33.6 48 31.4 49.4 29.8", C.bark, 2.2), path("M49 32.6C51 28.6 55 27.6 58.4 29C57 32.4 53 34.4 49 32.6Z", C.sage),
  ],
  restaurant: () => [
    line("M23 8.5c-2.2 2.4 2.2 4 0 6.4M41 8.5c-2.2 2.4 2.2 4 0 6.4", C.stone, 2.6),
    circle(32, 18.6, 3.7, C.gold), rect(28.6, 21, 6.8, 3.4, C.ochre, 1.7),
    path("M9 46C9 32 18.5 23.4 32 23.4S55 32 55 46Z", C.haze), path("M38 24C48.5 26 55 34 55 46H43C46 38 44.5 30 38 24Z", C.steel),
    line("M15.5 41C16.8 34.4 20.6 30.2 26 28.4", C.white, 3), rect(4, 45, 56, 5.4, C.blue, 2.7), path("M12 50.4H52C49.5 54 45.5 55.6 41 55.6H23C18.5 55.6 14.5 54 12 50.4Z", C.navy),
  ],
  city: () => [
    rect(6, 24, 17, 33, C.blush), path("M5 24L14.5 14L24 24Z", C.terra), rect(23, 15, 19, 42, C.terra), path("M22 15C22 9 27 6.5 32.5 6.5S43 9 43 15Z", C.pine), rect(36, 15, 6, 42, C.brick),
    rect(42, 29, 17, 28, C.honey), path("M41 29H60L57 22H44Z", C.steel), rect(54, 29, 5, 28, C.gold),
    [[9.5, 29], [16, 29], [9.5, 38], [16, 38]].map(([x, y]) => rect(x, y, 3.8, 5.4, C.navy, 0.6)), [[26.4, 20], [32.4, 20], [26.4, 30], [32.4, 30], [26.4, 40], [32.4, 40]].map(([x, y]) => rect(x, y, 3.6, 5.8, C.butter, 0.6)), [[45.4, 34], [51, 34], [45.4, 43], [51, 43]].map(([x, y]) => rect(x, y, 3.6, 5, C.white, 0.6)),
    rect(13.4, 48, 2.2, 9, C.bark), circle(14.5, 46, 6, C.sage), circle(13, 44.6, 3.8, C.moss), rect(4, 56, 56, 3, C.stone, 1.5),
  ],
  travel: () => [
    line("M23.5 18V11.5C23.5 9 25.2 7.4 27.6 7.4H36.4C38.8 7.4 40.5 9 40.5 11.5V18", C.bark, 3.8),
    rect(6, 17, 52, 37, C.terra, 6), path("M46 17H52C55.3 17 58 19.7 58 23V48C58 51.3 55.3 54 52 54H46Z", C.brick),
    rect(13, 17, 5.4, 37, C.gold), rect(45.6, 17, 5.4, 37, C.ochre), rect(12, 25, 7.4, 5, C.bark, 1), rect(44.6, 25, 7.4, 5, C.bark, 1),
    circle(32, 36, 9, C.sky), clipped(circle(32, 36, 9, "#000"), [path("M20 38C25 35.4 29 40 34 37.6S41 38 44 37V48H20Z", C.steel), path("M31 27.6V36.6H25.6Z", C.white), path("M32.6 29.6L37.6 36.6H32.6Z", C.gold), path("M25 37.6H39L36.6 41H27.4Z", C.ink)]),
    [14, 50].map((x) => rect(x - 3, 53, 6, 3.6, C.bark, 1.4)),
  ],
  clothes: () => {
    const shirt = "M22 8.5L6 17L11 30L17.5 27.4V54.4C17.5 55.8 18.7 57 20 57H44C45.3 57 46.5 55.8 46.5 54.4V27.4L53 30L58 17L42 8.5C39.5 14.4 24.5 14.4 22 8.5Z";
    return [
      path(shirt, C.stone), clipped(path(shirt, "#000"), [rect(0, 0, 64, 56, C.cream), range(7, (i) => rect(0, 17.5 + i * 5.6, 64, 2.5, C.blue)), path("M41 8H64V60H41C44.5 44 45 24 41 8Z", C.navy, { opacity: 0.16 })]),
      line("M22 8.5C24.5 14.4 39.5 14.4 42 8.5", C.blue, 2.6),
    ];
  },
  body: () => [
    group(rect(-4.2, -20, 8.4, 24, C.blush, 4.2), { transform: "translate(18.4 39.5) rotate(-48)" }),
    rect(17, 12, 7.6, 30, C.blush, 3.8), rect(25.4, 6.4, 7.6, 34, C.blush, 3.8), rect(33.8, 8.6, 7.6, 34, C.blush, 3.8), rect(42.2, 15, 7.2, 28, C.blush, 3.6),
    path("M17 28H49.4V38C49.4 46 44.5 51 37.5 51H29C22.5 51 17 45 17 38Z", C.blush), path("M43.4 28H49.4V38C49.4 46 44.5 51 37.5 51C42 47 43.6 40 43.4 28Z", C.coral, { opacity: 0.55 }),
    line("M25 18V28.6M33.4 14V28.6M41.8 18V28.6", C.coral, 1.5), line("M21.5 38.5C27 34.6 33 34.6 38.4 36.6M23.6 44C24.6 40.4 27 38 30 36.8", C.coral, 1.5),
    rect(24, 49, 19, 10, C.sage, 2.4), rect(24, 49, 19, 3, C.moss, 1.5),
  ],
  weather: () => [
    range(8, (i) => line(`M${24 + Math.cos(i * 0.7854) * 15} ${22 + Math.sin(i * 0.7854) * 15}L${24 + Math.cos(i * 0.7854) * 18.6} ${22 + Math.sin(i * 0.7854) * 18.6}`, C.gold, 3)), circle(24, 22, 11.4, C.honey),
    path("M19 46.5C12.6 46.5 8 42.4 8 36.8C8 31.6 12 27.8 17.2 27.4C19 21.4 24.6 18 30.6 18.6C36 19.2 40 22.4 41.6 27.2C42.8 26.8 44 26.6 45.2 26.6C51.4 26.6 56 31 56 36.6S51.4 46.5 45.2 46.5Z", C.haze),
    path("M41.6 27.2C42.8 26.8 44 26.6 45.2 26.6C51.4 26.6 56 31 56 36.6S51.4 46.5 45.2 46.5H33C43 44 46 35 41.6 27.2Z", C.steel), path("M13 36.4C13 33.6 15 31.8 17.8 31.6", "none", { stroke: C.white, "stroke-width": 2.6, "stroke-linecap": "round" }),
    line("M20 51.5L18 57M32 51.5L30 57M44 51.5L42 57", C.blue, 3.2),
  ],
  class: () => [
    line("M17 46L11.5 58.5M47 46L52.5 58.5", C.wood, 4.2), rect(5, 7, 54, 41, C.tan, 3), rect(9, 11, 46, 33, C.pine, 1.4), path("M46 11H53.6C54.4 11 55 11.6 55 12.4V42.6C55 43.4 54.4 44 53.6 44H36C44 34 48 22 46 11Z", C.forest, { opacity: 0.6 }),
    path("M15 36L22.5 20L30 36Z", "none", { stroke: C.white, "stroke-width": 2.4, "stroke-linejoin": "round" }), circle(42, 28, 7, "none", { stroke: C.butter, "stroke-width": 2.4 }),
    rect(7, 47, 50, 4, C.wood, 1.6), rect(33, 44.4, 9, 2.8, C.white, 1.2), rect(20, 44.4, 6, 2.8, C.coral, 1.2),
  ],
  animals: () => [
    line("M46 53C54 53.5 57.5 47 54.4 40.6", C.ochre, 5.4),
    path("M17 58C14.6 45 19 33 32 33S49.4 45 47 58Z", C.gold), path("M38 34C46.6 37 49 47 47 58H39.6C42 50 42 41 38 34Z", C.ochre), path("M25.6 58C24.4 50 27 44.6 32 44.6S39.6 50 38.4 58Z", C.cream),
    path("M16.4 9.6C16.6 8.2 18.2 7.6 19.2 8.6L25.6 14.6C29.6 13.2 34.4 13.2 38.4 14.6L44.8 8.6C45.8 7.6 47.4 8.2 47.6 9.6C48.8 16 49.4 21 48.8 26C47.8 33.8 41 38.6 32 38.6S16.2 33.8 15.2 26C14.6 21 15.2 16 16.4 9.6Z", C.gold),
    path("M41.6 11.6L44.8 8.6C45.8 7.6 47.4 8.2 47.6 9.6C48.8 16 49.4 21 48.8 26C47.8 33.8 41 38.6 32 38.6C40.4 34.4 44 22.6 41.6 11.6Z", C.ochre), path("M19.2 14L23.4 17.4L18.8 20.4ZM44.8 14L40.6 17.4L45.2 20.4Z", C.coral),
    [25, 39].map((x) => circle(x, 24.6, 2.4, C.ink)), path("M29.6 29H34.4L32 31.8Z", C.wine), line("M32 31.6V33M32 33C30.8 34.6 28.8 34.6 27.8 33.4M32 33C33.2 34.6 35.2 34.6 36.2 33.4", C.wine, 1.4), line("M20.4 29.6L12.4 28M20.4 32.2L13 33.6M43.6 29.6L51.6 28M43.6 32.2L51 33.6", C.bark, 1.2),
  ],
  verbs: () => [
    line("M18 51L13.4 57.4M46 51L50.6 57.4", C.bark, 4.4),
    [[-1, "translate(17 13.4) rotate(-38)", C.gold], [1, "translate(47 13.4) rotate(38)", C.ochre]].map(([, transform, tone]) => group([path("M-9 3.6A9 8.4 0 0 1 9 3.6Z", tone), rect(-1.4, -7.6, 2.8, 4, C.bark, 1.4)], { transform })), rect(29.8, 7, 4.4, 7, C.bark, 1.6),
    circle(32, 35, 21, C.terra), path("M32 14A21 21 0 0 1 32 56C43 50 46.6 26 32 14Z", C.brick), circle(32, 35, 16, C.white), path("M32 19A16 16 0 0 1 32 51C40 45.4 41.6 28 32 19Z", C.cream),
    range(12, (i) => circle(32 + Math.cos(i * 0.5236) * 13, 35 + Math.sin(i * 0.5236) * 13, i % 3 ? 0.8 : 1.5, C.ink)), line("M32 35L25 30.4M32 35L39.4 25.6", C.ink, 2.8), circle(32, 35, 2.2, C.terra),
  ],
  describe: () => [
    line("M42 42L55 55", C.bark, 8), line("M42 42L45.6 45.6", C.gold, 8), circle(27, 27, 19.4, C.sky),
    line("M27 31V43.4", C.sage, 2.6), path("M27 41C23 40.6 20.6 38.6 20 35.6C23.6 35.4 26.2 37.4 27 41ZM27 41C31 40.6 33.4 38.6 34 35.6C30.4 35.4 27.8 37.4 27 41Z", C.sage),
    range(6, (i) => group(ellipse(0, -7, 3.8, 5, i % 2 ? C.terra : C.coral), { transform: `translate(27 22.4) rotate(${i * 60})` })), circle(27, 22.4, 4, C.honey),
    path("M12.4 26C12.8 19.6 16.4 14.6 21.6 12.6", "none", { stroke: C.white, "stroke-width": 3, "stroke-linecap": "round" }), circle(27, 27, 19.4, "none", { stroke: C.ochre, "stroke-width": 4.6 }),
  ],

  // -- further on ----------------------------------------------------------------
  office: () => [
    [[7, C.sage, C.pine], [23, C.terra, C.brick]].map(([x, tone, dark]) => [rect(x, 9, 15, 47, tone, 2), rect(x + 11, 9, 4, 47, dark, 1.6), rect(x + 3, 15, 8.4, 13, C.white, 1), rect(x + 4.6, 18, 5.2, 1.5, C.stone), rect(x + 4.6, 21, 5.2, 1.5, C.stone), circle(x + 7.2, 45, 3.8, dark), circle(x + 7.2, 45, 2, C.paper)]),
    group([rect(0, 0, 14.4, 47, C.gold, 2), rect(10.6, 0, 3.8, 47, C.ochre, 1.6), rect(3, 6, 8, 13, C.white, 1), rect(4.4, 9, 5, 1.5, C.stone), rect(4.4, 12, 5, 1.5, C.stone), circle(7, 36, 3.8, C.ochre), circle(7, 36, 2, C.paper)], { transform: "translate(38.6 12.6) rotate(-12)" }),
    rect(3, 55.4, 58, 3.6, C.wood, 1.8),
  ],
  trekking: () => [
    path("M17.4 9H36.6L37 26C38 34 53 33.6 56.6 43.4L57.4 50H13.4V38C13.4 28 18.6 22 17.4 9Z", C.tan), path("M37 26C38 34 53 33.6 56.6 43.4L57.4 50H39C46 45 42 37 34 33Z", C.wood),
    path("M15.6 7.4H38.4C39.6 7.4 40.4 8.4 40.4 9.6C40.4 12.4 38.8 13.6 36.4 13.6H17.6C15.2 13.6 13.6 12.4 13.6 9.6C13.6 8.4 14.4 7.4 15.6 7.4Z", C.terra), path("M32 7.4H38.4C39.6 7.4 40.4 8.4 40.4 9.6C40.4 12.4 38.8 13.6 36.4 13.6H32Z", C.brick),
    line("M28.4 18.6H37M28.6 23.4H37M30 28.4L38 28M33.4 33.4L41.4 31", C.butter, 2.4), path("M13.4 38C20 37 24 41 24 50H13.4Z", C.bark),
    path("M12 49.4H58.4V54C58.4 55.6 57.2 56.8 55.6 56.8H51.6L49.8 54.8H44.6L42.8 56.8H36.6L34.8 54.8H29.6L27.8 56.8H14.6C13 56.8 12 55.6 12 54Z", C.ink),
  ],
  airport: () =>
    group(
      [
        path("M4 -7L28 9.6V15L4 7.4Z", C.brick), path("M-4 -7L-28 9.6V15L-4 7.4Z", C.terra), path("M3 16.4L12.4 23V27L2 24.4ZM-3 16.4L-12.4 23V27L-2 24.4Z", C.terra), rect(12.4, 0.6, 4, 8, C.ink, 2), rect(-16.4, 0.6, 4, 8, C.ink, 2),
        path("M0 -30C3.8 -27 5.4 -21.6 5.4 -16V17C5.4 21.6 2.4 27 0 28.6C-2.4 27 -5.4 21.6 -5.4 17V-16C-5.4 -21.6 -3.8 -27 0 -30Z", C.haze), path("M0 -30C3.8 -27 5.4 -21.6 5.4 -16V17C5.4 21.6 2.4 27 0 28.6C2.4 14 2.4 -14 0 -30Z", C.steel),
        path("M-3.4 -21.6C-2.4 -24.6 2.4 -24.6 3.4 -21.6L2.6 -19H-2.6Z", C.navy), rect(-1.1, 14, 2.2, 14, C.brick, 1.1),
      ],
      { transform: "translate(31 33.4) rotate(42)" },
    ),
  cooking: () => [
    group([rect(-2, -30, 4, 34, C.tan, 2), ellipse(0, -30, 5.4, 7.4, C.tan), ellipse(-1, -30.6, 3, 5, C.wood, { opacity: 0.5 })], { transform: "translate(38.4 36) rotate(22) scale(0.86)" }),
    line("M20 9c-2.4 2.8 2.4 4.8 0 7.6M30 7c-2.4 2.8 2.4 4.8 0 7.6", C.stone, 2.8),
    line("M9 33.6H4.6M55 33.6H59.4", C.bark, 5), path("M8.6 27H55.4V48C55.4 53 52 56.4 47 56.4H17C12 56.4 8.6 53 8.6 48Z", C.terra), path("M45 27H55.4V48C55.4 53 52 56.4 47 56.4H38C43.6 51 45.6 41 45 27Z", C.brick),
    rect(6.4, 22.4, 51.2, 6.6, C.wine, 3.2), ellipse(32, 24.4, 21, 2.6, C.honey), path("M15.4 36V45", "none", { stroke: C.coral, "stroke-width": 3.4, "stroke-linecap": "round" }),
  ],
  doctor: () => [
    line("M15.6 9.6H13.4C11.4 9.6 10 11 10 13V21.6C10 31 16 37 23.6 37S37.2 31 37.2 21.6V13C37.2 11 35.8 9.6 33.8 9.6H31.6", C.navy, 4.4), rect(13.6, 7, 6, 5.4, C.steel, 2.6), rect(27.6, 7, 6, 5.4, C.steel, 2.6),
    line("M23.6 37V43C23.6 51.4 29.6 56.4 37 56.4S50.4 51.4 50.4 43V38", C.navy, 4.4), circle(50.4, 30.6, 9, C.steel), path("M50.4 21.6A9 9 0 0 1 50.4 39.6C55 36 55 25.4 50.4 21.6Z", C.blue), circle(50.4, 30.6, 4.6, C.sky),
  ],
  feelings: () => [
    path("M32 57C14 44 5 34.4 5 23.4C5 14.4 11.8 8 19.8 8C25.4 8 29.8 10.8 32 15.4C34.2 10.8 38.6 8 44.2 8C52.2 8 59 14.4 59 23.4C59 34.4 50 44 32 57Z", C.terra), path("M46 8.2C53.2 9 59 15 59 23.4C59 34.4 50 44 32 57C46 41 52.6 25 46 8.2Z", C.brick),
    path("M12 24C12 18.6 15.2 15 20 14.6", "none", { stroke: C.coral, "stroke-width": 3.8, "stroke-linecap": "round" }),
  ],
  technology: () => [
    rect(10, 11, 44, 32, C.ink, 4), rect(13.4, 14.4, 37.2, 25, C.sky, 1.4), path("M44 14.4H49.2C50 14.4 50.6 15 50.6 15.8V38C50.6 38.8 50 39.4 49.2 39.4H37C42.6 32 45 23 44 14.4Z", C.haze),
    rect(17.4, 18.4, 13, 9, C.terra, 1.4), rect(17.4, 30, 13, 2, C.steel, 1), rect(17.4, 33.6, 9, 2, C.steel, 1), circle(40, 24.4, 5.4, C.gold), path("M40 19A5.4 5.4 0 0 1 45.4 24.4H40Z", C.sage),
    path("M4 43H60L57 50.4C56.4 52 55 53 53.4 53H10.6C9 53 7.6 52 7 50.4Z", C.stone), path("M44 43H60L57 50.4C56.4 52 55 53 53.4 53H40C42.4 50 43.8 46.6 44 43Z", C.tan), path("M25 43H39C39 45.4 37.8 46.6 36 46.6H28C26.2 46.6 25 45.4 25 43Z", C.tan),
  ],
  shopping: () => [
    line("M22 22V15.4C22 9.6 26.4 6 32 6S42 9.6 42 15.4V22", C.bark, 3.4),
    path("M12.4 19H51.6L55.4 53.6C55.7 56 54 58 51.6 58H12.4C10 58 8.3 56 8.6 53.6Z", C.gold), path("M43 19H51.6L55.4 53.6C55.7 56 54 58 51.6 58H42C45 45 45.4 31 43 19Z", C.ochre), circle(22, 25, 1.9, C.bark), circle(42, 25, 1.9, C.bark),
    group([path("M-7 -9H7L11 0L7 9H-7C-8.1 9 -9 8.1 -9 7V-7C-9 -8.1 -8.1 -9 -7 -9Z", C.terra), circle(6, 0, 1.7, C.butter), line("M-4.4 -3H1M-4.4 2H-0.6", C.blush, 2)], { transform: "translate(30 42) rotate(-24)" }),
  ],
  sports: () => {
    const at5 = (i, r) => [32 + Math.sin(i * 1.2566) * r, 32 - Math.cos(i * 1.2566) * r];
    const spot = (x, y, r, turn) => poly(range(5, (i) => [x + Math.sin(i * 1.2566 + turn) * r, y - Math.cos(i * 1.2566 + turn) * r]), C.ink);
    return [
      circle(32, 32, 26, C.stone), circle(32, 32, 24.6, C.white),
      clipped(circle(32, 32, 24.6, "#000"), [path("M44 4C60 14 64 44 40 60H64V4Z", C.sand), range(5, (i) => [line(`M${at5(i, 8.6).join(" ")}L${at5(i, 17).join(" ")}`, C.ink, 1.8), line(`M${at5(i, 17).join(" ")}L${at5(i + 0.5, 21.4).join(" ")}L${at5(i + 1, 17).join(" ")}`, C.ink, 1.8), spot(...at5(i, 25), 8.4, i * 1.2566 + Math.PI)]), spot(32, 32, 8.8, 0)]),
    ];
  },
  housework: () => [
    line("M10 11c-2.4 2.6 2.4 4.4 0 7M18.4 8c-2.4 2.6 2.4 4.4 0 7", C.stone, 2.8),
    path("M20 31C20 21 26 15.4 35 15.4H49.4C52.4 15.4 54 17.6 53.4 20.4L50.6 34H43.6L46 22.6H36C31 22.6 28.4 25.6 28 31Z", C.pine),
    path("M4.6 48C6 36.6 16 29.6 30 29.6H51.4L56.4 48Z", C.terra), path("M43 29.6H51.4L56.4 48H41C44.4 42 45 36 43 29.6Z", C.brick), circle(33, 38.6, 4.8, C.butter), line("M33 38.6L35.6 36", C.bark, 1.8),
    path("M3.4 47.6H58C59.2 47.6 60 48.6 59.8 49.8L59.2 53C59 54.4 57.8 55.4 56.4 55.4H6C3.6 55.4 2 53.6 2.4 51.2Z", C.steel), path("M44 47.6H58C59.2 47.6 60 48.6 59.8 49.8L59.2 53C59 54.4 57.8 55.4 56.4 55.4H40C42.6 53 44 50.6 44 47.6Z", C.blue),
  ],
  nature: () => [
    ellipse(32, 56, 26, 3.6, C.leaf), path("M28.6 34H35.4L37.4 56H26.6Z", C.wood), path("M32.6 34H35.4L37.4 56H32Z", C.bark), line("M32 42L40 35M31 38L25.6 33.6", C.wood, 3),
    circle(21, 29, 12.4, C.sage), circle(43.4, 28.6, 12.6, C.pine), circle(32, 18.4, 13.6, C.sage), circle(33, 30, 12, C.sage), path("M37 6C46 9 48.4 19 43 27C39 34 35 38 30 41C44 43 56 38 56 28.6C56 22 51 17 45.4 16.2C44.4 11 41.4 7.4 37 6Z", C.pine),
    circle(27.4, 15, 7.4, C.moss), circle(17.4, 26.4, 6, C.moss), [[24, 31], [36, 22], [44, 33], [30, 24.6]].map(([x, y]) => circle(x, y, 2.3, C.terra)),
  ],
  culture: () => [
    rect(6, 25, 52, 33, C.ink, 4), path("M46 25H54C56.2 25 58 26.8 58 29V54C58 56.2 56.2 58 54 58H42C46 48 47.4 36 46 25Z", C.night), rect(12, 40, 24, 2.6, C.stone, 1.3), rect(12, 46.4, 17, 2.6, C.stone, 1.3), path("M42.4 38.6V49.6C42.4 50.4 43.2 50.8 43.8 50.4L51.4 45C52 44.6 52 43.8 51.4 43.4L43.8 37.8C43.2 37.4 42.4 37.8 42.4 38.6Z", C.gold),
    clipped(rect(6, 25, 52, 9, "#000", 2), [rect(6, 25, 52, 9, C.white), range(7, (i) => poly([[2 + i * 10, 34], [7 + i * 10, 34], [12 + i * 10, 25], [7 + i * 10, 25]], C.terra))]),
    group(clipped(rect(0, -9, 52, 9, "#000", 2), [rect(0, -9, 52, 9, C.white), range(7, (i) => poly([[-6 + i * 10, -9], [-1 + i * 10, -9], [4 + i * 10, 0], [-1 + i * 10, 0]], C.terra))]), { transform: "translate(6.4 24.4) rotate(-15)" }), circle(10, 25, 2.2, C.ink),
  ],

  // -- at home in the language ------------------------------------------------------
  business: () => [
    line("M23.6 19V14C23.6 11.4 25.2 10 27.6 10H36.4C38.8 10 40.4 11.4 40.4 14V19", C.ink, 3.8),
    rect(5, 18, 54, 37, C.sage, 6), path("M47 18H53C56.3 18 59 20.7 59 24V49C59 52.3 56.3 55 53 55H45C48 43 48.6 30 47 18Z", C.pine), path("M5 24C5 20.7 7.7 18 11 18H53C56.3 18 59 20.7 59 24V30C51 35.4 41 38 32 38S13 35.4 5 30Z", C.pine), path("M5 28.4C13 33.6 23 36.4 32 36.4S51 33.6 59 28.4", "none", { stroke: C.moss, "stroke-width": 1.6 }),
    rect(27, 33, 10, 9.4, C.gold, 2), rect(27, 37.6, 10, 4.8, C.ochre, 2), circle(32, 37.6, 1.6, C.bark),
  ],
  economy: () => {
    const pile = (x, n) => range(n, (i) => { const y = 51 - i * 6; return [path(`M${x - 8} ${y - 1}V${y + 3.4}C${x - 8} ${y + 7} ${x + 8} ${y + 7} ${x + 8} ${y + 3.4}V${y - 1}Z`, C.ochre), path(`M${x - 8} ${y - 1}V${y + 3.4}C${x - 8} ${y + 5.4} ${x - 4} ${y + 6.4} ${x} ${y + 6.4}V${y - 1}Z`, C.gold), ellipse(x, y - 1, 8, 3, C.honey), ellipse(x, y - 1, 4.8, 1.6, C.gold)]; });
    return [pile(13.4, 2), pile(32, 4), pile(50.6, 6), line("M7 33L20 24.6L28.6 27L40 11.4", C.sage, 3.4), path("M33.4 9.4L42.6 7.4L43 16.8Z", C.sage)];
  },
  politics: () => [
    group([rect(-10, -16, 20, 26, C.cream, 1.6), path("M4 -16H8.4C9.3 -16 10 -15.3 10 -14.4V10H3C5 1 5.4 -8 4 -16Z", C.sand), line("M-4.6 -6L-1 -2L6 -10", C.terra, 3)], { transform: "translate(32 20) rotate(-7)" }),
    path("M12 26H52L58 33H6Z", C.steel), rect(19, 28, 26, 3, C.ink, 1.5), rect(6, 33, 52, 25, C.blue, 2.4), path("M46 33H55.6C57 33 58 34 58 35.4V55.6C58 57 57 58 55.6 58H42C46 50 47.4 41 46 33Z", C.navy), rect(20, 41, 22, 9, C.sky, 1.6), rect(24, 44.4, 14, 2.4, C.steel, 1.2),
  ],
  law: () => [
    rect(18, 54, 28, 4.6, C.ochre, 2.2), rect(23, 50.4, 18, 4.4, C.gold, 2), rect(30, 14, 4, 38, C.gold, 2), rect(32, 14, 2, 38, C.ochre, 1), circle(32, 11, 4, C.gold), line("M11 19C18 14.6 24 17 32 17S46 14.6 53 19", C.gold, 3.6),
    [[11, 19], [53, 19]].map(([x, y]) => [line(`M${x} ${y}L${x - 8} ${y + 18}M${x} ${y}L${x + 8} ${y + 18}`, C.ochre, 1.4), path(`M${x - 9.6} ${y + 17.6}H${x + 9.6}C${x + 9.6} ${y + 24.4} ${x + 5} ${y + 27.4} ${x} ${y + 27.4}S${x - 9.6} ${y + 24.4} ${x - 9.6} ${y + 17.6}Z`, C.terra), path(`M${x + 3} ${y + 17.6}H${x + 9.6}C${x + 9.6} ${y + 24.4} ${x + 5} ${y + 27.4} ${x} ${y + 27.4}C${x + 2.6} ${y + 25} ${x + 3.6} ${y + 21} ${x + 3} ${y + 17.6}Z`, C.brick)]),
  ],
  science: () => [
    path("M25 9H39V25L54.6 50C57 54 54.4 58 50 58H14C9.6 58 7 54 9.4 50L25 25Z", C.sky), path("M35 9H39V25L54.6 50C57 54 54.4 58 50 58H42C47 52 43 36 35 26Z", C.haze),
    path("M18.6 35.4C24 32.6 28 38.4 34 36.4S42 33.6 45.2 35L54.6 50C57 54 54.4 58 50 58H14C9.6 58 7 54 9.4 50Z", C.terra), path("M45.2 35L54.6 50C57 54 54.4 58 50 58H40C47 53 47.6 43 42 34.6C43.2 34.4 44.2 34.6 45.2 35Z", C.brick), rect(22, 6, 20, 5, C.steel, 2.5),
    [[24, 47, 3.2], [33, 51.4, 2.2], [36, 43, 2.6], [29, 27, 2.2], [34, 20, 1.6]].map(([x, y, r], i) => circle(x, y, r, i < 3 ? C.coral : C.white)),
  ],
  medicine: () => [
    group([path("M-10 -2V-17A10 10 0 0 1 10 -17V-2Z", C.terra), path("M4 -26.2A10 10 0 0 1 10 -17V-2H4Z", C.brick), path("M-10 -2H10V17A10 10 0 0 1 -10 17Z", C.butter), path("M4 -2H10V17A10 10 0 0 1 4 26.2Z", C.honey), line("M-5.4 -16V-7", C.coral, 3)], { transform: "translate(25.4 28) rotate(38) scale(0.94)" }),
    circle(46.4, 45, 12, C.steel), circle(46.4, 43.4, 12, C.sky), line("M39.4 47.6L53.4 39.2", C.steel, 2.4),
  ],
  climate: () => [
    circle(18.6, 19, 10, C.honey), path("M4 58C12 46 24 46.6 34 49S52 50 60 45V54C60 56.2 58.2 58 56 58Z", C.moss), path("M26 58C36 50 48 51 60 45V54C60 56.2 58.2 58 56 58Z", C.sage),
    path("M38 25H41L43 55H36Z", C.haze), path("M39.8 25H41L43 55H40Z", C.steel), [-28, 92, 212].map((turn) => group([path("M-1 -3C-4.4 -9 -3.4 -17 0 -24.6C2.4 -17 2.6 -9 1.4 -3Z", C.steel), path("M0 -24.6C2.4 -17 2.6 -9 1.4 -3H0Z", C.blue)], { transform: `translate(39.4 24) rotate(${turn})` })), circle(39.4, 24, 3.4, C.navy),
  ],
  press: () => [
    path("M14 8H50C52.2 8 54 9.8 54 12V54H58V20H54Z", C.stone), path("M50 20H60V51C60 55 57.6 57.4 54 57.4Z", C.stone), rect(6, 7, 46, 50.4, C.cream, 3.4),
    path("M42 7H48.6C50.5 7 52 8.5 52 10.4V54C52 55.9 50.5 57.4 48.6 57.4H40C43 41 43.6 23 42 7Z", C.sand), rect(12, 13, 34, 6, C.ink, 1.4), rect(12, 23, 16, 15, C.steel, 1.4), clipped(rect(12, 23, 16, 15, "#000", 1.4), [circle(17, 28, 2.6, C.butter), path("M10 40L18 31L22 35L25 32L30 38V40Z", C.sage)]),
    [23.4, 28, 32.6].map((y) => rect(32, y, 14, 2.2, C.stone, 1.1)), [42, 46.6, 51.2].map((y, i) => rect(12, y, i === 2 ? 22 : 34, 2.2, C.stone, 1.1)), rect(32, 36.4, 9, 2, C.terra, 1),
  ],
  linking: () => {
    const ring = (tone, dark) => [rect(-17, -9.6, 34, 19.2, "none", 9.6, { stroke: dark, "stroke-width": 6.4 }), rect(-17, -10.4, 34, 19.2, "none", 9.6, { stroke: tone, "stroke-width": 4.6 })];
    const first = group(ring(C.terra, C.brick), { transform: "translate(23.4 40.6) rotate(-45)" });
    return [first, group(ring(C.sage, C.pine), { transform: "translate(40.6 23.4) rotate(-45)" }), clipped(poly([[31, 33], [45, 33], [45, 45], [31, 45]], "#000"), first)];
  },
  arts: () => [
    group([rect(-1.7, -30, 3.4, 34, C.tan, 1.7), path("M-3.2 3H3.2V10H-3.2Z", C.steel), path("M-3.4 10H3.4C4 16 1.6 20 0 22.6C-1.6 20 -4 16 -3.4 10Z", C.blue)], { transform: "translate(47.4 29) rotate(28) scale(0.9)" }),
    path("M29 13C14.4 13 4 22.6 4 35.4C4 48 14 57 27.6 57C34 57 36.4 53.6 34.4 49.4C32.2 44.6 35 41.4 40.4 42C48.6 43 54 39.6 54 32.4C54 20.6 43.4 13 29 13Z", C.stone), path("M29 11C14.4 11 4 20.6 4 33.4C4 46 14 55 27.6 55C34 55 36.4 51.6 34.4 47.4C32.2 42.6 35 39.4 40.4 40C48.6 41 54 37.6 54 30.4C54 18.6 43.4 11 29 11Z", C.sand),
    [[14.4, 33, 4.4, C.terra], [19, 22.4, 4.4, C.gold], [31, 18.6, 4.4, C.sage], [43, 25, 4.4, C.blue], [18.6, 44, 4, C.plum]].map(([x, y, r, tone]) => circle(x, y, r, tone)),
  ],
  mind: () => [
    path("M19 59V48.6C10.6 44 6 36 6 27C6 14.4 15.6 5.4 29 5.4C41.6 5.4 50.4 13.4 51.4 25L57.4 34.4C58.4 36 57.8 37.6 56 38L52 39V45.6C52 49.4 49.6 51.6 46 51.6H41V59Z", C.sage), path("M41 8.4C47 12 50.8 17.8 51.4 25L57.4 34.4C58.4 36 57.8 37.6 56 38L52 39V45.6C52 49.4 49.6 51.6 46 51.6H41V59H33C40 44 46 24 41 8.4Z", C.pine),
    group([range(8, (i) => group(rect(-2.6, -15, 5.2, 7, C.honey, 1.4), { transform: `rotate(${i * 45})` })), circle(0, 0, 11, C.honey), path("M0 -11A11 11 0 0 1 0 11C5 7 5 -7 0 -11Z", C.gold), circle(0, 0, 4.4, C.sage)], { transform: "translate(28.4 26.6)" }),
  ],
  ideas: ICONS.bulb,

  // -- of one language ------------------------------------------------------------------
  bakery: ICONS.croissant,
  bistro: ICONS.cafe,
  paris: () => [
    ellipse(32, 58, 25, 3, C.leaf), path("M30.6 6H33.4L36.4 25L41 39L53 58H43.4C41.6 49.6 37.6 46 32 46S22.4 49.6 20.6 58H11L23 39L27.6 25Z", C.tan), path("M32 6H33.4L36.4 25L41 39L53 58H43.4C41.6 49.6 37.6 46 32 46Z", C.wood),
    line("M29 24L35.6 33M35 24L28.4 33M26.4 34.6L38 40.4M37.6 34.6L26 40.4", C.bark, 1.3), rect(25.6, 23, 12.8, 3, C.bark, 1.2), rect(20, 39.4, 24, 3.6, C.bark, 1.4), rect(29.6, 12, 4.8, 2.4, C.bark, 1), line("M32 2.6V7", C.bark, 1.8),
  ],
  phrasal: () => [
    ellipse(32, 57.4, 16, 3, C.leaf), rect(29.4, 6, 5.2, 52, C.wood, 1.6), rect(32, 6, 2.6, 52, C.bark, 1.2), circle(32, 6.4, 3.4, C.gold),
    path("M13 12H46L55.4 19L46 26H13C11.9 26 11 25.1 11 24V14C11 12.9 11.9 12 13 12Z", C.terra), path("M41 12H46L55.4 19L46 26H40C41.6 21.6 42 16.6 41 12Z", C.brick), path("M51 30H18L8.6 37L18 44H51C52.1 44 53 43.1 53 42V32C53 30.9 52.1 30 51 30Z", C.steel), path("M46 30H51C52.1 30 53 30.9 53 32V42C53 43.1 52.1 44 51 44H45C46.6 39.6 47 34.6 46 30Z", C.blue),
    line("M18 19H36M46 37H28", C.white, 2.6),
  ],
  british: () => [
    rect(14, 55, 36, 4.4, C.ink, 1.6), rect(16.4, 14, 31.2, 42, C.terra), rect(41, 14, 6.6, 42, C.brick), path("M15 14C15 8.6 22 5 32 5S49 8.6 49 14Z", C.terra), path("M37 5.4C44.4 6.6 49 9.8 49 14H40C40 10.6 39 7.6 37 5.4Z", C.brick), rect(14, 13, 36, 3.2, C.brick, 1.2), rect(20.4, 18.2, 23.2, 4.6, C.white, 1), rect(24, 19.8, 16, 1.4, C.ink, 0.7),
    range(4, (j) => range(3, (i) => rect(20.6 + i * 8, 26 + j * 6.7, 6.6, 5.2, i === 0 ? C.white : i === 1 ? C.sky : C.haze, 0.6))),
  ],
  america: () => [
    path("M7 29C7 17 17 9 32 9S57 17 57 29Z", C.gold), path("M40 9.8C50.4 12.4 57 19.6 57 29H45C46.4 22 45 15 40 9.8Z", C.ochre), [[20, 19], [28, 14.6], [36, 19.6], [28.6, 23.6], [43, 17.6], [15.6, 25]].map(([x, y]) => ellipse(x, y, 1.9, 1.2, C.butter)),
    rect(6, 38.6, 52, 7.4, C.bark, 3.6), path("M6 33.6C9.6 38.6 13 38.6 16.4 35C20 39.6 24.6 39.6 28 35C31.6 39.6 36.4 39.6 39.6 35C43 39.6 47.4 39.6 50.4 35C53 38 56 38 58 33.6V29H6Z", C.moss), rect(8, 27.8, 48, 4.4, C.terra, 2.2), path("M12 38.6H52L44 45.4L39 41.4L30 47L22 41.4Z", C.honey),
    path("M7 47H57V50C57 54.4 53.4 57.4 49 57.4H15C10.6 57.4 7 54.4 7 50Z", C.gold), path("M46 47H57V50C57 54.4 53.4 57.4 49 57.4H41C44 54.6 45.8 51 46 47Z", C.ochre),
  ],
  beach: () => [
    ellipse(32, 55.4, 28, 5, C.sand), path("M10 54C18 49.6 30 49.6 40 51.4S54 53.6 57 55.4C50 60 14 60 10 54Z", C.honey),
    group([rect(-1.5, -14, 3, 32, C.wood, 1.5), path("M-24 -10C-22 -25 -12 -33 0 -33S22 -25 24 -10Z", C.terra), path("M-13 -10C-12.4 -22 -7 -30.6 0 -33C7 -30.6 12.4 -22 13 -10Z", C.white), path("M-4.4 -10C-4.4 -20 -2.6 -28 0 -33C2.6 -28 4.4 -20 4.4 -10Z", C.terra), path("M0 -33C12 -33 22 -25 24 -10H13C12.4 -22 7 -30.6 0 -33Z", C.brick), path("M-24 -10C-21 -7.6 -16 -7.6 -13 -10C-10 -7.6 -7 -7.6 -4.4 -10C-1.6 -7.6 1.6 -7.6 4.4 -10C7 -7.6 10 -7.6 13 -10C16 -7.6 21 -7.6 24 -10Z", C.wine), circle(0, -33.6, 2, C.gold)], { transform: "translate(29 38) rotate(-12)" }),
    circle(49.4, 47.4, 7.4, C.sky), clipped(circle(49.4, 47.4, 7.4, "#000"), [path("M49.4 47.4L44 38H54Z", C.gold), path("M49.4 47.4L58 44V54Z", C.sage), path("M49.4 47.4L52 57H42Z", C.terra)]), circle(49.4, 47.4, 1.5, C.white),
  ],
  brazilfood: () => {
    const fruit = path("M32 22C42.6 22 48 30 48 40S42 59 32 59S16 50 16 40S21.4 22 32 22Z", "#000");
    return [
      [[-52, 17, C.pine], [52, 17, C.pine], [-32, 20, C.sage], [32, 20, C.sage], [-15, 22, C.pine], [15, 22, C.pine], [0, 23, C.sage]].map(([turn, h, tone]) => group(path(`M-4 0C-5 ${-h * 0.5} -2 ${-h * 0.8} 0 ${-h}C2 ${-h * 0.8} 5 ${-h * 0.5} 4 0Z`, tone), { transform: `translate(32 25.4) rotate(${turn})` })),
      clipped(fruit, [rect(12, 20, 40, 42, C.gold), range(9, (i) => [line(`M${-8 + i * 7.4} 64L${28 + i * 7.4} 16`, C.ochre, 1.7), line(`M${16 + i * 7.4} 64L${-20 + i * 7.4} 16`, C.ochre, 1.7)]), path("M40 18C48 30 48 50 36 62H56V18Z", C.ochre, { opacity: 0.42 })]),
    ];
  },
  carnival: () => [
    [[-44, 26, C.pine, C.sage], [44, 26, C.navy, C.steel], [-22, 31, C.ochre, C.honey], [22, 31, C.sage, C.moss], [0, 33, C.brick, C.coral]].map(([turn, h, tone, light]) => group([path(`M0 0C-8 ${-h * 0.4} -7 ${-h * 0.85} 0 ${-h}C7 ${-h * 0.85} 8 ${-h * 0.4} 0 0Z`, tone), circle(0, -h * 0.72, 3.4, light), line(`M0 -3V${-h * 0.55}`, light, 1.3)], { transform: `translate(32 38) rotate(${turn})` })),
    path("M5 34C12 30.6 22 31 32 35.4C42 31 52 30.6 59 34C60.4 45 54 53.6 44.6 53.6C38.6 53.6 35 50 32 45.6C29 50 25.4 53.6 19.4 53.6C10 53.6 3.6 45 5 34Z", C.plum), path("M47 31.4C52 31.4 56 32.4 59 34C60.4 45 54 53.6 44.6 53.6C42.6 53.6 40.8 53.2 39.2 52.4C47 48 50 39 47 31.4Z", "#5f3a56"),
    path("M12.6 41.4C16 37.6 22.6 38 26 42.4C22.6 46.6 16 46.6 12.6 41.4ZM51.4 41.4C48 37.6 41.4 38 38 42.4C41.4 46.6 48 46.6 51.4 41.4Z", C.paper), line("M6 34.6C13 31.6 22.4 32 32 36.2C41.6 32 51 31.6 58 34.6", C.gold, 2.2), circle(32, 38.6, 3.6, C.gold), [12, 52].map((x) => circle(x, 49, 1.7, C.gold)),
  ],
  friends: () => [group(mask(C.steel, C.blue, false), { transform: "translate(43 25) rotate(13) scale(0.98)" }), group(mask(C.honey, C.gold, true), { transform: "translate(22 34) rotate(-10) scale(1.08)" })],
};

// -- the stand ---------------------------------------------------------------------------
const card = (x, y, tone, dark, turn = 0) => group([rect(-5, -7, 10, 14, tone, 1.6), rect(1.8, -7, 3.2, 14, dark, 1.4), rect(-3, -4, 4, 1.4, C.white, 0.7), rect(-3, -1.4, 3, 1.4, C.white, 0.7, { opacity: 0.7 })], { transform: `translate(${x} ${y}) rotate(${turn})` });

/** The decks on their shelf and the counter, the same everywhere; what stands over and around them says which country this is. */
const shelf = (inside) => [
  rect(26, 38, 68, 32, inside), [[36, 53, C.terra, C.brick, -4], [48.5, 52, C.gold, C.ochre, 3], [61, 53, C.sage, C.pine, -2], [73.5, 52, C.steel, C.blue, 4], [85, 53, C.coral, C.terra, -3]].map((one) => card(...one)), rect(26, 60, 68, 2.6, C.tan),
  ];
const counter = (front, dark) => [
  rect(24, 72, 72, 26, front), rect(82, 72, 14, 26, dark), range(4, (i) => rect(28.4 + i * 13.2, 76, 9.6, 18, dark, 1.4, { opacity: 0.45 })),
  rect(18, 66, 84, 6.4, C.sand, 2), path("M84 66H100C101.1 66 102 66.9 102 68V70.4C102 71.5 101.1 72.4 100 72.4H82Z", C.stone), rect(20, 97, 80, 4, C.stone, 2),
];

export const KIOSKS = {
  fr: () => [
    shelf(C.forest), rect(22, 32, 5, 40, C.pine, 1), rect(93, 32, 5, 40, C.forest, 1), counter(C.sage, C.pine),
    line("M60 4V12", C.gold, 2.6), circle(60, 5, 2.6, C.gold), path("M34 26C36 14 46 9 60 9S84 14 86 26Z", C.sage), path("M66 9.3C78 10.8 84.6 16 86 26H74C74.6 19 71.6 13 66 9.3Z", C.pine), line("M47 25C48.4 17.6 52 12.4 58 9.6M73 25C71.6 17.6 68 12.4 62 9.6", C.pine, 1.4),
    path("M14 34L24 25H96L106 34V38H14Z", C.pine), path("M88 25H96L106 34V38H92Z", C.forest), range(10, (i) => path(`M${14 + i * 9.2} 37.6H${23.2 + i * 9.2}V40C${23.2 + i * 9.2} 45 ${14 + i * 9.2} 45 ${14 + i * 9.2} 40Z`, i % 2 ? C.cream : C.terra)),
  ],
  en: () => [
    shelf(C.wine), rect(22, 28, 5, 44, C.brick, 1), rect(93, 28, 5, 44, C.wine, 1), counter(C.terra, C.brick),
    rect(20, 8, 80, 14, C.terra, 3), path("M88 8H97C98.7 8 100 9.3 100 11V19C100 20.7 98.7 22 97 22H86C88 17 88.6 12 88 8Z", C.brick), rect(30, 12.4, 60, 5.2, C.cream, 1.6), range(3, (i) => rect(37 + i * 16, 14.2, 13, 1.7, C.brick, 0.8)),
    path("M22 22H98L108 38H12Z", C.white), range(4, (i) => poly([[22 + i * 19, 22], [31.5 + i * 19, 22], [24 + i * 24, 38], [12 + i * 24, 38]], C.blue)), path("M90 22H98L108 38H96Z", C.navy, { opacity: 0.2 }),
    range(8, (i) => path(`M${12 + i * 12} 37.6H${24 + i * 12}V40C${24 + i * 12} 45 ${12 + i * 12} 45 ${12 + i * 12} 40Z`, i % 2 ? C.cream : C.navy)),
  ],
  pt: () => {
    const straw = (y, half, deep, tone, dark) => [path(`M${60 - half} ${y}L${60 - half + 10} ${y - deep}H${60 + half - 10}L${60 + half} ${y}Z`, tone), range(Math.round(half / 3.4), (i) => { const w = (half * 2) / Math.round(half / 3.4); const x = 60 - half + i * w; return path(`M${x} ${y - 0.6}L${x + w / 2} ${y + 7}L${x + w} ${y - 0.6}Z`, i % 2 ? dark : tone); })];
    return [
      ellipse(60, 99, 52, 4.6, C.sand), shelf(C.pine), rect(22, 30, 4.6, 42, C.wood, 1.6), rect(93.4, 30, 4.6, 42, C.bark, 1.6), counter(C.gold, C.ochre),
      range(8, (i) => rect(24 + i * 9, 72.4, 9, 24.6, i % 2 ? C.butter : [C.gold, C.sage, C.blue, C.terra][i / 2])), rect(88, 72.4, 8, 24.6, C.ochre, 0, { opacity: 0.4 }), straw(36, 48, 13, C.tan, C.wood), straw(25, 34, 10, C.stone, C.tan), path("M44 15.6L52 7H68L76 15.6Z", C.wood), path("M62 7H68L76 15.6H66Z", C.bark),
    ];
  },
};

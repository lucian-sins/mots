// The badge of each deck cover: 64 × 64, a terracotta tile with one glyph in cream and honey.
import { C, circle, clipped, ellipse, group, line, path, range, rect } from "./kit.mjs";

const DARK = "#6b2718";
const CREAM = "#fbf2e2";
const SHADE = "#efd2b4";
const HONEY = "#efc266";
const AMBER = "#dba03f";

const cafe = () => [
  line("M27.5 11.5c-2.6 2.8 2.6 4.7 0 7.5M35.5 11.5c-2.6 2.8 2.6 4.7 0 7.5", HONEY, 2.6),
  line("M43 27.5h3a6 6 0 0 1 0 12h-4", CREAM, 3.6),
  path("M17 24H45V33C45 41.5 39.5 46 31 46S17 41.5 17 33Z", CREAM),
  path("M36 24H45V33C45 41.5 39.5 46 31 46C35.5 42 37 34 36 24Z", SHADE),
  rect(13, 49, 38, 4.2, HONEY, 2.1),
];

const library = () => [
  rect(14, 16, 8.5, 34, CREAM, 1.6), rect(14, 22, 8.5, 3, AMBER), rect(14, 41, 8.5, 3, AMBER),
  rect(23.5, 21, 7, 29, HONEY, 1.6), rect(23.5, 26, 7, 2.6, CREAM),
  rect(31.5, 13.5, 9, 36.5, SHADE, 1.6), rect(34, 19, 4, 11, DARK, 1),
  group([rect(0, 0, 8, 31, HONEY, 1.6), rect(0, 5, 8, 2.8, CREAM), rect(0, 23, 8, 2.8, CREAM)], { transform: "translate(41.2 20.9) rotate(-13)" }),
  rect(10, 50, 44, 4, CREAM, 2),
];

const windowCat = () => [
  circle(32, 28, 19, HONEY),
  // The cat from behind, on the sill.
  line("M39 45C45.5 45.5 48.5 41.5 46.5 36", DARK, 3.2),
  path("M18.5 47.5C17 38.5 20.7 32.3 25.6 29.2C22.8 27 21.9 22.8 22.9 15.6C23 14.5 24.1 14.2 24.9 14.9L28.5 18C30 17.6 31.7 17.6 33.2 18L36.8 14.9C37.6 14.2 38.7 14.5 38.8 15.6C39.8 22.8 38.9 27 36.1 29.2C41 32.3 44.7 38.5 43.2 47.5Z", DARK),
  rect(10, 46.5, 44, 5, CREAM, 2.5),
];

const market = () => [
  line("M15.5 33C15.5 19 21.5 11 32 11S48.5 19 48.5 33", HONEY, 3.8),
  circle(22, 31, 7, CREAM), circle(42, 31, 7, CREAM), circle(32, 28.5, 7.6, SHADE), circle(31, 27.6, 6.5, CREAM),
  line("M32 21.5c.2-2.3 1.5-3.7 3.6-4.3", CREAM, 2.3),
  path("M12 36H52L48.5 51.5C48.2 53 47 54 45.5 54H18.5C17 54 15.8 53 15.5 51.5Z", HONEY),
  range(3, (j) => range(j % 2 ? 3 : 4, (i) => rect(16.9 + i * 8.4 + (j % 2) * 4.2, 41.2 + j * 4.1, 5, 2, AMBER, 1))),
  rect(9.5, 33.5, 45, 5, CREAM, 2.5),
];

const garden = () => [
  // A tulip.
  line("M32 34V54", HONEY, 3.2),
  path("M32 54.5C22.5 54.5 15 47 14 33.5C24.5 35.5 31 43.5 32 54.5Z", HONEY),
  path("M32 54.5C41.5 54.5 49 47 50 33.5C39.5 35.5 33 43.5 32 54.5Z", AMBER),
  path("M20.5 12.5C20.5 11.3 21.8 10.7 22.7 11.4L27.6 15.4L31 10C31.5 9.2 32.5 9.2 33 10L36.4 15.4L41.3 11.4C42.2 10.7 43.5 11.3 43.5 12.5V22.5C43.5 30.5 38.8 35.5 32 35.5S20.5 30.5 20.5 22.5Z", CREAM),
  path("M36.4 15.4L41.3 11.4C42.2 10.7 43.5 11.3 43.5 12.5V22.5C43.5 30.5 38.8 35.5 32 35.5C36.8 30 38.3 23 36.4 15.4Z", SHADE),
];

const booksellers = () => [
  path("M14 20L18.5 11.5H45.5L50 20Z", CREAM),
  rect(12, 19.5, 40, 4, SHADE, 1),
  rect(15, 23.5, 34, 16, DARK),
  [[17, 7.5, CREAM, 14], [22, 5, HONEY, 11.5], [27.5, 6, SHADE, 13.5], [34, 5, CREAM, 11], [39.5, 7, HONEY, 13.5]].map(([x, w, tone, h]) => rect(x, 39.5 - h, w - 0.8, h, tone, 0.8)),
  rect(12, 38, 40, 14.5, HONEY, 2),
  rect(12, 38, 40, 3.2, CREAM, 1.6),
  rect(18, 38, 3.2, 14.5, AMBER),
  rect(42.8, 38, 3.2, 14.5, AMBER),
  rect(29, 43.5, 6, 4.6, CREAM, 1),
];

const desk = () =>
  group(
    [
      path("M0 -25C7 -14 11.5 -6 11.5 2C11.5 7 9 11 7 14.5H-7C-9 11 -11.5 7 -11.5 2C-11.5 -6 -7 -14 0 -25Z", CREAM),
      path("M0 -25C7 -14 11.5 -6 11.5 2C11.5 7 9 11 7 14.5H0Z", SHADE),
      line("M0 -22V-1", DARK, 1.8),
      circle(0, 1.5, 2.7, DARK),
      rect(-8, 16, 16, 4.6, HONEY, 1.3),
      rect(-7, 22, 14, 9, HONEY, 1.5),
      rect(0, 22, 7, 9, AMBER, 1.5),
    ],
    { transform: "translate(29.5 34.5) rotate(-135) scale(1.02)" },
  );

const train = () => [
  path("M17 45V22C17 14 22.5 10.5 32 10.5S47 14 47 22V45C47 47.5 45.5 49 43 49H21C18.5 49 17 47.5 17 45Z", CREAM),
  path("M37 10.8C43.5 11.7 47 15.2 47 22V45C47 47.5 45.5 49 43 49H37Z", SHADE),
  path("M21 30V22.5C21 18.5 24 16.8 30.8 16.6V30Z", DARK),
  path("M43 30V22.5C43 18.5 40 16.8 33.2 16.6V30Z", DARK),
  rect(17, 34, 30, 3.4, HONEY),
  circle(23.5, 42.5, 2.9, HONEY),
  circle(40.5, 42.5, 2.9, HONEY),
  line("M23 51L18 56M41 51L46 56", HONEY, 3),
  line("M21 54.5H43", HONEY, 2.6),
];

const port = () => [
  rect(30.6, 9.5, 2.8, 32, CREAM, 1.4),
  path("M36 13C43.5 20 48 28.5 49 37.5H36Z", CREAM),
  path("M28.2 17.5C25 25 20.5 32 15 37.5H28.2Z", SHADE),
  path("M11 41H53C52 48 47.5 53 41 53H23C16.5 53 12 48 11 41Z", HONEY),
  path("M42 41H53C52 48 47.5 53 41 53H34.5C39.5 50.5 41.5 46.5 42 41Z", AMBER),
];

const mountain = () => [
  circle(46.5, 18.5, 5.8, HONEY),
  path("M7.5 49.5L26.5 15.5L36.5 33.5L41.5 26L56.5 49.5Z", CREAM),
  path("M26.5 15.5L36.5 33.5L41.5 26L56.5 49.5H35L38.5 42L32.5 36.5L33 29.5L27.5 26Z", SHADE),
  rect(7.5, 49.5, 49, 4.2, HONEY, 2.1),
];

const beach = () => [
  group(
    [
      rect(30.7, 27, 2.8, 25, CREAM, 1.4),
      path("M10.5 31C10.5 18.5 20 10.5 32 10.5S53.5 18.5 53.5 31C50 28 46 28 42.8 31C39.5 28 35.5 28 32 31C28.5 28 24.5 28 21.2 31C18 28 14 28 10.5 31Z", CREAM),
      path("M32 10.5C26 15 21.8 22 21.2 31C24.5 28 28.5 28 32 31ZM32 10.5C41 12 50 19 53.5 31C50 28 46 28 42.8 31C42.2 22 38 15 32 10.5Z", HONEY),
      circle(32, 9.8, 2, CREAM),
    ],
    { transform: "rotate(-13 32 34)" },
  ),
  path("M12 53.5C18 47.5 27 46.5 36 47.5S50 50 53 53.5Z", HONEY),
];

const bakery = () => [
  ...[[-13, 23, 15], [12, 41, 16], [0, 32, 9]].map(([turn, x, y], i) =>
    group([rect(-5, 0, 10, 36, i === 2 ? HONEY : AMBER, 5), range(3, (k) => line(`M-2.4 ${8.5 + k * 7.5}L2.4 ${5 + k * 7.5}`, i === 2 ? CREAM : HONEY, 2.2))], { transform: `translate(${x} ${y}) rotate(${turn})` }),
  ),
  path("M17.5 32H46.5L43.5 52C43.3 53.2 42.3 54 41 54H23C21.7 54 20.7 53.2 20.5 52Z", CREAM),
  path("M37 32H46.5L43.5 52C43.3 53.2 42.3 54 41 54H34.5C36 47 37 40 37 32Z", SHADE),
  line("M24.5 43.5H35", AMBER, 2.4),
];

const lamp = () => [
  circle(32, 11, 2.3, CREAM),
  path("M19.5 24.5L27.5 14H36.5L44.5 24.5Z", CREAM), path("M34 14H36.5L44.5 24.5H36Z", SHADE),
  path("M22.5 24.5H41.5L38 40H26Z", HONEY), path("M33.5 24.5H41.5L38 40H32.8Z", AMBER), line("M32.3 25V39.5", CREAM, 1.6),
  rect(25, 39.5, 14, 3.6, CREAM, 1.8), rect(30, 43, 4, 8, CREAM), rect(23.5, 50.5, 17, 4, CREAM, 2),
];

const cinema = () => [
  path("M30 46H53.5V52C53.5 53.1 52.6 54 51.5 54H32Z", HONEY), range(4, (i) => rect(35.5 + i * 4.5, 48.8, 2.5, 2.5, DARK, 0.6)),
  circle(29.5, 31, 20.5, CREAM), path("M29.5 10.5A20.5 20.5 0 0 1 29.5 51.5C41 46 44 20 29.5 10.5Z", SHADE),
  range(5, (i) => circle(29.5 + Math.sin(i * 1.2566) * 11.6, 31 - Math.cos(i * 1.2566) * 11.6, 4.7, DARK)), circle(29.5, 31, 2.6, DARK),
];

const windmill = () => [
  path("M25.5 30L22 54H42L38.5 30Z", CREAM), path("M34 30H38.5L42 54H35Z", SHADE), path("M29 54V47.5A3 3 0 0 1 35 47.5V54Z", DARK),
  path("M22.5 31.5C25 25 28 21.5 32 18C36 21.5 39 25 41.5 31.5Z", HONEY),
  range(4, (i) => group([rect(1, -20.5, 6, 14, i % 2 ? CREAM : SHADE, 0.8), rect(-1.3, -21, 2.6, 21, HONEY, 1.3)], { transform: `translate(32 26) rotate(${45 + i * 90})` })),
  circle(32, 26, 2.8, DARK),
];

const balloon = () => [
  line("M27.5 41L29 47M36.5 41L35 47", CREAM, 1.8),
  clipped(path("M32 8C42.5 8 49 15 49 23.5C49 32 41.5 37 37.5 43H26.5C22.5 37 15 32 15 23.5C15 15 21.5 8 32 8Z", "#000"), [rect(12, 6, 40, 40, CREAM), path("M32 6C38.5 14 40.5 30 34.5 44H29.5C23.5 30 25.5 14 32 6Z", HONEY), path("M32 6C48 14 47 32 38 44H54V6ZM32 6C16 14 17 32 26 44H10V6Z", HONEY), path("M40 8C50 18 47 34 37 44H54V8Z", AMBER)]),
  rect(27, 46.5, 10, 8, CREAM, 1.8), rect(32.5, 46.5, 4.5, 8, SHADE, 1.8),
];

const bus = () => [
  path("M9.5 45V17.5C9.5 14.5 11.5 12.5 14.5 12.5H46C50.5 12.5 53 15 53.5 19L54.5 31V45C54.5 46.1 53.6 47 52.5 47H11.5C10.4 47 9.5 46.1 9.5 45Z", CREAM),
  path("M46.5 12.5C50.7 12.7 53 15.2 53.5 19L54.5 31V45C54.5 46.1 53.6 47 52.5 47H46.5Z", SHADE),
  range(4, (i) => rect(13.5 + i * 8.6, 17, 6.8, 8, DARK, 1.2)), range(3, (i) => rect(13.5 + i * 8.6, 32.5, 6.8, 7.5, DARK, 1.2)), rect(39.5, 32.5, 6.4, 14.5, DARK, 1.2), rect(49, 32.5, 5.5, 7.5, DARK, 1.2),
  rect(9.5, 27.7, 44.8, 2.6, HONEY),
  ...[20, 45].map((x) => [circle(x, 47.5, 6, C.terra), circle(x, 47.5, 4.7, HONEY), circle(x, 47.5, 1.8, DARK)]),
];

const teapot = () => [
  line("M43.5 27C52.5 24.5 55.5 34 45 40.5", CREAM, 3.8),
  path("M19 29C13 28.5 12.5 21 7.5 19.5C6.7 25 8.5 38.5 21 42Z", CREAM),
  path("M17.5 34C17.5 25.5 23.5 21 31.5 21S45.5 25.5 45.5 34S39 48 31.5 48S17.5 42.5 17.5 34Z", CREAM),
  path("M37 21.7C42.5 23.6 45.5 28 45.5 34C45.5 42.5 39 48 31.5 48C39.5 43.5 42 32 37 21.7Z", SHADE),
  path("M23 22.5C24 17.5 39 17.5 40 22.5Z", HONEY), circle(31.5, 15.8, 2.9, HONEY), rect(22, 47, 19, 4.2, HONEY, 2.1),
  line("M22.5 34C22.5 30 24.5 27.2 27.5 26", DARK, 2, { opacity: 0.28 }),
];

const chips = () => [
  ...[[-14, -10, 1], [-7.5, -3, 0], [-1, 4, 1], [5.5, -5, 0], [12, 9, 1], [-11, 6, 0], [8.5, 14, 0]].map(([x, turn, tone], i) => group(rect(-3, i > 4 ? -20 : -26, 6, 30, tone ? HONEY : AMBER, 1.2), { transform: `translate(${32 + x} 36) rotate(${turn})` })),
  path("M13 27.5C19 33.5 45 33.5 51 27.5L45.5 52C45.2 53.3 44.2 54 43 54H21C19.8 54 18.8 53.3 18.5 52Z", CREAM),
  path("M41 31.2C45 30.5 48.5 29.5 51 27.5L45.5 52C45.2 53.3 44.2 54 43 54H36C39.5 47 41 39 41 31.2Z", SHADE),
  path("M21.5 41C25 37 31 37 35 40.5L39.5 37V46L35 42.5C31 46 25 46 21.5 41Z", DARK),
];

const taxi = () => [
  rect(26, 15.5, 12, 6, CREAM, 1.5),
  path("M7.5 44V35C7.5 32 9.5 30.5 12 30L17.5 29L22.5 22.5C23.5 21 25 20.5 27 20.5H37.5C39.5 20.5 41 21.2 42.3 22.6L48 29L53 30.3C55.5 31 56.5 32.5 56.5 35V44Z", HONEY),
  path("M42.3 22.6L48 29L53 30.3C55.5 31 56.5 32.5 56.5 35V44H45C47.5 37 46.5 28 42.3 22.6Z", AMBER),
  path("M22 29L26 24.2H31V29ZM33.5 24.2H38C39.3 24.2 40 24.5 40.8 25.5L43.5 29H33.5Z", DARK),
  range(8, (i) => rect(14 + i * 4.5, i % 2 ? 35.2 : 32.4, 4.5, 2.8, CREAM)),
  ...[18.5, 45].map((x) => [circle(x, 44.5, 7.2, C.terra), circle(x, 44.5, 5.8, CREAM), circle(x, 44.5, 2.3, DARK)]),
];

const desertCactus = () => [
  circle(40.5, 24, 12.5, HONEY),
  line("M30 37H19.5V26M30 41.5H42.5V31.5", CREAM, 6.4), path("M25 53V17A5.5 5.5 0 0 1 36 17V53Z", CREAM), path("M32 11.9A5.5 5.5 0 0 1 36 17V53H32Z", SHADE),
  line("M28.3 18V48", DARK, 1.5, { opacity: 0.3 }), rect(9, 51, 46, 4.2, HONEY, 2.1),
];

const sugarloaf = () => [
  circle(18, 18.5, 5.5, HONEY),
  line("M8 33L42 15.5", CREAM, 1.8), rect(21.5, 27.5, 9.5, 7, HONEY, 2), line("M26.2 27.5V23.8", CREAM, 1.8),
  path("M27 49.5C32 47 32.5 37 34.5 27C36 18.5 39 14 43.5 14S51.5 19 53 28C54.2 36 55 46 57 49.5Z", CREAM),
  path("M45 14.1C49 15 51.7 20 53 28C54.2 36 55 46 57 49.5H45C49 40 49 24 45 14.1Z", SHADE),
  path("M7 49.5C12 48.5 14 41 20 41S28 48.5 33 49.5Z", SHADE), rect(6.5, 49.5, 51, 4.2, HONEY, 2.1),
];

const drum = () => [
  path("M14.5 21V45C14.5 56.5 49.5 56.5 49.5 45V21Z", HONEY),
  clipped(path("M14.5 21V45C14.5 56.5 49.5 56.5 49.5 45V21Z", "#000"), [path("M39 21H50V56H36C39 46 39.5 32 39 21Z", AMBER), path("M14 32L20 41L26 33.5L32 43L38 33.5L44 41L50 32V41L44 50L38 42.5L32 52L26 42.5L20 50L14 41Z", CREAM)]),
  ellipse(32, 21, 17.5, 7, DARK), ellipse(32, 19.5, 17.5, 7, CREAM), ellipse(30.5, 19, 11.5, 4, SHADE),
  line("M41 9.5L33 18.5", HONEY, 3), circle(42, 8.6, 3.2, HONEY),
];

const coconutDrink = () => [
  line("M35.5 19L40.5 8.5L47 7", HONEY, 3.2),
  path("M13.5 34.5C13.5 23 21 16.5 32 16.5S50.5 23 50.5 34.5S42 54.5 32 54.5S13.5 46 13.5 34.5Z", CREAM),
  path("M38 17.2C46 19.5 50.5 25.5 50.5 34.5C50.5 46 42 54.5 32 54.5C43 47 45.5 30 38 17.2Z", SHADE),
  ellipse(32, 21, 12, 4.6, DARK), ellipse(32, 20.6, 9, 2.9, HONEY), line("M35.5 20.5L36.7 16.5", HONEY, 3.2),
  line("M19.5 36C19.5 41 21.5 45 24.5 47.5", DARK, 2, { opacity: 0.25 }),
];

const toucan = () => [
  path("M27 54.5C24.5 46 24 40 26 34.5C27 24 32 17.5 40 17.5S54 24 54 32.5C54 42 50.5 48 49.5 54.5Z", CREAM),
  path("M44.5 18.1C50.5 19.7 54 25.5 54 32.5C54 42 50.5 48 49.5 54.5H40.5C46 44 49 29 44.5 18.1Z", SHADE),
  path("M33.5 22.5C22 15.5 9.5 19.5 7 32.5C6.8 34.5 8.3 35 9.3 33.7C14 29 22.5 29.5 32.5 32.5Z", HONEY),
  path("M32.5 32.5C22.5 29.5 14 29 9.3 33.7C8.3 35 6.8 34.5 7 32.5C14.5 27 25 26.5 33.2 28.5Z", AMBER), path("M7 32.5C7.8 28.3 9.7 25 12.3 22.7C13.2 25.5 13 28.5 11.6 31.7C9.8 32.9 9.3 33.7 8.7 34.2C7.5 34.8 6.9 33.8 7 32.5Z", DARK),
  circle(38, 26, 4.6, HONEY), circle(38, 26, 2.5, DARK),
];

const bonfire = () => [
  line("M8.5 13C20 18.5 44 18.5 55.5 13", CREAM, 1.6), ...[[14, 15.1], [24.5, 17], [35, 17], [45.5, 15.6]].map(([x, y], i) => path(`M${x - 0.5} ${y}h7v8.5l-3.5 -2.8l-3.5 2.8Z`, i % 2 ? HONEY : CREAM)),
  path("M32 51C21 49.5 19.5 41 25.5 35C26 37.5 27 38.5 28.5 38.5C27.5 33.5 30 29.5 34 26.5C34 31 36.5 32.5 37.5 35.5C38.2 34.8 38.7 34 38.8 32.5C45 38.5 45 49 32 51Z", HONEY),
  path("M32 51C26.5 50 26.5 45 29.5 41.8C30.2 43 30.8 43.3 31.5 43C31 40.5 32.2 38.5 34 37C34.2 39.5 37.2 41.5 37.2 45.5C37.2 48.5 35.2 50.5 32 51Z", CREAM),
  group(rect(-18, -2.5, 36, 5, SHADE, 2.5), { transform: "translate(32 52) rotate(12)" }), group(rect(-18, -2.5, 36, 5, CREAM, 2.5), { transform: "translate(32 52) rotate(-12)" }),
];

const GLYPHS = {
  "cafe-matinal": cafe,
  bibliotheque: library,
  fenetre: windowCat,
  marche: market,
  jardin: garden,
  bouquinistes: booksellers,
  atelier: desk,
  train,
  port,
  montagne: mountain,
  plage: beach,
  boulangerie: bakery,
  montmartre: lamp,
  cinema,
  moulin: windmill,
  montgolfiere: balloon,
  london: bus,
  tea: teapot,
  pier: chips,
  newyork: taxi,
  diner: desertCactus,
  rio: sugarloaf,
  salvador: drum,
  quiosque: coconutDrink,
  amazonia: toucan,
  junina: bonfire,
};

export const BADGES = Object.fromEntries(
  Object.entries(GLYPHS).map(([key, draw]) => [key, () => [rect(0, 0, 64, 64, C.terra, 15), clipped(rect(0, 0, 64, 64, "#000", 15), [path("M0 64L64 0V64Z", C.brick, { opacity: 0.22 })]), draw()]]),
);

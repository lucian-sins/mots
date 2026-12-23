// The badge of each deck cover: 64 × 64, a terracotta tile with one glyph in cream and honey.
import { C, circle, clipped, group, line, path, range, rect } from "./kit.mjs";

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

const GLYPHS = {
  "cafe-matinal": cafe,
  bibliotheque: library,
  fenetre: windowCat,
  marche: market,
  jardin: garden,
  bouquinistes: booksellers,
  atelier: desk,
  train,
};

export const BADGES = Object.fromEntries(
  Object.entries(GLYPHS).map(([key, draw]) => [key, () => [rect(0, 0, 64, 64, C.terra, 15), clipped(rect(0, 0, 64, 64, "#000", 15), [path("M0 64L64 0V64Z", C.brick, { opacity: 0.22 })]), draw()]]),
);

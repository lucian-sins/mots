// The paper behind a deck's card on wide screens: a small pattern taken from its scene, tone on tone,
// like the endpapers of a book. 144 × 144, repeats in both directions.
import { at, circle, group, line, path, range, rect } from "./kit.mjs";

const cup = (a, b) => [path("M-20 -14H16V-4C16 9 8 16 -2 16S-20 9 -20 -4Z", a), line("M17 -9h3a7 7 0 0 1 0 14h-5", a, 4), rect(-24, 20, 44, 4.5, a, 2.2), line("M-13 -7V-3C-13 3 -11 7 -7 9", b, 3)];
const croissant = (a, b) => [path("M-27 11C-28 1 -20 -9 -9 -13C-4 -16 5 -16 10 -13C21 -9 28 1 27 11C26 15 21 15 18 12C12 7 6 6 0 6S-12 7 -18 12C-21 15 -26 15 -27 11Z", a), line("M-9 -12L-6 5M9 -12L6 5M-20 -5L-14 7M20 -5L14 7", b, 2.5)];
const book = (a, b) => [path("M-28 -14C-18 -18 -8 -17 0 -11C8 -17 18 -18 28 -14V13C18 9 8 10 0 16C-8 10 -18 9 -28 13Z", a), line("M0 -10V14M-20 -7C-15 -8.5 -11 -8 -7 -6.5M-20 0C-15 -1.5 -11 -1 -7 .5M20 -7C15 -8.5 11 -8 7 -6.5M20 0C15 -1.5 11 -1 7 .5", b, 2.5)];
const spines = (a, b) => [rect(-19, -19, 11, 38, a, 2), rect(-6, -14, 10, 33, a, 2), group(rect(0, 0, 10, 36, a, 2), { transform: "translate(6 -15) rotate(-12)" }), rect(-19, -11, 11, 3, b), rect(-6, 9, 10, 3, b)];
const cat = (a) => [path("M-15 24C-17 12 -12 4 -6 0C-10 -3 -11 -9 -10 -18C-10 -20 -8 -20 -7 -19L-2.5 -15C-.8 -15.5 .8 -15.5 2.5 -15L7 -19C8 -20 10 -20 10 -18C11 -9 10 -3 6 0C12 4 17 12 15 24Z", a), line("M13 22C22 22 26 16 23 8", a, 4)];
const pots = (a) => [rect(-20, 4, 40, 18, a, 1), rect(-24, -1, 48, 6, a, 2), range(3, (i) => path(`M${-17 + i * 12.5} -2L${-15 + i * 12.5} -21H${-7.5 + i * 12.5}L${-5.5 + i * 12.5} -2Z`, a))];
const fruit = (a, b) => [circle(0, 4, 17, a), path("M1 -13C4 -23 14 -24 20 -20C16 -12 8 -9 1 -13Z", a), line("M-9 -1C-8 -5 -5 -7 -2 -8", b, 3)];
const carrot = (a, b) => group([path("M-10 -8C-4 -12 4 -12 10 -8C9 6 5 18 0 27C-5 18 -9 6 -10 -8Z", a), line("M0 -11C-2 -18 -7 -22 -10 -24M0 -11C0 -19 1 -23 1 -28M0 -11C3 -18 8 -22 11 -23", a, 4), line("M-6 0H0M-3 9H2", b, 2.5)], { transform: "rotate(28)" });
const sprig = (a) => [line("M0 26V-20", a, 3), range(4, (i) => [-1, 1].map((s) => group(path("M0 0C4 -8 15 -8 19 0C15 7 4 7 0 0Z", a), { transform: `translate(0 ${18 - i * 12}) scale(${s * (1 - i * 0.12)} ${1 - i * 0.12}) rotate(-34)` }))), path("M0 -16C6 -20 6 -28 0 -33C-6 -28 -6 -20 0 -16Z", a)];
const rose = (a, b) => [circle(0, 0, 17, a), line("M-9 1A9 9 0 1 1 6 7M-3 1A4 4 0 1 1 3 3", b, 2.8), path("M12 14C20 12 27 16 29 22C21 25 14 22 12 14Z", a)];
const plane = (a, b) => [path("M0 -28L8 -13L24 -19L18 -3L31 7L13 13L9 28L0 20L-9 28L-13 13L-31 7L-18 -3L-24 -19L-8 -13Z", a), line("M0 27V-13M0 6L14 -5M0 6L-14 -5", b, 2.5)];
const arches = (a) => [path("M-30 -8H30V16H22C22 2 12 0 11 0S0 2 0 16C0 2 -10 0 -11 0S-22 2 -22 16H-30Z", a), rect(-32, -14, 64, 5, a, 2)];
const nib = (a, b) => group([path("M0 -27C7 -15 12 -7 12 2C12 8 9 12 7 16H-7C-9 12 -12 8 -12 2C-12 -7 -7 -15 0 -27Z", a), rect(-8, 18, 16, 10, a, 2), line("M0 -20V0", b, 2.5), circle(0, 3, 3, b)], { transform: "rotate(38)" });
const loops = (a) => line("M-28 8c8-1 13-17 7-17s-4 17 5 17c8 0 13-17 7-17s-4 17 5 17c8 0 13-17 7-17s-4 17 5 17c8 0 13-17 7-17s-4 17 6 17", a, 3.5);
const cypress = (a) => [path("M-9 24C-20 12 -17 -12 -9 -28C-1 -12 2 12 -9 24Z", a), path("M13 24C5 15 7 -2 13 -14C19 -2 21 15 13 24Z", a)];
const lavender = (a) => [line("M0 28V-8", a, 3), range(5, (i) => [-1, 1].map((s) => circle(s * (6.5 - i * 0.9), -4 - i * 6.5, 5 - i * 0.5, a))), circle(0, -36, 3.2, a)];

const paper = (ground, tone, one, two) => () => [rect(0, 0, 144, 144, ground), at(36, 38, one(tone, ground)), at(108, 110, one(tone, ground)), at(108, 38, two(tone, ground)), at(36, 110, two(tone, ground))];

export const PAPERS = {
  "cafe-matinal": paper("#f3d9c3", "#ecc7aa", cup, croissant),
  bibliotheque: paper("#cdd5c1", "#bcc7ae", book, spines),
  fenetre: paper("#cfdfe1", "#bcd1d5", cat, pots),
  marche: paper("#f3dba6", "#ebcb86", fruit, carrot),
  jardin: paper("#d2dcc4", "#c0cdae", sprig, rose),
  bouquinistes: paper("#c4d6da", "#b1c8cd", plane, arches),
  atelier: paper("#eebfa9", "#e6ab91", nib, loops),
  train: paper("#dfd0e0", "#d1bed4", cypress, lavender),
};

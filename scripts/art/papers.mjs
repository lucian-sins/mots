// The paper behind a deck's card on wide screens: a small pattern taken from its scene, tone on tone,
// like the endpapers of a book. 144 × 144, repeats in both directions.
import { at, circle, ellipse, group, line, path, range, rect } from "./kit.mjs";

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

const boat = (a) => [path("M-26 12H26C24 21 18 26 10 26H-10C-18 26 -24 21 -26 12Z", a), path("M3 7H24C22 -6 14 -18 3 -27Z", a), path("M-3 7H-22C-13 -2 -7 -11 -3 -22Z", a)];
const anchor = (a) => [circle(0, -20, 5.5, "none", { stroke: a, "stroke-width": 4 }), line("M0 -14V22M-11 -6H11M-20 6C-20 16 -11 23 0 23S20 16 20 6M-26 11L-20 4L-13 10M26 11L20 4L13 10", a, 4.5)];
const peaks = (a, b) => [path("M-32 20L-8 -22L5 -1L12 -12L32 20Z", a), path("M-8 -22L-1 -10.5L-7 -6L-12 -9L-17 -6Z", b)];
const fir = (a) => [path("M0 -30L12 -11H6L17 5H9L20 20H-20L-9 5H-17L-6 -11H-12Z", a), rect(-2.5, 20, 5, 8, a)];
const parasol = (a, b) => [path("M-28 0C-28 -17 -15 -27 0 -27S28 -17 28 0C23 -4 18 -4 14 0C9 -4 4 -4 0 0C-4 -4 -9 -4 -14 0C-18 -4 -23 -4 -28 0Z", a), line("M0 -27C-8 -20 -13 -11 -14 -2M0 -27C8 -20 13 -11 14 -2", b, 2.5), rect(-2, -3, 4, 30, a, 2)];
const shell = (a, b) => [path("M0 20C-25 13 -28 -8 -17 -16C-12 -21 -5 -22 0 -19C5 -22 12 -21 17 -16C28 -8 25 13 0 20Z", a), line("M0 16V-16M0 16L-14 -11M0 16L14 -11", b, 2.5)];
const loaf = (a, b) => [path("M-30 4C-30 -11 -18 -16 0 -16S30 -11 30 4C30 12 24 14 18 14H-18C-24 14 -30 12 -30 4Z", a), line("M-18 3C-17 -4 -14 -8 -9 -10M-5 3C-4 -4 -1 -8 4 -10M8 3C9 -4 12 -8 17 -10", b, 3.5)];
const wheat = (a) => group([line("M0 30V-6", a, 3), range(4, (i) => [-1, 1].map((s) => group(path("M0 0C-1 -8 5 -13 12 -14C13 -6 8 0 0 0Z", a), { transform: `translate(0 ${10 - i * 9}) scale(${s} 1)` }))), path("M0 -19C-5 -24 -4 -31 0 -35C4 -31 5 -24 0 -19Z", a)], { transform: "rotate(16)" });
const lantern = (a, b) => [path("M-14 -10L-8 -23H8L14 -10Z", a), path("M-11 -7H11L7 11H-7Z", a), line("M0 -4V8", b, 2.5), rect(-9, 13, 18, 4, a, 2), rect(-2.5, 16, 5, 9, a), rect(-10, 24, 20, 5, a, 2.5), circle(0, -27, 3, a)];
const beech = (a, b) => group([path("M0 24C-16 16 -20 -4 0 -26C20 -4 16 16 0 24Z", a), line("M0 30V-14M0 6L-9 -3M0 6L9 -3M0 14L-8 7M0 14L8 7", b, 2.5)], { transform: "rotate(28)" });
const reel = (a, b) => [circle(0, 0, 23, a), range(5, (i) => circle(Math.sin(i * 1.2566) * 12.5, -Math.cos(i * 1.2566) * 12.5, 5, b)), circle(0, 0, 3, b)];
const star = (a) => path(`${range(5, (i) => { const p = (k, r) => [Math.cos(((i * 72 - 90 + k) * Math.PI) / 180) * r, Math.sin(((i * 72 - 90 + k) * Math.PI) / 180) * r].map((v) => v.toFixed(1)).join(" "); return `${i ? "L" : "M"}${p(0, 22)}L${p(36, 10)}`; }).join("")}Z`, a, { stroke: a, "stroke-width": 5, "stroke-linejoin": "round" });
const mill = (a, b) => [path("M-8 0L-12 28H12L8 0Z", a), range(4, (i) => group([rect(-1.8, -28, 3.6, 28, a, 1.8, { stroke: b, "stroke-width": 2.4 }), rect(1.8, -28, 8, 19, a, 1, { stroke: b, "stroke-width": 2.4 }), rect(-1.8, -28, 3.6, 28, a, 1.8)], { transform: `translate(0 -4) rotate(${45 + i * 90})` })), circle(0, -4, 3, b)];
const sunflower = (a, b) => [range(12, (i) => group(path("M0 -9C-6 -15 -5 -23 0 -28C5 -23 6 -15 0 -9Z", a), { transform: `rotate(${i * 30})` })), circle(0, 0, 10, a), circle(0, 0, 6, b)];
const balloon = (a, b) => [path("M0 -30C15 -30 24 -20 24 -8C24 5 13 11 7 20H-7C-13 11 -24 5 -24 -8C-24 -20 -15 -30 0 -30Z", a), line("M0 -28C-10 -20 -11 4 -4 18M0 -28C10 -20 11 4 4 18", b, 2.5), rect(-5.5, 23, 11, 8, a, 2)];
const cloudlet = (a) => path("M-24 12C-32 12 -33 1 -25 -1C-25 -9 -16 -12 -11 -8C-8 -19 6 -21 11 -11C18 -14 25 -8 23 -1C32 0 32 12 24 12Z", a);

const decker = (a, b) => [path("M-30 18V-16C-30 -20 -28 -22 -24 -22H20C26 -22 28 -19 28.5 -14L30 2V18Z", a), ...range(4, (i) => rect(-25 + i * 13, -16, 9, 10, b, 1.5)), ...range(3, (i) => rect(-25 + i * 13, 2, 9, 9, b, 1.5)), rect(-30, -3, 59, 2.5, b), ...[-16, 16].map((x) => [circle(x, 19, 8, b), circle(x, 19, 5.5, a)])];
const phoneBox = (a, b) => [path("M-16 28V-18C-16 -24 -8 -28 0 -28S16 -24 16 -18V28Z", a), rect(-10, -18, 20, 4, b, 1), ...range(4, (j) => range(3, (i) => rect(-10 + i * 7.2, -10 + j * 8, 5.6, 6, b, 0.8)))];
const teapot = (a, b) => [line("M17 -7C31 -11 35 4 18 14", a, 4.5), path("M-16 -5C-24 -6 -25 -16 -32 -18C-33 -9 -30 10 -14 15Z", a), path("M-19 3C-19 -9 -11 -15 0 -15S19 -9 19 3S11 22 0 22S-19 15 -19 3Z", a), path("M-11 -14C-10 -21 10 -21 11 -14Z", a), circle(0, -23, 3.5, a), line("M-12 3C-12 -3 -9 -7 -5 -9M-10 -12.5H10", b, 2.5)];
const cupcake = (a, b) => [path("M-16 3H16L11 27H-11Z", a), line("M-8 9L-5.5 22M0 9V22M8 9L5.5 22", b, 2.5), path("M-21 0C-25 -9 -17 -13 -13 -12C-15 -20 -7 -23 -3 -21C-1 -28 9 -27 8 -20C15 -20 16 -14 13 -12C19 -12 25 -8 21 0Z", a, { stroke: b, "stroke-width": 2 }), circle(3, -28, 4, a)];
const fish = (a, b) => group([path("M-32 0C-20 -16 4 -18 18 -4L32 -14C29 -5 29 5 32 14L18 4C4 18 -20 16 -32 0Z", a), circle(-21, -3, 2.4, b), line("M-13 -9C-10 -3 -10 3 -13 9M-2 -5C1 -2 1 2 -2 5M7 -4C10 -1 10 2 7 4", b, 2.5)], { transform: "rotate(-14)" });
const chips = (a, b) => [...[[-13, -10], [-6, -3], [1, 5], [8, -6], [14, 11]].map(([x, turn]) => group(rect(-3, -30, 6, 34, a, 1, { stroke: b, "stroke-width": 1.5 }), { transform: `translate(${x} 4) rotate(${turn})` })), path("M-22 -8C-14 -2 14 -2 22 -8L16 26H-16Z", a), line("M-13 5L-9 18M-4 7L-3 18", b, 2.5)];
const cab = (a, b) => [rect(-8, -23, 16, 8, a, 2), path("M-32 13V2C-32 -2 -29 -4 -26 -5L-19 -6L-13 -14C-12 -16 -10 -16.5 -7 -16.5H7C10 -16.5 12 -15.5 14 -13.5L21 -6L27 -4.5C31 -3.5 32 -1 32 2V13Z", a), path("M-13 -6L-8 -12H-1V-6ZM3 -12H8L14 -6H3Z", b), ...range(8, (i) => rect(-22 + i * 5.5, i % 2 ? 2 : -1.5, 5.5, 3.5, b)), ...[-17, 17].map((x) => [circle(x, 13, 9, b), circle(x, 13, 6.5, a)])];
const towers = (a, b) => [path("M-3 28V-18H0V-24H4L6 -34L8 -24H12V-18H15V-8H19V28Z", a), path("M-22 28V-6H-19C-19 -13 -15 -17 -14 -23C-13 -17 -9 -13 -9 -6H-6V28Z", a), line("M4 -10V20M10 -10V20M-14 0V20", b, 2.5)];
const cactus = (a, b) => [line("M0 6H-14V-9M0 12H14V-4", a, 9), path("M-7 28V-21A7 7 0 0 1 7 -21V28Z", a), line("M0 -20V20", b, 2.5), rect(-20, 26, 40, 5, a, 2.5)];
const palm = (a) => [path("M-3 30C-1 14 0 0 3 -12L8 -11C6 2 5 16 6 30Z", a), ...[[-150, 26], [-178, 25], [-112, 21], [-68, 21], [-30, 26], [-2, 25]].map(([turn, l]) => group(path(`M0 0C${l * 0.3} -8 ${l * 0.8} -7 ${l} 3C${l * 0.7} 3 ${l * 0.3} 4 0 3Z`, a), { transform: `translate(5 -12) rotate(${turn}) scale(1 ${Math.abs(turn) > 90 ? -1 : 1})` })), circle(1, -9, 3.5, a), circle(8, -8, 3.5, a)];
/** The waves of black and white stones on the promenade of Copacabana. */
const promenade = (a) => [-14, 2, 18].map((y) => path(`M-34 ${y}C-26 ${y - 16} -20 ${y - 16} -12 ${y}S2 ${y + 12} 10 ${y}S24 ${y - 16} 34 ${y - 2}V${y + 4}C24 ${y - 8} 18 ${y - 4} 10 ${y + 7}S-4 ${y + 17} -12 ${y + 7}S-26 ${y - 6} -34 ${y + 6}Z`, a));
const drum = (a, b) => [path("M-22 -14V14C-22 28 22 28 22 14V-14Z", a), ellipse(0, -14, 22, 9, a, { stroke: b, "stroke-width": 2.5 }), line("M-22 3L-14 15L-7 5L0 17L7 5L14 15L22 3", b, 3)];
const kite = (a, b) => group([path("M0 -30L18 -8L0 18L-18 -8Z", a), line("M0 -30V18M-18 -8H18", b, 2.5), line("M0 18C6 22 -5 25 1 31", a, 2.5), path("M0 24L-7 20V28ZM0 24L7 20V28Z", a)], { transform: "rotate(22)" });
const coconut = (a, b) => [line("M5 -18L12 -32L20 -34", a, 4), path("M-24 2C-24 -12 -14 -19 0 -19S24 -12 24 2S13 26 0 26S-24 16 -24 2Z", a), ellipse(0, -11, 13, 4.5, b), line("M-16 4C-16 10 -13 15 -9 18", b, 2.5)];
const pineapple = (a, b) => [path("M-14 8C-14 -5 -8 -11 0 -11S14 -5 14 8S8 29 0 29S-14 21 -14 8Z", a), ...[-52, -26, 0, 26, 52].map((turn) => group(path("M0 0C-5 -7 -4 -16 0 -23C4 -16 5 -7 0 0Z", a), { transform: `translate(0 -9) rotate(${turn})` })), line("M-12 0L8 24M-13 11L0 27M-3 -10L13 10M12 0L-8 24M13 11L0 27M3 -10L-13 10", b, 2)];
const jungleLeaf = (a, b) => group([path("M0 28C-24 20 -28 -8 0 -30C28 -8 24 20 0 28Z", a), line("M0 32V-22M0 -8L-11 -14M0 4L-17 -3M0 16L-15 11M0 -8L11 -14M0 4L17 -3M0 16L15 11", b, 2.8)], { transform: "rotate(-24)" });
const lily = (a, b) => [...[-64, 64, -34, 34, 0].map((turn) => group(path("M0 0C-10 -10 -10 -26 0 -36C10 -26 10 -10 0 0Z", a, { stroke: b, "stroke-width": 2 }), { transform: `translate(0 14) rotate(${turn})` })), ellipse(0, 18, 25, 6, a)];
const pennants = (a, b) => [line("M-34 -18C-18 -8 18 -8 34 -18", a, 3), ...[[-22, -13], [0, -10], [22, -13]].map(([x, y]) => path(`M${x - 8} ${y}H${x + 8}V${y + 24}L${x} ${y + 17}L${x - 8} ${y + 24}Z`, a, { stroke: b, "stroke-width": 1.5 }))];
const corn = (a, b) => group([path("M-10 6C-11 -12 -6 -28 0 -30C6 -28 11 -12 10 6Z", a), line("M-9 -4H9M-8.5 -12H8.5M-6 -20H6M-3.5 4V-26M3.5 4V-26", b, 1.8), path("M0 28C-14 24 -19 8 -15 -8C-8 -4 -2 8 0 28ZM0 28C14 24 19 8 15 -8C8 -4 2 8 0 28Z", a, { stroke: b, "stroke-width": 1.5 })], { transform: "rotate(18)" });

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
  port: paper("#cbdde4", "#b5ceda", boat, anchor),
  montagne: paper("#dbe7e8", "#c5d8dc", peaks, fir),
  plage: paper("#f0e0c0", "#e5d0a4", parasol, shell),
  boulangerie: paper("#f1dcb7", "#e7ca97", loaf, wheat),
  montmartre: paper("#ead1d3", "#debcc0", lantern, beech),
  cinema: paper("#cdd4dd", "#b9c3d0", reel, star),
  moulin: paper("#dce4c9", "#cad6b1", mill, sunflower),
  montgolfiere: paper("#f3d3c1", "#ebc0aa", balloon, cloudlet),
  london: paper("#d3dbde", "#bfcbd0", decker, phoneBox),
  tea: paper("#eed4cc", "#e3beb3", teapot, cupcake),
  pier: paper("#d2e3e2", "#bad3d5", fish, chips),
  newyork: paper("#f4e1ae", "#ebcf8a", cab, towers),
  diner: paper("#f0c7b0", "#e6af94", cactus, star),
  rio: paper("#cfe0d4", "#b8d0bf", palm, promenade),
  salvador: paper("#f3d8ae", "#e8c48d", drum, kite),
  quiosque: paper("#ece4c4", "#dbd0a2", coconut, pineapple),
  amazonia: paper("#cbd8bf", "#b6c8a8", jungleLeaf, lily),
  junina: paper("#ddd0de", "#ccbbd0", pennants, corn),
};

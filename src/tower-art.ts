// Overdeck art: the four orders, the tower's bosses, crests and the card back.
// Same woodcut language as art.ts (ink, paper, one accent), but the accent is the order's tincture:
// tower.css sets --blood per order, so `.acc` prints red for Warriors, blue for Paladins, gold for Clerics, purple for Bards.
// Every order card is a person doing the order's job. Nobody attacks with a bottle.
import type { Order } from './tower-data';

// ---------------------------------------------------------------- helpers (as in art.ts)

const svg = (cls: string, body: string, vb = '0 0 100 100'): string =>
  `<svg class="art ${cls}" viewBox="${vb}" aria-hidden="true">${body}</svg>`;
const P = (cls: string, d: string, extra = ''): string => `<path class="${cls}" d="${d}"${extra}/>`;
const cut = (d: string, w = 1.6): string => `<path class="cut" stroke-width="${w}" d="${d}"/>`;
const ln = (d: string, w = 1.6): string => `<path class="line" stroke-width="${w}" d="${d}"/>`;
const acl = (d: string, w = 1.6): string => `<path class="acc-s" stroke-width="${w}" d="${d}"/>`;
/** Paper stroke with an ink outline. */
const bone = (d: string, w: number): string => ln(d, w + 2.6) + cut(d, w);
const C = (cls: string, cx: number, cy: number, r: number, sw = 0): string =>
  `<circle class="${cls}" cx="${cx}" cy="${cy}" r="${r}"${sw ? ` stroke-width="${sw}"` : ''}/>`;
const E = (cls: string, cx: number, cy: number, rx: number, ry: number, sw = 0): string =>
  `<ellipse class="${cls}" cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"${sw ? ` stroke-width="${sw}"` : ''}/>`;
const g = (cls: string, body: string, extra = ''): string => `<g class="${cls}"${extra}>${body}</g>`;
const sw = (n: number) => ` stroke-width="${n}"`;
const shadow = (cx: number, rx: number, cy = 93.5, ry = 3.2): string => E('hatch', cx, cy, rx, ry);
const r1 = (n: number): string => (Math.round(n * 10) / 10).toString();
/** Short rays around a point, as ink strokes. */
function rays(cx: number, cy: number, r0: number, r1_: number, n: number, a0 = 0, a1 = 360): string {
  const seg: string[] = [];
  const full = a1 - a0 >= 360;
  for (let i = 0; i < n; i++) {
    const a = ((a0 + ((a1 - a0) * i) / (full ? n : n - 1)) * Math.PI) / 180;
    seg.push(`M${r1(cx + Math.cos(a) * r0)} ${r1(cy + Math.sin(a) * r0)} L${r1(cx + Math.cos(a) * r1_)} ${r1(cy + Math.sin(a) * r1_)}`);
  }
  return seg.join(' ');
}

// ---------------------------------------------------------------- shared anatomy

/** A plain face: paper oval, two eyes, a mouth. cy is the middle of the face. */
const face = (cy: number, mouth = true): string =>
  P('pi', `M43 ${cy} C43 ${cy - 10} 57 ${cy - 10} 57 ${cy} C57 ${cy + 6} 53.6 ${cy + 9} 50 ${cy + 9} C46.4 ${cy + 9} 43 ${cy + 6} 43 ${cy}Z`, sw(1.4)) +
  g('a-eyes', C('ink', 46.8, cy + 0.6, 1.15) + C('ink', 53.2, cy + 0.6, 1.15)) +
  (mouth ? ln(`M48 ${cy + 5} H52`, 1) : '');
/** Two legs and boots, standing. `spread` widens the stance. */
const legs = (spread = 0): string =>
  P('ink', `M41 62 H59 L${61 + spread} 89 H${52 + spread} L50 71 L${48 - spread} 89 H${39 - spread}Z`) +
  P('ink', `M${37 - spread} 88 H${49 - spread} V93.4 H${34 - spread} Q${34 - spread} 89 ${37 - spread} 88Z M${51 + spread} 88 H${63 + spread} Q${66 + spread} 89 ${66 + spread} 93.4 H${51 + spread}Z`) +
  cut(`M${44 - spread / 2} 70 L${43 - spread} 86 M${56 + spread / 2} 70 L${57 + spread} 86`, 1.1);
const hand = (x: number, y: number, r = 3.1): string => C('pi', x, y, r, 1.3);
const arm = (d: string, w = 6.4): string => ln(d, w) + cut(d, 1);
/** Musical note. */
const note = (x: number, y: number, s = 1): string =>
  E('ink', x, y, 2.3 * s, 1.8 * s) + ln(`M${r1(x + 2 * s)} ${y} V${r1(y - 8 * s)} L${r1(x + 6 * s)} ${r1(y - 6.4 * s)}`, 1.3);

// ---------------------------------------------------------------- Warriors (strike)

/** 2 to 4: a squire with a short sword raised. */
function squire(): string {
  const torso = P('ink', 'M38 37 Q50 32 62 37 L64 64 H36Z') + P('acc', 'M44 37 H56 L57.4 63 H42.6Z') +
    cut('M44 37 L42.6 63 M56 37 L57.4 63', 0.9) + ln('M36.6 56 H63.4', 3.2) + P('pi', 'M47.6 54 H52.4 V58 H47.6Z', sw(1));
  const hair = P('ink', 'M41.4 24 C39.6 10.6 60.4 10.6 58.6 24 C56.6 18.6 53 17.4 50 17.4 C47 17.4 43.4 18.6 41.4 24Z') + cut('M46 14.6 Q50 13 54 14.6', 1);
  const left = arm('M39 39 L32.6 50 L35 60') + hand(35.4, 61.4);
  const sword = P('pi', 'M70.4 19 L74.2 19 L73.6 5 L72.3 1.4 L71 5Z', sw(1.3)) + ln('M72.3 6 V17', 0.8) +
    ln('M66.6 20 H78', 2.8) + ln('M72.3 21 V27.4', 2.6) + C('ink', 72.3, 28.6, 1.9);
  const right = g('a-limb', arm('M61 39 L69.4 35.4 L72 25') + sword + hand(72.2, 23.4), ' style="transform-origin:61px 39px"');
  return svg('art-order art-w1', shadow(50, 22) + legs() + left + torso + face(25) + hair + right);
}

/** 5 to 7: a man-at-arms with a long axe. */
function manAtArms(): string {
  const torso = P('ink', 'M36 38 Q50 32 64 38 L65 64 H35Z') + P('carve', 'M36 38 Q41 35 44 36 L43 52 L35.6 52Z M64 38 Q59 35 56 36 L57 52 L64.4 52Z') +
    P('acc', 'M43.6 37 H56.4 L58 63 H42Z') + P('paper', 'M47 44 L50 41 L53 44 L50 52Z') + ln('M35.6 56.6 H64.4', 3.4);
  const coif = P('ink', 'M40.6 20 H59.4 V32 Q50 41 40.6 32Z') + P('pi', 'M44 22 H56 V29 Q50 35.4 44 29Z', sw(1.2)) +
    g('a-eyes', C('ink', 47.2, 25.6, 1.1) + C('ink', 52.8, 25.6, 1.1)) + ln('M48.4 30 H51.6', 0.9);
  const helm = P('ink', 'M39 20 Q50 3 61 20 L67 23.4 H33Z') + cut('M41 19.4 H59', 1.1) + cut('M50 9 V17', 0.9);
  const axe = ln('M27 78 L72 13', 3.2) + cut('M30 73.6 L68 18.6', 0.8) +
    P('pi', 'M65.4 18 C70 6 82 5 89 13 C82 14 77 19 75.4 27 C73 23 69.6 20 65.4 18Z', sw(1.6)) + ln('M70 16.6 C74 12.6 79 11 84 12', 0.9) +
    P('ink', 'M66 15.6 L60.6 9.6 L64.4 8.6 L69 12.4Z');
  const arms = arm('M38 40 L34.6 52 L40.4 60') + arm('M62 40 L63.6 33 L58.6 33.4');
  return svg('art-order art-w2', shadow(50, 24) + legs(1) + torso + coif + helm + g('a-limb', axe + arms + hand(41, 60.4) + hand(57.6, 33.6), ' style="transform-origin:50px 60px"'));
}

/** 8 to 10: a champion in a great helm, greatsword grounded. */
function champion(): string {
  const cape = P('hatch', 'M31 40 L22 86 Q50 92 78 86 L69 40Z') + ln('M31 40 L22 86 M69 40 L78 86', 1.4);
  const torso = P('ink', 'M36 38 Q50 31 64 38 L66 65 H34Z') + P('acc', 'M42.6 37 H57.4 L59.6 64.4 H40.4Z') +
    P('paper', 'M44.6 44 H55.4 L50 52.6Z') + ln('M34.6 57.4 H65.4', 3.2);
  const pauldrons = E('ink', 33.6, 40.6, 7.6, 6.2) + E('ink', 66.4, 40.6, 7.6, 6.2) + cut('M28.6 40 Q33 35.6 38.6 38 M61.4 38 Q67 35.6 71.4 40', 1.2) +
    cut('M29.6 43.6 Q33.6 41 38 42.6 M62 42.6 Q66.4 41 70.4 43.6', 0.9);
  const helm = P('ink', 'M40 11.6 H60 L61.6 35 Q50 38.6 38.4 35Z') + cut('M50 13.6 V34.4', 1.5) + cut('M42 21.4 H58', 2.2) +
    cut('M44.4 27.6 V31.6 M47 27.6 V31.6 M53 27.6 V31.6 M55.6 27.6 V31.6', 0.9) + g('a-eyes', C('acc', 45.6, 21.4, 0.9) + C('acc', 54.4, 21.4, 0.9));
  const plume = P('acc', 'M49 12 C45 3 54 -2 68 3.4 C62 4.6 60 7 60.6 11 C57 8.4 53 9 51.6 12Z') + ln('M49 12 C45 3 54 -2 68 3.4 C62 4.6 60 7 60.6 11', 1.2) +
    cut('M52 8 C55 5 59 4 63 4', 0.9);
  const blade = g('a-blade', P('pi', 'M47.4 49 H52.6 L52.2 86 L50 92 L47.8 86Z', sw(1.5)) + ln('M50 52 V84', 0.9));
  const hilt = ln('M39.4 48.6 H60.6', 3.6) + ln('M50 48 V40.6', 3) + C('ink', 50, 39.4, 2.4) + C('acc', 50, 39.4, 0.9);
  const arms = arm('M33 44 L38.6 50.6 L46.6 47', 6.8) + arm('M67 44 L61.4 50.6 L53.4 47', 6.8);
  return svg('art-order art-w3', shadow(50, 30) + cape + legs(3) + torso + blade + pauldrons + arms + hilt + P('pi', 'M45.4 41.6 H54.6 V47 H45.4Z', sw(1.3)) + ln('M50 41.6 V47', 0.9) + helm + plume);
}

// ---------------------------------------------------------------- Paladins (guard)

/** 2 to 4: a shield-bearer with a round-topped shield and a mace. */
function shieldBearer(): string {
  const torso = P('ink', 'M38 37 Q50 32 62 37 L64 64 H36Z') + cut('M52 40 V62 M57 40 L58.4 62', 0.9) + ln('M36.6 56.6 H63.4', 3);
  const cap = P('ink', 'M41 23 C40 9 60 9 59 23 L57 19.6 H43Z') + cut('M45 14.6 Q50 12 55 14.6', 1) + ln('M50 17 V27', 2.2);
  const mace = ln('M71 52 V26', 2.8) + C('ink', 71, 21, 5.4) + ln(rays(71, 21, 5, 8.6, 8), 2) + C('paper', 69.6, 19.6, 1.1);
  const right = g('a-limb', arm('M61 39 L68 48 L70.6 43') + mace + hand(71, 44), ' style="transform-origin:61px 39px"');
  const shield = P('pi', 'M23 40 Q37 35 51 40 V58 Q51 73 37 81 Q23 73 23 58Z', sw(2.4)) +
    P('acc', 'M32.6 38.2 Q37 37 41.4 38.2 V78 L37 81 L32.6 78Z') + ln('M25.4 50 H48.6', 1.2) +
    C('ink', 37, 54, 3.2) + C('paper', 36.2, 53.2, 0.9) + C('ink', 27.6, 44, 0.9) + C('ink', 46.4, 44, 0.9);
  return svg('art-order art-p1', shadow(48, 24) + legs() + torso + face(25) + cap + right + shield);
}

/** 5 to 7: a knight behind a kite shield, sword at the shoulder. */
function knight(): string {
  const cape = P('hatch', 'M34 40 L28 84 H74 L67 40Z');
  const torso = P('ink', 'M37 38 Q50 32 63 38 L65 64 H35Z') + ln('M35.4 57 H64.6', 3);
  const helm = P('ink', 'M40.4 12 Q50 6 59.6 12 L61 33 Q50 38 39 33Z') + P('paper', 'M43 20 H57 V24.6 H51.6 V32 H48.4 V24.6 H43Z') +
    g('a-eyes', C('ink', 46.2, 22.4, 1) + C('ink', 53.8, 22.4, 1)) + cut('M50 8.6 V17', 1) +
    P('acc', 'M50 8 C52 2 60 1 66 5 C61 6 59 8 58 11 C55.6 9 52.6 8.6 50 8Z') + ln('M50 8 C52 2 60 1 66 5', 1.1);
  const sword = g('a-blade', P('pi', 'M70.2 36 L74.2 36 L73.6 9 L72.2 4.6 L70.8 9Z', sw(1.4)) + ln('M72.2 10 V34', 0.8)) +
    ln('M66 37.4 H78.4', 3) + ln('M72.2 38 V46', 2.8) + C('ink', 72.2, 47.4, 2.1);
  const right = arm('M62 40 L69 47 L72 42.6') + sword + hand(72.2, 42);
  const shield = P('pi', 'M20 35 Q36 28 52 35 L51 60 Q46 78 36 90 Q26 78 21 60Z', sw(2.6)) +
    P('acc', 'M21.6 49 L36 38 L50.6 49 L50.4 58.6 L36 47.6 L21.8 58.6Z') + ln('M21.6 49 L36 38 L50.6 49 M21.8 58.6 L36 47.6 L50.4 58.6', 1.1) +
    P('hatch', 'M24.6 64 L36 55 L47.6 64 Q43 76 36 85 Q29 76 24.6 64Z') + C('ink', 36, 34.6, 1) + C('ink', 25, 38, 0.9) + C('ink', 47, 38, 0.9);
  return svg('art-order art-p2', shadow(48, 27) + cape + legs(1) + torso + helm + right + shield);
}

/** 8 to 10: a bulwark. A wall of a shield, a winged helm above it, a spear behind. */
function bulwark(): string {
  const spear = ln('M84 96 V14', 2.8) + P('pi', 'M84 0.6 L88.4 12 L84 16 L79.6 12Z', sw(1.4)) + ln('M84 5 V13', 0.8) +
    P('acc', 'M85.6 20 H98 L94.6 25 L98 30 H85.6Z') + ln('M85.6 20 H98 L94.6 25 L98 30 H85.6', 1);
  const helm = P('ink', 'M39.6 8 Q50 2 60.4 8 L61.6 27 H38.4Z') + P('paper', 'M43 14.6 H57 V18.6 H43Z') +
    g('a-eyes', C('ink', 46.4, 16.6, 1) + C('ink', 53.6, 16.6, 1)) + cut('M50 5 V13', 1) +
    P('pi', 'M38.6 12 C30 10 25 4 24 -1 C30 3 34 4 39.4 5.4Z M61.4 12 C70 10 75 4 76 -1 C70 3 66 4 60.6 5.4Z', sw(1.3)) +
    ln('M29 5.6 L36 9 M71 5.6 L64 9', 0.9);
  const shoulders = P('ink', 'M28 30 Q50 20 72 30 V40 H28Z');
  const feet = P('ink', 'M34 88 H47 V94 H30 Q30 89 34 88Z M53 88 H66 Q70 89 70 94 H53Z');
  const shield = P('pi', 'M22 31 Q50 22 78 31 V82 Q50 92 22 82Z', sw(2.8)) +
    P('acc', 'M43.6 26.8 Q50 26 56.4 26.8 V87.4 Q50 88.2 43.6 87.4Z M23.6 47 H76.4 V59 H23.6Z') +
    ln('M43.6 27 V87.4 M56.4 27 V87.4 M23.6 47 H76.4 M23.6 59 H76.4', 1.1) +
    C('pi', 50, 53, 6.4, 1.6) + ln(rays(50, 53, 7.6, 10.4, 12), 1.1) + C('ink', 50, 53, 2.4) +
    P('hatch', 'M25 62 H42 V84.6 Q33 83.6 25 80.6Z M58 62 H75 V80.6 Q67 83.6 58 84.6Z') +
    C('ink', 27.6, 35, 1.1) + C('ink', 72.4, 35, 1.1) + C('ink', 27.6, 78, 1.1) + C('ink', 72.4, 78, 1.1);
  return svg('art-order art-p3', shadow(50, 32) + spear + feet + shoulders + helm + shield);
}

// ---------------------------------------------------------------- Clerics (mend)

const robe = (w = 0): string =>
  P('ink', `M37 37 Q50 31 63 37 L${71 + w} 92 H${29 - w}Z`) + cut(`M41 60 L${37 - w / 2} 89 M59 60 L${63 + w / 2} 89 M45 66 L44 90 M55 66 L56 90`, 1);
const flame = (x: number, y: number, s = 1): string =>
  g('a-liquid', P('acc', `M${x} ${r1(y - 9 * s)} C${r1(x + 4.4 * s)} ${r1(y - 4 * s)} ${r1(x + 4 * s)} ${r1(y + 1 * s)} ${x} ${r1(y + 2 * s)} C${r1(x - 4 * s)} ${r1(y + 1 * s)} ${r1(x - 4.4 * s)} ${r1(y - 4 * s)} ${x} ${r1(y - 9 * s)}Z`) +
    cut(`M${x} ${r1(y - 3 * s)} V${r1(y + 0.4 * s)}`, 0.9));

/** 2 to 4: an acolyte carrying a candle. */
function acolyte(): string {
  const hood = P('ink', 'M38.6 27 C38.6 8 61.4 8 61.4 27 C61.4 34 56 38.6 50 38.6 C44 38.6 38.6 34 38.6 27Z') + cut('M42 15 Q50 9.6 58 15', 1);
  const stole = P('acc', 'M47 38 H53 V84 L50 88 L47 84Z') + ln('M47 38 V84 L50 88 L53 84 V38', 0.9);
  const candle = P('pi', 'M66.4 38 H71.6 V58 H66.4Z', sw(1.3)) + ln('M69 38 V35', 1) + flame(69, 31) + ln(rays(69, 28, 8.6, 12, 7, 180, 360), 1) +
    P('ink', 'M63 58 H75 L73 61.6 H65Z');
  const right = arm('M61 41 L66 52 L68.4 60', 7) + candle + hand(68.8, 59);
  const left = arm('M39 41 L37 53 L45 58', 7) + hand(46, 58);
  return svg('art-order art-c1', shadow(50, 25) + robe() + stole + left + hood + face(27) + right);
}

/** 5 to 7: a priest with a book, one hand raised. */
function priest(): string {
  const hair = P('ink', 'M41.6 27 C39.6 21 41.6 16.6 44.6 15.6 L44.4 22.6Z M58.4 27 C60.4 21 58.4 16.6 55.4 15.6 L55.6 22.6Z') + P('ink', 'M44.6 31.6 Q50 39.6 55.4 31.6 Q50 34.6 44.6 31.6Z');
  const stole = P('acc', 'M41.6 36.6 L46.6 35 L46 82 H40.6Z M58.4 36.6 L53.4 35 L54 82 H59.4Z') + ln('M40.6 82 H46 M54 82 H59.4', 1) +
    cut('M42.4 74 H45 M55 74 H57.6', 1.1) + ln('M36.6 58 Q50 62 63.4 58', 2);
  const book = P('pi', 'M24 54 L40 50 L42 68 L26 72Z', sw(1.5)) + ln('M32 52 L34 70', 1.1) + P('acc', 'M35.6 55 H39 V63.4 H35.6Z') +
    cut('M36.6 57.6 H38 M36.6 60.4 H38', 0.6) + ln('M27 59 L31 58 M27.6 63 L31.4 62', 0.8);
  const left = arm('M39 41 L33 52 L35 62', 7) + book + hand(35.4, 62.6);
  const blessing = g('a-limb', arm('M61 41 L69.4 37 L72 26', 7) + P('pi', 'M69 26 V17.6 Q69 16 70.4 16 Q71.8 16 71.8 17.6 V15.6 Q71.8 14 73.2 14 Q74.6 14 74.6 15.6 V22 L76.6 20.4 Q78 19.6 78.6 21 L75.6 27.6 Q72 29.6 69 26Z', sw(1.2)), ' style="transform-origin:61px 41px"') +
    acl(rays(73, 17, 9, 14, 7, 200, 340), 1.5);
  return svg('art-order art-c2', shadow(50, 26) + robe(1) + stole + face(25) + hair + left + blessing);
}

/** 8 to 10: a high cleric with mitre, crozier and a sunburst behind the head. */
function highCleric(): string {
  const halo = ln(rays(50, 21, 15.6, 22, 18), 1.2) + C('line', 50, 21, 14.6, 1.3) + C('paper', 50, 21, 13.8);
  const cope = P('ink', 'M34 38 Q50 30 66 38 L78 92 H22Z') + P('acc', 'M45.6 36 H54.4 L57 92 H43Z') + ln('M45.6 36 L43 92 M54.4 36 L57 92', 1) +
    P('paper', 'M50 44 L53 48 L50 52 L47 48Z M50 60 L53 64 L50 68 L47 64Z M50 76 L53 80 L50 84 L47 80Z') +
    cut('M36 60 L30 89 M64 60 L70 89 M39 46 L34 70 M61 46 L66 70', 1.1) + P('carve', 'M34 38 Q40 34.6 45 36 L44.2 50 L33 46Z M66 38 Q60 34.6 55 36 L55.8 50 L67 46Z');
  const mitre = P('pi', 'M41.4 17 L42.6 8 L50 -1 L57.4 8 L58.6 17Z', sw(1.5)) + P('acc', 'M48 2.4 L50 -0.4 L52 2.4 V16.4 H48Z') + ln('M42 13.4 H58', 1.3);
  const crozier = ln('M79 94 V24', 3) + cut('M79 90 V30', 0.8) + ln('M79 24 C79 8 95 9 92 21 C90.6 26.6 84.6 25.6 85.6 20.6', 2.8) + C('ink', 79, 27, 2.6) + C('acc', 85.8, 20.6, 1.5);
  const right = arm('M65 42 L74 52 L78 48', 7) + crozier + hand(79, 48.4, 3.3);
  const orb = arm('M35 42 L27 53 L30 60', 7) + C('pi', 30, 55.6, 6, 1.5) + ln('M24 55.6 H36 M30 49.6 V61.6', 1) + flame(30, 46, 0.8) + hand(31, 62, 3);
  return svg('art-order art-c3', shadow(50, 31) + halo + cope + face(24) + mitre + orb + right);
}

// ---------------------------------------------------------------- Bards (rally)

/** Parti-colored tunic: half accent, half ink. */
const tunic = (): string =>
  P('ink', 'M38 37 Q50 32 62 37 L65 66 L58 63 L50 67 L42 63 L35 66Z') + P('acc', 'M50 34.6 Q56.6 34.6 62 37 L65 66 L58 63 L50 67Z') +
  ln('M50 34.6 V67', 1) + ln('M36.4 55 H63.6', 2.6) + C('pi', 50, 55, 2.2, 1);

/** 2 to 4: a piper with a feathered cap. */
function piper(): string {
  const cap = P('ink', 'M40 21 C40 12 60 12 61 20 L66 22 L60 24 H40Z') + P('acc', 'M57 17 C58 7 65 2 73 2 C69 6 67 11 63 18Z') + ln('M57 17 C58 7 65 2 73 2 M60 15 L69 5', 1);
  const pipe = bone('M52 33 L80 43', 2.2) + ln('M60 36 L60.6 37.6 M65 37.8 L65.6 39.4 M70 39.6 L70.6 41.2', 1) + P('ink', 'M78 40.6 L84 42.6 L82 47 L77 45Z');
  const arms = arm('M39 40 L42 48 L56 37') + arm('M61 40 L68 47 L70 42') + hand(57, 36.2, 2.8) + hand(70, 41.4, 2.8);
  const hop = P('ink', 'M41 62 H59 L63 77 L70 87 H61 L52 74 L49 88 H40Z') + P('ink', 'M38 87 H50 V93.4 H35 Q35 88.6 38 87Z M61 85 L72 85 Q75 88 73 92 H64Z') + cut('M45 70 L44 85 M57 70 L64 82', 1.1);
  return svg('art-order art-b1', shadow(52, 24) + hop + tunic() + face(26, false) + C('ink', 51.6, 32, 1.3) + cap + g('a-limb', pipe + arms, ' style="transform-origin:50px 40px"') + note(82, 26, 0.9) + note(90, 34, 0.7));
}

/** 5 to 7: a lutenist in a wide hat. */
function lutenist(): string {
  const hat = P('ink', 'M30 21 Q50 13 70 21 Q62 23.6 50 23.6 Q38 23.6 30 21Z') + P('ink', 'M41 20 C41 8 59 8 59 20Z') + cut('M42.6 18 H57.4', 1.2) +
    P('acc', 'M57 12 C60 2 68 -1 77 1 C72 4 70 9 65 15Z') + ln('M57 12 C60 2 68 -1 77 1 M60 11 L72 3', 1);
  const lute = ln('M52 55 L78 33', 4.2) + cut('M54 53.4 L75 35.6', 0.8) + P('ink', 'M75 30 L83 26 L85 30.6 L79 36Z') + ln('M78 28 L76 25 M81 26.6 L80 23.4 M83.6 31 L87 30', 1.2) +
    P('pi', 'M30 62 C30 51 44 46 52 54 C58 60 55 72 44 74 C36 75.4 30 70 30 62Z', sw(1.8)) + C('ink', 43, 61.6, 3.6) + C('paper', 43, 61.6, 1.3) +
    ln('M35 69 L47 71', 1.6) + ln('M46 58 L74 34.6 M47.4 60 L75.4 36.4', 0.5);
  const arms = arm('M39 41 L33 52 L40 64') + arm('M61 41 L69 44 L66 41') + hand(41, 65, 2.9) + hand(65.4, 42, 2.9);
  return svg('art-order art-b2', shadow(50, 25) + legs(1) + tunic() + face(27) + hat + g('a-limb', lute + arms, ' style="transform-origin:44px 62px"') + note(20, 40, 0.9) + note(86, 50, 0.8) + note(24, 26, 0.65));
}

/** 8 to 10: a herald sounding a long trumpet hung with a banner. */
function herald(): string {
  const tabard = P('ink', 'M36 37 Q50 31 64 37 L68 68 H32Z') + P('acc', 'M40 36 Q50 33 60 36 L63 68 H37Z') + ln('M40 36 L37 68 M60 36 L63 68', 1) +
    P('paper', 'M50 41 L56 50 L50 62 L44 50Z') + C('ink', 50, 50.6, 2.4) + P('ink', 'M26 37 L38 36 L36 50 L24 48Z M74 37 L62 36 L64 50 L76 48Z') + cut('M27 44 H36 M64 44 H73', 1);
  const hat = P('ink', 'M40 20 C38 9 60 7 61 18 L63 22 H39Z') + cut('M42 18.6 H60', 1.2) + P('acc', 'M42 14 C36 6 28 4 20 7 C27 8.6 31 13 36 19Z') + ln('M42 14 C36 6 28 4 20 7 M39 14 L27 7.6', 1);
  const horn = P('pi', 'M54 29.6 L84 11.4 L92 5 L96.6 13.6 L86.6 16 L55.6 32.6Z', sw(1.5)) + E('ink', 94.6, 9.2, 2.2, 5.2, 0) + ln('M66 22.6 L67.6 25.6 M76 16.6 L77.6 19.6', 1.2);
  const flag = P('acc', 'M62 28.6 L82 16.4 L86 44 L80 39.6 L76 48 L71 42 L66 51Z') + ln('M62 28.6 L82 16.4 L86 44 L80 39.6 L76 48 L71 42 L66 51Z', 1.2) + P('paper', 'M72 27 L76.4 31 L74 37 L69.6 33Z');
  const right = arm('M63 41 L70 34 L64 28.6', 6.6) + hand(63.6, 28.4, 3);
  const left = arm('M37 41 L30 52 L37 58', 6.6) + hand(38, 58.4, 3);
  return svg('art-order art-b3', shadow(50, 28) + legs(2) + tabard + left + face(25, false) + C('ink', 52.6, 30.6, 1.4) + hat + g('a-limb', flag + horn + right, ' style="transform-origin:56px 31px"'));
}

const ORDER_ART: Record<Order, [() => string, () => string, () => string]> = {
  W: [squire, manAtArms, champion],
  P: [shieldBearer, knight, bulwark],
  C: [acolyte, priest, highCleric],
  B: [piper, lutenist, herald],
};
/** Rank titles, low to high, for card names and the gallery. */
export const ORDER_RANKS: Record<Order, [string, string, string]> = {
  W: ['Squire', 'Sergeant', 'Champion'],
  P: ['Sentinel', 'Knight', 'Paragon'],
  C: ['Acolyte', 'Priest', 'Prelate'],
  B: ['Piper', 'Lutenist', 'Herald'],
};
/** 0 for values 2 to 4, 1 for 5 to 7, 2 for 8 and up. */
export const rankTier = (v: number): 0 | 1 | 2 => (v <= 4 ? 0 : v <= 7 ? 1 : 2);
export const orderRank = (order: Order, v: number): string => ORDER_RANKS[order][rankTier(v)];
/** The figure on an order card. */
export const orderArt = (order: Order, v: number): string => ORDER_ART[order][rankTier(v)]();

// ---------------------------------------------------------------- crests (24x24)

const icon = (body: string): string => svg('t-crest', body, '0 0 24 24');
const CRESTS: Record<Order, string> = {
  // Crossed swords.
  W: ln('M4 3.4 L18.4 17.8 M20 3.4 L5.6 17.8', 2.6) + cut('M5.4 4.8 L16 15.4 M18.6 4.8 L8 15.4', 0.7) +
    ln('M14.6 19.6 L20.4 13.8 M9.4 19.6 L3.6 13.8', 2.2) + ln('M18.6 18 L21.4 20.8 M5.4 18 L2.6 20.8', 2.6) + C('acc', 12, 10.4, 1.7),
  // A shield with a pale.
  P: P('ink', 'M12 1.6 L21 4.6 V11.6 C21 16.8 17.4 20.6 12 22.6 C6.6 20.6 3 16.8 3 11.6 V4.6Z') + P('paper', 'M12 4 L18.8 6.2 V11.6 C18.8 15.6 16.2 18.6 12 20.2 C7.8 18.6 5.2 15.6 5.2 11.6 V6.2Z') +
    P('acc', 'M10 4.6 L12 4 L14 4.6 V19.4 L12 20.2 L10 19.4Z') + ln('M5.2 10.6 H18.8', 1.2),
  // A chalice with a flame.
  C: P('ink', 'M5 9.6 H19 C19 14 16.6 16.2 13.2 16.8 V19.6 H16.6 V22.4 H7.4 V19.6 H10.8 V16.8 C7.4 16.2 5 14 5 9.6Z') + cut('M7.4 11.6 C8 13.6 9.4 14.6 11 15', 0.9) +
    P('acc', 'M12 1.2 C14.6 4 14.6 6.6 12 8 C9.4 6.6 9.4 4 12 1.2Z'),
  // A horn with a pennon.
  B: P('ink', 'M2.6 9.4 L16 6.4 L21.4 3.4 V15.6 L16 12.6 L2.6 11.6Z') + cut('M16 7.6 V11.6', 0.9) + ln('M2.6 8.4 V12.6', 2) +
    P('acc', 'M6 12.4 L14 12.8 V21.6 L10 18.6 L6 21.6Z') + C('ink', 21.4, 9.4, 1.2),
};
/** A small heraldic emblem for an order: crossed swords, shield, chalice, horn. */
export const orderEmblem = (order: Order): string => icon(CRESTS[order]);

/** Small pile and status icons on the same 24-unit grid. */
export const TOWER_ICON = {
  deck: icon(P('ink', 'M6 5.6 H20 V22 H6Z') + P('pi', 'M4 2 H17.6 V18.4 H4Z', sw(1.4)) + P('ink', 'M8 15 V8 H9.4 V6.6 H10.6 V8 H11.6 V6.6 H12.8 V8 H13.6 V15Z') + P('paper', 'M10 15 V12 Q10.8 10.6 11.6 12 V15Z')),
  resting: icon(P('ink', 'M12 3 L22 20.6 H2Z') + P('paper', 'M12 9.6 L16 20.6 H8Z') + ln('M12 3 V0.8 M1 20.8 H23', 1.4) + P('acc', 'M12.4 0.6 H17 L15.6 2.2 L17 3.8 H12.4Z')),
  fallen: icon(ln('M5 22.6 V7', 2) + ln('M5 7 L8 2', 2) + P('acc', 'M6.4 9 H19 L15 12.6 L20 16 L13 17 L10 20.6 L6.4 17Z') + ln('M2 22.6 H12', 1.4)),
  guard: icon(P('ink', 'M12 1.6 L21 4.6 V11.6 C21 16.8 17.4 20.6 12 22.6 C6.6 20.6 3 16.8 3 11.6 V4.6Z') + cut('M12 5 V19 M6.4 10.6 H17.6', 1.6)),
  strike: icon(ln('M3 21 L7.4 16.6', 2.8) + ln('M4.6 13.4 L10.6 19.4', 2.2) + P('pi', 'M7.6 14.4 L19.6 2.4 L22 2 L21.6 4.4 L9.6 16.4Z', sw(1.2)) + acl('M14 2 L15 4.6 M20 9 L22.4 10 M17.6 12 L19 14.6', 1.3)),
} as const;

// ---------------------------------------------------------------- card back

/** The card back and deck pile: a tower on a lozenge field. Drawn on a 100 x 140 card. */
export function towerBackArt(): string {
  let field = '';
  for (let y = -10; y <= 150; y += 20) for (let x = (y / 20) % 2 ? 0 : 10; x <= 110; x += 20) field += `M${x} ${y - 10} L${x + 10} ${y} L${x} ${y + 10} L${x - 10} ${y}Z `;
  const tower = P('ink', 'M36 118 V58 H32 V44 H38 V49 H44 V44 H50 V49 H56 V44 H62 V49 H68 V58 H64 V118Z') +
    P('paper', 'M46 118 V102 Q50 95 54 102 V118Z M47.4 80 V70 Q50 66 52.6 70 V80Z') + cut('M38 62 H62 M40 90 H48 M52 86 H60 M40 108 H44 M56 110 H60', 1.1) +
    ln('M50 44 V22', 1.8) + P('acc', 'M51 22 H68 L63.6 27 L68 32 H51Z') + ln('M28 118 H72', 2.4);
  return svg('t-back-art', `<path class="t-lozenge" d="${field}"/>` + C('paper', 50, 76, 37) + C('line', 50, 76, 37, 2) + C('line', 50, 76, 33.6, 0.9) + tower, '0 0 100 140');
}

// ---------------------------------------------------------------- bosses

/** Gatehouse: a keeper whose face is the portcullis. */
function gateWarden(): string {
  const wall = P('ink', 'M8 96 V28 H18 V20 H28 V28 H38 V20 H48 V28 H52 V20 H62 V28 H72 V20 H82 V28 H92 V96Z') +
    cut('M10 40 H30 M70 40 H90 M10 54 H24 M76 54 H90 M10 68 H22 M78 68 H90 M10 82 H22 M78 82 H90 M20 40 V54 M80 40 V54 M16 54 V68 M84 54 V68 M18 68 V82 M82 68 V82', 1.1);
  const arch = P('paper', 'M26 96 V58 A24 24 0 0 1 74 58 V96Z') + ln('M26 96 V58 A24 24 0 0 1 74 58 V96', 2);
  const dark = P('hatch', 'M28 96 V58 A22 22 0 0 1 72 58 V96Z');
  const gate = g('a-body', ln('M34 40 V86 M42 36 V86 M50 35 V86 M58 36 V86 M66 40 V86', 3) + ln('M28 50 H72 M28 62 H72 M28 74 H72', 2.4) +
    P('ink', 'M31.6 86 H36.4 L34 93Z M39.6 86 H44.4 L42 93Z M47.6 86 H52.4 L50 93Z M55.6 86 H60.4 L58 93Z M63.6 86 H68.4 L66 93Z'));
  const eyes = g('a-eyes', P('acc', 'M36.4 52.6 H47.6 V59.6 H36.4Z M52.4 52.6 H63.6 V59.6 H52.4Z') + P('ink', 'M40.6 54 H43.4 V58.4 H40.6Z M56.6 54 H59.4 V58.4 H56.6Z'));
  const keys = g('a-limb', ln('M82 30 C88 36 88 44 84 50', 1.6) + C('line', 84, 54, 3.4, 1.8) + ln('M84 57.6 V70 M84 66 H88 M84 70 H87', 2), ' style="transform-origin:82px 30px"');
  const chains = ln('M30 28 L34 40 M70 28 L66 40', 1.4) + C('line', 31, 31, 1.6, 1) + C('line', 69, 31, 1.6, 1);
  return svg('art-boss t-boss-gate', wall + arch + dark + chains + gate + eyes + keys);
}

/** Armoury: an empty harness that walks, a rack of blades for a back. */
function ironSteward(): string {
  const rack = ln('M22 20 L34 44 M78 20 L66 44 M12 34 L32 50 M88 34 L68 50', 2.6) +
    P('pi', 'M19 14 L24 12 L26 22 L21.6 23Z M81 14 L76 12 L74 22 L78.4 23Z', sw(1.2)) + P('pi', 'M7 31 L11 27 L16 36 L12.6 38Z M93 31 L89 27 L84 36 L87.4 38Z', sw(1.2));
  const body = P('ink', 'M30 46 Q50 36 70 46 L66 78 Q50 86 34 78Z') + cut('M50 44 V80 M36 56 Q50 62 64 56 M37.6 66 Q50 71.6 62.4 66', 1.3) +
    P('acc', 'M45 50 H55 L53 60 H47Z') + C('paper', 40, 50, 1.2) + C('paper', 60, 50, 1.2);
  const helm = P('ink', 'M37 12 Q50 2 63 12 L64 36 L56 42 H44 L36 36Z') + P('paper', 'M40 20 H60 V25 H40Z') + cut('M50 8 V19 M46 30 V38 M50 30 V39 M54 30 V38', 1.2) +
    g('a-eyes', C('acc', 45, 22.6, 1.7) + C('acc', 55, 22.6, 1.7));
  const hollow = P('hatch', 'M42 40 H58 L56 46 H44Z');
  const armL = g('a-limb', P('ink', 'M30 46 L18 52 L14 70 L22 72 L26 58 L34 54Z') + cut('M19 56 L25 58', 1.1) + P('pi', 'M12 70 H24 V80 Q18 84 12 80Z', sw(1.5)) + ln('M16 72 V80 M20 72 V80', 0.9), ' style="transform-origin:30px 46px"');
  const armR = g('a-limb', P('ink', 'M70 46 L82 52 L86 68 L78 70 L74 58 L66 54Z') + cut('M81 56 L75 58', 1.1) +
    ln('M82 92 V40', 2.8) + P('pi', 'M78 40 C76 30 82 22 90 20 C88 28 90 36 86 42Z', sw(1.5)) + C('pi', 82, 69, 4, 1.4), ' style="transform-origin:70px 46px"');
  const legsS = P('ink', 'M36 78 L32 94 H46 L48 82Z M64 78 L68 94 H54 L52 82Z') + cut('M37 86 H45 M55 86 H63', 1.1);
  return svg('art-boss t-boss-steward', shadow(50, 34, 95) + rack + legsS + g('a-body', body + hollow + helm) + armL + armR);
}

/** Crown room: a crown that wears a robe, with nobody in between. */
function hollowRegent(): string {
  const throne = P('hatch', 'M24 96 V26 Q50 10 76 26 V96Z') + ln('M24 96 V26 Q50 10 76 26 V96', 2) + C('pi', 24, 24, 3.4, 1.4) + C('pi', 76, 24, 3.4, 1.4);
  const robe_ = P('ink', 'M34 46 Q50 38 66 46 L82 96 H18Z') + P('acc', 'M44 44 H56 L60 96 H40Z') + ln('M44 44 L40 96 M56 44 L60 96', 1.1) +
    P('paper', 'M50 54 L53 58 L50 62 L47 58Z M50 70 L53.6 75 L50 80 L46.4 75Z') + cut('M34 62 L26 92 M66 62 L74 92', 1.2);
  const ermine = P('pi', 'M30 48 Q50 34 70 48 L68 56 Q50 44 32 56Z', sw(1.5)) + P('ink', 'M38 47 L39 50 L37 50Z M46 43.6 L47 46.6 L45 46.6Z M54 43.6 L55 46.6 L53 46.6Z M62 47 L63 50 L61 50Z');
  const voidHead = E('hatch', 50, 34, 9, 10) + g('a-eyes', C('acc', 46, 33, 1.6) + C('acc', 54, 33, 1.6));
  const crown = g('a-body', P('pi', 'M34 26 L32 8 L41 17 L50 3 L59 17 L68 8 L66 26Z', sw(2)) + ln('M34.6 21.6 H65.4', 1.4) +
    C('acc', 50, 12, 2) + C('ink', 38.6, 16.6, 1.3) + C('ink', 61.4, 16.6, 1.3) + C('pi', 32, 7, 2, 1.1) + C('pi', 50, 2.4, 2, 1.1) + C('pi', 68, 7, 2, 1.1));
  const sceptre = g('a-limb', ln('M80 92 L74 36', 2.8) + P('pi', 'M74 36 L69 29 L73 22 L79 28Z', sw(1.4)) + C('acc', 73.8, 29, 1.6) + E('hatch', 77, 62, 5, 4) + C('pi', 77, 62, 3.4, 1.3), ' style="transform-origin:80px 92px"');
  const glove = E('hatch', 24, 66, 5, 4) + C('pi', 24, 66, 3.4, 1.3);
  return svg('art-boss t-boss-regent', throne + robe_ + ermine + voidHead + crown + glove + sceptre);
}

/** A boss nobody has drawn yet: a shut tower door under a blank shield. Never breaks the screen. */
function unknownBoss(): string {
  return svg('art-boss t-boss-unknown',
    P('ink', 'M14 96 V34 A36 36 0 0 1 86 34 V96Z') + P('hatch', 'M22 96 V36 A28 28 0 0 1 78 36 V96Z') + ln('M50 8 V96 M22 60 H78', 1.6) +
    P('pi', 'M38 36 H62 V50 Q62 60 50 66 Q38 60 38 50Z', sw(2)) + P('acc', 'M47 36 H53 V64 L50 66 L47 64Z') + C('ink', 44, 76, 2) + C('ink', 56, 76, 2));
}

const BOSS_ART: Record<string, () => string> = {
  // Current stand-in keys from tower-data.ts, drawn as the tower's own household.
  warden: gateWarden, rust: ironSteward, crown: hollowRegent,
  gate: gateWarden, steward: ironSteward, regent: hollowRegent,
};
/** A boss portrait by key. Unknown keys get a shut door, so a new boss never breaks the page. */
export const towerBossArt = (key: string): string => (BOSS_ART[key] ?? unknownBoss)();
export const towerBossKeys = (): string[] => Object.keys(BOSS_ART);

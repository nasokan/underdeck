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
  const left = ln('M31 93 V27', 2.8) + C('ink', 31, 25, 3.4) + C('paper', 30.2, 24.2, 0.9) + arm('M39 41 L33 50 L32 57', 7) + hand(31.4, 58);
  return svg('art-order art-c1', shadow(50, 25) + robe() + stole + left + hood + face(27) + right);
}

/** 5 to 7: a priest with a book, one hand raised. */
function priest(): string {
  const hair = P('ink', 'M41.6 27 C39.6 21 41.6 16.6 44.6 15.6 L44.4 22.6Z M58.4 27 C60.4 21 58.4 16.6 55.4 15.6 L55.6 22.6Z') + P('ink', 'M44.6 31.6 Q50 39.6 55.4 31.6 Q50 34.6 44.6 31.6Z');
  const stole = P('acc', 'M41.6 36.6 L46.6 35 L46 82 H40.6Z M58.4 36.6 L53.4 35 L54 82 H59.4Z') + ln('M40.6 82 H46 M54 82 H59.4', 1) +
    cut('M42.4 74 H45 M55 74 H57.6', 1.1) + ln('M36.6 58 Q50 62 63.4 58', 2);
  const mace = ln('M30 90 V38', 2.8) + C('ink', 30, 33, 5) + ln(rays(30, 33, 4.6, 8, 8, 22.5, 382.5), 2) + C('paper', 28.8, 31.8, 1) + C('ink', 30, 91, 1.8);
  const left = mace + arm('M39 41 L33 50 L31 58', 7) + hand(30.6, 59);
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

// ---------------------------------------------------------------- captains (one per order, value 12)

/** Warriors: the Standard-Bearer. A great banner in one hand, a sword in the other. */
function standardBearer(): string {
  const pole = ln('M27 96 V3', 3) + C('pi', 27, 2.6, 2.6, 1.3);
  const flag = g('a-limb', P('acc', 'M28.6 5 H50 L45 12 L51 19 L45 26 L50 33 H28.6Z') + ln('M28.6 5 H50 L45 12 L51 19 L45 26 L50 33 H28.6', 1.4) +
    P('paper', 'M36 12 L42 19 L36 26 L31.6 19Z') + C('ink', 36.4, 19, 1.9), ' style="transform-origin:28px 22px"');
  const torso = P('ink', 'M40 46 Q52 40 64 46 L66 70 H38Z') + P('acc', 'M46 45 H58 L60 69 H44Z') + P('paper', 'M49 51 H55 L52 58Z') + ln('M38.4 63 H65.6', 3.2);
  const helm = P('ink', 'M43 22 Q52 14 61 22 L62.6 42 Q52 46 41.4 42Z') + P('paper', 'M45 29 H59 V33 H53.4 V40 H50.6 V33 H45Z') + g('a-eyes', C('ink', 48.4, 31, 1) + C('ink', 55.6, 31, 1)) +
    P('acc', 'M52 18 C54 11 62 10 68 14 C63 15 61 17 60 20Z') + ln('M52 18 C54 11 62 10 68 14', 1.1);
  const legsS = g('', legs(2), ' transform="translate(2 5)"');
  const left = arm('M49 49 L36 54 L28 47', 6.6) + hand(27.4, 46.6, 3.3);
  const sword = g('a-blade', P('pi', 'M78.4 58 L82.6 58 L82 84 L80.5 89 L79 84Z', sw(1.4))) + ln('M74 57 H87', 3) + ln('M80.5 56 V50', 2.8);
  const right = arm('M63 48 L74 52 L80 51', 6.6) + sword + hand(80.6, 52.6, 3.2);
  return svg('art-order art-cap art-cap-w', shadow(56, 30) + pole + g('', legsS + torso + helm + right, ' transform="translate(8 0)"') + flag + left);
}

/** Paladins: the Bulwark. A crenellated shield as wide as a gate, a hammer over it. */
function bulwarkCaptain(): string {
  const cape = P('hatch', 'M24 30 L14 92 H86 L76 30Z') + ln('M24 30 L14 92 M76 30 L86 92', 1.4);
  const helm = P('ink', 'M40 6 Q50 0 60 6 L62 27 H38Z') + P('paper', 'M43 13 H57 V17 H43Z') + g('a-eyes', C('ink', 46.4, 15, 1) + C('ink', 53.6, 15, 1)) + cut('M50 3 V11', 1) +
    P('pi', 'M40 6 L37 -1 L43 2 L46.6 -3 L50 2 L53.4 -3 L57 2 L63 -1 L60 6Z', sw(1.3)) + C('acc', 50, 3.4, 1.3);
  const hammer = g('a-limb', ln('M80 60 L86 16', 3) + P('pi', 'M76 6 L96 9 L94.6 21 L74.6 18Z', sw(1.7)) + ln('M81 7 L79.6 18.6 M91 8.4 L89.6 20', 1) + P('ink', 'M72 32 L82 28 L86 44 L76 48Z'), ' style="transform-origin:80px 60px"');
  const feet = P('ink', 'M32 89 H46 V95 H28 Q28 90 32 89Z M54 89 H68 Q72 90 72 95 H54Z');
  const shield = P('pi', 'M18 36 V28 H26 V33 H34 V28 H42 V33 H58 V28 H66 V33 H74 V28 H82 V36 V70 Q82 84 50 93 Q18 84 18 70Z', sw(2.8)) +
    P('acc', 'M20 44 H80 V56 H20Z') + ln('M20 44 H80 M20 56 H80', 1.1) +
    P('ink', 'M42 82 V62 H38.6 V57 H43 V59.6 H47.6 V57 H52.4 V59.6 H57 V57 H61.4 V62 H58 V82Z') + P('paper', 'M47.6 82 V74 Q50 70 52.4 74 V82Z') +
    P('hatch', 'M21.6 59 H36 V84 Q24 79 21.6 70Z M64 59 H78.4 V70 Q76 79 64 84Z') + C('ink', 24, 39.6, 1.1) + C('ink', 76, 39.6, 1.1) + C('paper', 30, 50, 1.3) + C('paper', 70, 50, 1.3) + C('paper', 50, 50, 1.6);
  return svg('art-order art-cap art-cap-p', shadow(50, 34) + cape + feet + P('ink', 'M30 26 Q50 16 70 26 V40 H30Z') + helm + hammer + shield);
}

/** Clerics: the Hospitaller. Half armour under the robe, a satchel, a lantern held high. */
function hospitaller(): string {
  const robeH = P('ink', 'M36 40 Q50 33 64 40 L73 93 H27Z') + P('acc', 'M44 39 H56 L58 93 H42Z') + ln('M44 39 L42 93 M56 39 L58 93', 1) +
    P('paper', 'M47.6 50 H52.4 V55.6 H58 V60.4 H52.4 V72 H47.6 V60.4 H42 V55.6 H47.6Z') + cut('M33 62 L29 90 M67 62 L71 90', 1.1);
  const pauldron = E('ink', 34.6, 43, 7, 5.6) + E('ink', 65.4, 43, 7, 5.6) + cut('M30 42 Q34.6 38.6 39.6 41 M60.4 41 Q65.4 38.6 70 42', 1.1);
  const coif = P('ink', 'M40 27 C40 11 60 11 60 27 C60 34 56 38.6 50 38.6 C44 38.6 40 34 40 27Z') + face(27) + P('ink', 'M42.6 21 Q50 15.6 57.4 21 L57.4 18 Q50 12.6 42.6 18Z');
  const lantern = g('a-limb', arm('M65 44 L75 36 L77 26', 6.4) + ln('M77 24 V17', 1.5) + P('ink', 'M71 8 L77 3 L83 8 V10 H71Z') + P('pi', 'M71.6 10 H82.4 V23 H71.6Z', sw(1.5)) + P('ink', 'M70 23 H84 V25.6 H70Z') +
    flame(77, 19.6, 0.75) + acl(rays(77, 14, 11, 16.6, 9, 170, 370), 1.5) + hand(77, 26.6, 3), ' style="transform-origin:65px 44px"');
  const satchel = ln('M62 42 L34 66', 1.8) + P('pi', 'M23 62 H41 V79 Q32 82 23 79Z', sw(1.7)) + P('ink', 'M23 62 H41 V68 Q32 72 23 68Z') + C('paper', 32, 68.6, 1.3);
  const left = arm('M35 45 L28 56 L31 63', 6.4) + hand(31.6, 63.6, 3);
  return svg('art-order art-cap art-cap-c', shadow(50, 30) + robeH + pauldron + satchel + left + coif + lantern);
}

/** Bards: the Skald. A fur mantle, a long beard, a lyre raised mid-verse. */
function skald(): string {
  const mantle = P('ink', 'M30 40 Q50 30 70 40 L76 70 Q64 62 50 70 Q36 62 24 70Z') + cut('M33 46 l3 6 l3 -6 l3 6 l3 -6 M55 46 l3 6 l3 -6 l3 6 l3 -6 M30 60 l3 5 l3 -5 M64 60 l3 5 l3 -5', 1.1);
  const tunicS = P('ink', 'M38 44 H62 L66 80 L58 77 L50 81 L42 77 L34 80Z') + P('acc', 'M50 44 H62 L66 80 L58 77 L50 81Z') + ln('M50 44 V81', 1) + ln('M36 66 H64', 2.6);
  const head = face(26, false) + P('ink', 'M41 23 C39 10 61 10 59 23 C56 18.6 53 17.6 50 17.6 C47 17.6 44 18.6 41 23Z') + P('acc', 'M40.6 19 H59.4 V21.6 H40.6Z') +
    P('pi', 'M43.6 30 Q43 44 50 52 Q57 44 56.4 30 Q50 34.6 43.6 30Z', sw(1.3)) + ln('M47.6 36 V45 M50 36 V48.6 M52.4 36 V45', 0.8) + E('ink', 50, 31.6, 2, 1.5);
  const lyre = g('a-limb', arm('M66 42 L76 34 L78 26', 6.4) + P('pi', 'M70 4 C66 14 70 22 78 24 C86 22 90 14 86 4 L83 5 C85 13 83 18 78 19.6 C73 18 71 13 73 5Z', sw(1.5)) + ln('M68 5 H88', 2.4) +
    ln('M75.4 6 V20 M78 6 V21 M80.6 6 V20', 0.7) + hand(78, 26, 3), ' style="transform-origin:66px 42px"');
  const left = arm('M34 42 L24 50 L22 40', 6.4) + hand(21.6, 39, 3);
  return svg('art-order art-cap art-cap-b', shadow(50, 28) + g('', legs(1), ' transform="translate(0 4)"') + tunicS + mantle + head + left + lyre + note(12, 26, 1) + note(92, 40, 0.8) + note(30, 14, 0.7));
}

const CAPTAIN_ART: Record<Order, () => string> = { W: standardBearer, P: bulwarkCaptain, C: hospitaller, B: skald };
export const CAPTAIN_NAMES: Record<Order, string> = { W: 'Standard-Bearer', P: 'Bulwark', C: 'Hospitaller', B: 'Skald' };
/** The captain of an order. */
export const captainArt = (order: Order): string => CAPTAIN_ART[order]();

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
  get coffer() { return COFFER_ICON; },
  deck: icon(P('ink', 'M6 5.6 H20 V22 H6Z') + P('pi', 'M4 2 H17.6 V18.4 H4Z', sw(1.4)) + P('ink', 'M8 15 V8 H9.4 V6.6 H10.6 V8 H11.6 V6.6 H12.8 V8 H13.6 V15Z') + P('paper', 'M10 15 V12 Q10.8 10.6 11.6 12 V15Z')),
  resting: icon(P('ink', 'M12 3 L22 20.6 H2Z') + P('paper', 'M12 9.6 L16 20.6 H8Z') + ln('M12 3 V0.8 M1 20.8 H23', 1.4) + P('acc', 'M12.4 0.6 H17 L15.6 2.2 L17 3.8 H12.4Z')),
  fallen: icon(ln('M5 22.6 V7', 2) + ln('M5 7 L8 2', 2) + P('acc', 'M6.4 9 H19 L15 12.6 L20 16 L13 17 L10 20.6 L6.4 17Z') + ln('M2 22.6 H12', 1.4)),
  guard: icon(P('ink', 'M12 1.6 L21 4.6 V11.6 C21 16.8 17.4 20.6 12 22.6 C6.6 20.6 3 16.8 3 11.6 V4.6Z') + cut('M12 5 V19 M6.4 10.6 H17.6', 1.6)),
  strike: icon(ln('M3 21 L7.4 16.6', 2.8) + ln('M4.6 13.4 L10.6 19.4', 2.2) + P('pi', 'M7.6 14.4 L19.6 2.4 L22 2 L21.6 4.4 L9.6 16.4Z', sw(1.2)) + acl('M14 2 L15 4.6 M20 9 L22.4 10 M17.6 12 L19 14.6', 1.3)),
} as const;

/** A strongbox, for the Almoner's coffer. */
export const COFFER_ICON = icon(P('ink', 'M2.6 9 C2.6 5.6 5 4 8 4 H16 C19 4 21.4 5.6 21.4 9 V20.6 H2.6Z') + cut('M2.6 10.6 H21.4 M7.4 4.6 V20 M16.6 4.6 V20', 0.9) + P('pi', 'M10 9 H14 V14.6 H10Z', sw(1)) + C('acc', 12, 11.6, 1));

// ---------------------------------------------------------------- honours (24x24): medals, pennants and keys won on the climb

const medal = (inner: string): string => P('acc', 'M7 1 H11 L12 6 L13 1 H17 L14.6 9 H9.4Z') + ln('M7 1 H11 L12 6 L13 1 H17 L14.6 9 H9.4Z', 0.8) + C('pi', 12, 15, 7.4, 1.5) + inner;
const HONOURS: Record<string, string> = {
  // A whetstone under a blade.
  whet: P('ink', 'M2 17 L5 13 H22 L19.6 21.6 H3.4Z') + cut('M5.6 15.6 H19.4', 0.9) + P('pi', 'M3 11 L17.6 3 L21 2 L19.6 5 L5 13Z', sw(1.1)) + acl('M21 8 L23 7.4 M19.6 10.6 L22 11.6', 1.3),
  // A pennant on its staff.
  standard: ln('M5 23 V1.6', 2.2) + P('acc', 'M6.4 3 H22 L17.6 8 L22 13 H6.4Z') + ln('M6.4 3 H22 L17.6 8 L22 13 H6.4', 1) + C('paper', 11, 8, 1.7),
  // Three chevrons, pointing up the stair.
  vanguard: P('ink', 'M12 1.6 L21.6 10 V14.6 L12 6.4 L2.4 14.6 V10Z') + P('acc', 'M12 9 L21.6 17.4 V22 L12 13.8 L2.4 22 V17.4Z') + ln('M12 9 L21.6 17.4 V22 L12 13.8 L2.4 22 V17.4Z', 0.8),
  // A length of battlement.
  bulwark: P('ink', 'M2 22.4 V8 H6 V11 H10 V8 H14 V11 H18 V8 H22 V22.4Z') + cut('M2 15 H22 M8 15 V22 M16 15 V22 M12 11.6 V15', 0.9) + P('acc', 'M10 22.4 V19 Q12 16.6 14 19 V22.4Z'),
  // A round shield with a sunburst boss.
  aegis: C('ink', 12, 12, 10.4) + C('paper', 12, 12, 7.8) + ln(rays(12, 12, 4, 7.4, 8), 1.1) + C('acc', 12, 12, 3) + C('line', 12, 12, 3, 0.9),
  // An open hymn book.
  hymnal: P('pi', 'M2 5 C5.6 3.6 9 3.8 12 5.6 C15 3.8 18.4 3.6 22 5 V20 C18.4 18.8 15 19 12 20.6 C9 19 5.6 18.8 2 20Z', sw(1.5)) + ln('M12 5.6 V20.6', 1.2) + ln('M4.6 9 H9.4 M4.6 12 H9.4 M4.6 15 H8', 0.9) +
    E('acc', 16, 14.6, 1.9, 1.5) + acl('M17.8 14.6 V8.4 L20.4 9.4', 1.2),
  // A jar of salve with a leaf.
  salve: P('ink', 'M6 8 H18 V10.6 H17 V20 C17 21.4 16 22.4 14.6 22.4 H9.4 C8 22.4 7 21.4 7 20 V10.6 H6Z') + P('paper', 'M9 13 H15 V19 H9Z') + P('acc', 'M11.2 14 H12.8 V15.2 H14 V16.8 H12.8 V18 H11.2 V16.8 H10 V15.2 H11.2Z') +
    P('acc', 'M12 7 C10 3.6 13 1 18 1.4 C18 5 15.6 7.4 12 7Z') + ln('M12 7 C13 5 15 3.6 17 2.6', 0.8),
  // A note that comes round again.
  encore: ln('M19.6 12 A7.6 7.6 0 1 1 15 5.2', 2) + P('ink', 'M13.4 1.6 L19.4 5 L13.6 8.6Z') + E('acc', 10.6, 14.6, 2.6, 2) + acl('M13 14.6 V8.6', 1.5),
  // A war drum and sticks.
  drums: P('ink', 'M4 10 H20 V19 C20 21 16.4 22.6 12 22.6 C7.6 22.6 4 21 4 19Z') + E('pi', 12, 10, 8, 3, 1.4) + cut('M5.6 14 L9 20.6 L12 14.6 L15 20.6 L18.4 14', 0.9) + ln('M3 1.6 L10 8.6 M21 1.6 L14 8.6', 1.8) + C('acc', 3, 1.8, 1.5) + C('acc', 21, 1.8, 1.5),
  // A marching pack with a bedroll.
  packs: P('ink', 'M5 9 C5 6.6 7 6 12 6 C17 6 19 6.6 19 9 V20.6 C19 21.8 18 22.6 16.8 22.6 H7.2 C6 22.6 5 21.8 5 20.6Z') + cut('M5.6 12.6 C9 14.4 15 14.4 18.4 12.6', 1) + P('paper', 'M10.4 13 H13.6 V16.6 H10.4Z') +
    P('acc', 'M3.6 2 H20.4 V6 H3.6Z') + ln('M3.6 2 H20.4 V6 H3.6Z', 0.9) + ln('M8 2 V6 M16 2 V6', 0.9),
  // A sheaf of wheat.
  forage: ln('M12 23 V8 M12 20 L6 12 M12 20 L18 12', 1.5) + P('acc', 'M12 1 L14 4.6 L12 8 L10 4.6Z M6 4.6 L8.4 8 L6.4 12 L4 8.4Z M18 4.6 L20 8.4 L17.6 12 L15.6 8Z') +
    ln('M12 1 L14 4.6 L12 8 L10 4.6Z M6 4.6 L8.4 8 L6.4 12 L4 8.4Z M18 4.6 L20 8.4 L17.6 12 L15.6 8Z', 0.7) + ln('M8.6 18 H15.4', 2.2),
  // A sealed oath: a medal with a raised hand.
  oath: medal(P('ink', 'M9.6 19 V13.6 Q9.6 12.8 10.3 12.8 Q11 12.8 11 13.6 V11.2 Q11 10.4 11.7 10.4 Q12.4 10.4 12.4 11.2 V11.6 Q12.4 10.8 13.1 10.8 Q13.8 10.8 13.8 11.6 V15 L15 14 Q15.8 13.6 16 14.4 L14.4 18 Q13.6 19.4 12.4 19.4Z')),
};
// The design's eighteen honours. Some share a drawing with an earlier key.
Object.assign(HONOURS, {
  whetstone: HONOURS.whet,
  // A blade with one drop on it.
  firstblood: ln('M3 21 L7.4 16.6', 2.8) + ln('M4.6 13.4 L10.6 19.4', 2.2) + P('pi', 'M7.6 14.4 L19.6 2.4 L22 2 L21.6 4.4 L9.6 16.4Z', sw(1.2)) +
    P('acc', 'M18 12 C19.8 14.6 21 16 21 18 C21 19.8 19.6 21 18 21 C16.4 21 15 19.8 15 18 C15 16 16.2 14.6 18 12Z'),
  // A horn that cracks the wall.
  breach: P('ink', 'M1.6 10 L12 7.4 L17 4.4 V17.6 L12 14.6 L1.6 13Z') + cut('M12 8.6 V13.4', 0.9) + acl('M19.4 6 L22.6 3.6 M20 11 H23.4 M19.4 16 L22.6 18.4', 1.7) + ln('M5 14 L6.4 21.6 H10 L9 14.4', 1.6),
  // A tall shield with a battlement top.
  towershield: P('ink', 'M4 2 H8 V4.6 H10.4 V2 H13.6 V4.6 H16 V2 H20 V17 Q20 20.6 12 22.6 Q4 20.6 4 17Z') + P('paper', 'M6.4 7.6 H17.6 V16.4 Q17.6 18.6 12 20 Q6.4 18.6 6.4 16.4Z') + P('acc', 'M10.4 7.6 H13.6 V19.6 L12 20 L10.4 19.6Z'),
  // A blow turned back off a shield.
  riposte: P('ink', 'M2 3 L12 5 V13 C12 17.4 9.4 20.6 7 22 C4.6 20.6 2 17.4 2 13Z') + cut('M4.4 7 V13.6 C4.4 15.6 5.4 17.4 7 18.8', 1) + acl('M12.6 13 L21 4.6', 2) + P('acc', 'M22.6 2 L22 8 L17 3Z') + ln('M14 16 L18 20 M17 14.6 L21 17', 1.2),
  standing: HONOURS.oath,
  // A field tent with a cross.
  hospital: P('ink', 'M12 3 L23 21.6 H1Z') + P('paper', 'M12 8.6 L18.6 20 H5.4Z') + P('acc', 'M11 11.6 H13 V14 H15.4 V16 H13 V18.6 H11 V16 H8.6 V14 H11Z') + ln('M12 3 V0.8', 1.4),
  litany: HONOURS.hymnal,
  // A candle kept burning.
  vigil: P('pi', 'M9 10 H15 V20 H9Z', sw(1.5)) + P('ink', 'M5.4 20 H18.6 V22.6 H5.4Z') + ln('M12 10 V8', 1.1) + P('acc', 'M12 1 C14.6 3.8 14.6 6.4 12 7.8 C9.4 6.4 9.4 3.8 12 1Z') + ln('M10.4 13 V16', 0.8) + ln('M4 4 L6 5.4 M20 4 L18 5.4 M3 9 H5.4 M21 9 H18.6', 1),
  marching: HONOURS.drums,
  // Three voices: three notes on one beam.
  chorus: ln('M6.4 17 V5.4 L19.4 3 V15', 1.6) + ln('M6.4 8.4 L19.4 6', 1.6) + ln('M12.9 16 V5', 1.6) + E('ink', 4.4, 17.6, 2.6, 2) + E('acc', 10.9, 16.6, 2.6, 2) + E('ink', 17.4, 15.6, 2.6, 2),
  // A ruled ledger with a ribbon marker.
  ledger: P('ink', 'M4 2 H18.6 C19.8 2 20.6 2.8 20.6 4 V22 H6 C4.8 22 4 21.2 4 20Z') + P('paper', 'M7.4 4.6 H18 V19.4 H7.4Z') + ln('M9 8 H16.4 M9 11 H16.4 M9 14 H14', 1) + P('acc', 'M14.6 13 H17.6 V23.4 L16.1 21.6 L14.6 23.4Z'),
  // Two pennants on one staff.
  colour: ln('M4.4 23 V1.4', 2.2) + P('acc', 'M5.8 2.4 H20 L16.6 6 L20 9.6 H5.8Z') + ln('M5.8 2.4 H20 L16.6 6 L20 9.6 H5.8', 0.9) + P('ink', 'M5.8 11.6 H17 L14 14.8 L17 18 H5.8Z'),
  // A charter quartered for the four orders.
  charter: P('pi', 'M3 2.6 H21 V13 C21 17.6 17.4 20.8 12 22.6 C6.6 20.8 3 17.6 3 13Z', sw(1.7)) + P('acc', 'M12 3.4 H20.2 V11.6 H12Z M3.8 11.6 H12 V21.6 C7.4 20 3.8 17 3.8 13Z') + ln('M12 3 V22.4 M3 11.6 H21', 1.2),
  // A long-service ribbon with two bars.
  ribbon: P('acc', 'M7 1.4 H17 V15 L12 12 L7 15Z') + ln('M7 1.4 H17 V15 L12 12 L7 15Z', 1.1) + cut('M9 5 H15 M9 8 H15', 1.3) + C('pi', 12, 18.4, 4.4, 1.4) + C('ink', 12, 18.4, 1.6),
  // A shard of the lantern's glass with light in it.
  dawnshard: P('pi', 'M9 3 L17 6 L15 21.6 L7 14Z', sw(1.7)) + P('acc', 'M10.6 6.4 L14.6 8 L13.6 15.6 L9.4 12Z') + ln('M9 3 L13.6 15.6 M17 6 L7 14', 0.8) + ln('M3 4 L5.6 6 M2 10 H5 M20 2 L18.4 4 M21.6 12 L19 11.6 M20 19 L17.8 17.6', 1.2),
  // A second breath: two gusts and a leaf.
  secondwind: ln('M2 8 H13 C16.6 8 16.6 3 13.4 3 C11.6 3 10.8 4.4 11 5.6 M2 13 H18 C22 13 22 19 18.4 19 C16.6 19 15.8 17.6 16 16.4 M2 18 H10', 1.9) + P('acc', 'M4 2 C7 1.4 9 3 9 5.4 C6.4 6 4.4 4.6 4 2Z'),
});
/** An honour's icon by key. Unknown keys get a plain medal, so a new honour never breaks the page. */
export const honourArt = (key: string): string => icon(HONOURS[key] ?? medal(C('acc', 12, 15, 3) + C('line', 12, 15, 3, 0.9)));
export const honourKeys = (): string[] => Object.keys(HONOURS);

// ---------------------------------------------------------------- scenes

/** The camp landing: a fire on the stair, bedrolls, and an arched window on the land far below. 200 x 100. */
export function campArt(): string {
  const wall = P('carve', 'M0 0 H200 V100 H0Z') ;
  const window_ = P('paper', 'M70 78 V34 A30 30 0 0 1 130 34 V78Z') + ln('M70 78 V34 A30 30 0 0 1 130 34 V78Z', 2.6) +
    C('acc', 112, 30, 7) + ln(rays(112, 30, 9.6, 13.6, 10), 1) +
    P('hatch', 'M72 62 Q86 50 100 60 Q114 48 128 58 V78 H72Z') + ln('M72 62 Q86 50 100 60 Q114 48 128 58', 1.2) +
    P('ink', 'M84 70 V64 L87 61 L90 64 V70Z M92 70 V66 H96 V70Z') + ln('M72 70 Q100 66 128 72', 0.8) + ln('M78 24 q3 -3 6 0 q3 -3 6 0 M92 40 q2.4 -2.4 4.8 0 q2.4 -2.4 4.8 0', 0.9) +
    ln('M100 6 V78', 1.6) + P('ink', 'M64 78 H136 V83 H64Z');
  const stones = cut('M0 20 H60 M140 20 H200 M0 44 H64 M136 44 H200 M0 68 H64 M136 68 H200 M24 0 V20 M44 20 V44 M16 44 V68 M40 68 V84 M176 0 V20 M156 20 V44 M184 44 V68 M160 68 V84', 0.9);
  const floor = P('ink', 'M0 84 H200 V100 H0Z') + cut('M0 90 H200', 0.8);
  const fire = P('ink', 'M30 86 L52 80 M30 80 L52 86') + ln('M29 86 L53 80 M29 80 L53 86', 3) +
    g('a-liquid', P('acc', 'M41 52 C47 60 51 66 49 74 C48 79 44 81 41 81 C37 81 33 78 33 73 C33 69 35 67 36 64 C37 67 38 68 39.6 69 C38.6 63 39 57 41 52Z') + cut('M41 70 C43 73 43 76 41 78', 1.2));
  const bedroll = P('pi', 'M150 84 V76 Q150 72 154 72 H182 Q186 72 186 76 V84Z', sw(1.6)) + C('pi', 154, 78, 6, 1.6) + C('line', 154, 78, 2.6, 1) + ln('M166 72 V84 M176 72 V84', 1);
  const banner = ln('M18 84 V30', 2.2) + P('acc', 'M19.6 32 H36 L32 38 L36 44 H19.6Z') + ln('M19.6 32 H36 L32 38 L36 44 H19.6', 1);
  const shieldP = P('pi', 'M138 58 H150 V68 Q150 76 144 80 Q138 76 138 68Z', sw(1.6)) + ln('M144 58 V80', 1);
  return svg('t-camp-art', wall + stones + window_ + floor + banner + fire + shieldP + bedroll, '0 0 200 100');
}

/** A tall window bearing an order's crest, for the title screen. Lit when the class `lit` is set on a parent. 60 x 100. */
export function orderWindowArt(order: Order): string {
  return svg(`t-window-art t-o-${order}`,
    P('ink', 'M4 100 V34 A26 26 0 0 1 56 34 V100Z') + P('t-glass', 'M9 96 V34 A21 21 0 0 1 51 34 V96Z') + ln('M30 13 V96 M9 62 H51 M9 34 H51', 1.2) +
    C('pi', 30, 48, 13, 1.6) + `<g transform="translate(19.2 37.2) scale(.9)">${CRESTS[order]}</g>` + P('acc', 'M9 84 H51 V96 H9Z') + ln('M9 84 H51', 1), '0 0 60 100');
}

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

/** A boss nobody has drawn yet: a shut tower door under a blank shield. Never breaks the screen. */
function unknownBoss(): string {
  return svg('art-boss t-boss-unknown',
    P('ink', 'M14 96 V34 A36 36 0 0 1 86 34 V96Z') + P('hatch', 'M22 96 V36 A28 28 0 0 1 78 36 V96Z') + ln('M50 8 V96 M22 60 H78', 1.6) +
    P('pi', 'M38 36 H62 V50 Q62 60 50 66 Q38 60 38 50Z', sw(2)) + P('acc', 'M47 36 H53 V64 L50 66 L47 64Z') + C('ink', 44, 76, 2) + C('ink', 56, 76, 2));
}

// ---- the Lantern Court: nine officers of the tower, low to high. Officers, never royals.

const faceAt = (cx: number, cy: number, mouth = true): string => g('', face(cy, mouth), ` transform="translate(${cx - 50} 0)"`);
const dash = (d: string, w: number, pattern: string): string => `<path class="line" stroke-width="${w}" stroke-dasharray="${pattern}" d="${d}"/>`;

/** The Barbican: a broad figure in riveted door-plate, carrying a portcullis as a shield. */
function gatewright(): string {
  const legsG = P('ink', 'M30 80 H47 V95 H25Z M53 80 H70 L75 95 H53Z');
  const body = P('ink', 'M17 42 Q50 26 83 42 L78 84 H22Z') + cut('M50 34 V84', 1.2) +
    [44, 56, 68, 80].map(y => C('paper', 56, y, 1.1) + C('paper', 73.6 - (y - 44) * 0.07, y, 1.1)).join('') +
    P('pi', 'M56 40 H76 V45.6 H56Z M56 62 H75 V67.6 H56Z', sw(1.3)) + C('ink', 60, 42.8, 1) + C('ink', 60, 64.8, 1);
  const helm = P('ink', 'M39 10 H61 L63 35 H37Z') + cut('M50 11 V18 M39.6 26 H60.4', 1.1) + C('paper', 42, 30, 0.9) + C('paper', 58, 30, 0.9) +
    g('a-eyes', P('acc', 'M42.6 19 H57.4 V22.6 H42.6Z') + P('ink', 'M49 19 H51 V22.6 H49Z'));
  const maul = g('a-limb', P('ink', 'M80 42 L92 50 L91 68 L83 68 L83 56 L76 52Z') + ln('M87 95 V46', 3.2) +
    P('pi', 'M77 34 H97 V48 H77Z', sw(1.8)) + ln('M82 34 V48 M92 34 V48', 1), ' style="transform-origin:80px 42px"');
  const grate = P('paper', 'M10 44 H52 V88 H10Z') + ln('M10 44 H52 M14 44 V88 M23.5 44 V88 M33 44 V88 M42.5 44 V88 M52 44 V88', 3) +
    ln('M10 55 H52 M10 66 H52 M10 77 H52 M10 88 H52', 2.4) +
    P('ink', 'M11.4 88 H16.6 L14 96Z M20.9 88 H26.1 L23.5 96Z M30.4 88 H35.6 L33 96Z M39.9 88 H45.1 L42.5 96Z M49.4 88 H54.6 L52 96Z') +
    C('acc', 28.2, 60.4, 1.5) + C('acc', 37.8, 60.4, 1.5);
  return svg('art-boss t-boss-gatewright', shadow(50, 38, 95.5) + legsG + g('a-body', body + helm) + maul + grate);
}

/** The Belfry Stair: thin, hooded and serene, under one great bell, hung about with ropes. */
function bellmaster(): string {
  const beam = ln('M6 4 H94', 4.4) + cut('M10 3.4 H90', 0.8);
  const bell = g('a-limb', P('ink', 'M37 9 Q37 5 50 5 Q63 5 63 9 C63 22 68 29 75 35 H25 C32 29 37 22 37 9Z') + cut('M31 31.4 H69', 1.3) + cut('M43 10 C43 18 41 24 36 29', 1.1) +
    P('acc', 'M44 14 H56 V17 H44Z') + ln('M50 35 V40', 2.2) + C('ink', 50, 42.4, 3.2), ' style="transform-origin:50px 5px"');
  const ropes = ln('M14 4 V66 M24 4 V52 M76 4 V52 M86 4 V66', 1.7) +
    P('acc', 'M11.6 66 H16.4 V76 L14 79 L11.6 76Z M83.6 66 H88.4 V76 L86 79 L83.6 76Z') + P('ink', 'M21.6 44 H26.4 V56 H21.6Z M73.6 44 H78.4 V56 H73.6Z');
  const robeB = P('ink', 'M42 64 H58 L65 96 H35Z') + cut('M46 70 L43 94 M54 70 L57 94 M50 72 V94', 1);
  const hood = P('ink', 'M39 57 C39 42 61 42 61 57 C61 63 56 67 50 67 C44 67 39 63 39 57Z') +
    P('pi', 'M43.6 57 C43.6 50 56.4 50 56.4 57 C56.4 61 53.4 64 50 64 C46.6 64 43.6 61 43.6 57Z', sw(1.2)) +
    g('a-eyes', ln('M45.6 56.6 Q47.2 58.2 48.8 56.6 M51.2 56.6 Q52.8 58.2 54.4 56.6', 1)) + ln('M48 60.6 Q50 61.8 52 60.6', 0.8);
  const arms = arm('M43 68 L30 62 L25 53', 5) + arm('M57 68 L70 62 L75 53', 5) + hand(24.6, 51, 2.8) + hand(75.4, 51, 2.8);
  return svg('art-boss t-boss-bellmaster', shadow(50, 22, 96) + beam + ropes + bell + robeB + arms + hood);
}

/** The Muster Hall: an old commander in a tabard of patched banners. Phase two: cloak off, the door bar in both hands. */
function castellan(phase = 1): string {
  const cloak = P('hatch', 'M25 41 Q50 30 75 41 L86 95 H14Z') + ln('M25 41 L14 95 M75 41 L86 95', 1.5);
  const tabard = P('ink', 'M35 38 Q50 32 65 38 L68 91 H32Z') + P('acc', 'M38.6 39.6 Q44 37.6 50 37.6 V56 H37.4Z') + P('paper', 'M50 56 H64.4 L65.6 74 H50Z') +
    P('carve', 'M37.4 56 H50 V74 H36.2Z') + P('acc', 'M50 74 H65.6 L66.6 89 H50Z') +
    dash('M50 38 V89 M37 56 H64.6 M36 74 H65.8', 1, '2.4 2') + P('ink', 'M54 61 L60 61 L57 69Z') + ln('M33.6 80 H66.4', 2.6);
  const legsC = P('ink', 'M36 88 H48 V95.4 H32 Q32 90 36 88Z M52 88 H64 Q68 90 68 95.4 H52Z');
  const angry = phase === 2;
  const head = faceAt(50, 23, false) + P('ink', 'M41 20.6 C40 8 60 8 59 20.6 L61.6 22.6 H38.4Z') + cut('M42.6 19 H57.4', 1) + C('acc', 50, 13, 1.7) +
    P('pi', 'M44 28.6 Q50 43 56 28.6 Q50 32 44 28.6Z', sw(1.2)) + ln('M48 33 V37 M52 33 V37', 0.7) +
    (angry ? ln('M44.4 20.6 L48.8 22.6 M55.6 20.6 L51.2 22.6', 1.5) : ln('M44.6 21.6 H48.6 M51.4 21.6 H55.4', 1.1));
  if (!angry) {
    const keys = g('a-limb', C('line', 78, 66, 6.6, 2) + ln('M78 72.6 V88 M78 83 H82.6 M78 88 H81.6', 2.2) + ln('M73 70 L66 82 M68.6 77.6 L72 79.6 M66 82 L69 84', 1.8), ' style="transform-origin:78px 60px"');
    const arms = arm('M64 42 L73 52 L77 58') + arm('M36 42 L27 54 L31 65') + hand(31.4, 66) + hand(77.4, 59);
    return svg('art-boss t-boss-castellan', shadow(50, 38, 95.5) + cloak + legsC + g('a-body', tabard + head) + arms + keys);
  }
  const bar = g('a-limb', P('pi', 'M2 37 L90 58 L88.4 67 L0.4 46Z', sw(2)) + ln('M14 40 L12.4 49 M76 54.6 L74.4 63.6', 3.4) + ln('M24 44.6 L60 53.2 M30 49.6 L52 54.8', 0.8), ' style="transform-origin:46px 52px"');
  const arms = arm('M36 42 L28 46 L30 44', 6.8) + arm('M64 42 L68 50 L66 56', 6.8);
  const ring = C('line', 60, 84, 3.4, 1.4) + ln('M60 87.4 V93', 1.6);
  return svg('art-boss t-boss-castellan t-phase-2', shadow(50, 34, 95.5) + legsC + g('a-body', tabard + head) + ring + arms + bar + hand(30, 45.6, 3.6) + hand(66, 57.6, 3.6));
}

/** The Mews: tall, a gauntlet raised, a huge hawk mid-stoop, a cloak of feathers. */
function falconer(): string {
  const scallop = (y: number, x0: number, n: number, w: number) => `M${x0} ${y} ` + Array.from({ length: n }, () => `q${w / 2} 5 ${w} 0`).join(' ');
  const cloak = P('ink', 'M21 46 Q37 34 53 46 L60 95 H14Z') + cut(scallop(56, 23, 4, 7.4) + scallop(66, 20.6, 5, 7.2) + scallop(76, 18.6, 5, 7.8) + scallop(86, 16.6, 5, 8.4), 1.1);
  const head = faceAt(37, 28) + P('ink', 'M28 25 C27 13 47 13 46 25 L48 27 H26Z') + P('acc', 'M30 16 C26 8 20 6 14 8 C20 10 22 14 25 20Z') + ln('M30 16 C26 8 20 6 14 8', 1);
  const armUp = arm('M50 47 L60 44 L64 34', 6.4) + P('pi', 'M58.6 22 H70 L68.6 36 H60Z', sw(1.5)) + ln('M60 31 H69', 1);
  const hawk = g('a-limb',
    P('ink', 'M71 15 C61 4 49 -1 36 1 C46 5 52 10 56 17 C49 14 43 14 37 17 C47 19 55 24 65 27Z') + cut('M44 4.6 C52 7 58 12 63 19 M43 16.6 C50 17.6 57 20.6 63 24', 1) +
    P('ink', 'M80 14 C85 4 93 -1 100 1 C96 7 95 13 93 21 C90 17 86 15 82 17Z') + cut('M94 5 C91 9 89 13 88 16', 1) +
    P('ink', 'M69 12 C78 8 86 14 84 25 C82 31 75 33 70 29 C65 25 64 16 69 12Z') + P('carve', 'M71 16 C76 14 80 18 79 24 C77 27 73 27 71 25Z') +
    P('pi', 'M64 27 C63.6 22.6 71 21.6 72 26.6 C72.6 30 70 32 68 32 L65.6 36 L65 31.6Z', sw(1.2)) + g('a-eyes', C('acc', 67.6, 26.6, 1.3)) +
    ln('M74 31 L71 37.6 M78 30 L77 37 M71 37.6 L69 38.6 M71 37.6 L72.6 39.6 M77 37 L75 38.6 M77 37 L79 38.6', 1.3), ' style="transform-origin:76px 20px"');
  return svg('art-boss t-boss-falconer', shadow(40, 30, 95.5) + cloak + head + armUp + hawk);
}

/** The Rose Window: a figure of leaded glass panes with a soldering iron, under a rose window casting one beam. */
function glazier(): string {
  const petals = Array.from({ length: 8 }, (_, i) => { const a = (i * Math.PI) / 4; return C(i % 2 ? 'hatch' : 'acc', +r1(50 + Math.cos(a) * 12.6), +r1(21 + Math.sin(a) * 12.6), 3.6) + C('line', +r1(50 + Math.cos(a) * 12.6), +r1(21 + Math.sin(a) * 12.6), 3.6, 1); }).join('');
  const rose = C('pi', 50, 21, 20, 2.6) + ln(rays(50, 21, 5, 20, 8, 22.5, 382.5), 1.1) + petals + C('pi', 50, 21, 5, 1.4) + C('acc', 50, 21, 2.2);
  const beam = P('hatch-s', 'M43 41 H57 L72 97 H28Z') + ln('M43 41 L28 97 M57 41 L72 97', 0.8);
  const lead = (d: string) => ln(d, 2);
  const head = P('pi', 'M43 49 L50 44 L57 49 V58 L50 63 L43 58Z', sw(2)) + ln('M50 44 V63 M43 53.4 H57', 1.1) + g('a-eyes', P('acc', 'M45 49.6 H48.6 V52.4 H45Z M51.4 49.6 H55 V52.4 H51.4Z'));
  const torso = P('acc', 'M37 64 H50 L48 76 H35Z') + P('paper', 'M50 64 H63 L65 76 H48Z') + P('hatch', 'M35 76 H48 L50 88 H33Z') + P('acc', 'M48 76 H65 L67 88 H50Z') +
    lead('M37 64 H63 L67 88 H33Z M50 64 L48 76 L50 88 M35 76 H65');
  const legsZ = P('paper', 'M37 88 H47 L45 97 H35Z M53 88 H63 L65 97 H55Z') + lead('M37 88 H47 L45 97 H35Z M53 88 H63 L65 97 H55Z');
  const armL = P('paper', 'M37 64 L24 73 L27 80 L36 73Z') + lead('M37 64 L24 73 L27 80 L36 73Z');
  const armR = g('a-limb', P('paper', 'M63 64 L76 57 L79 63 L65 73Z') + lead('M63 64 L76 57 L79 63 L65 73Z') + ln('M76 60 L88 47', 3) + P('acc', 'M86.6 48.6 L93 39 L90.6 50Z') +
    ln('M93 36 C91 32 96 30 94 26', 1), ' style="transform-origin:63px 64px"');
  return svg('art-boss t-boss-glazier', shadow(50, 26, 96.5, 2.6) + beam + rose + legsZ + g('a-body', torso + head) + armL + armR);
}

/** The Open Bridge: a weathervane helm, a cloak streaming sideways. Phase two: a thunderhead behind, the lightning rod raised. */
function stormwarden(phase = 1): string {
  const bridge = P('ink', 'M0 86 H100 V100 H0Z') + P('paper', 'M8 100 V97 Q19 89 30 97 V100Z M39 100 V97 Q50 89 61 97 V100Z M70 100 V97 Q81 89 92 97 V100Z') + cut('M0 89 H100', 0.9) +
    P('ink', 'M0 86 V52 L6 38 L12 52 V86Z M88 86 V52 L94 38 L100 52 V86Z') + P('paper', 'M4.6 60 H7.4 V68 H4.6Z M92.6 60 H95.4 V68 H92.6Z');
  const cloak = g('a-limb', P('hatch', 'M56 45 C70 40 84 45 99 37 C93 50 96 56 100 63 C88 60 78 66 62 74Z') + ln('M56 45 C70 40 84 45 99 37 C93 50 96 56 100 63 C88 60 78 66 62 74', 1.4) +
    ln('M64 52 C74 50 82 52 90 49 M64 62 C74 60 80 61 88 59', 0.8), ' style="transform-origin:56px 45px"');
  const wind = ln('M66 28 H88 M72 22 H96 M14 30 H30 M8 24 H22', 1);
  const body = P('ink', 'M40 45 Q50 39 60 45 L63 87 H37Z') + cut('M50 46 V84 M43 60 H57', 1) + P('acc', 'M46 48 H54 L53 58 H47Z');
  const helm = P('ink', 'M41 23 Q50 15 59 23 L60.4 41 H39.6Z') + P('paper', 'M43 28.6 H57 V31.6 H43Z') + g('a-eyes', C('acc', 46.6, 30.1, 1.1) + C('acc', 53.4, 30.1, 1.1)) +
    g('a-limb', ln('M50 19 V5', 1.7) + ln('M39 9 H61', 1.7) + P('ink', 'M60 5.6 L67 9 L60 12.4Z M40 5.6 H35 L37.6 9 L35 12.4 H40Z') + C('ink', 50, 4, 1.6), ' style="transform-origin:50px 19px"');
  if (phase !== 2) {
    const rod = ln('M27 92 L36 34', 2.6) + P('pi', 'M36 34 L33.6 26 L39 20 L40.6 28Z', sw(1.3)) + arm('M41 47 L33 54 L32 60', 5.6) + hand(32, 61, 3);
    return svg('art-boss t-boss-stormwarden', bridge + wind + cloak + g('a-body', body + helm) + rod);
  }
  const cloud = P('ink', 'M3 33 C-3 20 9 10 21 14 C25 1 45 -2 54 9 C63 0 85 4 85 17 C97 17 102 30 93 36 H9Z') + P('carve', 'M12 30 C10 22 16 18 22 20 C26 10 42 8 50 16 C44 16 38 20 36 28Z') +
    C('paper', 50, 29, 15.6);
  const bolt = g('a-eyes', P('acc', 'M76 36 L68 54 H75 L69 72 L86 49 H78.6 L84 36Z') + P('acc', 'M16 36 L12 48 H16.6 L13 60 L24 45 H19 L22 36Z'));
  const rod = g('a-limb', ln('M41 52 L30 4', 2.8) + P('pi', 'M30 4 L26 -3 L31.6 -8 L34 0Z', sw(1.3)) + acl('M31 0 L38 8 L33 12 L40 20', 1.8) + arm('M41 47 L34 40 L37 32', 5.8) + hand(37, 31, 3.1), ' style="transform-origin:41px 50px"');
  return svg('art-boss t-boss-stormwarden t-phase-2', cloud + bolt + bridge + cloak + g('a-body', body + helm) + rod);
}

/** The Counting Loft: a smiling, stooped clerk with an iron coffer chained to the chest, and scales. */
function almoner(): string {
  const robeA = P('ink', 'M27 50 C30 34 58 30 69 45 L76 95 H22Z') + cut('M30 70 L27 92 M68 70 L71 92', 1.1);
  const head = faceAt(43, 29, false) + ln('M39.4 33.4 Q43 37.4 46.6 33.4', 1.2) + P('ink', 'M34 27 C33 16 53 16 52 27 L50 23.6 H36Z') +
    C('line', 39.8, 29.6, 2.9, 0.9) + C('line', 46.2, 29.6, 2.9, 0.9) + ln('M42.7 29.4 H43.3', 0.9);
  const chains = dash('M38 55 L31 43 M66 55 L67 43 M38 72 L28 80 M66 72 L74 80', 2.2, '2.2 1.8');
  const coffer = P('pi', 'M37 53 H67 V74 H37Z', sw(2.4)) + ln('M37 59.6 H67 M45 53 V74 M59 53 V74', 1.5) + P('ink', 'M49.4 61 H54.6 V68 H49.4Z') + C('acc', 52, 63.6, 1.2) +
    C('ink', 41, 56.4, 0.8) + C('ink', 63, 56.4, 0.8) + C('ink', 41, 70.6, 0.8) + C('ink', 63, 70.6, 0.8);
  const scales = g('a-limb', ln('M85 37 V29', 1.5) + ln('M72 30 H98', 1.8) + C('ink', 85, 29.6, 1.6) +
    ln('M74 30 L70.6 44 M74 30 L77.4 44 M96 30 L92.6 50 M96 30 L99.4 50', 0.8) + P('pi', 'M68.6 44 H79.4 Q74 49.6 68.6 44Z', sw(1.2)) + P('pi', 'M90.6 50 H101.4 Q96 55.6 90.6 50Z', sw(1.2)) +
    C('acc', 94.6, 48.6, 1.7) + C('acc', 97.6, 48.8, 1.5), ' style="transform-origin:85px 37px"');
  const arms = arm('M66 47 L77 46 L84 39', 6) + arm('M30 52 L24 62 L31 68', 6) + hand(84.6, 38.4, 3) + hand(32, 68.6, 3);
  return svg('art-boss t-boss-almoner', shadow(50, 34, 95.5) + g('a-body', robeA + head) + chains + coffer + arms + scales);
}

/** The Orrery: a robed figure inside turning rings, looking up and away, never at you. */
function astronomer(): string {
  const star = (x: number, y: number, s = 1) => cut(`M${x - 2 * s} ${y} H${x + 2 * s} M${x} ${y - 2 * s} V${y + 2 * s}`, 0.9);
  const robeS = P('ink', 'M37 47 Q50 39 63 47 L70 96 H30Z') + star(44, 60) + star(57, 70, 0.8) + star(41, 82, 0.9) + star(60, 88) + star(51, 54, 0.7) + cut('M50 64 V94', 0.8);
  const hood = P('ink', 'M40.6 33 C40.6 20 59.4 20 59.4 33 C59.4 41 55 45 50 45 C45 45 40.6 41 40.6 33Z') + cut('M50 24 C52 30 52 37 50 43', 0.9);
  const hat = P('ink', 'M41 27 L56 1 L60 27Z') + star(53, 17, 0.8) + C('acc', 56, 1.6, 1.7);
  const scope = g('a-limb', P('pi', 'M57 36 L84 9 L89 14 L61.6 41Z', sw(1.6)) + ln('M68 25.6 L73 30.6 M77 16.6 L82 21.6', 1.2) + arm('M61 49 L69 42 L68 34', 5.6) + hand(68, 33.4, 2.9), ' style="transform-origin:61px 47px"');
  const ring = (rx: number, ry: number, rot: number) => g('', E('cut', 50, 56, rx, ry, 3.4) + E('line', 50, 56, rx, ry, 1.5), ` transform="rotate(${rot} 50 56)"`);
  const rings = g('a-limb', ring(46, 13, -18) + ring(42, 11, 24) + C('acc', 9, 68, 3.4) + C('line', 9, 68, 3.4, 1) + C('pi', 88, 73.6, 2.6, 1.2) + C('ink', 26, 44.6, 2) + C('acc', 90, 43, 2), ' style="transform-origin:50px 56px"');
  const stars = ln('M12 14 H18 M15 11 V17 M88 26 H92 M90 24 V28 M26 6 H29 M27.5 4.5 V7.5', 1.1);
  return svg('art-boss t-boss-astronomer', shadow(50, 28, 96.5, 2.6) + stars + robeS + hood + hat + scope + rings);
}

/** The Lantern: a tall artisan-priest with a lamplighter's pole and the caged sun behind. Phase two: the cage cracked, a silhouette against the glare. */
function lampwright(phase = 1): string {
  const two = phase === 2;
  const sun = two
    ? `<path class="acc" d="${spikePath(50, 24, 17, 40, 14)}"/>` + C('pi', 50, 24, 17.6, 2) + C('acc', 50, 24, 9)
    : ln(rays(50, 24, 22, 29, 16), 1.6) + C('acc', 50, 24, 16.4) + cut('M40 18 C42 13 47 10 52 10', 1.4);
  const cage = two
    ? ln('M50 2 V8 M37 6 L39 17 M63 6 L60 15 M29 24 H36 M64 24 H72 M33 40 L40 34 M67 41 L61 36', 2) + ln('M50 -2 V2', 2.4) + ln('M28 12 L22 4 M73 13 L80 6 M24 36 L16 40', 1.6)
    : C('line', 50, 24, 20, 2.2) + ln('M50 4 V44 M39 7.4 V40.6 M61 7.4 V40.6 M30 24 H70 M32.6 14 H67.4 M32.6 34 H67.4', 1.6) + ln('M50 4 V-2', 2.6) + P('ink', 'M44 1 H56 V5 H44Z');
  const robeL = P('ink', 'M39 55 Q50 49 61 55 L68 96 H32Z') + (two ? '' : P('acc', 'M47 54 H53 V90 L50 93 L47 90Z') + cut('M42 66 L39 93 M58 66 L61 93', 1));
  const head = two
    ? P('ink', 'M41 46 C41 34 59 34 59 46 C59 53 55 57 50 57 C45 57 41 53 41 46Z') + g('a-eyes', C('acc', 46.6, 46, 1.4) + C('acc', 53.4, 46, 1.4))
    : P('ink', 'M40 46 C40 33 60 33 60 46 C60 53 55.6 58 50 58 C44.4 58 40 53 40 46Z') + g('', face(46), ' transform="translate(7.5 6.9) scale(.85)"');
  const pole = g('a-limb', ln(two ? 'M78 96 L66 6' : 'M79 96 L73 14', 2.6) + (two ? ln('M66 6 C63 0 71 -3 72 3', 1.7) : ln('M73 14 C71 7 79 5 79.6 11', 1.7) + flame(77.6, 6, 0.7)) +
    arm(two ? 'M60 58 L70 52 L70 44' : 'M60 58 L71 62 L75 55', 5.6) + (two ? C('ink', 70, 43, 3.2) : hand(75.6, 54, 3)), ' style="transform-origin:76px 96px"');
  const left = two ? arm('M40 58 L29 50 L27 40', 5.6) + C('ink', 27, 39, 3.2) : arm('M40 58 L33 68 L38 74', 5.6) + hand(39, 74.6, 3);
  return svg(`art-boss t-boss-lampwright${two ? ' t-phase-2' : ''}`, shadow(50, 28, 96.5, 2.6) + sun + cage + g('a-body', robeL + head) + left + pole);
}
function spikePath(cx: number, cy: number, rIn: number, rOut: number, n: number): string {
  const pts: string[] = [];
  for (let i = 0; i < n * 2; i++) { const a = (i * Math.PI) / n, r = i % 2 ? rOut * (0.82 + 0.18 * Math.sin(i * 2.3)) : rIn; pts.push(`${r1(cx + Math.cos(a) * r)} ${r1(cy + Math.sin(a) * r)}`); }
  return `M${pts.join(' L')}Z`;
}

const BOSS_ART: Record<string, (phase?: number) => string> = {
  gatewright, bellmaster, castellan, falconer, glazier, stormwarden, almoner, astronomer, lampwright,
  // First-playable stand-in keys, kept so an old save or an unmigrated roster still shows a tower portrait.
  warden: gateWarden, rust: ironSteward, crown: lampwright,
};
/** Bosses with a second-phase portrait. */
export const TOWER_BOSS_PHASED: readonly string[] = ['castellan', 'stormwarden', 'lampwright'];
/** A boss portrait by key and phase (1 or 2). Unknown keys get a shut door, so a new boss never breaks the page. */
export const towerBossArt = (key: string, phase = 1): string => (BOSS_ART[key] ?? unknownBoss)(phase);
export const towerBossKeys = (): string[] => Object.keys(BOSS_ART);

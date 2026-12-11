// The Labyrinth: the third venue of a Fulldeck journey. Pure rules, no DOM.
// Your whole deck is laid out as the passages of a labyrinth. You hold one card, your footing, and may step onto the
// card at the mouth of any passage if it sits one rank above or below. The longer the stride, the more thread each
// step spins. Lighting a torch turns a new footing and starts the stride again. See docs/FULLDECK.md.
import type { Suit } from './data';
import { mkRng, shuffle } from './rng';

export type Seal = 'lit' | 'gilt' | 'echo';
export interface LCard { id: number; suit: Suit; v: number; seal?: Seal }

/** One ring of the labyrinth per season. `open` is how many cards at the mouth of a passage lie face up (0 means all of them). */
export interface LabRing { name: string; text: string; halls: number; deep: number; open: number; target: number; purse: number }
export const LAB_RINGS: readonly LabRing[] = [
  { name: 'The outer coil', text: 'Seven passages, five cards deep, every card face up.', halls: 7, deep: 5, open: 0, target: 100, purse: 8 },
  { name: 'The dim coil', text: 'Seven passages, five deep. Only the first two cards of each passage are lit.', halls: 7, deep: 5, open: 2, target: 125, purse: 11 },
  { name: 'The heart', text: 'Eight passages, five deep. Only the first card of each passage is lit.', halls: 8, deep: 5, open: 1, target: 150, purse: 14 },
];
// Tuning knobs. Targets above were set with scripts/labyrinth-sim.ts.
/** Stepping onto a card of the same suit as your footing. */
export const SUIT_BONUS = 2;
/** An Illuminated card scores this much more. */
export const LIT_BONUS = 3;
/** A Gilded card pays this much gold when taken. */
export const GILT_PAY = 2;
export const HALL_BONUS = 5;
/** Emptying every passage: this, plus one for each card left in the stock. */
export const SWEEP_BONUS = 10;

export interface Lab {
  ring: number; halls: LCard[][]; stock: LCard[]; lead: LCard;
  /** Steps taken in a row since the last torch. */
  streak: number; best: number; score: number; taken: number;
  /** Gold from Gilded cards stepped on in this ring. */
  gold: number;
  /** An Echoing card frees the next step: it may be onto any card. */
  free: boolean; done: boolean; swept: boolean; log: string[];
}

export type LEv =
  | { t: 'take'; id: number; pts: number; gold: number }
  | { t: 'hall'; i: number }
  | { t: 'flip' }
  | { t: 'done'; won: boolean };

export const ringOf = (F: Lab) => LAB_RINGS[Math.min(F.ring, LAB_RINGS.length - 1)];
export const labWon = (F: Lab) => F.score >= ringOf(F).target;
function log(F: Lab, t: string) { F.log.unshift(t); F.log.length = Math.min(F.log.length, 30); }
const RANK: Record<number, string> = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
const SYM: Record<Suit, string> = { S: '♠', C: '♣', D: '♦', H: '♥', J: '✦' };
export const labName = (c: LCard) => (c.suit === 'J' ? 'Joker' : `${RANK[c.v] ?? c.v}${SYM[c.suit]}`);

/** Two cards are neighbours when their ranks are one apart. The Ace sits beside both the King and the 2. A Joker sits beside everything. */
export function neighbours(a: LCard, b: LCard): boolean {
  if (a.suit === 'J' || b.suit === 'J') return true;
  const d = Math.abs(a.v - b.v);
  return d === 1 || d === 12;
}

export function newLab(seed: string, ring: number, deck: LCard[]): Lab {
  const d = LAB_RINGS[Math.min(ring, LAB_RINGS.length - 1)];
  const cards = shuffle(mkRng(seed, 'labyrinth', ring), [...deck].sort((a, b) => a.id - b.id).map(c => ({ ...c })));
  const halls: LCard[][] = Array.from({ length: d.halls }, () => []);
  // Deal across the halls, a row at a time, and keep at least one card back to stand on.
  for (let row = 0; row < d.deep; row++) for (const s of halls) if (cards.length > 1) s.push(cards.pop()!);
  const lead = cards.pop()!;
  const F: Lab = { ring, halls, stock: cards, lead, streak: 0, best: 0, score: 0, taken: 0, gold: 0, free: false, done: false, swept: false, log: [] };
  log(F, `${d.name}. You stand on ${labName(lead)}. Spin ${d.target} Thread to find the way through.`);
  finish(F, []);
  return F;
}

/** The card at the mouth of a passage is its last one. */
export const front = (F: Lab, i: number): LCard | null => F.halls[i]?.[F.halls[i].length - 1] ?? null;
/** Whether the card at this depth from the front (0 is the front) lies face up. */
export const faceUp = (F: Lab, fromFront: number) => ringOf(F).open === 0 || fromFront < ringOf(F).open;
export function canTake(F: Lab, i: number): boolean {
  const c = front(F, i);
  return !F.done && !!c && (F.free || neighbours(c, F.lead));
}
export const takes = (F: Lab) => F.halls.map((_, i) => i).filter(i => canTake(F, i));
export const canFlip = (F: Lab) => !F.done && F.stock.length > 0;

/** What stepping onto this passage's first card would spin. */
export function takeScore(F: Lab, i: number): { pts: number; step: number; suit: number; lit: number; hall: number; gold: number } {
  const c = front(F, i)!;
  const step = F.streak + 1;
  const suit = c.suit !== 'J' && c.suit === F.lead.suit ? SUIT_BONUS : 0;
  const lit = c.seal === 'lit' ? LIT_BONUS : 0;
  const hall = F.halls[i].length === 1 ? HALL_BONUS : 0;
  return { pts: step + suit + lit + hall, step, suit, lit, hall, gold: c.seal === 'gilt' ? GILT_PAY : 0 };
}

export function take(F: Lab, i: number): LEv[] {
  if (!canTake(F, i)) return [];
  const s = takeScore(F, i), c = F.halls[i].pop()!;
  const ev: LEv[] = [{ t: 'take', id: c.id, pts: s.pts, gold: s.gold }];
  F.streak = s.step; F.best = Math.max(F.best, F.streak); F.score += s.pts; F.gold += s.gold; F.taken++;
  F.free = c.seal === 'echo';
  F.lead = c;
  log(F, `Stepped onto ${labName(c)}: step ${s.step}${s.suit ? `, same suit +${s.suit}` : ''}${s.lit ? `, Illuminated +${s.lit}` : ''}${s.hall ? `, passage emptied +${s.hall}` : ''}${s.gold ? `, ${s.gold} gold` : ''}.${F.free ? ' It echoes: step onto any card next.' : ''}`);
  if (s.hall) ev.push({ t: 'hall', i });
  return finish(F, ev);
}

/** Light a torch: the next card of the stock becomes your footing. The stride starts again from one. */
export function flip(F: Lab): LEv[] {
  if (!canFlip(F)) return [];
  F.lead = F.stock.pop()!; F.streak = 0; F.free = false;
  log(F, `A torch shows ${labName(F.lead)}. A new stride begins.`);
  return finish(F, [{ t: 'flip' }]);
}

function finish(F: Lab, ev: LEv[]): LEv[] {
  if (F.done) return ev;
  if (F.halls.every(s => !s.length)) {
    F.swept = true; F.done = true;
    const bonus = SWEEP_BONUS + F.stock.length;
    F.score += bonus;
    log(F, `Every passage is walked. You reach the centre: +${bonus} Thread.`);
  } else if (!F.stock.length && !takes(F).length) {
    F.done = true;
    log(F, 'The last torch is out and no step is left.');
  }
  if (F.done) ev.push({ t: 'done', won: labWon(F) });
  return ev;
}

/** Gold carried out when the ring is done: the purse for reaching the target, one more for every ten Thread past it, and whatever Gilded cards paid. */
export function labGold(F: Lab): number {
  const d = ringOf(F);
  return F.gold + (labWon(F) ? d.purse + Math.floor((F.score - d.target) / 10) : 0);
}

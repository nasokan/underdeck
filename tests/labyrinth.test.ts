import { describe, expect, it } from 'vitest';
import { HALL_BONUS, LAB_RINGS, LCard, LIT_BONUS, SUIT_BONUS, SWEEP_BONUS, canFlip, canTake, flip, labGold, labWon, neighbours, newLab, take, takeScore, takes } from '../src/labyrinth';

const c = (id: number, suit: LCard['suit'], v: number, seal?: LCard['seal']): LCard => ({ id, suit, v, ...(seal ? { seal } : {}) });
function deck(): LCard[] {
  const d: LCard[] = []; let id = 1;
  for (const suit of ['S', 'C', 'D', 'H'] as const) for (let v = 2; v <= 14; v++) d.push({ id: id++, suit, v });
  d.push({ id: id++, suit: 'J', v: 0 }, { id: id++, suit: 'J', v: 0 });
  return d;
}
/** A labyrinth with chosen passages and footing, for exact checks. */
function staged(halls: LCard[][], lead: LCard, stock: LCard[] = []) {
  const F = newLab('STAGE', 0, deck());
  F.halls = halls; F.lead = lead; F.stock = stock; F.streak = 0; F.score = 0; F.gold = 0; F.free = false; F.done = false; F.swept = false;
  return F;
}

describe('the Labyrinth', () => {
  it('lays the whole deck out and is the same for the same seed', () => {
    const a = newLab('SEED', 0, deck()), b = newLab('SEED', 0, deck());
    expect(a.halls.map(h => h.map(x => x.id))).toEqual(b.halls.map(h => h.map(x => x.id)));
    expect(a.halls.length).toBe(LAB_RINGS[0].halls);
    expect(a.halls.every(h => h.length === LAB_RINGS[0].deep)).toBe(true);
    expect(a.halls.flat().length + a.stock.length + 1).toBe(54);
  });
  it('counts ranks one apart as neighbours, wraps the Ace and lets a Joker sit beside anything', () => {
    expect(neighbours(c(1, 'S', 7), c(2, 'H', 8))).toBe(true);
    expect(neighbours(c(1, 'S', 7), c(2, 'H', 7))).toBe(false);
    expect(neighbours(c(1, 'S', 14), c(2, 'H', 2))).toBe(true);
    expect(neighbours(c(1, 'S', 14), c(2, 'H', 13))).toBe(true);
    expect(neighbours(c(1, 'J', 0), c(2, 'H', 5))).toBe(true);
  });
  it('spins one more Thread for each step of a stride and starts again after a torch', () => {
    const F = staged([[c(1, 'H', 9), c(2, 'H', 8)], [c(3, 'C', 4), c(4, 'D', 9)]], c(9, 'S', 7), [c(10, 'S', 5)]);
    expect(takes(F)).toEqual([0]);
    take(F, 0); expect(F.score).toBe(1);
    take(F, 1); expect(F.score).toBe(3);
    expect(F.streak).toBe(2);
    flip(F);
    expect(F.streak).toBe(0); expect(F.lead.id).toBe(10);
    take(F, 1);
    expect(F.score).toBe(3 + 1 + HALL_BONUS);
  });
  it('adds for a matching suit, an Illuminated card and an emptied passage, and pays for Gilded cards', () => {
    const F = staged([[c(1, 'S', 8, 'lit')], [c(2, 'H', 9, 'gilt'), c(3, 'H', 2)]], c(9, 'S', 7));
    expect(takeScore(F, 0)).toMatchObject({ pts: 1 + SUIT_BONUS + LIT_BONUS + HALL_BONUS });
    take(F, 0);
    expect(canTake(F, 1)).toBe(false);
    expect(F.done).toBe(true);
    const G = staged([[c(2, 'H', 9), c(3, 'H', 8, 'gilt')], [c(4, 'C', 2)]], c(9, 'S', 7));
    take(G, 0);
    expect(G.gold).toBe(2); expect(labGold(G)).toBe(2);
  });
  it('lets the step after an Echoing card go anywhere', () => {
    const F = staged([[c(1, 'S', 8, 'echo')], [c(2, 'H', 2), c(3, 'H', 3)]], c(9, 'S', 7), [c(10, 'D', 13)]);
    take(F, 0);
    expect(F.free).toBe(true); expect(canTake(F, 1)).toBe(true);
    take(F, 1);
    expect(F.free).toBe(false); expect(F.streak).toBe(2);
  });
  it('ends with a bonus when every passage is walked, and without one when the torches run out', () => {
    const F = staged([[c(1, 'S', 8)]], c(9, 'S', 7), [c(10, 'D', 13), c(11, 'D', 12)]);
    take(F, 0);
    expect(F.swept).toBe(true); expect(F.done).toBe(true);
    expect(F.score).toBe(1 + SUIT_BONUS + HALL_BONUS + SWEEP_BONUS + 2);
    const G = staged([[c(1, 'S', 2)]], c(9, 'S', 7), [c(10, 'D', 13)]);
    expect(G.done).toBe(false);
    flip(G);
    expect(G.done).toBe(true); expect(G.swept).toBe(false); expect(canFlip(G)).toBe(false); expect(labWon(G)).toBe(false);
  });
  it('pays the hoard plus one gold for every ten Thread past the target', () => {
    const F = staged([[c(1, 'S', 2)]], c(9, 'S', 7));
    F.score = LAB_RINGS[0].target + 25; F.done = true;
    expect(labGold(F)).toBe(LAB_RINGS[0].purse + 2);
  });
});

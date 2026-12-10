import { describe, expect, it } from 'vitest';
import { DRAW, HAND_SIZE, Order, TOWER_BOSSES, WARRIOR_BONUS } from '../src/tower-data';
import { TCard, Tower, bossLeft, canRest, cheapestPayment, intent, mend, newTower, pass, pay, play, preview, rest } from '../src/tower';

let uid = 1000;
const card = (order: Order, v: number): TCard => ({ id: uid++, order, v });
/** A climb with a chosen hand. The deck keeps its seeded order minus nothing: staged cards are extra copies. */
function staged(hand: TCard[], opts: { floor?: number; fallen?: TCard[]; seed?: string } = {}): Tower {
  const T = newTower(opts.seed ?? 'TEST01');
  T.hand = hand;
  T.fallen = opts.fallen ?? [];
  T.floor = opts.floor ?? 0;
  return T;
}
const ids = (cs: TCard[]) => cs.map(c => c.id);

describe('setup', () => {
  it('deals 36 cards, 2 to 10 in four orders, with a full opening hand', () => {
    const T = newTower('ABC123');
    const all = [...T.deck, ...T.hand];
    expect(all).toHaveLength(36);
    expect(T.hand).toHaveLength(HAND_SIZE);
    for (const o of ['W', 'P', 'C', 'B'] as const) expect(all.filter(c => c.order === o).map(c => c.v).sort((a, b) => a - b)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(new Set(all.map(c => c.id)).size).toBe(36);
  });
  it('gives the same climb for the same seed and a different one for another', () => {
    const a = newTower('SEEDAA'), b = newTower('SEEDAA'), c = newTower('SEEDBB');
    expect(a.deck).toEqual(b.deck);
    expect(a.hand).toEqual(b.hand);
    expect(a.decreeStart).toBe(b.decreeStart);
    expect(a.deck).not.toEqual(c.deck);
  });
});

describe('orders', () => {
  it('a single card deals its value and rests', () => {
    const w = card('W', 7), T = staged([w, card('P', 10), card('P', 9)]);
    const p = preview(T, [w.id]);
    expect(p).toMatchObject({ ok: true, shape: 'single', dmg: 7, guard: 0, kills: false });
    play(T, [w.id]);
    expect(T.boss.dmg).toBe(7);
    expect(T.resting).toContain(w);
    expect(T.phase).toBe('pay');
  });
  it('Warriors build: each one already sent adds to the next Warrior play', () => {
    const a = card('W', 3), b = card('W', 4), c = card('W', 5), fodder = [card('P', 10), card('P', 10), card('P', 10)];
    const T = staged([a, b, c, ...fodder]);
    play(T, [a.id]); pay(T, [fodder[0].id]);
    expect(preview(T, [b.id]).dmg).toBe(4 + WARRIOR_BONUS);
    play(T, [b.id]); pay(T, [fodder[1].id]);
    expect(preview(T, [c.id]).dmg).toBe(5 + 2 * WARRIOR_BONUS);
  });
  it('the Warrior bonus applies once to a banner, and every Warrior in it counts afterwards', () => {
    const a = card('W', 2), b = card('W', 3), c = card('W', 4), d = card('W', 5);
    const fodder = [card('P', 10), card('P', 10)], T = staged([a, b, c, d, ...fodder]);
    play(T, [a.id]); pay(T, [fodder[0].id]);
    expect(preview(T, [b.id, c.id]).dmg).toBe(3 + 4 + WARRIOR_BONUS);
    play(T, [b.id, c.id]); pay(T, [fodder[1].id]);
    expect(T.warriors).toBe(3);
    expect(preview(T, [d.id]).dmg).toBe(5 + 3 * WARRIOR_BONUS);
  });
  it('Paladins block this turn only', () => {
    const p = card('P', 4), spare = card('W', 9), spare2 = card('W', 8), T = staged([p, spare, spare2]);
    expect(intent(T).dmg).toBe(6);
    play(T, [p.id]);
    expect(T.phase).toBe('pay');
    expect(T.owed).toBe(2);
    pay(T, cheapestPayment(T));
    expect(T.guard).toBe(0);
    play(T, [T.hand.find(c => c.order !== 'P' && c.order !== 'C')?.id ?? T.hand[0].id]);
    // No guard carried over: the second hit of 6 is owed in full unless that card was a Paladin.
    expect(T.owed === 6 || T.phase !== 'pay').toBe(true);
  });
  it('a full block skips paying and draws', () => {
    const p = card('P', 9), T = staged([p]);
    play(T, [p.id]);
    expect(T.phase).toBe('act');
    expect(T.hand).toHaveLength(DRAW);
    expect(T.fallen).toHaveLength(0);
  });
  it('Clerics return chosen fallen cards to the top of the deck in the chosen order', () => {
    const f1 = card('W', 10), f2 = card('P', 10), f3 = card('B', 2);
    const small = card('C', 5), big = card('C', 6), T = staged([small, big, card('P', 10), card('P', 10)], { fallen: [f1, f2, f3] });
    expect(preview(T, [small.id]).mend).toBe(1);
    expect(preview(T, [big.id]).mend).toBe(2);
    play(T, [big.id]);
    expect(T.phase).toBe('mend');
    expect(mend(T, [f1.id])).toEqual([]); // must return exactly what is owed
    mend(T, [f2.id, f1.id]);
    expect(T.deck.slice(0, 2)).toEqual([f2, f1]);
    expect(T.fallen).toEqual([f3]);
    expect(T.phase).toBe('pay');
    pay(T, cheapestPayment(T));
    // The mended cards are the next two drawn, in order.
    expect(T.hand.slice(-2)).toEqual([f2, f1]);
  });
  it('a Cleric with nothing fallen just deals damage', () => {
    const c = card('C', 8), T = staged([c, card('P', 10)]);
    expect(preview(T, [c.id]).mend).toBe(0);
    play(T, [c.id]);
    expect(T.phase).toBe('pay');
  });
  it('a Bard draws and grants exactly one extra play', () => {
    const b1 = card('B', 3), b2 = card('B', 4), w = card('W', 5), T = staged([b1, b2, w, card('P', 10)], { floor: 1 });
    const top = T.deck[0];
    expect(preview(T, [b1.id])).toMatchObject({ draw: 1, extra: true });
    play(T, [b1.id]);
    expect(T.phase).toBe('extra');
    expect(T.hand).toContain(top);
    expect(preview(T, [b2.id])).toMatchObject({ draw: 1, extra: false });
    play(T, [b2.id]);
    expect(T.phase).toBe('pay'); // the second Bard drew but gave no third play
  });
  it('the extra play can be declined', () => {
    const b = card('B', 3), T = staged([b, card('P', 10), card('P', 10)], { floor: 1 });
    play(T, [b.id]);
    expect(T.phase).toBe('extra');
    pass(T);
    expect(T.phase).toBe('pay');
  });
});

describe('formations', () => {
  it('a banner adds its values and each effect', () => {
    const a = card('P', 6), b = card('P', 7), T = staged([a, b, card('W', 2)]);
    expect(preview(T, [a.id, b.id])).toMatchObject({ ok: true, shape: 'banner', dmg: 13, guard: 13, hit: 0 });
  });
  it('a full party fires all four effects', () => {
    const w = card('W', 5), p = card('P', 4), c = card('C', 6), b = card('B', 3), f = [card('W', 9), card('W', 8)];
    const T = staged([w, p, c, b, card('P', 10)], { floor: 1, fallen: f });
    const pv = preview(T, [w.id, p.id, c.id, b.id]);
    expect(pv).toMatchObject({ ok: true, shape: 'party', guard: 4, mend: 2, draw: 1, extra: true });
    expect(pv.dmg).toBe(5 + 6); // the Rustking cancels the 4 and the 3
  });
  it('rejects mixed cards that are neither a banner nor a full party', () => {
    const w = card('W', 5), p = card('P', 4), c = card('C', 6), T = staged([w, p, c]);
    expect(preview(T, [w.id, p.id]).ok).toBe(false);
    expect(preview(T, [w.id, p.id, c.id]).ok).toBe(false);
    expect(play(T, [w.id, p.id])).toEqual([]);
    expect(T.hand).toHaveLength(3);
    expect(preview(T, [9999]).ok).toBe(false);
    expect(preview(T, [w.id, w.id]).ok).toBe(false);
  });
});

describe('boss rules', () => {
  it('the Warden silences Bards but their damage counts', () => {
    const b = card('B', 6), T = staged([b, card('P', 10)]);
    expect(preview(T, [b.id])).toMatchObject({ dmg: 6, draw: 0, extra: false });
    play(T, [b.id]);
    expect(T.phase).toBe('pay');
  });
  it('the Rustking cancels damage from low cards while effects still work', () => {
    const p = card('P', 4), w = card('W', 4), T = staged([p, w, card('P', 10)], { floor: 1 });
    expect(preview(T, [p.id])).toMatchObject({ dmg: 0, guard: 4 });
    T.warriors = 2;
    expect(preview(T, [w.id]).dmg).toBe(0); // a cancelled Warrior brings no bonus either
    play(T, [w.id]);
    expect(T.warriors).toBe(3); // but still counts as sent
  });
  it('the Hollow Crown names a different order each turn and cancels its damage', () => {
    const T = staged([], { floor: 2 });
    const first = intent(T).named!;
    const named = card(first, 9), other = card(first === 'P' ? 'W' : 'P', 9);
    T.hand = [named, other, card('P', 10), card('P', 10), card('P', 10)];
    expect(preview(T, [named.id]).dmg).toBe(0);
    expect(preview(T, [other.id]).dmg).toBe(9);
    if (first === 'P') expect(preview(T, [named.id]).guard).toBe(9);
    play(T, [other.id]);
    if (T.phase === 'pay') pay(T, cheapestPayment(T));
    expect(intent(T).named).not.toBe(first);
  });
  it('bosses cycle through their hits', () => {
    const T = staged([card('P', 10), card('P', 10), card('P', 10), card('P', 10)]);
    const seen: number[] = [];
    for (let i = 0; i < 4; i++) { seen.push(intent(T).dmg); play(T, [T.hand.find(c => c.order === 'P' && c.v === 10)!.id]); T.boss.dmg = 0; }
    expect(seen).toEqual([6, 6, 10, 6]);
  });
});

describe('taking the hit', () => {
  it('rejects too little, accepts overpayment and moves the cards to Fallen', () => {
    const w = card('W', 2), a = card('C', 3), b = card('B', 9), T = staged([w, a, b]);
    play(T, [w.id]);
    expect(T.owed).toBe(6);
    expect(pay(T, [a.id])).toEqual([]);
    expect(T.phase).toBe('pay');
    pay(T, [b.id]);
    expect(T.fallen).toEqual([b]);
    expect(T.lostCards).toBe(1);
    expect(T.phase).toBe('act');
  });
  it('finds the cheapest payment', () => {
    const T = staged([card('W', 2), card('C', 3), card('B', 4), card('P', 9)]);
    T.phase = 'pay'; T.owed = 7;
    expect(cheapestPayment(T).map(id => T.hand.find(c => c.id === id)!.v).sort()).toEqual([3, 4]);
  });
  it('the climb is lost when the hand cannot cover the hit', () => {
    const w = card('W', 2), T = staged([w, card('C', 3)]);
    const ev = play(T, [w.id]);
    expect(T.screen).toBe('lost');
    expect(ev.some(e => e.t === 'lost')).toBe(true);
    expect(play(T, [T.hand[0].id])).toEqual([]);
  });
});

describe('resting', () => {
  it('returns the chosen fallen card to hand, then the boss hits', () => {
    const f = card('W', 10), T = staged([card('P', 3), card('P', 4)], { fallen: [f, card('B', 2)] });
    expect(canRest(T)).toBe(true);
    rest(T, f.id);
    expect(T.hand).toContain(f);
    expect(T.phase).toBe('pay');
    expect(T.owed).toBe(6);
  });
  it('is refused twice in a row and with nothing fallen', () => {
    const T = staged([card('P', 10)], { fallen: [card('W', 10), card('W', 9)] });
    rest(T, T.fallen[0].id);
    pay(T, cheapestPayment(T));
    expect(canRest(T)).toBe(false);
    expect(rest(T, T.fallen[0].id)).toEqual([]);
    const empty = staged([card('P', 10)]);
    expect(canRest(empty)).toBe(false);
  });
});

describe('floors', () => {
  it('a falling boss does not attack, and Resting goes under the deck', () => {
    const big = [card('W', 10), card('W', 10), card('W', 10)], T = staged([...big, card('P', 2)]);
    const deckBefore = T.deck.length;
    const ev = play(T, ids(big));
    expect(ev.some(e => e.t === 'down')).toBe(true);
    expect(ev.some(e => e.t === 'hit')).toBe(false);
    expect(T.floor).toBe(1);
    expect(T.resting).toHaveLength(0);
    expect(T.deck.length).toBe(deckBefore + 3 - DRAW);
    expect(T.boss).toEqual({ dmg: 0, step: 0 });
    expect(T.warriors).toBe(0);
    expect(T.phase).toBe('act');
    expect(bossLeft(T)).toBe(TOWER_BOSSES[1].hp);
  });
  it('the hand and the Fallen pile carry to the next floor', () => {
    const f = card('C', 9), keep = card('P', 2), big = [card('W', 10), card('W', 10), card('W', 10)];
    const T = staged([...big, keep], { fallen: [f] });
    play(T, ids(big));
    expect(T.fallen).toEqual([f]);
    expect(T.hand).toContain(keep);
  });
  it('beating the third boss wins the climb', () => {
    const T = staged([], { floor: 2 });
    T.boss.dmg = TOWER_BOSSES[2].hp - 1;
    const o: Order = intent(T).named === 'W' ? 'P' : 'W';
    const c = card(o, 5); T.hand = [c];
    const ev = play(T, [c.id]);
    expect(T.screen).toBe('summit');
    expect(ev.some(e => e.t === 'summit')).toBe(true);
  });
  it('the same seed shuffles each floor’s resting cards the same way', () => {
    const run = () => { const T = newTower('FLOORS'); const big = [card('W', 10), card('W', 10), card('W', 10)].map((c, i) => ({ ...c, id: 500 + i })); T.hand = [...big, ...T.hand.slice(0, 2)]; play(T, ids(big)); return T.deck.map(c => c.id); };
    expect(run()).toEqual(run());
  });
});

describe('saving', () => {
  it('a climb survives a JSON round trip in every phase', () => {
    const b = card('B', 3), c = card('C', 6), T = staged([b, c, card('P', 10), card('W', 9)], { floor: 1, fallen: [card('W', 8), card('W', 7)] });
    const copy = (x: Tower): Tower => JSON.parse(JSON.stringify(x));
    play(T, [b.id]);
    expect(T.phase).toBe('extra');
    let S = copy(T);
    play(S, [c.id]); play(T, [c.id]);
    expect(S.phase).toBe('mend');
    S = copy(S);
    const pick = S.fallen.map(x => x.id);
    mend(S, pick); mend(T, pick);
    expect(S.phase).toBe('pay');
    S = copy(S);
    pay(S, cheapestPayment(S)); pay(T, cheapestPayment(T));
    expect(S).toEqual(T);
    expect(S.phase).toBe('act');
  });
});

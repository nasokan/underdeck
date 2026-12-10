import { describe, expect, it } from 'vitest';
import { BOONS, BOON_KEYS, BoonKey, CAPTAIN_V, DRAW, HAND_SIZE, HIDE, HOSPICE, Order, RARE_FROM, REGROW, RuleKey, SHIELDWALL, SPEARHEAD, STAR_MIN, STAR_PER_CARD, TOWER_BOSSES, TOWER_FLOORS, TowerBoss, WARRIOR_BONUS, WATCHES } from '../src/tower-data';
import { TCard, Tower, bossLeft, bossName, campCaptain, campDone, campDrill, campHonour, campRecruit, campTend, canRest, cheapestPayment, company, drawCount, gloryFor, handSize, intent, leaveCamp, mend, newTower, pass, pay, play, preview, raiseBanner, rest, upcoming } from '../src/tower';

let uid = 1000;
const card = (order: Order, v: number): TCard => ({ id: uid++, order, v });
/** A climb with a chosen hand. The deck keeps its seeded order minus nothing: staged cards are extra copies. */
/** A plain boss, so rules tests do not depend on the roster. */
const DUMMY: TowerBoss = { key: 'dummy', name: 'The Dummy', floor: 'Yard', hp: 30, hits: [6, 6, 10], rule: 'none', par: 4 };
function staged(hand: TCard[], opts: { floor?: number; fallen?: TCard[]; seed?: string; mods?: RuleKey[]; boons?: BoonKey[]; real?: boolean } = {}): Tower {
  const T = newTower(opts.seed ?? 'TEST01');
  T.hand = hand;
  T.fallen = opts.fallen ?? [];
  T.floor = opts.floor ?? 0;
  if (!opts.real) T.dummy = DUMMY;
  T.mods = opts.mods ?? [];
  T.boons = opts.boons ?? [];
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
    const b1 = card('B', 3), b2 = card('B', 4), w = card('W', 5), T = staged([b1, b2, w, card('P', 10)], { mods: ['corrode'] });
    const top = T.deck[0];
    expect(preview(T, [b1.id])).toMatchObject({ draw: 1, extra: true });
    play(T, [b1.id]);
    expect(T.phase).toBe('extra');
    expect(T.hand).toContain(top);
    expect(preview(T, [b2.id])).toMatchObject({ draw: 1, extra: false });
    play(T, [b2.id]);
    expect(T.phase).toBe('pay'); // the second Bard drew but gave no third play
  });
  it('a rallied play is one card, never a banner', () => {
    const b = card('B', 3), ws = [card('W', 5), card('W', 6)], T = staged([b, ...ws, card('P', 10)], { mods: ['corrode'] });
    play(T, [b.id]);
    expect(preview(T, ids(ws)).ok).toBe(false);
    expect(preview(T, [ws[0].id]).ok).toBe(true);
  });
  it('the extra play can be declined', () => {
    const b = card('B', 3), T = staged([b, card('P', 10), card('P', 10)], { mods: ['corrode'] });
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
    const T = staged([w, p, c, b, card('P', 10)], { mods: ['corrode'], fallen: f });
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
    const b = card('B', 6), T = staged([b, card('P', 10)], { mods: ['silence'] });
    expect(preview(T, [b.id])).toMatchObject({ dmg: 6, draw: 0, extra: false });
    play(T, [b.id]);
    expect(T.phase).toBe('pay');
  });
  it('the Rustking cancels damage from low cards while effects still work', () => {
    const p = card('P', 4), w = card('W', 4), T = staged([p, w, card('P', 10)], { mods: ['corrode'] });
    expect(preview(T, [p.id])).toMatchObject({ dmg: 0, guard: 4 });
    T.warriors = 2;
    expect(preview(T, [w.id]).dmg).toBe(0); // a cancelled Warrior brings no bonus either
    play(T, [w.id]);
    expect(T.warriors).toBe(3); // but still counts as sent
  });
  it('the Hollow Crown names a different order each turn and cancels its damage', () => {
    const T = staged([], { mods: ['decree'] });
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
    rest(T, [f.id]);
    expect(T.hand).toContain(f);
    expect(T.phase).toBe('pay');
    expect(T.owed).toBe(6);
  });
  it('is refused twice in a row and with nothing fallen', () => {
    const T = staged([card('P', 10)], { fallen: [card('W', 10), card('W', 9)] });
    rest(T, [T.fallen[0].id]);
    pay(T, cheapestPayment(T));
    expect(canRest(T)).toBe(false);
    expect(rest(T, [T.fallen[0].id])).toEqual([]);
    const empty = staged([card('P', 10)]);
    expect(canRest(empty)).toBe(false);
  });
});

const takeCamp = (T: Tower) => { if (T.camp!.honours.length) campHonour(T, T.camp!.honours[0]); if (T.camp!.captains.length) campCaptain(T, T.camp!.captains[0]); };
describe('floors', () => {
  it('a falling boss does not attack, and the company regroups', () => {
    const big = [card('W', 10), card('W', 10), card('W', 10)], keep = card('P', 2), T = staged([...big, keep]);
    const size = company(T).length;
    const ev = play(T, ids(big));
    expect(ev.some(e => e.t === 'down')).toBe(true);
    expect(ev.some(e => e.t === 'hit')).toBe(false);
    expect(T.screen).toBe('camp');
    expect(T.resting).toHaveLength(0);
    expect(T.hand).toHaveLength(0);
    expect(T.deck).toHaveLength(size);
    takeCamp(T);
    leaveCamp(T);
    expect(T.floor).toBe(1);
    expect(T.hand).toHaveLength(HAND_SIZE);
    expect(company(T)).toHaveLength(size);
    expect(T.boss).toMatchObject({ dmg: 0, step: 0, p2: false });
    expect(T.warriors).toBe(0);
    expect(T.phase).toBe('act');
    expect(bossLeft(T)).toBe(DUMMY.hp);
  });
  it('only the Fallen pile carries to the next floor', () => {
    const f = card('C', 2), big = [card('W', 10), card('W', 10), card('W', 10)];
    const T = staged([...big, card('P', 2)], { fallen: [f] });
    play(T, ids(big));
    takeCamp(T); leaveCamp(T);
    expect(T.fallen).toEqual([f]);
    expect(company(T)).not.toContain(f);
  });
  it('beating the last boss wins the climb', () => {
    const T = staged([], { floor: TOWER_FLOORS - 1 });
    T.boss.dmg = DUMMY.hp - 1;
    const o: Order = intent(T).named === 'W' ? 'P' : 'W';
    const c = card(o, 5); T.hand = [c];
    const ev = play(T, [c.id]);
    expect(T.screen).toBe('summit');
    expect(ev.some(e => e.t === 'summit')).toBe(true);
  });
  it('the same seed deals each floor the same way', () => {
    const run = () => { const T = newTower('FLOORS'); T.dummy = DUMMY; const big = [card('W', 10), card('W', 10), card('W', 10)].map((c, i) => ({ ...c, id: 500 + i })); T.hand = [...big, ...T.hand.slice(0, 2)]; play(T, ids(big)); takeCamp(T); leaveCamp(T); return [T.hand.map(c => c.id), T.deck.map(c => c.id)]; };
    expect(run()).toEqual(run());
  });
});

describe('saving', () => {
  it('a climb survives a JSON round trip in every phase', () => {
    const b = card('B', 3), c = card('C', 6), T = staged([b, c, card('P', 10), card('W', 9)], { mods: ['corrode'], fallen: [card('W', 8), card('W', 7)] });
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

describe('more boss rules', () => {
  const pal = () => card('P', 10);
  it('thick hide takes a bite out of every play, so banners matter', () => {
    const a = card('W', 5), b = card('W', 6), T = staged([a, b, pal()], { mods: ['hide'] });
    expect(preview(T, [a.id]).dmg).toBe(5 - HIDE);
    expect(preview(T, [a.id, b.id]).dmg).toBe(11 - HIDE);
    expect(preview(T, [card('W', 2).id]).ok).toBe(false);
  });
  it('famine and press shrink the draw and the hand', () => {
    const T = staged([pal()], { mods: ['famine', 'press'] });
    expect(drawCount(T)).toBe(DRAW - 1);
    expect(handSize(T)).toBe(HAND_SIZE - 1);
    play(T, [T.hand[0].id]);
    expect(T.hand).toHaveLength(DRAW - 1);
  });
  it('wrath grows the hit every turn and the forecast shows it', () => {
    const T = staged([pal(), pal(), pal()], { mods: ['wrath'] });
    expect(intent(T).dmg).toBe(6);
    expect(upcoming(T)).toEqual([7, 12]);
    play(T, [T.hand[0].id]); T.boss.dmg = 0;
    expect(intent(T).dmg).toBe(7);
  });
  it('regrowth heals the boss at the end of a turn it survives', () => {
    const p = card('P', 9), T = staged([p], { mods: ['regrow'] });
    play(T, [p.id]);
    expect(T.boss.dmg).toBe(9 - REGROW);
  });
  it('the narrow stair refuses plays of more than two cards', () => {
    const cs = [card('W', 3), card('W', 4), card('W', 5)], T = staged(cs, { mods: ['narrow'] });
    expect(preview(T, ids(cs)).ok).toBe(false);
    expect(preview(T, ids(cs.slice(0, 2))).ok).toBe(true);
  });
  it('the toll takes the top card of the deck after the hit', () => {
    const p = card('P', 9), T = staged([p], { mods: ['toll'] });
    const top = T.deck[0];
    play(T, [p.id]);
    expect(T.fallen).toEqual([top]);
    expect(T.lostCards).toBe(1);
  });
  it('a two-phase boss changes its name, rule and hits at the threshold and never skips the change', () => {
    const f = TOWER_BOSSES.findIndex(b => b.phase2), b = TOWER_BOSSES[f];
    const T = staged([pal(), pal(), pal(), pal()], { floor: f, real: true });
    T.boss.dmg = Math.floor(b.hp * (1 - b.phase2!.at)) - 5;
    const ev = play(T, [T.hand[0].id]);
    expect(ev.some(e => e.t === 'phase')).toBe(true);
    expect(T.boss.p2).toBe(true);
    expect(bossName(T)).toBe(b.phase2!.name);
    // It struck with the first hit of its new pattern, and the next is forecast from the same pattern.
    expect(T.boss.step).toBe(1);
    const hit = ev.find(e => e.t === 'hit') as { dmg: number; blocked: number };
    expect(hit.dmg + hit.blocked).toBe(b.phase2!.hits[0]);
  });
});

describe('camp', () => {
  function atCamp(opts: Parameters<typeof staged>[1] = {}, lead: Order | null = null) {
    const big = [card('W', 10), card('W', 10), card('W', 10)], T = staged([...big, card('P', 2)], opts);
    T.lead = lead;
    play(T, ids(big));
    return T;
  }
  it('offers three honours, three recruits and watches, the same for the same seed', () => {
    const a = atCamp(), b = atCamp();
    expect(a.screen).toBe('camp');
    expect(a.camp!.honours).toHaveLength(3);
    expect(new Set(a.camp!.honours).size).toBe(3);
    expect(a.camp!.recruits).toHaveLength(3);
    expect(a.camp!.muster).toBe(false);
    expect(a.camp!.swift).toBe(true);
    expect(a.camp!.watches).toBe(WATCHES + 1); // a swift win earns one more
    expect(a.camp).toEqual(b.camp);
  });
  it('rare honours wait until the fourth floor', () => {
    for (let i = 0; i < 20; i++) expect(atCamp({ seed: `RARE${i}` }).camp!.honours.some(k => BOONS[k].rare)).toBe(false);
    expect(RARE_FROM).toBe(3);
    const late = Array.from({ length: 20 }, (_, i) => atCamp({ seed: `RARE${i}`, floor: 3 }).camp!.honours).flat();
    expect(late.some(k => BOONS[k].rare)).toBe(true);
  });
  it('cannot be left before an honour is taken, and one honour is taken once', () => {
    const T = atCamp();
    expect(leaveCamp(T)).toEqual([]);
    expect(campDone(T)).toBe(false);
    campHonour(T, T.camp!.honours[0]);
    expect(campHonour(T, T.camp!.honours[1])).toEqual([]);
    expect(T.boons).toHaveLength(1);
    expect(campDone(T)).toBe(true);
    leaveCamp(T); // watches may be left unspent
    expect(T.screen).toBe('climb');
    expect(T.camp).toBeNull();
  });
  it('a watch tends up to three chosen fallen cards', () => {
    const fallen = [2, 9, 4, 8].map(v => card('C', v)), T = atCamp({ fallen });
    const n = T.deck.length, w = T.camp!.watches;
    expect(campTend(T, ids(fallen))).toEqual([]); // four is too many
    campTend(T, ids(fallen.slice(0, 3)));
    expect(T.fallen).toEqual([fallen[3]]);
    expect(T.deck.length).toBe(n + 3);
    expect(T.camp!.watches).toBe(w - 1);
  });
  it('a watch drills a card by 2, up to 10', () => {
    const T = atCamp(), c = T.deck.find(x => x.v === 5)!, top = T.deck.find(x => x.v === 9)!, ten = T.deck.find(x => x.v === 10)!;
    campDrill(T, c.id); campDrill(T, top.id);
    expect(c.v).toBe(7);
    expect(top.v).toBe(10);
    expect(campDrill(T, ten.id)).toEqual([]);
  });
  it('a watch recruits one of the three offered cards, and watches run out', () => {
    const T = atCamp(), n = T.deck.length, w = T.camp!.watches;
    campRecruit(T, 0);
    expect(campRecruit(T, 0)).toEqual([]);
    expect(T.deck.length).toBe(n + 1);
    expect(T.deck.at(-1)).toMatchObject({ order: T.camp!.recruits[0].order, v: T.camp!.recruits[0].v });
    for (let i = 1; i < w; i++) campRecruit(T, i);
    expect(T.camp!.watches).toBe(0);
    expect(campDrill(T, T.deck[0].id)).toEqual([]);
  });
  it('a muster after an act returns every fallen card and offers captains', () => {
    const fallen = [2, 9, 4, 8, 7].map(v => card('C', v)), T = atCamp({ fallen, floor: 2 });
    expect(T.camp!.muster).toBe(true);
    expect(T.fallen).toHaveLength(0);
    expect(T.camp!.captains).toHaveLength(3);
    campHonour(T, T.camp!.honours[0]);
    expect(campDone(T)).toBe(false);
    campCaptain(T, T.camp!.captains[0]);
    expect(campDone(T)).toBe(true);
    expect(T.deck.filter(c => c.cap)).toHaveLength(1);
    expect(T.deck.find(c => c.cap)!.v).toBe(CAPTAIN_V);
  });
  it('captains do their order’s job better', () => {
    const cap = (o: Order): TCard => ({ ...card(o, CAPTAIN_V), cap: true });
    const C = cap('C'), W = cap('W'), P = cap('P'), B = cap('B');
    const S = staged([C, W, P, B, card('W', 5)], { mods: ['corrode', 'decree'], fallen: [card('W', 2), card('W', 3), card('W', 4), card('W', 5)] });
    S.decreeStart = 0; S.floor = 0; // Warriors are named
    expect(preview(S, [C.id]).mend).toBe(3);
    expect(preview(S, [W.id]).dmg).toBe(CAPTAIN_V); // no rule cancels her
    expect(preview(S, [P.id])).toMatchObject({ guard: CAPTAIN_V, held: CAPTAIN_V });
    expect(preview(S, [B.id]).draw).toBe(2);
    play(S, [W.id]);
    expect(S.warriors).toBe(2);
    const H = staged([C], { fallen: [card('W', 9), card('W', 8), card('W', 7)] });
    play(H, [C.id]); mend(H, H.fallen.map(c => c.id));
    expect(H.hand.map(c => c.v).sort()).toEqual([7, 8, 9]); // the Hospitaller mends into the hand
  });
  it('pays Glory for the floor, speed, a small Fallen pile and the final blow', () => {
    const T = atCamp();
    expect(T.glory).toBeGreaterThan(0);
    const S = staged([card('W', 10)], { fallen: [card('W', 2)] });
    S.lastShape = 'banner';
    expect(gloryFor(S)).toBe(10 + 5 * (DUMMY.par - 1) + 8 + 5);
  });
});

describe('lead orders', () => {
  it('the banner screen waits for a lead order, then deals the first hand', () => {
    const T = newTower('LEAD01', false, 'choose');
    expect(T.screen).toBe('banner');
    expect(T.hand).toHaveLength(0);
    raiseBanner(T, 'P');
    expect(T.screen).toBe('climb');
    expect(T.hand).toHaveLength(HAND_SIZE);
    expect(T.held).toBe(SHIELDWALL);
    expect(raiseBanner(T, 'W')).toEqual([]);
  });
  it('Spearhead adds to the first play of a fight only', () => {
    const a = card('W', 5), b = card('C', 5), T = staged([a, b, card('P', 10), card('P', 10)]);
    T.lead = 'W';
    expect(preview(T, [a.id]).dmg).toBe(5 + SPEARHEAD);
    play(T, [a.id]); pay(T, cheapestPayment(T));
    expect(preview(T, [b.id]).dmg).toBe(5);
  });
  it('Shieldwall guard stays until a hit uses it', () => {
    const w = card('W', 2), T = staged([w, card('C', 9)]);
    T.lead = 'P'; T.held = SHIELDWALL;
    play(T, [w.id]);
    expect(T.owed).toBe(6 - SHIELDWALL);
    expect(T.held).toBe(0);
  });
  it('Overture draws one more for the first Bard of a fight', () => {
    const b = card('B', 3), b2 = card('B', 4), T = staged([b, b2, card('P', 10)]);
    T.lead = 'B';
    expect(preview(T, [b.id]).draw).toBe(2);
    play(T, [b.id]);
    expect(preview(T, [b2.id]).draw).toBe(1);
  });
  it('Hospice returns fallen cards for free at every camp', () => {
    const fallen = [2, 9, 4, 6].map(v => card('C', v)), big = [card('W', 10), card('W', 10), card('W', 10)], T = staged(big, { fallen });
    T.lead = 'C';
    play(T, ids(big));
    expect(T.fallen.map(c => c.v)).toEqual([2]);
    expect(T.camp!.freed).toBe(HOSPICE);
  });
});

describe('honours', () => {
  it('there are eighteen, each with a name and a rule', () => {
    expect(BOON_KEYS).toHaveLength(18);
    for (const k of BOON_KEYS) { expect(BOONS[k].name.length).toBeGreaterThan(2); expect(BOONS[k].desc.endsWith('.')).toBe(true); }
  });
  const w = () => card('W', 5);
  it('change the numbers they say they change', () => {
    const a = w(), a2 = card('W', 6), a3 = card('W', 2), c = card('C', 4), b = card('B', 4), p = card('P', 5);
    const mk = (boons: BoonKey[], extra: Partial<Tower> = {}, mods: RuleKey[] = []) => Object.assign(staged([a, a2, a3, c, b, p], { mods, boons, fallen: [card('P', 9), card('P', 8), card('P', 7)] }), extra);
    expect(preview(mk(['whetstone'], { warriors: 2 }), [a.id]).dmg).toBe(5 + 2 * (WARRIOR_BONUS + 1));
    expect(preview(mk(['colour']), [a.id, a2.id, a3.id]).dmg).toBe(13 + 4);
    expect(preview(mk(['charter']), [a.id, c.id, b.id, p.id]).dmg).toBe(2 * 18);
    expect(preview(mk([]), [c.id]).mend).toBe(1);
    expect(preview(mk(['hospital']), [c.id]).mend).toBe(2);
    expect(preview(mk(['breach'], {}, ['corrode']), [a.id, a2.id, a3.id]).dmg).toBe(13);
    expect(preview(mk([], {}, ['corrode']), [a.id, a2.id, a3.id]).dmg).toBe(11);
    expect(preview(mk(['breach'], {}, ['corrode']), [a.id, a3.id]).dmg).toBe(5);
    expect(handSize(mk(['marching']))).toBe(HAND_SIZE + 1);
    expect(drawCount(mk([]))).toBe(DRAW);
  });
  it('First Blood starts each fight with a Warrior sent', () => {
    const big = [card('W', 10), card('W', 10), card('W', 10)], T = staged(big, { boons: ['firstblood'] });
    play(T, ids(big)); takeCamp(T); leaveCamp(T);
    expect(T.warriors).toBe(1);
  });
  it('Tower Shield holds half the unused guard, and Riposte turns it on the boss', () => {
    const p = card('P', 10), T = staged([p, card('C', 9)], { boons: ['towershield', 'riposte'] });
    play(T, [p.id]); // hit of 6 against 10 guard: 4 unused
    expect(T.held).toBe(2);
    expect(T.guard).toBe(0);
    expect(T.boss.dmg).toBe(10 + 4);
  });
  it('a Riposte can land the last blow', () => {
    const p = card('P', 10), T = staged([p, card('C', 9)], { boons: ['riposte'] });
    T.boss.dmg = DUMMY.hp - 12;
    const ev = play(T, [p.id]);
    expect(ev.some(e => e.t === 'down')).toBe(true);
    expect(T.screen).toBe('camp');
  });
  it('Oath of Standing draws after a full block', () => {
    const p = card('P', 10), T = staged([p], { boons: ['standing'] });
    play(T, [p.id]);
    expect(T.hand).toHaveLength(1 + DRAW);
  });
  it('Litany sends the first mend of a fight to the hand', () => {
    const c = card('C', 6), c2 = card('C', 3), f = [card('W', 9), card('W', 8), card('W', 7)], T = staged([c, c2, card('P', 10), card('P', 10)], { boons: ['litany'], fallen: f });
    play(T, [c.id]); mend(T, [f[0].id, f[1].id]);
    expect(T.hand).toContain(f[0]);
    expect(T.deck[0]).toBe(f[1]);
    pay(T, cheapestPayment(T));
    play(T, [c2.id]); mend(T, [f[2].id]);
    expect(T.hand).not.toContain(f[2]);
  });
  it('Encore allows a second rallied play, and Rousing Chorus adds 3 to the play after a rally', () => {
    const bs = [card('B', 3), card('B', 4), card('B', 5)], T = staged([...bs, card('P', 10)], { boons: ['encore', 'chorus'] });
    play(T, [bs[0].id]);
    expect(preview(T, [bs[1].id])).toMatchObject({ dmg: 4 + 3, extra: true });
    play(T, [bs[1].id]);
    expect(T.phase).toBe('extra');
    expect(preview(T, [bs[2].id]).extra).toBe(false);
  });
  it('Veteran’s Ribbon makes low cards count for 2 more against a hit', () => {
    const w1 = card('W', 2), lo = card('C', 4), T = staged([w1, lo, card('B', 9)], { boons: ['ribbon'] });
    play(T, [w1.id]);
    expect(T.owed).toBe(6);
    expect(cheapestPayment(T)).toEqual([lo.id]);
    pay(T, [lo.id]);
    expect(T.fallen).toEqual([lo]);
  });
  it('the Dawn Shard blocks one fatal hit in each fight', () => {
    const a = card('W', 2), b = card('W', 2), T = staged([a, b, card('C', 2)], { boons: ['dawnshard'] });
    const ev = play(T, [a.id]); // 6 owed against a hand worth 4
    expect(ev.some(e => e.t === 'shard')).toBe(true);
    expect(T.screen).toBe('climb');
    T.hand = [b, card('C', 2)]; // drawn cards aside, the next fatal hit is not blocked
    play(T, [b.id]);
    expect(T.screen).toBe('lost');
  });
  it('Second Wind rests two cards', () => {
    const f = [card('W', 9), card('W', 8)], T = staged([card('P', 10)], { boons: ['secondwind'], fallen: f });
    expect(rest(T, [f[0].id])).toEqual([]);
    rest(T, ids(f));
    expect(T.hand).toEqual(expect.arrayContaining(f));
  });
  it('Candle Vigil and the Ledger act at camp', () => {
    const f = [card('C', 9), card('C', 3)], big = [card('W', 10), card('W', 10), card('W', 10)], T = staged(big, { boons: ['vigil', 'ledger'], fallen: f });
    play(T, ids(big));
    expect(T.fallen).toEqual([f[1]]);
    expect(T.camp!.watches).toBe(WATCHES + 1 + 1);
  });
});

describe('the Lantern Court rules', () => {
  it('stoop makes every payment include the highest card in hand', () => {
    const w = card('W', 2), lo = card('C', 6), hi = card('B', 9), T = staged([w, lo, hi], { mods: ['stoop'] });
    play(T, [w.id]);
    expect(T.owed).toBe(6);
    expect(pay(T, [lo.id])).toEqual([]);
    expect(cheapestPayment(T)).toEqual([hi.id]);
    pay(T, [hi.id]);
    expect(T.fallen).toEqual([hi]);
  });
  it('tithe locks paid cards in the coffer until the boss falls', () => {
    const w = card('W', 2), a = card('C', 6), big = [card('W', 10), card('W', 10), card('W', 10)], T = staged([w, a, ...big], { mods: ['tithe'] });
    play(T, [w.id]); pay(T, [a.id]);
    expect(T.coffer).toEqual([a]);
    expect(T.fallen).toEqual([]);
    expect(canRest(T)).toBe(false);
    play(T, ids(big));
    expect(T.screen).toBe('camp');
    expect(T.coffer).toEqual([]);
    expect(T.fallen).toEqual([a]);
  });
  it('star count hits for each card held when it strikes, with a floor, and the preview knows', () => {
    const w = card('W', 2), T = staged([w, card('C', 6), card('C', 7), card('C', 8), card('C', 9)], { mods: ['starcount'] });
    expect(intent(T).dmg).toBe(5 * STAR_PER_CARD);
    expect(upcoming(T)).toEqual([]);
    expect(preview(T, [w.id]).hit).toBe(4 * STAR_PER_CARD);
    play(T, [w.id]);
    expect(T.owed).toBe(4 * STAR_PER_CARD);
    const S = staged([card('W', 2), card('C', 9), card('C', 9)], { mods: ['starcount'] });
    expect(intent(S).dmg).toBe(STAR_MIN);
  });
  it('borrowed light lets only the named order deal damage', () => {
    const T = staged([], { mods: ['borrowed'] });
    const named = intent(T).named!, other: Order = named === 'P' ? 'W' : 'P';
    const a = card(named, 8), b = card(other, 8);
    T.hand = [a, b];
    expect(preview(T, [a.id]).dmg).toBe(8);
    expect(preview(T, [b.id]).dmg).toBe(0);
  });
  it('every roster boss has a unique key, a named rule and sane numbers', () => {
    expect(new Set(TOWER_BOSSES.map(b => b.key)).size).toBe(TOWER_FLOORS);
    for (const b of TOWER_BOSSES) { expect(b.hp).toBeGreaterThan(0); expect(b.hits.length).toBeGreaterThan(0); expect(b.par).toBeGreaterThan(1); }
  });
});

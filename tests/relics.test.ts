import { describe, expect, it } from 'vitest';
import { CURIO_DEPTH, HALLOW_WARD, RELICS, RelicKey } from '../src/data';
import {
  Card, Game, PICKERS, allyUses, canWeapon, fleeState, healRoom, killScore, leaveFloor, markOf, migrateGame, newGame, openShop, pickGood, reroll, resolve, startFloor,
} from '../src/game';

function setRoom(G: Game, cards: Omit<Card, 'id'>[]) {
  G.f.room = cards.map(c => ({ c: { ...c, id: G.uid++ }, hidden: false }));
  G.f.resolved = 0;
  return G.f.room.map(s => s.c);
}
const withRelics = (...ks: RelicKey[]) => { const G = newGame('RELIC1'); G.relics.push(...ks); return G; };
const deckCard = (G: Game, suit: Card['suit'], v: number) => G.deck.find(c => c.suit === suit && c.v === v)!;

describe('relic tiers and the curio case', () => {
  it('every relic has a tier, a tag and a price that fits its tier', () => {
    for (const r of Object.values(RELICS)) {
      expect(r.tags.length).toBeGreaterThan(0);
      if (r.tier === 'common') expect(r.cost).toBeLessThanOrEqual(7);
      if (r.tier === 'rare') { expect(r.cost).toBeGreaterThanOrEqual(10); expect(r.cost).toBeLessThanOrEqual(14); }
      if (r.tier === 'legendary') { expect(r.cost).toBeGreaterThanOrEqual(18); expect(r.cost).toBeLessThanOrEqual(25); }
    }
  });
  it('early shops sell only common relics', () => {
    const G = newGame('SHOP01'); G.depth = CURIO_DEPTH - 1;
    openShop(G);
    expect(G.shop!.relics).toHaveLength(3);
    expect(G.shop!.relics.every(o => RELICS[o.k].tier === 'common' && !o.curio)).toBe(true);
  });
  it('from the curio depth a fourth, rare or legendary relic appears, and survives a reroll', () => {
    for (const seed of ['CUR1', 'CUR2', 'CUR3', 'CUR4', 'CUR5']) {
      const G = newGame(seed); G.depth = CURIO_DEPTH; G.gold = 50;
      openShop(G);
      const check = () => {
        const curio = G.shop!.relics.filter(o => o.curio);
        expect(curio).toHaveLength(1);
        expect(RELICS[curio[0].k].tier).not.toBe('common');
        expect(G.shop!.relics.filter(o => !o.curio).every(o => RELICS[o.k].tier === 'common')).toBe(true);
      };
      check(); reroll(G); check();
    }
  });
  it('the same seed stocks the same curio', () => {
    const stock = () => { const G = newGame('SAME77'); G.depth = 5; openShop(G); return G.shop!.relics.map(o => o.k); };
    expect(stock()).toEqual(stock());
  });
});

describe('marks', () => {
  it('a card holds one mark: scrolls refuse marked cards', () => {
    const G = newGame('MARK01');
    const w = deckCard(G, 'D', 9), p = deckCard(G, 'H', 9);
    w.serr = true;
    expect(markOf(w)).toBe('hone');
    expect(PICKERS.gild.ok(w)).toBe(false);
    expect(PICKERS.hallow.ok(w)).toBe(false);
    expect(PICKERS.hallow.ok(p)).toBe(true);
    p.mark = 'hallow';
    expect(PICKERS.gild.ok(p)).toBe(false);
  });
  it('the Hallowing Scroll marks a potion, which then grants ward even as a spare', () => {
    const G = newGame('MARK02'); G.gold = 10;
    openShop(G);
    G.shop!.goods = [{ k: 'hallow', name: 'Hallowing Scroll', desc: '', cost: 3, sold: false }];
    const p = deckCard(G, 'H', 6);
    pickGood(G, 0, p.id);
    expect(p.mark).toBe('hallow');
    expect(G.gold).toBe(7);
    G.screen = 'play';
    const [a, b] = setRoom(G, [{ suit: 'H', v: 4 }, { suit: 'H', v: 6, mark: 'hallow' }, { suit: 'S', v: 2 }, { suit: 'S', v: 3 }]);
    resolve(G, a.id);
    const gold = G.gold;
    resolve(G, b.id);
    expect(G.f.ward).toBe(HALLOW_WARD);
    expect(G.gold).toBe(gold + 2);
  });
  it('a Keen weapon ignores its chain limit once per floor', () => {
    const G = newGame('MARK03');
    const [w, low, high, higher] = setRoom(G, [{ suit: 'D', v: 9, mark: 'keen' }, { suit: 'S', v: 3 }, { suit: 'S', v: 8 }, { suit: 'S', v: 9 }, { suit: 'H', v: 2 }]);
    resolve(G, w.id); resolve(G, low.id, 'weapon');
    expect(canWeapon(G, high)).toBe(true);
    resolve(G, high.id, 'weapon');
    expect(G.f.weapon!.keenUsed).toBe(true);
    expect(G.f.weapon!.chain).toBe(2);
    expect(canWeapon(G, higher)).toBe(false);
  });
  it('a Marked monster gives +2 Fury', () => {
    const G = newGame('MARK04');
    const [plain, marked] = setRoom(G, [{ suit: 'S', v: 5 }, { suit: 'S', v: 5, mark: 'marked' }]);
    expect(killScore(G, marked, false).fury).toBe(killScore(G, plain, false).fury + 2);
  });
  it('an Echo card returns to the bottom of the dungeon once per floor', () => {
    const G = newGame('MARK05');
    const [p] = setRoom(G, [{ suit: 'H', v: 5, mark: 'echo' }, { suit: 'S', v: 2 }, { suit: 'S', v: 3 }, { suit: 'S', v: 4 }]);
    const n = G.f.draw.length;
    resolve(G, p.id);
    expect(G.f.draw.length).toBe(n + 1);
    expect(G.f.draw[G.f.draw.length - 1].id).toBe(p.id);
    G.f.room.push({ c: G.f.draw.pop()!, hidden: false });
    resolve(G, p.id);
    expect(G.f.draw.some(c => c.id === p.id)).toBe(false);
  });
  it('marks applied during a floor survive a save and load', () => {
    const G = withRelics('midas');
    const first = G.f.room[0].c;
    const loaded = JSON.parse(JSON.stringify(G)) as Game;
    resolve(loaded, first.id, 'brawl');
    expect(loaded.deck.find(c => c.id === first.id)!.gild).toBe(true);
  });
});

describe('rare relics', () => {
  it('Midas Thumb gilds the first unmarked card of each floor, once', () => {
    const G = withRelics('midas');
    const [a, b] = setRoom(G, [{ suit: 'H', v: 3 }, { suit: 'H', v: 4 }, { suit: 'S', v: 2 }, { suit: 'S', v: 3 }]);
    G.deck.push(a, b);
    const gold = G.gold;
    resolve(G, a.id); resolve(G, b.id);
    expect(a.gild).toBe(true);
    expect(b.gild).toBeUndefined();
    expect(G.gold).toBe(gold + 2); // No payout on the turn it is gilded; b sold as a spare.
  });
  it("Engraver's Burin makes one unmarked weapon Keen each floor", () => {
    const G = withRelics('burin');
    startFloor(G);
    expect(G.deck.filter(c => c.mark === 'keen')).toHaveLength(1);
    G.fi = 1; startFloor(G);
    expect(G.deck.filter(c => c.mark === 'keen')).toHaveLength(2);
    expect(G.deck.filter(c => c.mark === 'keen').every(c => c.suit === 'D' && c.v <= 10)).toBe(true);
  });
  it('Bone Scribe marks the risen, and Grave Tithe pays for them', () => {
    const G = withRelics('scribe', 'tithe');
    const [q] = setRoom(G, [{ suit: 'S', v: 12 }, { suit: 'H', v: 2 }, { suit: 'H', v: 3 }, { suit: 'H', v: 4 }]);
    const gold = G.gold;
    resolve(G, q.id, 'brawl');
    expect(G.f.risenQueue[0]).toMatchObject({ v: 6, risen: true, mark: 'marked' });
    expect(G.gold).toBe(gold + 2);
  });
  it('Hallowed Censer turns a spare potion into ward', () => {
    const G = withRelics('censer');
    const [a, b] = setRoom(G, [{ suit: 'H', v: 3 }, { suit: 'H', v: 4 }, { suit: 'S', v: 2 }, { suit: 'S', v: 3 }]);
    resolve(G, a.id);
    const gold = G.gold;
    resolve(G, b.id);
    expect(G.f.ward).toBe(4);
    expect(G.gold).toBe(gold);
  });
  it("Kingmaker's Seal lets a fighter strike twice", () => {
    const G = withRelics('seal');
    const [j, a, b] = setRoom(G, [{ suit: 'D', v: 11 }, { suit: 'S', v: 5 }, { suit: 'S', v: 6 }, { suit: 'S', v: 7 }, { suit: 'H', v: 2 }]);
    resolve(G, j.id);
    expect(allyUses(G)).toBe(2);
    resolve(G, a.id, 'ally');
    expect(allyUses(G)).toBe(1);
    resolve(G, b.id, 'ally');
    expect(G.f.ally).toBeNull();
  });
  it('Quartermaster carries half the old chain to a new weapon', () => {
    const G = withRelics('quarter');
    const [w1] = setRoom(G, [{ suit: 'D', v: 9 }, { suit: 'D', v: 5 }, { suit: 'S', v: 2 }, { suit: 'S', v: 3 }]);
    resolve(G, w1.id);
    G.f.weapon!.chain = 5;
    const [w2] = setRoom(G, [{ suit: 'D', v: 5 }, { suit: 'S', v: 2 }, { suit: 'S', v: 3 }, { suit: 'S', v: 4 }]);
    resolve(G, w2.id);
    expect(G.f.weapon!.chain).toBe(2);
  });
  it("Martyr's Nail halves one big hit per floor", () => {
    const G = withRelics('nail');
    const [a, b] = setRoom(G, [{ suit: 'S', v: 8 }, { suit: 'S', v: 8 }, { suit: 'H', v: 2 }, { suit: 'H', v: 3 }]);
    expect(killScore(G, a, false).dmg).toBe(4);
    resolve(G, a.id, 'brawl');
    expect(G.hp).toBe(16);
    expect(killScore(G, b, false).dmg).toBe(8);
  });
});

describe('legendary relics', () => {
  it('Reliquary of Echoes and Hunter\'s Brand enchant the deck at floor start', () => {
    const G = withRelics('reliquary', 'brand');
    startFloor(G);
    const echo = G.deck.filter(c => c.mark === 'echo');
    expect(echo).toHaveLength(1);
    expect(['D', 'H']).toContain(echo[0].suit);
    expect(G.deck.filter(c => c.mark === 'marked').map(c => c.v)).toEqual([14, 14]);
  });
  it("Philosopher's Die makes Jokers safe and Gilded cards richer", () => {
    for (let i = 0; i < 12; i++) {
      const G = newGame(`DIE${i}`); G.relics.push('die');
      const hp = G.hp, gold = G.gold;
      const [j] = setRoom(G, [{ suit: 'J', v: 0 }, { suit: 'H', v: 2 }, { suit: 'H', v: 3 }, { suit: 'H', v: 4 }]);
      resolve(G, j.id);
      expect(G.hp).toBeGreaterThanOrEqual(hp);
      expect(G.gold).toBeGreaterThanOrEqual(gold);
    }
    const G = withRelics('die');
    const [p] = setRoom(G, [{ suit: 'H', v: 2, gild: true }, { suit: 'S', v: 2 }, { suit: 'S', v: 3 }, { suit: 'S', v: 4 }]);
    const gold = G.gold;
    resolve(G, p.id);
    expect(G.gold).toBe(gold + 5);
  });
  it('Crown of Thorns adds Fury and caps healing at half', () => {
    const G = withRelics('thorns');
    const [m, p] = setRoom(G, [{ suit: 'S', v: 4 }, { suit: 'H', v: 10 }, { suit: 'S', v: 2 }, { suit: 'S', v: 3 }]);
    expect(killScore(G, m, false).fury).toBe(3);
    expect(healRoom(G)).toBe(0);
    G.hp = 4;
    resolve(G, p.id);
    expect(G.hp).toBe(10);
    G.f.cleared = true; G.fi = 2; G.hp = 3;
    leaveFloor(G);
    expect(G.hp).toBe(10);
  });
  it("Lich's Phylactery saves you once per Depth and raises the dead at full value", () => {
    const G = withRelics('phylactery'); G.hp = 5;
    const [k, a] = setRoom(G, [{ suit: 'S', v: 13 }, { suit: 'S', v: 9 }, { suit: 'H', v: 2 }, { suit: 'H', v: 3 }]);
    expect(killScore(G, k, false)).toMatchObject({ dmg: 4, saved: true });
    resolve(G, k.id, 'brawl');
    expect(G.screen).toBe('play');
    expect(G.hp).toBe(1);
    expect(G.f.risenQueue[0].v).toBe(13);
    expect(killScore(G, a, false).saved).toBe(false);
    resolve(G, a.id, 'brawl');
    expect(G.screen).toBe('dead');
  });
  it('Kingsbane doubles Glory on strong monsters and costs a flee', () => {
    const G = withRelics('kingsbane');
    startFloor(G);
    expect(fleeState(G)[0]).toBe(false);
    const [j, n] = setRoom(G, [{ suit: 'S', v: 11 }, { suit: 'S', v: 10 }]);
    expect(killScore(G, j, false).glory).toBe(22);
    expect(killScore(G, n, false).glory).toBe(10);
  });
});

describe('saves from before the upgrade', () => {
  it('a version 2 save loads, keeps its cards and plays on', () => {
    const G = newGame('OLDV2');
    G.rulesVersion = 2; delete G.f.echoed; delete G.f.midasDone; delete G.f.nailUsed;
    G.deck = G.deck.filter(c => c.suit !== 'X'); G.f.draw = G.f.draw.filter(c => c.suit !== 'X'); G.f.room = G.f.room.filter(s => s.c.suit !== 'X');
    G.deck[0].gild = true;
    const loaded = migrateGame(JSON.parse(JSON.stringify(G)) as Game);
    expect(loaded.rulesVersion).toBe(4);
    expect(loaded.deck).toHaveLength(56);
    expect(markOf(loaded.deck[0])).toBe('gild');
    resolve(loaded, loaded.f.room[0].c.id, 'brawl');
    expect(loaded.f.resolved + loaded.f.roomNo).toBeGreaterThan(0);
  });
});

describe('curio case timing', () => {
  it('opens in the shop that leads into the curio depth', () => {
    const G = newGame('CURIO1'); G.depth = CURIO_DEPTH - 1; G.fi = 2;
    openShop(G);
    expect(G.shop!.relics.some(o => o.curio)).toBe(true);
  });
});

import { describe, expect, it } from 'vitest';
import { OMENS, TOLL, UPGRADES, floorTarget } from '../src/data';
import { Card, Game, buyUp, flee, fleeState, floorOmen, hazardPlan, healAmount, isHazard, leaveShop, migrateGame, newGame, openShop, resolve, strength, upCost, weaponPower } from '../src/game';

let uid = 9000;
const hz = (kind: NonNullable<Card['hz']>, v: number): Card => ({ id: uid++, suit: 'X', v, hz: kind });
function stage(cards: Card[], seed = 'HAZ01'): Game {
  const g = newGame(seed);
  g.f.omen = null; g.f.boss = null;
  g.f.room = cards.map(c => ({ c, hidden: false }));
  g.f.draw = [{ id: uid++, suit: 'H', v: 2 }, { id: uid++, suit: 'H', v: 3 }, { id: uid++, suit: 'H', v: 4 }, { id: uid++, suit: 'H', v: 5 }];
  g.f.target = 9999;
  return g;
}

describe('hazard cards', () => {
  it('start one of each kind in the deck', () => {
    const g = newGame('HAZ00');
    for (const k of ['trap', 'curse', 'affliction', 'rival'] as const) expect(g.deck.filter(c => c.hz === k).map(c => c.v).sort()).toEqual([4]);
  });

  it('a trap is disarmed with a flee for Glory, or sprung for damage', () => {
    const g = stage([hz('trap', 7), hz('trap', 4)]);
    const [a, b] = g.f.room.map(s => s.c);
    expect(hazardPlan(g, a).can).toBe(true);
    resolve(g, a.id, 'answer');
    expect(g.f.fleesLeft).toBe(0);
    expect(g.f.glory).toBe(7);
    expect(g.hp).toBe(20);
    expect(hazardPlan(g, b).can).toBe(false);
    expect(resolve(g, b.id, 'answer')).toEqual([]);
    resolve(g, b.id, 'endure');
    expect(g.hp).toBe(16);
    expect(g.f.glory).toBe(7);
  });

  it('the rogue sigil blunts a sprung trap and adds Valor to a disarmed one', () => {
    const g = stage([hz('trap', 7), hz('trap', 4)]);
    g.sigils.C = 2;
    const [a, b] = g.f.room.map(s => s.c);
    expect(hazardPlan(g, a).glory).toBe(13);
    expect(hazardPlan(g, b).dmg).toBe(2);
  });

  it('each class sigil works on its own hazard: mage on curses, fighter on rivals', () => {
    const g = stage([hz('curse', 7), hz('rival', 4), hz('trap', 4)]);
    g.gold = 10; g.sigils.D = 1; g.sigils.S = 2;
    const [c, r, t] = g.f.room.map(s => s.c);
    resolve(g, c.id, 'answer');
    expect(g.gold).toBe(7);
    expect(g.f.glory).toBe(10);
    expect(hazardPlan(g, r).valor).toBe(10);
    expect(hazardPlan(g, t).valor).toBe(4);
    expect(hazardPlan(g, t).dmg).toBe(4);
  });

  it('a curse is dispelled with gold, or costs 1 Fury for the floor', () => {
    const g = stage([hz('curse', 7), hz('curse', 4), { id: uid++, suit: 'S', v: 5 }]);
    g.gold = 4;
    const [a, b, m] = g.f.room.map(s => s.c);
    resolve(g, a.id, 'answer');
    expect(g.gold).toBe(0);
    expect(g.f.glory).toBe(7);
    expect(hazardPlan(g, b).can).toBe(false);
    resolve(g, b.id);
    expect(g.f.bonusFury).toBe(-1);
    resolve(g, m.id, 'brawl');
    expect(g.f.glory).toBe(7 + 5); // Fury never drops below 1
  });

  it('an affliction is cured with the room potion, or hurts through ward', () => {
    const g = stage([hz('affliction', 7), hz('affliction', 4), { id: uid++, suit: 'S', v: 2 }, { id: uid++, suit: 'S', v: 3 }]);
    g.f.ward = 10;
    const [a, b] = g.f.room.map(s => s.c);
    resolve(g, a.id, 'answer');
    expect(g.f.potionUsed).toBe(true);
    expect(g.hp).toBe(20);
    expect(hazardPlan(g, b).can).toBe(false);
    resolve(g, b.id, 'endure');
    expect(g.hp).toBe(18);
    expect(g.f.ward).toBe(10);
  });

  it('a rival is beaten by a strong enough weapon, without touching the chain', () => {
    const g = stage([hz('rival', 7), hz('rival', 4)]);
    g.f.weapon = { card: { id: uid++, suit: 'D', v: 5 }, last: 4, chain: 2, kills: 2, trail: [9, 4] };
    const [a, b] = g.f.room.map(s => s.c);
    expect(hazardPlan(g, a).can).toBe(false);
    expect(hazardPlan(g, b).can).toBe(true);
    resolve(g, b.id, 'answer');
    expect(g.f.weapon!.chain).toBe(2);
    expect(g.f.weapon!.last).toBe(4);
    expect(g.f.glory).toBe(4);
    resolve(g, a.id, 'endure');
    expect(g.hp).toBe(18);
    expect(g.f.weapon!.chain).toBe(0);
  });

  it('a ready fighter can take a duel and then leaves', () => {
    const g = stage([hz('rival', 7), hz('rival', 4)]);
    g.f.ally = { card: { id: uid++, suit: 'D', v: 11 }, power: 8, uses: 1 };
    const a = g.f.room[0].c;
    expect(hazardPlan(g, a).by).toBe('ally');
    resolve(g, a.id, 'answer');
    expect(g.f.ally).toBeNull();
    expect(g.hp).toBe(20);
  });

  it('enduring a lethal hazard ends the run', () => {
    const g = stage([hz('trap', 7), hz('trap', 4)]);
    g.hp = 5; g.f.fleesLeft = 0;
    resolve(g, g.f.room[0].c.id);
    expect(g.screen).toBe('dead');
    expect(g.cause).toMatch(/Spike Pit/);
  });

  it('a face-down hazard answers itself when it can', () => {
    const g = stage([hz('trap', 7), hz('trap', 4)]);
    g.f.room[0].hidden = true;
    resolve(g, g.f.room[0].c.id);
    expect(g.f.fleesLeft).toBe(0);
    expect(g.hp).toBe(20);
  });

  it('each new Depth adds two stronger hazards', () => {
    const g = newGame('GROW01');
    g.fi = 2; g.f.cleared = true; g.screen = 'cleared';
    openShop(g);
    const before = g.deck.filter(isHazard).length;
    leaveShop(g);
    expect(g.depth).toBe(2);
    const grown = g.deck.filter(isHazard);
    expect(grown).toHaveLength(before + 2);
    expect(grown[grown.length - 1].v).toBe(5);
  });

  it('a version 3 save gains the hazard set once', () => {
    const g = newGame('OLDV3');
    const strip = (c: Card) => c.suit !== 'X';
    g.deck = g.deck.filter(strip); g.f.draw = g.f.draw.filter(strip); g.f.room = g.f.room.filter(s => strip(s.c));
    g.rulesVersion = 3; delete g.ups; delete g.f.omen;
    const room = JSON.stringify(g.f.room);
    const loaded = migrateGame(JSON.parse(JSON.stringify(g)) as Game);
    expect(loaded.deck.filter(isHazard)).toHaveLength(4);
    expect(JSON.stringify(loaded.f.room)).toBe(room);
    expect(migrateGame(JSON.parse(JSON.stringify(loaded)) as Game).deck.filter(isHazard)).toHaveLength(4);
  });
});

describe('omens', () => {
  it('skip Depth 1 and every Lair, and are stable per seed', () => {
    expect(floorOmen('OMEN01', 1, 0)).toBeNull(); expect(floorOmen('OMEN01', 1, 1)).toBeNull();
    for (let d = 1; d <= 8; d++) expect(floorOmen('OMEN01', d, 2)).toBeNull();
    const o = floorOmen('OMEN01', 2, 1);
    expect(o && OMENS[o]).toBeTruthy();
    expect(floorOmen('OMEN01', 2, 1)).toBe(o);
    const g = newGame('OMEN01');
    expect(g.f.omen).toBeNull();
  });

  it('change the rules they name', () => {
    const g = stage([{ id: uid++, suit: 'C', v: 6 }, { id: uid++, suit: 'H', v: 6 }, hz('trap', 4)]);
    const [m, p, t] = g.f.room.map(s => s.c);
    g.f.weapon = { card: { id: uid++, suit: 'D', v: 5 }, last: null, chain: 0, kills: 0, trail: [] };
    g.f.omen = 'bloodmoon'; expect(strength(g, m)).toBe(7);
    g.f.omen = 'dull'; expect(weaponPower(g)).toBe(4);
    g.f.omen = 'famine'; expect(healAmount(g, p)).toBe(4);
    g.f.omen = 'snare'; expect(hazardPlan(g, t).str).toBe(6);
    g.f.omen = 'toll'; g.gold = TOLL - 1; expect(fleeState(g)[0]).toBe(false);
    g.gold = 5; expect(fleeState(g)[0]).toBe(true);
    flee(g); expect(g.gold).toBe(5 - TOLL);
  });

  it('The Tithe raises the target by 15 percent', () => {
    let seed = '';
    for (let i = 0; i < 200 && !seed; i++) if (floorOmen(`TAX${i}`, 2, 1) === 'taxman') seed = `TAX${i}`;
    expect(seed).not.toBe('');
    const g = newGame(seed);
    g.depth = 2; g.fi = 0;
    g.f.cleared = true; g.screen = 'cleared'; openShop(g); leaveShop(g);
    expect(g.f.omen).toBe('taxman');
    expect(g.f.target).toBe(Math.round((floorTarget(2, 1) * 1.15) / 5) * 5);
  });
});

describe('training upgrades', () => {
  it('every shop offers three, with rising prices', () => {
    const g = newGame('TRAIN1'); g.gold = 100;
    openShop(g);
    expect(g.shop!.ups).toHaveLength(3);
    const first = g.shop!.ups![0].k, cost = upCost(g, first);
    expect(cost).toBe(UPGRADES[first].base);
    expect(buyUp(g, 0)).toBe(true);
    expect(g.gold).toBe(100 - cost);
    expect(upCost(g, first)).toBe(UPGRADES[first].base + UPGRADES[first].step);
    expect(buyUp(g, 0)).toBe(false);
  });

  it('Vigor and Footwork apply for the rest of the run', () => {
    const g = newGame('TRAIN2'); g.gold = 100; g.hp = 10;
    openShop(g);
    g.shop!.ups = [{ k: 'vigor', sold: false }, { k: 'footwork', sold: false }, { k: 'sigilD', sold: false }];
    buyUp(g, 0); buyUp(g, 1); buyUp(g, 2);
    expect(g.maxHp).toBe(22); expect(g.hp).toBe(12); expect(g.sigils.D).toBe(1);
    leaveShop(g);
    expect(g.f.fleesLeft).toBe(2);
  });
});

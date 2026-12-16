import { describe, expect, it } from 'vitest';
import { Ally, CLASSIC, Delve, canJoin, isItem, setAside, Monster, HAZARDS, NO_TRAINING, PRESTIGE, prestigeCfg, answer, fight, flip, hazardCost, leave, newDelve, preview, settle, strength, tend, useItem } from '../src/delve/rules';
import { choose, playOut } from '../scripts/delve-policy';

const A = (id: number, suit: Ally['suit'], v: number): Ally => ({ id, suit, v });
const M = (id: number, suit: Monster['suit'], v: number, hidden = suit === 'C'): Monster => ({ id, suit, v, hidden, risen: false, weak: 0 });
function stage(allies: Ally[], monsters: Monster[]): Delve {
  const g = newDelve('TEST', CLASSIC);
  g.allies = allies; g.monsters = monsters; g.flipped = [];
  g.hazards = []; g.omens = [];
  return g;
}

describe('delve rules', () => {
  it('builds the same delve from the same seed, with 20 cards and at least 2 people a class', () => {
    const a = newDelve('SEED1', CLASSIC), b = newDelve('SEED1', CLASSIC);
    expect(a.allies).toEqual(b.allies);
    expect(a.dungeon).toEqual(b.dungeon);
    const party = [...a.deck, ...a.allies];
    expect(party).toHaveLength(20);
    for (const s of ['S', 'C', 'D', 'H']) expect(party.filter(c => c.suit === s && c.v >= 6 && c.v <= 13).length).toBeGreaterThanOrEqual(2);
    expect(a.dungeon.flat().length + a.plan.flat().length).toBeGreaterThanOrEqual(27);
    expect(a.omens).toEqual(b.omens);
    expect(a.omens).toHaveLength(3);
    expect(a.plan).toEqual(b.plan);
  });

  it('a clean win spends the ally and costs nothing', () => {
    const g = stage([A(1, 'S', 9)], [M(101, 'S', 7)]);
    expect(fight(g, 1, 101)).toBe(true);
    expect(g.pending).toBeNull();
    expect(g.hp).toBe(20);
    expect(g.monsters).toHaveLength(0);
    expect(g.discard.map(c => c.id)).toContain(1);
  });

  it('falling short offers the trade: the gap as damage, or a wound', () => {
    const g = stage([A(1, 'C', 6)], [M(101, 'S', 10)]);
    fight(g, 1, 101);
    expect(g.pending?.gap).toBe(4);
    settle(g, 'damage');
    expect(g.hp).toBe(16);
    expect(g.wounded).toHaveLength(0);

    const h = stage([A(1, 'C', 6)], [M(101, 'S', 10)]);
    fight(h, 1, 101);
    settle(h, 'wound');
    expect(h.hp).toBe(20);
    expect(h.wounded.map(c => c.id)).toEqual([1]);
    expect(h.discard.map(c => c.id)).not.toContain(1);
  });

  it('an item fights alone but cannot take the blow', () => {
    const g = stage([A(1, 'S', 4)], [M(101, 'S', 12)]);
    expect(fight(g, 1, 101)).toBe(true);
    expect(g.pending?.gap).toBe(8);
    expect(settle(g, 'wound')).toBe(false);
    expect(settle(g, 'damage')).toBe(true);
    expect(g.hp).toBe(12);
    const old = stage([A(1, 'S', 4)], [M(101, 'S', 12)]);
    old.cfg = { ...old.cfg, itemsLead: 0 };
    expect(fight(old, 1, 101)).toBe(false);
  });

  it('only Fighter cards join a fight', () => {
    const g = stage([A(1, 'S', 4), A(2, 'C', 8), A(3, 'D', 7)], [M(101, 'S', 12)]);
    expect(fight(g, 2, 101, [3])).toBe(false);
    expect(fight(g, 2, 101, [1])).toBe(true);
    expect(g.pending).toBeNull();
  });

  it('Vermin count one more for each other Vermin, and a Mage fights them all at once', () => {
    const g = stage([A(1, 'D', 9)], [M(101, 'D', 6), M(102, 'D', 8), M(103, 'S', 5)]);
    expect(strength(g, g.monsters[0])).toBe(7);
    expect(strength(g, g.monsters[1])).toBe(9);
    fight(g, 1, 101);
    expect(g.monsters.map(m => m.id)).toEqual([103]);
    expect(g.pending).toBeNull();
  });

  it('a Rogue flips one Bandit a room and can still fight; the preview hides a face-down Bandit', () => {
    const g = stage([A(1, 'C', 8)], [M(101, 'C', 7), M(102, 'C', 12)]);
    expect(preview(g, 1, 101, [])?.gap).toBeNull();
    expect(flip(g, 1, 101)).toBe(true);
    expect(flip(g, 1, 102)).toBe(false);
    expect(preview(g, 1, 101, [])?.gap).toBe(0);
    expect(fight(g, 1, 101)).toBe(true);
  });

  it('Undead rise once at half value unless a Cleric beats them', () => {
    const g = stage([A(1, 'S', 12), A(2, 'S', 9)], [M(101, 'H', 11)]);
    fight(g, 1, 101);
    expect(g.monsters).toHaveLength(1);
    expect(g.monsters[0]).toMatchObject({ v: 5, risen: true });
    fight(g, 2, 101);
    expect(g.monsters).toHaveLength(0);

    const h = stage([A(1, 'H', 12)], [M(101, 'H', 11)]);
    fight(h, 1, 101);
    expect(h.monsters).toHaveLength(0);
  });

  it('a Cleric heals up to full or restores the strongest wounded ally', () => {
    const g = stage([A(1, 'H', 9), A(2, 'H', 7)], []);
    g.hp = 15; g.wounded = [A(8, 'S', 6), A(9, 'D', 13)];
    tend(g, 1, 'heal');
    expect(g.hp).toBe(20);
    tend(g, 2, 'restore');
    expect(g.wounded.map(c => c.id)).toEqual([8]);
    expect(g.discard.map(c => c.id)).toContain(9);
  });

  it('items do their class trick', () => {
    const g = stage([A(1, 'D', 4), A(2, 'C', 3), A(3, 'H', 5)], [M(101, 'D', 3), M(102, 'D', 9), M(103, 'C', 10)]);
    g.hp = 10;
    useItem(g, 1);
    expect(g.monsters.map(m => m.id)).toEqual([102, 103]);
    expect(strength(g, g.monsters[0])).toBe(5);
    useItem(g, 2, 103);
    expect(g.monsters[1]).toMatchObject({ hidden: false, weak: 3 });
    useItem(g, 3);
    expect(g.hp).toBe(15);
    expect(g.allies).toHaveLength(0);
  });

  it('leaving lets standing monsters hit in full and carries one ally', () => {
    const g = stage([A(1, 'S', 9), A(2, 'D', 7)], [M(101, 'S', 6)]);
    leave(g, 1);
    expect(g.hp).toBe(14);
    expect(g.room).toBe(2);
    expect(g.allies[0].id).toBe(1);
    expect(g.allies).toHaveLength(5);
    expect(g.monsters).toHaveLength(3);
  });

  it('a hazard is answered by any card of its class, not fought, and takes its due if left', () => {
    const g = stage([A(1, 'C', 2), A(2, 'S', 13)], []);
    g.hazards = [{ key: 'dartwall', done: false }];
    expect(answer(g, 'dartwall', 2)).toBe(false);
    expect(hazardCost(g)).toBe(4);
    expect(answer(g, 'dartwall', 1)).toBe(true);
    expect(g.hazards[0].done).toBe(true);
    expect(hazardCost(g)).toBe(0);
    expect(g.discard.map(c => c.id)).toContain(1);
    const h = stage([A(1, 'S', 9)], []);
    h.hazards = [{ key: 'dartwall', done: false }];
    leave(h, null);
    expect(h.hp).toBe(16);
  });

  it('hazards are the odd ranks 3 to 9 of the dungeon deck, gated by floor, and a hazard takes a card slot', () => {
    const inDeck = Object.values(HAZARDS).filter(h => h.v);
    expect(inDeck).toHaveLength(16);
    for (const s of ['S', 'C', 'D', 'H']) expect(inDeck.filter(h => h.kind === s).map(h => h.v).sort()).toEqual([3, 5, 7, 9]);
    for (let i = 0; i < 30; i++) {
      const g = newDelve(`H${i}`, CLASSIC);
      const all = g.plan.flat();
      expect(new Set(all).size).toBe(all.length);
      expect(g.dungeon.flat().every(m => ![3, 5, 7, 9].includes(m.v))).toBe(true);
      g.plan.forEach((room, r) => {
        const floor = Math.floor(r / 3);
        expect(new Set(room.map(k => HAZARDS[k].kind)).size).toBe(room.length);
        for (const k of room) expect([[3], [3, 5], [5, 7, 9]][floor]).toContain(HAZARDS[k].v);
        const extra = g.omens[floor].key === 'crooked' ? 1 : 0;
        expect(g.dungeon[r].length + room.length - extra).toBeLessThanOrEqual([3, 3, 4][floor]);
      });
    }
  });

  it('a plain hazard bites for its number when left', () => {
    const g = stage([A(1, 'S', 9)], []);
    g.hazards = [{ key: 'spikepit', done: false }];
    expect(hazardCost(g)).toBe(7);
    g.hazards = [{ key: 'hex', done: false }];
    expect(hazardCost(g)).toBe(0);
  });

  it('each hazard changes the room while it sits', () => {
    const trap = stage([A(1, 'S', 9)], [M(101, 'S', 7)]);
    trap.hazards = [{ key: 'tripwire', done: false }];
    fight(trap, 1, 101);
    expect(trap.hp).toBe(19);
    const hex = stage([A(1, 'S', 9)], [M(101, 'S', 8)]);
    hex.hazards = [{ key: 'hex', done: false }];
    expect(preview(hex, 1, 101, [])!.gap).toBe(1);
    const rot = stage([A(1, 'H', 9)], []);
    rot.hazards = [{ key: 'rot', done: false }]; rot.hp = 10;
    expect(tend(rot, 1, 'heal')).toBe(false);
    const wall = stage([A(1, 'S', 9), A(2, 'S', 6)], [M(101, 'S', 7)]);
    wall.hazards = [{ key: 'barricade', done: false, shield: 101 }];
    expect(fight(wall, 1, 101)).toBe(false);
    expect(answer(wall, 'barricade', 2)).toBe(true);
    expect(fight(wall, 1, 101)).toBe(true);
    const rune = stage([A(1, 'S', 9)], [M(101, 'S', 7)]);
    rune.hazards = [{ key: 'rune', done: false }];
    expect(strength(rune, rune.monsters[0])).toBe(8);
    const seal = stage([A(1, 'S', 9), A(2, 'S', 6), A(3, 'H', 9)], [M(101, 'S', 12)]);
    seal.hazards = [{ key: 'seal', done: false }]; seal.hp = 10;
    expect(fight(seal, 1, 101, [2])).toBe(false);
    expect(tend(seal, 3, 'heal')).toBe(false);
  });

  it('a held card cannot act, and leaving a Cave-in wounds it', () => {
    const g = stage([A(1, 'D', 9), A(2, 'S', 6)], [M(101, 'S', 3)]);
    g.hazards = [{ key: 'cavein', done: false, held: 1 }];
    expect(fight(g, 1, 101)).toBe(false);
    leave(g, 1);
    expect(g.wounded.map(a => a.id)).toEqual([1]);
    const f = stage([A(1, 'D', 9), A(2, 'S', 6)], [M(101, 'S', 3)]);
    f.hazards = [{ key: 'cavein', done: false, held: 1 }];
    answer(f, 'cavein', 2);
    expect(fight(f, 1, 101)).toBe(true);
  });

  it('the Spike Pit wounds the first card played, unless a Rogue disarms it first', () => {
    const g = stage([A(1, 'S', 9), A(2, 'C', 3)], [M(101, 'S', 3)]);
    g.hazards = [{ key: 'spikepit', done: false }];
    fight(g, 1, 101);
    expect(g.wounded.map(a => a.id)).toEqual([1]);
    const d = stage([A(1, 'S', 9), A(2, 'C', 3)], [M(101, 'S', 3)]);
    d.hazards = [{ key: 'spikepit', done: false }];
    answer(d, 'spikepit', 2); fight(d, 1, 101);
    expect(d.wounded).toHaveLength(0);
  });

  it('the Sealed Gate wants a Fighter of 10 or two Fighters', () => {
    const g = stage([A(1, 'S', 6), A(2, 'S', 4), A(3, 'S', 11)], []);
    g.hazards = [{ key: 'gate', done: false }];
    expect(answer(g, 'gate', 1)).toBe(false);
    expect(answer(g, 'gate', 1, 2)).toBe(true);
    const h = stage([A(3, 'S', 11)], []);
    h.hazards = [{ key: 'gate', done: false }];
    expect(answer(h, 'gate', 3)).toBe(true);
  });

  it('a curse left behind follows into the next room, and the Chained Door holds the gold', () => {
    const g = stage([A(1, 'S', 9)], []);
    g.hazards = [{ key: 'hex', done: false }];
    leave(g, null);
    expect(g.hazards.find(h => h.key === 'hex')).toMatchObject({ done: false, came: true });
    const c = stage([A(1, 'S', 9), A(2, 'S', 3)], [M(101, 'S', 7)]);
    c.hazards = [{ key: 'chained', done: false }];
    fight(c, 1, 101);
    expect(c.gold).toBe(0);
    answer(c, 'chained', 2);
    expect(c.gold).toBe(7 + 4);
  });

  it('the Wasting lowers full health until it is cured, and a Weeping Wound cannot be restored', () => {
    const g = stage([A(1, 'H', 3)], []);
    g.hazards = [{ key: 'wasting', done: false, came: true }]; g.maxHp = 18; g.hp = 18;
    answer(g, 'wasting', 1);
    expect(g.maxHp).toBe(20);
    const w = stage([A(1, 'S', 6), A(2, 'H', 9)], [M(101, 'S', 9)]);
    w.hazards = [{ key: 'weeping', done: false }];
    fight(w, 1, 101); settle(w, 'wound');
    expect(tend(w, 2, 'restore')).toBe(false);
  });

  it('omens bend the rooms they cover', () => {
    const g = stage([A(1, 'S', 9), A(2, 'D', 7)], [M(101, 'S', 6)]);
    g.omens = [{ key: 'moon', from: 1, to: 1 }];
    expect(strength(g, g.monsters[0])).toBe(7);
    const t = stage([A(1, 'S', 9), A(2, 'D', 7)], []);
    t.omens = [{ key: 'toll', from: 1, to: 1 }];
    leave(t, 1);
    expect(t.allies.map(a => a.id)).not.toContain(1);
  });

  it('training adds to class cards and health, and a slip leaves a room untouched', () => {
    const g = newDelve('TEST', CLASSIC, { ...NO_TRAINING, S: 1, vigor: 2, footwork: 1 });
    expect(g.hp).toBe(24);
    g.hazards = []; g.omens = [];
    g.allies = [A(1, 'S', 7)]; g.monsters = [M(101, 'S', 8)];
    expect(preview(g, 1, 101, [])!.gap).toBe(0);
    expect(leave(g, null, true)).toBe(true);
    expect(g.hp).toBe(24);
    expect(g.slips).toBe(0);
    expect(leave(g, null, true)).toBe(false);
  });

  it('the scripted player plans the same way whatever a face-down Bandit hides', () => {
    const a = stage([A(1, 'S', 9), A(2, 'D', 7)], [M(101, 'C', 2), M(102, 'S', 6)]);
    const b = stage([A(1, 'S', 9), A(2, 'D', 7)], [M(101, 'C', 14), M(102, 'S', 6)]);
    expect(choose(a)).toEqual(choose(b));
  });

  it('each prestige tier keeps the rules below it, makes monsters stronger and pays more gold', () => {
    expect(prestigeCfg(0)).toEqual({ tier: 0, goldPct: 100 });
    expect(prestigeCfg(4)).toMatchObject({ monsterBonus: 2, floorRest: 0, bossBonus: [3, 5, 7, 9], goldPct: 200 });
    expect(prestigeCfg(99).tier).toBe(PRESTIGE.length - 1);
    const g = newDelve('TEST', { ...CLASSIC, tier: 1 });
    g.hazards = []; g.omens = [];
    g.allies = [A(1, 'S', 9)]; g.monsters = [M(101, 'S', 8)];
    expect(strength(g, g.monsters[0])).toBe(9);
    fight(g, 1, 101);
    expect(g.gold).toBe(10);
    const hard = newDelve('TEST', { tier: 2 });
    expect(hard.dungeon[3][0].boss).toBe(3);
  });

  it('scripted delves always finish', () => {
    for (let i = 0; i < 12; i++) expect(playOut(newDelve(`T${i}`, CLASSIC)).over).not.toBeNull();
  });
});

describe('the full deck: 52 against 52', () => {
  const full = (allies: Ally[], monsters: Monster[]) => { const g = newDelve('TEST'); g.allies = allies; g.monsters = monsters; g.flipped = []; g.hazards = []; g.omens = []; return g; };

  it('deals every dungeon card exactly once, in four floors of three rooms of four and an Ace', () => {
    for (let i = 0; i < 20; i++) {
      const g = newDelve(`F${i}`);
      expect(g.dungeon).toHaveLength(16);
      const seen = new Set<string>();
      g.dungeon.forEach((room, r) => {
        const hz = g.plan[r];
        const boss = (r + 1) % 4 === 0;
        expect(room.length + hz.length).toBe(boss ? 1 : 4);
        expect(room.length).toBeGreaterThanOrEqual(1);
        if (boss) expect(room[0].v).toBe(14);
        room.forEach(m => seen.add(`${m.suit}${m.v}`));
        hz.forEach(k => seen.add(`${HAZARDS[k].kind}${HAZARDS[k].v}`));
        // strict bands: floor one holds 2 to 4, floor two 5 to 7, floor three 8 to 10, floor four Jack to King
        const f = Math.floor(r / 4);
        if (!boss) [...room.map(m => m.v), ...hz.map(k => HAZARDS[k].v!)].forEach(v => { expect(v).toBeGreaterThanOrEqual(2 + f * 3); expect(v).toBeLessThanOrEqual(4 + f * 3); });
      });
      expect(seen.size).toBe(52);
      expect(g.omens).toHaveLength(4);
      expect(g.omens.some(o => o.key === 'crooked')).toBe(false);
    }
  });

  it('the party is the whole deck of 52 and each floor Ace counts more than the last', () => {
    const g = newDelve('F1');
    const mine = [...g.deck, ...g.allies];
    expect(mine).toHaveLength(52);
    expect(new Set(mine.map(c => `${c.suit}${c.v}`)).size).toBe(52);
    expect(g.allies).toHaveLength(6);
    expect([3, 7, 11, 15].map(r => g.dungeon[r][0].boss ?? 0)).toEqual([0, 2, 4, 6]);
    const ace = { ...g.dungeon[7][0], hidden: false };
    g.monsters = [ace]; g.omens = []; g.hazards = [];
    expect(strength(g, ace)).toBe(16);
  });

  it('a low item cannot fight alone, but a character carries one item and adds its number', () => {
    const g = full([A(1, 'D', 3), A(2, 'C', 8), A(3, 'H', 4)], [M(101, 'S', 11)]);
    expect(fight(g, 1, 101)).toBe(false);
    expect(preview(g, 1, 101, [])).toBeNull();
    expect(canJoin(g.allies[0], g, g.allies[1])).toBe(true);
    expect(fight(g, 2, 101, [1, 3])).toBe(false); // one item a fight
    expect(preview(g, 2, 101, [1])?.gap).toBe(0);
    expect(fight(g, 2, 101, [1])).toBe(true);
    expect(g.pending).toBeNull();
    expect(g.discard.map(c => c.id).sort()).toEqual([1, 2]);
  });

  it('an item cannot carry an item, a character who falls short with one can take the blow, and an Ace fights alone', () => {
    const g = full([A(1, 'D', 3), A(2, 'C', 8), A(3, 'H', 4), A(4, 'D', 14)], [M(101, 'S', 13), M(102, 'S', 14)]);
    expect(fight(g, 3, 101, [1])).toBe(false);
    expect(fight(g, 2, 101, [1])).toBe(true);
    expect(g.pending?.gap).toBe(2);
    expect(settle(g, 'wound')).toBe(true);
    expect(g.wounded.map(c => c.id)).toEqual([2]);
    expect(isItem(g.allies.find(a => a.id === 4)!)).toBe(true);
    expect(fight(g, 4, 102)).toBe(true);
    expect(g.pending).toBeNull();
  });

  it('a low item still ends a hazard of its suit', () => {
    const g = full([A(1, 'C', 2)], [M(101, 'S', 6)]);
    g.hazards = [{ key: 'tripwire', done: false }];
    expect(answer(g, 'tripwire', 1)).toBe(true);
    expect(g.hazards[0].done).toBe(true);
  });

  it('spent cards come back when the deck runs out, and wounded ones do not', () => {
    const g = playOut(newDelve('F3'));
    expect(g.over).not.toBeNull();
    const all = [...g.deck, ...g.discard, ...g.wounded, ...g.allies];
    if (g.over === 'dead') expect(all.length).toBeLessThanOrEqual(52); else expect(g.room).toBe(16);
  });

  it('the scripted player never plans around what a face-down card hides in the full deck', () => {
    const a = newDelve('F5'), b = newDelve('F5');
    b.monsters.filter(m => m.hidden).forEach(m => { m.v = 13; });
    if (!a.allies.some(c => c.suit === 'C' && c.v >= 6 && c.v <= 13)) expect(choose(a)).toEqual(choose(b));
  });
});

describe('card pictures', () => {
  it('every one of the 104 cards, hazards included, has a name and a picture in the generated assets', async () => {
    const art = (await import('../src/delve/gen/art.json')).default as { of: Record<string, string>; img: Record<string, string> };
    const cards = (await import('../src/delve/gen/cards.json')).default as Record<string, { name: string }>;
    for (const deck of ['p', 'd']) for (const s of ['S', 'C', 'D', 'H']) for (let v = 2; v <= 14; v++) {
      const key = `${deck}-${s}-${v}`;
      expect(cards[key]?.name, key).toBeTruthy();
      expect(art.img[art.of[key]], key).toBeTruthy();
    }
    // a dealt hazard is named in the atlas as the dungeon card of its suit and rank
    for (const h of Object.values(HAZARDS)) if (h.v) expect(cards[`d-${h.kind}-${h.v}`].name).toBe(h.name);
  });
});

describe('wound limit, regrouping and the kept hand', () => {
  const room = (allies: Ally[], monsters: Monster[]) => { const g = newDelve('TEST'); g.allies = allies; g.monsters = monsters; g.flipped = []; g.hazards = []; g.omens = []; g.trail = []; return g; };

  it('the party breaks at five wounded cards, and nobody may choose the wound that would break it', () => {
    const g = room([A(1, 'C', 6), A(2, 'C', 7)], [M(101, 'S', 10, false), M(102, 'S', 10, false)]);
    g.wounded = [A(60, 'S', 6), A(61, 'S', 7), A(62, 'S', 8)];
    fight(g, 1, 101);
    expect(settle(g, 'wound')).toBe(true);
    expect(g.over).toBeNull();
    fight(g, 2, 102);
    expect(settle(g, 'wound')).toBe(false); // it would be the fifth
    expect(settle(g, 'damage')).toBe(true);
    expect(g.hp).toBe(17);
    const h = room([A(1, 'H', 9)], []);
    h.wounded = [A(60, 'S', 6), A(61, 'S', 7), A(62, 'S', 8), A(63, 'S', 9)];
    expect(tend(h, 1, 'restore')).toBe(true); // a Cleric frees a place
    expect(h.wounded).toHaveLength(3);
  });

  it('a forced fifth wound breaks the party', () => {
    const g = room([A(1, 'C', 6), A(2, 'D', 7)], []);
    g.wounded = [A(60, 'S', 6), A(61, 'S', 7), A(62, 'S', 8), A(63, 'S', 9)];
    g.hazards = [{ key: 'cavein', done: false, held: 1 }];
    leave(g);
    expect(g.over).toBe('dead');
    expect(g.cause).toMatch(/party broke/);
  });

  it('a monster left standing hits you and then waits with the floor Ace', () => {
    const g = room([A(1, 'C', 9)], [M(101, 'S', 4, false), M(102, 'H', 3, false)]);
    fight(g, 1, 101);
    leave(g);
    expect(g.hp).toBe(17);
    expect(g.waiting.map(m => m.id)).toEqual([102]);
    g.hp = 500; leave(g); leave(g); // rooms two and three, then the Ace
    expect(g.room).toBe(4);
    expect(g.monsters.some(m => m.id === 102)).toBe(true);
    expect(g.monsters.some(m => m.v === 14)).toBe(true);
    expect(g.waiting.filter(m => m.id === 102)).toHaveLength(0);
  });

  it('unplayed cards stay in the hand, the hand draws back to six, and a card can be set aside', () => {
    const g = newDelve('K1');
    g.monsters = []; g.hazards = []; g.omens = [];
    const hand = g.allies.map(a => a.id);
    expect(setAside(g, hand[0])).toBe(true);
    expect(g.discard.map(a => a.id)).toContain(hand[0]);
    leave(g);
    expect(g.allies).toHaveLength(6);
    for (const id of hand.slice(1)) expect(g.allies.map(a => a.id)).toContain(id);
    expect(g.allies.map(a => a.id)).not.toContain(hand[0]);
  });
});

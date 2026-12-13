import { describe, expect, it } from 'vitest';
import { Ally, Delve, Monster, NO_TRAINING, answer, fight, flip, hazardCost, leave, newDelve, preview, settle, strength, tend, useItem } from '../src/delve/rules';
import { choose, playOut } from '../scripts/delve-policy';

const A = (id: number, suit: Ally['suit'], v: number): Ally => ({ id, suit, v });
const M = (id: number, suit: Monster['suit'], v: number, hidden = suit === 'C'): Monster => ({ id, suit, v, hidden, risen: false, weak: 0 });
function stage(allies: Ally[], monsters: Monster[]): Delve {
  const g = newDelve('TEST');
  g.allies = allies; g.monsters = monsters; g.flipped = [];
  g.hazard = null; g.omens = [];
  return g;
}

describe('delve rules', () => {
  it('builds the same delve from the same seed, with 20 cards and at least 2 people a class', () => {
    const a = newDelve('SEED1'), b = newDelve('SEED1');
    expect(a.allies).toEqual(b.allies);
    expect(a.dungeon).toEqual(b.dungeon);
    const party = [...a.deck, ...a.allies];
    expect(party).toHaveLength(20);
    for (const s of ['S', 'C', 'D', 'H']) expect(party.filter(c => c.suit === s && c.v >= 6 && c.v <= 13).length).toBeGreaterThanOrEqual(2);
    expect(a.dungeon.flat()).toHaveLength(20);
    expect(a.omens).toEqual(b.omens);
    expect(a.omens).toHaveLength(2);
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
    expect(g.allies).toHaveLength(4);
    expect(g.monsters).toHaveLength(2);
    expect(g.hazard).toMatchObject({ done: false });
  });

  it('a hazard is answered by any card of its class, not fought, and costs its number if left', () => {
    const g = stage([A(1, 'C', 2), A(2, 'S', 13)], []);
    g.hazard = { kind: 'C', v: 4, done: false };
    expect(answer(g, 2)).toBe(false);
    expect(hazardCost(g)).toBe(4);
    expect(answer(g, 1)).toBe(true);
    expect(g.hazard.done).toBe(true);
    expect(hazardCost(g)).toBe(0);
    expect(g.discard.map(c => c.id)).toContain(1);
    const h = stage([A(1, 'S', 9)], []);
    h.hazard = { kind: 'C', v: 4, done: false };
    leave(h, null);
    expect(h.hp).toBe(16);
  });

  it('each hazard changes the room while it sits', () => {
    const trap = stage([A(1, 'S', 9)], [M(101, 'S', 7)]);
    trap.hazard = { kind: 'C', v: 3, done: false };
    fight(trap, 1, 101);
    expect(trap.hp).toBe(19);
    const curse = stage([A(1, 'S', 9)], [M(101, 'S', 8)]);
    curse.hazard = { kind: 'D', v: 3, done: false };
    expect(preview(curse, 1, 101, [])!.gap).toBe(1);
    const ill = stage([A(1, 'H', 9)], []);
    ill.hazard = { kind: 'H', v: 3, done: false }; ill.hp = 10;
    expect(tend(ill, 1, 'heal')).toBe(false);
    const wall = stage([A(1, 'S', 9), A(2, 'S', 6)], [M(101, 'S', 7)]);
    wall.hazard = { kind: 'S', v: 3, done: false, shield: 101 };
    expect(fight(wall, 1, 101)).toBe(false);
    expect(answer(wall, 2)).toBe(true);
    expect(fight(wall, 1, 101)).toBe(true);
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
    const g = newDelve('TEST', {}, { ...NO_TRAINING, S: 1, vigor: 2, footwork: 1 });
    expect(g.hp).toBe(24);
    g.hazard = null; g.omens = [];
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

  it('scripted delves always finish', () => {
    for (let i = 0; i < 40; i++) expect(playOut(newDelve(`T${i}`)).over).not.toBeNull();
  });
});

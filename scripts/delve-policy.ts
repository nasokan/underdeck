// A scripted player for the delve. It searches every legal line of play inside the current room and
// picks the best by a simple score. It sees only what a player sees: a face-down Bandit is planned
// against a guess, and nothing about later rooms or the draw is read.
import {
  Ally, Delve, HAZARDS, HazKey, Monster, answer, answers, canAct, canHeal, canJoin, canLead, canWound, carryRoom, exitToll, fight, flip, heldBy, isItem, isPerson, leave, leftover, powerOf, restorable, settle, shielded, standing, strength, targetsOf, tend, tricks, useItem,
} from '../src/delve/rules';

export type Act =
  | { t: 'fight'; lead: number; mon: number; joins: number[] }
  | { t: 'settle'; take: 'damage' | 'wound' }
  | { t: 'flip'; rogue: number; mon: number }
  | { t: 'item'; id: number; mon?: number }
  | { t: 'tend'; id: number; what: 'heal' | 'restore' }
  | { t: 'answer'; key: HazKey; id: number; with?: number }
  | { t: 'leave'; carry: number[]; slip?: boolean };

export function apply(g: Delve, a: Act): boolean {
  switch (a.t) {
    case 'fight': return fight(g, a.lead, a.mon, a.joins);
    case 'settle': return settle(g, a.take);
    case 'flip': return flip(g, a.rogue, a.mon);
    case 'item': return useItem(g, a.id, a.mon);
    case 'tend': return tend(g, a.id, a.what);
    case 'answer': return answer(g, a.key, a.id, a.with);
    case 'leave': return leave(g, a.carry, !!a.slip);
  }
}

/** A copy that is safe to play forward inside one room. Hidden Bandits are replaced by a public guess. */
function view(g: Delve): Delve {
  const guess = g.cfg.full ? [3, 6, 9, 12][Math.min(3, Math.ceil(g.room / g.cfg.floorRooms) - 1)] : g.room <= g.cfg.tiers[0] ? 5 : g.room <= g.cfg.tiers[0] + g.cfg.tiers[1] ? 8 : 11;
  // A card hidden by fog shows nothing, so its type is masked too.
  return clone({ ...g, monsters: g.monsters.map(m => (m.hidden ? { ...m, v: guess, suit: m.fog ? 'S' : m.suit } : m)) });
}
function clone(g: Delve): Delve {
  return {
    ...g, allies: [...g.allies], monsters: g.monsters.map(m => ({ ...m })), wounded: [...g.wounded], discard: [...g.discard],
    flipped: [...g.flipped], waiting: [...(g.waiting ?? [])], hazards: g.hazards.map(h => ({ ...h })), scarred: [...g.scarred], trail: [...g.trail], pending: g.pending ? { ...g.pending } : null, log: [], stats: { ...g.stats, dmg: { ...g.stats.dmg } },
  };
}

const subsets = <T>(a: T[]): T[][] => a.reduce<T[][]>((acc, x) => acc.concat(acc.map(s => [...s, x])), [[]]);

function carryOf(g: Delve): Ally[] {
  // Carry the cards most worth having next room: people over items, then value.
  const gone = exitToll(g).wounded;
  const free = g.allies.filter(a => !heldBy(g, a) && !gone.includes(a)).sort((a, b) => worth(b) - worth(a));
  // With a kept hand it holds on to its characters and sets every item it did not use aside to draw fresh cards.
  if (g.cfg.keepHand) { return free.filter(a => canLead(a, g.cfg)).slice(0, carryRoom(g)); } // keeping no items at all won most often (83% against 65% keeping two)
  return free.slice(0, carryRoom(g));
}
const worth = (a: Ally) => (isPerson(a) ? a.v : a.v === 14 ? 12 : a.v * 0.6);

/** Score for leaving the room in this state. Health matters most; a wound costs more the earlier it comes. */
function leaveScore(g: Delve, start: Delve, slip = false): number {
  const hp = g.hp - (slip ? 0 : leftover(g));
  if (hp <= 0) return -1e6 + hp;
  const left = (g.cfg.rooms - g.room) / g.cfg.rooms;
  const toll = exitToll(g);
  const wounds = [...g.wounded.filter(w => !start.wounded.includes(w)), ...toll.wounded].reduce((n, w) => n + 0.5 + 0.45 * w.v * left, 0)
    + (g.room < g.cfg.rooms ? toll.follows.length * 3 : 0) + toll.goldLost * 0.01;
  const restored = start.wounded.filter(w => !g.wounded.includes(w)).reduce((n, w) => n + 0.45 * w.v * left, 0);
  const c = carryOf(g);
  // Each wounded place used is dearer than the last, and monsters sent to the Ace must be faced again.
  const slots = g.cfg.woundLimit ? [...g.wounded, ...toll.wounded].length : 0;
  const crowd = g.cfg.woundLimit ? (slots >= g.cfg.woundLimit ? 1e6 : slots * slots * 0.8) - start.wounded.length * start.wounded.length * 0.8 : 0;
  const later = g.cfg.regroup && g.room % g.cfg.floorRooms !== 0 ? g.monsters.reduce((n, m) => n + strength(g, m), 0) * 0.5 : 0;
  // Health is worth a little more when low, so the bot heals before it is desperate.
  const safety = hp >= 10 ? 0 : -(10 - hp) * 0.6;
  return hp + safety - crowd - later - wounds + restored + (g.room < g.cfg.rooms ? c.reduce((n, a) => n + worth(a), 0) * 0.25 : 0) + g.gold * 0.01;
}

function moves(g: Delve): Act[] {
  if (g.pending) return canWound(g) ? [{ t: 'settle', take: 'damage' }, { t: 'settle', take: 'wound' }] : [{ t: 'settle', take: 'damage' }];
  const out: Act[] = [];
  for (const lead of g.allies.filter(a => canLead(a, g.cfg) && canAct(g, a))) {
    const seenVermin = new Set<string>();
    for (const m of g.monsters) {
      if (shielded(g, m)) continue;
      const ts = targetsOf(g, lead, m);
      const key = ts.map(t => t.id).sort().join(',');
      if (seenVermin.has(key)) continue;
      seenVermin.add(key);
      const need = Math.max(...ts.map(t => strength(g, t)));
      for (const js of subsets(g.allies.filter(j => j !== lead && canJoin(j, g, lead)))) {
        if (g.cfg.wield && js.filter(isItem).length > g.cfg.wieldMax) continue;
        const power = powerOf(g, lead) + js.reduce((n, j) => n + powerOf(g, j), 0);
        // Skip a joiner that adds nothing: the fight was already won without the smallest one.
        if (js.length && power - Math.min(...js.map(j => powerOf(g, j))) >= need) continue;
        out.push({ t: 'fight', lead: lead.id, mon: m.id, joins: js.map(j => j.id) });
      }
    }
  }
  // Pairs and runs, when those rules are on.
  const hand = g.allies.filter(a => canAct(g, a)), open = g.monsters.filter(m => !shielded(g, m));
  if (g.cfg.pairs) for (let i = 0; i < hand.length; i++) for (let j = i + 1; j < hand.length; j++) if (hand[i].v === hand[j].v) {
    const [l, o] = isPerson(hand[i]) || !isPerson(hand[j]) ? [hand[i], hand[j]] : [hand[j], hand[i]];
    for (const m of open) out.push({ t: 'fight', lead: l.id, mon: m.id, joins: [o.id] });
    if (isPerson(l) && isPerson(o) && l.suit !== o.suit) for (const m of open) out.push({ t: 'fight', lead: o.id, mon: m.id, joins: [l.id] }); // the other class leads
  }
  if (g.cfg.runs && open.length) for (const a of hand) {
    const b = hand.find(x => x.suit === a.suit && x.v === a.v + 1), c = hand.find(x => x.suit === a.suit && x.v === a.v + 2);
    if (b && c) for (const l of [a, b, c]) if (isPerson(l) || l === a) out.push({ t: 'fight', lead: l.id, mon: open[0].id, joins: [a, b, c].filter(x => x !== l).map(x => x.id) });
  }
  for (const h of standing(g)) {
    const mine = g.allies.filter(a => a.suit === HAZARDS[h.key].kind && canAct(g, a)).sort((a, b) => a.v - b.v);
    // The cheapest card that answers is enough to consider, and for the Gate the cheapest pair.
    const one = mine.find(a => answers(g, h, [a]));
    if (one) out.push({ t: 'answer', key: h.key, id: one.id });
    if (h.key === 'gate' && mine.length >= 2) out.push({ t: 'answer', key: h.key, id: mine[0].id, with: mine[1].id });
  }
  for (const a of g.allies) {
    if (!tricks(g) || !canAct(g, a)) continue;
    if (isItem(a)) {
      if (a.suit === 'H' && g.hp < g.maxHp && canHeal(g)) out.push({ t: 'item', id: a.id });
      if (a.suit === 'D' && g.monsters.some(m => m.suit === 'D')) out.push({ t: 'item', id: a.id });
      if (a.suit === 'C') g.monsters.filter(m => m.suit === 'C' || m.hidden).forEach(m => out.push({ t: 'item', id: a.id, mon: m.id }));
    } else if (a.suit === 'H') {
      if (g.hp < g.maxHp && canHeal(g)) out.push({ t: 'tend', id: a.id, what: 'heal' });
      if (restorable(g)) out.push({ t: 'tend', id: a.id, what: 'restore' });
    }
  }
  return out;
}

/** Two lines of play that reach the same position are searched once. */
const stateKey = (g: Delve) => [g.hp, g.maxHp, g.gold, g.slips, g.allies.map(a => a.id).sort().join('.'), g.monsters.map(m => `${m.id}:${m.v}:${m.weak}:${+m.hidden}`).sort().join('.'),
  g.hazards.map(h => `${+h.done}${+!!h.sprung}${h.pot ?? 0}`).join('.'), g.wounded.map(a => a.id).sort().join('.'), g.scarred.length, g.flipped.length, g.pending ? `${g.pending.leadId}:${g.pending.gap}` : ''].join('|');

function search(g: Delve, start: Delve, memo = new Map<string, { score: number; act: Act }>()): { score: number; act: Act } {
  const key = stateKey(g), hit = memo.get(key);
  if (hit) return hit;
  let best = g.pending ? { score: -Infinity, act: { t: 'settle', take: 'damage' } as Act }
    : { score: leaveScore(g, start), act: { t: 'leave', carry: carryOf(g).map(a => a.id) } as Act };
  // Slipping away is kept for a room that would otherwise cost a lot: the charge itself is priced at 7 health.
  if (!g.pending && g.slips > 0) { const sc = leaveScore(g, start, true) - 7; if (sc > best.score) best = { score: sc, act: { t: 'leave', carry: carryOf(g).map(a => a.id), slip: true } }; }
  for (const act of moves(g)) {
    const n = clone(g);
    if (!apply(n, act)) continue;
    const score = n.over === 'dead' ? -1e6 : search(n, start, memo).score;
    if (score > best.score) best = { score, act };
  }
  memo.set(key, best);
  return best;
}

/** The next action the scripted player takes. */
export function choose(g: Delve): Act {
  // Flipping is free, so a Rogue always looks before anything is committed.
  if (!g.pending) {
    const hidden = g.monsters.find(m => m.hidden);
    const rogue = tricks(g) ? g.allies.find(a => a.suit === 'C' && isPerson(a) && !g.flipped.includes(a.id) && canAct(g, a)) : undefined;
    if (hidden && rogue) return { t: 'flip', rogue: rogue.id, mon: hidden.id };
  }
  const v = view(g);
  return search(v, v).act;
}

/** A weaker player for comparison: strongest ally at the strongest monster, no tricks, always takes damage. */
export function chooseNaive(g: Delve): Act {
  if (g.pending) return { t: 'settle', take: g.pending.gap >= g.hp && canWound(g) ? 'wound' : 'damage' };
  // It does answer a hazard when it holds the right class, with its weakest such card.
  for (const h of standing(g)) {
    const mine = g.allies.filter(x => x.suit === HAZARDS[h.key].kind && canAct(g, x)).sort((x, y) => x.v - y.v);
    const one = mine.find(x => answers(g, h, [x]));
    if (one) return { t: 'answer', key: h.key, id: one.id };
    if (h.key === 'gate' && mine.length >= 2) return { t: 'answer', key: h.key, id: mine[0].id, with: mine[1].id };
  }
  const lead = g.allies.filter(a => canLead(a, g.cfg) && canAct(g, a)).sort((a, b) => b.v - a.v)[0];
  const seen = (m: Monster) => (m.hidden ? 8 : strength(g, m));
  const m = g.monsters.filter(x => !shielded(g, x)).sort((a, b) => seen(b) - seen(a))[0];
  // If the lead falls short it picks up its biggest item, when items need a character.
  const tool = lead && m && g.cfg.wield && powerOf(g, lead) < seen(m) ? g.allies.filter(a => a !== lead && isItem(a) && canJoin(a, g, lead)).sort((a, b) => b.v - a.v).slice(0, g.cfg.wieldMax) : [];
  if (lead && m) return { t: 'fight', lead: lead.id, mon: m.id, joins: tool.map(a => a.id) };
  return { t: 'leave', carry: carryOf(g).map(a => a.id) };
}

export function playOut(g: Delve, pick: (g: Delve) => Act = choose): Delve {
  for (let i = 0; i < 2000 && !g.over; i++) if (!apply(g, pick(g))) throw new Error(`illegal move ${JSON.stringify(pick(g))}`);
  return g;
}

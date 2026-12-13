// A scripted player for the delve. It searches every legal line of play inside the current room and
// picks the best by a simple score. It sees only what a player sees: a face-down Bandit is planned
// against a guess, and nothing about later rooms or the draw is read.
import {
  Ally, Delve, Monster, answer, canHeal, canJoin, canLead, canWound, carryRoom, fight, flip, isItem, isPerson, leave, leftover, powerOf, settle, shielded, strength, targetsOf, tend, useItem,
} from '../src/delve/rules';

export type Act =
  | { t: 'fight'; lead: number; mon: number; joins: number[] }
  | { t: 'settle'; take: 'damage' | 'wound' }
  | { t: 'flip'; rogue: number; mon: number }
  | { t: 'item'; id: number; mon?: number }
  | { t: 'tend'; id: number; what: 'heal' | 'restore' }
  | { t: 'answer'; id: number }
  | { t: 'leave'; carry: number[]; slip?: boolean };

export function apply(g: Delve, a: Act): boolean {
  switch (a.t) {
    case 'fight': return fight(g, a.lead, a.mon, a.joins);
    case 'settle': return settle(g, a.take);
    case 'flip': return flip(g, a.rogue, a.mon);
    case 'item': return useItem(g, a.id, a.mon);
    case 'tend': return tend(g, a.id, a.what);
    case 'answer': return answer(g, a.id);
    case 'leave': return leave(g, a.carry, !!a.slip);
  }
}

/** A copy that is safe to play forward inside one room. Hidden Bandits are replaced by a public guess. */
function view(g: Delve): Delve {
  const guess = g.room <= g.cfg.tiers[0] ? 5 : g.room <= g.cfg.tiers[0] + g.cfg.tiers[1] ? 8 : 11;
  // A card hidden by fog shows nothing, so its type is masked too.
  return clone({ ...g, monsters: g.monsters.map(m => (m.hidden ? { ...m, v: guess, suit: m.fog ? 'S' : m.suit } : m)) });
}
function clone(g: Delve): Delve {
  return {
    ...g, allies: [...g.allies], monsters: g.monsters.map(m => ({ ...m })), wounded: [...g.wounded], discard: [...g.discard],
    flipped: [...g.flipped], hazard: g.hazard ? { ...g.hazard } : null, pending: g.pending ? { ...g.pending } : null, log: [], stats: { ...g.stats, dmg: { ...g.stats.dmg } },
  };
}

const subsets = <T>(a: T[]): T[][] => a.reduce<T[][]>((acc, x) => acc.concat(acc.map(s => [...s, x])), [[]]);

function carryOf(g: Delve): Ally[] {
  // Carry the cards most worth having next room: people over items, then value.
  return [...g.allies].sort((a, b) => worth(b) - worth(a)).slice(0, carryRoom(g));
}
const worth = (a: Ally) => (isPerson(a) ? a.v : a.v === 14 ? 12 : a.v * 0.6);

/** Score for leaving the room in this state. Health matters most; a wound costs more the earlier it comes. */
function leaveScore(g: Delve, start: Delve, slip = false): number {
  const hp = g.hp - (slip ? 0 : leftover(g));
  if (hp <= 0) return -1e6 + hp;
  const left = (g.cfg.rooms - g.room) / g.cfg.rooms;
  const wounds = g.wounded.filter(w => !start.wounded.includes(w)).reduce((n, w) => n + 0.5 + 0.45 * w.v * left, 0);
  const restored = start.wounded.filter(w => !g.wounded.includes(w)).reduce((n, w) => n + 0.45 * w.v * left, 0);
  const c = carryOf(g);
  // Health is worth a little more when low, so the bot heals before it is desperate.
  const safety = hp >= 10 ? 0 : -(10 - hp) * 0.6;
  return hp + safety - wounds + restored + (g.room < g.cfg.rooms ? c.reduce((n, a) => n + worth(a), 0) * 0.25 : 0) + g.gold * 0.01;
}

function moves(g: Delve): Act[] {
  if (g.pending) return canWound(g) ? [{ t: 'settle', take: 'damage' }, { t: 'settle', take: 'wound' }] : [{ t: 'settle', take: 'damage' }];
  const out: Act[] = [];
  const joiners = g.allies.filter(canJoin);
  for (const lead of g.allies.filter(a => canLead(a, g.cfg))) {
    const seenVermin = new Set<string>();
    for (const m of g.monsters) {
      if (shielded(g, m)) continue;
      const ts = targetsOf(g, lead, m);
      const key = ts.map(t => t.id).sort().join(',');
      if (seenVermin.has(key)) continue;
      seenVermin.add(key);
      const need = Math.max(...ts.map(t => strength(g, t)));
      for (const js of subsets(joiners.filter(j => j !== lead))) {
        const power = powerOf(g, lead) + js.reduce((n, j) => n + powerOf(g, j), 0);
        // Skip a joiner that adds nothing: the fight was already won without the smallest one.
        if (js.length && power - Math.min(...js.map(j => powerOf(g, j))) >= need) continue;
        out.push({ t: 'fight', lead: lead.id, mon: m.id, joins: js.map(j => j.id) });
      }
    }
  }
  for (const a of g.allies) {
    if (g.hazard && !g.hazard.done && a.suit === g.hazard.kind) out.push({ t: 'answer', id: a.id });
    if (isItem(a)) {
      if (a.suit === 'H' && g.hp < g.maxHp && canHeal(g)) out.push({ t: 'item', id: a.id });
      if (a.suit === 'D' && g.monsters.some(m => m.suit === 'D')) out.push({ t: 'item', id: a.id });
      if (a.suit === 'C') g.monsters.filter(m => m.suit === 'C' || m.hidden).forEach(m => out.push({ t: 'item', id: a.id, mon: m.id }));
    } else if (a.suit === 'H') {
      if (g.hp < g.maxHp && canHeal(g)) out.push({ t: 'tend', id: a.id, what: 'heal' });
      if (g.wounded.length) out.push({ t: 'tend', id: a.id, what: 'restore' });
    }
  }
  return out;
}

function search(g: Delve, start: Delve): { score: number; act: Act } {
  let best = g.pending ? { score: -Infinity, act: { t: 'settle', take: 'damage' } as Act }
    : { score: leaveScore(g, start), act: { t: 'leave', carry: carryOf(g).map(a => a.id) } as Act };
  // Slipping away is kept for a room that would otherwise cost a lot: the charge itself is priced at 7 health.
  if (!g.pending && g.slips > 0) { const sc = leaveScore(g, start, true) - 7; if (sc > best.score) best = { score: sc, act: { t: 'leave', carry: carryOf(g).map(a => a.id), slip: true } }; }
  for (const act of moves(g)) {
    const n = clone(g);
    if (!apply(n, act)) continue;
    const score = n.over === 'dead' ? -1e6 : search(n, start).score;
    if (score > best.score) best = { score, act };
  }
  return best;
}

/** The next action the scripted player takes. */
export function choose(g: Delve): Act {
  // Flipping is free, so a Rogue always looks before anything is committed.
  if (!g.pending) {
    const hidden = g.monsters.find(m => m.hidden);
    const rogue = g.allies.find(a => a.suit === 'C' && isPerson(a) && !g.flipped.includes(a.id));
    if (hidden && rogue) return { t: 'flip', rogue: rogue.id, mon: hidden.id };
  }
  const v = view(g);
  return search(v, v).act;
}

/** A weaker player for comparison: strongest ally at the strongest monster, no tricks, always takes damage. */
export function chooseNaive(g: Delve): Act {
  if (g.pending) return { t: 'settle', take: g.pending.gap >= g.hp && canWound(g) ? 'wound' : 'damage' };
  // It does answer a hazard when it holds the right class, with its weakest such card.
  const key = g.hazard && !g.hazard.done ? g.allies.filter(x => x.suit === g.hazard!.kind).sort((x, y) => x.v - y.v)[0] : undefined;
  if (key) return { t: 'answer', id: key.id };
  const lead = g.allies.filter(a => canLead(a, g.cfg)).sort((a, b) => b.v - a.v)[0];
  const seen = (m: Monster) => (m.hidden ? 8 : strength(g, m));
  const m = g.monsters.filter(x => !shielded(g, x)).sort((a, b) => seen(b) - seen(a))[0];
  if (lead && m) return { t: 'fight', lead: lead.id, mon: m.id, joins: [] };
  return { t: 'leave', carry: carryOf(g).map(a => a.id) };
}

export function playOut(g: Delve, pick: (g: Delve) => Act = choose): Delve {
  for (let i = 0; i < 2000 && !g.over; i++) if (!apply(g, pick(g))) throw new Error(`illegal move ${JSON.stringify(pick(g))}`);
  return g;
}

// The dungeon delve: rules only, no DOM. Functions mutate a Delve.
// Everything Nish has not decided is a knob on Cfg, so tuning never means editing rules.
import { Rng, mkRng, shuffle } from '../rng';

export type Suit = 'S' | 'C' | 'D' | 'H';
export const CLASS: Record<Suit, string> = { S: 'Fighter', C: 'Rogue', D: 'Mage', H: 'Cleric' };
export const KIND: Record<Suit, string> = { S: 'Beast', C: 'Bandit', D: 'Vermin', H: 'Undead' };

export interface Ally { id: number; suit: Suit; v: number }
export interface Monster { id: number; suit: Suit; v: number; hidden: boolean; risen: boolean; weak: number }

export interface Cfg {
  health: number;          // decided by Nish (tentative): 20
  rooms: number;           // delve length
  monstersPerRoom: number; // decided: 3 (count tunable)
  alliesPerRoom: number;   // decided: 4 face up, including the one carried in
  partyPerClass: number;   // cards of each class taken on the delve
  partyPeopleMin: number;  // of those, at least this many are people (6 to King)
  packBonus: number;       // Vermin: +this per other Vermin face up
  beastBonus: number;      // Beasts count this much more than their rank
  riseDivisor: number;     // an Undead rises once at value / this, rounded down
  reshuffleCost: number;   // health paid when the spent pile is shuffled back
  mageCap: number;         // most Vermin one Mage fights at once
  healCap: number;         // most one Cleric heals at once
  tiers: [number, number]; // rooms that draw from the low and the middle third of the dungeon
  itemsLead: number;       // decided by Nish: 1, an item can fight alone with its number (0: items only do their trick)
  carry: number;           // unused allies that come along to the next room
  itemsWound: number;      // 1 lets an item take the blow when it falls short (0: only a person can; with an item you take the gap)
}

export const DEFAULTS: Cfg = {
  health: 20, rooms: 8, monstersPerRoom: 3, alliesPerRoom: 4,
  partyPerClass: 5, partyPeopleMin: 2,
  packBonus: 1, beastBonus: 0, riseDivisor: 2, reshuffleCost: 0, mageCap: 99, healCap: 99,
  tiers: [3, 3], itemsLead: 1, carry: 1, itemsWound: 0,
};

export interface Pending { leadId: number; lead: Ally; gap: number }
export interface Stats { dmg: Record<Suit, number>; wounds: number; healed: number; reshuffles: number; clean: number; rose: number; leftover: number; dealt?: number; idle?: number; idleItems?: number; idleRooms?: number; shortRooms?: number; cantLead?: number }

export interface Delve {
  seed: string; cfg: Cfg;
  hp: number; room: number; gold: number;
  deck: Ally[]; discard: Ally[]; wounded: Ally[];
  dungeon: Monster[][];
  allies: Ally[]; monsters: Monster[];
  flipped: number[];           // Rogues who have used their flip this room
  pending: Pending | null;     // a fight fell short and waits on the trade
  over: null | 'won' | 'dead';
  cause: string;
  log: string[];
  shuffles: number;
  stats: Stats;
}

export const isItem = (a: Ally) => a.v <= 5 || a.v === 14;
export const isPerson = (a: Ally) => !isItem(a);

/** How the log names cards. The screen swaps in the atlas names; rules and tests keep the plain ones. */
export const naming = {
  ally: (a: Ally): string => `${CLASS[a.suit]} ${rank(a.v)}`,
  mon: (m: Monster): string => `the ${KIND[m.suit]} ${rank(m.v)}`,
};
const cap = (t: string) => t[0].toUpperCase() + t.slice(1);

const RANK: Record<number, string> = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
export function rank(v: number): string { return RANK[v] ?? String(v); }

/** What a monster counts for right now. A face-down Bandit still has a strength; the UI must not show it. */
export function strength(g: Delve, m: Monster): number {
  let s = m.v - m.weak;
  if (m.suit === 'S') s += g.cfg.beastBonus;
  if (m.suit === 'D') s += g.cfg.packBonus * g.monsters.filter(o => o !== m && o.suit === 'D').length;
  return Math.max(0, s);
}

function buildParty(seed: string, cfg: Cfg): Ally[] {
  const r = mkRng(seed, 'delve-party');
  const out: Ally[] = [];
  (['S', 'C', 'D', 'H'] as Suit[]).forEach((suit, si) => {
    const all = Array.from({ length: 13 }, (_, i) => ({ id: si * 13 + i, suit, v: i + 2 }));
    const people = shuffle(r, all.filter(isPerson)), items = shuffle(r, all.filter(isItem));
    const take = people.splice(0, Math.min(cfg.partyPeopleMin, cfg.partyPerClass));
    const rest = shuffle(r, [...people, ...items]);
    out.push(...take, ...rest.slice(0, cfg.partyPerClass - take.length));
  });
  return out;
}

function buildDungeon(seed: string, cfg: Cfg): Monster[][] {
  const r = mkRng(seed, 'delve-dungeon');
  const all: Monster[] = [];
  (['S', 'C', 'D', 'H'] as Suit[]).forEach((suit, si) => {
    for (let v = 2; v <= 14; v++) all.push({ id: 100 + si * 13 + v - 2, suit, v, hidden: suit === 'C', risen: false, weak: 0 });
  });
  const n = cfg.rooms * cfg.monstersPerRoom;
  const picked = shuffle(r, all).slice(0, n).sort((a, b) => a.v - b.v);
  // Rooms get harder: early rooms draw from the weakest monsters, the last rooms from the strongest.
  const [lo, mid] = cfg.tiers;
  const a = lo * cfg.monstersPerRoom, b = (lo + mid) * cfg.monstersPerRoom;
  const order = [...shuffle(r, picked.slice(0, a)), ...shuffle(r, picked.slice(a, b)), ...shuffle(r, picked.slice(b))];
  return Array.from({ length: cfg.rooms }, (_, i) => order.slice(i * cfg.monstersPerRoom, (i + 1) * cfg.monstersPerRoom));
}

export function newDelve(seed: string, cfg: Partial<Cfg> = {}): Delve {
  const c = { ...DEFAULTS, ...cfg };
  const g: Delve = {
    seed, cfg: c, hp: c.health, room: 0, gold: 0,
    deck: shuffle(mkRng(seed, 'delve-deck'), buildParty(seed, c)), discard: [], wounded: [],
    dungeon: buildDungeon(seed, c), allies: [], monsters: [], flipped: [], pending: null,
    over: null, cause: '', log: [], shuffles: 0,
    stats: { dmg: { S: 0, C: 0, D: 0, H: 0 }, wounds: 0, healed: 0, reshuffles: 0, clean: 0, rose: 0, leftover: 0 },
  };
  deal(g, []);
  return g;
}

function hurt(g: Delve, n: number, by: Monster, why: string) {
  if (n <= 0) return;
  g.hp = Math.max(0, g.hp - n);
  g.stats.dmg[by.suit] += n;
  if (g.hp <= 0 && !g.over) { g.over = 'dead'; g.cause = why; }
}

function deal(g: Delve, carry: Ally[]) {
  g.room++;
  g.monsters = g.dungeon[g.room - 1].map(m => ({ ...m }));
  g.allies = [...carry];
  g.stats.dealt = (g.stats.dealt ?? 0) + carry.length;
  g.flipped = [];
  while (g.allies.length < g.cfg.alliesPerRoom) {
    if (!g.deck.length) {
      if (!g.discard.length) break;
      g.deck = shuffle(mkRng(g.seed, 'delve-reshuffle', g.shuffles++), g.discard);
      g.discard = [];
      g.stats.reshuffles++;
      g.log.push(g.cfg.reshuffleCost ? `Your spent cards return. Regrouping costs ${g.cfg.reshuffleCost} health.` : 'Your spent cards return to the deck.');
      if (g.cfg.reshuffleCost) { g.hp = Math.max(1, g.hp - g.cfg.reshuffleCost); }
    }
    g.allies.push(g.deck.pop()!);
    g.stats.dealt = (g.stats.dealt ?? 0) + 1;
  }
  // How the deal looks before any play: cards that cannot lead a fight, and rooms with fewer leaders than monsters.
  const leaders = g.allies.filter(a => canLead(a, g.cfg)).length;
  g.stats.cantLead = (g.stats.cantLead ?? 0) + g.allies.length - leaders;
  if (leaders < g.monsters.length) g.stats.shortRooms = (g.stats.shortRooms ?? 0) + 1;
}

const ally = (g: Delve, id: number) => g.allies.find(a => a.id === id);
const mon = (g: Delve, id: number) => g.monsters.find(m => m.id === id);
const spend = (g: Delve, a: Ally) => { g.allies = g.allies.filter(x => x !== a); g.discard.push(a); };
const open = (g: Delve) => !g.over && !g.pending;

/** The monsters a lead would fight if sent at `m`: a Mage sent at Vermin fights all of them. */
export function targetsOf(g: Delve, lead: Ally, m: Monster): Monster[] {
  if (lead.suit === 'D' && m.suit === 'D') return [m, ...g.monsters.filter(o => o !== m && o.suit === 'D')].slice(0, g.cfg.mageCap);
  return [m];
}

export const canLead = (a: Ally, cfg?: Cfg) => isPerson(a) || !!cfg?.itemsLead;
export const canJoin = (a: Ally) => a.suit === 'S';

export interface Preview { power: number; targets: { m: Monster; str: number | null; gap: number | null; rises: boolean }[]; gap: number | null }
/** What a fight would do. Strength and gap are null for a face-down Bandit: the player commits blind. */
export function preview(g: Delve, leadId: number, monsterId: number, joinIds: number[]): Preview | null {
  const lead = ally(g, leadId), m = mon(g, monsterId);
  if (!lead || !m || !canLead(lead, g.cfg)) return null;
  const joins = joinIds.map(id => ally(g, id)).filter((a): a is Ally => !!a && a !== lead && canJoin(a));
  const power = lead.v + joins.reduce((n, a) => n + a.v, 0);
  const targets = targetsOf(g, lead, m).map(t => {
    const str = t.hidden ? null : strength(g, t);
    return { m: t, str, gap: str === null ? null : Math.max(0, str - power), rises: t.suit === 'H' && !t.risen && lead.suit !== 'H' };
  });
  return { power, targets, gap: targets.some(t => t.gap === null) ? null : targets.reduce((n, t) => n + t.gap!, 0) };
}

/** Send a lead (a person) at a monster, with any Fighter cards joining. Falling short leaves a pending trade. */
export function fight(g: Delve, leadId: number, monsterId: number, joinIds: number[] = []): boolean {
  if (!open(g)) return false;
  const lead = ally(g, leadId), m = mon(g, monsterId);
  if (!lead || !m || !canLead(lead, g.cfg)) return false;
  const joins = [...new Set(joinIds)].map(id => ally(g, id));
  if (joins.some(a => !a || a === lead || !canJoin(a))) return false;
  const power = lead.v + joins.reduce((n, a) => n + a!.v, 0);
  const targets = targetsOf(g, lead, m);
  const strs = targets.map(t => strength(g, t)); // taken together, before any of them falls
  let gap = 0;
  const risen: Monster[] = [];
  targets.forEach((t, i) => {
    const short = Math.max(0, strs[i] - power);
    gap += short;
    if (!short) { g.gold += t.v; g.stats.clean++; }
    g.monsters = g.monsters.filter(o => o !== t);
    if (t.suit === 'H' && !t.risen && lead.suit !== 'H') {
      const v = Math.floor(t.v / g.cfg.riseDivisor);
      if (v >= 1) risen.push({ ...t, v, risen: true, weak: 0, hidden: false });
    }
  });
  g.monsters.push(...risen);
  g.stats.rose += risen.length;
  joins.forEach(a => spend(g, a!));
  const names = targets.length > 1 ? `${targets.length} Vermin` : naming.mon(m);
  if (gap > 0) {
    g.allies = g.allies.filter(x => x !== lead);
    g.pending = { leadId: lead.id, lead, gap };
    // Remember who struck, for the damage tally and the cause of death.
    (g.pending as Pending & { by: Monster }).by = m;
    g.log.push(`${cap(naming.ally(lead))} fell ${gap} short of ${names}.`);
  } else {
    spend(g, lead);
    g.log.push(`${cap(naming.ally(lead))} beat ${names}.`);
  }
  if (risen.length) g.log.push(risen.length > 1 ? 'The Undead rise again at half strength.' : 'The Undead rises again at half strength.');
  return true;
}

/** Whether the pending ally may take the blow. An item cannot, unless the knob allows it. */
export const canWound = (g: Delve) => !!g.pending && (isPerson(g.pending.lead) || !!g.cfg.itemsWound);

/** The trade Nish decided: take the gap as damage, or the ally takes the blow and is wounded for the delve. */
export function settle(g: Delve, take: 'damage' | 'wound'): boolean {
  const p = g.pending as (Pending & { by: Monster }) | null;
  if (!p || g.over) return false;
  if (take === 'wound' && !canWound(g)) return false;
  g.pending = null;
  if (take === 'wound') {
    g.wounded.push(p.lead);
    g.stats.wounds++;
    g.log.push(`${cap(naming.ally(p.lead))} took the blow and is wounded.`);
  } else {
    g.discard.push(p.lead);
    hurt(g, p.gap, p.by, `Killed in room ${g.room}, ${p.gap} short against ${naming.mon(p.by)}.`);
    g.log.push(`You took ${p.gap} damage.`);
  }
  return true;
}

/** A Rogue (a person) turns one face-down Bandit up, once a room, and can still fight. */
export function flip(g: Delve, rogueId: number, monsterId: number): boolean {
  if (!open(g)) return false;
  const a = ally(g, rogueId), m = mon(g, monsterId);
  if (!a || !m || a.suit !== 'C' || !isPerson(a) || !m.hidden || g.flipped.includes(a.id)) return false;
  m.hidden = false;
  g.flipped.push(a.id);
  g.log.push(`${cap(naming.ally(a))} turned up ${naming.mon(m)}.`);
  return true;
}

const fell = (g: Delve, m: Monster) => { g.monsters = g.monsters.filter(o => o !== m); g.gold += m.v; g.stats.clean++; };

/** Use an item for its class trick. Fighter items have no use of their own: they join fights. */
export function useItem(g: Delve, itemId: number, monsterId?: number): boolean {
  if (!open(g)) return false;
  const a = ally(g, itemId);
  if (!a || !isItem(a)) return false;
  if (a.suit === 'H') {
    const n = Math.min(a.v, g.cfg.health - g.hp);
    g.hp += n; g.stats.healed += n;
    g.log.push(`${cap(naming.ally(a))} healed you for ${n}.`);
  } else if (a.suit === 'D') {
    const vermin = g.monsters.filter(m => m.suit === 'D');
    if (!vermin.length) return false;
    vermin.forEach(m => { m.weak += a.v; });
    vermin.filter(m => m.v - m.weak <= 0).forEach(m => fell(g, m));
    g.log.push(`${cap(naming.ally(a))} burned every Vermin for ${a.v}.`);
  } else if (a.suit === 'C') {
    const m = monsterId === undefined ? undefined : mon(g, monsterId);
    if (!m || m.suit !== 'C') return false;
    m.hidden = false; m.weak += a.v;
    if (m.v - m.weak <= 0) fell(g, m);
    g.log.push(`${cap(naming.ally(a))} turned up ${naming.mon(m)} and cut it down by ${a.v}.`);
  } else return false;
  spend(g, a);
  return true;
}

/** A Cleric (a person) heals you for its value or restores the strongest wounded ally, in place of fighting. */
export function tend(g: Delve, clericId: number, what: 'heal' | 'restore'): boolean {
  if (!open(g)) return false;
  const a = ally(g, clericId);
  if (!a || a.suit !== 'H' || !isPerson(a)) return false;
  if (what === 'heal') {
    const n = Math.min(a.v, g.cfg.healCap, g.cfg.health - g.hp);
    g.hp += n; g.stats.healed += n;
    g.log.push(`${cap(naming.ally(a))} healed you for ${n}.`);
  } else {
    if (!g.wounded.length) return false;
    const w = g.wounded.reduce((b, x) => (x.v > b.v ? x : b));
    g.wounded = g.wounded.filter(x => x !== w);
    g.discard.push(w);
    g.log.push(`${cap(naming.ally(a))} restored ${naming.ally(w)}.`);
  }
  spend(g, a);
  return true;
}

/** Damage waiting if you left now: every monster still standing hits in full. */
export const leftover = (g: Delve) => g.monsters.reduce((n, m) => n + strength(g, m), 0);

/** Leave the room. Standing monsters hit in full, one unused ally comes along, the rest are spent. */
export function leave(g: Delve, carryId: number | number[] | null = null): boolean {
  if (!open(g)) return false;
  const strs = g.monsters.map(m => strength(g, m));
  g.monsters.forEach((m, i) => {
    m.hidden = false;
    if (strs[i] > 0) { g.stats.leftover += strs[i]; g.log.push(`${cap(naming.mon(m))} hit you for ${strs[i]} as you left.`); }
    hurt(g, strs[i], m, `Killed in room ${g.room} by ${naming.mon(m)}, left standing.`);
  });
  if (g.over) return true;
  g.monsters = [];
  const ids = (carryId === null ? [] : Array.isArray(carryId) ? carryId : [carryId]).slice(0, g.cfg.carry);
  const carry = ids.map(id => ally(g, id)).filter((a): a is Ally => !!a);
  // Cards that sat out the whole room: neither played nor brought along.
  const idle = g.allies.filter(a => !carry.includes(a));
  g.stats.idle = (g.stats.idle ?? 0) + idle.length;
  g.stats.idleItems = (g.stats.idleItems ?? 0) + idle.filter(isItem).length;
  if (idle.length) g.stats.idleRooms = (g.stats.idleRooms ?? 0) + 1;
  idle.forEach(a => g.discard.push(a));
  g.allies = [];
  if (g.room >= g.cfg.rooms) { g.over = 'won'; return true; }
  deal(g, carry);
  return true;
}

export type { Rng };

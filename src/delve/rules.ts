// The dungeon delve: rules only, no DOM. Functions mutate a Delve.
// Everything Nish has not decided is a knob on Cfg, so tuning never means editing rules.
import { Rng, mkRng, next, shuffle } from '../rng';

export type Suit = 'S' | 'C' | 'D' | 'H';
export const CLASS: Record<Suit, string> = { S: 'Fighter', C: 'Rogue', D: 'Mage', H: 'Cleric' };
export const KIND: Record<Suit, string> = { S: 'Beast', C: 'Bandit', D: 'Vermin', H: 'Undead' };

export interface Ally { id: number; suit: Suit; v: number }
export interface Monster { id: number; suit: Suit; v: number; hidden: boolean; risen: boolean; weak: number; fog?: boolean; boss?: number }

/** A hazard is a room card that is not a monster. Any card of its class answers it; nobody fights it. */
export type HazKey = 'barricade' | 'portcullis' | 'cavein' | 'chained' | 'gate' | 'tripwire' | 'spikepit' | 'snare' | 'dartwall' | 'falsefloor'
  | 'hex' | 'darkness' | 'rune' | 'whispers' | 'seal' | 'rot' | 'fever' | 'blight' | 'weeping' | 'wasting';
export interface Hazard { key: HazKey; done: boolean; shield?: number; held?: number; pot?: number; sprung?: boolean; came?: boolean }
/** `v` is the card's rank in its dungeon suit; a hazard without one is benched as a swap face. `plain` hazards have no other effect when left, so they bite for their number. */
export interface HazardDef { kind: Suit; v?: number; plain?: boolean; name: string; sits: string; left: string; cost: number; rare?: boolean; follows?: boolean }
export const FAMILY: Record<Suit, { name: string; verb: string; stamp: string }> = {
  S: { name: 'Barrier', verb: 'Break', stamp: 'Broken' },
  C: { name: 'Trap', verb: 'Disarm', stamp: 'Disarmed' },
  D: { name: 'Curse', verb: 'Dispel', stamp: 'Dispelled' },
  H: { name: 'Affliction', verb: 'Cure', stamp: 'Cured' },
};
/** Hazards are cards of the dungeon deck: the odd ranks 3 to 9 of each suit, answered by that suit's class. Four are benched. `cost` is the old flat bite, used when `hazardBite` is 0 and for benched cards. */
export const HAZARDS: Record<HazKey, HazardDef> = {
  barricade: { v: 7, kind: 'S', name: 'Barricade', sits: 'The monster behind it cannot be fought.', left: 'That monster hits you in full.', cost: 0 },
  portcullis: { v: 3, plain: true, kind: 'S', name: 'Portcullis', sits: 'No card carries over from this room.', left: 'Lose 2 health.', cost: 2 },
  cavein: { v: 5, kind: 'S', name: 'Cave-in', sits: 'One of your cards is buried and cannot act.', left: 'That card is wounded.', cost: 0 },
  chained: { kind: 'S', name: 'Chained Door', sits: 'Gold won in this room is locked behind it.', left: 'You get no gold here.', cost: 0 },
  gate: { v: 9, plain: true, kind: 'S', name: 'The Sealed Gate', sits: 'Needs a Fighter of 10 or more, or two Fighter cards.', left: 'Lose 5 health.', cost: 5, rare: true },
  tripwire: { v: 3, plain: true, kind: 'C', name: 'Tripwire', sits: 'Each fight costs you 1 health.', left: 'Lose 2 health.', cost: 2 },
  spikepit: { v: 7, plain: true, kind: 'C', name: 'Spike Pit', sits: 'The first card you play is wounded.', left: 'Lose 3 health.', cost: 3 },
  snare: { v: 5, kind: 'C', name: 'Snare', sits: 'Your lowest card is held and cannot act.', left: 'That card is spent.', cost: 0 },
  dartwall: { kind: 'C', name: 'Dart Wall', sits: 'It waits.', left: 'Lose 4 health.', cost: 4 },
  falsefloor: { v: 9, kind: 'C', name: 'The False Floor', sits: 'It waits.', left: 'No card carries over, and your best unused card is wounded.', cost: 0, rare: true },
  hex: { v: 3, kind: 'D', name: 'Hex', sits: 'Your cards count 2 less in a fight.', left: 'It follows you to the next room.', cost: 0, follows: true },
  darkness: { v: 7, kind: 'D', name: 'Darkness', sits: 'The monsters are face down.', left: 'It follows you to the next room.', cost: 0, follows: true },
  rune: { kind: 'D', name: 'Binding Rune', sits: 'Monsters count 1 more.', left: 'Lose 2 health.', cost: 2 },
  whispers: { v: 5, kind: 'D', name: 'Whispers', sits: 'Your highest card is held and cannot act.', left: 'That card is spent.', cost: 0 },
  seal: { v: 9, kind: 'D', name: 'The Black Seal', sits: 'Class abilities and item tricks are switched off.', left: 'It follows you to the next room.', cost: 0, rare: true, follows: true },
  rot: { v: 3, plain: true, kind: 'H', name: 'Rot', sits: 'You cannot heal.', left: 'Lose 2 health.', cost: 2 },
  fever: { v: 7, kind: 'H', name: 'Fever', sits: 'Lose 1 health when you leave the room.', left: 'It follows you until cured.', cost: 1, follows: true },
  blight: { v: 5, plain: true, kind: 'H', name: 'Blight', sits: 'Undead here rise at full strength.', left: 'Lose 2 health.', cost: 2 },
  weeping: { kind: 'H', name: 'Weeping Wound', sits: 'A card wounded here can never be restored.', left: 'Lose 3 health.', cost: 3 },
  wasting: { v: 9, kind: 'H', name: 'The Wasting', sits: 'Your full health is 2 lower.', left: 'It follows you until cured.', cost: 0, rare: true, follows: true },
};
export const WASTING_HP = 2;

/** An omen is one rule twist over a stretch of rooms, shown before it starts. */
export type OmenKey = 'fog' | 'lean' | 'damp' | 'moon' | 'toll' | 'crooked' | 'tithe' | 'restless';
export const OMENS: Record<OmenKey, { name: string; desc: string }> = {
  fog: { name: 'Grave Fog', desc: 'One more monster in each room enters face down.' },
  lean: { name: 'Lean Season', desc: 'Every heal is 2 less.' },
  damp: { name: 'Damp Stone', desc: 'Your items count 2 less.' },
  moon: { name: 'Blood Moon', desc: 'Monsters count 1 more.' },
  toll: { name: 'Toll Gate', desc: 'No card carries over to the next room.' },
  crooked: { name: 'Crooked Halls', desc: 'Each room holds one more hazard.' },
  tithe: { name: 'The Tithe', desc: 'You earn half the gold.' },
  restless: { name: 'Restless Dead', desc: 'Undead rise at full strength.' },
};
export interface OmenSpan { key: OmenKey; from: number; to: number }

/** Training is bought with gold between floors or delves and kept. */
export interface Training { S: number; C: number; D: number; H: number; vigor: number; footwork: number }
export const NO_TRAINING: Training = { S: 0, C: 0, D: 0, H: 0, vigor: 0, footwork: 0 };
export type TrainKey = keyof Training;
export const TRAINING: Record<TrainKey, { name: string; desc: string; max: number; cost: number[] }> = {
  S: { name: "Fighter's Sigil", desc: 'Your Fighter cards count 1 more.', max: 3, cost: [40, 60, 80] },
  C: { name: "Rogue's Sigil", desc: 'Your Rogue cards count 1 more.', max: 3, cost: [40, 60, 80] },
  D: { name: "Mage's Sigil", desc: 'Your Mage cards count 1 more.', max: 3, cost: [40, 60, 80] },
  H: { name: "Cleric's Sigil", desc: 'Your Cleric cards count 1 more, heals included.', max: 3, cost: [40, 60, 80] },
  vigor: { name: 'Vigor', desc: 'Start with 2 more health.', max: 3, cost: [40, 60, 80] },
  footwork: { name: 'Footwork', desc: 'Once a delve, slip out of a room and lose no health.', max: 1, cost: [120] },
};
export const VIGOR_HP = 2;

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
  floorRooms: number;      // rooms on a floor; an omen lasts one floor and training opens between floors
  hazardsByFloor: number[]; // hazards added to each room of a floor; a fraction is the chance of one more
  hazardMax: number;       // most hazards in one room, counting ones that followed you in
  cardsByFloor: number[];  // dungeon cards a room turns up on each floor; the ones that are not hazards are monsters
  hazardBite: number;      // 0: old flat costs. 1: a hazard with no other effect when left bites for its number. 2: every hazard does
  hazardRanks: number[][]; // the hazard ranks each floor can turn up
  floorRest: number;       // health restored on the stairs between floors
  tier: number;            // prestige tier: each one stacks a harder rule on the dungeon (see PRESTIGE)
  monsterBonus: number;    // every monster counts this much more
  goldPct: number;         // gold earned, as a percentage
  full: number;            // 1: the whole 52 against the whole 52. Every dungeon card is dealt once and your party is your whole deck
  spread: number;          // full deck: how far ranks drift between floors. 0 deals strict bands (2 to 4, 5 to 7, 8 to 10, Jack to King)
  bossBonus: number[];     // full deck: what the Ace that closes each floor counts on top of 14
  pairs: number;           // under test, off: two of your cards of one rank fight one monster together with their sum, whatever their class
  runs: number;            // under test, off: three in a row in one suit, played together, fight every monster in the room with their sum
  woundLimit: number;      // Nish: the party breaks when this many cards are wounded at once (0: no limit). A Cleric restoring one frees a place
  regroup: number;         // Nish: 1, a monster left standing hits you and then waits with the floor's Ace
  keepHand: number;        // Nish: 1, cards you do not play stay in your hand and you draw back up to alliesPerRoom
  goldDiv: number;         // gold is divided by this: the full deck has about three times the cards to beat, and training prices are unchanged
  aceLeads: number;        // 1: an Ace fights alone like a character and is not carried
  wieldMax: number;        // most items one character carries into a fight
  wield: number;           // Nish: an item only attacks in a character's hands. 0: off. 1: any character leads and carries one item. 2: only a character of the item's suit
}

export const DEFAULTS: Cfg = {
  health: 20, rooms: 16, monstersPerRoom: 4, alliesPerRoom: 6,
  partyPerClass: 5, partyPeopleMin: 2,
  packBonus: 1, beastBonus: 0, riseDivisor: 2, reshuffleCost: 0, mageCap: 99, healCap: 99,
  tiers: [3, 3], itemsLead: 0, carry: 1, itemsWound: 0,
  floorRooms: 4, hazardsByFloor: [0.34, 1, 1.3], hazardMax: 9, cardsByFloor: [4, 4, 4, 4], hazardBite: 1, hazardRanks: [[3], [3, 5], [5, 7, 9]], floorRest: 5, tier: 0, monsterBonus: 0, goldPct: 100,
  full: 1, spread: 0, bossBonus: [0, 2, 4, 6], wield: 1, wieldMax: 1, aceLeads: 1, goldDiv: 3, woundLimit: 5, regroup: 1, keepHand: 1, pairs: 0, runs: 0,
};

/** Prestige: winning at your highest tier opens the next. Each tier keeps every rule of the tiers below it and adds one. */
export interface PrestigeDef { name: string; adds: string; gold: number; set: Partial<Cfg> }
export const PRESTIGE: PrestigeDef[] = [
  { name: 'The Delve', adds: 'The dungeon as it is.', gold: 100, set: {} },
  { name: 'Prestige 1', adds: 'Every monster counts 1 more.', gold: 125, set: { monsterBonus: 1 } },
  { name: 'Prestige 2', adds: 'The Ace that closes each floor counts 3 more.', gold: 150, set: { bossBonus: [3, 5, 7, 9] } },
  { name: 'Prestige 3', adds: 'No rest on the stairs.', gold: 175, set: { floorRest: 0 } },
  { name: 'Prestige 4', adds: 'Every monster counts 2 more.', gold: 200, set: { monsterBonus: 2 } },
  { name: 'Prestige 5', adds: 'Every hazard also bites for its number, and each Ace counts 3 more again.', gold: 250, set: { hazardBite: 2, bossBonus: [6, 8, 10, 12] } },
];
/** The knobs a tier sets: its own and those of every tier below. */
export function prestigeCfg(tier: number): Partial<Cfg> {
  const t = Math.max(0, Math.min(PRESTIGE.length - 1, Math.floor(tier)));
  return PRESTIGE.slice(0, t + 1).reduce<Partial<Cfg>>((c, p) => ({ ...c, ...p.set }), { tier: t, goldPct: PRESTIGE[t].gold });
}
/** Each tier cleared for the first time leaves a mark: 1 more starting health, for good. */
export const MARK_HP = 1;

/** The earlier Delve's shape (nine rooms, a 20-card party, items fight alone), kept so its rules stay tested. */
export const CLASSIC: Partial<Cfg> = { full: 0, goldDiv: 1, woundLimit: 0, regroup: 0, keepHand: 0, wield: 0, itemsLead: 1, aceLeads: 0, alliesPerRoom: 5, rooms: 9, floorRooms: 3, monstersPerRoom: 3, hazardMax: 3, cardsByFloor: [3, 3, 4] };

export interface Pending { leadId: number; lead: Ally; gap: number }
export interface Stats { dmg: Record<Suit, number>; wounds: number; healed: number; reshuffles: number; clean: number; rose: number; leftover: number; dealt?: number; idle?: number; idleItems?: number; idleRooms?: number; shortRooms?: number; cantLead?: number; answered?: number; endured?: number; hazardDmg?: number; slipped?: number; followed?: number }

export interface Delve {
  seed: string; cfg: Cfg;
  hp: number; maxHp: number; room: number; gold: number;
  plan: HazKey[][];            // the hazards each room adds, fixed by the seed
  hazards: Hazard[];           // the hazards in this room
  trail: HazKey[];             // unanswered hazards that follow into the next room
  scarred: number[];           // wounded cards that can never be restored
  omens: OmenSpan[];
  training: Training; slips: number;
  deck: Ally[]; discard: Ally[]; wounded: Ally[];
  dungeon: Monster[][];
  allies: Ally[]; monsters: Monster[];
  waiting: Monster[];          // monsters left standing on this floor, regrouped with its Ace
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
export function omenAt(g: Delve, room = g.room): OmenSpan | null { return g.omens.find(o => room >= o.from && room <= o.to) ?? null; }
const under = (g: Delve, key: OmenKey) => omenAt(g)?.key === key;
export const floorOf = (g: Delve, room = g.room) => Math.ceil(room / g.cfg.floorRooms);
/** An unanswered hazard of this name in the room, or undefined. */
export const sits = (g: Delve, key: HazKey) => g.hazards.find(h => h.key === key && !h.done);
export const standing = (g: Delve) => g.hazards.filter(h => !h.done);
/** Health lost on leaving for the hazards still standing. */
/** Health a hazard takes if left standing. */
export function biteOf(g: Delve, key: HazKey): number {
  const d = HAZARDS[key];
  if (!d.v || !g.cfg.hazardBite) return d.cost;
  return d.plain || g.cfg.hazardBite >= 2 ? d.v : d.cost;
}
/** What the card says happens if you leave it, with the number filled in. */
export function leftText(g: Delve, key: HazKey): string {
  const d = HAZARDS[key], n = biteOf(g, key);
  if (/^Lose \d+ health\.$/.test(d.left)) return `Lose ${n} health.`;
  return n && n !== d.cost ? `Lose ${n} health. ${d.left}` : d.left;
}
export const hazardCost = (g: Delve) => standing(g).reduce((n, h) => n + biteOf(g, h.key), 0);
/** The monster a standing Barricade keeps you from. */
export const shielded = (g: Delve, m: Monster) => sits(g, 'barricade')?.shield === m.id;
/** The hazard holding this card down, if any. A held card cannot act or carry over. */
export const heldBy = (g: Delve, a: Ally) => standing(g).find(h => h.held === a.id);
export const canAct = (g: Delve, a: Ally) => !heldBy(g, a);
/** False while the Black Seal sits: cards only fight with their number and answer hazards. */
export const tricks = (g: Delve) => !sits(g, 'seal');
/** A card's number after training and omens: what it heals, burns or cuts for. */
export const worthOf = (g: Delve, a: Ally) => Math.max(0, a.v + g.training[a.suit] - (under(g, 'damp') && isItem(a) ? 2 : 0));
/** A card's number in a fight: a standing Hex takes 2 more off. */
export const powerOf = (g: Delve, a: Ally) => Math.max(0, worthOf(g, a) - (sits(g, 'hex') ? 2 : 0));
const healOf = (g: Delve, a: Ally) => Math.max(0, worthOf(g, a) - (under(g, 'lean') ? 2 : 0));
export const canHeal = (g: Delve) => !sits(g, 'rot') && tricks(g);
const gain = (g: Delve, n: number) => {
  const got = Math.round((under(g, 'tithe') ? Math.floor(n / 2) : n) * (g.cfg.goldPct ?? 100) / 100 / (g.cfg.goldDiv || 1)), door = sits(g, 'chained');
  if (door) door.pot = (door.pot ?? 0) + got; else g.gold += got;
};

/** What an Undead comes back as. Full strength under Blight or the Restless Dead. */
export const riseAt = (g: Delve, m: Monster) => (under(g, 'restless') || sits(g, 'blight') ? m.v : Math.floor(m.v / g.cfg.riseDivisor));

export function strength(g: Delve, m: Monster): number {
  let s = m.v - m.weak + (m.boss ?? 0) + (g.cfg.monsterBonus ?? 0) + (under(g, 'moon') ? 1 : 0) + (sits(g, 'rune') ? 1 : 0);
  if (m.suit === 'S') s += g.cfg.beastBonus;
  if (m.suit === 'D') s += g.cfg.packBonus * g.monsters.filter(o => o !== m && o.suit === 'D').length;
  return Math.max(0, s);
}

function buildParty(seed: string, cfg: Cfg): Ally[] {
  const r = mkRng(seed, 'delve-party');
  const out: Ally[] = [];
  (['S', 'C', 'D', 'H'] as Suit[]).forEach((suit, si) => {
    const all = Array.from({ length: 13 }, (_, i) => ({ id: si * 13 + i, suit, v: i + 2 }));
    if (cfg.full) { out.push(...all); return; }
    const people = shuffle(r, all.filter(isPerson)), items = shuffle(r, all.filter(isItem));
    const take = people.splice(0, Math.min(cfg.partyPeopleMin, cfg.partyPerClass));
    const rest = shuffle(r, [...people, ...items]);
    out.push(...take, ...rest.slice(0, cfg.partyPerClass - take.length));
  });
  return out;
}

function buildDungeon(seed: string, cfg: Cfg, hazards: number[]): Monster[][] {
  const r = mkRng(seed, 'delve-dungeon');
  const all: Monster[] = [];
  (['S', 'C', 'D', 'H'] as Suit[]).forEach((suit, si) => {
    // The odd ranks 3 to 9 are the suit's hazards, so the monsters are 2, 4, 6, 8 and 10 to Ace.
    for (const v of [2, 4, 6, 8, 10, 11, 12, 13, 14]) all.push({ id: 100 + si * 13 + v - 2, suit, v, hidden: suit === 'C', risen: false, weak: 0 });
  });
  // Each floor has its own count of monsters a room. The delve's monsters are sorted so every floor draws stronger ones than the last.
  const per = Array.from({ length: cfg.rooms }, (_, i) => Math.max(1, (cfg.cardsByFloor[Math.min(Math.floor(i / cfg.floorRooms), cfg.cardsByFloor.length - 1)] ?? cfg.monstersPerRoom) - (hazards[i] ?? 0)));
  const n = per.reduce((a, b) => a + b, 0);
  const picked = shuffle(r, all).slice(0, n).sort((a, b) => a.v - b.v);
  const out: Monster[][] = [];
  let at = 0;
  for (let f = 0; f * cfg.floorRooms < cfg.rooms; f++) {
    const rooms = per.slice(f * cfg.floorRooms, (f + 1) * cfg.floorRooms), size = rooms.reduce((a, b) => a + b, 0);
    const floor = shuffle(r, picked.slice(at, at + size));
    at += size;
    let k = 0;
    for (const c of rooms) { out.push(floor.slice(k, k + c)); k += c; }
  }
  return out;
}

/** The whole dungeon deck, dealt once. Four floors of 13: three rooms of four cards, then the floor's Ace alone.
 *  Low ranks come first. Every room holds at least one monster. */
function buildFull(seed: string, cfg: Cfg): { dungeon: Monster[][]; plan: HazKey[][] } {
  const r = mkRng(seed, 'delve-full');
  type Card = { suit: Suit; v: number; haz?: HazKey; key: number };
  const hazAt = (suit: Suit, v: number) => (Object.keys(HAZARDS) as HazKey[]).find(k => HAZARDS[k].kind === suit && HAZARDS[k].v === v);
  const suits: Suit[] = ['S', 'C', 'D', 'H'];
  const cards: Card[] = [];
  for (const suit of suits) for (let v = 2; v <= 13; v++) cards.push({ suit, v, haz: hazAt(suit, v), key: v + next(r) * (cfg.spread + 0.5) });
  cards.sort((a, b) => a.key - b.key);
  const aces = shuffle(r, suits);
  const mk = (c: { suit: Suit; v: number }, boss?: number): Monster => ({ id: 100 + suits.indexOf(c.suit) * 13 + c.v - 2, suit: c.suit, v: c.v, hidden: c.suit === 'C' && boss === undefined, risen: false, weak: 0, ...(boss ? { boss } : {}) });
  const dungeon: Monster[][] = [], plan: HazKey[][] = [];
  const per = cfg.floorRooms - 1, size = Math.floor(cards.length / 4 / per);
  for (let f = 0; f < 4; f++) {
    let floor = cards.slice(f * 12, f * 12 + 12);
    const ok = (rooms: Card[][]) => rooms.every(x => x.some(c => !c.haz));
    let rooms: Card[][] = [];
    for (let t = 0; t < 60; t++) {
      floor = shuffle(r, floor);
      rooms = Array.from({ length: per }, (_, i) => floor.slice(i * size, (i + 1) * size));
      if (ok(rooms)) break;
    }
    for (const room of rooms) { dungeon.push(room.filter(c => !c.haz).map(c => mk(c))); plan.push(room.filter(c => c.haz).map(c => c.haz!)); }
    dungeon.push([mk({ suit: aces[f], v: 14 }, cfg.bossBonus[f] ?? 0)]); plan.push([]);
  }
  return { dungeon, plan };
}

/** One omen a floor. */
function buildOmens(seed: string, cfg: Cfg): OmenSpan[] {
  const keys = shuffle(mkRng(seed, 'delve-omens'), (Object.keys(OMENS) as OmenKey[]).filter(k => !(cfg.full && k === 'crooked'))); // every hazard is already dealt, so no room can hold one more
  const floors = Math.ceil(cfg.rooms / cfg.floorRooms);
  return Array.from({ length: floors }, (_, i) => ({ key: keys[i % keys.length], from: i * cfg.floorRooms + 1, to: Math.min(cfg.rooms, (i + 1) * cfg.floorRooms) }));
}

/** Which hazards each room adds. Drawn from the 16 hazard cards of the dungeon deck without repeats; each floor turns up its own ranks, and a room never gets two of one suit. */
function buildPlan(seed: string, cfg: Cfg, omens: OmenSpan[]): { plan: HazKey[][]; base: number[] } {
  const r = mkRng(seed, 'delve-hazards');
  const deck = shuffle(r, (Object.keys(HAZARDS) as HazKey[]).filter(k => HAZARDS[k].v));
  const base: number[] = [];
  const plan = Array.from({ length: cfg.rooms }, (_, i) => {
    const floor = Math.floor(i / cfg.floorRooms);
    const want = cfg.hazardsByFloor[Math.min(floor, cfg.hazardsByFloor.length - 1)] ?? 0;
    const roll = next(r);
    let n = Math.floor(want) + (roll < want - Math.floor(want) ? 1 : 0);
    base.push(n); // the omen's extra hazard is on top of the room's cards, so it does not take a monster's place
    if (omens.find(o => i + 1 >= o.from && i + 1 <= o.to)?.key === 'crooked') n++;
    const out: HazKey[] = [];
    while (out.length < Math.min(n, cfg.hazardMax)) {
      const ok = cfg.hazardRanks[Math.min(floor, cfg.hazardRanks.length - 1)] ?? [];
      const at = deck.findIndex(k => ok.includes(HAZARDS[k].v!) && !out.some(o => HAZARDS[o].kind === HAZARDS[k].kind));
      if (at < 0) break;
      out.push(deck.splice(at, 1)[0]);
    }
    return out;
  });
  return { plan, base };
}

export function newDelve(seed: string, cfg: Partial<Cfg> = {}, training: Training = NO_TRAINING): Delve {
  const c = { ...DEFAULTS, ...prestigeCfg(cfg.tier ?? 0), ...cfg };
  const maxHp = c.health + VIGOR_HP * training.vigor;
  const omens = buildOmens(seed, c);
  const whole = c.full ? buildFull(seed, c) : null;
  const hz = whole ? { plan: whole.plan, base: [] } : buildPlan(seed, c, omens);
  const g: Delve = {
    seed, cfg: c, hp: maxHp, maxHp, room: 0, gold: 0,
    plan: hz.plan, hazards: [], trail: [], scarred: [], omens, training: { ...training }, slips: training.footwork,
    deck: shuffle(mkRng(seed, 'delve-deck'), buildParty(seed, c)), discard: [], wounded: [],
    dungeon: whole ? whole.dungeon : buildDungeon(seed, c, hz.base), allies: [], monsters: [], waiting: [], flipped: [], pending: null,
    over: null, cause: '', log: [], shuffles: 0,
    stats: { dmg: { S: 0, C: 0, D: 0, H: 0 }, wounds: 0, healed: 0, reshuffles: 0, clean: 0, rose: 0, leftover: 0 },
  };
  deal(g, []);
  return g;
}

function hurt(g: Delve, n: number, by: Monster | null, why: string) {
  if (n <= 0) return;
  g.hp = Math.max(0, g.hp - n);
  if (by) g.stats.dmg[by.suit] += n; else g.stats.hazardDmg = (g.stats.hazardDmg ?? 0) + n;
  if (g.hp <= 0 && !g.over) { g.over = 'dead'; g.cause = why; }
}

function deal(g: Delve, carry: Ally[]) {
  g.room++;
  if (g.room > 1 && (g.room - 1) % g.cfg.floorRooms === 0 && g.cfg.floorRest) { const n = Math.min(g.cfg.floorRest, g.maxHp - g.hp); g.hp += n; if (n) g.log.push(`You rest on the stairs and heal ${n}.`); }
  g.monsters = g.dungeon[g.room - 1].map(m => ({ ...m }));
  // Everything left standing on this floor is waiting with its Ace.
  if (g.cfg.regroup && g.room % g.cfg.floorRooms === 0 && g.waiting?.length) { g.monsters.push(...g.waiting); g.log.push(`${g.waiting.length === 1 ? 'One monster you left behind stands' : `${g.waiting.length} monsters you left behind stand`} with the Ace.`); g.waiting = []; }
  // Hazards that followed you in come first, then the room's own, up to the most a room holds.
  const came = g.trail.map(key => ({ key, done: false, came: true } as Hazard));
  const fresh = (g.plan[g.room - 1] ?? []).filter(k => !g.trail.includes(k)).map(key => ({ key, done: false } as Hazard));
  g.hazards = [...came, ...fresh].slice(0, Math.max(g.cfg.hazardMax, came.length));
  g.trail = [];
  const wall = sits(g, 'barricade');
  if (wall && g.monsters.length) wall.shield = g.monsters[0].id;
  if (sits(g, 'wasting') && !sits(g, 'wasting')!.came) { g.maxHp -= WASTING_HP; g.hp = Math.min(g.hp, g.maxHp); }
  if (under(g, 'fog')) { const m = g.monsters.find(x => !x.hidden && x.id !== wall?.shield); if (m) { m.hidden = true; m.fog = true; } }
  if (sits(g, 'darkness')) g.monsters.forEach(m => { if (!m.hidden) { m.hidden = true; m.fog = true; } });
  const o = g.omens.find(x => x.from === g.room);
  if (o) g.log.push(`${OMENS[o.key].name} begins. ${OMENS[o.key].desc}`);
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
  // Hazards that hold a card pick it now. The card is never one that could answer that hazard.
  const r = mkRng(g.seed, 'delve-hold', g.room);
  for (const h of g.hazards) {
    const free = g.allies.filter(a => a.suit !== HAZARDS[h.key].kind && !g.hazards.some(o => o.held === a.id));
    if (!free.length) continue;
    if (h.key === 'cavein') h.held = free[Math.floor(next(r) * free.length)].id;
    if (h.key === 'snare') h.held = free.reduce((b, a) => (a.v < b.v ? a : b)).id;
    if (h.key === 'whispers') h.held = free.reduce((b, a) => (a.v > b.v ? a : b)).id;
  }
  // How the deal looks before any play: cards that cannot lead a fight, and rooms with fewer leaders than monsters.
  const leaders = g.allies.filter(a => canLead(a, g.cfg)).length;
  g.stats.cantLead = (g.stats.cantLead ?? 0) + g.allies.length - leaders;
  if (leaders < g.monsters.length) g.stats.shortRooms = (g.stats.shortRooms ?? 0) + 1;
}

const ally = (g: Delve, id: number) => g.allies.find(a => a.id === id);
const mon = (g: Delve, id: number) => g.monsters.find(m => m.id === id);
function wound(g: Delve, a: Ally, why: string) {
  g.wounded.push(a); g.stats.wounds++;
  if (sits(g, 'weeping')) g.scarred.push(a.id);
  g.log.push(why);
  if (g.cfg.woundLimit && g.wounded.length >= g.cfg.woundLimit && !g.over) { g.over = 'dead'; g.cause = `The party broke in room ${g.room}: ${g.cfg.woundLimit} cards wounded.`; g.pending = null; }
}
/** A played card goes to the spent pile, unless a Spike Pit is waiting for the first card played. */
function retire(g: Delve, a: Ally) {
  const pit = sits(g, 'spikepit');
  if (pit && !pit.sprung) { pit.sprung = true; wound(g, a, `${cap(naming.ally(a))} fell in the Spike Pit and is wounded.`); } else g.discard.push(a);
}
const spend = (g: Delve, a: Ally) => { g.allies = g.allies.filter(x => x !== a); retire(g, a); };
const open = (g: Delve) => !g.over && !g.pending;

/** The monsters a lead would fight if sent at `m`: a Mage sent at Vermin fights all of them. */
export function targetsOf(g: Delve, lead: Ally, m: Monster): Monster[] {
  if (tricks(g) && lead.suit === 'D' && m.suit === 'D' && !m.fog) return [m, ...g.monsters.filter(o => o !== m && o.suit === 'D' && !(o.hidden && o.fog) && !shielded(g, o))].slice(0, g.cfg.mageCap);
  return [m];
}

export const canLead = (a: Ally, cfg?: Cfg) => isPerson(a) || !!cfg?.itemsLead || (!!cfg?.aceLeads && a.v === 14);
/** A pair or a run among the cards sent into a fight, if those rules are on. Any class and any item can be part of one. */
export function comboOf(g: Delve, lead: Ally, joins: Ally[]): 'pair' | 'run' | null {
  if (g.cfg.pairs && joins.length === 1 && joins[0].v === lead.v) return 'pair';
  if (g.cfg.runs && joins.length === 2) {
    const c = [lead, ...joins].sort((a, b) => a.v - b.v);
    if (c.every(x => x.suit === lead.suit) && c[1].v === c[0].v + 1 && c[2].v === c[1].v + 1) return 'run';
  }
  return null;
}
/** Whether tapping `a` could build toward a pair or a run with the cards already picked. */
export function comboWith(g: Delve, a: Ally, lead: Ally, joins: Ally[]): boolean {
  if (!canAct(g, a)) return false;
  if (g.cfg.pairs && !joins.length && a.v === lead.v) return true;
  if (g.cfg.runs && joins.length < 2 && a.suit === lead.suit && joins.every(j => j.suit === lead.suit)) {
    const vs = [lead, ...joins, a].map(x => x.v).sort((x, y) => x - y);
    return new Set(vs).size === vs.length && vs[vs.length - 1] - vs[0] <= 2;
  }
  return false;
}

/** Whether a card can add its number to a fight led by `lead`. A Fighter joins any fight. With `wield`, an item joins a fight led by a character, one item a fight. */
export function canJoin(a: Ally, g?: Delve, lead?: Ally): boolean {
  if (g && !canAct(g, a)) return false;
  if (g?.cfg.wield && isItem(a) && !canLead(a, g.cfg)) return !lead || (isPerson(lead) && (g.cfg.wield === 1 || lead.suit === a.suit));
  return a.suit === 'S' && (!g || tricks(g));
}
const joinsOk = (g: Delve, lead: Ally, joins: (Ally | undefined)[]) => joins.every(a => a && a !== lead && canJoin(a, g, lead)) && (!g.cfg.wield || joins.filter(a => isItem(a!)).length <= g.cfg.wieldMax);

export interface Preview { power: number; targets: { m: Monster; str: number | null; gap: number | null; rises: boolean }[]; gap: number | null }
/** What a fight would do. Strength and gap are null for a face-down Bandit: the player commits blind. */
export function preview(g: Delve, leadId: number, monsterId: number, joinIds: number[]): Preview | null {
  const lead = ally(g, leadId), m = mon(g, monsterId);
  if (!lead || !m || !canAct(g, lead) || shielded(g, m)) return null;
  const all = [...new Set(joinIds)].map(id => ally(g, id)).filter((a): a is Ally => !!a && a !== lead && canAct(g, a));
  const combo = comboOf(g, lead, all);
  if (!combo && !canLead(lead, g.cfg)) return null;
  const joins = combo ? all : all.filter(a => canJoin(a, g, lead));
  if (!combo && !joinsOk(g, lead, joins)) return null;
  const power = powerOf(g, lead) + joins.reduce((n, a) => n + powerOf(g, a), 0);
  const targets = (combo === 'run' ? [m, ...g.monsters.filter(o => o !== m && !shielded(g, o))] : targetsOf(g, lead, m)).map(t => {
    const str = t.hidden ? null : strength(g, t);
    return { m: t, str, gap: str === null ? null : Math.max(0, str - power), rises: t.suit === 'H' && !t.risen && !(lead.suit === 'H' && tricks(g)) };
  });
  return { power, targets, gap: targets.some(t => t.gap === null) ? null : targets.reduce((n, t) => n + t.gap!, 0) };
}

/** Send a lead (a person) at a monster, with any Fighter cards joining. Falling short leaves a pending trade. */
export function fight(g: Delve, leadId: number, monsterId: number, joinIds: number[] = []): boolean {
  if (!open(g)) return false;
  const lead = ally(g, leadId), m = mon(g, monsterId);
  if (!lead || !m || !canAct(g, lead) || shielded(g, m)) return false;
  const joins = [...new Set(joinIds)].map(id => ally(g, id));
  const combo = joins.every(a => a && a !== lead && canAct(g, a)) ? comboOf(g, lead, joins as Ally[]) : null;
  if (!combo && (!canLead(lead, g.cfg) || !joinsOk(g, lead, joins))) return false;
  const power = powerOf(g, lead) + joins.reduce((n, a) => n + powerOf(g, a!), 0);
  const targets = combo === 'run' ? [m, ...g.monsters.filter(o => o !== m && !shielded(g, o))] : targetsOf(g, lead, m);
  const strs = targets.map(t => strength(g, t)); // taken together, before any of them falls
  let gap = 0;
  const risen: Monster[] = [];
  targets.forEach((t, i) => {
    const short = Math.max(0, strs[i] - power);
    gap += short;
    if (!short) { gain(g, t.v); g.stats.clean++; }
    g.monsters = g.monsters.filter(o => o !== t);
    if (t.suit === 'H' && !t.risen && !(lead.suit === 'H' && tricks(g))) {
      const v = riseAt(g, t);
      if (v >= 1) risen.push({ ...t, v, risen: true, weak: 0, hidden: false, fog: false, boss: 0 });
    }
  });
  g.monsters.push(...risen);
  g.stats.rose += risen.length;
  joins.forEach(a => spend(g, a!));
  const names = combo === 'run' ? `${targets.length === 1 ? naming.mon(m) : `all ${targets.length} monsters`} with a run` : targets.length > 1 ? `${targets.length} Vermin` : naming.mon(m);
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
  if (risen.length) g.log.push(`The Undead ${risen.length > 1 ? 'rise' : 'rises'} again${under(g, 'restless') || sits(g, 'blight') ? ' at full strength' : ' at half strength'}.`);
  // A set Trap bites on every fight.
  if (sits(g, 'tripwire')) { hurt(g, 1, null, `Killed in room ${g.room} by the Tripwire.`); g.log.push('The Tripwire cost you 1 health.'); if (g.over) g.pending = null; }
  return true;
}

/** Wounded places still free before the party breaks. */
export const woundRoom = (g: Delve) => (g.cfg.woundLimit ? g.cfg.woundLimit - g.wounded.length : 99);
/** Whether the pending ally may take the blow. An item cannot, and nobody takes the blow that would break the party. */
export const canWound = (g: Delve) => !!g.pending && (isPerson(g.pending.lead) || !!g.cfg.itemsWound) && woundRoom(g) > 1;

/** The trade Nish decided: take the gap as damage, or the ally takes the blow and is wounded for the delve. */
export function settle(g: Delve, take: 'damage' | 'wound'): boolean {
  const p = g.pending as (Pending & { by: Monster }) | null;
  if (!p || g.over) return false;
  if (take === 'wound' && !canWound(g)) return false;
  g.pending = null;
  if (take === 'wound') {
    wound(g, p.lead, `${cap(naming.ally(p.lead))} took the blow and is wounded.`);
  } else {
    retire(g, p.lead);
    hurt(g, p.gap, p.by, `Killed in room ${g.room}, ${p.gap} short against ${naming.mon(p.by)}.`);
    g.log.push(`You took ${p.gap} damage.`);
  }
  return true;
}

/** Whether these cards can answer this hazard. Any card of its class does; the Sealed Gate wants a Fighter of 10 or two Fighters. */
export function answers(g: Delve, h: Hazard, cards: Ally[]): boolean {
  if (h.done || !cards.length || cards.some(a => a.suit !== HAZARDS[h.key].kind || !canAct(g, a))) return false;
  if (h.key === 'gate') return (cards.length === 1 && worthOf(g, cards[0]) >= 10) || cards.length === 2;
  return cards.length === 1;
}

/** Answer a hazard by spending a card of its class. It is stamped, not slain. */
export function answer(g: Delve, key: HazKey, allyId: number, withId?: number): boolean {
  if (!open(g)) return false;
  const h = sits(g, key);
  const cards = [allyId, withId].filter((x): x is number => x !== undefined).map(id => ally(g, id));
  if (!h || cards.some(a => !a) || new Set(cards).size !== cards.length || !answers(g, h, cards as Ally[])) return false;
  const d = HAZARDS[key];
  h.done = true;
  if (key === 'chained') { g.gold += h.pot ?? 0; h.pot = 0; }
  if (key === 'wasting') g.maxHp += WASTING_HP;
  if (key === 'darkness') g.monsters.forEach(m => { if (m.fog) { m.hidden = false; m.fog = false; } });
  gain(g, d.v ?? 4);
  g.stats.answered = (g.stats.answered ?? 0) + 1;
  g.log.push(`${cap(naming.ally(cards[0]!))} answered ${d.name.startsWith('The ') ? d.name : `the ${d.name}`}. ${FAMILY[d.kind].stamp}.`);
  (cards as Ally[]).forEach(a => spend(g, a));
  return true;
}

/** A Rogue (a person) turns one face-down Bandit up, once a room, and can still fight. */
export function flip(g: Delve, rogueId: number, monsterId: number): boolean {
  if (!open(g)) return false;
  const a = ally(g, rogueId), m = mon(g, monsterId);
  if (!a || !m || a.suit !== 'C' || !isPerson(a) || !m.hidden || g.flipped.includes(a.id) || !tricks(g) || !canAct(g, a)) return false;
  m.hidden = false;
  g.flipped.push(a.id);
  g.log.push(`${cap(naming.ally(a))} turned up ${naming.mon(m)}.`);
  return true;
}

const fell = (g: Delve, m: Monster) => { g.monsters = g.monsters.filter(o => o !== m); gain(g, m.v); g.stats.clean++; };

/** Use an item for its class trick. Fighter items have no use of their own: they join fights. */
export function useItem(g: Delve, itemId: number, monsterId?: number): boolean {
  if (!open(g)) return false;
  const a = ally(g, itemId);
  if (!a || !isItem(a) || !tricks(g) || !canAct(g, a)) return false;
  const w = worthOf(g, a);
  if (a.suit === 'H') {
    if (!canHeal(g)) return false;
    const n = Math.min(healOf(g, a), g.maxHp - g.hp);
    g.hp += n; g.stats.healed += n;
    g.log.push(`${cap(naming.ally(a))} healed you for ${n}.`);
  } else if (a.suit === 'D') {
    const vermin = g.monsters.filter(m => m.suit === 'D' && !(m.hidden && m.fog));
    if (!vermin.length) return false;
    vermin.forEach(m => { m.weak += w; });
    vermin.filter(m => m.v - m.weak <= 0).forEach(m => fell(g, m));
    g.log.push(`${cap(naming.ally(a))} burned every Vermin for ${w}.`);
  } else if (a.suit === 'C') {
    const m = monsterId === undefined ? undefined : mon(g, monsterId);
    if (!m || (m.suit !== 'C' && !m.hidden)) return false;
    m.hidden = false; m.weak += w;
    if (m.v - m.weak <= 0) fell(g, m);
    g.log.push(`${cap(naming.ally(a))} turned up ${naming.mon(m)} and cut it down by ${w}.`);
  } else return false;
  spend(g, a);
  return true;
}

/** A Cleric (a person) heals you for its value or restores the strongest wounded ally, in place of fighting. */
export function tend(g: Delve, clericId: number, what: 'heal' | 'restore'): boolean {
  if (!open(g)) return false;
  const a = ally(g, clericId);
  if (!a || a.suit !== 'H' || !isPerson(a) || !tricks(g) || !canAct(g, a)) return false;
  if (what === 'heal') {
    if (!canHeal(g)) return false;
    const n = Math.min(healOf(g, a), g.cfg.healCap, g.maxHp - g.hp);
    g.hp += n; g.stats.healed += n;
    g.log.push(`${cap(naming.ally(a))} healed you for ${n}.`);
  } else {
    const w = restorable(g);
    if (!w) return false;
    g.wounded = g.wounded.filter(x => x !== w);
    g.discard.push(w);
    g.log.push(`${cap(naming.ally(a))} restored ${naming.ally(w)}.`);
  }
  spend(g, a);
  return true;
}

/** The strongest wounded card a Cleric could bring back. */
export const restorable = (g: Delve): Ally | null => g.wounded.filter(x => !g.scarred.includes(x.id)).reduce<Ally | null>((b, x) => (!b || x.v > b.v ? x : b), null);

/** Damage waiting if you left now: every monster still standing hits in full, and unanswered hazards bite. */
export const leftover = (g: Delve) => g.monsters.reduce((n, m) => n + strength(g, m), 0) + hazardCost(g);
/** What a heal from this card would restore right now. */
export const healFor = (g: Delve, a: Ally) => (canHeal(g) ? Math.min(healOf(g, a), g.maxHp - g.hp) : 0);

/** What leaving now does besides health: cards wounded or lost by standing hazards, and hazards that follow. Reads nothing hidden. */
export function exitToll(g: Delve): { wounded: Ally[]; follows: HazKey[]; goldLost: number } {
  const wounded: Ally[] = [];
  const pick = (id?: number) => g.allies.find(a => a.id === id);
  const buried = pick(sits(g, 'cavein')?.held);
  if (buried) wounded.push(buried);
  if (sits(g, 'falsefloor')) {
    const best = g.allies.filter(a => a !== buried).reduce<Ally | null>((b, a) => (!b || a.v > b.v ? a : b), null);
    if (best) wounded.push(best);
  }
  return { wounded, follows: standing(g).filter(h => HAZARDS[h.key].follows).map(h => h.key), goldLost: sits(g, 'chained')?.pot ?? 0 };
}

/** Leave the room. Standing monsters hit in full, hazards left behind take their due, one unused ally comes along, the rest are spent. */
export function leave(g: Delve, carryId: number | number[] | null = null, slip = false): boolean {
  if (!open(g)) return false;
  if (slip && g.slips < 1) return false;
  if (slip) { g.slips--; g.stats.slipped = (g.stats.slipped ?? 0) + 1; g.log.push('You slipped away untouched.'); }
  const strs = g.monsters.map(m => (slip ? 0 : strength(g, m)));
  g.stats.endured = (g.stats.endured ?? 0) + standing(g).length;
  if (!slip) for (const h of standing(g)) {
    const d = HAZARDS[h.key];
    const n = biteOf(g, h.key);
    if (n) { g.log.push(`${d.name} cost you ${n} health as you left.`); hurt(g, n, null, `Killed in room ${g.room} by ${d.name.startsWith('The ') ? d.name : `the ${d.name}`}, left standing.`); }
  }
  g.monsters.forEach((m, i) => {
    if (!slip) m.hidden = false;
    if (strs[i] > 0) { g.stats.leftover += strs[i]; g.log.push(`${cap(naming.mon(m))} hit you for ${strs[i]} as you left.`); }
    hurt(g, strs[i], m, `Killed in room ${g.room} by ${naming.mon(m)}, left standing.`);
  });
  if (g.over) return true;
  // Whatever still stands goes to wait with this floor's Ace, face up and as it is now. From the Ace's own room there is nowhere to go.
  if (g.cfg.regroup && g.room % g.cfg.floorRooms !== 0) g.waiting = [...(g.waiting ?? []), ...g.monsters.map(m => ({ ...m, hidden: false, fog: false }))];
  g.monsters = [];
  const room = carryRoom(g);
  const toll = exitToll(g);
  const heldIds = standing(g).map(h => h.held);
  for (const a of toll.wounded) { g.allies = g.allies.filter(x => x !== a); wound(g, a, `${cap(naming.ally(a))} was left behind and is wounded.`); }
  g.trail = toll.follows;
  g.stats.followed = (g.stats.followed ?? 0) + toll.follows.length;
  // With a kept hand every free card stays unless a list says which to keep.
  const ids = (carryId === null ? (g.cfg.keepHand && room ? g.allies.map(a => a.id) : []) : Array.isArray(carryId) ? carryId : [carryId]).slice(0, room);
  const carry = ids.map(id => ally(g, id)).filter((a): a is Ally => !!a && !heldIds.includes(a.id));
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

/** Set a card from your hand aside: it joins your spent cards and comes back when the deck turns over. Only with a kept hand, where it makes room to draw. */
export function setAside(g: Delve, id: number): boolean {
  if (!open(g) || !g.cfg.keepHand) return false;
  const a = ally(g, id);
  if (!a || !canAct(g, a)) return false;
  g.allies = g.allies.filter(x => x !== a);
  g.discard.push(a);
  g.log.push(`${cap(naming.ally(a))} was set aside.`);
  return true;
}

/** Training bought in the middle of a delve starts at once. */
export function train(g: Delve, key: TrainKey): boolean {
  if (g.training[key] >= TRAINING[key].max) return false;
  g.training[key]++;
  if (key === 'vigor') { g.maxHp += VIGOR_HP; g.hp += VIGOR_HP; }
  if (key === 'footwork') g.slips++;
  return true;
}

/** How many unused cards may come along from this room. */
export const carryRoom = (g: Delve) => (omenAt(g)?.key === 'toll' || sits(g, 'portcullis') || sits(g, 'falsefloor') ? 0 : g.cfg.keepHand ? 99 : g.cfg.carry);

export type { Rng };

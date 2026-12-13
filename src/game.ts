// Pure game rules. No DOM here: functions mutate a Game and return events the UI animates.
import {
  BOSSES, BossKey, CURIO_DEPTH, HAZARDS, HAZARD_START, HazardKey, OMENS, OmenKey, TAXMAN, TOLL, UPGRADES, UpKey, hazardLore, DEPTHS, HALLOW_WARD, LEGENDARY_ODDS, MAX_RELICS, HOARDER_CAP, Mark, RELICS, RelicKey, START_GOLD, START_HP, SYM, Suit, StandardSuit, JOKER_EFFECTS,
  floorTarget, rankName, FLOORS,
} from './data';
import { Rng, int, mkRng, next, pickN, shuffle } from './rng';

export interface Card { id: number; suit: Suit; v: number; gild?: boolean; serr?: boolean; mark?: Mark; risen?: boolean; hz?: HazardKey }
export interface Slot { c: Card; hidden: boolean }
export interface Weapon { card: Card; last: number | null; chain: number; kills: number; trail: number[]; keenUsed?: boolean }
export interface Ally { card: Card; power: number; uses?: number }
export interface Floor {
  boss: BossKey | null; target: number; glory: number;
  draw: Card[]; room: Slot[]; risenQueue: Card[];
  ally?: Ally | null; ward?: number;
  weapon: Weapon | null; kills: number; bonusFury: number;
  potionUsed: boolean; resolved: number; fleesLeft: number; fledLast: boolean; roomNo: number;
  cleared: boolean; bonusRooms: number; rng: Rng;
  /** Per-floor relic and mark bookkeeping. Optional so older saves load. */
  echoed?: number[]; midasDone?: boolean; nailUsed?: boolean;
  /** The rule twist on a Hall or Vault. */
  omen?: OmenKey | null;
}
export type GoodKey = 'tonic' | 'sigil' | 'purge' | 'gild' | 'hone' | 'hallow' | 'armory' | 'apoth' | 'bounty';
export interface Good { k: GoodKey; name: string; desc: string; cost: number; suit?: StandardSuit; sold: boolean }
export interface Shop { relics: { k: RelicKey; sold: boolean; curio?: boolean }[]; goods: Good[]; reroll: number; rng: Rng; ups?: { k: UpKey; sold: boolean }[] }
export interface Summary { lines: [string, number][]; total: number; glory: number; target: number }
export type Screen = 'starter' | 'play' | 'cleared' | 'shop' | 'dead' | 'victory';
export interface Game {
  version: 1; rulesVersion?: 2 | 3 | 4; seed: string; daily: boolean; screen: Screen;
  depth: number; fi: number; gold: number; hp: number; maxHp: number;
  relics: RelicKey[]; sigils: Record<StandardSuit, number>; deck: Card[]; bosses: BossKey[];
  totalGlory: number; f: Floor; shop: Shop | null; summary: Summary | null;
  log: string[]; cause: string; uid: number; bossSeen: boolean;
  /** Depth on which the Lich's Phylactery last saved you. */
  phylUsed?: number;
  /** Levels bought of the non-sigil upgrades. */
  ups?: Partial<Record<UpKey, number>>;
}

export type Ev =
  | { t: 'kill'; id: number; weapon: boolean; ally?: boolean; dmg: number; glory: number; dbl: boolean }
  | { t: 'mark'; id: number; mark: Mark }
  | { t: 'relic'; k: RelicKey }
  | { t: 'echo'; id: number }
  | { t: 'heal'; id: number; n: number }
  | { t: 'gold'; n: number }
  | { t: 'fury'; id: number; n: number }
  | { t: 'equip'; id: number }
  | { t: 'ally'; id: number; power: number }
  | { t: 'ward'; id: number; n: number }
  | { t: 'wild'; id: number; name: string; text: string; good: boolean }
  | { t: 'break' }
  | { t: 'rise'; card: Card }
  | { t: 'flee' }
  | { t: 'target' }
  | { t: 'dead' }
  | { t: 'blind'; id: number }
  | { t: 'hazard'; id: number; kind: HazardKey; answered: boolean; dmg: number; glory: number }
  | { t: 'leave' };

export const isMon = (c: Card) => c.suit === 'S' || c.suit === 'C';
export const isCourt = (c: Card) => (c.suit === 'D' || c.suit === 'H') && c.v >= 11 && c.v <= 13;
export const isJoker = (c: Card) => c.suit === 'J';
export const isHazard = (c: Card): c is Card & { hz: HazardKey } => c.suit === 'X' && !!c.hz;
export const isWeapon = (c: Card) => c.suit === 'D' && c.v <= 10;
export const isPotion = (c: Card) => c.suit === 'H' && c.v <= 10;
export const has = (G: Game, k: RelicKey) => G.relics.includes(k);
/** The one mark a card carries, if any. */
export const markOf = (c: Card): Mark | null => (c.gild ? 'gild' : c.serr ? 'hone' : c.mark ?? null);
export const gildPay = (G: Game) => (has(G, 'die') ? 5 : 3);
/** Crown of Thorns: healing stops at half of max HP. */
export const hpCap = (G: Game) => (has(G, 'thorns') ? Math.ceil(G.maxHp / 2) : G.maxHp);
/** How much HP a heal can still restore. */
export const healRoom = (G: Game) => Math.max(0, hpCap(G) - G.hp);
function heal(G: Game, n: number) { const h = Math.min(Math.max(0, n), healRoom(G)); G.hp += h; return h; }
/** Mark the deck card and every copy of it on the current floor, so the mark survives save and load. */
function setMark(G: Game, id: number, mark: Mark) {
  const f = G.f as Floor | null;
  const copies = [...G.deck, ...(f ? [...f.draw, ...f.room.map(s => s.c), ...(f.weapon ? [f.weapon.card] : []), ...(f.ally ? [f.ally.card] : [])] : [])];
  for (const c of copies) if (c.id === id) { if (mark === 'gild') c.gild = true; else if (mark === 'hone') c.serr = true; else c.mark = mark; }
}
const BOSS_KEYS = Object.keys(BOSSES) as BossKey[];
const RELIC_KEYS = Object.keys(RELICS) as RelicKey[];
const COMMONS = RELIC_KEYS.filter(k => RELICS[k].tier === 'common');
const STARTERS: RelicKey[] = ['whetstone', 'irongut', 'cloak', 'exec', 'scavenger'];

/** Starter offers have their own stream, so they cannot change the dungeon or bosses. */
export const starterChoices = (seed: string): RelicKey[] => pickN(mkRng(seed, 'starter'), STARTERS, 3);

function log(G: Game, t: string) { G.log.unshift(t); G.log.length = Math.min(G.log.length, 40); }
export const hoarderGlory = (G: Game) => Math.min(G.gold, HOARDER_CAP);
const cardName = (c: Card) => isJoker(c) ? 'Joker' : isHazard(c) ? `${hazardLore(c.hz, c.v).name} ${c.v}` : `${rankName(c.v)}${SYM[c.suit]}`;
const HAZARD_KEYS = Object.keys(HAZARDS) as HazardKey[];
const OMEN_KEYS = Object.keys(OMENS) as OmenKey[];
const UP_KEYS = Object.keys(UPGRADES) as UpKey[];
/** The omen on a floor, from its own stream so the shop can show it before you descend. The first Hall has none. */
export function floorOmen(seed: string, depth: number, fi: number): OmenKey | null {
  if (fi === 2 || depth === 1) return null;
  return OMEN_KEYS[int(mkRng(seed, 'omen', depth, fi), 0, OMEN_KEYS.length - 1)];
}

function hazardSet(G: Game): Card[] {
  return HAZARD_KEYS.flatMap(hz => HAZARD_START.map(v => ({ id: G.uid++, suit: 'X' as const, v, hz })));
}
function baseDeck(G: Game): Card[] {
  const d: Card[] = [];
  for (let v = 2; v <= 14; v++) d.push({ id: G.uid++, suit: 'S', v }, { id: G.uid++, suit: 'C', v });
  for (let v = 2; v <= 10; v++) d.push({ id: G.uid++, suit: 'D', v }, { id: G.uid++, suit: 'H', v });
  for (let v = 11; v <= 13; v++) d.push({ id: G.uid++, suit: 'D', v }, { id: G.uid++, suit: 'H', v });
  d.push({ id: G.uid++, suit: 'J', v: 0 }, { id: G.uid++, suit: 'J', v: 0 });
  d.push(...hazardSet(G));
  return d;
}

export function newGame(seed: string, daily = false, chooseStarter = false): Game {
  const br = mkRng(seed, 'bosses');
  const bosses: BossKey[] = [];
  while (bosses.length < DEPTHS) bosses.push(...shuffle(br, [...BOSS_KEYS]));
  const G = {
    version: 1, rulesVersion: 4, seed, daily, screen: 'play', depth: 1, fi: 0, gold: START_GOLD, hp: START_HP, maxHp: START_HP,
    relics: [], sigils: { S: 0, C: 0, D: 0, H: 0 }, deck: [], bosses: bosses.slice(0, DEPTHS),
    totalGlory: 0, f: null as unknown as Floor, shop: null, summary: null, log: [], cause: '', uid: 1, bossSeen: false, ups: {},
  } as Game;
  G.deck = baseDeck(G);
  startFloor(G);
  if (chooseStarter) G.screen = 'starter';
  return G;
}

/** Take one free starter, then replay the unchanged first-floor shuffle with its effects applied. */
export function chooseStarter(G: Game, k: RelicKey): boolean {
  if (G.screen !== 'starter' || !starterChoices(G.seed).includes(k)) return false;
  G.relics.push(k);
  applyRelic(G, k, 1);
  G.log = [];
  startFloor(G);
  log(G, `Took ${RELICS[k].name} as your starting relic.`);
  return true;
}

/** Relics that enchant deck cards before a floor is shuffled. Each uses its own seeded stream. */
function floorStartRelics(G: Game): string[] {
  const notes: string[] = [];
  const free = (ok: (c: Card) => boolean) => G.deck.filter(c => ok(c) && !markOf(c));
  if (has(G, 'burin')) {
    const pool = free(isWeapon);
    if (pool.length) { const c = pool[int(mkRng(G.seed, 'burin', G.depth, G.fi), 0, pool.length - 1)]; c.mark = 'keen'; notes.push(`Engraver's Burin: ${cardName(c)} is now Keen.`); }
  }
  if (has(G, 'reliquary')) {
    const pool = free(c => isWeapon(c) || isPotion(c));
    if (pool.length) { const c = pool[int(mkRng(G.seed, 'reliquary', G.depth, G.fi), 0, pool.length - 1)]; c.mark = 'echo'; notes.push(`Reliquary of Echoes: ${cardName(c)} gains Echo.`); }
  }
  if (has(G, 'brand')) {
    const pool = free(isMon).sort((a, b) => b.v - a.v || a.id - b.id).slice(0, 2);
    for (const c of pool) c.mark = 'marked';
    if (pool.length) notes.push(`Hunter's Brand: ${pool.map(cardName).join(' and ')} ${pool.length > 1 ? 'are' : 'is'} now Marked.`);
  }
  return notes;
}

export function startFloor(G: Game) {
  const boss = G.fi === 2 ? G.bosses[G.depth - 1] : null;
  const rng = mkRng(G.seed, 'floor', G.depth, G.fi);
  const notes = floorStartRelics(G);
  const omen = floorOmen(G.seed, G.depth, G.fi);
  const target = floorTarget(G.depth, G.fi);
  G.f = {
    boss, omen, target: omen === 'taxman' ? Math.round((target * TAXMAN) / 5) * 5 : target, glory: 0, draw: shuffle(rng, [...G.deck]), room: [], risenQueue: [],
    ally: null, ward: 0, weapon: null, kills: 0, bonusFury: 0, potionUsed: false, resolved: 0,
    fleesLeft: boss === 'warden' ? 0 : Math.max(0, 1 + (has(G, 'cloak') ? 1 : 0) + (G.ups?.footwork ?? 0) - (has(G, 'kingsbane') ? 1 : 0)), fledLast: false, roomNo: 0,
    cleared: false, bonusRooms: 0, rng, echoed: [], midasDone: false, nailUsed: false,
  };
  G.screen = 'play';
  G.bossSeen = !boss;
  log(G, `Entered Depth ${G.depth} ${FLOORS[G.fi]}. Target: ${G.f.target} Glory.`);
  if (boss) log(G, `${BOSSES[boss].name}: ${BOSSES[boss].desc}`);
  if (omen) log(G, `Omen, ${OMENS[omen].name}: ${OMENS[omen].desc}`);
  for (const n of notes) log(G, n);
  dealRoom(G);
}

export const roomSize = (G: Game | null) => (G?.f?.boss === 'swarm' ? 5 : 4);
export const carry = (G: Game | null) => (G && has(G, 'packrat') ? 2 : 1);

function dealRoom(G: Game) {
  const f = G.f;
  const before = f.room.length;
  while (f.room.length < roomSize(G) && f.risenQueue.length) f.room.push({ c: f.risenQueue.shift()!, hidden: false });
  while (f.room.length < roomSize(G) && f.draw.length) f.room.push({ c: f.draw.shift()!, hidden: false });
  if ((f.boss === 'mimic' || f.omen === 'fog') && f.room.length > 1 && !f.room.some(s => s.hidden)) {
    const fresh = f.room.slice(before);
    if (fresh.length) fresh[int(f.rng, 0, fresh.length - 1)].hidden = true;
  }
  f.potionUsed = false; f.resolved = 0; f.roomNo++;
}

export function fleeState(G: Game): [boolean, string] {
  const f = G.f;
  if (f.boss === 'warden') return [false, 'The Warden bars the way'];
  if (f.fleesLeft <= 0) return [false, 'No flees left'];
  if (f.omen === 'toll' && G.gold < TOLL) return [false, `The toll is ${TOLL} gold`];
  if (f.fledLast) return [false, 'You fled the last room'];
  if (f.resolved > 0) return [false, 'Only before you act'];
  if (!f.draw.length) return [false, 'Nowhere left to run'];
  return [true, `${f.fleesLeft} left · ${f.omen === 'toll' ? `costs ${TOLL} gold · ` : ''}cards go to the bottom`];
}

export function flee(G: Game): Ev[] {
  const f = G.f;
  if (!fleeState(G)[0]) return [];
  f.draw.push(...f.room.map(s => s.c));
  f.room = []; f.fleesLeft--;
  if (f.omen === 'toll') G.gold -= TOLL;
  dealRoom(G);
  f.fledLast = true;
  log(G, 'You fled. The room shuffles to the bottom of the dungeon.');
  return [{ t: 'flee' }];
}

export const weaponPower = (G: Game) => (G.f.weapon ? Math.max(0, G.f.weapon.card.v + G.sigils.D - (G.f.omen === 'dull' ? 1 : 0)) : 0);

/** Printed value after boss effects (Hollow Crown). */
export function baseValue(G: Game, c: Card) {
  if (G.f.boss === 'crown' && isMon(c) && !c.risen && c.v >= 11 && c.v <= 13) return 15;
  return c.v;
}
/** Pack bonus: +1 per other face-up Beast in the room. */
export function packBonus(G: Game, c: Card) {
  if (c.suit !== 'C') return 0;
  return G.f.room.filter(s => s.c.id !== c.id && !s.hidden && s.c.suit === 'C').length;
}
export const strength = (G: Game, c: Card) => baseValue(G, c) + packBonus(G, c) + (G.f.omen === 'bloodmoon' && isMon(c) ? 1 : 0);

export function canWeapon(G: Game, c: Card) {
  const w = G.f.weapon;
  if (!w || !isMon(c)) return false;
  return withinLimit(G, c) || keenReady(G);
}
/** True if the weapon's last kill still allows this monster. */
export function withinLimit(G: Game, c: Card) {
  const w = G.f.weapon;
  if (!w) return false;
  if (w.last == null) return true;
  const s = strength(G, c);
  return has(G, 'whetstone') ? s <= w.last : s < w.last;
}
/** A Keen weapon may ignore its limit once per floor. */
export const keenReady = (G: Game) => !!G.f.weapon && markOf(G.f.weapon.card) === 'keen' && !G.f.weapon.keenUsed;

export interface Score { str: number; valor: number; fury: number; dmg: number; blocked: number; glory: number; dbl: boolean; bane?: boolean; nail?: boolean; saved?: boolean }
function combatScore(G: Game, c: Card, mode: 'weapon' | 'brawl' | 'ally'): Score {
  const f = G.f, w = f.weapon, str = strength(G, c), useW = mode === 'weapon';
  let valor = str + (G.sigils[c.suit as StandardSuit] ?? 0) * 3;
  let fury = 1 + f.bonusFury;
  if (has(G, 'trophy')) fury += Math.floor(f.kills / 4);
  if (useW && w) { fury += w.chain; if (has(G, 'glass')) fury += 3; }
  else if (mode === 'brawl' && w && has(G, 'bloodletter')) fury += w.chain;
  const raw = mode === 'ally' ? 0 : useW ? Math.max(0, str - weaponPower(G)) : str;
  if (has(G, 'thorns')) fury += 2;
  if (markOf(c) === 'marked') fury += 2;
  const blocked = Math.min(raw, f.ward ?? 0);
  let dmg = raw - blocked, nail = false, saved = false;
  if (has(G, 'nail') && !f.nailUsed && dmg >= 6) { dmg = Math.floor(dmg / 2); nail = true; }
  if (dmg >= G.hp && has(G, 'phylactery') && G.phylUsed !== G.depth) { dmg = G.hp - 1; saved = true; }
  // A ward does not turn a damaging weapon into an Executioner strike.
  if (useW && raw === 0 && has(G, 'exec')) valor += weaponPower(G);
  fury = Math.max(1, fury);
  let glory = valor * fury, dbl = false;
  const after = G.hp - dmg;
  if (has(G, 'duelist') && after > 0 && after <= 5) { glory *= 2; dbl = true; }
  const bane = has(G, 'kingsbane') && str > 10;
  if (bane) glory *= 2;
  return { str, valor, fury, dmg, blocked, glory, dbl, bane, nail, saved };
}
export const killScore = (G: Game, c: Card, useW: boolean): Score => combatScore(G, c, useW ? 'weapon' : 'brawl');
export const canAlly = (G: Game, c: Card) => isMon(c) && !!G.f.ally && strength(G, c) <= G.f.ally.power;
export const allyUses = (G: Game) => (G.f.ally ? G.f.ally.uses ?? 1 : 0);
export const allyScore = (G: Game, c: Card): Score => combatScore(G, c, 'ally');

/** Fury that applies to any scoring card on this floor, before weapon chains. */
const floorFury = (G: Game) => Math.max(1, 1 + G.f.bonusFury + (has(G, 'trophy') ? Math.floor(G.f.kills / 4) : 0));
export const hazardStrength = (G: Game, c: Card) => c.v + (G.f.omen === 'snare' ? 2 : 0);
export interface HazardPlan {
  kind: HazardKey; str: number;
  /** Whether the class answer is available, and why not if it is not. */
  can: boolean; why: string; cost: string; by?: 'weapon' | 'ally';
  valor: number; fury: number; glory: number;
  /** What enduring costs: HP after ward, ward used, and the side effect in words. */
  dmg: number; blocked: number; also: string; saved?: boolean;
}
/** What answering or enduring a hazard would do right now. Pure: the UI and planners read it. */
export function hazardPlan(G: Game, c: Card): HazardPlan {
  if (!isHazard(c)) throw new Error('Not a hazard');
  const f = G.f, kind = c.hz, str = hazardStrength(G, c), sg = G.sigils;
  const valor = str + (kind === 'trap' ? sg.C * 3 : kind === 'curse' ? sg.D * 3 : kind === 'rival' ? sg.S * 3 : 0), fury = floorFury(G);
  let can = false, why = '', cost = '', raw = 0, also = '', wardable = true, by: HazardPlan['by'];
  if (kind === 'trap') {
    can = f.fleesLeft > 0; why = 'No flees left to spend'; cost = 'Spends 1 flee';
    raw = Math.max(0, str - sg.C);
  } else if (kind === 'curse') {
    const price = Math.max(1, Math.ceil(str / 2) - sg.D);
    can = G.gold >= price; why = `Needs ${price} gold`; cost = `Costs ${price} gold`;
    also = '−1 Fury this floor';
  } else if (kind === 'affliction') {
    can = !f.potionUsed; why = 'This room’s potion is already used'; cost = 'Uses this room’s potion';
    raw = Math.max(1, Math.ceil(str / 2) - sg.H); wardable = false; also = 'Ward cannot stop it';
  } else {
    const wp = weaponPower(G), ap = f.ally?.power ?? 0;
    by = f.weapon && wp >= str ? 'weapon' : ap >= str ? 'ally' : undefined;
    can = !!by; why = `Needs power ${str}`; cost = by === 'ally' ? 'Your fighter takes the duel and leaves' : 'No damage; chain unchanged';
    raw = Math.max(1, str - wp); also = f.weapon ? 'Lose your weapon chain' : '';
  }
  const blocked = wardable ? Math.min(raw, f.ward ?? 0) : 0;
  let dmg = raw - blocked, saved = false;
  if (dmg >= G.hp && has(G, 'phylactery') && G.phylUsed !== G.depth) { dmg = G.hp - 1; saved = true; }
  return { kind, str, can, why, cost, by, valor, fury, glory: valor * fury, dmg, blocked, also, saved };
}

export function courtEffect(G: Game, c: Card): { kind: 'fighter' | 'heal' | 'ward' | 'fury'; n: number } {
  if (!isCourt(c)) throw new Error('Not a court card');
  if (c.suit === 'D') return { kind: 'fighter', n: 8 + (c.v - 11) * 2 + G.sigils.D };
  if (c.v === 11) return { kind: 'heal', n: 6 + G.sigils.H * 2 };
  if (c.v === 12) return { kind: 'ward', n: 5 + G.sigils.H * 2 };
  return { kind: 'fury', n: 1 };
}

/** Add the new deck cards once, without changing an ongoing legacy room or shuffle. */
export function migrateGame(G: Game): Game {
  if (G.rulesVersion !== 2 && G.rulesVersion !== 3 && G.rulesVersion !== 4) {
    for (let v = 11; v <= 13; v++) G.deck.push({ id: G.uid++, suit: 'D', v }, { id: G.uid++, suit: 'H', v });
    G.deck.push({ id: G.uid++, suit: 'J', v: 0 }, { id: G.uid++, suit: 'J', v: 0 });
    G.rulesVersion = 2;
  }
  G.f.ally ??= null; G.f.ward ??= 0;
  // Version 3 adds relic tiers and marks. Nothing in an older save needs rewriting.
  G.f.echoed ??= [];
  // Version 4 adds hazard cards, omens and upgrades. Hazards join the deck from the next floor.
  if (G.rulesVersion !== 4) G.deck.push(...hazardSet(G));
  G.rulesVersion = 4;
  G.ups ??= {}; G.f.omen ??= null;
  return G;
}

export function healAmount(G: Game, c: Card) {
  let h = c.v + G.sigils.H * 2;
  if (G.f.boss === 'leech') h = Math.floor(h / 2);
  if (G.f.omen === 'famine') h = Math.max(0, h - 2);
  return h;
}

/** Cards still to resolve in this room before it advances. */
export function remaining(G: Game) {
  const f = G.f;
  const more = f.draw.length + f.risenQueue.length;
  return more ? Math.max(0, f.room.length - carry(G)) : f.room.length;
}

export type Mode = 'weapon' | 'brawl' | 'ally' | 'discard' | 'answer' | 'endure' | undefined;
export function resolve(G: Game, id: number, mode?: Mode): Ev[] {
  const f = G.f, ev: Ev[] = [];
  const idx = f.room.findIndex(s => s.c.id === id);
  if (idx < 0 || G.screen !== 'play') return ev;
  const slot = f.room[idx], c = slot.c;
  if (slot.hidden) {
    if (isMon(c)) mode = canWeapon(G, c) ? 'weapon' : canAlly(G, c) ? 'ally' : 'brawl';
    ev.push({ t: 'blind', id });
    log(G, `The face-down card was ${cardName(c)}.`);
  }
  const hz = isHazard(c) ? hazardPlan(G, c) : null;
  if (hz) {
    if (slot.hidden || (mode !== 'answer' && mode !== 'endure')) mode = hz.can ? 'answer' : 'endure';
    if (mode === 'answer' && !hz.can) return [];
  }
  if (mode === 'ally' && !canAlly(G, c)) return [];
  if (mode === 'discard' && !isJoker(c)) return [];
  // Score before removing the card: Pack counts the room as it stands.
  const useW = isMon(c) && mode === 'weapon' && canWeapon(G, c);
  const useAlly = isMon(c) && mode === 'ally';
  const score = isMon(c) ? useAlly ? allyScore(G, c) : killScore(G, c, useW) : null;
  const usedKeen = useW && !withinLimit(G, c);
  f.room.splice(idx, 1);
  f.resolved++;
  if (c.gild) { const n = gildPay(G); G.gold += n; ev.push({ t: 'gold', n }); }
  else if (has(G, 'midas') && !f.midasDone && !markOf(c) && G.deck.some(x => x.id === c.id)) {
    f.midasDone = true; setMark(G, c.id, 'gild'); c.gild = true;
    ev.push({ t: 'relic', k: 'midas' }, { t: 'mark', id, mark: 'gild' });
    log(G, `Midas Thumb: ${cardName(c)} is Gilded for good.`);
  }

  if (score) {
    G.f.ward = Math.max(0, (G.f.ward ?? 0) - score.blocked);
    if (useAlly) { const a = f.ally!; a.uses = (a.uses ?? 1) - 1; if (a.uses <= 0) f.ally = null; }
    if (score.nail) { f.nailUsed = true; ev.push({ t: 'relic', k: 'nail' }); log(G, "Martyr's Nail halves the blow."); }
    if (score.saved) { G.phylUsed = G.depth; ev.push({ t: 'relic', k: 'phylactery' }); log(G, "The Lich's Phylactery cracks. You cling to 1 HP."); }
    G.hp -= score.dmg;
    if (G.hp <= 0) {
      G.hp = 0;
      G.cause = `Slain by a ${cardName(c)}`;
      ev.push({ t: 'kill', id, weapon: useW, ally: useAlly, dmg: score.dmg, glory: 0, dbl: false }, { t: 'dead' });
      die(G);
      return ev;
    }
    f.glory += score.glory; G.totalGlory += score.glory; f.kills++;
    ev.push({ t: 'kill', id, weapon: useW, ally: useAlly, dmg: score.dmg, glory: score.glory, dbl: score.dbl });
    if (has(G, 'tooth') && score.str > 10) { G.gold++; ev.push({ t: 'gold', n: 1 }); }
    if (useW) {
      const w = f.weapon!;
      if (usedKeen) { w.keenUsed = true; log(G, 'Your Keen edge ignores the chain limit this once.'); }
      w.last = score.str; w.chain++; w.kills++; w.trail.push(score.str);
      log(G, `Slew ${cardName(c)} with ♦${weaponPower(G)}: took ${score.dmg}, ${score.valor} × ${score.fury} = ${score.glory} Glory.`);
      if (f.boss === 'rust' && w.kills >= 3) { log(G, `Your ♦${w.card.v} rusts through and breaks.`); f.weapon = null; ev.push({ t: 'break' }); }
    } else if (useAlly) {
      log(G, `Your ally slew ${cardName(c)}: no damage, ${score.glory} Glory. Your weapon chain is unchanged.${f.ally ? ' The fighter stays for one more strike.' : ''}`);
    } else {
      log(G, `Brawled ${cardName(c)}: took ${score.dmg}, ${score.valor} × ${score.fury} = ${score.glory} Glory.`);
    }
    if (c.suit === 'S' && c.v >= 11 && !c.risen) {
      const risen: Card = { id: G.uid++, suit: 'S', v: has(G, 'phylactery') || f.omen === 'restless' ? baseValue(G, c) : Math.floor(baseValue(G, c) / 2), risen: true };
      if (has(G, 'scribe')) { risen.mark = 'marked'; ev.push({ t: 'relic', k: 'scribe' }); }
      f.risenQueue.push(risen);
      ev.push({ t: 'rise', card: risen });
      log(G, `The ${cardName(c)} will rise again as a ${risen.v}${risen.mark ? ', Marked' : ''}.`);
      if (has(G, 'tithe')) { G.gold += 2; ev.push({ t: 'relic', k: 'tithe' }, { t: 'gold', n: 2 }); }
    }
  } else if (hz && isHazard(c)) {
    const d = HAZARDS[c.hz], name = hazardLore(c.hz, c.v).name;
    if (mode === 'answer') {
      if (c.hz === 'trap') f.fleesLeft--;
      else if (c.hz === 'curse') G.gold -= Math.max(1, Math.ceil(hz.str / 2) - G.sigils.D);
      else if (c.hz === 'affliction') f.potionUsed = true;
      else if (hz.by === 'ally') { const a = f.ally!; a.uses = (a.uses ?? 1) - 1; if (a.uses <= 0) f.ally = null; }
      f.glory += hz.glory; G.totalGlory += hz.glory;
      ev.push({ t: 'hazard', id, kind: c.hz, answered: true, dmg: 0, glory: hz.glory });
      log(G, `${d.answer}: ${name}. ${hz.cost}. ${hz.valor} × ${hz.fury} = ${hz.glory} Glory.`);
    } else {
      f.ward = Math.max(0, (f.ward ?? 0) - hz.blocked);
      if (hz.saved) { G.phylUsed = G.depth; ev.push({ t: 'relic', k: 'phylactery' }); log(G, "The Lich's Phylactery cracks. You cling to 1 HP."); }
      G.hp -= hz.dmg;
      if (c.hz === 'curse') f.bonusFury--;
      if (c.hz === 'affliction') f.potionUsed = true;
      if (c.hz === 'rival' && f.weapon) f.weapon.chain = 0;
      ev.push({ t: 'hazard', id, kind: c.hz, answered: false, dmg: hz.dmg, glory: 0 });
      if (G.hp <= 0) { G.hp = 0; G.cause = `Undone by a ${name}`; ev.push({ t: 'dead' }); die(G); return ev; }
      log(G, `${d.endure}: ${name}.${hz.dmg ? ` Took ${hz.dmg}.` : ''}${hz.also && c.hz !== 'affliction' ? ` ${hz.also}.` : ''}${c.hz === 'affliction' ? ' This room’s potion is spoiled.' : ''}`);
    }
  } else if (isCourt(c)) {
    const effect = courtEffect(G, c);
    if (effect.kind === 'fighter') {
      f.ally = { card: c, power: effect.n, uses: has(G, 'seal') ? 2 : 1 };
      ev.push({ t: 'ally', id, power: effect.n });
      log(G, `Recruited ${cardName(c)}: defeats ${has(G, 'seal') ? 'two monsters' : 'one monster'} of strength ${effect.n} or less this floor.`);
    } else if (effect.kind === 'heal') {
      const n = heal(G, effect.n);
      ev.push({ t: 'heal', id, n });
      log(G, `The Field Medic healed ${n} HP. Your room potion is still ${f.potionUsed ? 'used' : 'ready'}.`);
    } else if (effect.kind === 'ward') {
      f.ward = (f.ward ?? 0) + effect.n;
      ev.push({ t: 'ward', id, n: effect.n });
      log(G, `The Wardkeeper granted ${effect.n} ward this floor. Absorbs damage before HP.`);
    } else {
      f.bonusFury += effect.n; ev.push({ t: 'fury', id, n: effect.n });
      log(G, 'The War Chaplain granted +1 Fury this floor.');
    }
  } else if (isJoker(c)) {
    if (mode === 'discard') log(G, 'Dismissed the Joker. No bargain, no surprise.');
    else {
      let roll = int(mkRng(G.seed, 'joker', G.depth, G.fi, c.id), 0, JOKER_EFFECTS.length - 1);
      if (has(G, 'die') && !JOKER_EFFECTS[roll].good) { roll %= 3; ev.push({ t: 'relic', k: 'die' }); }
      const effect = JOKER_EFFECTS[roll];
      let text: string;
      if (roll === 0) { G.gold += 4; text = '+4 gold'; }
      else if (roll === 1) { const n = heal(G, 5); text = `Healed ${n} HP`; }
      else if (roll === 2) { f.bonusFury++; text = '+1 Fury this floor'; }
      else if (roll === 3) { const n = Math.min(3, G.gold); G.gold -= n; text = `Lost ${n} gold`; }
      else if (roll === 4) { const n = Math.min(3, Math.max(0, G.hp - 1)); G.hp -= n; text = `Lost ${n} HP`; }
      else if (f.weapon) { f.weapon.chain = 0; text = 'Weapon chain lost. Wear stays.'; }
      else { const n = Math.min(2, G.gold); G.gold -= n; text = `Lost ${n} gold`; }
      ev.push({ t: 'wild', id, name: effect.name, text, good: effect.good });
      log(G, `Joker: ${effect.name}. ${text}.`);
    }
  } else if (isWeapon(c)) {
    const old = f.weapon;
    if (old && has(G, 'scavenger') && old.chain) { G.gold += old.chain; ev.push({ t: 'gold', n: old.chain }); }
    const kept = old && has(G, 'quarter') ? Math.floor(old.chain / 2) : 0;
    if (kept) ev.push({ t: 'relic', k: 'quarter' });
    f.weapon = { card: c, last: null, chain: (c.serr ? 1 : 0) + kept, kills: 0, trail: [] };
    ev.push({ t: 'equip', id });
    log(G, `Equipped ♦${c.v}${old ? ` (dropped ♦${old.card.v}, chain ${old.chain})` : ''}.`);
  } else {
    if (has(G, 'blood')) {
      f.bonusFury += 2; ev.push({ t: 'fury', id, n: 2 });
      log(G, `Drank ♥${c.v} for blood: +2 Fury this floor.`);
    } else if (!f.potionUsed) {
      const h = heal(G, healAmount(G, c));
      f.potionUsed = true; ev.push({ t: 'heal', id, n: h });
      log(G, `Drank ♥${c.v}: healed ${h}.`);
    } else if (has(G, 'censer')) {
      f.ward = (f.ward ?? 0) + 4; ev.push({ t: 'relic', k: 'censer' }, { t: 'ward', id, n: 4 });
      log(G, `Burned the spare ♥${c.v} in the censer: +4 ward.`);
    } else {
      G.gold += 2; ev.push({ t: 'gold', n: 2 });
      log(G, `Sold the spare ♥${c.v} for 2 gold.`);
    }
    if (markOf(c) === 'hallow') {
      f.ward = (f.ward ?? 0) + HALLOW_WARD; ev.push({ t: 'ward', id, n: HALLOW_WARD });
      log(G, `Hallowed: +${HALLOW_WARD} ward.`);
    }
  }
  if (markOf(c) === 'echo' && !c.risen && !(f.echoed ??= []).includes(c.id)) {
    f.echoed.push(c.id); f.draw.push(c); ev.push({ t: 'echo', id });
    log(G, `${cardName(c)} echoes to the bottom of the dungeon.`);
  }

  checkTarget(G, ev);
  const more = f.draw.length + f.risenQueue.length;
  const completed = more > 0 ? f.room.length <= carry(G) : f.room.length === 0;
  if (completed) {
    if (has(G, 'hoarder') && G.gold) { const n = hoarderGlory(G); f.glory += n; G.totalGlory += n; log(G, `Hoarder: +${n} Glory.`); checkTarget(G, ev); }
    if (f.cleared) f.bonusRooms++;
  }
  if (completed && more > 0) {
    f.fledLast = false;
    dealRoom(G);
  } else if (!f.room.length && !more) {
    if (f.cleared) { ev.push({ t: 'leave' }); leaveFloor(G); }
    else { G.cause = `The ${FLOORS[G.fi]} ran out of cards ${f.target - f.glory} Glory short`; ev.push({ t: 'dead' }); die(G); }
  }
  return ev;
}

function checkTarget(G: Game, ev: Ev[]) {
  const f = G.f;
  if (!f.cleared && f.glory >= f.target) {
    f.cleared = true; ev.push({ t: 'target' });
    log(G, `Target reached. Leave now, or press on for +1 gold per room.`);
  }
}

function die(G: Game) { G.screen = 'dead'; }

export function leaveFloor(G: Game) {
  const f = G.f;
  if (!f.cleared || G.screen !== 'play') return;
  const lines: [string, number][] = [];
  lines.push([`${FLOORS[G.fi]} cleared`, [4, 5, 6][G.fi]]);
  if (f.bonusRooms) lines.push([`Rooms past the target`, f.bonusRooms]);
  if (f.fleesLeft > 0) lines.push(['Unused flees', f.fleesLeft]);
  const interest = Math.min(5, Math.floor(G.gold / 5));
  if (interest) lines.push(['Interest (1 per 5 held)', interest]);
  if (G.fi === 2) { const hb = Math.floor(G.hp / 4); if (hb) lines.push(['Remaining HP (1 per 4)', hb]); }
  const total = lines.reduce((a, l) => a + l[1], 0);
  G.gold += total;
  G.summary = { lines, total, glory: f.glory, target: f.target };
  if (G.fi === 2) heal(G, G.maxHp);
  else heal(G, Math.ceil(healRoom(G) / 2));
  G.screen = G.depth === DEPTHS && G.fi === 2 ? 'victory' : 'cleared';
}

export const nextFloor = (G: Game) => (G.fi === 2 ? { d: G.depth + 1, fi: 0 } : { d: G.depth, fi: G.fi + 1 });

/* ---------------- shop ---------------- */
function goodsPool(): Good[] {
  const g = (k: GoodKey, name: string, desc: string, cost: number, extra: Partial<Good> = {}): Good => ({ k, name, desc, cost, sold: false, ...extra });
  return [
    g('tonic', 'Tonic', 'Heal 8 HP now.', 3),
    g('purge', 'Purge', 'Remove one card from your deck.', 4),
    g('gild', 'Gilding Scroll', 'Gild a card: +3 gold each time you resolve it.', 3),
    g('hone', 'Honing Scroll', 'Hone a ♦ weapon: its chain starts at 1.', 3),
    g('hallow', 'Hallowing Scroll', `Hallow a ♥ potion: it also grants ${HALLOW_WARD} ward.`, 3),
    g('armory', 'Armory Crate', 'Add a random ♦8–10 to your deck.', 4),
    g('apoth', 'Apothecary Crate', 'Add a random ♥7–10 to your deck.', 3),
    g('bounty', 'Bounty Notice', 'Add a random ♠/♣ J–A. More danger, more Valor.', 1),
  ];
}
export const upLevel = (G: Game, k: UpKey) => (UPGRADES[k].suit ? G.sigils[UPGRADES[k].suit!] : G.ups?.[k] ?? 0);
export const upCost = (G: Game, k: UpKey) => UPGRADES[k].base + UPGRADES[k].step * upLevel(G, k);
export function buyUp(G: Game, i: number): boolean {
  const o = G.shop?.ups?.[i];
  if (!o || o.sold) return false;
  const d = UPGRADES[o.k], cost = upCost(G, o.k);
  if (G.gold < cost || upLevel(G, o.k) >= (d.max ?? Infinity)) return false;
  G.gold -= cost; o.sold = true;
  if (d.suit) G.sigils[d.suit]++;
  else {
    (G.ups ??= {})[o.k] = (G.ups[o.k] ?? 0) + 1;
    if (o.k === 'vigor') { G.maxHp += 2; heal(G, 2); }
  }
  return true;
}
function stock(G: Game, shop: Shop) {
  const owned = new Set(G.relics);
  shop.relics = pickN(shop.rng, COMMONS.filter(k => !owned.has(k)), 3).map(k => ({ k, sold: false }));
  if (nextFloor(G).d >= CURIO_DEPTH) {
    // The curio case holds one rare or legendary relic. It opens in the shop that leads into CURIO_DEPTH.
    const want = next(shop.rng) < LEGENDARY_ODDS ? 'legendary' : 'rare';
    const pool = (t: string) => RELIC_KEYS.filter(k => RELICS[k].tier === t && !owned.has(k));
    const from = pool(want).length ? pool(want) : pool(want === 'rare' ? 'legendary' : 'rare');
    if (from.length) shop.relics.push({ k: pickN(shop.rng, from, 1)[0], sold: false, curio: true });
  }
  shop.goods = pickN(shop.rng, goodsPool(), 4);
  // The training shelf: three permanent upgrades, restocked with the rest.
  shop.ups = pickN(shop.rng, UP_KEYS.filter(k => upLevel(G, k) < (UPGRADES[k].max ?? Infinity)), 3).map(k => ({ k, sold: false }));
}
export function openShop(G: Game) {
  const shop: Shop = { relics: [], goods: [], reroll: 2, rng: mkRng(G.seed, 'shop', G.depth, G.fi) };
  stock(G, shop);
  G.shop = shop; G.screen = 'shop';
}
export function reroll(G: Game) {
  const s = G.shop!;
  if (G.gold < s.reroll) return;
  G.gold -= s.reroll; s.reroll++;
  stock(G, s);
}
function applyRelic(G: Game, k: RelicKey, sign: 1 | -1) {
  if (k === 'irongut') { G.maxHp += 6 * sign; if (sign > 0) heal(G, 6); }
  if (k === 'glass') G.maxHp -= 6 * sign;
  G.hp = Math.max(1, Math.min(G.hp, G.maxHp));
}
export function buyRelic(G: Game, i: number) {
  const o = G.shop?.relics[i];
  if (!o || o.sold) return;
  const r = RELICS[o.k];
  if (G.gold < r.cost || G.relics.length >= MAX_RELICS) return;
  G.gold -= r.cost; G.relics.push(o.k); o.sold = true; applyRelic(G, o.k, 1);
}
export function sellRelic(G: Game, k: RelicKey) {
  const i = G.relics.indexOf(k);
  if (i < 0) return;
  G.relics.splice(i, 1); G.gold += Math.floor(RELICS[k].cost / 2); applyRelic(G, k, -1);
}
export const PICKERS = {
  purge: { title: 'Purge a card', ok: (_c: Card) => true },
  gild: { title: 'Gild a card', ok: (c: Card) => !markOf(c) },
  hone: { title: 'Hone a weapon', ok: (c: Card) => isWeapon(c) && !markOf(c) },
  hallow: { title: 'Hallow a potion', ok: (c: Card) => isPotion(c) && !markOf(c) },
};
export type PickerKey = keyof typeof PICKERS;
export const needsPick = (g: Good): g is Good & { k: PickerKey } => g.k in PICKERS;

/** Buys a good. Returns false if it needs a card picked first (call pickGood). */
export function buyGood(G: Game, i: number): boolean {
  const g = G.shop?.goods[i];
  if (!g || g.sold || G.gold < g.cost) return true;
  if (needsPick(g)) return false;
  const r = G.shop!.rng;
  G.gold -= g.cost; g.sold = true;
  if (g.k === 'tonic') heal(G, 8);
  if (g.k === 'sigil' && g.suit) G.sigils[g.suit]++;
  if (g.k === 'armory') G.deck.push({ id: G.uid++, suit: 'D', v: int(r, 8, 10) });
  if (g.k === 'apoth') G.deck.push({ id: G.uid++, suit: 'H', v: int(r, 7, 10) });
  if (g.k === 'bounty') G.deck.push({ id: G.uid++, suit: next(r) < 0.5 ? 'S' : 'C', v: int(r, 11, 14) });
  return true;
}
export function pickGood(G: Game, i: number, cardId: number) {
  const g = G.shop?.goods[i];
  const c = G.deck.find(x => x.id === cardId);
  if (!g || !c || g.sold || G.gold < g.cost || !needsPick(g) || !PICKERS[g.k].ok(c)) return;
  G.gold -= g.cost; g.sold = true;
  if (g.k === 'purge') G.deck = G.deck.filter(x => x.id !== cardId);
  if (g.k === 'gild') c.gild = true;
  if (g.k === 'hone') c.serr = true;
  if (g.k === 'hallow') c.mark = 'hallow';
}
export function leaveShop(G: Game) {
  G.fi++;
  const grown: Card[] = [];
  if (G.fi > 2) {
    G.fi = 0; G.depth++;
    // The dungeon grows: each new Depth adds two stronger hazards.
    for (const stream of ['hazard', 'hazard2']) {
      const hz = HAZARD_KEYS[int(mkRng(G.seed, stream, G.depth), 0, HAZARD_KEYS.length - 1)];
      grown.push({ id: G.uid++, suit: 'X', v: Math.min(10, 3 + G.depth), hz });
    }
    G.deck.push(...grown);
  }
  G.shop = null;
  startFloor(G);
  if (grown.length) log(G, `The dungeon grows: ${grown.map(c => `a ${cardName(c)}`).join(' and ')} join the deck.`);
}

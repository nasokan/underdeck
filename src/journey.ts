// Fulldeck: one deck of cards carried through three venues. Pure rules, no DOM. See docs/FULLDECK.md.
// The journey owns the shared deck. Each venue borrows it on the way in (`toDungeon`, `toTower`, the Labyrinth reads it as it is)
// and hands back what changed on the way out. The dungeon and tower keep their own long-lived state (relics, honours)
// inside their own `Game` and `Tower`, which the journey pauses between visits.
import type { Mark, StandardSuit, Suit } from './data';
import { Card, Game, hpCap, isMon, isPotion, isWeapon, markOf, newGame, startFloor } from './game';
import { LAB_RINGS, Lab, Seal, labGold, labWon, newLab } from './labyrinth';
import { Rng, int, mkRng, next } from './rng';
import { TCard, Tower, leaveCamp, newTower } from './tower';
import { ORDERS, Order, TOWER_ACTS } from './tower-data';

export type { Seal } from './labyrinth';
export interface JCard { id: number; suit: Suit; v: number; seal?: Seal; /** The exact dungeon mark behind the seal, when the dungeon gave it. */ dmark?: Mark }
export type Venue = 'dungeon' | 'tower' | 'labyrinth';
export const VENUES: readonly Venue[] = ['dungeon', 'labyrinth', 'tower'];
export type Visit = 'open' | 'won' | 'lost';
export type Service = 'gild' | 'lit' | 'echo' | 'temper' | 'retire';
export type Place = 'town' | Venue | 'prize' | 'won' | 'over';

export interface Journey {
  version: 1; seed: string; place: Place;
  /** 0-based season. Each season you visit all three venues once, in any order. */
  season: number; candles: number; gold: number;
  /** Writs of illumination: each pays for one Illuminate at the bench. */
  writs: number;
  deck: JCard[]; uid: number;
  visits: Record<Venue, Visit>;
  dungeon: Game | null; tower: Tower | null; lab: Lab | null;
  /** Tower bookkeeping for the current visit: the value each card went in with, and the ids of echo copies. */
  towerIn: Record<number, number>; towerEchoes: number[];
  prizes: JCard[] | null;
  /** What the last outing brought home, for the town screen. */
  report: { venue: Venue; won: boolean; lines: string[] } | null;
  won: number; lost: number; spent: number;
}

/* ---------------- knobs ---------------- */
export const SEASONS = ['Thaw', 'High summer', 'Harvest'] as const;
export const CANDLES = 3;
export const JOURNEY_GOLD = 4;
/** The dungeon depth each season's delve is played at. A delve is that depth's three floors. */
export const DELVE_DEPTHS = [1, 2, 4] as const;
export const PRICES: Record<Service, number> = { gild: 4, lit: 7, echo: 10, temper: 3, retire: 4 };
export const MIN_DECK = 40;
/** A pip card can be tempered up to this value. */
export const TEMPER_MAX = 10;
export const TOWER_LIT = 2;
export const TOWER_GILT = 2;
export const TOWER_STIPEND = 5;

export interface SealDef { name: string; dungeon: string; tower: string; labyrinth: string }
export const SEALS: Record<Seal, SealDef> = {
  gilt: { name: 'Gilded', dungeon: 'Pays 3 gold each time you resolve it.', tower: `Pays ${TOWER_GILT} gold if it comes home standing.`, labyrinth: 'Pays 2 gold when you step onto it.' },
  lit: { name: 'Illuminated', dungeon: 'A monster gives 2 more Fury, a weapon starts its chain at 1, a potion also grants 3 ward.', tower: `Counts ${TOWER_LIT} higher in everything it does.`, labyrinth: 'Spins 3 more Thread when you step onto it.' },
  echo: { name: 'Echoing', dungeon: 'Comes back once at the bottom of each floor.', tower: 'A second copy of it marches with the company.', labyrinth: 'After you step onto it, your next step can be onto any card.' },
};
export interface ServiceDef { name: string; desc: string; seal?: Seal }
export const SERVICES: Record<Service, ServiceDef> = {
  gild: { name: 'Gild', desc: 'A card that earns gold.', seal: 'gilt' },
  lit: { name: 'Illuminate', desc: 'A card that does its job better.', seal: 'lit' },
  echo: { name: 'Echo', desc: 'A card that acts twice.', seal: 'echo' },
  temper: { name: 'Temper', desc: `Raise a pip card by 1, up to ${TEMPER_MAX}.` },
  retire: { name: 'Retire', desc: 'Remove a card for good.' },
};

/* ---------------- the shared deck ---------------- */
const RANK: Record<number, string> = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
const SYM: Record<Suit, string> = { S: '♠', C: '♣', D: '♦', H: '♥', J: '✦' };
export const jName = (c: JCard) => (c.suit === 'J' ? 'Joker' : `${RANK[c.v] ?? c.v}${SYM[c.suit]}`);
const isRedAce = (c: JCard) => (c.suit === 'D' || c.suit === 'H') && c.v === 14;
const isRedCourt = (c: JCard) => (c.suit === 'D' || c.suit === 'H') && c.v >= 11 && c.v <= 13;
/** Cards the tower knows: the pip cards, 2 to 10. Courts, aces and Jokers wait in town. */
export const inTower = (c: JCard) => c.suit !== 'J' && c.v >= 2 && c.v <= 10;
/** Cards the dungeon knows: everything but the red aces. */
export const inDungeon = (c: JCard) => !isRedAce(c);
const SUIT_ORDER: Record<StandardSuit, Order> = { S: 'W', D: 'P', H: 'C', C: 'B' };

/** What a card is in each venue, for the deck view. */
export function roles(c: JCard): { dungeon: string; tower: string } {
  const dungeon = c.suit === 'J' ? 'A bargain' : isRedAce(c) ? 'Stays in town' : isRedCourt(c) ? 'A court ally' : c.suit === 'D' ? 'A weapon' : c.suit === 'H' ? 'A potion' : c.suit === 'S' ? 'A monster, Undead' : 'A monster, Beast';
  const tower = inTower(c) ? `A ${ORDERS[SUIT_ORDER[c.suit as StandardSuit]].one}` : 'Stays in town';
  return { dungeon, tower };
}

export function fullDeck(): JCard[] {
  const d: JCard[] = [];
  let id = 1;
  for (const suit of ['S', 'C', 'D', 'H'] as const) for (let v = 2; v <= 14; v++) d.push({ id: id++, suit, v });
  d.push({ id: id++, suit: 'J', v: 0 }, { id: id++, suit: 'J', v: 0 });
  return d;
}

export function newJourney(seed: string): Journey {
  const deck = fullDeck();
  return {
    version: 1, seed, place: 'town', season: 0, candles: CANDLES, gold: JOURNEY_GOLD, writs: 0,
    deck, uid: deck.length + 1, visits: { dungeon: 'open', tower: 'open', labyrinth: 'open' },
    dungeon: null, tower: null, lab: null, towerIn: {}, towerEchoes: [], prizes: null, report: null, won: 0, lost: 0, spent: 0,
  };
}

/* ---------------- the bench: town services ---------------- */
export const canSeal = (c: JCard, seal: Seal) => !c.seal && !(seal === 'lit' && (c.suit === 'J' || isRedCourt(c)));
export const canTemper = (c: JCard) => c.suit !== 'J' && c.v < TEMPER_MAX;
export function serviceOk(J: Journey, s: Service, c: JCard): boolean {
  if (s === 'temper') return canTemper(c);
  if (s === 'retire') return J.deck.length > MIN_DECK;
  return canSeal(c, SERVICES[s].seal!);
}
/** What a service costs right now. A writ pays for an Illumination. */
export const priceOf = (J: Journey, s: Service) => (s === 'lit' && J.writs > 0 ? 0 : PRICES[s]);
export const canAfford = (J: Journey, s: Service) => J.place === 'town' && J.gold >= priceOf(J, s) && J.deck.some(c => serviceOk(J, s, c));

export function buyService(J: Journey, s: Service, cardId: number): boolean {
  const c = J.deck.find(x => x.id === cardId);
  if (!c || !canAfford(J, s) || !serviceOk(J, s, c)) return false;
  const cost = priceOf(J, s);
  if (s === 'lit' && J.writs > 0) J.writs--;
  J.gold -= cost; J.spent += cost;
  if (s === 'temper') c.v++;
  else if (s === 'retire') J.deck = J.deck.filter(x => x.id !== cardId);
  else { c.seal = SERVICES[s].seal; delete c.dmark; }
  return true;
}

/* ---------------- the dungeon ---------------- */
/** The dungeon mark a seal reads as on this card. */
function dungeonMark(c: JCard): Mark | null {
  if (c.dmark) return c.dmark;
  if (c.seal === 'gilt') return 'gild';
  if (c.seal === 'echo') return 'echo';
  if (c.seal === 'lit') {
    const d: Card = { id: 0, suit: c.suit, v: c.v };
    return isMon(d) ? 'marked' : isWeapon(d) ? 'hone' : isPotion(d) ? 'hallow' : null;
  }
  return null;
}
const sealOf = (m: Mark): Seal => (m === 'gild' ? 'gilt' : m === 'echo' ? 'echo' : 'lit');

export function toDungeon(J: Journey): Card[] {
  return J.deck.filter(inDungeon).map(c => {
    const d: Card = { id: c.id, suit: c.suit, v: c.v };
    const m = dungeonMark(c);
    if (m === 'gild') d.gild = true; else if (m === 'hone') d.serr = true; else if (m) d.mark = m;
    return d;
  });
}

/** Bring the dungeon's deck home: purged cards leave, bought cards join, marks become seals. */
function fromDungeon(J: Journey, G: Game): string[] {
  const lines: string[] = [];
  const went = new Set(J.deck.filter(inDungeon).map(c => c.id));
  const back = new Map(G.deck.map(c => [c.id, c]));
  const gone = J.deck.filter(c => went.has(c.id) && !back.has(c.id));
  if (gone.length) lines.push(`Left behind in the dark: ${gone.map(jName).join(', ')}.`);
  J.deck = J.deck.filter(c => !went.has(c.id) || back.has(c.id));
  const sealed: string[] = [];
  for (const c of J.deck) {
    const d = back.get(c.id);
    const m = d ? markOf(d) : null;
    if (!m) continue;
    if (c.dmark !== m && dungeonMark(c) !== m) sealed.push(`${jName(c)} ${SEALS[sealOf(m)].name}`);
    c.seal = sealOf(m); c.dmark = m;
  }
  if (sealed.length) lines.push(`Marked below: ${sealed.join(', ')}.`);
  const fresh = G.deck.filter(d => !J.deck.some(c => c.id === d.id));
  for (const d of fresh) {
    const m = markOf(d);
    J.deck.push({ id: d.id, suit: d.suit, v: d.v, ...(m ? { seal: sealOf(m), dmark: m } : {}) });
  }
  if (fresh.length) lines.push(`New to the deck: ${fresh.map(d => jName(d)).join(', ')}.`);
  J.uid = Math.max(J.uid, G.uid, ...J.deck.map(c => c.id + 1));
  return lines;
}

function enterDungeon(J: Journey) {
  const first = !J.dungeon;
  const G = J.dungeon ?? newGame(`${J.seed}-D`, false, true);
  G.deck = toDungeon(J);
  G.uid = Math.max(G.uid, J.uid);
  G.gold = J.gold;
  G.depth = DELVE_DEPTHS[J.season]; G.fi = 0; G.shop = null; G.summary = null; G.cause = '';
  G.hp = hpCap(G);
  G.log = [];
  startFloor(G);
  if (first) G.screen = 'starter';
  J.dungeon = G;
}

/* ---------------- the tower ---------------- */
const TOWER_IDS = 100000;
export function toTower(J: Journey, T: Tower): TCard[] {
  J.towerIn = {}; J.towerEchoes = [];
  T.uid = Math.max(T.uid, TOWER_IDS);
  const out: TCard[] = [];
  for (const c of J.deck.filter(inTower)) {
    const order = SUIT_ORDER[c.suit as StandardSuit], v = c.v + (c.seal === 'lit' ? TOWER_LIT : 0);
    out.push({ id: c.id, order, v });
    J.towerIn[c.id] = v;
    if (c.seal === 'echo') { const id = T.uid++; out.push({ id, order, v }); J.towerEchoes.push(id); }
  }
  return out;
}

const towerCards = (T: Tower) => [...T.deck, ...T.hand, ...T.resting, ...T.fallen, ...T.coffer];

/** Bring the company home: drills raise the shared card, recruits join the deck, Gilded cards that still stand are paid. */
function fromTower(J: Journey, T: Tower): string[] {
  const lines: string[] = [];
  const drilled: string[] = [], joined: string[] = [];
  for (const t of towerCards(T)) {
    if (t.cap || J.towerEchoes.includes(t.id)) continue;
    const c = J.deck.find(x => x.id === t.id);
    if (c && J.towerIn[t.id] != null) {
      const up = t.v - J.towerIn[t.id];
      if (up > 0) { c.v = Math.min(TEMPER_MAX, c.v + up); drilled.push(jName(c)); }
    } else if (!c) {
      const card: JCard = { id: J.uid++, suit: ORDERS[t.order].suit, v: Math.min(TEMPER_MAX, t.v) };
      J.deck.push(card); joined.push(jName(card));
    }
  }
  if (drilled.length) lines.push(`Drilled, and stronger everywhere now: ${drilled.join(', ')}.`);
  if (joined.length) lines.push(`Recruits who joined the deck: ${joined.join(', ')}.`);
  const down = new Set([...T.fallen, ...T.coffer].map(t => t.id));
  const paid = J.deck.filter(c => c.seal === 'gilt' && J.towerIn[c.id] != null && !down.has(c.id)).length;
  if (paid) { J.gold += paid * TOWER_GILT; lines.push(`Gilded cards still standing paid ${paid * TOWER_GILT} gold.`); }
  J.towerIn = {}; J.towerEchoes = [];
  return lines;
}

function enterTower(J: Journey) {
  const first = !J.tower;
  const T = J.tower ?? newTower(`${J.seed}-T`, false, 'choose');
  const captains = first ? [] : towerCards(T).filter(c => c.cap);
  T.deck = [...toTower(J, T), ...captains];
  T.hand = []; T.resting = []; T.fallen = []; T.coffer = [];
  if (!first) {
    // Stand at a finished camp under this season's act, then climb into it.
    T.floor = TOWER_ACTS.slice(0, J.season).reduce((n, a) => n + a.bosses.length, 0) - 1;
    T.camp = { muster: true, honours: [], honour: null, captains: [], captain: null, watches: 0, swift: false, recruits: [], freed: 0 };
    T.screen = 'camp'; T.cause = '';
    leaveCamp(T);
  }
  J.tower = T;
}

/* ---------------- outings ---------------- */
export const canEnter = (J: Journey, v: Venue) => J.place === 'town' && J.visits[v] === 'open';
export function enter(J: Journey, v: Venue): boolean {
  if (!canEnter(J, v)) return false;
  J.report = null;
  if (v === 'dungeon') enterDungeon(J);
  else if (v === 'tower') enterTower(J);
  else J.lab = newLab(J.seed, J.season, J.deck);
  J.place = v;
  return true;
}

function settle(J: Journey, venue: Venue, won: boolean, lines: string[]) {
  J.visits[venue] = won ? 'won' : 'lost';
  if (won) J.won++;
  else {
    J.lost++; J.candles--;
    lines.push(J.candles > 0 ? `A candle gutters out. ${J.candles} left.` : 'Your last candle gutters out.');
  }
  J.report = { venue, won, lines };
  J.place = J.candles > 0 ? 'town' : 'over';
}

/** The dungeon delve is over: `won` when the Lair fell and you walked out through the shop. */
export function leaveDungeon(J: Journey): boolean {
  const G = J.dungeon;
  if (J.place !== 'dungeon' || !G) return false;
  const won = G.screen !== 'dead';
  if (won && !(G.fi === 2 && (G.screen === 'shop' || G.screen === 'cleared' || G.screen === 'victory'))) return false;
  const before = J.gold;
  const lines = fromDungeon(J, G);
  J.gold = G.gold; G.shop = null;
  lines.unshift(won ? `Depth ${G.depth} is cleared. Your purse went from ${before} to ${J.gold} gold.` : `${G.cause || 'You fell'} on Depth ${G.depth}. They carried you home with ${J.gold} gold.`);
  settle(J, 'dungeon', won, lines);
  return true;
}

/** The tower act is over: won at the muster camp or the summit, lost when the company is routed. */
export function leaveTower(J: Journey): boolean {
  const T = J.tower;
  if (J.place !== 'tower' || !T) return false;
  const won = T.screen === 'summit' || (T.screen === 'camp' && !!T.camp?.muster);
  if (!won && T.screen !== 'lost') return false;
  const lines = fromTower(J, T);
  if (won) {
    J.gold += TOWER_STIPEND; J.writs++;
    lines.unshift(`${TOWER_ACTS[Math.min(J.season, TOWER_ACTS.length - 1)].name} is won. The orders send ${TOWER_STIPEND} gold and a writ of illumination.`);
  } else lines.unshift(`${T.cause || 'The company was routed'}. The survivors came down the stair.`);
  settle(J, 'tower', won, lines);
  return true;
}

function prizeCards(J: Journey): JCard[] {
  const r: Rng = mkRng(J.seed, 'prize', J.season);
  const suits = ['S', 'C', 'D', 'H'] as const;
  return Array.from({ length: 3 }, (_, i) => {
    const x = next(r), seal: Seal = i === 0 ? 'gilt' : x < 0.5 ? 'lit' : x < 0.8 ? 'gilt' : 'echo';
    const c: JCard = { id: 0, suit: suits[int(r, 0, 3)], v: int(r, 6, 10), seal };
    return c;
  });
}

/** The ring is walked. A win pays its hoard and offers a find. */
export function leaveLab(J: Journey): boolean {
  const F = J.lab;
  if (J.place !== 'labyrinth' || !F || !F.done) return false;
  const won = labWon(F), gold = labGold(F);
  J.gold += gold;
  const d = LAB_RINGS[Math.min(J.season, LAB_RINGS.length - 1)];
  const lines = [won ? `${F.score} Thread against ${d.target}. You carried out ${gold} gold${F.swept ? ' and reached the centre' : ''}.` : `${F.score} Thread, short of ${d.target}.${gold ? ` Gilded cards still paid ${gold} gold.` : ''}`];
  settle(J, 'labyrinth', won, lines);
  J.lab = null;
  if (won) { J.prizes = prizeCards(J); J.place = 'prize'; }
  return true;
}

/** Take one of the three prize cards into the deck, or none. */
export function takePrize(J: Journey, i: number | null): boolean {
  if (J.place !== 'prize' || !J.prizes) return false;
  if (i != null) {
    const p = J.prizes[i];
    if (!p) return false;
    const card: JCard = { ...p, id: J.uid++ };
    J.deck.push(card);
    J.report?.lines.push(`Found in the dark: the ${SEALS[card.seal!].name} ${jName(card)} joins the deck.`);
  }
  J.prizes = null; J.place = 'town';
  return true;
}

export const seasonDone = (J: Journey) => VENUES.every(v => J.visits[v] !== 'open');
/** Turn the season once all three venues are visited. After the last season the journey is won. */
export function turnSeason(J: Journey): boolean {
  if (J.place !== 'town' || !seasonDone(J)) return false;
  J.report = null;
  if (J.season >= SEASONS.length - 1) { J.place = 'won'; return true; }
  J.season++;
  J.visits = { dungeon: 'open', tower: 'open', labyrinth: 'open' };
  return true;
}

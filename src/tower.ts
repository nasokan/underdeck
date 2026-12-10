// Overdeck: pure rules for the tower mode. No DOM here: functions mutate a Tower and return events the UI animates.
// A turn is: act (play or rest) -> optional mend -> optional rallied play -> the boss hits -> pay -> draw.
// Between bosses the climb stops at a camp: one honour, then watches spent on the company.
import {
  BOONS, BOON_KEYS, BoonKey, CAPTAIN_V, CLERIC_BIG, CORRODE_MAX, DRAW, DRILL, HAND_SIZE, HIDE, HOSPICE, MAX_V, MIN_V, NARROW_MAX, ORDERS, ORDER_KEYS, Order, RARE_FROM, RECRUIT_MAX, RECRUIT_MIN,
  REGROW, RULES, RuleKey, SHIELDWALL, SPEARHEAD, STAR_MIN, STAR_PER_CARD, TEND, TOWER_BOSSES, TOWER_FLOORS, TowerBoss, WARRIOR_BONUS, WATCHES, actOf, isActEnd,
} from './tower-data';
import { Rng, int, mkRng, next, pickN, shuffle } from './rng';

export interface TCard { id: number; order: Order; v: number; cap?: boolean }
/** act: play or rest. extra: a Bard's rallied play of one card, or pass. mend: choose fallen cards. pay: give up cards for the hit. */
export type Phase = 'act' | 'extra' | 'mend' | 'pay';
type After = 'defeat' | 'extra' | 'attack';
/** banner: choosing the lead order before the first floor. */
export type TowerScreen = 'banner' | 'climb' | 'camp' | 'lost' | 'summit';

export interface Camp {
  /** A muster follows each act's last boss: every fallen card returns and a captain joins. */
  muster: boolean;
  honours: BoonKey[]; honour: BoonKey | null;
  captains: Order[]; captain: Order | null;
  watches: number; swift: boolean;
  recruits: { order: Order; v: number; taken: boolean }[];
  /** Fallen cards that came back for free on arrival. */
  freed: number;
}

export interface Tower {
  version: 2; seed: string; daily: boolean; screen: TowerScreen;
  /** The order whose banner leads the climb. It grants one perk and its honours are offered more often. */
  lead: Order | null;
  /** 0-based index into TOWER_BOSSES. During a camp it is the floor just cleared. */
  floor: number; phase: Phase; turn: number;
  /** deck[0] is the top card. `seen` counts how many top cards the player knows, from mending. */
  deck: TCard[]; seen: number; hand: TCard[]; resting: TCard[]; fallen: TCard[];
  /** Cards a Tithe has taken. They join the Fallen pile when that boss falls. */
  coffer: TCard[];
  boss: { dmg: number; step: number; p2: boolean; turns: number; plays: number };
  /** `guard` blocks the next hit only. `held` guard stays until a hit uses it. */
  guard: number; held: number; warriors: number; restedLast: boolean;
  /** Rallied plays granted this turn, and whether a Rousing Chorus is waiting on the next play. */
  rallies: number; chorus: boolean;
  /** Once-a-fight effects already used. */
  fight: { litany: boolean; shard: boolean; overture: boolean };
  /** Fallen cards still to return in the mend phase, how many of them go to the hand, and what follows. */
  mendsOwed: number; mendHand: number; after: After; lastShape: Shape | null;
  /** Damage still to pay in the pay phase. */
  owed: number;
  decreeStart: number; lostCards: number; glory: number; boons: BoonKey[];
  /** Extra rules in force on every floor, beside the boss's own. */
  mods: RuleKey[];
  camp: Camp | null; uid: number; log: string[]; cause: string;
  /** A stand-in boss for tests and staging. It replaces the roster's boss on every floor. */
  dummy?: TowerBoss;
}

export type TEv =
  | { t: 'play'; ids: number[]; dmg: number; guard: number; shape: Shape }
  | { t: 'draw'; n: number }
  | { t: 'mend'; ids: number[] }
  | { t: 'rest'; ids: number[] }
  | { t: 'hit'; dmg: number; blocked: number }
  | { t: 'riposte'; dmg: number }
  | { t: 'shard' }
  | { t: 'fall'; ids: number[] }
  | { t: 'phase'; name: string }
  | { t: 'down'; floor: number; glory: number }
  | { t: 'camp' }
  | { t: 'boon'; boon: BoonKey }
  | { t: 'lost' }
  | { t: 'summit' };

export type Shape = 'single' | 'banner' | 'party';
export interface Preview {
  ok: boolean; why: string; shape: Shape | null;
  /** `guard` is all the guard this play adds; `held` is the part of it that stays until used. */
  dmg: number; guard: number; held: number; mend: number; draw: number; extra: boolean;
  /** True when this play brings the boss down. */
  kills: boolean;
  /** What the boss would deal after this play's guard, if it survives. */
  hit: number;
}

export const has = (T: Tower, k: BoonKey) => T.boons.includes(k);
export const bossOf = (T: Tower): TowerBoss => T.dummy ?? TOWER_BOSSES[Math.min(T.floor, TOWER_FLOORS - 1)];
const phaseOf = (T: Tower) => { const b = bossOf(T); return T.boss.p2 && b.phase2 ? b.phase2 : b; };
export const bossName = (T: Tower) => { const b = bossOf(T); return T.boss.p2 && b.phase2 ? b.phase2.name : b.name; };
/** A rule's sentence for a boss phase. Wrath names how fast that boss's hit grows. */
export const ruleText = (p: { rule: RuleKey; climb?: number }) => (p.rule === 'wrath' ? `Its hit grows by ${p.climb ?? 1} every turn.` : RULES[p.rule].text);
/** The current rule with the boss's own name for it. */
export const ruleOf = (T: Tower) => { const p = phaseOf(T); return { key: p.rule, name: p.ruleName ?? RULES[p.rule].name, text: ruleText(p) }; };
export const bossLeft = (T: Tower) => Math.max(0, bossOf(T).hp - T.boss.dmg);
/** Every rule in force this turn: the boss's current one, then any standing modifiers. */
export const activeRules = (T: Tower): RuleKey[] => [phaseOf(T).rule, ...T.mods];
export const hasRule = (T: Tower, k: RuleKey) => activeRules(T).includes(k);
export const handSize = (T: Tower) => HAND_SIZE + (has(T, 'marching') ? 1 : 0) - (hasRule(T, 'press') ? 1 : 0);
export const drawCount = (T: Tower) => Math.max(0, DRAW - (hasRule(T, 'famine') ? 1 : 0));
export const warriorBonus = (T: Tower) => (has(T, 'whetstone') ? WARRIOR_BONUS + 1 : WARRIOR_BONUS);
export const restCount = (T: Tower) => Math.min(T.fallen.length, has(T, 'secondwind') ? 2 : 1);
export const maxRallies = (T: Tower) => (has(T, 'encore') ? 2 : 1);
export const cardLabel = (c: TCard) => (c.cap ? ORDERS[c.order].captain : `${ORDERS[c.order].one} ${c.v}`);
/** What a card counts for when it is given up to a hit. */
export const payWorth = (T: Tower, c: TCard) => c.v + (has(T, 'ribbon') && c.v <= CORRODE_MAX ? 2 : 0);
export const handWorth = (T: Tower) => T.hand.reduce((n, c) => n + payWorth(T, c), 0);
/** Everyone still with the company: not fallen and not in a coffer. */
export const company = (T: Tower) => [...T.deck, ...T.hand, ...T.resting];
const sum = (cs: TCard[]) => cs.reduce((n, c) => n + c.v, 0);
function log(T: Tower, t: string) { T.log.unshift(t); T.log.length = Math.min(T.log.length, 40); }

/** The order a Decree forbids, or the only one Borrowed light allows, this turn. */
const namedOrder = (T: Tower): Order | null => (hasRule(T, 'decree') || hasRule(T, 'borrowed') ? ORDER_KEYS[(T.decreeStart + T.floor + T.boss.step) % ORDER_KEYS.length] : null);
/** The hit `ahead` turns from now, before guard, if your hand held `cards` cards when it landed. */
function strike(T: Tower, ahead: number, cards: number): number {
  const p = phaseOf(T), step = T.boss.step + ahead;
  if (hasRule(T, 'starcount')) return Math.max(STAR_MIN, STAR_PER_CARD * cards);
  return p.hits[step % p.hits.length] + (hasRule(T, 'wrath') ? step * (p.rule === 'wrath' ? p.climb ?? 1 : 1) : 0);
}
/** What the boss will do this turn. `named` is the order a Decree forbids or Borrowed light allows. */
export function intent(T: Tower): { dmg: number; named: Order | null } {
  return { dmg: strike(T, 0, T.hand.length), named: namedOrder(T) };
}
/** The next few hits after this one, for the intent panel. Empty when the hit depends on your hand. */
export function upcoming(T: Tower, n = 2): number[] {
  return hasRule(T, 'starcount') ? [] : Array.from({ length: n }, (_, k) => strike(T, k + 1, 0));
}
/** The orders a Decree or Borrowed light will name on the next turns. */
export function upcomingNamed(T: Tower, n = 2): Order[] {
  return namedOrder(T) ? Array.from({ length: n }, (_, k) => ORDER_KEYS[(T.decreeStart + T.floor + T.boss.step + k + 1) % ORDER_KEYS.length]) : [];
}

/** Start a climb. With lead 'choose' it opens on the banner screen; tests and sims pass an order or null to start at once. */
export function newTower(seed: string, daily = false, lead: Order | null | 'choose' = null): Tower {
  const deck: TCard[] = [];
  let id = 1;
  for (const order of ORDER_KEYS) for (let v = MIN_V; v <= MAX_V; v++) deck.push({ id: id++, order, v });
  const T: Tower = {
    version: 2, seed, daily, screen: 'banner', lead: null, floor: 0, phase: 'act', turn: 1,
    deck, seen: 0, hand: [], resting: [], fallen: [], coffer: [], boss: { dmg: 0, step: 0, p2: false, turns: 0, plays: 0 },
    guard: 0, held: 0, warriors: 0, restedLast: false, rallies: 0, chorus: false, fight: { litany: false, shard: false, overture: false },
    mendsOwed: 0, mendHand: 0, after: 'attack', lastShape: null, owed: 0,
    decreeStart: int(mkRng(seed, 'tower', 'decree'), 0, ORDER_KEYS.length - 1), lostCards: 0, glory: 0, boons: [], mods: [],
    camp: null, uid: id, log: [], cause: '',
  };
  if (lead !== 'choose') raiseBanner(T, lead);
  return T;
}

/** Choose the lead order and enter the first floor. */
export function raiseBanner(T: Tower, lead: Order | null): TEv[] {
  if (T.screen !== 'banner') return [];
  T.lead = lead; T.screen = 'climb';
  if (lead) log(T, `The ${ORDERS[lead].name} lead the climb. ${ORDERS[lead].lead}: ${ORDERS[lead].leadDesc}`);
  const n = beginFight(T);
  log(T, `You enter the ${bossOf(T).floor}. ${bossOf(T).name} bars the stair.`);
  return [{ t: 'draw', n }];
}

/** A new floor: everyone who has not fallen is shuffled together and a fresh hand is drawn. */
function beginFight(T: Tower): number {
  const all = company(T).sort((a, b) => a.id - b.id);
  T.deck = shuffle(mkRng(T.seed, 'tower', 'floor', T.floor), all);
  T.hand = []; T.resting = []; T.seen = 0;
  T.boss = { dmg: 0, step: 0, p2: false, turns: 0, plays: 0 };
  T.guard = 0; T.held = T.lead === 'P' ? SHIELDWALL : 0;
  T.warriors = has(T, 'firstblood') ? 1 : 0;
  T.rallies = 0; T.chorus = false; T.fight = { litany: false, shard: false, overture: false };
  T.restedLast = false; T.phase = 'act'; T.owed = 0; T.mendsOwed = 0; T.mendHand = 0; T.lastShape = null;
  return draw(T, handSize(T));
}

function draw(T: Tower, n: number): number {
  let k = 0;
  const cap = handSize(T);
  while (k < n && T.hand.length < cap && T.deck.length) { T.hand.push(T.deck.shift()!); T.seen = Math.max(0, T.seen - 1); k++; }
  return k;
}

/** Whether a card's own damage is cancelled by a rule this turn. Effects are never cancelled here.
 *  `breach` is true for a Warrior banner of three or more under the Breach Horn. */
export function cancelled(T: Tower, c: TCard, breach = false): boolean {
  if (c.order === 'W' && (c.cap || breach)) return false;
  if (hasRule(T, 'corrode') && c.v <= CORRODE_MAX) return true;
  if (hasRule(T, 'decree') && c.order === namedOrder(T)) return true;
  if (hasRule(T, 'borrowed') && c.order !== namedOrder(T)) return true;
  return false;
}
/** Whether an order's effect is switched off. */
export const muted = (T: Tower, o: Order) => o === 'B' && hasRule(T, 'silence');

/** What playing these hand cards would do. Changes nothing; the UI and the bots both read it. */
export function preview(T: Tower, ids: number[]): Preview {
  const none: Preview = { ok: false, why: '', shape: null, dmg: 0, guard: 0, held: 0, mend: 0, draw: 0, extra: false, kills: false, hit: 0 };
  if (T.screen !== 'climb' || (T.phase !== 'act' && T.phase !== 'extra')) return { ...none, why: 'You cannot play right now.' };
  const cards = ids.map(id => T.hand.find(c => c.id === id));
  if (!ids.length) return { ...none, why: 'Choose one card, several of one order, or one from each order.' };
  if (cards.some(c => !c) || new Set(ids).size !== ids.length) return { ...none, why: 'Those cards are not in your hand.' };
  const cs = cards as TCard[];
  if (T.phase === 'extra' && cs.length > 1) return { ...none, why: 'A rally sends one more card, not a banner.' };
  const orders = new Set(cs.map(c => c.order));
  const shape: Shape | null = cs.length === 1 ? 'single' : orders.size === 1 ? 'banner' : cs.length === ORDER_KEYS.length && orders.size === ORDER_KEYS.length ? 'party' : null;
  if (!shape) return { ...none, why: 'Play one card, a banner of one order, or a full party of one from each order.' };
  if (hasRule(T, 'narrow') && cs.length > NARROW_MAX) return { ...none, why: `${RULES.narrow.name}: no more than ${NARROW_MAX} cards in one play.` };
  const breach = has(T, 'breach') && shape === 'banner' && cs[0].order === 'W' && cs.length >= 3;
  const live = cs.filter(c => !cancelled(T, c, breach));
  let dmg = sum(live);
  if (live.some(c => c.order === 'W')) dmg += warriorBonus(T) * T.warriors;
  if (dmg > 0 && shape === 'banner' && has(T, 'colour')) dmg += 2 * (cs.length - 1);
  if (shape === 'party' && has(T, 'charter')) dmg *= 2;
  if (dmg > 0 && T.chorus) dmg += 3;
  if (dmg > 0 && T.lead === 'W' && T.boss.plays === 0) dmg += SPEARHEAD;
  if (hasRule(T, 'hide')) dmg = Math.max(0, dmg - HIDE);
  const pal = cs.filter(c => c.order === 'P'), guard = sum(pal), held = sum(pal.filter(c => c.cap));
  const clerics = cs.filter(c => c.order === 'C');
  const mend = Math.min(T.fallen.length, clerics.reduce((n, c) => n + (c.cap ? 3 : c.v >= (has(T, 'hospital') ? 4 : CLERIC_BIG) ? 2 : 1), 0));
  const bards = muted(T, 'B') ? [] : cs.filter(c => c.order === 'B');
  const draws = bards.reduce((n, c) => n + (c.cap ? 2 : 1), 0) + (bards.length && T.lead === 'B' && !T.fight.overture ? 1 : 0);
  const kills = dmg >= bossLeft(T);
  const left = T.hand.length - cs.length, kept = left + Math.min(draws, T.deck.length, Math.max(0, handSize(T) - left));
  return { ok: true, why: '', shape, dmg, guard, held, mend, draw: draws, extra: bards.length > 0 && T.rallies < maxRallies(T), kills, hit: Math.max(0, strike(T, 0, kept) - T.guard - T.held - guard) };
}

const SHAPE_NAME: Record<Shape, string> = { single: '', banner: 'A banner of ', party: 'A full party of ' };

/** A two-phase boss changes the moment its health reaches the mark. Its new pattern starts from the top. */
function checkPhase(T: Tower, ev: TEv[]) {
  const b = bossOf(T);
  if (!b.phase2 || T.boss.p2 || bossLeft(T) <= 0 || bossLeft(T) > b.hp * b.phase2.at) return;
  T.boss.p2 = true; T.boss.step = 0;
  ev.push({ t: 'phase', name: b.phase2.name });
  log(T, `${b.name} changes: ${b.phase2.name}. ${b.phase2.ruleName ?? RULES[b.phase2.rule].name}: ${ruleText(b.phase2)}`);
}

export function play(T: Tower, ids: number[]): TEv[] {
  const p = preview(T, ids);
  if (!p.ok) return [];
  const ev: TEv[] = [];
  const cs = ids.map(id => T.hand.find(c => c.id === id)!);
  const rallying = !muted(T, 'B') && cs.some(c => c.order === 'B');
  T.hand = T.hand.filter(c => !ids.includes(c.id));
  T.resting.push(...cs);
  T.restedLast = false;
  T.boss.dmg += p.dmg; T.boss.plays++;
  T.guard += p.guard - p.held; T.held += p.held;
  T.warriors += cs.filter(c => c.order === 'W').reduce((n, c) => n + (c.cap ? 2 : 1), 0);
  T.lastShape = p.shape;
  T.chorus = rallying && has(T, 'chorus');
  if (rallying) T.fight.overture = true;
  if (p.extra) T.rallies++;
  ev.push({ t: 'play', ids, dmg: p.dmg, guard: p.guard, shape: p.shape! });
  log(T, `${SHAPE_NAME[p.shape!]}${cs.map(cardLabel).join(', ')}: ${p.dmg} damage${p.guard ? `, ${p.guard} guard` : ''}.`);
  if (p.draw) { const n = draw(T, p.draw); if (n) ev.push({ t: 'draw', n }); }
  if (!p.kills) checkPhase(T, ev);
  T.after = p.kills ? 'defeat' : p.extra && T.hand.length ? 'extra' : 'attack';
  T.mendsOwed = p.mend;
  const hospitaller = cs.some(c => c.order === 'C' && c.cap);
  T.mendHand = !p.mend ? 0 : hospitaller ? p.mend : has(T, 'litany') && !T.fight.litany ? 1 : 0;
  if (T.mendHand && !hospitaller) T.fight.litany = true;
  if (T.mendsOwed > 0) { T.phase = 'mend'; return ev; }
  return proceed(T, ev);
}

/** Return the chosen fallen cards. They go to the top of the deck, the first id drawn first.
 *  With a Litany or the Hospitaller the first of them go straight to the hand while it has room. */
export function mend(T: Tower, ids: number[]): TEv[] {
  if (T.screen !== 'climb' || T.phase !== 'mend') return [];
  if (ids.length !== T.mendsOwed || new Set(ids).size !== ids.length) return [];
  const found = ids.map(id => T.fallen.find(c => c.id === id));
  if (found.some(c => !c)) return [];
  const cs = found as TCard[];
  T.fallen = T.fallen.filter(c => !ids.includes(c.id));
  const toHand: TCard[] = [], toDeck: TCard[] = [];
  cs.forEach((c, i) => (i < T.mendHand && T.hand.length + toHand.length < handSize(T) ? toHand : toDeck).push(c));
  T.hand.push(...toHand);
  T.deck.unshift(...toDeck);
  T.seen += toDeck.length;
  T.mendsOwed = 0; T.mendHand = 0;
  log(T, `Mended: ${[toHand.length ? `${toHand.map(cardLabel).join(' and ')} to your hand` : '', toDeck.length ? `${toDeck.map(cardLabel).join(', then ')} will be drawn next` : ''].filter(Boolean).join('; ')}.`);
  return proceed(T, [{ t: 'mend', ids }]);
}

/** Decline a Bard's rallied play. */
export function pass(T: Tower): TEv[] {
  if (T.screen !== 'climb' || T.phase !== 'extra') return [];
  T.after = 'attack';
  return proceed(T, []);
}

export const canRest = (T: Tower) => T.screen === 'climb' && T.phase === 'act' && !T.restedLast && T.fallen.length > 0;

/** Play nothing: take fallen cards back into your hand (one, or two with Second Wind), then take the hit. */
export function rest(T: Tower, ids: number[]): TEv[] {
  if (!canRest(T) || ids.length !== restCount(T) || new Set(ids).size !== ids.length) return [];
  const cs = ids.map(id => T.fallen.find(x => x.id === id));
  if (cs.some(c => !c)) return [];
  T.fallen = T.fallen.filter(x => !ids.includes(x.id));
  T.hand.push(...(cs as TCard[]));
  T.restedLast = true;
  T.after = 'attack';
  log(T, `You rest. ${(cs as TCard[]).map(cardLabel).join(' and ')} ${ids.length > 1 ? 'return' : 'returns'} to your hand.`);
  return proceed(T, [{ t: 'rest', ids }]);
}

function proceed(T: Tower, ev: TEv[]): TEv[] {
  if (T.after === 'defeat') return defeat(T, ev);
  if (T.after === 'extra') { T.phase = 'extra'; return ev; }
  return attack(T, ev);
}

function attack(T: Tower, ev: TEv[]): TEv[] {
  const hit = intent(T).dmg;
  const byGuard = Math.min(hit, T.guard), spare = T.guard - byGuard;
  const byHeld = Math.min(hit - byGuard, T.held), need = hit - byGuard - byHeld;
  T.held -= byHeld;
  // Tower Shield: half of the guard this hit did not use is held for later.
  if (has(T, 'towershield')) T.held += Math.floor(spare / 2);
  T.guard = 0;
  if (spare > 0 && has(T, 'riposte')) {
    T.boss.dmg += spare;
    ev.push({ t: 'riposte', dmg: spare });
    log(T, `Riposte: ${spare} spare guard strikes ${bossName(T)}.`);
    if (bossLeft(T) <= 0) return defeat(T, ev);
    checkPhase(T, ev);
  }
  ev.push({ t: 'hit', dmg: need, blocked: hit - need });
  if (need === 0) {
    log(T, `${bossName(T)} strikes for ${hit}. Your guard takes all of it.`);
    if (hit > 0 && has(T, 'standing') && draw(T, 1)) ev.push({ t: 'draw', n: 1 });
    return endTurn(T, ev);
  }
  if (handWorth(T) < need) {
    if (has(T, 'dawnshard') && !T.fight.shard) {
      T.fight.shard = true;
      ev.push({ t: 'shard' });
      log(T, `${bossName(T)} strikes for ${need} and your hand cannot answer. The Dawn Shard takes the blow whole.`);
      return endTurn(T, ev);
    }
    log(T, `${bossName(T)} strikes for ${need} and your hand cannot answer.`);
    return lose(T, ev, `Overrun by ${bossName(T)}`);
  }
  log(T, `${bossName(T)} strikes for ${hit}${hit - need ? `, ${hit - need} blocked` : ''}. Give up ${need} or more.`);
  T.phase = 'pay'; T.owed = need;
  return ev;
}

/** Stoop: a payment must include a card of the highest value in hand. */
export function paymentAllowed(T: Tower, ids: number[]): boolean {
  if (!hasRule(T, 'stoop') || !T.hand.length) return true;
  const top = Math.max(...T.hand.map(c => c.v));
  return ids.some(id => T.hand.find(c => c.id === id)?.v === top);
}

/** Give up hand cards worth at least the damage owed. Overpaying is allowed and wasted. */
export function pay(T: Tower, ids: number[]): TEv[] {
  if (T.screen !== 'climb' || T.phase !== 'pay' || new Set(ids).size !== ids.length) return [];
  const found = ids.map(id => T.hand.find(c => c.id === id));
  if (found.some(c => !c)) return [];
  const cs = found as TCard[];
  if (cs.reduce((n, c) => n + payWorth(T, c), 0) < T.owed || !paymentAllowed(T, ids)) return [];
  T.hand = T.hand.filter(c => !ids.includes(c.id));
  (hasRule(T, 'tithe') ? T.coffer : T.fallen).push(...cs);
  T.lostCards += ids.length;
  T.owed = 0;
  log(T, `${hasRule(T, 'tithe') ? 'Taken to the coffer' : 'Fallen'}: ${cs.map(cardLabel).join(', ')}.`);
  return endTurn(T, [{ t: 'fall', ids }]);
}

/** The boss has struck. Its end-of-turn rules resolve, then you draw. */
function endTurn(T: Tower, ev: TEv[]): TEv[] {
  T.owed = 0;
  if (hasRule(T, 'toll') && T.deck.length) {
    const c = T.deck.shift()!; T.seen = Math.max(0, T.seen - 1);
    T.fallen.push(c); T.lostCards++;
    ev.push({ t: 'fall', ids: [c.id] });
    log(T, `${RULES.toll.name}: ${cardLabel(c)} falls from the top of your deck.`);
  }
  if (hasRule(T, 'regrow') && T.boss.dmg > 0) {
    const n = Math.min(REGROW, T.boss.dmg); T.boss.dmg -= n;
    log(T, `${bossName(T)} recovers ${n} health.`);
  }
  T.boss.step++; T.boss.turns++; T.turn++; T.phase = 'act'; T.rallies = 0; T.chorus = false;
  const n = draw(T, drawCount(T));
  if (n) ev.push({ t: 'draw', n });
  if (!T.hand.length && !canRest(T)) return lose(T, ev, 'No one left to send');
  return ev;
}

/** True when the boss fell at or under its par turns. A swift win earns one more watch at camp. */
export const swift = (T: Tower) => T.boss.turns + 1 <= bossOf(T).par;
/** Glory for the boss just beaten: the floor, speed against par, a small Fallen pile, and how the last blow landed. */
export function gloryFor(T: Tower): number {
  const b = bossOf(T);
  return 10 * (T.floor + 1) + 5 * Math.max(0, b.par - (T.boss.turns + 1)) + Math.max(0, 10 - 2 * (T.fallen.length + T.coffer.length)) + (T.lastShape === 'party' ? 10 : T.lastShape === 'banner' ? 5 : 0);
}

function defeat(T: Tower, ev: TEv[]): TEv[] {
  const b = bossOf(T), g = gloryFor(T), fast = swift(T);
  T.glory += g;
  ev.push({ t: 'down', floor: T.floor, glory: g });
  log(T, `${bossName(T)} falls. The ${b.floor} is yours. ${g} Glory.`);
  if (T.coffer.length) { log(T, `The coffer breaks open: ${T.coffer.length} of your company lie among the fallen.`); T.fallen.push(...T.coffer); T.coffer = []; }
  // Everyone who is not fallen regroups. They are shuffled when the next floor begins.
  T.deck.push(...T.hand, ...T.resting);
  T.hand = []; T.resting = []; T.seen = 0;
  T.guard = 0; T.held = 0; T.warriors = 0; T.owed = 0; T.mendsOwed = 0; T.restedLast = false; T.phase = 'act';
  if (T.floor >= TOWER_FLOORS - 1) { T.screen = 'summit'; ev.push({ t: 'summit' }); return ev; }
  T.camp = makeCamp(T, fast);
  T.screen = 'camp';
  ev.push({ t: 'camp' });
  return ev;
}

/* ---------------- camp ---------------- */
const strongestFirst = (cs: TCard[]) => [...cs].sort((a, b) => b.v - a.v || a.id - b.id);
function weighted<K>(r: Rng, pool: K[], weight: (k: K) => number, n: number): K[] {
  const left = [...pool], out: K[] = [];
  while (out.length < n && left.length) {
    let x = next(r) * left.reduce((s, k) => s + weight(k), 0), i = 0;
    while (i < left.length - 1 && (x -= weight(left[i])) >= 0) i++;
    out.push(left.splice(i, 1)[0]);
  }
  return out;
}
function comeBack(T: Tower, cs: TCard[]) { T.fallen = T.fallen.filter(c => !cs.includes(c)); T.deck.push(...cs); }

function makeCamp(T: Tower, fast: boolean): Camp {
  const r = mkRng(T.seed, 'tower', 'camp', T.floor);
  const muster = isActEnd(T.floor);
  const free = muster ? T.fallen.length : Math.min(T.fallen.length, (has(T, 'vigil') ? 1 : 0) + (T.lead === 'C' ? HOSPICE : 0));
  const back = strongestFirst(T.fallen).slice(0, free);
  comeBack(T, back);
  if (back.length) log(T, muster ? `Muster: all ${back.length} of your fallen return to the company.` : `${back.map(cardLabel).join(' and ')} ${back.length > 1 ? 'return' : 'returns'} to the company.`);
  const pool = BOON_KEYS.filter(k => !has(T, k) && (!BOONS[k].rare || T.floor + 1 >= RARE_FROM));
  const honours = weighted(r, pool, k => (T.lead && BOONS[k].order === T.lead ? 2 : 1), 3);
  const owned = new Set(company(T).concat(T.fallen).filter(c => c.cap).map(c => c.order));
  const captains = muster ? pickN(r, ORDER_KEYS.filter(o => !owned.has(o)), 3) : [];
  const recruits = Array.from({ length: 3 }, () => ({ order: ORDER_KEYS[int(r, 0, ORDER_KEYS.length - 1)], v: int(r, RECRUIT_MIN, RECRUIT_MAX), taken: false }));
  return { muster, honours, honour: null, captains, captain: null, watches: WATCHES + (has(T, 'ledger') ? 1 : 0) + (fast ? 1 : 0), swift: fast, recruits, freed: back.length };
}

const atCamp = (T: Tower) => (T.screen === 'camp' ? T.camp : null);

/** Take one of the offered honours. */
export function campHonour(T: Tower, k: BoonKey): TEv[] {
  const c = atCamp(T);
  if (!c || c.honour || !c.honours.includes(k)) return [];
  c.honour = k; T.boons.push(k);
  if (k === 'ledger') c.watches++;
  log(T, `Honour taken: ${BOONS[k].name}.`);
  return [{ t: 'boon', boon: k }];
}

/** At a muster, one captain joins the company. */
export function campCaptain(T: Tower, o: Order): TEv[] {
  const c = atCamp(T);
  if (!c || c.captain || !c.captains.includes(o)) return [];
  c.captain = o;
  T.deck.push({ id: T.uid++, order: o, v: CAPTAIN_V, cap: true });
  log(T, `${ORDERS[o].captain} joins the company.`);
  return [{ t: 'draw', n: 1 }];
}

/** One watch: up to three fallen cards of your choice return to the company. */
export function campTend(T: Tower, ids: number[]): TEv[] {
  const c = atCamp(T);
  if (!c || c.watches < 1 || !ids.length || ids.length > TEND || new Set(ids).size !== ids.length) return [];
  const cs = ids.map(id => T.fallen.find(x => x.id === id));
  if (cs.some(x => !x)) return [];
  comeBack(T, cs as TCard[]); c.watches--;
  log(T, `Tended: ${(cs as TCard[]).map(cardLabel).join(', ')} ${ids.length > 1 ? 'rejoin' : 'rejoins'} the company.`);
  return [{ t: 'mend', ids }];
}

export const canDrill = (c: TCard) => !c.cap && c.v < MAX_V;
/** One watch: raise one card's value by 2, up to 10. */
export function campDrill(T: Tower, id: number): TEv[] {
  const c = atCamp(T), card = T.deck.find(x => x.id === id);
  if (!c || c.watches < 1 || !card || !canDrill(card)) return [];
  const was = cardLabel(card);
  card.v = Math.min(MAX_V, card.v + DRILL); c.watches--;
  log(T, `Drilled: ${was} is now ${cardLabel(card)}.`);
  return [{ t: 'mend', ids: [id] }];
}

/** One watch: one of the three recruits at this camp joins the company. */
export function campRecruit(T: Tower, i: number): TEv[] {
  const c = atCamp(T), rec = c?.recruits[i];
  if (!c || c.watches < 1 || !rec || rec.taken) return [];
  rec.taken = true; c.watches--;
  const card: TCard = { id: T.uid++, order: rec.order, v: rec.v };
  T.deck.push(card);
  log(T, `Recruited: ${cardLabel(card)} joins the company.`);
  return [{ t: 'draw', n: 1 }];
}

/** The honour and the captain must be chosen before the climb goes on. Watches may be left unspent. */
export const campDone = (T: Tower) => !!T.camp && (!!T.camp.honour || !T.camp.honours.length) && (!!T.camp.captain || !T.camp.captains.length);

/** Break camp and climb to the next floor. */
export function leaveCamp(T: Tower): TEv[] {
  if (T.screen !== 'camp' || !campDone(T)) return [];
  T.camp = null; T.screen = 'climb';
  T.floor++; T.turn++;
  const n = beginFight(T);
  if (actOf(T.floor) !== actOf(T.floor - 1)) log(T, 'A new part of the tower opens above you.');
  log(T, `You climb to the ${bossOf(T).floor}. ${bossOf(T).name} waits.`);
  const ev: TEv[] = [{ t: 'draw', n }];
  if (!T.hand.length && !canRest(T)) return lose(T, ev, 'No one left to send');
  return ev;
}

function lose(T: Tower, ev: TEv[], cause: string): TEv[] {
  T.screen = 'lost'; T.cause = cause;
  ev.push({ t: 'lost' });
  return ev;
}

/** The cheapest way to pay a hit: fewest points given up, then fewest cards. Used by the bots and the UI's suggestion. */
export function cheapestPayment(T: Tower): number[] {
  let best: { ids: number[]; loss: number } | null = null;
  const h = T.hand, n = h.length;
  for (let mask = 1; mask < 1 << n; mask++) {
    let worth = 0, loss = 0; const ids: number[] = [];
    for (let i = 0; i < n; i++) if (mask & (1 << i)) { worth += payWorth(T, h[i]); loss += h[i].v; ids.push(h[i].id); }
    if (worth < T.owed || !paymentAllowed(T, ids)) continue;
    if (!best || loss < best.loss || (loss === best.loss && ids.length < best.ids.length)) best = { ids, loss };
  }
  return best?.ids ?? [];
}

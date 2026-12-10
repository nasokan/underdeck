// Overdeck: pure rules for the tower mode. No DOM here: functions mutate a Tower and return events the UI animates.
// A turn is: act (play or rest) -> optional mend -> optional extra play -> the boss hits -> pay -> draw.
// Between bosses the climb stops at a camp, where spoils and a camp action are chosen.
import {
  BOONS, BOON_KEYS, BoonKey, CAPTAIN_V, CLERIC_BIG, CORRODE_MAX, DRAW, HAND_SIZE, HIDE, MAX_BOONS, MAX_V, MIN_V, NARROW_MAX, ORDERS, ORDER_KEYS, Order, REGROW, RULES, RuleKey, STAR_PER_CARD,
  TEND, TOWER_BOSSES, TOWER_FLOORS, TowerBoss, WARRIOR_BONUS, actOf, isActEnd,
} from './tower-data';
import { int, mkRng, pickN, shuffle } from './rng';

export interface TCard { id: number; order: Order; v: number; cap?: boolean }
/** act: play or rest. extra: a Bard's second play, or pass. mend: choose fallen cards. pay: give up cards for the hit. */
export type Phase = 'act' | 'extra' | 'mend' | 'pay';
type After = 'defeat' | 'extra' | 'attack';
export type TowerScreen = 'climb' | 'camp' | 'lost' | 'summit';

export type CampOption =
  | { kind: 'boon'; boon: BoonKey }
  | { kind: 'tend'; n: number }
  | { kind: 'recruit'; order: Order };
export interface CampGroup { title: string; note: string; options: CampOption[]; picked: number | null }
export interface Camp { groups: CampGroup[] }

export interface Tower {
  version: 2; seed: string; daily: boolean; screen: TowerScreen;
  /** 0-based index into TOWER_BOSSES. During a camp it is the floor just cleared. */
  floor: number; phase: Phase; turn: number;
  /** deck[0] is the top card. `seen` counts how many top cards the player knows, from mending. */
  deck: TCard[]; seen: number; hand: TCard[]; resting: TCard[]; fallen: TCard[];
  /** Cards a Tithe has taken. They join the Fallen pile when that boss falls. */
  coffer: TCard[];
  boss: { dmg: number; step: number; p2: boolean; turns: number; plays: number };
  guard: number; warriors: number; restedLast: boolean;
  /** Fallen cards still to return in the mend phase, and what follows it. */
  mendsOwed: number; after: After; lastShape: Shape | null;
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
  dmg: number; guard: number; mend: number; draw: number; extra: boolean;
  /** True when this play brings the boss down. */
  kills: boolean;
  /** What the boss would deal after this play's guard, if it survives. */
  hit: number;
}

export const has = (T: Tower, k: BoonKey) => T.boons.includes(k);
export const bossOf = (T: Tower): TowerBoss => T.dummy ?? TOWER_BOSSES[Math.min(T.floor, TOWER_FLOORS - 1)];
const phaseOf = (T: Tower) => { const b = bossOf(T); return T.boss.p2 && b.phase2 ? b.phase2 : b; };
export const bossName = (T: Tower) => { const b = bossOf(T); return T.boss.p2 && b.phase2 ? b.phase2.name : b.name; };
/** The current rule with the boss's own name for it. */
export const ruleOf = (T: Tower) => { const p = phaseOf(T); return { key: p.rule, name: p.ruleName ?? RULES[p.rule].name, text: RULES[p.rule].text }; };
export const bossLeft = (T: Tower) => Math.max(0, bossOf(T).hp - T.boss.dmg);
/** Every rule in force this turn: the boss's current one, then any standing modifiers. */
export const activeRules = (T: Tower): RuleKey[] => [phaseOf(T).rule, ...T.mods];
export const hasRule = (T: Tower, k: RuleKey) => activeRules(T).includes(k);
export const handSize = (T: Tower) => HAND_SIZE + (has(T, 'packs') ? 1 : 0) - (hasRule(T, 'press') ? 1 : 0);
export const drawCount = (T: Tower) => Math.max(0, DRAW + (has(T, 'drums') ? 1 : 0) - (hasRule(T, 'famine') ? 1 : 0));
export const warriorBonus = (T: Tower) => (has(T, 'whet') ? WARRIOR_BONUS + 1 : WARRIOR_BONUS);
export const restCount = (T: Tower) => Math.min(T.fallen.length, has(T, 'salve') ? 2 : 1);
export const cardLabel = (c: TCard) => (c.cap ? ORDERS[c.order].captain : `${ORDERS[c.order].one} ${c.v}`);
const sum = (cs: TCard[]) => cs.reduce((n, c) => n + c.v, 0);
function log(T: Tower, t: string) { T.log.unshift(t); T.log.length = Math.min(T.log.length, 40); }

/** The order a Decree forbids, or the only one Borrowed light allows, this turn. */
const namedOrder = (T: Tower): Order | null => (hasRule(T, 'decree') || hasRule(T, 'borrowed') ? ORDER_KEYS[(T.decreeStart + T.floor + T.boss.step) % ORDER_KEYS.length] : null);
/** The hit `ahead` turns from now, before guard, if your hand held `cards` cards when it landed. */
function strike(T: Tower, ahead: number, cards: number): number {
  const p = phaseOf(T), step = T.boss.step + ahead;
  if (hasRule(T, 'starcount')) return STAR_PER_CARD * cards;
  return p.hits[step % p.hits.length] + (hasRule(T, 'wrath') ? step : 0);
}
/** What the boss will do this turn. `named` is the order a Decree forbids or Borrowed light allows. */
export function intent(T: Tower): { dmg: number; named: Order | null } {
  return { dmg: strike(T, 0, T.hand.length), named: namedOrder(T) };
}
/** The next few hits after this one, for the intent panel. Empty when the hit depends on your hand. */
export function upcoming(T: Tower, n = 2): number[] {
  return hasRule(T, 'starcount') ? [] : Array.from({ length: n }, (_, k) => strike(T, k + 1, 0));
}

export function newTower(seed: string, daily = false): Tower {
  const deck: TCard[] = [];
  let id = 1;
  for (const order of ORDER_KEYS) for (let v = MIN_V; v <= MAX_V; v++) deck.push({ id: id++, order, v });
  shuffle(mkRng(seed, 'tower', 'deck'), deck);
  const T: Tower = {
    version: 2, seed, daily, screen: 'climb', floor: 0, phase: 'act', turn: 1,
    deck, seen: 0, hand: [], resting: [], fallen: [], coffer: [], boss: { dmg: 0, step: 0, p2: false, turns: 0, plays: 0 },
    guard: 0, warriors: 0, restedLast: false, mendsOwed: 0, after: 'attack', lastShape: null, owed: 0,
    decreeStart: int(mkRng(seed, 'tower', 'decree'), 0, ORDER_KEYS.length - 1), lostCards: 0, glory: 0, boons: [], mods: [],
    camp: null, uid: id, log: [], cause: '',
  };
  draw(T, handSize(T));
  log(T, `You enter the ${bossOf(T).floor}. ${bossOf(T).name} bars the stair.`);
  return T;
}

function draw(T: Tower, n: number): number {
  let k = 0;
  const cap = handSize(T);
  while (k < n && T.hand.length < cap && T.deck.length) { T.hand.push(T.deck.shift()!); T.seen = Math.max(0, T.seen - 1); k++; }
  return k;
}

/** Whether a card's own damage is cancelled by a rule this turn. Effects are never cancelled here. */
export function cancelled(T: Tower, c: TCard): boolean {
  if (hasRule(T, 'corrode') && c.v <= CORRODE_MAX) return true;
  if (hasRule(T, 'decree') && c.order === namedOrder(T)) return true;
  if (hasRule(T, 'borrowed') && c.order !== namedOrder(T)) return true;
  return false;
}
/** Whether an order's effect is switched off. */
export const muted = (T: Tower, o: Order) => o === 'B' && hasRule(T, 'silence');

/** What playing these hand cards would do. Changes nothing; the UI and the bots both read it. */
export function preview(T: Tower, ids: number[]): Preview {
  const none: Preview = { ok: false, why: '', shape: null, dmg: 0, guard: 0, mend: 0, draw: 0, extra: false, kills: false, hit: 0 };
  if (T.screen !== 'climb' || (T.phase !== 'act' && T.phase !== 'extra')) return { ...none, why: 'You cannot play right now.' };
  const cards = ids.map(id => T.hand.find(c => c.id === id));
  if (!ids.length) return { ...none, why: 'Choose one card, several of one order, or one from each order.' };
  if (cards.some(c => !c) || new Set(ids).size !== ids.length) return { ...none, why: 'Those cards are not in your hand.' };
  const cs = cards as TCard[];
  const orders = new Set(cs.map(c => c.order));
  const shape: Shape | null = cs.length === 1 ? 'single' : orders.size === 1 ? 'banner' : cs.length === ORDER_KEYS.length && orders.size === ORDER_KEYS.length ? 'party' : null;
  if (!shape) return { ...none, why: 'Play one card, a banner of one order, or a full party of one from each order.' };
  if (hasRule(T, 'narrow') && cs.length > NARROW_MAX) return { ...none, why: `${RULES.narrow.name}: no more than ${NARROW_MAX} cards in one play.` };
  const live = cs.filter(c => !cancelled(T, c));
  let dmg = sum(live);
  if (live.some(c => c.order === 'W')) dmg += warriorBonus(T) * T.warriors;
  if (dmg > 0 && shape === 'banner' && has(T, 'standard')) dmg += 3;
  if (dmg > 0 && shape === 'party' && has(T, 'oath')) dmg += 8;
  if (has(T, 'vanguard') && T.boss.plays === 0) dmg *= 2;
  if (hasRule(T, 'hide')) dmg = Math.max(0, dmg - HIDE);
  const guard = sum(cs.filter(c => c.order === 'P'));
  const clerics = cs.filter(c => c.order === 'C');
  const mend = Math.min(T.fallen.length, clerics.reduce((n, c) => n + (c.cap ? 3 : c.v >= CLERIC_BIG ? 2 : 1) + (has(T, 'hymnal') ? 1 : 0), 0));
  const bards = muted(T, 'B') ? [] : cs.filter(c => c.order === 'B');
  const draws = bards.reduce((n, c) => n + (c.cap ? 2 : 1) + (has(T, 'encore') ? 1 : 0), 0);
  const kills = dmg >= bossLeft(T);
  const left = T.hand.length - cs.length, held = left + Math.min(draws, T.deck.length, Math.max(0, handSize(T) - left));
  return { ok: true, why: '', shape, dmg, guard, mend, draw: draws, extra: bards.length > 0 && T.phase === 'act', kills, hit: Math.max(0, strike(T, 0, held) - T.guard - guard) };
}

const SHAPE_NAME: Record<Shape, string> = { single: '', banner: 'A banner of ', party: 'A full party of ' };

export function play(T: Tower, ids: number[]): TEv[] {
  const p = preview(T, ids);
  if (!p.ok) return [];
  const ev: TEv[] = [];
  const cs = ids.map(id => T.hand.find(c => c.id === id)!);
  T.hand = T.hand.filter(c => !ids.includes(c.id));
  T.resting.push(...cs);
  T.restedLast = false;
  T.boss.dmg += p.dmg; T.boss.plays++;
  T.guard += p.guard;
  T.warriors += cs.filter(c => c.order === 'W').reduce((n, c) => n + (c.cap ? 2 : 1), 0);
  T.lastShape = p.shape;
  ev.push({ t: 'play', ids, dmg: p.dmg, guard: p.guard, shape: p.shape! });
  log(T, `${SHAPE_NAME[p.shape!]}${cs.map(cardLabel).join(', ')}: ${p.dmg} damage${p.guard ? `, ${p.guard} guard` : ''}.`);
  if (p.draw) { const n = draw(T, p.draw); if (n) ev.push({ t: 'draw', n }); }
  const b = bossOf(T);
  if (!p.kills && b.phase2 && !T.boss.p2 && bossLeft(T) <= b.hp * b.phase2.at) {
    T.boss.p2 = true; T.boss.step = 0;
    ev.push({ t: 'phase', name: b.phase2.name });
    log(T, `${b.name} changes: ${b.phase2.name}. ${RULES[b.phase2.rule].name}: ${RULES[b.phase2.rule].text}`);
  }
  T.after = p.kills ? 'defeat' : p.extra && T.hand.length ? 'extra' : 'attack';
  T.mendsOwed = p.mend;
  if (T.mendsOwed > 0) { T.phase = 'mend'; return ev; }
  return proceed(T, ev);
}

/** Return the chosen fallen cards to the top of the deck. The first id is drawn first. */
export function mend(T: Tower, ids: number[]): TEv[] {
  if (T.screen !== 'climb' || T.phase !== 'mend') return [];
  if (ids.length !== T.mendsOwed || new Set(ids).size !== ids.length) return [];
  const cs = ids.map(id => T.fallen.find(c => c.id === id));
  if (cs.some(c => !c)) return [];
  T.fallen = T.fallen.filter(c => !ids.includes(c.id));
  T.deck.unshift(...(cs as TCard[]));
  T.seen += ids.length;
  T.mendsOwed = 0;
  log(T, `Mended: ${(cs as TCard[]).map(cardLabel).join(', then ')} will be drawn next.`);
  return proceed(T, [{ t: 'mend', ids }]);
}

/** Decline a Bard's extra play. */
export function pass(T: Tower): TEv[] {
  if (T.screen !== 'climb' || T.phase !== 'extra') return [];
  T.after = 'attack';
  return proceed(T, []);
}

export const canRest = (T: Tower) => T.screen === 'climb' && T.phase === 'act' && !T.restedLast && T.fallen.length > 0;

/** Play nothing: take fallen cards back into your hand (one, or two with Field Salve), then take the hit. */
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
  const hit = intent(T).dmg, blocked = Math.min(hit, T.guard), need = hit - blocked;
  ev.push({ t: 'hit', dmg: need, blocked });
  // Standing Wall: half of the guard this hit did not use is kept.
  T.guard = has(T, 'bulwark') ? Math.floor((T.guard - blocked) / 2) : 0;
  if (need === 0) { log(T, `${bossName(T)} strikes for ${hit}. Your guard takes all of it.`); return endTurn(T, ev); }
  if (sum(T.hand) < need) {
    log(T, `${bossName(T)} strikes for ${need} and your hand cannot answer.`);
    return lose(T, ev, `Overrun by ${bossName(T)}`);
  }
  log(T, `${bossName(T)} strikes for ${hit}${blocked ? `, ${blocked} blocked` : ''}. Give up ${need} or more.`);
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
  const cs = ids.map(id => T.hand.find(c => c.id === id));
  if (cs.some(c => !c) || sum(cs as TCard[]) < T.owed || !paymentAllowed(T, ids)) return [];
  T.hand = T.hand.filter(c => !ids.includes(c.id));
  (hasRule(T, 'tithe') ? T.coffer : T.fallen).push(...(cs as TCard[]));
  T.lostCards += ids.length;
  T.owed = 0;
  log(T, `${hasRule(T, 'tithe') ? 'Taken to the coffer' : 'Fallen'}: ${(cs as TCard[]).map(cardLabel).join(', ')}.`);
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
  T.guard += has(T, 'aegis') ? 2 : 0;
  T.boss.step++; T.boss.turns++; T.turn++; T.phase = 'act';
  const n = draw(T, drawCount(T));
  if (n) ev.push({ t: 'draw', n });
  if (!T.hand.length && !canRest(T)) return lose(T, ev, 'No one left to send');
  return ev;
}

/** Glory for the boss just beaten: the floor, speed against par, the company still in hand, and how the last blow landed. */
export function gloryFor(T: Tower): number {
  const b = bossOf(T);
  return 10 * (T.floor + 1) + 5 * Math.max(0, b.par - (T.boss.turns + 1)) + 2 * T.hand.length + (T.lastShape === 'party' ? 10 : T.lastShape === 'banner' ? 5 : 0);
}

function defeat(T: Tower, ev: TEv[]): TEv[] {
  const b = bossOf(T), g = gloryFor(T);
  T.glory += g;
  ev.push({ t: 'down', floor: T.floor, glory: g });
  log(T, `${bossName(T)} falls. The ${b.floor} is yours. ${g} Glory.`);
  // Everyone who fought returns to the bottom of the deck. Each floor has its own shuffle stream.
  T.deck.push(...shuffle(mkRng(T.seed, 'tower', 'rest', T.floor), T.resting));
  T.resting = [];
  if (T.coffer.length) { log(T, `The coffer breaks open: ${T.coffer.length} of your company lie among the fallen.`); T.fallen.push(...T.coffer); T.coffer = []; }
  T.guard = 0; T.warriors = 0; T.owed = 0; T.mendsOwed = 0; T.restedLast = false; T.phase = 'act';
  if (T.floor >= TOWER_FLOORS - 1) { T.screen = 'summit'; ev.push({ t: 'summit' }); return ev; }
  T.camp = makeCamp(T);
  T.screen = 'camp';
  ev.push({ t: 'camp' });
  return ev;
}

/* ---------------- camp ---------------- */
function makeCamp(T: Tower): Camp {
  const r = mkRng(T.seed, 'tower', 'camp', T.floor);
  const groups: CampGroup[] = [];
  const pool = BOON_KEYS.filter(k => !has(T, k));
  if (T.boons.length < MAX_BOONS && pool.length) {
    groups.push({ title: isActEnd(T.floor) ? 'Spoils of the act' : 'Spoils', note: 'Take one boon. It lasts for the whole climb.', options: pickN(r, pool, Math.min(3, pool.length)).map(boon => ({ kind: 'boon', boon })), picked: null });
  }
  const recruits = pickN(r, [...ORDER_KEYS], 2);
  groups.push({
    title: 'At the fire', note: 'Choose one before you climb on.',
    options: [{ kind: 'tend', n: Math.min(TEND, T.fallen.length) }, ...recruits.map(order => ({ kind: 'recruit' as const, order }))], picked: null,
  });
  return { groups };
}

export function campPick(T: Tower, gi: number, oi: number): TEv[] {
  const g = T.screen === 'camp' ? T.camp?.groups[gi] : undefined, o = g?.options[oi];
  if (!g || !o || g.picked != null) return [];
  g.picked = oi;
  if (o.kind === 'boon') {
    T.boons.push(o.boon);
    log(T, `Boon taken: ${BOONS[o.boon].name}.`);
    return [{ t: 'boon', boon: o.boon }];
  }
  if (o.kind === 'tend') {
    const back = [...T.fallen].sort((a, b) => b.v - a.v || a.id - b.id).slice(0, o.n);
    T.fallen = T.fallen.filter(c => !back.includes(c));
    T.deck.push(...shuffle(mkRng(T.seed, 'tower', 'tend', T.floor), back));
    log(T, back.length ? `Tended: ${back.map(cardLabel).join(', ')} rejoin the deck.` : 'No one needed tending.');
    return [{ t: 'mend', ids: back.map(c => c.id) }];
  }
  const c: TCard = { id: T.uid++, order: o.order, v: CAPTAIN_V, cap: true };
  T.deck.splice(int(mkRng(T.seed, 'tower', 'recruit', T.floor), 0, Math.max(0, T.deck.length - T.seen)) + T.seen, 0, c);
  log(T, `A ${ORDERS[o.order].captain} joins the company.`);
  return [];
}

export const campDone = (T: Tower) => !!T.camp && T.camp.groups.every(g => g.picked != null);

/** Break camp and climb to the next floor. */
export function leaveCamp(T: Tower): TEv[] {
  if (T.screen !== 'camp' || !campDone(T)) return [];
  const ev: TEv[] = [];
  T.camp = null; T.screen = 'climb';
  T.floor++;
  T.boss = { dmg: 0, step: 0, p2: false, turns: 0, plays: 0 };
  T.guard = has(T, 'aegis') ? 2 : 0;
  T.turn++; T.phase = 'act'; T.lastShape = null;
  const n = draw(T, has(T, 'forage') ? handSize(T) : drawCount(T));
  if (n) ev.push({ t: 'draw', n });
  if (actOf(T.floor) !== actOf(T.floor - 1)) log(T, 'A new part of the tower opens above you.');
  log(T, `You climb to the ${bossOf(T).floor}. ${bossOf(T).name} waits.`);
  if (!T.hand.length && !canRest(T)) return lose(T, ev, 'No one left to send');
  return ev;
}

function lose(T: Tower, ev: TEv[], cause: string): TEv[] {
  T.screen = 'lost'; T.cause = cause;
  ev.push({ t: 'lost' });
  return ev;
}

/** The cheapest way to pay a hit: fewest wasted points, then fewest cards. Used by the bots and the UI's suggestion. */
export function cheapestPayment(T: Tower): number[] {
  let best: { ids: number[]; waste: number } | null = null;
  const h = T.hand, n = h.length;
  for (let mask = 1; mask < 1 << n; mask++) {
    let total = 0; const ids: number[] = [];
    for (let i = 0; i < n; i++) if (mask & (1 << i)) { total += h[i].v; ids.push(h[i].id); }
    if (total < T.owed || !paymentAllowed(T, ids)) continue;
    const waste = total - T.owed;
    if (!best || waste < best.waste || (waste === best.waste && ids.length < best.ids.length)) best = { ids, waste };
  }
  return best?.ids ?? [];
}

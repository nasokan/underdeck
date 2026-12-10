// Overdeck: pure rules for the tower mode. No DOM here: functions mutate a Tower and return events the UI animates.
// A turn is: act (play or rest) -> optional mend -> optional extra play -> the boss hits -> pay -> draw.
import { CLERIC_BIG, CORRODE_MAX, DRAW, HAND_SIZE, MAX_V, MIN_V, ORDERS, ORDER_KEYS, Order, TOWER_BOSSES, TOWER_FLOORS, TowerBoss, WARRIOR_BONUS } from './tower-data';
import { int, mkRng, shuffle } from './rng';

export interface TCard { id: number; order: Order; v: number }
/** act: play or rest. extra: a Bard's second play, or pass. mend: choose fallen cards. pay: give up cards for the hit. */
export type Phase = 'act' | 'extra' | 'mend' | 'pay';
type After = 'defeat' | 'extra' | 'attack';
export type TowerScreen = 'climb' | 'lost' | 'summit';
export interface Tower {
  version: 1; seed: string; daily: boolean; screen: TowerScreen;
  /** 0-based index into TOWER_BOSSES. */
  floor: number; phase: Phase; turn: number;
  /** deck[0] is the top card. */
  deck: TCard[]; hand: TCard[]; resting: TCard[]; fallen: TCard[];
  boss: { dmg: number; step: number };
  guard: number; warriors: number; restedLast: boolean;
  /** Fallen cards still to return in the mend phase, and what follows it. */
  mendsOwed: number; after: After;
  /** Damage still to pay in the pay phase. */
  owed: number;
  decreeStart: number; lostCards: number; log: string[]; cause: string;
}

export type TEv =
  | { t: 'play'; ids: number[]; dmg: number; guard: number; shape: Shape }
  | { t: 'draw'; n: number }
  | { t: 'mend'; ids: number[] }
  | { t: 'rest'; id: number }
  | { t: 'hit'; dmg: number; blocked: number }
  | { t: 'fall'; ids: number[] }
  | { t: 'down'; floor: number }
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

export const bossOf = (T: Tower): TowerBoss => TOWER_BOSSES[Math.min(T.floor, TOWER_FLOORS - 1)];
export const bossLeft = (T: Tower) => Math.max(0, bossOf(T).hp - T.boss.dmg);
export const cardLabel = (c: TCard) => `${ORDERS[c.order].one} ${c.v}`;
const sum = (cs: TCard[]) => cs.reduce((n, c) => n + c.v, 0);
function log(T: Tower, t: string) { T.log.unshift(t); T.log.length = Math.min(T.log.length, 40); }

/** What the boss will do this turn. `named` is the order the Hollow Crown has decreed against. */
export function intent(T: Tower): { dmg: number; named: Order | null } {
  const b = bossOf(T);
  return { dmg: b.hits[T.boss.step % b.hits.length], named: b.rule === 'decree' ? ORDER_KEYS[(T.decreeStart + T.boss.step) % ORDER_KEYS.length] : null };
}

export function newTower(seed: string, daily = false): Tower {
  const deck: TCard[] = [];
  let id = 1;
  for (const order of ORDER_KEYS) for (let v = MIN_V; v <= MAX_V; v++) deck.push({ id: id++, order, v });
  shuffle(mkRng(seed, 'tower', 'deck'), deck);
  const T: Tower = {
    version: 1, seed, daily, screen: 'climb', floor: 0, phase: 'act', turn: 1,
    deck, hand: [], resting: [], fallen: [], boss: { dmg: 0, step: 0 },
    guard: 0, warriors: 0, restedLast: false, mendsOwed: 0, after: 'attack', owed: 0,
    decreeStart: int(mkRng(seed, 'tower', 'decree'), 0, ORDER_KEYS.length - 1), lostCards: 0, log: [], cause: '',
  };
  draw(T, HAND_SIZE);
  log(T, `You enter the ${bossOf(T).floor}. ${bossOf(T).name} bars the stair.`);
  return T;
}

function draw(T: Tower, n: number): number {
  let k = 0;
  while (k < n && T.hand.length < HAND_SIZE && T.deck.length) { T.hand.push(T.deck.shift()!); k++; }
  return k;
}

/** Whether a card's own damage is cancelled by the boss's rule this turn. Effects are never cancelled here. */
export function cancelled(T: Tower, c: TCard): boolean {
  const b = bossOf(T);
  if (b.rule === 'corrode') return c.v <= CORRODE_MAX;
  if (b.rule === 'decree') return c.order === intent(T).named;
  return false;
}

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
  const live = cs.filter(c => !cancelled(T, c));
  let dmg = sum(live);
  if (live.some(c => c.order === 'W')) dmg += WARRIOR_BONUS * T.warriors;
  const guard = sum(cs.filter(c => c.order === 'P'));
  const mend = Math.min(T.fallen.length, cs.filter(c => c.order === 'C').reduce((n, c) => n + (c.v >= CLERIC_BIG ? 2 : 1), 0));
  const bards = bossOf(T).rule === 'silence' ? 0 : cs.filter(c => c.order === 'B').length;
  const kills = dmg >= bossLeft(T);
  return { ok: true, why: '', shape, dmg, guard, mend, draw: bards, extra: bards > 0 && T.phase === 'act', kills, hit: Math.max(0, intent(T).dmg - T.guard - guard) };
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
  T.boss.dmg += p.dmg;
  T.guard += p.guard;
  T.warriors += cs.filter(c => c.order === 'W').length;
  ev.push({ t: 'play', ids, dmg: p.dmg, guard: p.guard, shape: p.shape! });
  log(T, `${SHAPE_NAME[p.shape!]}${cs.map(cardLabel).join(', ')}: ${p.dmg} damage${p.guard ? `, ${p.guard} guard` : ''}.`);
  if (p.draw) { const n = draw(T, p.draw); if (n) ev.push({ t: 'draw', n }); }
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

/** Play nothing: take one fallen card back into your hand, then take the hit. */
export function rest(T: Tower, id: number): TEv[] {
  const c = T.fallen.find(x => x.id === id);
  if (!canRest(T) || !c) return [];
  T.fallen = T.fallen.filter(x => x.id !== id);
  T.hand.push(c);
  T.restedLast = true;
  T.after = 'attack';
  log(T, `You rest. ${cardLabel(c)} returns to your hand.`);
  return proceed(T, [{ t: 'rest', id }]);
}

function proceed(T: Tower, ev: TEv[]): TEv[] {
  if (T.after === 'defeat') return defeat(T, ev);
  if (T.after === 'extra') { T.phase = 'extra'; return ev; }
  return attack(T, ev);
}

function attack(T: Tower, ev: TEv[]): TEv[] {
  const hit = intent(T).dmg, blocked = Math.min(hit, T.guard), need = hit - blocked;
  ev.push({ t: 'hit', dmg: need, blocked });
  if (need === 0) { log(T, `${bossOf(T).name} strikes for ${hit}. Your guard takes all of it.`); return endTurn(T, ev); }
  if (sum(T.hand) < need) {
    log(T, `${bossOf(T).name} strikes for ${need} and your hand cannot answer.`);
    return lose(T, ev, `Overrun by ${bossOf(T).name}`);
  }
  log(T, `${bossOf(T).name} strikes for ${hit}${blocked ? `, ${blocked} blocked` : ''}. Give up ${need} or more.`);
  T.phase = 'pay'; T.owed = need;
  return ev;
}

/** Give up hand cards worth at least the damage owed. Overpaying is allowed and wasted. */
export function pay(T: Tower, ids: number[]): TEv[] {
  if (T.screen !== 'climb' || T.phase !== 'pay' || new Set(ids).size !== ids.length) return [];
  const cs = ids.map(id => T.hand.find(c => c.id === id));
  if (cs.some(c => !c) || sum(cs as TCard[]) < T.owed) return [];
  T.hand = T.hand.filter(c => !ids.includes(c.id));
  T.fallen.push(...(cs as TCard[]));
  T.lostCards += ids.length;
  T.owed = 0;
  log(T, `Fallen: ${(cs as TCard[]).map(cardLabel).join(', ')}.`);
  return endTurn(T, [{ t: 'fall', ids }]);
}

function endTurn(T: Tower, ev: TEv[]): TEv[] {
  T.guard = 0; T.owed = 0;
  const n = draw(T, DRAW);
  if (n) ev.push({ t: 'draw', n });
  T.boss.step++; T.turn++; T.phase = 'act';
  if (!T.hand.length && !canRest(T)) return lose(T, ev, 'No one left to send');
  return ev;
}

function defeat(T: Tower, ev: TEv[]): TEv[] {
  const b = bossOf(T);
  ev.push({ t: 'down', floor: T.floor });
  log(T, `${b.name} falls. The ${b.floor} is yours.`);
  // Everyone who fought returns to the bottom of the deck. Each floor has its own shuffle stream.
  T.deck.push(...shuffle(mkRng(T.seed, 'tower', 'rest', T.floor), T.resting));
  T.resting = [];
  T.guard = 0; T.warriors = 0; T.owed = 0; T.mendsOwed = 0; T.restedLast = false;
  T.floor++;
  if (T.floor >= TOWER_FLOORS) { T.screen = 'summit'; ev.push({ t: 'summit' }); return ev; }
  T.boss = { dmg: 0, step: 0 };
  const n = draw(T, DRAW);
  if (n) ev.push({ t: 'draw', n });
  T.turn++; T.phase = 'act';
  log(T, `You climb to the ${bossOf(T).floor}. ${bossOf(T).name} waits.`);
  if (!T.hand.length && !canRest(T)) return lose(T, ev, 'No one left to send');
  return ev;
}

function lose(T: Tower, ev: TEv[], cause: string): TEv[] {
  T.screen = 'lost'; T.cause = cause;
  ev.push({ t: 'lost' });
  return ev;
}

/** The cheapest way to pay a hit: fewest wasted points, then fewest cards. Used by the bot and the UI's suggestion. */
export function cheapestPayment(T: Tower): number[] {
  let best: { ids: number[]; waste: number } | null = null;
  const h = T.hand, n = h.length;
  for (let mask = 1; mask < 1 << n; mask++) {
    let total = 0; const ids: number[] = [];
    for (let i = 0; i < n; i++) if (mask & (1 << i)) { total += h[i].v; ids.push(h[i].id); }
    if (total < T.owed) continue;
    const waste = total - T.owed;
    if (!best || waste < best.waste || (waste === best.waste && ids.length < best.ids.length)) best = { ids, waste };
  }
  return best?.ids ?? [];
}

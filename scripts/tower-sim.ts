// Overdeck balance check: a planning bot climbs many seeded towers.
// The bot reads only what the player can see: hand, pile contents, the boss, its rule and its intent. It never looks into the deck.
// It scores every legal play one turn ahead (damage, the payment the hit would force, cards kept), so treat its results as a floor
// for a careful player, not a forecast.
// Usage: npm run tower-sim -- [climbs] [--tune] [--boons]
import { BOON_KEYS, BoonKey, ORDER_KEYS, Order, TOWER_BOSSES, TOWER_FLOORS } from '../src/tower-data';
import { TCard, Tower, bossLeft, bossOf, campDone, campPick, canRest, cheapestPayment, hasRule, intent, leaveCamp, mend, newTower, pass, pay, paymentAllowed, play, preview, rest, restCount } from '../src/tower';

export interface Weights { dmg: number; kill: number; pay: number; card: number; mend: number; draw: number; warrior: number; restAt: number; hold: number }
export const W0: Weights = { dmg: 1, kill: 30, pay: 1.3, card: 1.5, mend: 4, draw: 3, warrior: 1.5, restAt: 3, hold: 0.2 };

/** Every legal shape from the hand: singles, every banner, every full party. */
function options(T: Tower): number[][] {
  const out: number[][] = [];
  const by = (o: Order) => T.hand.filter(c => c.order === o);
  for (const o of ORDER_KEYS) {
    const cs = by(o);
    for (let m = 1; m < 1 << cs.length; m++) out.push(cs.filter((_, i) => m & (1 << i)).map(c => c.id));
  }
  const [w, p, c, b] = ORDER_KEYS.map(by);
  for (const a of w) for (const x of p) for (const y of c) for (const z of b) out.push([a.id, x.id, y.id, z.id]);
  return out;
}

/** The value of the cheapest cards that would pay `need` from `hand`, or Infinity when the hand cannot pay. */
function payCost(T: Tower, hand: TCard[], need: number): number {
  if (need <= 0) return 0;
  let best = Infinity;
  for (let m = 1; m < 1 << hand.length; m++) {
    let total = 0; const ids: number[] = [];
    for (let i = 0; i < hand.length; i++) if (m & (1 << i)) { total += hand[i].v; ids.push(hand[i].id); }
    if (total >= need && total < best && (!hasRule(T, 'stoop') || ids.some(id => hand.find(c => c.id === id)!.v === Math.max(...hand.map(c => c.v))))) best = total;
  }
  return best;
}

function score(T: Tower, ids: number[], w: Weights): number {
  const p = preview(T, ids);
  if (!p.ok) return -Infinity;
  const cards = ids.map(id => T.hand.find(c => c.id === id)!);
  const left = bossLeft(T);
  if (p.kills) return 1000 - cards.reduce((n, c) => n + c.v, 0) * 0.1 - cards.length;
  let s = Math.min(p.dmg, left) * w.dmg;
  s += cards.filter(c => c.order === 'W').length * w.warrior * Math.min(3, Math.ceil(left / 15));
  s += p.mend * w.mend + p.draw * w.draw;
  s -= cards.length * w.card;
  if (!p.extra) {
    const rest = T.hand.filter(c => !ids.includes(c.id));
    const cost = payCost(T, rest, p.hit);
    s -= cost === Infinity ? 500 : cost * w.pay;
  }
  return s;
}

const strongest = (cs: TCard[], n: number) => [...cs].sort((a, b) => b.v - a.v).slice(0, n).map(c => c.id);
/** Mend order: the bot wants what it lacks. Warriors and high cards first. */
const mendPick = (T: Tower) => strongest(T.fallen, T.mendsOwed);

const BOON_RANK: BoonKey[] = ['packs', 'drums', 'whet', 'hymnal', 'aegis', 'encore', 'vanguard', 'standard', 'salve', 'bulwark', 'forage', 'oath'];
function camp(T: Tower, forceBoon?: BoonKey) {
  T.camp!.groups.forEach((g, gi) => {
    let oi = 0;
    if (g.options[0].kind === 'boon') {
      const ranked = g.options.map((o, i) => ({ i, r: o.kind === 'boon' ? (o.boon === forceBoon ? -1 : BOON_RANK.indexOf(o.boon)) : 99 })).sort((a, b) => a.r - b.r);
      oi = ranked[0].i;
    } else {
      const tend = g.options.findIndex(o => o.kind === 'tend');
      oi = T.fallen.length >= 4 && tend >= 0 ? tend : g.options.findIndex(o => o.kind === 'recruit');
    }
    campPick(T, gi, oi);
  });
  if (campDone(T)) leaveCamp(T);
}

function step(T: Tower, w: Weights) {
  if (T.phase === 'pay') { const ids = cheapestPayment(T); return pay(T, ids.length && paymentAllowed(T, ids) ? ids : T.hand.map(c => c.id)); }
  if (T.phase === 'mend') return mend(T, mendPick(T));
  let best: number[] | null = null, bestScore = -Infinity;
  for (const o of options(T)) { const s = score(T, o, w); if (s > bestScore) { bestScore = s; best = o; } }
  if (T.phase === 'extra') {
    // Holding costs nothing but the hit that is coming anyway.
    const hold = -payCost(T, T.hand, Math.max(0, intent(T).dmg - T.guard)) * w.pay;
    return best && bestScore > (hold === -Infinity ? -500 : hold) + w.hold ? play(T, best) : pass(T);
  }
  if (canRest(T)) {
    const back = strongest(T.fallen, restCount(T));
    const hand = [...T.hand, ...T.fallen.filter(c => back.includes(c.id))];
    const cost = payCost(T, hand, Math.max(0, intent(T).dmg - T.guard));
    const restScore = cost === Infinity ? -500 : -cost * w.pay + w.restAt * back.length;
    if (!best || restScore > bestScore) return rest(T, back);
  }
  return play(T, best!);
}

interface Trace { T: Tower; turns: number[]; fallenAt: number[] }
function climb(seed: string, w: Weights, forceBoon?: BoonKey): Trace {
  const T = newTower(seed);
  const turns: number[] = [], fallenAt: number[] = [];
  for (let i = 0; i < 4000 && (T.screen === 'climb' || T.screen === 'camp'); i++) {
    if (T.screen === 'camp') { turns.push(T.boss.turns + 1); fallenAt.push(T.fallen.length); camp(T, forceBoon); } else step(T, w);
  }
  return { T, turns, fallenAt };
}

function rate(runs: number, w: Weights, prefix = 'TOWER', forceBoon?: BoonKey) {
  const res = Array.from({ length: runs }, (_, i) => climb(`${prefix}${i}`, w, forceBoon));
  return { res, wins: res.filter(r => r.T.screen === 'summit').length / runs, floors: res.reduce((n, r) => n + r.T.floor + (r.T.screen === 'summit' ? 1 : 0), 0) / runs };
}

const args = process.argv.slice(2);
const runs = Number(args.find(a => /^\d+$/.test(a)) ?? 3000);
if (!Number.isInteger(runs) || runs < 1) throw new Error('Climb count must be a positive integer.');
let w = { ...W0 };

if (args.includes('--tune')) {
  // Coordinate search over the bot's weights, to estimate how well a consistent policy can do.
  let best = rate(runs, w, 'TUNE').floors;
  for (let pass = 0; pass < 2; pass++) for (const k of Object.keys(w) as (keyof Weights)[]) for (const f of [0.6, 0.8, 1.25, 1.6]) {
    const t = { ...w, [k]: w[k] * f }, r = rate(runs, t, 'TUNE').floors;
    if (r > best) { best = r; w = t; }
  }
  console.log('tuned weights', JSON.stringify(w), 'floors', best.toFixed(2));
}

const { res, wins } = rate(runs, w);
const pct = (n: number) => `${((n / runs) * 100).toFixed(1)}%`;
const avg = (xs: number[]) => (xs.length ? (xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(1) : '-');
console.log(`${runs} planning bot climbs`);
for (let f = 0; f < TOWER_FLOORS; f++) {
  const b = TOWER_BOSSES[f], beat = res.filter(r => r.T.floor > f || r.T.screen === 'summit');
  console.log(`  ${String(f + 1).padStart(2)} ${b.name.padEnd(16)} beat ${pct(beat.length).padStart(6)}  turns ${avg(res.filter(r => r.turns[f] != null).map(r => r.turns[f])).padStart(4)} (par ${b.par})  fallen after ${avg(res.filter(r => r.fallenAt[f] != null).map(r => r.fallenAt[f]))}`);
}
const won = res.filter(r => r.T.screen === 'summit');
console.log(`  reached the summit: ${(wins * 100).toFixed(1)}%`);
if (won.length) console.log(`  a winning climb: ${avg(won.map(r => r.T.turn))} turns, ${avg(won.map(r => r.T.lostCards))} cards fallen, ${avg(won.map(r => r.T.glory))} Glory`);
console.log(`  stalled: ${res.filter(r => r.T.screen === 'climb' || r.T.screen === 'camp').length}`);
const causes = new Map<string, number>();
for (const r of res) if (r.T.screen === 'lost') causes.set(r.T.cause, (causes.get(r.T.cause) ?? 0) + 1);
console.log('  losses:', [...causes].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([c, n]) => `${c} ${pct(n)}`).join('; '));

if (args.includes('--boons')) {
  console.log('Summit rate when the bot always takes a boon if offered:');
  for (const k of BOON_KEYS) console.log(`  ${k.padEnd(9)} ${(rate(runs, w, 'TOWER', k).wins * 100).toFixed(1)}%`);
}
void bossOf;

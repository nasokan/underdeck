// Overdeck balance check: a planning bot climbs many seeded towers.
// The bot reads only what the player can see: hand, pile contents, the boss, its rule and its intent. It never looks into the deck.
// It scores every legal play one turn ahead (damage, the payment the hit would force, cards kept), so treat its results as a floor
// for a careful player, not a forecast.
// Usage: npm run tower-sim -- [climbs] [--tune] [--honours] [--leads] [--lead=W|P|C|B] [--camp=recruit|drill|none] [--no-honours]
import { BOON_KEYS, BoonKey, ORDER_KEYS, Order, TOWER_BOSSES, TOWER_FLOORS } from '../src/tower-data';
import { TCard, Tower, bossLeft, campCaptain, campDone, campDrill, campHonour, campRecruit, campTend, canDrill, canRest, cheapestPayment, hasRule, intent, leaveCamp, mend, newTower, pass, pay, payWorth, paymentAllowed, play, preview, rest, restCount } from '../src/tower';

export interface Weights { dmg: number; kill: number; pay: number; card: number; mend: number; draw: number; warrior: number; restAt: number; hold: number }
export const W0: Weights = { dmg: 1.6, kill: 30, pay: 1.3, card: 1.5, mend: 3, draw: 4.8, warrior: 1.5, restAt: 4.8, hold: 0.2 };

/** Every legal shape from the hand: singles, every banner, every full party. A rallied play is one card. */
function options(T: Tower): number[][] {
  const out: number[][] = [];
  if (T.phase === 'extra') return T.hand.map(c => [c.id]);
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
  const top = Math.max(...hand.map(c => c.v), 0), stoop = hasRule(T, 'stoop');
  for (let m = 1; m < 1 << hand.length; m++) {
    let worth = 0, loss = 0, hasTop = false;
    for (let i = 0; i < hand.length; i++) if (m & (1 << i)) { worth += payWorth(T, hand[i]); loss += hand[i].v + 1; if (hand[i].v === top) hasTop = true; }
    if (worth >= need && loss < best && (!stoop || hasTop)) best = loss;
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

// The bot's taste in honours, best first, from its own summit rates.
const BOON_RANK: BoonKey[] = ['secondwind', 'dawnshard', 'whetstone', 'standing', 'marching', 'litany', 'ledger', 'vigil', 'chorus', 'colour', 'charter', 'ribbon', 'encore', 'towershield', 'firstblood', 'hospital', 'riposte', 'breach'];
const CAPTAIN_RANK: Order[] = ['W', 'C', 'P', 'B'];
interface Policy { forceBoon?: BoonKey; camp: 'recruit' | 'drill' | 'none'; honours: boolean }
function camp(T: Tower, pol: Policy) {
  const c = T.camp!;
  if (c.honours.length) {
    const pick = pol.forceBoon && c.honours.includes(pol.forceBoon) ? pol.forceBoon : [...c.honours].sort((a, b) => BOON_RANK.indexOf(a) - BOON_RANK.indexOf(b))[0];
    campHonour(T, pick);
    if (!pol.honours) T.boons.pop();
  }
  if (c.captains.length) campCaptain(T, [...c.captains].sort((a, b) => CAPTAIN_RANK.indexOf(a) - CAPTAIN_RANK.indexOf(b))[0]);
  for (let guard = 0; c.watches > 0 && guard < 9 && pol.camp !== 'none'; guard++) {
    if (T.fallen.length >= 2) { campTend(T, strongest(T.fallen, 3)); continue; }
    const rec = c.recruits.map((r, i) => ({ ...r, i })).filter(r => !r.taken).sort((a, b) => b.v - a.v)[0];
    const drill = T.deck.filter(canDrill).sort((a, b) => a.v - b.v)[0];
    if (pol.camp === 'recruit' && rec) campRecruit(T, rec.i);
    else if (drill) campDrill(T, drill.id);
    else if (rec) campRecruit(T, rec.i);
    else if (T.fallen.length) campTend(T, strongest(T.fallen, 3));
    else break;
  }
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

interface Trace { T: Tower; turns: number[]; fallenAt: number[]; swift: number }
function climb(seed: string, w: Weights, pol: Policy, lead: Order | null): Trace {
  const T = newTower(seed, false, lead);
  const turns: number[] = [], fallenAt: number[] = []; let swift = 0;
  for (let i = 0; i < 4000 && (T.screen === 'climb' || T.screen === 'camp'); i++) {
    if (T.screen === 'camp') { turns.push(T.boss.turns + 1); fallenAt.push(T.fallen.length + T.camp!.freed); if (T.camp!.swift) swift++; camp(T, pol); } else step(T, w);
  }
  return { T, turns, fallenAt, swift };
}

const LEADS: (Order | null)[] = [...ORDER_KEYS];
function rate(runs: number, w: Weights, pol: Policy, lead: Order | null | 'cycle' = 'cycle', prefix = 'TOWER') {
  const res = Array.from({ length: runs }, (_, i) => climb(`${prefix}${i}`, w, pol, lead === 'cycle' ? LEADS[i % LEADS.length] : lead));
  return { res, wins: res.filter(r => r.T.screen === 'summit').length / runs, floors: res.reduce((n, r) => n + r.T.floor + (r.T.screen === 'summit' ? 1 : 0), 0) / runs };
}

const args = process.argv.slice(2);
// Exploration only: HP=1.5 HIT=1.2 scales every boss before the run. Settled numbers belong in tower-data.ts.
const HPX = Number(process.env.HP ?? 1), HITX = Number(process.env.HIT ?? 1);
if (HPX !== 1 || HITX !== 1) for (const b of TOWER_BOSSES as any[]) { b.hp = Math.round(b.hp * HPX); b.hits = b.hits.map((h: number) => Math.round(h * HITX)); if (b.phase2) b.phase2.hits = b.phase2.hits.map((h: number) => Math.round(h * HITX)); }
const runs = Number(args.find(a => /^\d+$/.test(a)) ?? 3000);
if (!Number.isInteger(runs) || runs < 1) throw new Error('Climb count must be a positive integer.');
const arg = (k: string) => args.find(a => a.startsWith(`--${k}=`))?.split('=')[1];
const pol: Policy = { camp: (arg('camp') as Policy['camp']) ?? 'recruit', honours: !args.includes('--no-honours') };
const lead = (arg('lead') as Order | undefined) ?? 'cycle';
let w = { ...W0 };

if (args.includes('--tune')) {
  // Coordinate search over the bot's weights, to estimate how well a consistent policy can do.
  let best = rate(runs, w, pol, lead, 'TUNE').floors;
  for (let pass = 0; pass < 2; pass++) for (const k of Object.keys(w) as (keyof Weights)[]) for (const f of [0.6, 0.8, 1.25, 1.6]) {
    const t = { ...w, [k]: w[k] * f }, r = rate(runs, t, pol, lead, 'TUNE').floors;
    if (r > best) { best = r; w = t; }
  }
  console.log('tuned weights', JSON.stringify(w), 'floors', best.toFixed(2));
}

if (arg('trace')) {
  // One climb's ledger, oldest first, for reading how a run actually plays.
  const T = newTower(arg('trace')!, false, lead === 'cycle' ? 'W' : lead);
  const lines: string[] = [];
  for (let i = 0; i < 4000 && (T.screen === 'climb' || T.screen === 'camp'); i++) {
    const before = T.log.length ? T.log[0] : '';
    const hand = T.hand.map(c => `${c.order}${c.v}`).join(' '), it = T.screen === 'climb' && T.phase === 'act' ? `[hit ${intent(T).dmg}, boss ${bossLeft(T)}, hand ${hand}]` : '';
    if (it) lines.push(it);
    if (T.screen === 'camp') camp(T, pol); else step(T, w);
    const k = T.log.indexOf(before);
    lines.push(...T.log.slice(0, k < 0 ? T.log.length : k).reverse().map(l => `  ${l}`));
  }
  console.log(lines.join('\n'));
  console.log(T.screen, 'floor', T.floor + 1, 'glory', T.glory);
  process.exit(0);
}

const { res, wins } = rate(runs, w, pol, lead);
const pct = (n: number, of = runs) => `${((n / Math.max(1, of)) * 100).toFixed(1)}%`;
const avg = (xs: number[]) => (xs.length ? (xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(1) : '-');
console.log(`${runs} planning bot climbs (lead ${lead}, camp ${pol.camp}${pol.honours ? '' : ', no honours'})`);
console.log('   #  boss             reach   beat  turns (par)  fallen after');
for (let f = 0; f < TOWER_FLOORS; f++) {
  const b = TOWER_BOSSES[f], reach = res.filter(r => r.T.floor >= f), beat = res.filter(r => r.T.floor > f || r.T.screen === 'summit');
  const turns = f === TOWER_FLOORS - 1 ? res.filter(r => r.T.screen === 'summit').map(r => r.T.boss.turns + 1) : res.filter(r => r.turns[f] != null).map(r => r.turns[f]);
  console.log(`  ${String(f + 1).padStart(2)}  ${b.name.padEnd(16)} ${pct(reach.length).padStart(6)} ${pct(beat.length, reach.length).padStart(6)}  ${avg(turns).padStart(4)} (${b.par})      ${avg(res.filter(r => r.fallenAt[f] != null).map(r => r.fallenAt[f]))}`);
}
const won = res.filter(r => r.T.screen === 'summit');
console.log(`  reached the summit: ${(wins * 100).toFixed(1)}%`);
if (won.length) console.log(`  a winning climb: ${avg(won.map(r => r.T.turn))} turns, ${avg(won.map(r => r.T.lostCards))} cards fallen, ${avg(won.map(r => r.T.glory))} Glory`);
console.log(`  swift wins per camp reached: ${pct(res.reduce((n, r) => n + r.swift, 0), res.reduce((n, r) => n + r.turns.length, 0))}`);
console.log(`  stalled: ${res.filter(r => r.T.screen === 'climb' || r.T.screen === 'camp').length}`);

if (args.includes('--leads')) {
  console.log('Summit rate by lead order:');
  for (const o of ORDER_KEYS) console.log(`  ${o}  ${(rate(runs, w, pol, o).wins * 100).toFixed(1)}%`);
}
if (args.includes('--honours')) {
  console.log('Summit rate when the bot takes an honour whenever it is offered:');
  for (const k of BOON_KEYS) console.log(`  ${k.padEnd(12)} ${(rate(runs, w, { ...pol, forceBoon: k }, lead).wins * 100).toFixed(1)}%`);
}

// Overdeck design sim: a standalone model of the full nine-floor tower in the design doc (https://claude.ai/artifact/KNrbGF5C9Ftu9zMRg1RFA9).
// It does not use src/tower.ts, so the design can be checked before anything is built into the game.
// The bot is greedy: it scores each play one step ahead and never holds cards for later. Treat its results as a floor.
// Usage: npx tsx scripts/tower-design-sim.ts [climbs] [--no-honours] [--no-camp] [--lead=W|P|C|B] [--trace]
import { mkRng, shuffle, int } from '../src/rng';

type Order = 'W' | 'P' | 'C' | 'B';
const ORDERS: Order[] = ['W', 'P', 'C', 'B'];
interface Card { id: number; o: Order; v: number; cap?: boolean }
type Rule = 'none' | 'barred' | 'tolling' | 'muster' | 'harry' | 'shadow' | 'crosswind' | 'tithe' | 'starcount' | 'lit';
interface PhaseDef { rule: Rule; hits: number[]; climb?: number }
interface BossDef { name: string; hp: number; phases: PhaseDef[]; par: number }

export const KNOBS = {
  hand: 7, draw: 2, warrior: 2, clericBig: 6, barred: 3, musterMax: 4, star: Number(process.env.STAR ?? 4),
  watches: 2, tend: 3, drill: 2, recruitMin: 6, recruitMax: 9,
};

export const BOSSES: BossDef[] = [
  { name: 'The Gatewright', hp: 56, par: 4, phases: [{ rule: 'barred', hits: [6, 6, 11] }] },
  { name: 'The Bellmaster', hp: 66, par: 5, phases: [{ rule: 'tolling', hits: [5, 5, 5, 17] }] },
  { name: 'The Castellan', hp: 84, par: 6, phases: [{ rule: 'muster', hits: [8, 8, 13] }, { rule: 'none', hits: [8], climb: 2 }] },
  { name: 'The Falconer', hp: 110, par: 7, phases: [{ rule: 'harry', hits: [10, 15] }] },
  { name: 'The Glazier', hp: 116, par: 8, phases: [{ rule: 'shadow', hits: [10, 10, 16] }] },
  { name: 'The Stormwarden', hp: 120, par: 8, phases: [{ rule: 'crosswind', hits: [10, 10, 15] }, { rule: 'none', hits: [7, 22] }] },
  { name: 'The Almoner', hp: 120, par: 6, phases: [{ rule: 'tithe', hits: [10, 10, 15] }] },
  { name: 'The Astronomer', hp: 132, par: 7, phases: [{ rule: 'starcount', hits: [0] }] },
  { name: 'The Lampwright', hp: 150, par: 9, phases: [{ rule: 'lit', hits: [10, 10, 14] }, { rule: 'none', hits: [11], climb: 3 }] },
];

const HONOURS = ['whetstone', 'firstblood', 'breach', 'towershield', 'riposte', 'standing', 'hospital', 'litany', 'vigil',
  'marching', 'encore', 'chorus', 'ledger', 'colour', 'charter', 'ribbon', 'dawnshard', 'secondwind'] as const;
type Honour = typeof HONOURS[number];

interface S {
  seed: string; floor: number; lead: Order; hon: Set<Honour>;
  deck: Card[]; hand: Card[]; resting: Card[]; fallen: Card[]; coffer: Card[];
  dmg: number; step: number; phase: number; turn: number; fightTurn: number;
  guard: number; held: number; warriors: number; restedLast: boolean; plays: number; chorus: boolean; shard: boolean; litanyUsed: boolean; overture: boolean;
  first?: Honour; shadowStart: number; nextId: number; lost: boolean; swift: boolean; log: string[];
}

const sum = (cs: Card[]) => cs.reduce((n, c) => n + c.v, 0);
const HPX = Number(process.env.HPX ?? 1), HITX = Number(process.env.HITX ?? 1);
const boss = (s: S) => BOSSES[s.floor];
const ph = (s: S) => boss(s).phases[s.phase];
const hpOf = (s: S) => Math.round(boss(s).hp * HPX);
const left = (s: S) => Math.max(0, hpOf(s) - s.dmg);
const handSize = (s: S) => KNOBS.hand + (s.hon.has('marching') ? 1 : 0);
const named = (s: S) => ORDERS[(s.shadowStart + s.fightTurn) % 4];

function hitNow(s: S): number {
  const p = ph(s);
  if (p.rule === 'starcount') return Math.round(Math.max(12, KNOBS.star * s.hand.length) * HITX);
  if (p.climb) return Math.round((p.hits[0] + p.climb * s.step) * HITX);
  return Math.round(p.hits[s.step % p.hits.length] * HITX);
}

function draw(s: S, n: number) { while (n-- > 0 && s.hand.length < handSize(s) && s.deck.length) s.hand.push(s.deck.shift()!); }

function cancelled(s: S, c: Card, n: number): boolean {
  const r = ph(s).rule;
  if (c.cap && c.o === 'W') return false;
  if (s.hon.has('breach') && c.o === 'W' && n >= 3) return false;
  if (r === 'muster') return c.v <= KNOBS.musterMax;
  if (r === 'shadow') return c.o === named(s);
  if (r === 'lit') return c.o !== named(s);
  return false;
}

function legal(s: S, cs: Card[]): boolean {
  if (!cs.length) return false;
  const os = new Set(cs.map(c => c.o));
  const shape = cs.length === 1 || os.size === 1 || (cs.length === 4 && os.size === 4);
  if (!shape) return false;
  if (ph(s).rule === 'crosswind' && cs.length > 2) return false;
  return true;
}

/** Apply a play. `peek` false means the bot is scoring a clone and must not see the deck: draws are counted, not made. */
function play(s: S, ids: number[], peek: boolean): { dmg: number; draws: number; mends: number; rally: boolean } {
  const cs = ids.map(id => s.hand.find(c => c.id === id)!);
  const party = cs.length === 4 && new Set(cs.map(c => c.o)).size === 4;
  const live = cs.filter(c => !cancelled(s, c, cs.length));
  let dmg = sum(live);
  if (live.some(c => c.o === 'W')) dmg += (KNOBS.warrior + (s.hon.has('whetstone') ? 1 : 0)) * s.warriors;
  if (s.hon.has('colour') && cs.length > 1 && !party) dmg += 2 * (cs.length - 1);
  if (party && s.hon.has('charter')) dmg *= 2;
  if (s.chorus && dmg > 0) dmg += 3;
  if (s.lead === 'W' && s.plays === 0) dmg += 8;
  if (ph(s).rule === 'barred') dmg = Math.max(0, dmg - KNOBS.barred);
  s.chorus = false;
  s.hand = s.hand.filter(c => !ids.includes(c.id));
  s.resting.push(...cs);
  s.restedLast = false; s.plays++;
  s.warriors += cs.reduce((n, c) => n + (c.o === 'W' ? (c.cap ? 2 : 1) : 0), 0);
  for (const c of cs) if (c.o === 'P') { if (c.cap) s.held += c.v; else s.guard += c.v; }
  const before = hpOf(s) - s.dmg;
  s.dmg += dmg;
  // Mend: strongest fallen back to the top of the deck (to hand with Litany or the Hospitaller).
  let mends = 0;
  for (const c of cs) if (c.o === 'C') {
    let k = c.cap ? 3 : c.v >= (s.hon.has('hospital') ? 4 : KNOBS.clericBig) ? 2 : 1;
    while (k-- > 0 && s.fallen.length) {
      s.fallen.sort((a, b) => b.v - a.v);
      const m = s.fallen.shift()!;
      if ((c.cap || (s.hon.has('litany') && !s.litanyUsed)) && s.hand.length < handSize(s)) { s.hand.push(m); if (!c.cap) s.litanyUsed = true; } else s.deck.unshift(m);
      mends++;
    }
  }
  const bards = ph(s).rule === 'tolling' ? [] : cs.filter(c => c.o === 'B');
  let draws = bards.reduce((n, c) => n + (c.cap ? 2 : 1), 0);
  if (draws && s.lead === 'B' && !s.overture) { draws++; if (peek) s.overture = true; }
  if (peek) draw(s, draws);
  if (bards.length && s.hon.has('chorus')) s.chorus = true;
  return { dmg: Math.min(dmg, before), draws, mends, rally: bards.length > 0 };
}

/** Cheapest set of hand cards that covers `need`. Harry forces the highest card into the payment. */
function payment(s: S, need: number): Card[] | null {
  const h = s.hand, n = h.length;
  const worth = (c: Card) => c.v + (s.hon.has('ribbon') && c.v <= 4 ? 2 : 0);
  let must = -1;
  if (ph(s).rule === 'harry' && n) must = h.indexOf([...h].sort((a, b) => b.v - a.v)[0]);
  let best: Card[] | null = null, bestLoss = Infinity;
  for (let m = 1; m < 1 << n; m++) {
    if (must >= 0 && !(m & (1 << must))) continue;
    let w = 0, loss = 0; const cs: Card[] = [];
    for (let i = 0; i < n; i++) if (m & (1 << i)) { w += worth(h[i]); loss += h[i].v + 1.5; cs.push(h[i]); }
    if (w >= need && loss < bestLoss) { best = cs; bestLoss = loss; }
  }
  return best;
}

/** The boss hits. Returns the value lost, or Infinity when the climb ends. */
function takeHit(s: S, commit: boolean): number {
  const hit = hitNow(s);
  let need = hit, g = s.guard, held = s.held;
  const useG = Math.min(need, g); need -= useG; g -= useG;
  const useH = Math.min(need, held); need -= useH; held -= useH;
  let back = 0;
  if (s.hon.has('riposte')) back = g;
  if (commit) {
    s.held = held + (s.hon.has('towershield') ? Math.floor(g / 2) : 0);
    s.guard = 0;
    if (back) s.dmg += back;
  }
  if (need === 0) { if (commit && s.hon.has('standing') && hit > 0) draw(s, 1); return -Math.min(back, 6); }
  const pay = payment(s, need);
  if (!pay) {
    if (s.shard) { if (commit) s.shard = false; return 8; }
    if (commit) s.lost = true;
    return Infinity;
  }
  if (commit) {
    s.hand = s.hand.filter(c => !pay.includes(c));
    (ph(s).rule === 'tithe' ? s.coffer : s.fallen).push(...pay);
  }
  return sum(pay) + 1.5 * pay.length + (ph(s).rule === 'tithe' ? 2 * pay.length : 0) - Math.min(back, 6);
}

function options(s: S, single = false): number[][] {
  const out: number[][] = s.hand.map(c => [c.id]);
  if (single) return out;
  const by = (o: Order) => s.hand.filter(c => c.o === o).sort((a, b) => b.v - a.v);
  for (const o of ORDERS) {
    const cs = by(o);
    for (let n = 2; n <= Math.min(4, cs.length); n++) { out.push(cs.slice(0, n).map(c => c.id)); if (cs.length > n) out.push(cs.slice(-n).map(c => c.id)); }
  }
  if (ORDERS.every(o => by(o).length)) out.push(ORDERS.map(o => by(o)[0].id), ORDERS.map(o => by(o).at(-1)!.id));
  return out.filter(ids => legal(s, ids.map(id => s.hand.find(c => c.id === id)!)));
}

const clone = (s: S): S => ({ ...structuredClone({ ...s, hon: undefined }), hon: s.hon } as S);

function scorePlay(s: S, ids: number[]): number {
  const t = clone(s);
  const cards = ids.map(id => s.hand.find(c => c.id === id)!);
  const r = play(t, ids, false);
  let v = r.dmg + r.mends * 4 + r.draws * 3 + (r.rally ? 2 : 0) - cards.reduce((n, c) => n + 2 + 0.3 * c.v, 0);
  if (left(t) <= 0) return v + 30;
  const h = takeHit(t, false);
  return h === Infinity ? -1000 + v : v - h;
}

function canRest(s: S) { return !s.restedLast; }

function fightTurn(s: S, trace: boolean) {
  let extras = s.hon.has('encore') ? 2 : 1;
  let first = true;
  for (;;) {
    const passScore = first ? -Infinity : -(() => { const h = takeHit(clone(s), false); return h === Infinity ? 1000 : h; })();
    let best: number[] | null = null, bs = -Infinity;
    for (const o of options(s, !first)) { const v = scorePlay(s, o); if (v > bs) { bs = v; best = o; } }
    if (first && s.fallen.length && canRest(s)) {
      const t = clone(s);
      const got = [...t.fallen].sort((a, b) => b.v - a.v).slice(0, s.hon.has('secondwind') ? 2 : 1);
      t.hand.push(...got);
      const h = takeHit(t, false);
      const rs = h === Infinity ? -1000 : sum(got) * 0.5 + 1 - h;
      if (!best || rs > bs) {
        s.fallen = s.fallen.filter(c => !got.some(g => g.id === c.id));
        s.hand.push(...got); s.restedLast = true;
        if (trace) s.log.push(`  rest: ${got.map(c => c.o + c.v).join(' ')}`);
        break;
      }
    }
    if (!best || (!first && bs <= passScore)) break;
    const cs = best.map(id => s.hand.find(c => c.id === id)!);
    const r = play(s, best, true);
    if (trace) s.log.push(`  play ${cs.map(c => c.o + c.v).join(' ')}: ${r.dmg} dmg, boss ${left(s)} left`);
    first = false;
    if (left(s) <= 0) return;
    if (!r.rally || extras-- <= 0 || !s.hand.length) break;
  }
  // Phase change happens before the hit, so the new intent is the one that lands.
  const b = boss(s);
  if (b.phases.length > 1 && s.phase === 0 && s.dmg * 2 >= hpOf(s)) { s.phase = 1; s.step = 0; if (trace) s.log.push('  phase two'); }
  const hit = hitNow(s);
  const h = takeHit(s, true);
  if (trace) s.log.push(`  hit ${hit}: ${h === Infinity ? 'climb ends' : `hand ${s.hand.map(c => c.o + c.v).join(' ')}`}`);
  if (s.lost) return;
  if (left(s) <= 0) return;
  draw(s, KNOBS.draw);
  s.step++; s.turn++; s.fightTurn++;
  if (!s.hand.length && !(s.fallen.length && canRest(s))) s.lost = true;
}

const company = (s: S) => [...s.deck, ...s.hand, ...s.resting];

function camp(s: S, opts: Opts) {
  const rng = mkRng(s.seed, 'design', 'camp', s.floor);
  const all = company(s);
  const actFinal = s.floor % 3 === 2;
  if (!opts.noCamp) {
    if (actFinal) { all.push(...s.fallen); s.fallen = []; }
    let watches = KNOBS.watches + (s.hon.has('ledger') ? 1 : 0) + (s.swift ? 1 : 0);
    let free = (s.hon.has('vigil') ? 1 : 0) + (s.lead === 'C' ? 2 : 0);
    s.fallen.sort((a, b) => b.v - a.v);
    while (free-- > 0 && s.fallen.length) all.push(s.fallen.shift()!);
    while (watches-- > 0) {
      if (s.fallen.length >= 2) { all.push(...s.fallen.splice(0, KNOBS.tend)); continue; }
      if (int(rng, 0, 1) === 0) {
        const o = ORDERS[int(rng, 0, 3)];
        all.push({ id: s.nextId++, o, v: int(rng, KNOBS.recruitMin, KNOBS.recruitMax) });
      } else {
        const low = all.filter(c => !c.cap && c.v < 10).sort((a, b) => a.v - b.v)[0];
        if (low) low.v = Math.min(10, low.v + KNOBS.drill);
      }
    }
    if (actFinal) { const o = ORDERS[int(rng, 0, 3)]; all.push({ id: s.nextId++, o, v: 11, cap: true }); }
  }
  if (!opts.noHonours) {
    const pool = HONOURS.filter(h => !s.hon.has(h));
    if (pool.length) { const h = pool[int(rng, 0, pool.length - 1)]; s.hon.add(h); s.first ??= h; }
  }
  s.deck = shuffle(mkRng(s.seed, 'design', 'deck', s.floor + 1), all);
  s.hand = []; s.resting = [];
}

interface Opts { noHonours: boolean; noCamp: boolean; lead?: Order; trace: boolean }

function climb(seed: string, opts: Opts): S {
  const deck: Card[] = [];
  let id = 1;
  for (const o of ORDERS) for (let v = 2; v <= 10; v++) deck.push({ id: id++, o, v });
  const lead = opts.lead ?? ORDERS[int(mkRng(seed, 'design', 'lead'), 0, 3)];
  const s: S = {
    seed, floor: 0, lead, hon: new Set(), deck: shuffle(mkRng(seed, 'design', 'deck', 0), deck), hand: [], resting: [], fallen: [], coffer: [],
    dmg: 0, step: 0, phase: 0, turn: 0, fightTurn: 0, guard: 0, held: 0, warriors: 0, restedLast: false, plays: 0, chorus: false, shard: false, litanyUsed: false, overture: false,
    shadowStart: int(mkRng(seed, 'design', 'shadow'), 0, 3), nextId: 100, lost: false, swift: false, log: [],
  };
  for (; s.floor < BOSSES.length; s.floor++) {
    s.dmg = 0; s.step = 0; s.phase = 0; s.fightTurn = 0; s.guard = 0; s.plays = 0; s.restedLast = false; s.chorus = false;
    s.held = s.lead === 'P' ? 5 : 0;
    s.warriors = s.hon.has('firstblood') ? 1 : 0;
    s.shard = s.hon.has('dawnshard'); s.litanyUsed = false; s.overture = false;
    draw(s, handSize(s));
    if (opts.trace) s.log.push(`${boss(s).name}: company ${company(s).length}, fallen ${s.fallen.length}, honours ${[...s.hon].join(',')}`);
    for (let i = 0; i < 60 && !s.lost && left(s) > 0; i++) fightTurn(s, opts.trace);
    if (s.lost || left(s) > 0) { s.lost = true; return s; }
    s.fallen.push(...s.coffer); s.coffer = [];
    s.swift = s.fightTurn + 1 <= boss(s).par;
    turnsBy[s.floor].push(s.fightTurn + 1);
    fallenBy[s.floor].push(s.fallen.length);
    if (s.floor < BOSSES.length - 1) camp(s, opts);
  }
  return s;
}

const turnsBy: number[][] = BOSSES.map(() => []);
const fallenBy: number[][] = BOSSES.map(() => []);
const args = process.argv.slice(2);
const runs = Number(args.find(a => /^\d+$/.test(a)) ?? 3000);
const opts: Opts = { noHonours: args.includes('--no-honours'), noCamp: args.includes('--no-camp'), lead: args.find(a => a.startsWith('--lead='))?.slice(7) as Order | undefined, trace: args.includes('--trace') };
const res = Array.from({ length: runs }, (_, i) => climb(`DESIGN${i}`, opts));
if (opts.trace) console.log(res[0].log.join('\n'));
const pct = (n: number, d = runs) => `${((n / d) * 100).toFixed(1)}%`;
const avg = (a: number[]) => a.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1) : '-';
console.log(`${runs} greedy climbs${opts.lead ? `, lead ${opts.lead}` : ''}${opts.noHonours ? ', no honours' : ''}${opts.noCamp ? ', no camp' : ''}`);
BOSSES.forEach((b, f) => {
  const reached = res.filter(s => s.floor >= f).length, beat = res.filter(s => s.floor > f).length;
  console.log(`  ${String(f + 1)} ${b.name.padEnd(18)} reached ${pct(reached).padStart(6)}  beat ${pct(beat).padStart(6)}  of those who reached ${pct(beat, reached || 1).padStart(6)}  turns ${avg(turnsBy[f])}  fallen after ${avg(fallenBy[f])}`);
});
console.log(`  summit: ${pct(res.filter(s => !s.lost).length)}`);
if (!opts.lead) for (const o of ORDERS) { const g = res.filter(s => s.lead === o); console.log(`  lead ${o}: summit ${pct(g.filter(s => !s.lost).length, g.length || 1)} of ${g.length}`); }
if (args.includes('--by-honour')) for (const h of HONOURS) { const g = res.filter(s => s.first === h); console.log(`  first honour ${h.padEnd(12)} summit ${pct(g.filter(s => !s.lost).length, g.length || 1)} of ${g.length}`); }

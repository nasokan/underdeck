// Overdeck balance check: a greedy bot climbs many seeded towers. It looks one play ahead and no further,
// so treat its results as a floor. It reads only what the player can see: hand, piles, boss and intent.
// Usage: npm run tower-sim -- [climbs]
import { ORDER_KEYS, TOWER_BOSSES, TOWER_FLOORS } from '../src/tower-data';
import { TCard, Tower, bossLeft, canRest, cheapestPayment, intent, mend, newTower, pass, pay, play, preview, rest } from '../src/tower';

/** Candidate plays: every single card, the strongest and weakest banners of two and three, and two full parties. */
function options(T: Tower): number[][] {
  const out: number[][] = T.hand.map(c => [c.id]);
  const by = (o: string) => T.hand.filter(c => c.order === o).sort((a, b) => b.v - a.v);
  for (const o of ORDER_KEYS) {
    const cs = by(o);
    for (const n of [2, 3]) if (cs.length >= n) out.push(cs.slice(0, n).map(c => c.id), cs.slice(-n).map(c => c.id));
  }
  if (ORDER_KEYS.every(o => by(o).length)) out.push(ORDER_KEYS.map(o => by(o)[0].id), ORDER_KEYS.map(o => by(o).at(-1)!.id));
  return out;
}

function score(T: Tower, ids: number[]): number {
  const p = preview(T, ids);
  if (!p.ok) return -Infinity;
  const cards = ids.map(id => T.hand.find(c => c.id === id)!);
  const left = bossLeft(T), unblocked = Math.max(0, intent(T).dmg - T.guard);
  let s = Math.min(p.dmg, left) + (p.kills ? 40 : 0);
  if (!p.kills) s += Math.min(p.guard, unblocked) * 1.1;
  s += p.mend * 4 + p.draw * 3 + (p.extra ? 2 : 0);
  s -= cards.reduce((n, c) => n + 2.5 + 0.35 * c.v, 0);
  return s;
}

const strongest = (cs: TCard[], n: number) => [...cs].sort((a, b) => b.v - a.v).slice(0, n).map(c => c.id);

function step(T: Tower) {
  if (T.phase === 'pay') return pay(T, cheapestPayment(T));
  if (T.phase === 'mend') return mend(T, strongest(T.fallen, T.mendsOwed));
  let best: number[] | null = null, bestScore = -Infinity;
  for (const o of options(T)) { const s = score(T, o); if (s > bestScore) { bestScore = s; best = o; } }
  if (T.phase === 'extra') return best && bestScore > 0 ? play(T, best) : pass(T);
  if (canRest(T) && (!best || (bestScore < -3 && T.hand.length <= 3))) return rest(T, strongest(T.fallen, 1)[0]);
  return play(T, best!);
}

function climb(seed: string) {
  const T = newTower(seed);
  for (let i = 0; i < 2000 && T.screen === 'climb'; i++) step(T);
  return T;
}

const runs = Number(process.argv.slice(2).find(a => /^\d+$/.test(a)) ?? 3000);
if (!Number.isInteger(runs) || runs < 1) throw new Error('Climb count must be a positive integer.');
const res = Array.from({ length: runs }, (_, i) => climb(`TOWER${i}`));
const pct = (n: number) => `${((n / runs) * 100).toFixed(1)}%`;
console.log(`${runs} greedy bot climbs`);
for (let f = 0; f < TOWER_FLOORS; f++) console.log(`  beat ${TOWER_BOSSES[f].name} (${TOWER_BOSSES[f].floor}): ${pct(res.filter(T => T.floor > f).length)}`);
const wins = res.filter(T => T.screen === 'summit');
console.log(`  reached the summit: ${pct(wins.length)}`);
if (wins.length) console.log(`  turns in a winning climb: ${(wins.reduce((n, T) => n + T.turn, 0) / wins.length).toFixed(1)} on average, cards fallen ${(wins.reduce((n, T) => n + T.lostCards, 0) / wins.length).toFixed(1)}`);
console.log(`  stalled: ${res.filter(T => T.screen === 'climb').length}`);

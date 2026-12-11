// A simple bot for the Lab, to set targets. It sees only face-up cards and the street.
// Usage: npx tsx scripts/fair-sim.ts [runs]
import { LAB_RINGS, LCard, Lab, canFlip, faceUp, flip, front, neighbours, newLab, take, takeScore, takes } from '../src/labyrinth';

function baseDeck(): LCard[] {
  const d: LCard[] = []; let id = 1;
  for (const suit of ['S', 'C', 'D', 'H'] as const) for (let v = 2; v <= 14; v++) d.push({ id: id++, suit, v });
  d.push({ id: id++, suit: 'J', v: 0 }, { id: id++, suit: 'J', v: 0 });
  return d;
}

/** Longest walk the bot can see from here, by depth-first search over face-up cards. */
function reach(F: Lab, lead: LCard, heights: number[], depth: number): number {
  if (depth === 0) return 0;
  let best = 0;
  for (let i = 0; i < F.halls.length; i++) {
    const h = heights[i];
    if (!h) continue;
    const fromFront = F.halls[i].length - h;
    if (!faceUp(F, fromFront) && fromFront > 0) continue;
    const c = F.halls[i][h - 1];
    if (!neighbours(c, lead)) continue;
    heights[i]--;
    best = Math.max(best, 1 + reach(F, c, heights, depth - 1));
    heights[i]++;
  }
  return best;
}

function playOne(seed: string, day: number, deck: LCard[]) {
  const F = newLab(seed, day, deck);
  while (!F.done) {
    const ts = takes(F);
    if (!ts.length) { if (canFlip(F)) flip(F); else break; continue; }
    let pick = ts[0], bestScore = -1;
    for (const i of ts) {
      const heights = F.halls.map(s => s.length);
      heights[i]--;
      const s = takeScore(F, i).pts + 3 * reach(F, front(F, i)!, heights, 5);
      if (s > bestScore) { bestScore = s; pick = i; }
    }
    take(F, pick);
  }
  return F;
}

const runs = Number(process.argv[2]) || 2000;
for (let day = 0; day < LAB_RINGS.length; day++) {
  const scores: number[] = []; let swept = 0;
  for (let r = 0; r < runs; r++) { const F = playOne(`SIM${r}`, day, baseDeck()); scores.push(F.score); if (F.swept) swept++; }
  scores.sort((a, b) => a - b);
  const pct = (p: number) => scores[Math.floor(p * (runs - 1))];
  const win = scores.filter(s => s >= LAB_RINGS[day].target).length / runs;
  console.log(`${LAB_RINGS[day].name}: target ${LAB_RINGS[day].target}, bot wins ${(win * 100).toFixed(1)}%, sweeps ${(swept / runs * 100).toFixed(1)}%, score p10 ${pct(0.1)} p25 ${pct(0.25)} p50 ${pct(0.5)} p75 ${pct(0.75)} p90 ${pct(0.9)}`);
}

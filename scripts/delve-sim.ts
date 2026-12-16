// Scripted playthroughs of the delve. Usage: npm run delve:sim -- [runs] [knob=value ...] [--naive]
// Example: npm run delve:sim -- 2000 beastBonus=2 rooms=10
import { Cfg, DEFAULTS, KIND, NO_TRAINING, Suit, Training, newDelve } from '../src/delve/rules';
import { choose, chooseNaive, playOut } from './delve-policy';

const args = process.argv.slice(2);
const runs = Number(args.find(a => /^\d+$/.test(a)) ?? 2000);
const naive = args.includes('--naive');
const cfg: Partial<Cfg> = {};
const training: Training = { ...NO_TRAINING };
for (const a of args.filter(x => x.includes('='))) {
  const [k, v] = a.split('=');
  // train.S=2 train.vigor=1 set training levels
  if (k.startsWith('train.')) { (training as unknown as Record<string, number>)[k.slice(6)] = Number(v); continue; }
  if (!(k in DEFAULTS)) throw new Error(`unknown knob ${k}`);
  (cfg as Record<string, unknown>)[k] = v.includes(',') || Array.isArray((DEFAULTS as unknown as Record<string, unknown>)[k]) ? v.split(',').filter(Boolean).map(Number) : Number(v);
}

export function report(runs: number, cfg: Partial<Cfg>, naive = false, train: Training = NO_TRAINING) {
  const res = Array.from({ length: runs }, (_, i) => playOut(newDelve(`DELVE${i}`, cfg, train), naive ? chooseNaive : choose));
  const c = { ...DEFAULTS, ...cfg };
  const won = res.filter(g => g.over === 'won');
  const avg = (f: (g: (typeof res)[number]) => number, of = res) => (of.length ? of.reduce((n, g) => n + f(g), 0) / of.length : 0);
  const deaths = Array.from({ length: c.rooms }, (_, i) => res.filter(g => g.over === 'dead' && g.room === i + 1).length);
  const dmg = (s: Suit) => avg(g => g.stats.dmg[s]);
  return {
    win: won.length / runs, deaths,
    hpWon: avg(g => g.hp, won), close: won.filter(g => g.hp <= 5).length / Math.max(1, won.length),
    wounds: avg(g => g.stats.wounds), healed: avg(g => g.stats.healed), reshuffles: avg(g => g.stats.reshuffles),
    rose: avg(g => g.stats.rose), leftover: avg(g => g.stats.leftover),
    gold: avg(g => g.gold), answered: avg(g => g.stats.answered ?? 0), endured: avg(g => g.stats.endured ?? 0), followed: avg(g => g.stats.followed ?? 0), hazardDmg: avg(g => g.stats.hazardDmg ?? 0),
    idle: res.reduce((n, g) => n + (g.stats.idle ?? 0), 0) / res.reduce((n, g) => n + (g.stats.dealt ?? 0), 0),
    idleItems: res.reduce((n, g) => n + (g.stats.idleItems ?? 0), 0) / Math.max(1, res.reduce((n, g) => n + (g.stats.idle ?? 0), 0)),
    cantLead: res.reduce((n, g) => n + (g.stats.cantLead ?? 0), 0) / res.reduce((n, g) => n + (g.stats.dealt ?? 0), 0),
    shortRooms: res.reduce((n, g) => n + (g.stats.shortRooms ?? 0), 0) / res.reduce((n, g) => n + g.room, 0),
    idleRooms: res.reduce((n, g) => n + (g.stats.idleRooms ?? 0), 0) / res.reduce((n, g) => n + (g.over === 'won' ? g.room : g.room - 1), 0),
    dmg: Object.fromEntries((['S', 'C', 'D', 'H'] as Suit[]).map(s => [KIND[s], +dmg(s).toFixed(1)])),
  };
}

if (process.argv[1]?.endsWith('delve-sim.ts')) {
  const r = report(runs, cfg, naive, training);
  const pct = (n: number) => `${(n * 100).toFixed(1)}%`;
  console.log(`${runs} ${naive ? 'naive' : 'planner'} delves${Object.keys(cfg).length ? ' with ' + JSON.stringify(cfg) : ''}`);
  console.log(`  won: ${pct(r.win)}   health left when winning: ${r.hpWon.toFixed(1)}   wins at 5 health or less: ${pct(r.close)}`);
  console.log(`  deaths by room: ${r.deaths.map((n, i) => `${i + 1}:${pct(n / runs)}`).join('  ')}`);
  console.log(`  per delve: wounds ${r.wounds.toFixed(1)}, healed ${r.healed.toFixed(1)}, reshuffles ${r.reshuffles.toFixed(2)}, Undead risen ${r.rose.toFixed(1)}, hits from monsters left standing ${r.leftover.toFixed(1)}`);
  console.log(`  cards dealt that cannot lead a fight: ${pct(r.cantLead)}; rooms dealt fewer leaders than monsters: ${pct(r.shortRooms)}`);
  console.log(`  cards dealt that were neither played nor carried: ${pct(r.idle)} (${pct(r.idleItems)} of those are items); rooms with at least one: ${pct(r.idleRooms)}`);
  console.log(`  hazards per delve: answered ${r.answered.toFixed(1)}, left ${r.endured.toFixed(1)}, followed ${r.followed.toFixed(1)}, health lost to them ${r.hazardDmg.toFixed(1)}; gold earned ${r.gold.toFixed(0)}`);
  console.log(`  damage taken by type: ${JSON.stringify(r.dmg)}`);
}

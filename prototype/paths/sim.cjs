// node prototype/paths/sim.cjs [runs]: bots for tuning the proof of concept numbers.
const fs = require('fs'), path = require('path');
new Function(fs.readFileSync(path.join(__dirname, 'rules.js'), 'utf8')).call(globalThis);
const R = globalThis.Rules, N = +process.argv[2] || 2000;
const clone = o => JSON.parse(JSON.stringify(o));

// Labyrinth. careless: furthest legal step, else the first plank that connects, else rest.
function careless(L) {
  while (!L.over) {
    const s = R.labSteps(L);
    if (s.length) { R.labStep(L, s[s.length - 1]); continue; }
    const h = R.labPlanks(L);
    if (h.length) R.labPlank(L, h[0]); else R.labRest(L);
  }
}
// planner: walks the stride that reaches furthest, and when stuck lays the plank whose stride reaches furthest.
function far(L) {
  let top = { val: L.over === 'won' ? 99 : L.pos, acts: [] };
  for (const i of R.labSteps(L)) { const n = clone(L); n.owed = false; R.labStep(n, i); const r = far(n); if (r.val > top.val) top = { val: r.val, acts: [i, ...r.acts] }; }
  return top;
}
function planner(L) {
  while (!L.over) {
    let r = far(L);
    if (!r.acts.length) {
      let pick = -1, val = -1;
      for (const h of R.labPlanks(L)) { const n = clone(L); R.labPlank(n, h); const f = far(n); if (f.val > val) { val = f.val; pick = h; } }
      if (pick < 0) { R.labRest(L); continue; }
      R.labPlank(L, pick); r = far(L);
    }
    for (const i of r.acts) if (!L.over) R.labStep(L, i);
  }
}
function labRun(bot, o) {
  let won = 0, thread = 0, lead = 0, planks = 0, rests = 0, close = 0;
  for (let i = 0; i < N; i++) { const L = R.labNew(1000 + i, o); bot(L); planks += L.planks; rests += L.rests; if (L.over === 'won') { won++; thread += L.thread; const d = L.pos - Math.max(L.beast, 0); lead += d; if (d <= 6) close++; } }
  return `${(100 * won / N).toFixed(0)}% reach the heart (${(100 * close / N).toFixed(0)}% with a lead of 6 or less), ${(planks / N).toFixed(1)} planks, ${(rests / N).toFixed(1)} rests, Thread ${(thread / Math.max(won, 1)).toFixed(0)}, lead ${(lead / Math.max(won, 1)).toFixed(1)}`;
}
for (const o of process.env.LABOPT ? JSON.parse(process.env.LABOPT) : [{}]) {
  console.log('Labyrinth', JSON.stringify(o));
  console.log('  careless bot:', labRun(careless, o));
  console.log('  planner bot:', labRun(planner, o));
}

// Maze. random: any legal card. reader: sees the Keeper's hand, wins boons and ducks traps with the cheapest card that works.
function mazeRun(bot, opts) {
  let out = 0, rich = 0, gold = 0, hoard = 0, life = 0, won = 0;
  for (let i = 0; i < N; i++) {
    const M = R.mazeNew(5000 + i, opts);
    while (!M.over) { R.mazePlay(M, bot(M).id); if (!M.over) R.mazeNext(M); }
    if (M.over === 'out') { out++; gold += M.gold; hoard += M.hoard; life += M.life; won += M.won; if (M.gold > M.hoard) rich++; }
  }
  return `${(100 * out / N).toFixed(0)}% escape, ${(100 * rich / N).toFixed(0)}% richer than the Keeper, gold ${(gold / out).toFixed(0)} v ${(hoard / out).toFixed(0)}, life ${(life / out).toFixed(1)}, tricks won ${(won / out).toFixed(1)}`;
}
const random = M => { const l = R.mazeLegal(M); return l[(M.j * 7 + M.seed) % l.length]; };
function reader(M) {
  const legal = R.mazeLegal(M), L = R.door(M.doors[M.j].lit);
  const wantWin = L.boon || (L.life === -1) || (L.gold < 0 && M.gold === 0);
  const wins = c => { if (M.leader === 'you') { const k = R.keeperFollow(M, c); return !(k.s === c.s && k.v > c.v); } return c.s === M.trick.keeper.s && c.v > M.trick.keeper.v; };
  const ok = legal.filter(c => wins(c) === wantWin).sort((a, b) => a.v - b.v);
  if (ok.length) return wantWin ? ok[0] : ok[ok.length - 1];
  return legal.slice().sort((a, b) => a.v - b.v)[0];
}
for (const life of process.env.LIFE ? JSON.parse(process.env.LIFE) : [R.MAZE.life]) for (const lead of ['winner', 'you', 'keeper']) {
  console.log('Maze, lead:', lead, 'life', life);
  console.log('  random bot:', mazeRun(random, { lead, life }));
  console.log('  reader bot:', mazeRun(reader, { lead, life }));
}

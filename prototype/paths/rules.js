// Labyrinth and Maze proof of concept: rules only, no DOM. Loaded by index.html and by sim.cjs.
// Every number here is a first guess tuned with sim.cjs, not a settled design.
(function (root) {
  'use strict';
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffled(seed) {
    const rng = mulberry32(seed), d = [];
    for (const s of 'SHDC') for (let v = 2; v <= 14; v++) d.push({ id: s + v, s, v });
    for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
    return d;
  }
  const RANK = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
  const SYM = { S: '♠', H: '♥', D: '♦', C: '♣' };
  const rank = c => RANK[c.v] || String(c.v);
  const name = c => rank(c) + SYM[c.s];
  const bySuit = (a, b) => 'SHDC'.indexOf(a.s) - 'SHDC'.indexOf(b.s) || a.v - b.v;

  // ---------------------------------------------------------------- Labyrinth
  const LAB = {
    cols: 7, rows: 5,     // the spiral; the last cell is the heart, the rest are cards
    reach: 3,             // how far ahead your torch shows a step
    hand: 5, handMax: 8,
    beastStart: -5,       // the beast starts this many steps outside the gate
    rest: 3,              // cards drawn when you rest
    pace: [2, 2, 3],      // how far the beast moves each time you lay a plank or rest (the last value repeats)
    leadBonus: 3,         // Thread for each step of lead you keep at the heart
  };
  /** One rank apart. The Ace sits beside the King and the 2. */
  const beside = (a, b) => { const d = Math.abs(a.v - b.v); return d === 1 || d === 12; };

  function labNew(seed, opts) {
    const d = shuffled(seed), n = LAB.cols * LAB.rows - 1, o = Object.assign({}, LAB, opts);
    const path = d.slice(0, n);
    return {
      seed, path, goal: n, pos: 0, foot: path[0], plank: false, owed: false,
      hand: d.slice(n, n + LAB.hand).sort(bySuit), stock: d.slice(n + LAB.hand),
      beast: o.beastStart, rest: o.rest, pace: o.pace, ticks: 0, stride: 0, best: 0, thread: 0, planks: 0, rests: 0, over: null,
      msg: 'You start on ' + name(path[0]) + ', top left. The beast is ' + -o.beastStart + ' steps behind you.',
    };
  }
  /** How far the beast moves the next time you give it time. */
  const labPace = L => L.pace[Math.min(L.ticks, L.pace.length - 1)];
  /** Cells you could step to from a footing card (default: the one you stand on). */
  function labSteps(L, foot) {
    if (L.over) return [];
    const f = foot || L.foot, out = [];
    for (let i = L.pos + 1; i <= Math.min(L.pos + LAB.reach, L.goal); i++) if (i === L.goal || beside(L.path[i], f)) out.push(i);
    return out;
  }
  /** Hand cards that would connect to a card in reach if laid as a plank. */
  const labPlanks = L => (L.over || L.owed ? [] : L.hand.map((c, i) => (labSteps(L, c).length ? i : -1)).filter(i => i >= 0));
  function beastMoves(L) {
    const p = labPace(L); L.ticks++; L.beast += p;
    if (L.beast >= L.pos) { L.beast = L.pos; L.over = 'caught'; L.msg = 'The beast moved ' + p + ' steps and caught you.'; }
    return p;
  }
  function labStep(L, i) {
    if (!labSteps(L).includes(i)) return false;
    L.stride++; L.best = Math.max(L.best, L.stride); L.thread += L.stride;
    const from = L.foot; L.pos = i; L.plank = false;
    if (i === L.goal) {
      const lead = L.pos - Math.max(L.beast, 0);
      L.owed = false; L.bonus = lead * LAB.leadBonus; L.thread += L.bonus; L.over = 'won';
      L.msg = 'You reach the heart, ' + lead + ' steps ahead of the beast.';
      return true;
    }
    L.foot = L.path[i];
    L.msg = 'You stepped from ' + name(from) + ' to ' + name(L.foot) + '. ' + (L.stride > 1 ? L.stride + ' steps in a row: +' + L.stride + ' points.' : '+1 point.');
    if (L.owed) { L.owed = false; const p = beastMoves(L); if (!L.over) L.msg += ' Playing a card took time, so the beast moved ' + p + ' closer.'; }
    return true;
  }
  /** Lay a hand card over the card you stand on. It becomes your footing, a new stride begins, and the beast moves once you step off it. */
  function labPlank(L, hi) {
    if (!labPlanks(L).includes(hi)) return false;
    const c = L.hand.splice(hi, 1)[0];
    L.foot = c; L.plank = true; L.owed = true; L.stride = 0; L.planks++;
    L.msg = 'You played ' + name(c) + ' onto your spot. You now count as standing on it.';
    return true;
  }
  /** Rest: draw cards while the beast gains on you. */
  function labRest(L) {
    if (L.over || L.owed) return false;
    L.stride = 0; L.rests++;
    const p = beastMoves(L);
    if (L.over) return true;
    const drew = [];
    while (drew.length < L.rest && L.stock.length && L.hand.length < LAB.handMax) { const c = L.stock.pop(); drew.push(name(c)); L.hand.push(c); }
    L.hand.sort(bySuit);
    L.msg = 'You rested. The beast moved ' + p + ' closer. ' + (drew.length ? 'You drew ' + drew.join(', ') + '.' : L.stock.length ? 'Your hand is full.' : 'No cards are left to draw.');
    return true;
  }
  /** Spiral order of cells, from the top left corner inward: [col, row] for each step of the path. */
  function spiral(cols, rows) {
    const out = []; let l = 0, t = 0, r = cols - 1, b = rows - 1;
    while (l <= r && t <= b) {
      for (let c = l; c <= r; c++) out.push([c, t]);
      for (let w = t + 1; w <= b; w++) out.push([r, w]);
      if (t < b) for (let c = r - 1; c >= l; c--) out.push([c, b]);
      if (l < r) for (let w = b - 1; w > t; w--) out.push([l, w]);
      l++; t++; r--; b--;
    }
    return out;
  }

  // ---------------------------------------------------------------- Maze
  const MAZE = { junctions: 12, hand: 14, life: 7 };
  const tier = v => (v <= 5 ? 1 : v <= 9 ? 2 : v <= 13 ? 3 : 4);
  /** What a door card does to whoever walks through it. Red doors help, black doors harm. */
  function door(c) {
    if (c.s === 'D') return { kind: 'Treasure', boon: true, gold: c.v, text: 'Take ' + c.v + ' gold' };
    if (c.s === 'H') return { kind: 'Shrine', boon: true, life: tier(c.v), text: 'Heal ' + tier(c.v) + ' life' };
    if (c.s === 'S') return { kind: 'Ambush', boon: false, life: -tier(c.v), text: 'Lose ' + tier(c.v) + ' life' };
    return { kind: 'Thief', boon: false, gold: -c.v, text: 'Lose up to ' + c.v + ' gold' };
  }
  function mazeNew(seed, opts) {
    const d = shuffled(seed), o = Object.assign({ lead: 'winner', open: true, life: MAZE.life }, opts);
    const J = MAZE.junctions, doors = [];
    for (let i = 0; i < J; i++) doors.push({ lit: d[2 * i], dark: d[2 * i + 1] });
    const M = {
      seed, opts: o, doors, j: 0,
      you: d.slice(2 * J, 2 * J + MAZE.hand).sort(bySuit), keeper: d.slice(2 * J + MAZE.hand, 2 * J + 2 * MAZE.hand).sort(bySuit),
      life: o.life, max: o.life, gold: 0, hoard: 0, leader: o.lead === 'keeper' ? 'keeper' : 'you',
      phase: 'play', trick: null, over: null, seen: {}, won: 0, msg: '',
    };
    mazeOpen(M);
    return M;
  }
  const lit = M => M.doors[M.j].lit;
  /** The Keeper leads: its highest card when the lit door helps, its lowest when it harms. Ties go to its longer suit. */
  function keeperLead(M) {
    const boon = door(lit(M)).boon, len = s => M.keeper.filter(c => c.s === s).length;
    return M.keeper.slice().sort((a, b) => (boon ? b.v - a.v : a.v - b.v) || len(b.s) - len(a.s) || bySuit(a, b))[0];
  }
  /** The Keeper answers your lead. It follows suit, and gets the result it wants with the cheapest card that does it. */
  function keeperFollow(M, c) {
    const suit = M.keeper.filter(k => k.s === c.s);
    if (!suit.length) return M.keeper.slice().sort((a, b) => a.v - b.v || bySuit(a, b))[0];
    if (door(lit(M)).boon) return suit.find(k => k.v > c.v) || suit[0];
    const under = suit.filter(k => k.v < c.v);
    return under.length ? under[under.length - 1] : suit[0];
  }
  function mazeOpen(M) {
    M.seen[lit(M).id] = 1; M.phase = 'play';
    M.trick = { lead: null, you: null, keeper: null, winner: null };
    if (M.leader === 'keeper') {
      const c = keeperLead(M); M.keeper.splice(M.keeper.indexOf(c), 1); M.trick.keeper = c; M.seen[c.id] = 1;
      M.msg = 'The Keeper played ' + name(c) + ' first.';
    } else M.msg = 'You play first.';
  }
  /** Cards you may play now. */
  function mazeLegal(M) {
    if (M.over || M.phase !== 'play') return [];
    if (M.leader === 'keeper') { const suit = M.you.filter(c => c.s === M.trick.keeper.s); return suit.length ? suit : M.you.slice(); }
    return M.you.slice();
  }
  function mazePlay(M, id) {
    const c = mazeLegal(M).find(x => x.id === id);
    if (!c) return false;
    M.you.splice(M.you.indexOf(c), 1); M.trick.you = c;
    let win;
    if (M.leader === 'you') {
      const k = keeperFollow(M, c); M.keeper.splice(M.keeper.indexOf(k), 1); M.trick.keeper = k; M.seen[k.id] = 1;
      win = !(k.s === c.s && k.v > c.v);
    } else win = c.s === M.trick.keeper.s && c.v > M.trick.keeper.v;
    M.trick.winner = win ? 'you' : 'keeper';
    const d = M.doors[M.j], L = door(d.lit), D = door(d.dark);
    M.seen[d.dark.id] = 1;
    const take = e => {
      if (e.gold) { const g = e.gold < 0 ? -Math.min(M.gold, -e.gold) : e.gold; M.gold += g; return (g < 0 ? 'lose ' + -g : 'take ' + g) + ' gold'; }
      const before = M.life; M.life = Math.max(0, Math.min(M.max, M.life + e.life));
      return (e.life < 0 ? 'lose ' + (before - M.life) : 'heal ' + (M.life - before)) + ' life';
    };
    if (win) { M.won++; M.msg = 'Your card won, so you went through the lit door. ' + L.kind + ': you ' + take(L) + '.'; }
    else {
      if (L.kind === 'Treasure') M.hoard += L.gold;
      M.msg = 'The Keeper\'s card won' + (L.kind === 'Treasure' ? ' and it keeps the ' + L.gold + ' gold' : '') + ', so you went through the dark door. ' + D.kind + ': you ' + take(D) + '.';
    }
    M.phase = 'result';
    if (M.life <= 0) { M.over = 'dead'; M.msg += ' You fall in the maze.'; }
    else if (M.j === MAZE.junctions - 1) { M.over = 'out'; M.msg += ' The exit is ahead.'; }
    return true;
  }
  function mazeNext(M) {
    if (M.over || M.phase !== 'result') return false;
    M.leader = M.opts.lead === 'winner' ? M.trick.winner : M.opts.lead;
    M.j++; mazeOpen(M);
    return true;
  }

  const api = { LAB, MAZE, SYM, rank, name, bySuit, beside, labNew, labPace, labSteps, labStep, labPlank, labPlanks, labRest, spiral, door, mazeNew, mazeLegal, mazePlay, mazeNext, keeperLead, keeperFollow, shuffled };
  root.Rules = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

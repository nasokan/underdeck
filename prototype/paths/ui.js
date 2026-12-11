// Rendering and input for the Labyrinth and Maze proof of concept. Rules live in rules.js.
(function () {
  'use strict';
  const R = window.Rules, view = document.getElementById('view');
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const newSeed = () => Math.floor(Math.random() * 2 ** 31);
  const clone = o => JSON.parse(JSON.stringify(o));
  const red = c => c.s === 'H' || c.s === 'D';
  const face = (c, tag, attrs) => `<${tag || 'div'} class="card${red(c) ? ' red' : ''}" ${attrs || ''}><b>${R.rank(c)}</b><i>${R.SYM[c.s]}</i></${tag || 'div'}>`;
  const stat = (label, v, cls) => `<span class="stat ${cls || ''}">${label} <b>${v}</b></span>`;

  let mode = 'labyrinth';
  // The first deal of each game is a fixed one that teaches well: a free step, then a stuck spot; a good door, then a bad one.
  let L, lSeed = 26, undo = null;
  let M, mSeed = 574, mOpts = { lead: 'winner', open: true }, wait = false;
  let guide = true;
  const intro = { labyrinth: true, maze: true };
  const mini = (r, s) => face({ v: r, s });
  const AGAIN = '<div class="row"><button type="button" class="btn quiet" data-act="again">Same deal again</button><button type="button" class="btn" data-act="new">New deal</button></div>';

  // ---- the guide: what to do now and why, worked out from the position ----
  /** The run of free steps that gets furthest from here. */
  function far(P) {
    let top = { val: P.over === 'won' ? 99 : P.pos, acts: [] };
    for (const i of R.labSteps(P)) { const n = clone(P); n.owed = false; R.labStep(n, i); const r = far(n); if (r.val > top.val) top = { val: r.val, acts: [i, ...r.acts] }; }
    return top;
  }
  function labAdvice() {
    if (L.over) return null;
    const steps = R.labSteps(L), pace = R.labPace(L), lead = L.pos - L.beast, mine = R.name(L.foot);
    const lo = R.rank({ v: L.foot.v === 2 ? 14 : L.foot.v - 1 }), hi = R.rank({ v: L.foot.v === 14 ? 2 : L.foot.v + 1 });
    if (steps.length) {
      const r = far(L), i = r.acts[0];
      if (steps.includes(L.goal)) return { step: L.goal, text: 'The heart is within reach. Click it to win.' };
      return { step: i, text: `You count as standing on <b>${mine}</b>, so you can step onto a <b>${lo}</b> or a <b>${hi}</b> among the next 3 cards. Click a card with a blue ring. Steps are free: the beast does not move.` + (steps.length > 1 || r.acts.length > 1 ? ` The pulsing one starts ${r.acts.length} steps in a row.` : '') };
    }
    const planks = R.labPlanks(L);
    if (planks.length) {
      let pick = planks[0], val = -1;
      for (const h of planks) { const n = clone(L); R.labPlank(n, h); const f = far(n); if (f.val > val) { val = f.val; pick = h; } }
      return { plank: pick, text: `You are stuck: none of the next 3 cards is a <b>${lo}</b> or a <b>${hi}</b>. Play a ringed card from your hand, below. It covers your ${mine} and you step from its number instead. This takes time, so the beast moves <b>${pace}</b> closer` + (lead - pace <= 2 ? ', which is dangerously near.' : '.') };
    }
    return { rest: true, text: `Nothing connects: not your ${mine}, and no card in your hand. Click <b>Rest</b> to draw new cards. The beast moves <b>${pace}</b> closer` + (lead <= pace ? ' and will catch you.' : '.') };
  }
  /** Would this card of yours win the round? Only knowable when the Keeper's hand is face up or it has already played. */
  function wins(c) {
    if (M.leader === 'keeper') return c.s === M.trick.keeper.s && c.v > M.trick.keeper.v;
    const k = R.keeperFollow(M, c); return !(k.s === c.s && k.v > c.v);
  }
  function mazeAdvice() {
    if (M.over || M.phase !== 'play') return null;
    const legal = R.mazeLegal(M), d = R.door(M.doors[M.j].lit), want = d.boon, known = M.opts.open || M.leader === 'keeper';
    const aim = want
      ? `The lit door is good (${d.text.toLowerCase()}), so you want to <b>win</b> this round.`
      : `The lit door is bad (${d.text.toLowerCase()}), so you want to <b>lose</b> this round and take your chances with the dark door.`;
    const first = M.leader === 'keeper'
      ? ` The Keeper played ${R.name(M.trick.keeper)}. ` + (legal[0].s === M.trick.keeper.s ? `You must answer with a ${R.SYM[M.trick.keeper.s]}: higher than ${R.rank(M.trick.keeper)} wins, lower loses.` : `You have no ${R.SYM[M.trick.keeper.s]}, so any card you play loses.`)
      : ' You play first, any card. The Keeper must answer in the same suit if it can, and the higher card wins.';
    if (!known) return { text: aim + first + (want ? ' A high card in a suit the Keeper is short of is your best bet.' : ' A low card is your best bet.') };
    const ok = legal.filter(c => wins(c) === want).sort((a, b) => a.v - b.v);
    const pick = ok[0] || legal.slice().sort((a, b) => a.v - b.v)[0];
    const tail = ok.length ? ` The tags on your cards show what each would do. The pulsing ${R.name(pick)} is the cheapest card that ${want ? 'wins' : 'loses'}.`
      : ` None of your cards can ${want ? 'win' : 'lose'} here, so spend your least useful card: the pulsing ${R.name(pick)}.`;
    return { play: pick.id, text: aim + first + tail };
  }

  // ------------------------------------------------------------ Labyrinth
  const CELLS = R.spiral(R.LAB.cols, R.LAB.rows);
  function labStart(seed) { lSeed = seed; L = R.labNew(seed); undo = null; render(); }

  function labView() {
    const steps = R.labSteps(L), planks = R.labPlanks(L), pace = R.labPace(L), lead = L.pos - L.beast;
    const tip = guide && !intro.labyrinth ? labAdvice() : null, rec = tip || {};
    const pts = (a, b) => CELLS.slice(Math.max(a, 0), b + 1).map(([c, r]) => `${c + 0.5},${r + 0.5}`).join(' ');
    const cells = CELLS.map(([c, r], i) => {
      const at = `style="grid-column:${c + 1};grid-row:${r + 1}"`;
      const cls = [i <= L.beast ? 'eaten' : i < L.pos ? 'walked' : '', i === L.pos ? 'here' : '', i === L.pos && L.plank ? 'plank' : '',
        steps.includes(i) ? 'can' : i > L.pos && i <= L.pos + R.LAB.reach ? 'near' : i > L.pos ? 'far' : '', rec.step === i ? 'rec' : ''].join(' ');
      const chips = (i === L.pos && L.over !== 'caught' ? '<span class="chip">You</span>' : i === 0 && L.beast < 0 ? '<span class="chip start">Start</span>' : '') + (i === L.beast ? '<span class="chip beast">Beast</span>' : '');
      if (i === L.goal) return `<div class="cell heart ${cls}" ${at} data-i="${i}"><${steps.includes(i) ? 'button type="button" data-step="' + i + '"' : 'div'} class="card">The heart</${steps.includes(i) ? 'button' : 'div'}>${chips}</div>`;
      const k = i === L.pos ? L.foot : L.path[i];
      return `<div class="cell ${cls}" ${at} data-i="${i}">${steps.includes(i) ? face(k, 'button', `type="button" data-step="${i}" aria-label="Step to ${R.name(k)}"`) : face(k)}${chips}</div>`;
    }).join('');
    const hand = L.hand.map((c, i) => face(c, 'button', `type="button" data-plank="${i}" ${planks.includes(i) ? '' : 'disabled'} aria-label="Play ${R.name(c)} onto your spot"`).replace('class="card', 'class="card' + (rec.plank === i ? ' rec' : ''))).join('');
    const restKills = lead <= pace;
    const sheet = intro.labyrinth ? `<div class="sheet intro"><div>
        <h2>The Labyrinth</h2>
        <ol>
          <li><b>Get to the heart.</b> The cards are one long path that winds from the top left corner into the centre. A beast follows you along it.</li>
          <li><b>Step by numbers.</b> You can step onto a card whose number is one higher or one lower than the card you are on. Suits do not matter.
            <div class="demo">${mini(7, 'S')}<span>to</span>${mini(8, 'H')}<em class="yes">yes</em>${mini(7, 'S')}<span>to</span>${mini(6, 'C')}<em class="yes">yes</em>${mini(7, 'S')}<span>to</span>${mini(11, 'D')}<em class="no">no</em></div>
            You may choose from the next 3 cards along the path, and keep stepping for as long as the numbers connect.</li>
          <li><b>When you are stuck,</b> play a card from your hand to change the number you stand on, or rest to draw more cards. Either one gives the beast time to move closer. If it reaches you, you lose.</li>
        </ol>
        <div class="row"><button type="button" class="btn" data-act="start">Start, and guide me</button></div></div></div>`
      : !L.over ? '' : L.over === 'won'
      ? `<div class="sheet"><div><h2>You reached the heart</h2><p>You finished ${L.bonus / R.LAB.leadBonus} steps ahead of the beast. Score ${L.thread}: ${L.thread - L.bonus} for steps in a row and ${L.bonus} for your lead. You played ${L.planks} cards and rested ${L.rests} times.</p>${AGAIN}</div></div>`
      : `<div class="sheet lost"><div><h2>The beast caught you</h2><p>You were ${L.goal - L.pos} steps from the heart.</p>${AGAIN}</div></div>`;
    const draws = Math.min(L.rest, L.stock.length, R.LAB.handMax - L.hand.length);
    return `<section class="play lab">
      <div class="top">
        <p class="goal"><b>Goal</b> Follow the path to the heart in the centre before the beast catches you.</p>
        <div class="strip">
          ${stat('The beast is', lead + ' behind you', restKills ? 'harm' : '')}
          ${stat('Steps to the heart', L.goal - L.pos)}
          ${stat('Score', L.thread, 'thread')}
        </div>
      </div>
      <div class="wrap"><div class="board">
        <svg viewBox="0 0 ${R.LAB.cols} ${R.LAB.rows}" preserveAspectRatio="none" aria-hidden="true">
          <polyline class="p-ahead" points="${pts(L.pos, L.goal)}"/><polyline class="p-walked" points="${pts(L.beast, L.pos)}"/>${L.beast > 0 ? `<polyline class="p-eaten" points="${pts(0, L.beast)}"/>` : ''}
        </svg>${cells}</div>${sheet}</div>
      <div class="coach${L.over === 'caught' ? ' bad' : ''}">
        <p class="was"><b>What happened</b> <span>${L.msg}</span>${L.owed && undo ? '<button type="button" class="btn quiet small" data-act="undo">Take the card back</button>' : ''}</p>
        ${tip ? `<p class="now"><b>What to do</b> <span>${tip.text}</span></p>` : ''}
      </div>
      <div class="tray">
        <span class="lbl"><b>Your hand</b><br>${L.stock.length} more to draw</span>
        <div class="hand">${hand || '<span class="lbl">Empty.</span>'}</div>
        <span class="grow"></span>
        <button type="button" class="btn ${restKills ? 'harm' : ''}${rec.rest ? ' rec' : ''}" data-act="rest" ${L.over || L.owed || intro.labyrinth ? 'disabled' : ''}>Rest: draw ${draws} card${draws === 1 ? '' : 's'}<small>The beast moves ${pace} closer</small></button>
      </div>
    </section>
    <aside class="side">
      <h2>The rules in full</h2>
      <ol>
        <li>The path winds from the top left corner to the heart. You can see every card.</li>
        <li><b>Step</b> onto any of the next ${R.LAB.reach} cards whose number is one above or below the card you are on. An Ace counts as next to both a King and a 2. Steps are free: the beast stays put.</li>
        <li><b>Stuck?</b> Play a hand card onto your spot. You now count as standing on that card. The beast moves.</li>
        <li><b>Rest</b> to draw ${R.LAB.rest} cards. The beast moves.</li>
        <li>The beast moves ${R.LAB.pace.slice(0, -1).join(', ')} and then ${R.LAB.pace[R.LAB.pace.length - 1]} steps every time after. If it reaches you, the run ends.</li>
        <li><b>Score.</b> Steps in a row score 1, then 2, then 3 and so on, until you play a card or rest. Reaching the heart adds ${R.LAB.leadBonus} for each step the beast is behind.</li>
      </ol>
      <h2>Reading the board</h2>
      <ul>
        <li>Blue ring: you can step there now.</li>
        <li>Dashed ring: where a hand card would let you step. Hover the hand card to see it.</li>
        <li>Faded cards are further than 3 ahead.</li>
        <li>Red striped cards are behind the beast.</li>
      </ul>
    </aside>`;
  }

  // ------------------------------------------------------------ Maze
  function mazeStart(seed) { mSeed = seed; M = R.mazeNew(seed, mOpts); wait = false; render(); }
  const fx = (e, who) => `<span class="fx ${e.boon ? 'good' : 'bad'}">${e.text}</span>`;
  function fan(cards, each) {
    let prev = null;
    return cards.map(c => { const g = prev && prev !== c.s ? ' gap' : ''; prev = c.s; return each(c, g); }).join('');
  }
  function mazeView() {
    const d = M.doors[M.j], Lf = R.door(d.lit), Df = R.door(d.dark), t = M.trick, done = M.phase === 'result' && !wait;
    const legal = wait || intro.maze ? [] : R.mazeLegal(M).map(c => c.id);
    const tip = guide && !intro.maze && !wait ? mazeAdvice() : null, rec = tip || {};
    const tags = guide && M.phase === 'play' && (M.opts.open || M.leader === 'keeper');
    const won = done && t.winner === 'you';
    const keeperHand = M.opts.open
      ? fan(M.keeper, (c, g) => face(c).replace('class="card', 'class="card' + g))
      : M.keeper.map(() => '<div class="back"></div>').join('');
    const yours = fan(M.you, (c, g) => face(c, 'button', `type="button" data-play="${c.id}" ${legal.includes(c.id) ? (tags ? 'data-out="' + (wins(c) ? 'wins' : 'loses') + '"' : '') : 'disabled'} aria-label="Play ${R.name(c)}"`).replace('class="card', 'class="card' + g + (rec.play === c.id ? ' rec' : '')));
    const slot = (who, c, label) => `<div class="slot${done && t.winner === who ? ' won' : ''}">${c ? face(c) : '<div class="empty"></div>'}<span>${done && t.winner === who ? (who === 'you' ? 'You won' : 'Keeper won') : label}</span></div>`;
    const showKeeper = t.keeper && (M.leader === 'keeper' || !wait);
    const seen = id => M.seen[id] || M.you.some(c => c.id === id) || (t.you && t.you.id === id) || (M.opts.open && M.keeper.some(c => c.id === id));
    const unseen = 'SHDC'.split('').map(s => {
      const xs = []; for (let v = 14; v >= 2; v--) if (!seen(s + v)) xs.push(R.rank({ v }));
      return `<div class="${s === 'H' || s === 'D' ? 'red' : ''}"><span>${R.SYM[s]}</span>${xs.length ? xs.map(x => `<span>${x}</span>`).join('') : '<s>none</s>'}</div>`;
    }).join('');
    const life = Array.from({ length: M.max }, (_, i) => `<i class="${i < M.life ? '' : 'off'}"></i>`).join('');
    const richer = M.gold > M.hoard;
    const sheet = intro.maze ? `<div class="sheet intro"><div>
        <h2>The Maze</h2>
        <ol>
          <li><b>Two doors, 12 times.</b> The lit door shows you what is behind it, good or bad. The dark door is a mystery. Get through all 12 alive.</li>
          <li><b>One card each decides your door.</b> You and the Keeper each play a card. In the same suit the higher number wins. A card of a different suit from the first one played always loses.
            <div class="demo">${mini(9, 'S')}<span>beats</span>${mini(6, 'S')}<em></em>${mini(4, 'S')}<span>beats</span>${mini(13, 'H')}<em>if the 4 was played first</em></div></li>
          <li><b>Win and you go through the lit door. Lose and you go through the dark one.</b> So try to win when the lit door is good, and try to lose when it is bad.</li>
        </ol>
        <div class="row"><button type="button" class="btn" data-act="start">Start, and guide me</button></div></div></div>`
      : !(M.over && done) ? '' : M.over === 'dead'
      ? `<div class="sheet lost"><div><h2>Lost in the maze</h2><p>You ran out of life at door ${M.j + 1} of ${R.MAZE.junctions}.</p>${AGAIN}</div></div>`
      : `<div class="sheet"><div><h2>${richer ? 'Out, and richer than the Keeper' : 'Out, but the Keeper kept more gold'}</h2><p>You leave with ${M.gold} gold and ${M.life} life. The Keeper kept ${M.hoard} gold. You won ${M.won} of ${R.MAZE.junctions} rounds.</p>${AGAIN}</div></div>`;
    const want = Lf.boon ? 'The Keeper wants this door for itself.' : 'The Keeper wants you to take this door.';
    return `<section class="play maze">
      <div class="top">
        <p class="goal"><b>Goal</b> Get through 12 pairs of doors alive, with more gold than the Keeper.</p>
        <div class="strip">
          ${stat('Doors', (M.j + 1) + ' of ' + R.MAZE.junctions)}
          <span class="stat">Your life <span class="pips" role="img" aria-label="${M.life} of ${M.max} life">${life}</span></span>
          ${stat('Your gold', M.gold, 'gold')}
          ${stat('Keeper\'s gold', M.hoard)}
        </div>
      </div>
      <div class="keeper"><div class="who"><h3>The Keeper</h3><small>its ${M.keeper.length} cards${M.opts.open ? '' : ', hidden'}</small></div><div class="fan">${keeperHand}</div></div>
      <div class="wrap"><div class="table">
        <div class="door lit ${done ? (won ? 'taken' : 'shut') : ''}">
          <h3>Lit door</h3>${face(d.lit)}<span class="kind">${Lf.kind}</span>${fx(Lf)}
          <span class="how">${done ? (won ? 'You went through.' : Lf.kind === 'Treasure' ? 'The Keeper kept it.' : 'It stays shut.') : 'Win the round to go through. ' + want}</span>
        </div>
        <div class="trick">
          <span class="jn">${M.leader === 'you' ? 'You play first' : 'The Keeper played first'}</span>
          <div class="slots">${slot('keeper', showKeeper ? t.keeper : null, 'Keeper')}${slot('you', t.you, 'You')}</div>
          <span></span>
        </div>
        <div class="door dark ${done ? (won ? 'shut' : 'taken') : ''}">
          <h3>Dark door</h3>${done ? face(d.dark) + `<span class="kind">${Df.kind}</span>` + fx(Df) : '<div class="back">?</div><span class="kind">Unknown</span><span class="fx">One of the unseen cards</span>'}
          <span class="how">${done ? (won ? 'You left it behind.' : 'You went through.') : 'Lose the round and you go through.'}</span>
        </div>
      </div>${sheet}</div>
      <div class="coach${M.over === 'dead' && done ? ' bad' : ''}">
        <p class="was"><b>What happened</b> <span>${wait ? 'You played ' + R.name(t.you) + '. The Keeper answers.' : M.msg}</span>${done && !M.over ? '<button type="button" class="btn rec" data-act="next" id="next">Next doors</button>' : ''}</p>
        ${tip ? `<p class="now"><b>What to do</b> <span>${tip.text}</span></p>` : ''}
      </div>
      <div class="yours${tags ? ' tagged' : ''}"><h3>Your hand</h3><div class="fan">${yours}</div></div>
    </section>
    <aside class="side">
      <h2>The rules in full</h2>
      <ol>
        <li>There are ${R.MAZE.junctions} pairs of doors. The <b>lit door</b> shows its card. The <b>dark door</b> is face down.</li>
        <li>You and the Keeper play one card each. Whoever plays first may play anything. The other must play the same suit if they have it. The higher card of the first suit wins.</li>
        <li><b>Win</b> and you go through the lit door. <b>Lose</b> and you go through the dark door, and the Keeper keeps any gold behind the lit one.</li>
        <li>Whoever won plays first at the next doors.</li>
        <li>Red door cards are good: ♦ gives gold equal to its number, ♥ heals 1 to 4 life. Black door cards are bad: ♠ costs 1 to 4 life, ♣ takes gold. Higher cards do more. Jack is 11, Queen 12, King 13, Ace 14.</li>
        <li>You lose if your life runs out.</li>
      </ol>
      <h2>How the Keeper plays</h2>
      <p>It tries to win when the lit door is good and tries to make you win when it is bad. It uses the lowest card that does the job.</p>
      <h2>${M.opts.open ? 'Still behind doors' : 'Cards not yet seen'}</h2>
      <p>${M.opts.open ? 'Every card you cannot see is behind a door.' : 'Each is in the Keeper\'s hand or behind a door.'}</p>
      <div class="unseen">${unseen}</div>
      <h2>Rule switches to try</h2>
      <label for="opt-lead">Who plays first<select id="opt-lead"><option value="winner">Winner of the last round</option><option value="you">Always you</option><option value="keeper">Always the Keeper</option></select></label>
      <label for="opt-open">Keeper's hand<select id="opt-open"><option value="1">Face up</option><option value="0">Hidden</option></select></label>
    </aside>`;
  }

  // ------------------------------------------------------------ shell
  function render() {
    for (const m of ['labyrinth', 'maze']) { const a = document.getElementById('tab-' + m); m === mode ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); }
    const scroll = view.querySelector('.side') ? view.querySelector('.side').scrollTop : 0;
    view.innerHTML = mode === 'maze' ? mazeView() : labView();
    view.querySelector('.side').scrollTop = scroll;
    if (mode === 'maze') {
      document.getElementById('opt-lead').value = M.opts.lead; document.getElementById('opt-open').value = M.opts.open ? '1' : '0';
      const n = document.getElementById('next'); if (n) n.focus();
    }
  }
  const act = {
    again() { mode === 'maze' ? mazeStart(mSeed) : labStart(lSeed); },
    new() { mode === 'maze' ? mazeStart(newSeed()) : labStart(newSeed()); },
    rest() { undo = null; R.labRest(L); render(); },
    start() { intro[mode] = false; render(); },
    undo() { if (undo) { L = undo; undo = null; render(); } },
    next() { R.mazeNext(M); render(); },
  };
  document.getElementById('again').onclick = act.again;
  document.getElementById('new').onclick = act.new;
  document.getElementById('how').onclick = () => { intro[mode] = true; render(); };
  document.getElementById('guide').onchange = e => { guide = e.target.checked; render(); };
  view.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.act) return act[b.dataset.act]();
    if (b.dataset.step) { undo = null; R.labStep(L, +b.dataset.step); return render(); }
    if (b.dataset.plank) { undo = clone(L); R.labPlank(L, +b.dataset.plank); return render(); }
    if (b.dataset.play && !wait) {
      const led = M.leader === 'you';
      if (!R.mazePlay(M, b.dataset.play)) return;
      if (led && !still) { wait = true; render(); setTimeout(() => { wait = false; render(); }, 550); } else render();
    }
  });
  // Hovering or focusing a hand card shows which cards ahead it would reach.
  function hint(e, on) {
    const b = e.target.closest && e.target.closest('[data-plank]'); if (!b || mode !== 'labyrinth' || L.owed) return;
    const reach = on ? R.labSteps(L, L.hand[+b.dataset.plank]) : [];
    view.querySelectorAll('.cell').forEach(c => c.classList.toggle('hint', reach.includes(+c.dataset.i)));
  }
  view.addEventListener('mouseover', e => hint(e, true)); view.addEventListener('mouseout', e => hint(e, false));
  view.addEventListener('focusin', e => hint(e, true)); view.addEventListener('focusout', e => hint(e, false));
  view.addEventListener('change', e => {
    if (e.target.id === 'opt-lead') mOpts.lead = e.target.value; else if (e.target.id === 'opt-open') mOpts.open = e.target.value === '1'; else return;
    mazeStart(mSeed);
  });
  function route() { mode = location.hash === '#maze' ? 'maze' : 'labyrinth'; render(); }
  window.addEventListener('hashchange', route);
  L = R.labNew(lSeed); M = R.mazeNew(mSeed, mOpts);
  window.__poc = { get L() { return L; }, get M() { return M; }, render };
  route();
})();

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
  let L, lSeed = newSeed(), undo = null;
  let M, mSeed = newSeed(), mOpts = { lead: 'winner', open: true }, wait = false;

  // ------------------------------------------------------------ Labyrinth
  const CELLS = R.spiral(R.LAB.cols, R.LAB.rows);
  function labStart(seed) { lSeed = seed; L = R.labNew(seed); undo = null; render(); }

  function labView() {
    const steps = R.labSteps(L), planks = R.labPlanks(L), pace = R.labPace(L), lead = L.pos - L.beast;
    const pts = (a, b) => CELLS.slice(Math.max(a, 0), b + 1).map(([c, r]) => `${c + 0.5},${r + 0.5}`).join(' ');
    const cells = CELLS.map(([c, r], i) => {
      const at = `style="grid-column:${c + 1};grid-row:${r + 1}"`;
      const cls = [i <= L.beast ? 'eaten' : i < L.pos ? 'walked' : '', i === L.pos ? 'here' : '', i === L.pos && L.plank ? 'plank' : '',
        steps.includes(i) ? 'can' : i > L.pos && i <= L.pos + R.LAB.reach ? 'near' : ''].join(' ');
      const chips = (i === L.pos && L.over !== 'caught' ? '<span class="chip">You</span>' : '') + (i === L.beast ? '<span class="chip beast">Beast</span>' : '');
      if (i === L.goal) return `<div class="cell heart ${cls}" ${at} data-i="${i}"><${steps.includes(i) ? 'button type="button" data-step="' + i + '"' : 'div'} class="card">The heart</${steps.includes(i) ? 'button' : 'div'}>${chips}</div>`;
      const k = i === L.pos ? L.foot : L.path[i];
      return `<div class="cell ${cls}" ${at} data-i="${i}">${steps.includes(i) ? face(k, 'button', `type="button" data-step="${i}" aria-label="Step to ${R.name(k)}"`) : face(k)}${chips}</div>`;
    }).join('');
    const hand = L.hand.map((c, i) => face(c, 'button', `type="button" data-plank="${i}" ${planks.includes(i) ? '' : 'disabled'} aria-label="Lay ${R.name(c)} as a plank"`)).join('');
    const restKills = lead <= pace;
    const sheet = !L.over ? '' : L.over === 'won'
      ? `<div class="sheet"><div><h2>You reach the heart</h2><p>${L.thread} Thread: ${L.thread - L.bonus} from strides and ${L.bonus} for a lead of ${L.bonus / R.LAB.leadBonus}. Longest stride ${L.best}. ${L.planks} planks laid, ${L.rests} rests.</p><div class="row"><button type="button" class="btn quiet" data-act="again">Same deal again</button><button type="button" class="btn" data-act="new">New deal</button></div></div></div>`
      : `<div class="sheet lost"><div><h2>The beast has you</h2><p>You were ${L.goal - L.pos} steps from the heart with ${L.thread} Thread.</p><div class="row"><button type="button" class="btn quiet" data-act="again">Same deal again</button><button type="button" class="btn" data-act="new">New deal</button></div></div></div>`;
    return `<section class="play lab">
      <div class="strip">
        ${stat('Lead over the beast', lead, restKills ? 'harm' : '')}
        ${stat('Its next move', pace, 'harm')}
        ${stat('Thread', L.thread, 'thread')}
        ${stat('Stride', L.stride)}
        ${stat('To the heart', L.goal - L.pos)}
        ${L.beast < 0 ? '<span class="stat alarm">The beast is ' + -L.beast + ' steps outside the gate.</span>' : restKills ? '<span class="stat alarm">A rest or a short plank ends the run.</span>' : ''}
      </div>
      <div class="wrap"><div class="board">
        <svg viewBox="0 0 ${R.LAB.cols} ${R.LAB.rows}" preserveAspectRatio="none" aria-hidden="true">
          <polyline class="p-ahead" points="${pts(L.pos, L.goal)}"/><polyline class="p-walked" points="${pts(L.beast, L.pos)}"/>${L.beast > 0 ? `<polyline class="p-eaten" points="${pts(0, L.beast)}"/>` : ''}
        </svg>${cells}</div>${sheet}</div>
      <p class="msg${L.over === 'caught' ? ' bad' : ''}"><span>${L.msg}</span>${L.owed && undo ? '<button type="button" class="btn quiet" data-act="undo">Take the plank back</button>' : ''}</p>
      <div class="tray">
        <div class="hand" aria-label="Your hand">${hand || '<span class="lbl">Your hand is empty.</span>'}</div>
        <span class="lbl">${L.owed ? 'Step off the plank to a ringed card.' : planks.length ? 'Ringed cards in your hand connect to a card ahead. Laying one lets the beast move ' + pace + '.' : steps.length ? 'No card in your hand connects from here.' : 'Nothing connects. You have to rest.'}</span>
        <span class="grow"></span>
        <button type="button" class="btn ${restKills ? 'harm' : ''}" data-act="rest" ${L.over || L.owed ? 'disabled' : ''}>Rest: draw ${Math.min(L.rest, L.stock.length, R.LAB.handMax - L.hand.length)}, beast moves ${pace}</button>
      </div>
    </section>
    <aside class="side">
      <h2>How to walk it</h2>
      <ol>
        <li>The path coils from the gate, top left, to the heart. Your torch shows the next ${R.LAB.reach} cards.</li>
        <li><b>Step</b> to any of those ${R.LAB.reach} that is one rank above or below the card you stand on. Aces sit beside Kings and 2s. Steps are free and the beast does not move.</li>
        <li>Steps in a row are a <b>stride</b>. Each step spins Thread equal to the stride so far: 1, then 2, then 3.</li>
        <li>Stuck? <b>Lay a plank</b>: a hand card covers your footing and you step from its rank. A new stride starts and the beast moves.</li>
        <li><b>Rest</b> to draw ${R.LAB.rest} cards (hand of ${R.LAB.handMax} at most). The beast moves.</li>
        <li>The beast moves ${R.LAB.pace.slice(0, -1).join(', ')} and then ${R.LAB.pace[R.LAB.pace.length - 1]} every time after. If it reaches you, the run ends.</li>
        <li>Reach the heart for ${R.LAB.leadBonus} Thread per step of lead.</li>
      </ol>
      <h2>Try this</h2>
      <p>Hover a hand card to see which cards ahead it would reach. A short step now can set up a longer stride than the furthest one.</p>
      <p>${L.stock.length} cards left to draw.</p>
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
    const legal = wait ? [] : R.mazeLegal(M).map(c => c.id);
    const won = done && t.winner === 'you';
    const keeperHand = M.opts.open
      ? fan(M.keeper, (c, g) => face(c).replace('class="card', 'class="card' + g))
      : M.keeper.map(() => '<div class="back"></div>').join('');
    const yours = fan(M.you, (c, g) => face(c, 'button', `type="button" data-play="${c.id}" ${legal.includes(c.id) ? '' : 'disabled'} aria-label="Play ${R.name(c)}"`).replace('class="card', 'class="card' + g));
    const slot = (who, c, label) => `<div class="slot${done && t.winner === who ? ' won' : ''}">${c ? face(c) : '<div class="empty"></div>'}<span>${done && t.winner === who ? (who === 'you' ? 'You win' : 'Keeper wins') : label}</span></div>`;
    const showKeeper = t.keeper && (M.leader === 'keeper' || !wait);
    const seen = id => M.seen[id] || M.you.some(c => c.id === id) || (t.you && t.you.id === id) || (M.opts.open && M.keeper.some(c => c.id === id));
    const unseen = 'SHDC'.split('').map(s => {
      const xs = []; for (let v = 14; v >= 2; v--) if (!seen(s + v)) xs.push(R.rank({ v }));
      return `<div class="${s === 'H' || s === 'D' ? 'red' : ''}"><span>${R.SYM[s]}</span>${xs.length ? xs.map(x => `<span>${x}</span>`).join('') : '<s>none</s>'}</div>`;
    }).join('');
    const life = Array.from({ length: M.max }, (_, i) => `<i class="${i < M.life ? '' : 'off'}"></i>`).join('');
    const richer = M.gold > M.hoard;
    const sheet = !(M.over && done) ? '' : M.over === 'dead'
      ? `<div class="sheet lost"><div><h2>Lost in the maze</h2><p>You fell at junction ${M.j + 1} of ${R.MAZE.junctions}, carrying ${M.gold} gold.</p><div class="row"><button type="button" class="btn quiet" data-act="again">Same deal again</button><button type="button" class="btn" data-act="new">New deal</button></div></div></div>`
      : `<div class="sheet"><div><h2>${richer ? 'Out, and richer than the Keeper' : 'Out, but the Keeper kept more'}</h2><p>You leave with ${M.gold} gold and ${M.life} life. The Keeper hoarded ${M.hoard} gold. You won ${M.won} of ${R.MAZE.junctions} tricks.</p><div class="row"><button type="button" class="btn quiet" data-act="again">Same deal again</button><button type="button" class="btn" data-act="new">New deal</button></div></div></div>`;
    const want = Lf.boon ? 'The Keeper wants this door for itself.' : 'The Keeper wants you to take this door.';
    return `<section class="play maze">
      <div class="strip">
        <span class="stat">Life <span class="pips" role="img" aria-label="${M.life} of ${M.max} life">${life}</span></span>
        ${stat('Your gold', M.gold, 'gold')}
        ${stat('Keeper\'s hoard', M.hoard)}
        ${stat('Junction', (M.j + 1) + ' of ' + R.MAZE.junctions)}
      </div>
      <div class="keeper"><div class="who"><h3>The Keeper</h3><small>${M.keeper.length} cards${M.opts.open ? '' : ', hidden'}</small></div><div class="fan">${keeperHand}</div></div>
      <div class="wrap"><div class="table">
        <div class="door lit ${done ? (won ? 'taken' : 'shut') : ''}">
          <h3>Lit door</h3>${face(d.lit)}<span class="kind">${Lf.kind}</span>${fx(Lf)}
          <span class="how">${done ? (won ? 'You went through.' : Lf.kind === 'Treasure' ? 'The Keeper kept it.' : 'It stays shut.') : 'Win the trick to go through. ' + want}</span>
        </div>
        <div class="trick">
          <span class="jn">${M.leader === 'you' ? 'You lead' : 'The Keeper leads'}</span>
          <div class="slots">${slot('keeper', showKeeper ? t.keeper : null, 'Keeper')}${slot('you', t.you, 'You')}</div>
          <span></span>
        </div>
        <div class="door dark ${done ? (won ? 'shut' : 'taken') : ''}">
          <h3>Dark door</h3>${done ? face(d.dark) + `<span class="kind">${Df.kind}</span>` + fx(Df) : '<div class="back">?</div><span class="kind">Unknown</span><span class="fx">One of the unseen cards</span>'}
          <span class="how">${done ? (won ? 'You left it behind.' : 'You went through.') : 'Lose the trick and you go through.'}</span>
        </div>
      </div>${sheet}</div>
      <p class="msg${M.over === 'dead' && done ? ' bad' : ''}"><span>${wait ? 'You lead ' + R.name(t.you) + '.' : M.msg}</span>${done && !M.over ? '<button type="button" class="btn" data-act="next" id="next">Walk on</button>' : ''}</p>
      <div class="yours"><h3>Your hand</h3><div class="fan">${yours}</div></div>
    </section>
    <aside class="side">
      <h2>How to get out</h2>
      <ol>
        <li>Each of ${R.MAZE.junctions} junctions has a <b>lit door</b>, whose card you can see, and a <b>dark door</b>, face down.</li>
        <li>You and the Keeper play one card each. Whoever leads plays any card. The other must follow suit if they can. The higher card of the suit led wins. A card of another suit always loses.</li>
        <li><b>Win</b> the trick and you take the lit door. <b>Lose</b> and you take the dark door, and the Keeper keeps any treasure behind the lit one.</li>
        <li>Red doors help: ♦ treasure pays its rank in gold, ♥ a shrine heals 1 to 4. Black doors harm: ♠ an ambush costs 1 to 4 life, ♣ a thief takes gold up to its rank.</li>
        <li>Leave with life left. Leave with more gold than the Keeper's hoard for the full win.</li>
      </ol>
      <h2>The Keeper's rule</h2>
      <p>It wants a lit door that helps and wants you to take one that harms. Answering you, it follows suit and gets its way with the cheapest card that does it. Leading, it plays its highest card for a helpful door and its lowest for a harmful one.</p>
      <h2>${M.opts.open ? 'Still behind doors' : 'Cards not yet seen'}</h2>
      <p>${M.opts.open ? 'Every card you cannot see is behind a door.' : 'Each is in the Keeper\'s hand or behind a door.'}</p>
      <div class="unseen">${unseen}</div>
      <h2>Table rules to try</h2>
      <label for="opt-lead">Who leads<select id="opt-lead"><option value="winner">Winner of the last trick</option><option value="you">Always you</option><option value="keeper">Always the Keeper</option></select></label>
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
    undo() { if (undo) { L = undo; undo = null; render(); } },
    next() { R.mazeNext(M); render(); },
  };
  document.getElementById('again').onclick = act.again;
  document.getElementById('new').onclick = act.new;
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

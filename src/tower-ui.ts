// Overdeck: the tower mode's screens. ui.ts owns the page, focus and input; this module owns the climb.
import { allyArt, bossArt, jokerArt, potionArt, weaponArt } from './art';
import { center, popup, shake } from './anim';
import { play as cue } from './sound';
import { randomSeed } from './rng';
import { clearTower, loadTower, saveTower } from './save';
import { TowerOverlay, towerActionAllowed } from './ui-policy';
import { DRAW, HAND_SIZE, ORDERS, ORDER_KEYS, TOWER_BOSSES, TOWER_FLOORS, WARRIOR_BONUS } from './tower-data';
import { TCard, TEv, Tower, bossLeft, bossOf, canRest, cancelled, cardLabel, cheapestPayment, intent, mend, newTower, pass, pay, play, preview, rest } from './tower';
import { btn, esc } from './ui';

let T: Tower | null = null;
let sel: number[] = [];
let picks: number[] = []; // fallen cards chosen in the mend dialog, in draw order
let dialog: 'rest' | 'resting' | 'fallen' | null = null;

export const towerOn = () => !!T;
export const towerSave = () => loadTower();
export function towerOverlay(): TowerOverlay {
  if (!T || T.screen !== 'climb') return null;
  if (T.phase === 'mend') return 'mend';
  return dialog === 'rest' ? 'rest' : dialog ? 'pile' : null;
}
function reset() { sel = []; picks = []; dialog = null; }
function persist() { if (!T) return; if (T.screen === 'climb') saveTower(T); else clearTower(); }
export function startTower(seed = randomSeed()) { T = newTower(seed); reset(); persist(); }
export function resumeTower(): boolean { const s = loadTower(); if (!s) return false; T = s; reset(); return true; }

/* ---------------- cards ---------------- */
function artFor(c: TCard) {
  if (c.order === 'W') return weaponArt(c.v);
  if (c.order === 'C') return potionArt(c.v);
  if (c.order === 'P') return allyArt('D', c.v <= 4 ? 11 : c.v <= 7 ? 12 : 13);
  return jokerArt();
}
interface CardOpts { act?: string; mini?: boolean; selected?: boolean; dim?: boolean; i?: number; badge?: string; disabled?: boolean }
function cardHTML(c: TCard, o: CardOpts = {}) {
  const d = ORDERS[c.order], tag = o.act ? 'button' : 'div';
  const dead = !!T && T.screen === 'climb' && cancelled(T, c);
  const cls = ['card', `s-${d.suit}`, 't-card', o.mini ? 'mini' : '', o.selected ? 'sel' : '', o.dim ? 'dim' : ''].filter(Boolean).join(' ');
  const badges = `${o.badge ? `<span class="badge t-pick">${o.badge}</span>` : ''}${dead && !o.mini ? '<span class="badge pack">No damage</span>' : ''}`;
  const label = `${cardLabel(c)}. ${d.job}.${dead ? ' Deals no damage this turn.' : ''}${o.badge ? ` Chosen ${o.badge}.` : ''}`;
  return `<${tag} class="${cls}" data-id="${c.id}" ${o.act ? `data-act="${o.act}" data-arg="${c.id}" aria-pressed="${!!o.selected}"` : ''} ${o.disabled ? 'disabled' : ''} style="--i:${o.i ?? 0}" aria-label="${esc(label)}">
    <span class="c-rank">${c.v}<i>${d.sym}</i></span><span class="c-art">${artFor(c)}</span>
    ${o.mini ? '' : `<span class="c-name">${d.one}</span><span class="c-tip">${d.job}</span>`}
    <span class="c-badges">${badges}</span></${tag}>`;
}
const byOrder = (cs: TCard[]) => [...cs].sort((a, b) => ORDER_KEYS.indexOf(a.order) - ORDER_KEYS.indexOf(b.order) || b.v - a.v);

/* ---------------- the climb ---------------- */
function routeHTML(t: Tower) {
  const done = (i: number) => i < t.floor;
  return `<nav class="run-route t-route" aria-label="Climb progress"><span class="label">${t.screen === 'summit' ? 'The tower is climbed' : `Floor ${t.floor + 1} of ${TOWER_FLOORS} · ${bossOf(t).floor}`}</span>
    <ol>${TOWER_BOSSES.map((b, i) => `<li class="${done(i) ? 'complete' : i === t.floor ? 'current' : ''}" ${i === t.floor ? 'aria-current="step"' : ''}><span class="route-number">${i + 1}</span><span class="sr-only"> ${b.floor}${done(i) ? ', cleared' : i === t.floor ? ', current floor' : ', ahead'}</span></li>`).join('')}</ol></nav>`;
}

function bossHTML(t: Tower) {
  const b = bossOf(t), it = intent(t), left = bossLeft(t);
  const upcoming = [1, 2].map(k => b.hits[(t.boss.step + k) % b.hits.length]).join(', ');
  const p = t.phase === 'pay' ? null : preview(t, sel);
  const after = p?.ok && !p.kills ? p.hit : Math.max(0, it.dmg - t.guard);
  return `<section class="t-boss">
    <div class="boss-art" id="t-boss-art">${bossArt(b.key)}</div>
    <div class="t-boss-body">
      <div class="label">Floor ${t.floor + 1} · ${b.floor}</div>
      <h1 class="illum">${b.name}</h1>
      <div class="t-hp"><div class="row"><span class="label">Health</span><span class="num"><b id="t-hp-num">${left}</b> / ${b.hp}</span></div>
        <div class="ruler" role="img" aria-label="${left} of ${b.hp} health left"><i style="width:${(left / b.hp) * 100}%"></i></div></div>
      <p class="t-rule"><b>${b.ruleName}.</b> ${b.ruleText}</p>
    </div>
    <div class="t-intent" aria-live="polite">
      <span class="label">${t.phase === 'pay' ? 'It strikes for' : 'It will strike for'}</span>
      <b class="num">${t.phase === 'pay' ? t.owed : it.dmg}</b>
      ${t.phase !== 'pay' && (t.guard || (p?.ok && p.guard && !p.kills)) ? `<span class="t-after">${after} after your guard</span>` : ''}
      ${it.named ? `<span class="t-decree">Decree against ${ORDERS[it.named].name} ${ORDERS[it.named].sym}</span>` : ''}
      <span class="muted">Then ${upcoming}</span>
    </div>
  </section>`;
}

function pilesHTML(t: Tower) {
  const pile = (act: string | null, arg: string, name: string, n: number, sub: string) =>
    `<div>${act && n ? `<button class="link t-pile" data-act="${act}" data-arg="${arg}">${name}</button>` : `<span class="label">${name}</span>`}<b class="num">${n}</b><small class="muted">${sub}</small></div>`;
  return `<section class="t-piles" aria-label="Piles">
    ${pile(null, '', 'Deck', t.deck.length, `draw ${DRAW} a turn`)}
    ${pile('tpile', 'resting', 'Resting', t.resting.length, 'return when the boss falls')}
    ${pile('tpile', 'fallen', 'Fallen', t.fallen.length, 'Clerics and rests bring them back')}
    ${pile(null, '', 'Guard', t.guard, 'against this hit')}
    ${pile(null, '', 'Warriors sent', t.warriors, `+${WARRIOR_BONUS * t.warriors} to the next Warrior play`)}
  </section>`;
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
function previewLine(t: Tower): string {
  if (!sel.length) return t.phase === 'extra' ? 'Your Bard rallies the company. Make one more play, or hold.' : 'Choose one card, a banner of one order, or a full party of one from each order.';
  const p = preview(t, sel);
  if (!p.ok) return p.why;
  const what = p.shape === 'party' ? 'Full party' : p.shape === 'banner' ? `Banner of ${plural(sel.length, ORDERS[t.hand.find(c => c.id === sel[0])!.order].one)}` : cardLabel(t.hand.find(c => c.id === sel[0])!);
  const parts = [`${p.dmg} damage`, p.guard ? `${p.guard} guard` : '', p.mend ? `mend ${plural(p.mend, 'card')}` : '', p.draw ? `draw ${p.draw}` : '', p.extra ? 'one more play' : ''].filter(Boolean).join(', ');
  return `${what}: ${parts}. ${p.kills ? `${bossOf(t).name} falls.` : p.extra ? '' : `${bossOf(t).name} will hit for ${p.hit}.`}`;
}

function barHTML(t: Tower) {
  const chosen = t.hand.filter(c => sel.includes(c.id)).reduce((n, c) => n + c.v, 0);
  if (t.phase === 'pay') {
    const ok = chosen >= t.owed;
    return `<section class="detail t-bar has-sel" aria-live="polite"><p class="t-line"><b>Give up ${t.owed} or more.</b> Chosen: <span class="num">${chosen}</span>${chosen > t.owed ? `. ${chosen - t.owed} is wasted.` : '.'}</p>
      <div class="t-acts">${btn({ act: 'tpay', cls: 'fatal', title: 'Give them up', sub: ok ? `${plural(sel.length, 'card')} to the Fallen pile` : 'Not enough yet', disabled: !ok })}
      ${btn({ act: 'tsuggest', title: 'Cheapest', sub: 'Choose the least waste' })}</div></section>`;
  }
  const p = preview(t, sel);
  const restWhy = t.restedLast ? 'You rested last turn' : !t.fallen.length ? 'No one has fallen' : 'Take back one fallen card, then take the hit';
  return `<section class="detail t-bar ${sel.length ? 'has-sel' : ''}" aria-live="polite"><p class="t-line">${esc(previewLine(t))}</p>
    <div class="t-acts">${btn({ act: 'tplay', cls: 'primary', glyph: 'stairs', title: p.ok && p.kills ? 'Send them: the boss falls' : 'Send them', sub: sel.length ? plural(sel.length, 'card') : 'Choose cards first', disabled: !p.ok })}
    ${t.phase === 'extra' ? btn({ act: 'tpass', kind: 'door', title: 'Hold', sub: 'Skip the extra play' }) : btn({ act: 'trest', kind: 'door', title: 'Rest', sub: restWhy, disabled: !canRest(t) })}
    ${sel.length ? btn({ act: 'tclear', title: 'Clear' }) : ''}</div></section>`;
}

function climbHTML(t: Tower) {
  const prompt = t.phase === 'pay' ? 'Choose who falls.' : t.phase === 'extra' ? 'One more play.' : `Turn ${t.turn}`;
  const hand = t.hand.map((c, i) => cardHTML(c, { act: 'tsel', selected: sel.includes(c.id), i })).join('');
  return `<div class="tower">${routeHTML(t)}${bossHTML(t)}${pilesHTML(t)}
    <section class="room t-hand"><div class="roomhead"><div><h2>Your company</h2><span class="muted">${prompt} · ${t.hand.length} of ${HAND_SIZE} in hand</span></div></div>
      <div class="cards" style="--n:${HAND_SIZE}">${hand || '<p class="muted">Your hand is empty.</p>'}</div></section>
    ${barHTML(t)}
    <section class="ledger">
      <div><h3>The four orders</h3><dl class="t-orders">${ORDER_KEYS.map(o => `<div><dt>${ORDERS[o].sym} ${ORDERS[o].name} · ${ORDERS[o].job}</dt><dd>${ORDERS[o].desc}</dd></div>`).join('')}</dl>
        <p class="muted">Every card deals its value. A banner is several cards of one order. A full party is one from each order. Damage you do not block is paid with cards from your hand.</p></div>
      <div><h3>Ledger</h3><div class="log">${t.log.map(l => `<div>${esc(l)}</div>`).join('')}</div>
        <div class="seedbox"><span class="label">Seed</span><code>${esc(t.seed)}</code> <button class="link" data-act="tquit">Main menu</button></div></div>
    </section></div>${dialogHTML(t)}`;
}

function dialogHTML(t: Tower) {
  if (t.phase === 'mend') {
    const n = t.mendsOwed;
    return `<div class="modal" role="dialog" aria-modal="true" tabindex="-1" aria-label="Mend the fallen"><div class="box"><h2>Mend the fallen</h2>
      <p>Choose ${plural(n, 'card')} to return to the top of the deck. ${n > 1 ? 'The first you choose is drawn first.' : 'It will be drawn next.'}</p>
      <div class="grid">${byOrder(t.fallen).map(c => { const k = picks.indexOf(c.id); return cardHTML(c, { act: 'tmendpick', mini: true, selected: k >= 0, badge: k >= 0 ? String(k + 1) : '', disabled: k < 0 && picks.length >= n }); }).join('')}</div>
      <div class="t-acts">${btn({ act: 'tmendok', cls: 'primary', title: 'Return them', sub: `${picks.length} of ${n} chosen`, disabled: picks.length !== n })}
      ${btn({ act: 'tmendundo', title: 'Start over', disabled: !picks.length })}</div></div></div>`;
  }
  if (dialog === 'rest') {
    return `<div class="modal" role="dialog" aria-modal="true" tabindex="-1" aria-label="Rest"><div class="box"><h2>Rest</h2>
      <p>Choose one fallen card to take back into your hand. ${bossOf(t).name} still strikes for ${Math.max(0, intent(t).dmg - t.guard)}.</p>
      <div class="grid">${byOrder(t.fallen).map(c => cardHTML(c, { act: 'trestpick', mini: true })).join('')}</div>
      ${btn({ act: 'tclose', title: 'Cancel' })}</div></div>`;
  }
  if (dialog) {
    const cs = dialog === 'resting' ? t.resting : t.fallen;
    return `<div class="modal" role="dialog" aria-modal="true" tabindex="-1" aria-label="${dialog === 'resting' ? 'Resting' : 'Fallen'}"><div class="box"><h2>${dialog === 'resting' ? 'Resting' : 'Fallen'} · ${plural(cs.length, 'card')}</h2>
      <p class="muted">${dialog === 'resting' ? 'They return to the bottom of the deck when the boss falls.' : 'A Cleric or a rest can bring them back.'}</p>
      <div class="grid">${byOrder(cs).map(c => cardHTML(c, { mini: true })).join('')}</div>
      ${btn({ act: 'tclose', title: 'Close' })}</div></div>`;
  }
  return '';
}

function endHTML(t: Tower) {
  const win = t.screen === 'summit';
  const rows: [string, string][] = [
    ['Seed', esc(t.seed)],
    [win ? 'Climbed' : 'Reached', win ? `All ${TOWER_FLOORS} floors` : `Floor ${t.floor + 1}, ${bossOf(t).floor}`],
    ['Turns taken', String(t.turn)],
    ['Cards fallen', String(t.lostCards)],
  ];
  return `<div class="screen end ${win ? 'charter' : 'obituary'}">${routeHTML(t)}
    <article class="notice-sheet">
      <span class="sheet-stamp" aria-hidden="true">${win ? 'Summit' : 'Routed'}</span>
      <p class="tagline">${win ? 'Charter of the tower' : 'Notice of a company lost'}</p>
      <h1 class="logo">${win ? '<span class="rubric">Y</span>ou reached the top' : '<span class="rubric">R</span>outed'}</h1>
      <p>${win ? 'Three floors, three bosses. The tower is yours.' : `${esc(t.cause)} in the ${bossOf(t).floor}.`}</p>
      <dl class="sheet-rows">${rows.map(r => `<div><dt>${r[0]}</dt><dd class="num">${r[1]}</dd></div>`).join('')}</dl>
    </article>
    <div class="menu">
      ${btn({ act: 'towerseed', arg: t.seed, cls: 'primary', glyph: 'stairs', title: `Climb seed ${t.seed} again` })}
      ${btn({ act: 'tower', glyph: 'stairs', title: 'New climb', sub: 'Random seed' })}
      ${btn({ act: 'tquit', kind: 'door', title: 'Main menu' })}
    </div></div>`;
}

export const towerHTML = () => (!T ? '' : T.screen === 'climb' ? climbHTML(T) : endHTML(T));
export const towerScreenName = () => (T?.screen === 'climb' ? 'tower' : 'tower-end');

/** The two title-screen buttons. */
export function towerMenuHTML() {
  const s = loadTower();
  return `${s ? btn({ act: 'towercontinue', glyph: 'stairs', title: 'Continue the climb', sub: `Overdeck · floor ${s.floor + 1}, ${bossOf(s).floor} · seed ${esc(s.seed)}` }) : ''}
    ${btn({ act: 'tower', glyph: 'stairs', title: 'Climb the tower', sub: 'Overdeck: four orders, three bosses. An early playtest.' })}`;
}

/* ---------------- input ---------------- */
/** Handle one tower action. Returns the rules events for effects, or null if the action was refused. */
export function towerAct(a: string, arg?: string): TEv[] | null {
  if (!T) return null;
  if (!towerActionAllowed(T.screen, T.phase, towerOverlay(), a, false)) return null;
  const id = Number(arg);
  let ev: TEv[] = [];
  switch (a) {
    case 'tower': startTower(); window.scrollTo(0, 0); cue('deal'); return [];
    case 'towerseed': startTower(arg!); window.scrollTo(0, 0); cue('deal'); return [];
    case 'tquit': persist(); T = null; reset(); return [];
    case 'tsel': if (!T.hand.some(c => c.id === id)) return null; sel = sel.includes(id) ? sel.filter(x => x !== id) : [...sel, id]; cue('tick'); return [];
    case 'tclear': sel = []; return [];
    case 'tpile': dialog = arg === 'resting' ? 'resting' : 'fallen'; return [];
    case 'tclose': dialog = null; return [];
    case 'trest': if (!canRest(T)) return null; dialog = 'rest'; return [];
    case 'trestpick': ev = rest(T, id); dialog = null; break;
    case 'tplay': if (!preview(T, sel).ok) return null; ev = play(T, sel); break;
    case 'tpass': ev = pass(T); break;
    case 'tsuggest': sel = cheapestPayment(T); cue('tick'); return [];
    case 'tpay': ev = pay(T, sel); if (!ev.length) return null; break;
    case 'tmendpick': if (picks.includes(id)) picks = picks.filter(x => x !== id); else if (picks.length < T.mendsOwed && T.fallen.some(c => c.id === id)) picks = [...picks, id]; cue('tick'); return [];
    case 'tmendundo': picks = []; return [];
    case 'tmendok': ev = mend(T, picks); if (!ev.length) return null; break;
    default: return null;
  }
  sel = []; picks = [];
  persist();
  return ev;
}

/** Keyboard shortcuts on the climb: 1 to 7 choose cards, Enter commits, Escape backs out. */
export function towerKey(key: string): [string, string?] | null {
  if (!T || T.screen !== 'climb') return null;
  const over = towerOverlay();
  if (key === 'Escape') return over === 'pile' || over === 'rest' ? ['tclose'] : over === 'mend' ? ['tmendundo'] : sel.length ? ['tclear'] : null;
  if (over) return key === 'Enter' && over === 'mend' ? ['tmendok'] : null;
  const n = parseInt(key, 10);
  if (n >= 1 && n <= HAND_SIZE) { const c = T.hand[n - 1]; return c ? ['tsel', String(c.id)] : null; }
  if (key === 'Enter') return T.phase === 'pay' ? ['tpay'] : ['tplay'];
  if (key.toLowerCase() === 'r' && T.phase === 'act') return ['trest'];
  return null;
}

/** Floating numbers and sound after the page has been redrawn. Never blocks play. */
export function towerEffects(ev: TEv[]) {
  if (!ev.length || typeof document === 'undefined') return;
  const at = (sel: string) => { const el = document.querySelector(sel); return el ? { el, ...center(el.getBoundingClientRect()) } : null; };
  const boss = at('#t-boss-art') ?? at('.notice-sheet'), hand = at('.t-hand .cards') ?? boss;
  let delay = 0, sound: Parameters<typeof cue>[0] | null = null;
  for (const e of ev) {
    if (e.t === 'play') { if (boss) { popup(e.dmg ? `−${e.dmg}` : 'No damage', e.dmg ? 'glory' : 'info', boss.x, boss.y, delay); if (e.dmg) void shake(boss.el, 6); } if (e.guard && hand) popup(`Guard ${e.guard}`, 'info', hand.x, hand.y - 30, delay + 120); sound = 'blade'; delay += 200; }
    else if (e.t === 'hit') { if (hand) popup(e.dmg ? `Hit for ${e.dmg}` : 'Blocked', e.dmg ? 'hurt' : 'info', hand.x, hand.y, delay); sound = e.dmg ? 'hurt' : 'ward'; delay += 200; }
    else if (e.t === 'mend' || e.t === 'rest') { if (hand) popup(e.t === 'mend' ? 'Mended' : 'Rested', 'heal', hand.x, hand.y, delay); sound = 'heal'; }
    else if (e.t === 'fall') sound = 'fist';
    else if (e.t === 'down') { if (boss) popup('Boss down', 'glory', boss.x, boss.y - 40, delay); sound = 'target'; delay += 200; }
    else if (e.t === 'summit') sound = 'win';
    else if (e.t === 'lost') sound = 'fall';
  }
  if (sound) cue(sound);
}

/** Dev hook: the live climb, for staging hands in the browser. */
export const towerDebug = { get T() { return T; } };

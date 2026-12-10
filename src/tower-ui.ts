// Overdeck: the tower mode's screens. ui.ts owns the page, focus and input; this module owns the climb.
import { TOWER_ICON, orderArt, orderEmblem, orderRank, towerBackArt, towerBossArt } from './tower-art';
import { center, popup, shake } from './anim';
import { play as cue } from './sound';
import { randomSeed } from './rng';
import { clearTower, loadTower, saveTower } from './save';
import { TowerOverlay, towerActionAllowed } from './ui-policy';
import { BOONS, ORDERS, ORDER_KEYS, RULES, TOWER_ACTS, TOWER_BOSSES, TOWER_FLOORS, actOf } from './tower-data';
import { CampOption, TCard, TEv, Tower, bossLeft, bossName, bossOf, campDone, campPick, canRest, cancelled, cardLabel, cheapestPayment, drawCount, handSize, hasRule, intent, leaveCamp, mend, newTower, pass, pay, paymentAllowed, play, preview, rest, restCount, ruleOf, upcoming, warriorBonus } from './tower';
import { btn, esc } from './ui';

let T: Tower | null = null;
let sel: number[] = [];
let picks: number[] = []; // fallen cards chosen in the mend or rest dialog, in order
let dialog: 'rest' | 'resting' | 'fallen' | 'coffer' | 'deck' | null = null;

export const towerOn = () => !!T;
export const towerSave = () => loadTower();
export function towerOverlay(): TowerOverlay {
  if (!T) return null;
  if (T.screen === 'camp') return dialog && dialog !== 'rest' ? 'pile' : null;
  if (T.screen !== 'climb') return null;
  if (T.phase === 'mend') return 'mend';
  return dialog === 'rest' ? 'rest' : dialog ? 'pile' : null;
}
function reset() { sel = []; picks = []; dialog = null; }
function persist() { if (!T) return; if (T.screen === 'climb' || T.screen === 'camp') saveTower(T); else clearTower(); }
export function startTower(seed = randomSeed()) { T = newTower(seed); reset(); persist(); }
export function resumeTower(): boolean { const s = loadTower(); if (!s) return false; T = s; reset(); return true; }

/* ---------------- cards ---------------- */
interface CardOpts { act?: string; mini?: boolean; selected?: boolean; dim?: boolean; i?: number; badge?: string; disabled?: boolean }
function cardHTML(c: TCard, o: CardOpts = {}) {
  const d = ORDERS[c.order], tag = o.act ? 'button' : 'div';
  const dead = !!T && T.screen === 'climb' && cancelled(T, c);
  const cls = ['card', `s-${d.suit}`, 't-card', `t-o-${c.order}`, c.cap ? 't-cap' : '', dead ? 't-void' : '', o.mini ? 'mini' : '', o.selected ? 'sel' : '', o.dim ? 'dim' : ''].filter(Boolean).join(' ');
  const badges = `${o.badge ? `<span class="badge t-pick">${o.badge}</span>` : ''}${dead && !o.mini ? '<span class="badge pack">No damage</span>' : ''}`;
  const label = `${cardLabel(c)}. ${d.job}.${dead ? ' Deals no damage this turn.' : ''}${o.badge ? ` Chosen ${o.badge}.` : ''}`;
  return `<${tag} class="${cls}" data-id="${c.id}" ${o.act ? `data-act="${o.act}" data-arg="${c.id}" aria-pressed="${!!o.selected}"` : ''} ${o.disabled ? 'disabled' : ''} style="--i:${o.i ?? 0}" aria-label="${esc(label)}">
    <span class="t-chief"><span class="c-rank">${c.v}</span><span class="t-em">${orderEmblem(c.order)}</span></span><span class="c-art">${orderArt(c.order, c.v)}</span>
    ${o.mini ? '' : `<span class="c-name">${c.cap ? 'Captain' : orderRank(c.order, c.v)}</span><span class="c-tip">${d.one} · ${d.job}</span>`}
    <span class="c-badges">${badges}</span></${tag}>`;
}
const byOrder = (cs: TCard[]) => [...cs].sort((a, b) => ORDER_KEYS.indexOf(a.order) - ORDER_KEYS.indexOf(b.order) || b.v - a.v);

/* ---------------- the climb ---------------- */
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const actName = (floor: number) => TOWER_ACTS[actOf(floor)].name;

/** The climb drawn as a tower: one storey per floor, lowest first in the markup, stacked upward by the styles. */
function routeHTML(t: Tower) {
  const at = t.screen === 'camp' ? t.floor + 1 : t.floor; // floors below `at` are cleared
  const done = (i: number) => i < at || t.screen === 'summit';
  const here = (i: number) => (t.screen === 'climb' || t.screen === 'lost') && i === t.floor;
  const label = t.screen === 'summit' ? 'The tower is climbed' : t.screen === 'camp' ? `Camp above the ${bossOf(t).floor}` : `Floor ${t.floor + 1} of ${TOWER_FLOORS} · ${actName(t.floor)}`;
  return `<nav class="t-spire" aria-label="Climb progress"><span class="label">${label}</span>
    <ol style="--floors:${TOWER_FLOORS}">${TOWER_BOSSES.map((b, i) => `<li class="t-storey ${done(i) ? 'complete' : here(i) ? 'current' : ''} ${t.screen === 'camp' && i === t.floor ? 't-camped' : ''} ${i > 0 && actOf(i) !== actOf(i - 1) ? 't-act-start' : ''}" data-act-no="${actOf(i) + 1}" ${here(i) ? 'aria-current="step"' : ''}><span class="t-win route-number">${i + 1}</span><span class="t-storey-name" aria-hidden="true">${b.floor}</span><span class="sr-only"> ${b.floor}${done(i) ? ', cleared' : here(i) ? ', current floor' : ', ahead'}</span></li>`).join('')}</ol>
    <span class="t-glory" title="Glory is your score for the climb."><span class="label">Glory</span> <b class="num" id="t-glory">${t.glory}</b></span></nav>`;
}
/** Which part of the tower the company is in, 1 to 3. The sky changes with it: dawn, noon, dusk. */
const stage = (t: Tower) => actOf(t.screen === 'camp' ? t.floor + 1 : t.floor) + 1;

function bossHTML(t: Tower) {
  const b = bossOf(t), it = intent(t), left = bossLeft(t), rule = ruleOf(t), next = upcoming(t);
  const p = t.phase === 'pay' ? null : preview(t, sel);
  const after = p?.ok && !p.kills ? p.hit : Math.max(0, it.dmg - t.guard);
  const named = it.named ? (hasRule(t, 'borrowed') ? `Only ${ORDERS[it.named].name} deal damage` : `${ORDERS[it.named].name} deal no damage`) : '';
  const turn = b.phase2 && !t.boss.p2 ? `<span class="t-turns muted">Changes at ${Math.ceil(b.hp * b.phase2.at)} health.</span>` : '';
  return `<section class="t-boss ${t.boss.p2 ? 'p2' : ''}" data-boss="${b.key}">
    <div class="boss-art t-niche" id="t-boss-art">${towerBossArt(b.key)}</div>
    <div class="t-boss-body">
      <div class="label">Floor ${t.floor + 1} · ${b.floor}</div>
      <h1 class="illum">${bossName(t)}</h1>
      <div class="t-hp"><div class="row"><span class="label">Health</span><span class="num"><b id="t-hp-num">${left}</b> / ${b.hp}</span></div>
        <div class="ruler" role="img" aria-label="${left} of ${b.hp} health left"><i style="width:${(left / b.hp) * 100}%"></i>${b.phase2 && !t.boss.p2 ? `<u class="t-mark" style="left:${b.phase2.at * 100}%"></u>` : ''}</div></div>
      <p class="t-rule"><b>${rule.name}.</b> ${rule.text} ${turn}</p>
    </div>
    <div class="t-intent" aria-live="polite">
      <span class="t-intent-ico" aria-hidden="true">${TOWER_ICON.strike}</span>
      <span class="label">${t.phase === 'pay' ? 'It strikes for' : 'It will strike for'}</span>
      <b class="num">${t.phase === 'pay' ? t.owed : it.dmg}</b>
      ${t.phase !== 'pay' && (t.guard || (p?.ok && p.guard && !p.kills)) ? `<span class="t-after">${after} after your guard</span>` : ''}
      ${named ? `<span class="t-decree t-o-${it.named}"><span class="t-em" aria-hidden="true">${orderEmblem(it.named!)}</span>${named}</span>` : ''}
      ${next.length ? `<span class="muted">Then ${next.join(', ')}</span>` : '<span class="muted">It counts your hand</span>'}
    </div>
  </section>`;
}

function pilesHTML(t: Tower) {
  const pile = (ico: string, act: string | null, arg: string, name: string, n: number, sub: string, cls = '') =>
    `<div class="t-pile-cell ${cls}"><span class="t-pile-ico" aria-hidden="true">${ico}</span><span class="t-pile-txt">${act && n ? `<button class="link t-pile" data-act="${act}" data-arg="${arg}">${name}</button>` : `<span class="label">${name}</span>`}<small class="muted">${sub}</small></span><b class="num">${n}</b></div>`;
  const coffer = hasRule(t, 'tithe') || t.coffer.length > 0;
  return `<section class="t-piles ${coffer ? 'six' : ''}" aria-label="Piles">
    ${pile(towerBackArt(), null, '', 'Deck', t.deck.length, `draw ${drawCount(t)} a turn`, 'is-deck')}
    ${pile(TOWER_ICON.resting, 'tpile', 'resting', 'Resting', t.resting.length, 'return when the boss falls')}
    ${pile(TOWER_ICON.fallen, 'tpile', 'fallen', 'Fallen', t.fallen.length, 'Clerics and rests bring them back')}
    ${coffer ? pile(TOWER_ICON.fallen, 'tpile', 'coffer', 'Coffer', t.coffer.length, 'held until the boss falls', 'is-coffer') : ''}
    ${pile(TOWER_ICON.guard, null, '', 'Guard', t.guard, 'against this hit', t.guard ? 't-o-P is-on' : 't-o-P')}
    ${pile(orderEmblem('W'), null, '', 'Warriors sent', t.warriors, `+${warriorBonus(t) * t.warriors} to the next Warrior play`, t.warriors ? 't-o-W is-on' : 't-o-W')}
  </section>`;
}

function honoursHTML(t: Tower) {
  if (!t.boons.length) return '';
  return `<ul class="t-honours" aria-label="Honours">${t.boons.map(k => `<li class="t-honour ${BOONS[k].order ? `t-o-${BOONS[k].order}` : ''}" data-honour="${k}" tabindex="0" title="${esc(BOONS[k].desc)}"><b>${BOONS[k].name}</b><span class="sr-only">. ${esc(BOONS[k].desc)}</span></li>`).join('')}</ul>`;
}

function previewLine(t: Tower): string {
  if (!sel.length) return t.phase === 'extra' ? 'Your Bard rallies the company. Make one more play, or hold.' : 'Choose one card, a banner of one order, or a full party of one from each order.';
  const p = preview(t, sel);
  if (!p.ok) return p.why;
  const first = t.hand.find(c => c.id === sel[0])!;
  const what = p.shape === 'party' ? 'Full party' : p.shape === 'banner' ? `Banner of ${plural(sel.length, ORDERS[first.order].one)}` : cardLabel(first);
  const parts = [`${p.dmg} damage`, p.guard ? `${p.guard} guard` : '', p.mend ? `mend ${plural(p.mend, 'card')}` : '', p.draw ? `draw ${p.draw}` : '', p.extra ? 'one more play' : ''].filter(Boolean).join(', ');
  return `${what}: ${parts}. ${p.kills ? `${bossName(t)} falls.` : p.extra ? '' : `${bossName(t)} will hit for ${p.hit}.`}`;
}

function barHTML(t: Tower) {
  const chosen = t.hand.filter(c => sel.includes(c.id)).reduce((n, c) => n + c.v, 0);
  if (t.phase === 'pay') {
    const stoop = !paymentAllowed(t, sel), ok = chosen >= t.owed && !stoop;
    const why = chosen < t.owed ? 'Not enough yet' : stoop ? 'Your highest card must be among them' : `${plural(sel.length, 'card')} to the ${hasRule(t, 'tithe') ? 'coffer' : 'Fallen pile'}`;
    return `<section class="detail t-bar has-sel" aria-live="polite"><p class="t-line"><b>Give up ${t.owed} or more.</b> Chosen: <span class="num">${chosen}</span>${chosen > t.owed ? `. ${chosen - t.owed} is wasted.` : '.'}${hasRule(t, 'stoop') ? ` ${RULES.stoop.name}: your highest card must go.` : ''}</p>
      <div class="t-acts">${btn({ act: 'tpay', cls: 'fatal', title: 'Give them up', sub: why, disabled: !ok })}
      ${btn({ act: 'tsuggest', title: 'Cheapest', sub: 'Choose the least waste' })}</div></section>`;
  }
  const p = preview(t, sel), n = restCount(t);
  const restWhy = t.restedLast ? 'You rested last turn' : !t.fallen.length ? 'No one has fallen' : `Take back ${n === 1 ? 'one fallen card' : `${n} fallen cards`}, then take the hit`;
  return `<section class="detail t-bar ${sel.length ? 'has-sel' : ''}" aria-live="polite"><p class="t-line">${esc(previewLine(t))}</p>
    <div class="t-acts">${btn({ act: 'tplay', cls: 'primary', glyph: 'stairs', title: p.ok && p.kills ? 'Send them: the boss falls' : 'Send them', sub: sel.length ? plural(sel.length, 'card') : 'Choose cards first', disabled: !p.ok })}
    ${t.phase === 'extra' ? btn({ act: 'tpass', kind: 'door', title: 'Hold', sub: 'Skip the extra play' }) : btn({ act: 'trest', kind: 'door', title: 'Rest', sub: restWhy, disabled: !canRest(t) })}
    ${sel.length ? btn({ act: 'tclear', title: 'Clear' }) : ''}</div></section>`;
}

const ordersHTML = () => `<dl class="t-orders">${ORDER_KEYS.map(o => `<div class="t-o-${o}"><span class="t-em" aria-hidden="true">${orderEmblem(o)}</span><dt>${ORDERS[o].name} · ${ORDERS[o].job}</dt><dd>${ORDERS[o].desc}</dd></div>`).join('')}</dl>`;

function climbHTML(t: Tower) {
  const prompt = t.phase === 'pay' ? 'Choose who falls.' : t.phase === 'extra' ? 'One more play.' : `Turn ${t.boss.turns + 1}`;
  const hand = t.hand.map((c, i) => cardHTML(c, { act: 'tsel', selected: sel.includes(c.id), i })).join('');
  return `<div class="tower" data-stage="${stage(t)}">${routeHTML(t)}<div class="t-wall">${bossHTML(t)}${pilesHTML(t)}
    <section class="room t-hand"><div class="roomhead"><div><h2>Your company</h2><span class="muted">${prompt} · ${t.hand.length} of ${handSize(t)} in hand</span></div>${honoursHTML(t)}</div>
      <div class="cards" style="--n:${Math.max(handSize(t), t.hand.length)}">${hand || '<p class="muted">Your hand is empty.</p>'}</div></section>
    ${barHTML(t)}</div>
    <section class="ledger">
      <div><h3>The four orders</h3>${ordersHTML()}
        <p class="muted">Every card deals its value. A banner is several cards of one order. A full party is one from each order. Damage you do not block is paid with cards from your hand.</p></div>
      <div><h3>Ledger</h3><div class="log">${t.log.map(l => `<div>${esc(l)}</div>`).join('')}</div>
        <div class="seedbox"><span class="label">Seed</span><code>${esc(t.seed)}</code> <button class="link" data-act="tquit">Main menu</button></div></div>
    </section></div>${dialogHTML(t)}`;
}

function dialogHTML(t: Tower) {
  if (t.screen === 'climb' && t.phase === 'mend') {
    const n = t.mendsOwed;
    return `<div class="modal" role="dialog" aria-modal="true" tabindex="-1" aria-label="Mend the fallen"><div class="box"><h2>Mend the fallen</h2>
      <p>Choose ${plural(n, 'card')} to return to the top of the deck. ${n > 1 ? 'The first you choose is drawn first.' : 'It will be drawn next.'}</p>
      <div class="grid">${byOrder(t.fallen).map(c => { const k = picks.indexOf(c.id); return cardHTML(c, { act: 'tmendpick', mini: true, selected: k >= 0, badge: k >= 0 ? String(k + 1) : '', disabled: k < 0 && picks.length >= n }); }).join('')}</div>
      <div class="t-acts">${btn({ act: 'tmendok', cls: 'primary', title: 'Return them', sub: `${picks.length} of ${n} chosen`, disabled: picks.length !== n })}
      ${btn({ act: 'tmendundo', title: 'Start over', disabled: !picks.length })}</div></div></div>`;
  }
  if (dialog === 'rest') {
    const n = restCount(t);
    return `<div class="modal" role="dialog" aria-modal="true" tabindex="-1" aria-label="Rest"><div class="box"><h2>Rest</h2>
      <p>Choose ${n === 1 ? 'one fallen card' : `${n} fallen cards`} to take back into your hand. ${bossName(t)} still strikes${hasRule(t, 'starcount') ? '' : ` for ${Math.max(0, intent(t).dmg - t.guard)}`}.</p>
      <div class="grid">${byOrder(t.fallen).map(c => cardHTML(c, { act: 'trestpick', mini: true, selected: picks.includes(c.id) })).join('')}</div>
      ${btn({ act: 'tclose', title: 'Cancel' })}</div></div>`;
  }
  if (dialog) {
    const cs = dialog === 'resting' ? t.resting : dialog === 'coffer' ? t.coffer : dialog === 'deck' ? t.deck : t.fallen;
    const title = dialog === 'resting' ? 'Resting' : dialog === 'coffer' ? 'Coffer' : dialog === 'deck' ? 'Your company' : 'Fallen';
    const note = dialog === 'resting' ? 'They return to the bottom of the deck when the boss falls.' : dialog === 'coffer' ? 'They join the Fallen pile when the boss falls.' : dialog === 'deck' ? 'Everyone in your deck, in no order.' : 'A Cleric or a rest can bring them back.';
    return `<div class="modal" role="dialog" aria-modal="true" tabindex="-1" aria-label="${title}"><div class="box"><h2>${title} · ${plural(cs.length, 'card')}</h2>
      <p class="muted">${note}</p>
      <div class="grid">${byOrder(cs).map(c => cardHTML(c, { mini: true })).join('')}</div>
      ${btn({ act: 'tclose', title: 'Close' })}</div></div>`;
  }
  return '';
}

/* ---------------- camp ---------------- */
function offerHTML(t: Tower, gi: number, oi: number, o: CampOption, picked: number | null) {
  const cls = `t-offer ${picked === oi ? 'taken' : ''} ${o.kind === 'boon' ? `honour ${BOONS[o.boon].order ? `t-o-${BOONS[o.boon].order}` : ''}` : o.kind === 'recruit' ? `recruit t-o-${o.order}` : 'tend'}`;
  const [title, sub] = o.kind === 'boon' ? [BOONS[o.boon].name, BOONS[o.boon].desc]
    : o.kind === 'tend' ? ['Tend the wounded', o.n ? `Your strongest fallen, ${plural(o.n, 'card')}, rejoin the deck.` : 'No one has fallen.']
    : [`Recruit a ${ORDERS[o.order].captain}`, `A card worth 12 joins your deck. ${CAPTAIN_JOB[o.order]}`];
  return btn({ act: 'tcamp', arg: `${gi}.${oi}`, cls, title, sub, disabled: picked != null || (o.kind === 'tend' && !o.n), attrs: o.kind === 'boon' ? `data-honour="${o.boon}"` : '' });
}
const CAPTAIN_JOB: Record<string, string> = {
  W: 'It counts as two Warriors sent.', P: 'It guards for 12.', C: 'It mends three fallen cards.', B: 'It draws two cards.',
};

function campHTML(t: Tower) {
  const c = t.camp!, next = TOWER_BOSSES[t.floor + 1], newAct = actOf(t.floor + 1) !== actOf(t.floor);
  const rule = { name: next.ruleName ?? RULES[next.rule].name, text: RULES[next.rule].text };
  return `<div class="tower t-camp" data-stage="${stage(t)}">${routeHTML(t)}<div class="t-wall">
    <header class="t-camp-head"><p class="tagline">${bossOf(t).name} has fallen</p><h1 class="illum">Camp above the ${bossOf(t).floor}</h1>
      <p class="muted">${plural(t.deck.length + t.hand.length, 'card')} in your company, <button class="link t-pile" data-act="tpile" data-arg="fallen" ${t.fallen.length ? '' : 'disabled'}>${t.fallen.length} fallen</button>. Glory ${t.glory}.</p></header>
    ${c.groups.map((g, gi) => `<section class="t-camp-group" aria-label="${esc(g.title)}"><h2>${g.title}</h2><p class="muted">${g.note}</p>
      <div class="t-offers" style="--n:${g.options.length}">${g.options.map((o, oi) => offerHTML(t, gi, oi, o, g.picked)).join('')}</div></section>`).join('')}
    ${honoursHTML(t) ? `<section class="t-camp-group"><h2>Honours you carry</h2>${honoursHTML(t)}</section>` : ''}
    <section class="detail t-bar t-next" aria-live="polite">
      <p class="t-line">${newAct ? `<b>${TOWER_ACTS[actOf(t.floor + 1)].name}.</b> ` : ''}Next, the ${next.floor}: <b>${next.name}</b>, ${next.hp} health. ${rule.name}: ${rule.text}${next.phase2 ? ' It changes at half health.' : ''}</p>
      <div class="t-acts">${btn({ act: 'tleave', cls: 'primary', glyph: 'stairs', title: 'Climb on', sub: campDone(t) ? `Floor ${t.floor + 2} of ${TOWER_FLOORS}` : 'Make your choices first', disabled: !campDone(t) })}
      ${btn({ act: 'tquit', kind: 'door', title: 'Main menu', sub: 'The climb is saved' })}</div></section>
  </div></div>${dialogHTML(t)}`;
}

function endHTML(t: Tower) {
  const win = t.screen === 'summit';
  const rows: [string, string][] = [
    ['Seed', esc(t.seed)],
    [win ? 'Climbed' : 'Reached', win ? `All ${TOWER_FLOORS} floors` : `Floor ${t.floor + 1}, the ${bossOf(t).floor}`],
    ['Glory', String(t.glory)],
    ['Turns taken', String(t.turn)],
    ['Cards fallen', String(t.lostCards)],
    ['Honours', t.boons.length ? t.boons.map(k => BOONS[k].name).join(', ') : 'None'],
  ];
  return `<div class="screen end t-end ${win ? 'charter' : 'obituary'}" data-stage="${win ? 3 : stage(t)}">${routeHTML(t)}
    <article class="notice-sheet">
      <span class="sheet-stamp" aria-hidden="true">${win ? 'Summit' : 'Routed'}</span>
      <p class="tagline">${win ? 'Charter of the tower' : 'Notice of a company lost'}</p>
      <h1 class="logo">${win ? '<span class="rubric">D</span>aybreak' : '<span class="rubric">R</span>outed'}</h1>
      <p>${win ? 'The Lantern stands open and the sun is loose. The tower is yours.' : `${esc(t.cause)} in the ${bossOf(t).floor}.`}</p>
      <dl class="sheet-rows">${rows.map(r => `<div><dt>${r[0]}</dt><dd class="num">${r[1]}</dd></div>`).join('')}</dl>
    </article>
    <div class="menu">
      ${btn({ act: 'towerseed', arg: t.seed, cls: 'primary', glyph: 'stairs', title: `Climb seed ${t.seed} again` })}
      ${btn({ act: 'tower', glyph: 'stairs', title: 'New climb', sub: 'Random seed' })}
      ${btn({ act: 'tquit', kind: 'door', title: 'Main menu' })}
    </div></div>`;
}

export const towerHTML = () => (!T ? '' : T.screen === 'climb' ? climbHTML(T) : T.screen === 'camp' ? campHTML(T) : endHTML(T));
export const towerScreenName = () => (T?.screen === 'climb' ? 'tower' : T?.screen === 'camp' ? 'tower-camp' : 'tower-end');

/** The two title-screen buttons. */
export function towerMenuHTML() {
  const s = loadTower();
  return `${s ? btn({ act: 'towercontinue', glyph: 'stairs', title: 'Continue the climb', sub: `Overdeck · ${s.screen === 'camp' ? 'camp above' : `floor ${s.floor + 1},`} the ${bossOf(s).floor} · seed ${esc(s.seed)}` }) : ''}
    ${btn({ act: 'tower', glyph: 'stairs', title: 'Climb the tower', sub: `Overdeck: four orders, ${TOWER_FLOORS} floors, one caged sun.` })}`;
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
    case 'tpile': dialog = arg === 'resting' || arg === 'coffer' || arg === 'deck' ? arg : 'fallen'; return [];
    case 'tclose': dialog = null; picks = []; return [];
    case 'trest': if (!canRest(T)) return null; dialog = 'rest'; picks = []; return [];
    case 'trestpick':
      if (!T.fallen.some(c => c.id === id)) return null;
      picks = picks.includes(id) ? picks.filter(x => x !== id) : [...picks, id];
      if (picks.length < restCount(T)) { cue('tick'); return []; }
      ev = rest(T, picks); dialog = null; break;
    case 'tplay': if (!preview(T, sel).ok) return null; ev = play(T, sel); break;
    case 'tpass': ev = pass(T); break;
    case 'tsuggest': sel = cheapestPayment(T); cue('tick'); return [];
    case 'tpay': ev = pay(T, sel); if (!ev.length) return null; break;
    case 'tmendpick': if (picks.includes(id)) picks = picks.filter(x => x !== id); else if (picks.length < T.mendsOwed && T.fallen.some(c => c.id === id)) picks = [...picks, id]; cue('tick'); return [];
    case 'tmendundo': picks = []; return [];
    case 'tmendok': ev = mend(T, picks); if (!ev.length) return null; break;
    case 'tcamp': { const [gi, oi] = String(arg).split('.').map(Number); ev = campPick(T, gi, oi); if (!T.camp || T.camp.groups[gi]?.picked !== oi) return null; cue('tick'); break; }
    case 'tleave': if (!campDone(T)) return null; ev = leaveCamp(T); window.scrollTo(0, 0); cue('deal'); break;
    default: return null;
  }
  sel = []; picks = [];
  persist();
  return ev;
}

/** Keyboard shortcuts on the climb: 1 to 9 choose cards, Enter commits, Escape backs out. */
export function towerKey(key: string): [string, string?] | null {
  if (!T) return null;
  const over = towerOverlay();
  if (T.screen === 'camp') return key === 'Escape' && over ? ['tclose'] : key === 'Enter' && !over && campDone(T) ? ['tleave'] : null;
  if (T.screen !== 'climb') return null;
  if (key === 'Escape') return over === 'pile' || over === 'rest' ? ['tclose'] : over === 'mend' ? ['tmendundo'] : sel.length ? ['tclear'] : null;
  if (over) return key === 'Enter' && over === 'mend' ? ['tmendok'] : null;
  const n = parseInt(key, 10);
  if (n >= 1 && n <= 9) { const c = T.hand[n - 1]; return c ? ['tsel', String(c.id)] : null; }
  if (key === 'Enter') return T.phase === 'pay' ? ['tpay'] : ['tplay'];
  if (key.toLowerCase() === 'r' && T.phase === 'act') return ['trest'];
  return null;
}

/** Floating numbers and sound after the page has been redrawn. Never blocks play. */
export function towerEffects(ev: TEv[]) {
  if (!ev.length || typeof document === 'undefined') return;
  const at = (sel: string) => { const el = document.querySelector(sel); return el ? { el, ...center(el.getBoundingClientRect()) } : null; };
  const boss = at('#t-boss-art') ?? at('.t-camp-head') ?? at('.notice-sheet'), hand = at('.t-hand .cards') ?? boss;
  let delay = 0, sound: Parameters<typeof cue>[0] | null = null;
  for (const e of ev) {
    if (e.t === 'play') { if (boss) { popup(e.dmg ? `−${e.dmg}` : 'No damage', e.dmg ? 'glory' : 'info', boss.x, boss.y, delay); if (e.dmg) void shake(boss.el, 6); } if (e.guard && hand) popup(`Guard ${e.guard}`, 'info', hand.x, hand.y - 30, delay + 120); sound = 'blade'; delay += 200; }
    else if (e.t === 'hit') { if (hand) popup(e.dmg ? `Hit for ${e.dmg}` : 'Blocked', e.dmg ? 'hurt' : 'info', hand.x, hand.y, delay); sound = e.dmg ? 'hurt' : 'ward'; delay += 200; }
    else if (e.t === 'mend' || e.t === 'rest') { if (hand && e.ids.length) popup(e.t === 'mend' ? 'Mended' : 'Rested', 'heal', hand.x, hand.y, delay); sound = 'heal'; }
    else if (e.t === 'fall') sound = 'fist';
    else if (e.t === 'phase') { if (boss) popup(e.name, 'hurt', boss.x, boss.y - 40, delay); sound = 'target'; delay += 200; }
    else if (e.t === 'down') { if (boss) popup(`Boss down. ${e.glory} Glory`, 'glory', boss.x, boss.y - 40, delay); sound = 'target'; delay += 200; }
    else if (e.t === 'boon') sound = 'target';
    else if (e.t === 'summit') sound = 'win';
    else if (e.t === 'lost') sound = 'fall';
  }
  if (sound) cue(sound);
}

/** Dev hook: the live climb, for staging hands in the browser. */
export const towerDebug = { get T() { return T; } };

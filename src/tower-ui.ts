// Overdeck: the tower mode's screens. ui.ts owns the page, focus and input; this module owns the climb.
import { CAPTAIN_NAMES, COFFER_ICON, TOWER_ICON, campArt, captainArt, honourArt, orderArt, orderEmblem, orderRank, orderWindowArt, towerBackArt, towerBossArt } from './tower-art';
import { center, popup, shake } from './anim';
import { play as cue } from './sound';
import { randomSeed } from './rng';
import { clearTower, loadRoll, loadTower, saveRoll, saveTower } from './save';
import { TowerOverlay, towerActionAllowed } from './ui-policy';
import { BOONS, BoonKey, DRILL, MAX_V, ORDERS, ORDER_KEYS, Order, RULES, TEND, TOWER_ACTS, TOWER_BOSSES, TOWER_FLOORS, actOf } from './tower-data';
import {
  TCard, TEv, Tower, bossLeft, bossName, bossOf, campCaptain, campDone, campDrill, campHonour, campRecruit, campTend, canDrill, canRest, cancelled, cardLabel, cheapestPayment, company, drawCount,
  handSize, handWorth, hasRule, intent, leaveCamp, mend, newTower, pass, pay, payWorth, paymentAllowed, play, preview, raiseBanner, rest, restCount, ruleOf, ruleText, upcoming, upcomingNamed, warriorBonus,
} from './tower';
import { btn, esc } from './ui';
import { journeyEndMenu, journeyOn, journeySave } from './journey-ui';

let T: Tower | null = null;
let sel: number[] = [];
let picks: number[] = []; // fallen cards chosen in the mend, rest or tend dialog, in order
let dialog: 'rest' | 'resting' | 'fallen' | 'coffer' | 'deck' | 'tend' | 'drill' | null = null;

export const towerOn = () => !!T;
export const towerSave = () => loadTower();
export function towerOverlay(): TowerOverlay {
  if (!T) return null;
  if (T.screen === 'camp') return dialog === 'tend' || dialog === 'drill' ? dialog : dialog && dialog !== 'rest' ? 'pile' : null;
  if (T.screen !== 'climb') return null;
  if (T.phase === 'mend') return 'mend';
  return dialog === 'rest' ? 'rest' : dialog ? 'pile' : null;
}
function reset() { sel = []; picks = []; dialog = null; }
function persist() { if (!T) return; if (journeyOn()) { journeySave(); return; } if (T.screen === 'lost' || T.screen === 'summit') clearTower(); else saveTower(T); }
/** The journey hands the tower its paused climb, or takes it back. */
export function setTower(t: Tower | null) { T = t; reset(); }
export function startTower(seed = randomSeed()) { T = newTower(seed, false, 'choose'); reset(); persist(); }
export function resumeTower(): boolean { const s = loadTower(); if (!s) return false; T = s; reset(); return true; }
/** Write the end of a climb into the roll of honour. A summit lights the lead order's window. */
function record(t: Tower) {
  if (journeyOn()) return;
  const r = loadRoll();
  r.climbs++; r.best = Math.max(r.best, t.glory);
  if (t.screen === 'summit') { r.summits++; if (t.lead && !r.windows.includes(t.lead)) r.windows.push(t.lead); }
  saveRoll(r);
}

/* ---------------- cards ---------------- */
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
interface CardOpts { act?: string; mini?: boolean; selected?: boolean; dim?: boolean; i?: number; badge?: string; disabled?: boolean; note?: string }
function cardHTML(c: TCard, o: CardOpts = {}) {
  const d = ORDERS[c.order], tag = o.act ? 'button' : 'div';
  const dead = !!T && T.screen === 'climb' && cancelled(T, c);
  const cls = ['card', `s-${d.suit}`, 't-card', `t-o-${c.order}`, c.cap ? 't-cap' : '', dead ? 't-void' : '', o.mini ? 'mini' : '', o.selected ? 'sel' : '', o.dim ? 'dim' : ''].filter(Boolean).join(' ');
  const badges = `${o.badge ? `<span class="badge t-pick">${o.badge}</span>` : ''}${dead && !o.mini ? '<span class="badge pack">No damage</span>' : ''}`;
  const label = `${cardLabel(c)}${c.cap ? `, worth ${c.v}` : ''}. ${d.job}.${c.cap ? ` ${d.capDesc}` : ''}${dead ? ' Deals no damage this turn.' : ''}${o.badge ? ` Chosen ${o.badge}.` : ''}${o.note ? ` ${o.note}` : ''}`;
  return `<${tag} class="${cls}" data-id="${c.id}" ${o.act ? `data-act="${o.act}" data-arg="${c.id}" aria-pressed="${!!o.selected}"` : ''} ${o.disabled ? 'disabled' : ''} style="--i:${o.i ?? 0}" aria-label="${esc(label)}" ${c.cap ? `title="${esc(d.capDesc)}"` : ''}>
    <span class="t-chief"><span class="c-rank">${c.v}</span><span class="t-em">${orderEmblem(c.order)}</span></span><span class="c-art">${c.cap ? captainArt(c.order) : orderArt(c.order, c.v)}</span>
    ${o.mini ? '' : `<span class="c-name">${c.cap ? CAPTAIN_NAMES[c.order] : orderRank(c.order, c.v)}</span><span class="c-tip">${d.one} · ${d.job}</span>`}
    <span class="c-badges">${badges}</span></${tag}>`;
}
const byOrder = (cs: TCard[]) => [...cs].sort((a, b) => ORDER_KEYS.indexOf(a.order) - ORDER_KEYS.indexOf(b.order) || b.v - a.v);

/* ---------------- shared pieces ---------------- */
const actName = (floor: number) => TOWER_ACTS[actOf(floor)].name;
/** The climb drawn as a tower: one storey per floor, lowest first in the markup, stacked upward by the styles. */
function routeHTML(t: Tower) {
  const at = t.screen === 'camp' ? t.floor + 1 : t.floor; // floors below `at` are cleared
  const done = (i: number) => i < at || t.screen === 'summit';
  const here = (i: number) => (t.screen === 'climb' || t.screen === 'lost') && i === t.floor;
  const label = t.screen === 'summit' ? 'The tower is climbed' : t.screen === 'banner' ? `${TOWER_FLOORS} floors to the Lantern` : t.screen === 'camp' ? `Camp above the ${bossOf(t).floor}` : `Floor ${t.floor + 1} of ${TOWER_FLOORS} · ${actName(t.floor)}`;
  return `<nav class="t-spire" aria-label="Climb progress"><span class="label">${label}</span>
    <ol style="--floors:${TOWER_FLOORS}">${TOWER_BOSSES.map((b, i) => `<li class="t-storey ${done(i) ? 'complete' : here(i) ? 'current' : ''} ${t.screen === 'camp' && i === t.floor ? 't-camped' : ''} ${i > 0 && actOf(i) !== actOf(i - 1) ? 't-act-start' : ''}" data-act-no="${actOf(i) + 1}" ${here(i) ? 'aria-current="step"' : ''}><span class="t-win route-number">${i + 1}</span><span class="t-storey-name" aria-hidden="true">${b.floor}</span><span class="sr-only"> ${b.floor}${done(i) ? ', cleared' : here(i) ? ', current floor' : ', ahead'}</span></li>`).join('')}</ol>
    ${t.screen === 'banner' ? '' : `<span class="t-glory" title="Glory is your score for the climb."><span class="label">Glory</span> <b class="num" id="t-glory">${t.glory}</b></span>`}</nav>`;
}
/** Which part of the tower the company is in, 1 to 3. The sky changes with it: dawn, noon, dusk. */
const stage = (t: Tower) => actOf(t.screen === 'camp' ? t.floor + 1 : t.floor) + 1;

function honoursHTML(t: Tower, compact = false) {
  const lead = t.lead ? `<li class="t-honour t-lead t-o-${t.lead}" tabindex="0" title="${esc(ORDERS[t.lead].leadDesc)}"><span class="t-em" aria-hidden="true">${orderEmblem(t.lead)}</span><b>${ORDERS[t.lead].lead}</b><span class="sr-only">. ${esc(ORDERS[t.lead].leadDesc)}</span></li>` : '';
  if (!lead && !t.boons.length) return '';
  return `<ul class="t-honours ${compact && t.boons.length > 4 ? 'many' : ''}" aria-label="Lead order and honours">${lead}${t.boons.map(k => `<li class="t-honour ${BOONS[k].order ? `t-o-${BOONS[k].order}` : ''}" data-honour="${k}" tabindex="0" title="${esc(BOONS[k].desc)}"><span class="t-em" aria-hidden="true">${honourArt(k)}</span><b>${BOONS[k].name}</b><span class="sr-only">. ${esc(BOONS[k].desc)}</span></li>`).join('')}</ul>`;
}
const ordersHTML = () => `<dl class="t-orders">${ORDER_KEYS.map(o => `<div class="t-o-${o}"><span class="t-em" aria-hidden="true">${orderEmblem(o)}</span><dt>${ORDERS[o].name} · ${ORDERS[o].job}</dt><dd>${ORDERS[o].desc}</dd></div>`).join('')}</dl>`;

/* ---------------- raise a banner ---------------- */
function bannerHTML(t: Tower) {
  const roll = loadRoll();
  return `<div class="tower t-raise" data-stage="1">${routeHTML(t)}<div class="t-wall">
    <header class="t-raise-head"><p class="tagline">Overdeck · the tower</p><h1 class="illum">Raise a banner</h1>
      <p>The Lantern Court caged the sun at the top of its tower. Four orders climb together to open the lantern. Choose who leads. The lead order grants one perk for the whole climb, and its honours are offered more often.</p></header>
    <div class="t-leads">${ORDER_KEYS.map(o => { const d = ORDERS[o], lit = roll.windows.includes(o); return `<button class="btn t-lead-pick t-o-${o} ${lit ? 'lit' : ''}" data-act="tlead" data-arg="${o}" data-kind="chit">
      <span class="t-window" aria-hidden="true">${orderWindowArt(o)}</span>
      <span class="btn-t"><b>${d.name}</b><small><i>${d.lead}.</i> ${d.leadDesc}</small><small class="muted">${d.job}: ${d.desc}</small><small class="t-lit">${lit ? 'Window lit: you have reached the summit under this banner.' : 'Window dark.'}</small></span></button>`; }).join('')}</div>
    <section class="detail t-bar"><p class="t-line">${roll.climbs ? `${plural(roll.climbs, 'climb')} so far, ${plural(roll.summits, 'summit')}, best Glory ${roll.best}. ${roll.windows.length} of 4 windows lit.` : 'Nine officers hold nine floors. A camp waits after each.'} Seed <code>${esc(t.seed)}</code>.</p>
      <div class="t-acts">${btn({ act: 'tquit', kind: 'door', title: 'Main menu' })}</div></section>
  </div></div>`;
}

/* ---------------- the climb ---------------- */
function bossHTML(t: Tower) {
  const b = bossOf(t), it = intent(t), left = bossLeft(t), rule = ruleOf(t), next = upcoming(t), nextNamed = upcomingNamed(t);
  const p = t.phase === 'pay' ? null : preview(t, sel);
  const guard = t.guard + t.held;
  const after = p?.ok && !p.kills ? p.hit : Math.max(0, it.dmg - guard);
  const named = it.named ? (hasRule(t, 'borrowed') ? `Only ${ORDERS[it.named].name} deal damage` : `${ORDERS[it.named].name} deal no damage`) : '';
  const turn = b.phase2 && !t.boss.p2 ? `<span class="t-turns muted">Changes at ${Math.ceil(b.hp * b.phase2.at)} health.</span>` : '';
  const then = next.length ? `Then ${next.join(', ')}` : 'It counts your hand';
  return `<section class="t-boss ${t.boss.p2 ? 'p2' : ''}" data-boss="${b.key}">
    <div class="boss-art t-niche" id="t-boss-art">${towerBossArt(b.key, t.boss.p2 ? 2 : 1)}</div>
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
      ${t.phase !== 'pay' && (guard || (p?.ok && p.guard && !p.kills)) ? `<span class="t-after">${after} after your guard</span>` : ''}
      ${named ? `<span class="t-decree t-o-${it.named}"><span class="t-em" aria-hidden="true">${orderEmblem(it.named!)}</span>${named}</span>` : ''}
      <span class="muted">${then}${nextNamed.length ? `. Next: ${nextNamed.map(o => ORDERS[o].name).join(', ')}` : ''}</span>
    </div>
  </section>`;
}

function pilesHTML(t: Tower) {
  const pile = (ico: string, act: string | null, arg: string, name: string, n: number, sub: string, cls = '') =>
    `<div class="t-pile-cell ${cls}"><span class="t-pile-ico" aria-hidden="true">${ico}</span><span class="t-pile-txt">${act && n ? `<button class="link t-pile" data-act="${act}" data-arg="${arg}">${name}</button>` : `<span class="label">${name}</span>`}<small class="muted">${sub}</small></span><b class="num">${n}</b></div>`;
  const coffer = hasRule(t, 'tithe') || t.coffer.length > 0, guard = t.guard + t.held;
  return `<section class="t-piles ${coffer ? 'six' : ''}" aria-label="Piles">
    ${pile(towerBackArt(), 'tpile', 'deck', 'Deck', t.deck.length, `draw ${drawCount(t)} a turn`, 'is-deck')}
    ${pile(TOWER_ICON.resting, 'tpile', 'resting', 'Resting', t.resting.length, 'back next floor')}
    ${pile(TOWER_ICON.fallen, 'tpile', 'fallen', 'Fallen', t.fallen.length, 'Clerics, rests and camps bring them back')}
    ${coffer ? pile(COFFER_ICON, 'tpile', 'coffer', 'Coffer', t.coffer.length, 'held until the boss falls', 'is-coffer') : ''}
    ${pile(TOWER_ICON.guard, null, '', 'Guard', guard, t.held ? `${t.held} stays until used` : 'against this hit', guard ? 't-o-P is-on' : 't-o-P')}
    ${pile(orderEmblem('W'), null, '', 'Warriors sent', t.warriors, `+${warriorBonus(t) * t.warriors} to the next Warrior play`, t.warriors ? 't-o-W is-on' : 't-o-W')}
  </section>`;
}

function previewLine(t: Tower): string {
  if (!sel.length) return t.phase === 'extra' ? 'Your Bard rallies the company. Send one more card, or hold.' : 'Choose one card, a banner of one order, or a full party of one from each order.';
  const p = preview(t, sel);
  if (!p.ok) return p.why;
  const first = t.hand.find(c => c.id === sel[0])!;
  const what = p.shape === 'party' ? 'Full party' : p.shape === 'banner' ? `Banner of ${plural(sel.length, ORDERS[first.order].one)}` : cardLabel(first);
  const parts = [`${p.dmg} damage`, p.guard ? `${p.guard} guard` : '', p.mend ? `mend ${plural(p.mend, 'card')}` : '', p.draw ? `draw ${p.draw}` : '', p.extra ? 'one more card' : ''].filter(Boolean).join(', ');
  return `${what}: ${parts}. ${p.kills ? `${bossName(t)} falls.` : p.extra ? '' : `${bossName(t)} will hit for ${p.hit}.`}`;
}

function barHTML(t: Tower) {
  if (t.phase === 'pay') {
    const chosen = t.hand.filter(c => sel.includes(c.id)).reduce((n, c) => n + payWorth(t, c), 0);
    const stoop = !paymentAllowed(t, sel), ok = chosen >= t.owed && !stoop;
    const why = chosen < t.owed ? 'Not enough yet' : stoop ? 'Your highest card must be among them' : `${plural(sel.length, 'card')} to the ${hasRule(t, 'tithe') ? 'coffer' : 'Fallen pile'}`;
    return `<section class="detail t-bar has-sel" aria-live="polite"><p class="t-line"><b>Give up ${t.owed} or more.</b> Chosen: <span class="num">${chosen}</span>${chosen > t.owed ? `. ${chosen - t.owed} is wasted.` : '.'}${hasRule(t, 'stoop') ? ` ${RULES.stoop.name}: your highest card must go.` : ''}</p>
      <div class="t-acts">${btn({ act: 'tpay', cls: 'fatal', title: 'Give them up', sub: why, disabled: !ok })}
      ${btn({ act: 'tsuggest', title: 'Cheapest', sub: 'Choose the least loss' })}</div></section>`;
  }
  const p = preview(t, sel), n = restCount(t);
  const restWhy = t.restedLast ? 'You rested last turn' : !t.fallen.length ? 'No one has fallen' : `Take back ${n === 1 ? 'one fallen card' : `${n} fallen cards`}, then take the hit`;
  return `<section class="detail t-bar ${sel.length ? 'has-sel' : ''}" aria-live="polite"><p class="t-line">${esc(previewLine(t))}</p>
    <div class="t-acts">${btn({ act: 'tplay', cls: 'primary', glyph: 'stairs', title: p.ok && p.kills ? 'Send them: the boss falls' : 'Send them', sub: sel.length ? plural(sel.length, 'card') : 'Choose cards first', disabled: !p.ok })}
    ${t.phase === 'extra' ? btn({ act: 'tpass', kind: 'door', title: 'Hold', sub: 'Skip the rallied card' }) : btn({ act: 'trest', kind: 'door', title: 'Rest', sub: restWhy, disabled: !canRest(t) })}
    ${sel.length ? btn({ act: 'tclear', title: 'Clear' }) : ''}</div></section>`;
}

function climbHTML(t: Tower) {
  const prompt = t.phase === 'pay' ? 'Choose who falls.' : t.phase === 'extra' ? 'One more card.' : `Turn ${t.boss.turns + 1}`;
  const hand = t.hand.map((c, i) => cardHTML(c, { act: 'tsel', selected: sel.includes(c.id), i })).join('');
  const worth = handWorth(t), short = t.phase !== 'pay' && worth < Math.max(0, intent(t).dmg - t.guard - t.held);
  return `<div class="tower" data-stage="${stage(t)}">${routeHTML(t)}<div class="t-wall">${bossHTML(t)}${pilesHTML(t)}
    <section class="room t-hand"><div class="roomhead"><div><h2>Your company</h2><span class="muted">${prompt} · ${t.hand.length} of ${handSize(t)} in hand · <span class="t-worth ${short ? 'short' : ''}" title="Your hand is your health. A hit you cannot pay ends the climb.">hand worth <b class="num">${worth}</b></span></span></div>${honoursHTML(t, true)}</div>
      <div class="cards" style="--n:${Math.max(handSize(t), t.hand.length)}">${hand || '<p class="muted">Your hand is empty.</p>'}</div></section>
    ${barHTML(t)}</div>
    <section class="ledger">
      <div><h3>The four orders</h3>${ordersHTML()}
        <p class="muted">Every card deals its value. A banner is several cards of one order. A full party is one from each order. A hit you do not block is paid with cards from your hand, and they fall. Each new floor deals a fresh hand from everyone who has not fallen.</p></div>
      <div>${t.boons.length || t.lead ? `<h3>What you carry</h3><ul class="t-carry">${t.lead ? `<li class="t-o-${t.lead}"><b>${ORDERS[t.lead].lead}.</b> ${ORDERS[t.lead].leadDesc}</li>` : ''}${t.boons.map(k => `<li class="${BOONS[k].order ? `t-o-${BOONS[k].order}` : ''}"><b>${BOONS[k].name}.</b> ${BOONS[k].desc}</li>`).join('')}</ul>` : ''}<h3>Ledger</h3><div class="log">${t.log.map(l => `<div>${esc(l)}</div>`).join('')}</div>
        <div class="seedbox"><span class="label">Seed</span><code>${esc(t.seed)}</code> <button class="link" data-act="tquit">Main menu</button></div></div>
    </section></div>${dialogHTML(t)}`;
}

const modal = (label: string, body: string) => `<div class="modal" role="dialog" aria-modal="true" tabindex="-1" aria-label="${label}"><div class="box">${body}</div></div>`;
function dialogHTML(t: Tower) {
  if (t.screen === 'climb' && t.phase === 'mend') {
    const n = t.mendsOwed, h = Math.min(t.mendHand, Math.max(0, handSize(t) - t.hand.length));
    const where = h >= n ? 'to return to your hand' : h ? `. The first ${h === 1 ? 'goes' : `${h} go`} to your hand, the rest to the top of the deck` : 'to return to the top of the deck';
    return modal('Mend the fallen', `<h2>Mend the fallen</h2>
      <p>Choose ${plural(n, 'card')} ${where}. ${n - h > 1 ? 'They are drawn in the order you choose.' : n - h === 1 ? 'It will be drawn next.' : ''}</p>
      <div class="grid">${byOrder(t.fallen).map(c => { const k = picks.indexOf(c.id); return cardHTML(c, { act: 'tmendpick', mini: true, selected: k >= 0, badge: k >= 0 ? String(k + 1) : '', disabled: k < 0 && picks.length >= n }); }).join('')}</div>
      <div class="t-acts">${btn({ act: 'tmendok', cls: 'primary', title: 'Return them', sub: `${picks.length} of ${n} chosen`, disabled: picks.length !== n })}
      ${btn({ act: 'tmendundo', title: 'Start over', disabled: !picks.length })}</div>`);
  }
  if (dialog === 'rest') {
    const n = restCount(t);
    return modal('Rest', `<h2>Rest</h2>
      <p>Choose ${n === 1 ? 'one fallen card' : `${n} fallen cards`} to take back into your hand. ${bossName(t)} still strikes${hasRule(t, 'starcount') ? '' : ` for ${Math.max(0, intent(t).dmg - t.guard - t.held)}`}.</p>
      <div class="grid">${byOrder(t.fallen).map(c => cardHTML(c, { act: 'trestpick', mini: true, selected: picks.includes(c.id) })).join('')}</div>
      ${btn({ act: 'tclose', title: 'Cancel' })}`);
  }
  if (dialog === 'tend') {
    const max = Math.min(TEND, t.fallen.length);
    return modal('Tend the fallen', `<h2>Tend the fallen</h2>
      <p>Choose up to ${plural(max, 'card')} to return to the company. This takes one watch.</p>
      <div class="grid">${byOrder(t.fallen).map(c => cardHTML(c, { act: 'ttendpick', mini: true, selected: picks.includes(c.id), disabled: !picks.includes(c.id) && picks.length >= max })).join('')}</div>
      <div class="t-acts">${btn({ act: 'ttendok', cls: 'primary', title: 'Tend them', sub: `${picks.length} of ${max} chosen`, disabled: !picks.length })}
      ${btn({ act: 'tclose', title: 'Cancel' })}</div>`);
  }
  if (dialog === 'drill') {
    return modal('Drill', `<h2>Drill</h2>
      <p>Choose one card. Its value rises by ${DRILL}, up to ${MAX_V}. This takes one watch.</p>
      <div class="grid">${byOrder(t.deck).map(c => cardHTML(c, { act: 'tdrillpick', mini: true, disabled: !canDrill(c) })).join('')}</div>
      ${btn({ act: 'tclose', title: 'Cancel' })}`);
  }
  if (dialog) {
    const cs = dialog === 'resting' ? t.resting : dialog === 'coffer' ? t.coffer : dialog === 'deck' ? t.deck : t.fallen;
    const title = dialog === 'resting' ? 'Resting' : dialog === 'coffer' ? 'Coffer' : dialog === 'deck' ? (t.screen === 'camp' ? 'Your company' : 'Deck') : 'Fallen';
    const note = dialog === 'resting' ? 'They have been sent against this boss. They rejoin the deck on the next floor.' : dialog === 'coffer' ? 'They join the Fallen pile when the boss falls.' : dialog === 'deck' ? (t.screen === 'camp' ? 'Everyone who will climb to the next floor.' : 'Everyone still in your deck, sorted. The draw order is hidden.') : 'A Cleric, a rest or a camp can bring them back.';
    return modal(title, `<h2>${title} · ${plural(cs.length, 'card')}</h2>
      <p class="muted">${note}</p>
      <div class="grid">${byOrder(cs).map(c => cardHTML(c, { mini: true })).join('')}</div>
      ${btn({ act: 'tclose', title: 'Close' })}`);
  }
  return '';
}

/* ---------------- camp ---------------- */
function campHTML(t: Tower) {
  const c = t.camp!, next = TOWER_BOSSES[t.floor + 1], newAct = actOf(t.floor + 1) !== actOf(t.floor);
  const rule = { name: next.ruleName ?? RULES[next.rule].name, text: ruleText(next) };
  const size = company(t).length, noWatch = c.watches < 1;
  const honour = (k: BoonKey) => btn({ act: 'thonour', arg: k, cls: `t-offer honour ${BOONS[k].order ? `t-o-${BOONS[k].order}` : ''} ${c.honour === k ? 'taken' : ''}`, title: `<span class="t-em" aria-hidden="true">${honourArt(k)}</span>${BOONS[k].name}`, sub: `${BOONS[k].desc}${BOONS[k].rare ? ' Rare.' : ''}`, disabled: !!c.honour, attrs: `data-honour="${k}"` });
  const captain = (o: Order) => `<button class="btn t-offer t-captain t-o-${o} ${c.captain === o ? 'taken' : ''}" data-act="tcaptain" data-arg="${o}" data-kind="chit" ${c.captain ? 'disabled' : ''}><span class="t-offer-art" aria-hidden="true">${captainArt(o)}</span><span class="btn-t"><b>${ORDERS[o].captain}</b><small>${ORDERS[o].one} worth 11. ${ORDERS[o].capDesc}</small></span></button>`;
  const recruit = (r: { order: Order; v: number; taken: boolean }, i: number) => `<button class="btn t-offer t-recruit t-o-${r.order} ${r.taken ? 'taken' : ''}" data-act="trecruit" data-arg="${i}" data-kind="chit" ${r.taken || noWatch ? 'disabled' : ''}><span class="t-offer-art" aria-hidden="true">${orderArt(r.order, r.v)}</span><span class="btn-t"><b>${ORDERS[r.order].one} ${r.v}</b><small>${r.taken ? 'Joined the company.' : `${orderRank(r.order, r.v)}. ${ORDERS[r.order].job}. One watch to recruit.`}</small></span></button>`;
  return `<div class="tower t-camp ${c.muster ? 't-muster' : ''}" data-stage="${stage(t)}">${routeHTML(t)}<div class="t-wall">
    <header class="t-camp-head"><div class="t-camp-art" aria-hidden="true">${campArt()}</div><div><p class="tagline">${bossOf(t).name} has fallen${c.swift ? ', and swiftly' : ''}</p><h1 class="illum">${c.muster ? 'Muster' : 'Camp'} above the ${bossOf(t).floor}</h1>
      <p>${c.muster ? `The act is won. ${c.freed ? `All ${c.freed} of your fallen return. ` : ''}A captain joins you.` : c.freed ? `${plural(c.freed, 'fallen card')} returned for free.` : 'A fire, a stair going up, and a window on the land below.'}
      <button class="link t-pile" data-act="tpile" data-arg="deck">${size} in your company</button>, <button class="link t-pile" data-act="tpile" data-arg="fallen" ${t.fallen.length ? '' : 'disabled'}>${t.fallen.length} fallen</button>.</p></div></header>
    ${c.honours.length ? `<section class="t-camp-group" aria-label="Honour"><h2>Take an honour</h2><p class="muted">One of three. It lasts for the whole climb.</p><div class="t-offers" style="--n:${c.honours.length}">${c.honours.map(honour).join('')}</div></section>` : ''}
    ${c.captains.length ? `<section class="t-camp-group" aria-label="Captain"><h2>A captain joins</h2><p class="muted">One of three. A captain does the order’s job better.</p><div class="t-offers" style="--n:${c.captains.length}">${c.captains.map(captain).join('')}</div></section>` : ''}
    <section class="t-camp-group t-watches" aria-label="Watches"><h2>Spend your watches</h2><p class="muted"><b class="num" id="t-watches">${c.watches}</b> ${c.watches === 1 ? 'watch' : 'watches'} left${c.swift ? '. A swift win earned one more' : ''}. Each thing below takes one.</p>
      <div class="t-offers" style="--n:2">
        ${btn({ act: 'ttend', cls: 't-offer tend', glyph: 'heart', title: 'Tend the fallen', sub: t.fallen.length ? `Return up to ${Math.min(TEND, t.fallen.length)} of your ${t.fallen.length} fallen to the company.` : 'No one has fallen.', disabled: noWatch || !t.fallen.length })}
        ${btn({ act: 'tdrill', cls: 't-offer drill', glyph: 'blade', title: 'Drill', sub: `Raise one card’s value by ${DRILL}, up to ${MAX_V}.`, disabled: noWatch || !t.deck.some(canDrill) })}
      </div>
      <div class="t-offers" style="--n:${c.recruits.length}">${c.recruits.map(recruit).join('')}</div></section>
    ${honoursHTML(t) ? `<section class="t-camp-group"><h2>What you carry</h2>${honoursHTML(t)}</section>` : ''}
    <section class="detail t-bar t-next" aria-live="polite">
      <p class="t-line">${newAct ? `<b>${TOWER_ACTS[actOf(t.floor + 1)].name}.</b> ` : ''}Next, the ${next.floor}: <b>${next.name}</b>, ${next.hp} health. ${rule.name}: ${rule.text}${next.phase2 ? ' It changes at half health.' : ''}</p>
      <div class="t-acts">${journeyOn() && c.muster ? btn({ act: 'jhome', cls: 'primary', kind: 'door', glyph: 'stairs', title: 'Return to Middeck', sub: !campDone(t) ? (c.honour || !c.honours.length ? 'Choose a captain first' : 'Take an honour first') : 'The act is won', disabled: !campDone(t) }) : btn({ act: 'tleave', cls: 'primary', glyph: 'stairs', title: 'Climb on', sub: !campDone(t) ? (c.honour || !c.honours.length ? 'Choose a captain first' : 'Take an honour first') : c.watches ? `${plural(c.watches, 'watch')} unspent` : `Floor ${t.floor + 2} of ${TOWER_FLOORS}`, disabled: !campDone(t) })}
      ${btn({ act: 'tquit', kind: 'door', title: 'Main menu', sub: 'The climb is saved' })}</div></section>
  </div></div>${dialogHTML(t)}`;
}

function endHTML(t: Tower) {
  const win = t.screen === 'summit', roll = loadRoll();
  const rows: [string, string][] = [
    ['Seed', esc(t.seed)],
    ['Lead order', t.lead ? ORDERS[t.lead].name : 'None'],
    [win ? 'Climbed' : 'Reached', win ? `All ${TOWER_FLOORS} floors` : `Floor ${t.floor + 1}, the ${bossOf(t).floor}`],
    ['Glory', `${t.glory}${t.glory && t.glory >= roll.best ? ' (your best)' : ''}`],
    ['Turns taken', String(t.turn)],
    ['Cards fallen', String(t.lostCards)],
    ['Honours', t.boons.length ? t.boons.map(k => BOONS[k].name).join(', ') : 'None'],
  ];
  return `<div class="screen end t-end ${win ? 'charter' : 'obituary'}" data-stage="${win ? 3 : stage(t)}">${routeHTML(t)}
    <article class="notice-sheet">
      <span class="sheet-stamp" aria-hidden="true">${win ? 'Summit' : 'Routed'}</span>
      <p class="tagline">${win ? 'Charter of the tower' : 'Notice of a company lost'}</p>
      <h1 class="logo">${win ? '<span class="rubric">D</span>aybreak' : '<span class="rubric">R</span>outed'}</h1>
      <p>${win ? `The lantern stands open and the sun is loose over the land.${t.lead ? ` The ${ORDERS[t.lead].name}’ window is lit.` : ''}` : `${esc(t.cause)} in the ${bossOf(t).floor}.`}</p>
      ${win ? `<div class="t-windows" aria-label="${roll.windows.length} of 4 windows lit">${ORDER_KEYS.map(o => `<span class="t-window t-o-${o} ${roll.windows.includes(o) ? 'lit' : ''}">${orderWindowArt(o)}</span>`).join('')}</div>` : ''}
      <dl class="sheet-rows">${rows.map(r => `<div><dt>${r[0]}</dt><dd class="num">${r[1]}</dd></div>`).join('')}</dl>
    </article>
    ${journeyOn() ? journeyEndMenu() : `    <div class="menu">
      ${btn({ act: 'towerseed', arg: t.seed, cls: 'primary', glyph: 'stairs', title: `Climb seed ${t.seed} again` })}
      ${btn({ act: 'tower', glyph: 'stairs', title: 'New climb', sub: 'Random seed' })}
      ${btn({ act: 'tquit', kind: 'door', title: 'Main menu' })}
    </div>`}</div>`;
}

export const towerHTML = () => (!T ? '' : T.screen === 'climb' ? climbHTML(T) : T.screen === 'camp' ? campHTML(T) : T.screen === 'banner' ? bannerHTML(T) : endHTML(T));
export const towerScreenName = () => (T?.screen === 'climb' ? 'tower' : T?.screen === 'camp' ? 'tower-camp' : T?.screen === 'banner' ? 'tower-banner' : 'tower-end');

/** The two title-screen buttons. */
export function towerMenuHTML() {
  const s = loadTower(), roll = loadRoll();
  const where = !s ? '' : s.screen === 'banner' ? 'at the foot of the tower' : s.screen === 'camp' ? `camp above the ${bossOf(s).floor}` : `floor ${s.floor + 1}, the ${bossOf(s).floor}`;
  return `${s ? btn({ act: 'towercontinue', glyph: 'stairs', title: 'Continue the climb', sub: `Overdeck · ${where} · seed ${esc(s.seed)}` }) : ''}
    ${btn({ act: 'tower', glyph: 'stairs', title: 'Climb the tower', sub: `Overdeck: four orders, ${TOWER_FLOORS} floors, one caged sun.${roll.windows.length ? ` ${roll.windows.length} of 4 windows lit.` : ''}` })}`;
}

/* ---------------- input ---------------- */
/** Handle one tower action. Returns the rules events for effects, or null if the action was refused. */
export function towerAct(a: string, arg?: string): TEv[] | null {
  if (!T) return null;
  if (!towerActionAllowed(T.screen, T.phase, towerOverlay(), a, false)) return null;
  const id = Number(arg), was = T.screen;
  let ev: TEv[] = [];
  switch (a) {
    case 'tower': startTower(); window.scrollTo(0, 0); cue('deal'); return [];
    case 'towerseed': startTower(arg!); window.scrollTo(0, 0); cue('deal'); return [];
    case 'tquit': persist(); if (journeyOn()) return null; T = null; reset(); return [];
    case 'tlead': if (!ORDER_KEYS.includes(arg as Order)) return null; ev = raiseBanner(T, arg as Order); window.scrollTo(0, 0); cue('deal'); break;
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
    case 'thonour': ev = campHonour(T, arg as BoonKey); if (!ev.length) return null; break;
    case 'tcaptain': ev = campCaptain(T, arg as Order); if (!ev.length) return null; cue('target'); break;
    case 'trecruit': ev = campRecruit(T, id); if (!ev.length) return null; cue('deal'); break;
    case 'ttend': if (!T.camp || T.camp.watches < 1 || !T.fallen.length) return null; dialog = 'tend'; picks = []; return [];
    case 'ttendpick': if (picks.includes(id)) picks = picks.filter(x => x !== id); else if (picks.length < TEND && T.fallen.some(c => c.id === id)) picks = [...picks, id]; cue('tick'); return [];
    case 'ttendok': ev = campTend(T, picks); if (!ev.length) return null; dialog = null; break;
    case 'tdrill': if (!T.camp || T.camp.watches < 1) return null; dialog = 'drill'; return [];
    case 'tdrillpick': ev = campDrill(T, id); if (!ev.length) return null; dialog = null; break;
    case 'tleave': if (!campDone(T) || (journeyOn() && T.camp?.muster)) return null; ev = leaveCamp(T); window.scrollTo(0, 0); cue('deal'); break;
    default: return null;
  }
  sel = []; picks = [];
  if ((T.screen === 'lost' || T.screen === 'summit') && was !== T.screen) record(T);
  persist();
  return ev;
}

/** Keyboard shortcuts on the climb: 1 to 9 choose cards, Enter commits, Escape backs out. */
export function towerKey(key: string): [string, string?] | null {
  if (!T) return null;
  const over = towerOverlay();
  if (T.screen === 'camp') return key === 'Escape' && over ? ['tclose'] : key === 'Enter' && over === 'tend' ? ['ttendok'] : key === 'Enter' && !over && campDone(T) ? ['tleave'] : null;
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
    else if (e.t === 'riposte') { if (boss) popup(`Riposte −${e.dmg}`, 'glory', boss.x, boss.y + 30, delay); delay += 200; }
    else if (e.t === 'hit') { if (hand) popup(e.dmg ? `Hit for ${e.dmg}` : 'Blocked', e.dmg ? 'hurt' : 'info', hand.x, hand.y, delay); sound = e.dmg ? 'hurt' : 'ward'; delay += 200; }
    else if (e.t === 'shard') { if (hand) popup('The Dawn Shard holds', 'heal', hand.x, hand.y - 30, delay); sound = 'ward'; }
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

// Fulldeck: the journey's own screens (title, town, deck, the Lab, prizes, end). ui.ts owns the page, focus and input.
// While a journey is in the dungeon or the tower, their own screens run; this module hands them their state and takes it back.
import { monsterArt } from './art';
import { center, popup } from './anim';
import { FLOORS, SYM, Suit } from './data';
import { LAB_RINGS, LEv, canFlip, canTake, ringOf, faceUp, labGold, labWon, flip, front, take, takeScore, takes } from './labyrinth';
import {
  CANDLES, DELVE_DEPTHS, JCard, Journey, MIN_DECK, SEALS, SEASONS, SERVICES, Seal, Service, VENUES, Venue, buyService, canAfford, enter, inTower, jName, leaveDungeon, leaveLab, leaveTower,
  newJourney, priceOf, roles, seasonDone, serviceOk, takePrize, turnSeason,
} from './journey';
import { randomSeed } from './rng';
import { clearJourney, loadJourney, loadJourneyRoll, saveJourney, saveJourneyRoll } from './save';
import { play as cue, setSound, soundOn } from './sound';
import { towerBackArt } from './tower-art';
import { TOWER_ACTS } from './tower-data';
import { setTower } from './tower-ui';
import { btn, esc, render, setGame } from './ui';

let J: Journey | null = null;
let picker: Service | null = null;
let modal: 'deck' | 'rules' | null = null;

/** The Fulldeck build sets VITE_FULLDECK. In dev, add ?full to the address. */
export function fullOn(): boolean {
  try { return import.meta.env.VITE_FULLDECK === '1' || new URLSearchParams(location.search).has('full'); } catch { return false; }
}
export const journeyOn = () => !!J;
/** True when this module draws the page: the Fulldeck title, the town, the Labyrinth and the end sheets. */
export const journeyShell = () => (J ? J.place !== 'dungeon' && J.place !== 'tower' : fullOn());
export const journeyOverlay = () => !!(picker || modal);
export const journeyScreenName = () => (!J ? 'j-title' : `j-${J.place}`);
export const journeySave = () => { if (J) { if (J.place === 'won' || J.place === 'over') clearJourney(); else saveJourney(J); } };
export const journeyDebug = { get J() { return J; } };

/* ---------------- cards ---------------- */
const RANK: Record<number, string> = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
const SUIT_NAME: Record<Suit, string> = { S: 'spades', C: 'clubs', D: 'diamonds', H: 'hearts', J: 'Joker' };
const SEAL_CLASS: Record<Seal, string> = { gilt: 'gild', lit: 'marked', echo: 'echo' };
const SEAL_SHORT: Record<Seal, string> = { gilt: 'Gilded', lit: 'Lit', echo: 'Echo' };
const rank = (c: { suit: Suit; v: number }) => (c.suit === 'J' ? 'Jkr' : RANK[c.v] ?? String(c.v));
const longName = (c: JCard) => (c.suit === 'J' ? 'Joker' : `${({ 11: 'Jack', 12: 'Queen', 13: 'King', 14: 'Ace' } as Record<number, string>)[c.v] ?? c.v} of ${SUIT_NAME[c.suit]}`);
function cardTitle(c: JCard) {
  const r = roles(c);
  return `${longName(c)}${c.seal ? `, ${SEALS[c.seal].name}` : ''}. Dungeon: ${r.dungeon}. Tower: ${r.tower}.`;
}

interface FaceOpts { mini?: boolean; act?: string; arg?: string | number; disabled?: boolean; dim?: boolean; tip?: string; cls?: string; label?: string }
/** A plain playing-card face: the shared deck as it looks in town and in the Labyrinth. */
function face(c: JCard, o: FaceOpts = {}) {
  const tag = o.act ? 'button' : 'div';
  const cls = ['card', 'jc', `s-${c.suit}`, c.seal ? `has-mark m-${SEAL_CLASS[c.seal]}` : '', c.suit === 'J' ? 'is-joker' : '', o.mini ? 'mini' : '', o.dim ? 'dim' : '', o.cls ?? ''].filter(Boolean).join(' ');
  const court = c.v >= 11 && c.v <= 13;
  return `<${tag} class="${cls}" data-id="${c.id}" ${o.act ? `data-act="${o.act}" data-arg="${o.arg ?? c.id}"` : ''} ${o.disabled ? 'disabled' : ''} aria-label="${esc(o.label ?? cardTitle(c))}" title="${esc(cardTitle(c))}">
    <span class="c-rank ${c.suit === 'J' ? 'joker-rank' : ''}">${rank(c)}<i>${c.suit === 'J' ? '' : SYM[c.suit]}</i></span>
    <span class="jc-pip ${court ? 'court' : ''}" aria-hidden="true">${court ? `${rank(c)}<i>${SYM[c.suit]}</i>` : SYM[c.suit]}</span>
    ${o.tip ? `<span class="c-tip">${o.tip}</span>` : ''}
    <span class="c-badges">${c.seal ? `<span class="badge mark-${SEAL_CLASS[c.seal]}">${SEAL_SHORT[c.seal]}</span>` : ''}</span></${tag}>`;
}
const backFace = () => '<div class="card jc back mini" aria-label="A face-down card"><span class="back-eye"></span></div>';
const sorted = (cs: JCard[]) => [...cs].sort((a, b) => 'SCDHJ'.indexOf(a.suit) - 'SCDHJ'.indexOf(b.suit) || b.v - a.v);

/* ---------------- shared pieces ---------------- */
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const candles = (j: Journey) => `<span class="j-candles" role="img" aria-label="${plural(j.candles, 'candle')} left of ${CANDLES}">${Array.from({ length: CANDLES }, (_, i) => `<i class="${i < j.candles ? 'on' : ''}"></i>`).join('')}</span>`;
const soundLink = () => `<button class="link" data-act="jsound" aria-pressed="${soundOn()}">Sound ${soundOn() ? 'on' : 'off'}</button>`;

/** The line above a dungeon screen while a journey is delving. */
export function journeyStrip(): string {
  if (!J) return '';
  const g = J.dungeon;
  return `<nav class="run-route j-strip" aria-label="Journey"><span class="label">Fulldeck · ${SEASONS[J.season]}, season ${J.season + 1} of ${SEASONS.length}${g ? ` · Delve at Depth ${g.depth}, ${FLOORS[g.fi]} (${g.fi + 1} of 3)` : ''}</span>${candles(J)}</nav>`;
}
/** The buttons under a venue's own end sheet. */
export function journeyEndMenu(): string {
  if (!J) return '';
  const lost = J.place === 'dungeon' ? J.dungeon?.screen === 'dead' : J.tower?.screen === 'lost';
  const last = lost && J.candles <= 1;
  return `<div class="menu">${btn({ act: 'jhome', cls: 'primary', kind: 'door', glyph: 'stairs', title: last ? 'End the journey' : 'Return to Middeck', sub: lost ? (last ? 'Your last candle goes out' : `It costs a candle. ${J.candles - 1} left after this`) : 'The season goes on' })}</div>`;
}

const labArt = () => `<svg class="art" viewBox="0 0 100 100" aria-hidden="true">
  <path class="pi" stroke-width="2" d="M8 92 V30 A42 42 0 0 1 92 30 V92Z"/><path class="hatch" d="M12 90 V32 A38 38 0 0 1 88 32 V90Z"/>
  <path class="paper" d="M22 90 V36 A28 28 0 0 1 78 36 V90Z"/>
  <path class="line" stroke-width="3.2" d="M22 90 V36 A28 28 0 0 1 78 36 V82 H32 V40 A18 18 0 0 1 68 40 V72 H42 V44 A8 8 0 0 1 58 44 V62 H50"/>
  <path class="acc" d="M50 49 L53.6 54 L50 59 L46.4 54Z"/>
  <path class="acc-s" stroke-width="1.4" stroke-dasharray="2.4 2.6" d="M27 96 V86 M27 86 H27"/><path class="line" stroke-width="2.4" d="M4 92 H96"/></svg>`;

/* ---------------- title ---------------- */
function titleHTML() {
  const save = loadJourney(), roll = loadJourneyRoll();
  const fan: JCard[] = [{ id: 1, suit: 'S', v: 14 }, { id: 2, suit: 'H', v: 13 }, { id: 3, suit: 'J', v: 0, seal: 'echo' }, { id: 4, suit: 'D', v: 12, seal: 'gilt' }, { id: 5, suit: 'C', v: 11 }];
  return `<div class="screen title j-title">
    <div class="fan">${fan.map((c, i) => face(c, { cls: 'fan-card' }).replace('style="', 'style="').replace('<div class="card', `<div style="--k:${i - 2}" class="card`)).join('')}</div>
    <h1 class="logo"><span class="rubric">F</span>ulldeck</h1>
    <p class="tagline">One deck of cards. A dungeon, a labyrinth and a tower.</p>
    <p>You keep one deck for the whole journey. Take it down into the dungeon, walk it through the labyrinth and march it up the tower. A card you gild, temper or lose in one place is the same card in the next.</p>
    <div class="menu">
      ${save ? btn({ act: 'jcontinue', cls: 'primary', glyph: 'stairs', title: 'Continue the journey', sub: `${SEASONS[save.season]} · ${plural(save.candles, 'candle')} · seed ${esc(save.seed)}` }) : ''}
      ${btn({ act: 'jnew', cls: save ? '' : 'primary', glyph: 'stairs', title: 'New journey', sub: save ? 'This replaces the saved journey' : 'Three seasons, three venues each' })}
      ${btn({ act: 'jrules', glyph: 'book', title: 'How a journey works' })}
    </div>
    ${roll.journeys ? `<p class="muted">${plural(roll.journeys, 'journey')} so far, ${roll.wins} finished. Most outings won in one journey: ${roll.best} of 9.</p>` : ''}
    <div class="run-options">${soundLink()}</div>
    <p class="muted credit">A first playable. The dungeon is Underdeck, built on the rules of Scoundrel by Zach Gage and Kurt Bieg. The tower is Overdeck. An unofficial fan project.</p>
  </div>${modalHTML()}`;
}

/* ---------------- town ---------------- */
function venuePanel(j: Journey, v: Venue) {
  const state = j.visits[v], s = j.season;
  const act = TOWER_ACTS[Math.min(s, TOWER_ACTS.length - 1)], day = LAB_RINGS[Math.min(s, LAB_RINGS.length - 1)];
  const info = {
    dungeon: { name: 'Underdeck', kind: 'The dungeon under the square', art: monsterArt('S', 14), what: `Delve Depth ${DELVE_DEPTHS[s]}: a Hall, a Vault and a Lair.`, reads: 'Spades and clubs are its monsters. Diamonds arm you, hearts heal you.', pays: 'Pays gold, relics and marks.', go: 'Go down' },
    labyrinth: { name: 'The Labyrinth', kind: 'The gate in the hillside', art: labArt(), what: `${day.name}: spin ${day.target} Thread.`, reads: 'The whole deck is its passages. Walk them rank by rank.', pays: `Pays ${day.purse} gold and a card found in the dark.`, go: 'Walk in' },
    tower: { name: 'Overdeck', kind: 'The tower over the town', art: towerBackArt(), what: `${act.name}: three officers of the Lantern Court.`, reads: 'Your 2 to 10 climb as the company. Courts and aces stay behind.', pays: 'Pays a writ of illumination. Drills and recruits last.', go: 'Climb' },
  }[v];
  return `<article class="j-venue j-v-${v} is-${state}">
    <div class="j-venue-art" aria-hidden="true">${info.art}</div>
    <div class="j-venue-body"><span class="label">${info.kind}</span><h2>${info.name}</h2>
      <p><b>${info.what}</b> ${info.reads}</p><p class="muted">${info.pays}</p></div>
    ${state === 'open' ? btn({ act: 'jenter', arg: v, cls: 'primary', kind: 'door', glyph: v === 'labyrinth' ? 'door' : 'stairs', title: info.go })
      : `<span class="j-stamp ${state}" role="img" aria-label="${state === 'won' ? 'Won this season' : 'Lost this season'}">${state === 'won' ? 'Won' : 'Lost'}</span>`}
  </article>`;
}

function benchHTML(j: Journey) {
  const item = (s: Service) => {
    const d = SERVICES[s], price = priceOf(j, s), ok = canAfford(j, s);
    const why = j.gold < price ? `Need ${price - j.gold} more gold` : !j.deck.some(c => serviceOk(j, s, c)) ? (s === 'retire' ? `The deck is at ${MIN_DECK}` : 'No card can take it') : d.desc;
    return btn({ act: 'jservice', arg: s, kind: 'tag', cls: ok ? 'primary' : '', disabled: !ok, title: d.name, sub: s === 'lit' && j.writs > 0 && ok ? 'Paid by a writ.' : why, price });
  };
  return `<section class="j-bench" aria-label="The illuminator's bench"><div class="section-h"><h2>The illuminator’s bench</h2><span class="label">A card holds one seal. Every venue reads it its own way.</span></div>
    <div class="j-services">${(Object.keys(SERVICES) as Service[]).map(item).join('')}</div></section>`;
}

function townHTML(j: Journey) {
  const done = seasonDone(j), last = j.season >= SEASONS.length - 1;
  const left = VENUES.filter(v => j.visits[v] === 'open').length;
  const sealed = j.deck.filter(c => c.seal).length;
  const rep = j.report;
  const venueName = { dungeon: 'the dungeon', tower: 'the tower', labyrinth: 'the Labyrinth' };
  return `<div class="j-town" data-season="${j.season + 1}">
    <header class="hud j-head"><div class="hud-where"><div class="label">Season ${j.season + 1} of ${SEASONS.length} · ${SEASONS[j.season]}</div><h1 class="illum">Middeck</h1></div>
      <dl class="j-purse"><div><dt class="label">Candles</dt><dd>${candles(j)}</dd></div><div><dt class="label">Writs</dt><dd class="num">${j.writs}</dd></div>
        <div><dt class="label">Deck</dt><dd><button class="link num" data-act="jdeck" aria-label="View your deck of ${j.deck.length} cards">${j.deck.length}</button></dd></div></dl>
      <div class="hud-gold"><span class="label">Gold</span><b class="num" id="gold-num">${j.gold}</b></div></header>
    ${rep ? `<aside class="j-report ${rep.won ? 'won' : 'lost'}" aria-live="polite"><b>Back from ${venueName[rep.venue]}.</b> ${rep.lines.map(esc).join(' ')}</aside>`
      : `<p class="j-lead">${j.season === 0 && left === 3 ? 'A market town built on the lid of a dungeon, in the shadow of a tower, with a labyrinth cut into the hill behind it. Visit all three places this season, in any order. What your deck learns in one, it brings to the next.' : `${SEASONS[j.season]} in Middeck. ${left ? `${plural(left, 'place')} still to visit this season.` : 'Every place is visited.'}`}</p>`}
    <section class="j-venues" aria-label="Places to go">${VENUES.map(v => venuePanel(j, v)).join('')}</section>
    ${benchHTML(j)}
    <section class="detail j-bar"><p class="t-line">${done ? (last ? 'The last season is done. Close the book on this journey.' : `The season is done. ${SEASONS[j.season + 1]} comes next, and every place gets harder.`) : `Visit ${left === 3 ? 'all three places' : left === 2 ? 'the other two places' : 'the last place'} to turn the season. A lost outing costs a candle.`}
      ${sealed ? ` ${plural(sealed, 'sealed card')} in the deck.` : ''}</p>
      <div class="j-acts">${btn({ act: 'jseason', cls: done ? 'primary' : '', kind: 'plate', title: last ? 'Finish the journey' : 'Turn the season', sub: done ? '' : `${left} to go`, disabled: !done })}
        <span class="j-links"><button class="link" data-act="jdeck">View deck</button> <button class="link" data-act="jrules">How it works</button> ${soundLink()} <button class="link" data-act="jquit">Main menu</button></span></div></section>
  </div>${modalHTML()}`;
}

/* ---------------- dialogs ---------------- */
const dialog = (label: string, body: string, cls = '') => `<div class="modal" role="dialog" aria-modal="true" tabindex="-1" aria-label="${label}"><div class="box ${cls}">${body}</div></div>`;
const sealTable = () => `<table class="j-seals"><thead><tr><th scope="col">Seal</th><th scope="col">In the dungeon</th><th scope="col">In the Labyrinth</th><th scope="col">In the tower</th></tr></thead><tbody>
  ${(Object.keys(SEALS) as Seal[]).map(k => `<tr><th scope="row"><span class="badge mark-${SEAL_CLASS[k]}">${SEALS[k].name}</span></th><td>${SEALS[k].dungeon}</td><td>${SEALS[k].labyrinth}</td><td>${SEALS[k].tower}</td></tr>`).join('')}</tbody></table>`;

function modalHTML(): string {
  if (modal === 'rules') {
    return dialog('How a journey works', `<h2 class="illum">How a journey works</h2>
      <p>A journey is three seasons. In each season you visit the dungeon, the Labyrinth and the tower once, in any order. Then the season turns and all three get harder.</p>
      <p><b>One deck.</b> You start with 52 cards and two Jokers. Each place uses the cards it knows. The dungeon leaves the red aces in town. The tower takes only the 2 to 10 of each suit.</p>
      <p><b>What carries over.</b> A card purged in the dungeon is gone everywhere. A card drilled in the tower is higher everywhere, so a drilled spade is a bigger monster next delve. Recruits, crates and prize cards join the deck for good. A thinner deck leaves fewer torches in the Labyrinth.</p>
      <p><b>Seals.</b> A card holds one seal. The bench in Middeck sells them, and dungeon marks come home as seals.</p>${sealTable()}
      <p><b>Candles.</b> You carry ${CANDLES}. A lost outing costs one and pays nothing. When the last one goes out, the journey ends.</p>
      <p><b>The Labyrinth.</b> You stand on one card. Step onto the first card of any passage if it is one rank above or below yours. Aces sit beside Kings and 2s, and a Joker sits beside anything. Each step in a stride spins one more Thread than the last. Lighting a torch gives you a new footing and starts the count again.</p>
      <p><b>Still sealed.</b> A fourth place, the Maze, is planned and not built yet.</p>
      ${btn({ act: 'jclose', title: 'Close' })}`, 'j-rules');
  }
  if (!J) return '';
  const groups = (pick: Service | null) => (['S', 'C', 'D', 'H', 'J'] as const).map(s => {
    const cs = sorted(J!.deck.filter(c => c.suit === s));
    if (!cs.length) return '';
    return `<div class="j-suit"><span class="label">${s === 'J' ? 'Jokers' : `${SYM[s]} ${cs.length}`}</span><div class="grid">${cs.map(c => (pick ? face(c, { mini: true, act: 'jpick', disabled: !serviceOk(J!, pick, c), dim: !serviceOk(J!, pick, c) }) : face(c, { mini: true }))).join('')}</div></div>`;
  }).join('');
  if (picker) {
    const d = SERVICES[picker];
    return dialog(`${d.name} a card`, `<h2>${d.name} a card</h2><p class="muted">${d.seal ? `${SEALS[d.seal].name}. Dungeon: ${SEALS[d.seal].dungeon} Labyrinth: ${SEALS[d.seal].labyrinth} Tower: ${SEALS[d.seal].tower}` : d.desc} Hover a card to see what it is in each place.</p>
      ${groups(picker)}${btn({ act: 'jclose', title: 'Cancel' })}`, 'j-deckbox');
  }
  if (modal === 'deck') {
    const tower = J.deck.filter(inTower).length;
    return dialog('Your deck', `<h2>Your deck · ${J.deck.length} cards</h2><p class="muted">${tower} of them climb the tower. The red aces sit out the dungeon. Hover a card to see what it is in each place.</p>
      ${groups(null)}${sealTable()}${btn({ act: 'jclose', title: 'Close' })}`, 'j-deckbox');
  }
  return '';
}

/* ---------------- the Labyrinth ---------------- */
function labHTML(j: Journey) {
  const F = j.lab!, d = ringOf(F), open = takes(F);
  const pct = Math.min(100, (F.score / d.target) * 100), won = labWon(F);
  const hall = (cs: typeof F.halls[number], i: number) => {
    if (!cs.length) return `<div class="j-hall bare"><span class="j-hall-n" aria-hidden="true">${i + 1}</span><span class="j-bare">Walked</span></div>`;
    const cards = cs.map((c, k) => {
      const fromFront = cs.length - 1 - k;
      if (fromFront > 0) return faceUp(F, fromFront) ? face(c, { mini: true }) : backFace();
      const ok = canTake(F, i), s = ok ? takeScore(F, i) : null;
      return face(c, { mini: true, act: 'jtake', arg: i, disabled: !ok, cls: ok ? 'can' : 'cannot', tip: s ? `+${s.pts}${s.gold ? ` · ${s.gold}g` : ''}` : '', label: `Passage ${i + 1}: ${longName(c)}${c.seal ? `, ${SEALS[c.seal].name}` : ''}. ${s ? `Step onto it for ${s.pts} Thread.` : 'Not beside the card you stand on.'}` });
    }).join('');
    return `<div class="j-hall" style="--deep:${cs.length}"><span class="j-hall-n" aria-hidden="true">${i + 1}</span>${cards}</div>`;
  };
  const gold = labGold(F);
  const status = F.done
    ? `<b>${won ? (F.swept ? 'You reach the centre.' : 'You find the way through.') : 'The dark closes in.'}</b> ${F.score} Thread against ${d.target}. ${won ? `You carry out ${gold} gold, and something glints by the gate.` : `Not enough to find the way${gold ? `, though Gilded cards paid ${gold} gold` : ''}. It costs a candle.`}`
    : F.free ? '<b>The echo carries.</b> Step onto the first card of any passage.'
    : open.length ? `<b>${plural(open.length, 'step')} open from your ${rank(F.lead)}.</b> The next spins ${F.streak + 1}${F.streak ? `, on a stride of ${F.streak}` : ''}.`
    : `<b>No passage opens from your ${rank(F.lead)}.</b> Light a torch to find new footing.`;
  return `<div class="j-lab" data-season="${j.season + 1}">
    <header class="hud j-head"><div class="hud-where"><div class="label">The Labyrinth · ${SEASONS[j.season]}</div><h1 class="illum">${d.name}</h1></div>
      <div class="hud-glory ${won ? 'done' : ''}"><div class="row"><span class="label">Thread</span><span class="num"><b id="glory-num">${F.score}</b> / ${d.target}</span></div>
        <div class="ruler" role="img" aria-label="${F.score} of ${d.target} Thread"><i style="width:${pct}%"></i></div></div>
      <div class="hud-gold"><span class="label">Gold found</span><b class="num">${F.gold}</b></div></header>
    <p class="muted j-rule">${d.text} A step onto your own suit spins 2 more. An emptied passage spins 5.</p>
    <section class="j-halls" style="--n:${F.halls.length}" aria-label="Passages">${F.halls.map(hall).join('')}</section>
    <section class="detail j-foot" aria-live="polite">
      <div class="j-foot-cards"><div class="j-pile"><span class="label">You stand on</span>${face(F.lead, { mini: true, cls: 'lead' })}</div>
        <div class="j-pile"><span class="label">Torches</span>${F.stock.length ? `<button class="card jc back mini" data-act="jflip" ${canFlip(F) ? '' : 'disabled'} aria-label="Light a torch. ${F.stock.length} left."><span class="back-eye"></span><span class="j-count num">${F.stock.length}</span></button>` : '<div class="card jc mini j-empty"><span class="j-count">0</span></div>'}</div></div>
      <div class="j-foot-text"><p>${status}</p><p class="muted">Stride ${F.streak} · longest ${F.best} · ${F.halls.reduce((n, h) => n + h.length, 0)} cards still in the passages</p></div>
      <div class="j-acts">${F.done ? btn({ act: 'jlabdone', cls: 'primary', kind: 'door', glyph: 'door', title: won ? 'Walk out' : 'Back to Middeck', sub: 'Enter' })
        : btn({ act: 'jflip', cls: open.length ? '' : 'primary', glyph: 'flame', title: 'Light a torch', sub: `${F.stock.length} left · T`, disabled: !canFlip(F) })}
        <span class="j-links"><button class="link" data-act="jdeck">View deck</button> <button class="link" data-act="jrules">Rules</button> <button class="link" data-act="jquit">Main menu</button></span></div>
    </section>
  </div>${modalHTML()}`;
}

function prizeHTML(j: Journey) {
  const ps = j.prizes ?? [];
  return `<div class="screen j-prize"><div class="label">The Labyrinth · ${SEASONS[j.season]}</div><h1 class="illum">Found in the dark</h1>
    <p>Three cards lie by the gate. One joins your deck for good, and goes with you to the dungeon and the tower like any other.</p>
    <div class="j-prizes">${ps.map((p, i) => { const r = roles(p), s = SEALS[p.seal!]; return `<article class="j-prize-card parch">${face(p)}<div><h2>${s.name} ${jName(p)}</h2>
      <p class="muted">Dungeon: ${r.dungeon.toLowerCase()}. ${s.dungeon}</p><p class="muted">Labyrinth: ${s.labyrinth}</p><p class="muted">Tower: ${r.tower.toLowerCase()}. ${s.tower}</p></div>
      ${btn({ act: 'jprize', arg: i, cls: 'primary', title: `Take the ${jName(p)}` })}</article>`; }).join('')}</div>
    <div>${btn({ act: 'jprize', arg: 'none', kind: 'door', title: 'Take nothing', sub: 'Keep the deck as it is' })}</div></div>`;
}

function endHTML(j: Journey) {
  const win = j.place === 'won';
  const rows: [string, string][] = [
    ['Seed', esc(j.seed)],
    ['Seasons', win ? `All ${SEASONS.length}` : `Fell in ${SEASONS[j.season]}`],
    ['Outings won', `${j.won} of ${SEASONS.length * VENUES.length}`],
    ['Candles left', String(Math.max(0, j.candles))],
    ['Gold in hand', String(j.gold)],
    ['Deck', `${j.deck.length} cards, ${j.deck.filter(c => c.seal).length} sealed`],
  ];
  return `<div class="screen end ${win ? 'charter' : 'obituary'}"><article class="notice-sheet">
      <span class="sheet-stamp" aria-hidden="true">${win ? 'Home' : 'Dark'}</span>
      <p class="tagline">${win ? 'A deck well travelled' : 'The last candle is out'}</p>
      <h1 class="logo">${win ? '<span class="rubric">J</span>ourney’s end' : '<span class="rubric">B</span>enighted'}</h1>
      <p>${win ? 'Three seasons, and the same deck came through all of them.' : `${j.report ? j.report.lines.map(esc).join(' ') : ''}`}</p>
      <dl class="sheet-rows">${rows.map(r => `<div><dt>${r[0]}</dt><dd class="num">${r[1]}</dd></div>`).join('')}</dl></article>
    <div class="menu">${btn({ act: 'jnew', cls: 'primary', glyph: 'stairs', title: 'New journey' })}${btn({ act: 'jquit', kind: 'door', title: 'Main menu' })}</div></div>`;
}

export function journeyHTML(): string {
  if (!J) return titleHTML();
  if (J.place === 'labyrinth') return labHTML(J);
  if (J.place === 'prize') return prizeHTML(J);
  if (J.place === 'won' || J.place === 'over') return endHTML(J);
  return townHTML(J);
}

/* ---------------- input ---------------- */
/** Hand the venue its state, or take it back, so the right screens draw. */
function sync() {
  setGame(J?.place === 'dungeon' ? J.dungeon : null);
  setTower(J?.place === 'tower' ? J.tower : null);
}
function start(j: Journey) { J = j; picker = null; modal = null; sync(); }
function record(j: Journey) {
  const r = loadJourneyRoll();
  r.journeys++; if (j.place === 'won') r.wins++; r.best = Math.max(r.best, j.won);
  saveJourneyRoll(r);
}
function labEffects(ev: LEv[]) {
  let sound: Parameters<typeof cue>[0] = 'tick';
  for (const e of ev) {
    if (e.t === 'take') { { const el = document.querySelector<HTMLElement>('.j-foot .lead'); if (el) { const p = center(el.getBoundingClientRect()); popup(`+${e.pts}`, 'glory', p.x, p.y - 30); } } if (e.gold) sound = 'coin'; }
    else if (e.t === 'hall') sound = 'target';
    else if (e.t === 'flip') sound = 'deal';
    else if (e.t === 'done') sound = e.won ? 'win' : 'fall';
  }
  cue(sound);
}

/** Handle one action. Returns true when the action belonged to the journey, whether or not it was allowed. */
export function journeyAct(a: string, arg: string | undefined, busy: boolean): boolean {
  const mine = a.startsWith('j') && a !== 'jokers';
  if (!J) {
    if (!fullOn() || !mine) return false;
    if (modal) { if (a === 'jclose') { modal = null; render(); } return true; }
    if (a === 'jnew') { clearJourney(); start(newJourney(randomSeed())); journeySave(); cue('deal'); window.scrollTo(0, 0); }
    else if (a === 'jcontinue') { const s = loadJourney(); if (s) start(s); }
    else if (a === 'jrules') modal = 'rules';
    else if (a === 'jsound') setSound(!soundOn());
    else return true;
    render();
    return true;
  }
  // Leaving a venue's own screens.
  if (a === 'tquit') { if (!busy) quit(); return true; }
  if (!mine) return false;
  if (busy) return true;
  const was = J.place;
  let ev: LEv[] = [];
  if (picker || modal) {
    if (a === 'jclose') { picker = null; modal = null; }
    else if (a === 'jpick' && picker) { if (!buyService(J, picker, Number(arg))) return true; picker = null; cue('stamp'); }
    else return true;
  } else switch (a) {
    case 'jquit': quit(); return true;
    case 'jsound': setSound(!soundOn()); break;
    case 'jdeck': if (!journeyShell()) return true; modal = 'deck'; break;
    case 'jrules': if (!journeyShell()) return true; modal = 'rules'; break;
    case 'jnew': if (J.place !== 'won' && J.place !== 'over') return true; start(newJourney(randomSeed())); cue('deal'); break;
    case 'jenter': if (!enter(J, arg as Venue)) return true; sync(); cue('deal'); window.scrollTo(0, 0); break;
    case 'jservice': if (J.place !== 'town' || !(arg! in SERVICES) || !canAfford(J, arg as Service)) return true; picker = arg as Service; break;
    case 'jseason': if (!turnSeason(J)) return true; cue(J.place === 'won' ? 'win' : 'stamp'); window.scrollTo(0, 0); break;
    case 'jhome': if (!(J.place === 'dungeon' ? leaveDungeon(J) : J.place === 'tower' ? leaveTower(J) : false)) return true; sync(); cue(J.report?.won ? 'coin' : 'fall'); window.scrollTo(0, 0); break;
    case 'jtake': if (J.place !== 'labyrinth' || !J.lab) return true; ev = take(J.lab, Number(arg)); if (!ev.length) return true; break;
    case 'jflip': if (J.place !== 'labyrinth' || !J.lab) return true; ev = flip(J.lab); if (!ev.length) return true; break;
    case 'jlabdone': if (!leaveLab(J)) return true; cue(J.report?.won ? 'coin' : 'fall'); window.scrollTo(0, 0); break;
    case 'jprize': if (!takePrize(J, arg === 'none' ? null : Number(arg))) return true; cue('stamp'); window.scrollTo(0, 0); break;
    default: return true;
  }
  if ((J.place === 'won' || J.place === 'over') && was !== J.place) record(J);
  journeySave();
  render();
  if (ev.length) labEffects(ev);
  return true;
}
function quit() { journeySave(); J = null; picker = null; modal = null; sync(); render(); window.scrollTo(0, 0); }

/** Keyboard on the journey's own screens. */
export function journeyKey(key: string): [string, string?] | null {
  if (picker || modal) return key === 'Escape' ? ['jclose'] : null;
  if (J?.place !== 'labyrinth' || !J.lab) return null;
  const n = parseInt(key, 10);
  if (n >= 1 && n <= J.lab.halls.length && front(J.lab, n - 1)) return ['jtake', String(n - 1)];
  if (key.toLowerCase() === 't' || key === ' ') return ['jflip'];
  if (key === 'Enter' && J.lab.done) return ['jlabdone'];
  return null;
}

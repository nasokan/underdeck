// The delve screen: renders HTML into #app and turns taps into rules calls. All rules live in rules.ts.
import cardsJson from './gen/cards.json';
import artJson from './gen/art.json';
import { randomSeed } from '../rng';
import { wallSvg } from './wall';
import {
  Ally, CLASS, Delve, KIND, Monster, Suit, canJoin, canWound, fight, flip, isItem, isPerson, leave, naming, newDelve, preview, rank, settle, strength, tend, useItem,
} from './rules';

const CARDS = cardsJson as Record<string, { name: string; flavour: string }>;
const ART = artJson as { of: Record<string, string>; img: Record<string, string>; field: string[] };
const SAVE = 'underdeck-delve-v1';
const SEEN = 'underdeck-delve-rules-seen-v1';
const GLYPH: Record<Suit, string> = { S: '♠︎', C: '♣︎', D: '♦︎', H: '♥︎' };

let G: Delve;
let lead: number | null = null;
let joins: number[] = [];
let item: number | null = null;
let modal: null | 'rules' | 'carry' = null;
let nudge = '';
let abandon = false;
let lastHp = 0;

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const store = {
  get(k: string) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k: string, v: string) { try { localStorage.setItem(k, v); } catch { /* play on without saving */ } },
  del(k: string) { try { localStorage.removeItem(k); } catch { /* nothing to clear */ } },
};

const allyName = (a: Ally) => CARDS[`p-${a.suit}-${a.v}`]?.name ?? `${CLASS[a.suit]} ${rank(a.v)}`;
const monName = (m: Monster) => {
  const orig = m.risen ? G.dungeon.flat().find(o => o.id === m.id)?.v ?? m.v : m.v;
  const n = CARDS[`d-${m.suit}-${orig}`]?.name ?? KIND[m.suit];
  return m.risen ? `Risen ${n.replace(/^The /, '')}` : n;
};
// `on-field` marks a player card whose art runs colour or ink under the rank and suit.
const artClass = (key: string) => (ART.of[key] ? ` has-art art-${ART.of[key]}${ART.field.includes(ART.of[key]) ? ' on-field' : ''}` : '');

function allyCaption(a: Ally): string {
  const item = isItem(a);
  switch (a.suit) {
    case 'S': return item ? 'Item. Fights, or joins a fight' : 'Fights, or joins a fight';
    case 'C': return item ? `Item. Fights, or cuts a Bandit by ${a.v}` : 'Fights. Turns up a Bandit first';
    case 'D': return item ? `Item. Fights, or burns all Vermin for ${a.v}` : 'Fights every Vermin at once';
    case 'H': return item ? `Item. Fights, or heals you ${a.v}` : 'Fights, heals or restores';
  }
}
function monCaption(m: Monster): string {
  if (m.suit === 'S') return 'Beast';
  if (m.suit === 'C') return m.weak ? `Bandit, cut by ${m.weak}` : 'Bandit';
  if (m.suit === 'D') {
    const pack = G.cfg.packBonus * G.monsters.filter(o => o !== m && o.suit === 'D').length;
    return `Vermin${pack ? `, pack +${pack}` : ''}${m.weak ? `, burned ${m.weak}` : ''}`;
  }
  if (m.risen) return 'Undead, risen. Stays down now';
  const v = Math.floor(m.v / G.cfg.riseDivisor);
  return v >= 1 ? `Undead. Rises at ${v} unless a Cleric wins` : 'Undead';
}

function allyCard(a: Ally, extra = '', act = 'ally'): string {
  const tag = a.id === lead ? 'Leads' : joins.includes(a.id) ? `Joins +${a.v}` : a.id === item ? 'Ready' : '';
  const cls = `${a.id === lead ? ' is-lead' : ''}${joins.includes(a.id) ? ' is-join' : ''}${a.id === item ? ' is-lead' : ''}${isItem(a) ? ' is-item' : ''}`;
  return `<button class="card ally s-${a.suit}${cls}${artClass(`p-${a.suit}-${a.v}`)} ${extra}" data-act="${act}" data-id="${a.id}" aria-pressed="${tag ? 'true' : 'false'}" aria-label="${esc(`${allyName(a)}, ${CLASS[a.suit]} ${rank(a.v)}. ${allyCaption(a)}`)}">
    <span class="art"><span class="big">${GLYPH[a.suit]}</span></span>
    <span class="idx"><b>${rank(a.v)}</b><i>${GLYPH[a.suit]}</i></span>
    ${tag ? `<span class="tag">${tag}</span>` : ''}
    <span class="foot"><span class="nm">${esc(allyName(a))}</span><span class="cap">${allyCaption(a)}</span></span>
  </button>`;
}

function monCard(m: Monster, chip: string): string {
  if (m.hidden) {
    return `<button class="card mon back" data-act="mon" data-id="${m.id}" aria-label="A face-down Bandit">
      <span class="art"><span class="big">?</span></span>
      ${chip}
      <span class="foot"><span class="nm">Bandit</span><span class="cap">Face down. A Rogue can turn it up</span></span>
    </button>`;
  }
  const s = strength(G, m);
  const face = m.risen ? G.dungeon.flat().find(o => o.id === m.id)?.v ?? m.v : m.v;
  return `<button class="card mon s-${m.suit}${m.risen ? ' risen' : ''}${artClass(`d-${m.suit}-${face}`)}" data-act="mon" data-id="${m.id}" aria-label="${esc(`${monName(m)}, counts ${s}. ${monCaption(m)}`)}">
    <span class="art"><span class="big">${KIND[m.suit][0]}</span></span>
    <span class="idx"><b>${s}</b><i>${GLYPH[m.suit]}</i></span>
    ${chip}
    <span class="foot"><span class="nm">${esc(monName(m))}</span><span class="cap">${monCaption(m)}</span></span>
  </button>`;
}

/** The outcome shown on each monster while a lead is picked. */
function chips(): Map<number, string> {
  const out = new Map<number, string>();
  const a = G.allies.find(x => x.id === lead);
  if (a) {
    const canFlip = a.suit === 'C' && isPerson(a) && !G.flipped.includes(a.id);
    for (const m of G.monsters) {
      if (m.hidden && canFlip) { out.set(m.id, '<span class="chip">Tap to turn up</span>'); continue; }
      const p = preview(G, a.id, m.id, joins);
      if (!p) continue;
      // A Mage's preview covers every Vermin; show each monster its own line.
      for (const t of p.targets) {
        if (t.m !== m && out.has(t.m.id)) continue;
        const rise = t.rises ? `, rises at ${Math.floor(t.m.v / G.cfg.riseDivisor)}` : '';
        out.set(t.m.id, t.gap === null ? '<span class="chip">Unknown</span>'
          : t.gap ? `<span class="chip bad">Short by ${t.gap}${rise}</span>` : `<span class="chip good">Wins${rise}</span>`);
      }
    }
  }
  const it = G.allies.find(x => x.id === item);
  if (it?.suit === 'C') G.monsters.filter(m => m.suit === 'C').forEach(m => out.set(m.id, `<span class="chip good">Cut by ${it.v}</span>`));
  if (it?.suit === 'D') G.monsters.filter(m => m.suit === 'D').forEach(m => out.set(m.id, `<span class="chip good">Burn ${it.v}</span>`));
  return out;
}

function hint(): string {
  if (nudge) return nudge;
  if (G.pending) return `${allyName(G.pending.lead)} fell ${G.pending.gap} short. Choose who pays.`;
  const a = G.allies.find(x => x.id === lead), it = G.allies.find(x => x.id === item);
  if (it) {
    if (it.suit === 'H') return `${allyName(it)} heals you for up to ${it.v}.`;
    if (it.suit === 'D') return G.monsters.some(m => m.suit === 'D') ? `${allyName(it)} burns every Vermin for ${it.v}.` : 'There are no Vermin here to burn.';
    return G.monsters.some(m => m.suit === 'C') ? `Tap a Bandit to turn it up and cut it by ${it.v}.` : 'There are no Bandits here.';
  }
  if (a) {
    const power = a.v + joins.reduce((n, id) => n + (G.allies.find(x => x.id === id)?.v ?? 0), 0);
    const more = G.allies.some(x => x !== a && canJoin(x) && !joins.includes(x.id)) ? ' Tap a Fighter card to add it.' : '';
    const other = isItem(a) ? (a.suit === 'S' ? '' : ' Or use its trick below.') : a.suit === 'H' ? ' Or heal in place of fighting.' : '';
    const blow = isItem(a) ? ' An item cannot take the blow.' : '';
    return `${allyName(a)} fights with ${power}. Tap a monster.${more}${other}${blow}`;
  }
  if (joins.length) return 'Now tap the card that leads the fight.';
  if (!G.monsters.length) return G.room >= G.cfg.rooms ? 'The last room is clear. Finish the delve.' : 'The room is clear. Move on when you are ready.';
  if (!G.allies.length) return 'No cards left. Leaving is the only way on.';
  return 'Tap one of your cards to begin.';
}

function actions(): string {
  if (G.pending) {
    const p = G.pending;
    return `<div class="trade">
      <button class="btn hurt" data-act="settle" data-take="damage"><b>Take ${p.gap} damage</b><span>${p.gap >= G.hp ? 'This would kill you' : `You go to ${G.hp - p.gap} health. ${esc(allyName(p.lead))} is spent as usual`}</span></button>
      <button class="btn" data-act="settle" data-take="wound"><b>${esc(allyName(p.lead))} takes the blow</b><span>Wounded. Out for the rest of the delve</span></button>
    </div>`;
  }
  const out: string[] = [];
  const a = G.allies.find(x => x.id === lead), it = G.allies.find(x => x.id === item);
  if (a && isItem(a)) {
    if (a.suit === 'H') {
      const n = Math.min(a.v, G.cfg.health - G.hp);
      out.push(`<button class="btn" data-act="trick" ${n ? '' : 'disabled'}><b>Heal ${n}</b><span>${n ? `You go to ${G.hp + n} health` : 'You are at full health'}</span></button>`);
    }
    if (a.suit === 'D' && G.monsters.some(m => m.suit === 'D')) out.push(`<button class="btn" data-act="trick"><b>Burn every Vermin for ${a.v}</b><span>They stay, but weaker</span></button>`);
    if (a.suit === 'C' && G.monsters.some(m => m.suit === 'C')) out.push(`<button class="btn" data-act="aim"><b>Cut a Bandit by ${a.v}</b><span>Turns it up too. Then tap the Bandit</span></button>`);
  } else if (a?.suit === 'H') {
    const n = Math.min(a.v, G.cfg.health - G.hp);
    out.push(`<button class="btn" data-act="tend" data-what="heal" ${n ? '' : 'disabled'}><b>Heal ${n}</b><span>${n ? `You go to ${G.hp + n} health` : 'You are at full health'}</span></button>`);
    if (G.wounded.length) {
      const w = G.wounded.reduce((b, x) => (x.v > b.v ? x : b));
      out.push(`<button class="btn" data-act="tend" data-what="restore"><b>Restore ${esc(allyName(w))}</b><span>Back with your spent cards</span></button>`);
    }
  }
  if (it?.suit === 'H') {
    const n = Math.min(it.v, G.cfg.health - G.hp);
    out.push(`<button class="btn" data-act="item" ${n ? '' : 'disabled'}><b>Heal ${n}</b><span>${n ? `You go to ${G.hp + n} health` : 'You are at full health'}</span></button>`);
  }
  if (it?.suit === 'D' && G.monsters.some(m => m.suit === 'D')) out.push(`<button class="btn" data-act="item"><b>Burn every Vermin for ${it.v}</b><span>The item is spent</span></button>`);
  const known = G.monsters.filter(m => !m.hidden).reduce((n, m) => n + strength(G, m), 0);
  const hidden = G.monsters.filter(m => m.hidden).length;
  const last = G.room >= G.cfg.rooms;
  const cost = !G.monsters.length ? (last ? 'You made it out' : 'One unused card comes with you')
    : `Monsters left hit you for ${known}${hidden ? ` plus ${hidden > 1 ? `${hidden} hidden Bandits` : 'a hidden Bandit'}` : ''}${known >= G.hp ? '. This would kill you' : ''}`;
  out.push(`<button class="btn door${G.monsters.length ? ' hurt' : ' go'}" data-act="leave"><b>${last ? 'Finish the delve' : 'Next room'}</b><span>${cost}</span></button>`);
  return `<div class="acts">${out.join('')}</div>`;
}

function rules(): string {
  return `<div class="veil" data-act="close"><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="rules-h">
    <h2 id="rules-h">How a delve plays</h2>
    <ol>
      <li>Each room turns up three monsters and four of your cards. Deal with the monsters, then move on. Survive ${G.cfg.rooms} rooms on ${G.cfg.health} health.</li>
      <li>Tap one of your cards, then tap a monster. If your card's number meets the monster's, the monster is beaten.</li>
      <li>If they fall short, you choose: take the gap as damage, or the ally takes the blow and is wounded for the rest of the delve.</li>
      <li>A monster still standing when you leave hits you for its full number.</li>
      <li>One unused card comes with you. Spent cards return when your deck runs out. Wounded cards do not.</li>
    </ol>
    <h3>Your four classes</h3>
    <ul class="classes">
      <li class="s-S"><i>${GLYPH.S}</i><b>Fighter</b> joins another ally's fight and adds their number.</li>
      <li class="s-C"><i>${GLYPH.C}</i><b>Rogue</b> turns a face-down Bandit up before you commit, and still fights.</li>
      <li class="s-D"><i>${GLYPH.D}</i><b>Mage</b> fights every Vermin in the room at once.</li>
      <li class="s-H"><i>${GLYPH.H}</i><b>Cleric</b> can heal you or restore a wounded ally in place of fighting. Undead a Cleric beats stay down.</li>
    </ul>
    <p>Items (2 to 5 and the Ace) fight with their number too, or do a small version of their class's trick, written on the card. An item cannot take the blow: if it falls short, you take the gap.</p>
    <h3>The four monsters</h3>
    <ul class="classes mons">
      <li><i>${GLYPH.S}</i><b>Beasts</b> are plain big numbers.</li>
      <li><i>${GLYPH.C}</i><b>Bandits</b> enter face down.</li>
      <li><i>${GLYPH.D}</i><b>Vermin</b> count one more for each other Vermin in the room.</li>
      <li><i>${GLYPH.H}</i><b>Undead</b> rise once at half their number.</li>
    </ul>
    <button class="btn go" data-act="begin"><b>${store.get(SEEN) ? 'Back to the room' : 'Enter the dungeon'}</b></button>
  </div></div>`;
}

function carrySheet(): string {
  return `<div class="veil" data-act="close"><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="carry-h">
    <h2 id="carry-h">Who comes with you?</h2>
    <p>One unused card carries into the next room. The others join your spent cards.</p>
    <div class="row allies pick">${G.allies.map(a => allyCard(a, '', 'carry')).join('')}</div>
    <button class="btn" data-act="close"><b>Stay in this room</b></button>
  </div></div>`;
}

function endSheet(): string {
  const won = G.over === 'won';
  const s = G.stats;
  return `<div class="end ${won ? 'won' : 'dead'}">
    <h2>${won ? 'You made it out' : 'The dungeon keeps you'}</h2>
    <p class="lede">${won ? `${G.cfg.rooms} rooms behind you, ${G.hp} health left.` : esc(G.cause)}</p>
    <dl>
      <div><dt>Rooms cleared</dt><dd>${won ? G.cfg.rooms : G.room - 1} of ${G.cfg.rooms}</dd></div>
      <div><dt>Clean wins</dt><dd>${s.clean}</dd></div>
      <div><dt>Allies wounded</dt><dd>${s.wounds}</dd></div>
      <div><dt>Health healed</dt><dd>${s.healed}</dd></div>
      <div><dt>Gold</dt><dd>${G.gold}</dd></div>
      <div><dt>Seed</dt><dd>${esc(G.seed)}</dd></div>
    </dl>
    <div class="acts"><button class="btn go" data-act="new"><b>New delve</b></button><button class="btn" data-act="retry"><b>Same dungeon again</b></button></div>
  </div>`;
}

function render() {
  const app = document.getElementById('app')!;
  const was = lastHp;
  lastHp = G.hp;
  const arches = Array.from({ length: G.cfg.rooms }, (_, i) => `<i class="${i + 1 < G.room || G.over === 'won' ? 'done' : i + 1 === G.room ? 'now' : ''}"></i>`).join('');
  // Health is a row of mail rings. Rings lost on this turn break with a flash.
  const rings = Array.from({ length: G.cfg.health }, (_, i) => `<i class="${i < G.hp ? '' : i < was ? 'lost now' : 'lost'}"></i>`).join('');
  const wounded = G.wounded.length ? `<span class="warn" title="${esc(G.wounded.map(allyName).join(', '))}"><b>${G.wounded.length}</b> wounded</span>` : '<span><b>0</b> wounded</span>';
  const head = `<header class="mast">
    <h1>The Delve</h1>
    <div class="where"><span class="arches" aria-hidden="true">${arches}</span><span>Room ${Math.min(G.room, G.cfg.rooms)} of ${G.cfg.rooms}</span></div>
    <div class="tools"><button class="link" data-act="rules">Rules</button><button class="link" data-act="abandon">${abandon ? 'Tap again to restart' : 'New delve'}</button></div>
  </header>
  <div class="life${G.hp < was ? ' hit' : ''}">
    <div class="hp" role="img" aria-label="Health ${G.hp} of ${G.cfg.health}"><b>${G.hp}</b><span class="mail">${rings}</span></div>
    <div class="ledger"><span><b>${G.deck.length}</b> in deck</span><span><b>${G.discard.length}</b> spent</span>${wounded}<span><b>${G.gold}</b> gold</span></div>
  </div>`;
  let body: string;
  if (G.over) body = endSheet();
  else {
    const c = chips();
    const last = G.log[G.log.length - 1];
    const empty = Array.from({ length: Math.max(0, G.cfg.monstersPerRoom - G.monsters.length) }, () => '<div class="slot" aria-hidden="true"><span>Beaten</span></div>').join('');
    body = `<section class="dungeon" aria-label="Monsters in this room">
      <div class="row mons">${G.monsters.map(m => monCard(m, c.get(m.id) ?? '')).join('')}${empty}</div>
    </section>
    <section class="party" aria-label="Your cards">
      <div class="rubric${nudge ? ' nudge' : ''}" aria-live="polite"><p class="do">${hint()}</p>${last && !G.pending ? `<p class="was">${esc(last)}</p>` : ''}</div>
      <div class="row allies">${G.allies.map(a => allyCard(a)).join('') || '<p class="clear">No cards left in this room.</p>'}</div>
      ${actions()}
    </section>`;
  }
  app.innerHTML = `<div class="delve${G.over ? ' is-over' : ''}">${head}${body}</div>${modal === 'rules' ? rules() : modal === 'carry' ? carrySheet() : ''}`;
  if (modal) (app.querySelector('.sheet .btn') as HTMLElement | null)?.focus();
  nudge = '';
}

const clearSel = () => { lead = null; joins = []; item = null; };
const save = () => store.set(SAVE, JSON.stringify(G));
function start(seed: string) { G = newDelve(seed); clearSel(); abandon = false; lastHp = G.hp; save(); }

function tapAlly(id: number) {
  const a = G.allies.find(x => x.id === id);
  if (!a || G.pending) return;
  if (id === lead || id === item) return clearSel();
  if (joins.includes(id)) { joins = joins.filter(j => j !== id); return; }
  item = null;
  if (a.suit === 'S' && lead !== null) { joins.push(id); return; }
  lead = id;
}

function tapMon(id: number) {
  const m = G.monsters.find(x => x.id === id);
  if (!m || G.pending) return;
  const it = G.allies.find(x => x.id === item), a = G.allies.find(x => x.id === lead);
  if (it) {
    if ((it.suit === 'C' && m.suit === 'C') || (it.suit === 'D' && m.suit === 'D')) { useItem(G, it.id, m.id); clearSel(); } else nudge = it.suit === 'C' ? 'That item only works on a Bandit.' : it.suit === 'D' ? 'That item only works on Vermin.' : 'Use the Heal button for that item.';
    return;
  }
  if (!a) { nudge = joins.length ? 'Tap the card that leads the fight first.' : 'Tap one of your cards first, then a monster.'; return; }
  if (m.hidden && a.suit === 'C' && isPerson(a) && flip(G, a.id, m.id)) return; // the Rogue stays picked and can still fight
  fight(G, a.id, m.id, joins);
  if (G.pending && !canWound(G)) settle(G, 'damage'); // an item cannot take the blow, so there is no choice to offer
  clearSel();
}

function onClick(e: Event) {
  const t = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
  if (!t) return;
  const act = t.dataset.act!, id = Number(t.dataset.id);
  if (act === 'close') { if (e.target !== t) return; modal = null; }
  else if (act === 'begin') { store.set(SEEN, '1'); modal = null; }
  else if (act === 'rules') modal = 'rules';
  else if (act === 'abandon') { if (abandon) start(randomSeed()); else abandon = true; render(); return; }
  else if (act === 'new') start(randomSeed());
  else if (act === 'retry') start(G.seed);
  else if (act === 'ally') tapAlly(id);
  else if (act === 'mon') tapMon(id);
  else if (act === 'settle') settle(G, t.dataset.take as 'damage' | 'wound');
  else if (act === 'tend') { if (lead !== null) tend(G, lead, t.dataset.what as 'heal' | 'restore'); clearSel(); }
  else if (act === 'item') { if (item !== null) useItem(G, item); clearSel(); }
  else if (act === 'trick') { if (lead !== null) useItem(G, lead); clearSel(); }
  else if (act === 'aim') { const id2 = lead; clearSel(); item = id2; }
  else if (act === 'leave') {
    if (G.allies.length > 1 && G.room < G.cfg.rooms) modal = 'carry';
    else { leave(G, G.allies[0]?.id ?? null); clearSel(); }
  } else if (act === 'carry') { leave(G, id); clearSel(); modal = null; }
  abandon = false;
  save();
  render();
}

export function boot() {
  document.body.insertAdjacentHTML('afterbegin', wallSvg());
  naming.ally = allyName;
  naming.mon = m => { const n = monName(m); return n.startsWith('The ') ? n : `the ${n}`; };
  // Ink filters: borders drawn through these wobble like a pressed line, with three seeds so neighbours differ.
  document.body.insertAdjacentHTML('afterbegin', `<svg width="0" height="0" aria-hidden="true" style="position:absolute">${[3, 11, 27].map((seed, i) =>
    `<filter id="ink${i}" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="0.035 0.05" numOctaves="2" seed="${seed}" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="3.2" xChannelSelector="R" yChannelSelector="G"/></filter>`).join('')}</svg>`);
  const css = Object.entries(ART.img).map(([k, d]) => `.art-${k} .art{background-image:url(${d})}`).join('\n');
  document.head.appendChild(Object.assign(document.createElement('style'), { textContent: css }));
  try {
    const raw = store.get(SAVE);
    const g = raw ? (JSON.parse(raw) as Delve) : null;
    if (g && g.cfg && Array.isArray(g.dungeon) && g.stats) { G = g; lastHp = G.hp; } else start(randomSeed());
  } catch { start(randomSeed()); }
  if (!store.get(SEEN)) modal = 'rules';
  const app = document.getElementById('app')!;
  app.addEventListener('click', onClick);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && modal) { modal = null; render(); } });
  if (import.meta.env.DEV) (window as unknown as { __delve: unknown }).__delve = { get G() { return G; }, render };
  render();
}

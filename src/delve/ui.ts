// The delve screen: renders HTML into #app and turns taps into rules calls. All rules live in rules.ts.
import cardsJson from './gen/cards.json';
import artJson from './gen/art.json';
import { randomSeed } from '../rng';
import { wallSvg } from './wall';
import {
  Ally, CLASS, Delve, HAZARDS, KIND, Monster, NO_TRAINING, OMENS, Suit, TRAINING, TrainKey, Training, answer, canHeal, canJoin, canWound, carryRoom, fight, flip, hazardCost, healFor, isItem, isPerson,
  leave, naming, newDelve, omenAt, powerOf, preview, rank, settle, shielded, strength, tend, useItem, worthOf,
} from './rules';

const CARDS = cardsJson as Record<string, { name: string; flavour: string }>;
const ART = artJson as { of: Record<string, string>; img: Record<string, string>; field: string[] };
const SAVE = 'underdeck-delve-v2';
const META = 'underdeck-delve-meta-v1';
const SEEN = 'underdeck-delve-rules-seen-v1';
const GLYPH: Record<Suit, string> = { S: '♠︎', C: '♣︎', D: '♦︎', H: '♥︎' };

let G: Delve;
let lead: number | null = null;
let joins: number[] = [];
let item: number | null = null;
let modal: null | 'rules' | 'carry' | 'train' = null;
/** What is kept between delves: banked gold and training bought with it. */
let meta: { gold: number; training: Training } = { gold: 0, training: { ...NO_TRAINING } };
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
    case 'C': return item ? `Item. Fights, or cuts a Bandit by ${worthOf(G, a)}` : 'Fights. Turns up a hidden card first';
    case 'D': return item ? `Item. Fights, or burns all Vermin for ${worthOf(G, a)}` : 'Fights every Vermin at once';
    case 'H': return item ? `Item. Fights, or heals you ${worthOf(G, a)}` : 'Fights, heals or restores';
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
  const tag = a.id === lead ? 'Leads' : joins.includes(a.id) ? `Joins +${powerOf(G, a)}` : a.id === item ? 'Ready' : '';
  const cls = `${a.id === lead ? ' is-lead' : ''}${joins.includes(a.id) ? ' is-join' : ''}${a.id === item ? ' is-lead' : ''}${isItem(a) ? ' is-item' : ''}`;
  return `<button class="card ally s-${a.suit}${cls}${artClass(`p-${a.suit}-${a.v}`)} ${extra}" data-act="${act}" data-id="${a.id}" aria-pressed="${tag ? 'true' : 'false'}" aria-label="${esc(`${allyName(a)}, ${CLASS[a.suit]} ${rank(a.v)}. ${allyCaption(a)}`)}">
    <span class="art"><span class="big">${GLYPH[a.suit]}</span></span>
    <span class="idx"><b>${rank(a.v)}</b><i>${GLYPH[a.suit]}</i></span>
    ${G && !G.over && powerOf(G, a) !== a.v && act === 'ally' ? `<span class="mod ${powerOf(G, a) > a.v ? 'up' : 'down'}">fights as ${powerOf(G, a)}</span>` : ''}
    ${tag ? `<span class="tag">${tag}</span>` : ''}
    <span class="foot"><span class="nm">${esc(allyName(a))}</span><span class="cap">${allyCaption(a)}</span></span>
  </button>`;
}

function monCard(m: Monster, chip: string): string {
  if (shielded(G, m) && m.hidden) chip = '<span class="chip">Behind the Barricade</span>';
  if (m.hidden) {
    return `<button class="card mon back${m.fog ? ' fog' : ''}${shielded(G, m) ? ' walled' : ''}" data-act="mon" data-id="${m.id}" aria-label="${m.fog ? 'A monster hidden in the fog' : 'A face-down Bandit'}">
      <span class="art"><span class="big">?</span></span>
      ${chip}
      <span class="foot"><span class="nm">${m.fog ? 'In the fog' : 'Bandit'}</span><span class="cap">Face down. A Rogue can turn it up</span></span>
    </button>`;
  }
  const s = strength(G, m);
  const face = m.risen ? G.dungeon.flat().find(o => o.id === m.id)?.v ?? m.v : m.v;
  if (shielded(G, m) && !chip) chip = '<span class="chip">Behind the Barricade</span>';
  return `<button class="card mon s-${m.suit}${m.risen ? ' risen' : ''}${shielded(G, m) ? ' walled' : ''}${artClass(`d-${m.suit}-${face}`)}" data-act="mon" data-id="${m.id}" aria-label="${esc(`${monName(m)}, counts ${s}. ${monCaption(m)}`)}">
    <span class="art"><span class="big">${KIND[m.suit][0]}</span></span>
    <span class="idx"><b>${s}</b><i>${GLYPH[m.suit]}</i></span>
    ${chip}
    <span class="foot"><span class="nm">${esc(monName(m))}</span><span class="cap">${monCaption(m)}</span></span>
  </button>`;
}

/** A hazard is not a monster, so it does not look like one: an arched plaque with its rule on it, stamped once answered. */
function hazardCard(): string {
  const h = G.hazard;
  if (!h) return '';
  const d = HAZARDS[h.kind], picked = G.allies.find(x => x.id === lead || x.id === item || joins.includes(x.id));
  const chip = h.done ? `<span class="chip stamp">${d.stamp}</span>`
    : picked ? (picked.suit === h.kind ? `<span class="chip good">${d.verb} it</span>` : `<span class="chip">Needs a ${CLASS[h.kind]} card</span>`) : '';
  return `<button class="card hazard s-${h.kind}${h.done ? ' done' : ''}${artClass(`h-${h.kind}`)}" data-act="hazard" aria-label="${esc(`${d.name}. ${d.sits} Leaving it costs ${hazardCost(G)} health. Any ${CLASS[h.kind]} card answers it.`)}">
    <span class="art"><span class="big">${d.name[0]}</span></span>
    ${chip}
    <span class="foot"><span class="nm">${d.name}</span><span class="cap">${h.done ? `${d.stamp}. It does nothing now` : `${d.sits} Leave it: lose ${hazardCost(G)}. Any ${GLYPH[h.kind]} ${CLASS[h.kind]} card ends it`}</span></span>
  </button>`;
}

/** The outcome shown on each monster while a lead is picked. */
function chips(): Map<number, string> {
  const out = new Map<number, string>();
  const a = G.allies.find(x => x.id === lead);
  if (a) {
    const canFlip = a.suit === 'C' && isPerson(a) && !G.flipped.includes(a.id);
    for (const m of G.monsters) {
      if (shielded(G, m)) continue;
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
  if (it?.suit === 'C') G.monsters.filter(m => m.suit === 'C' || m.hidden).forEach(m => out.set(m.id, `<span class="chip good">Cut by ${worthOf(G, it)}</span>`));
  return out;
}

function hint(): string {
  if (nudge) return nudge;
  if (G.pending) return `${allyName(G.pending.lead)} fell ${G.pending.gap} short. Choose who pays.`;
  const a = G.allies.find(x => x.id === lead), it = G.allies.find(x => x.id === item);
  const hz = G.hazard && !G.hazard.done ? G.hazard : null;
  if (it) return G.monsters.some(m => m.suit === 'C' || m.hidden) ? `Tap a Bandit or a face-down card to turn it up and cut it by ${worthOf(G, it)}.` : 'There is nothing here to cut.';
  if (a) {
    const power = powerOf(G, a) + joins.reduce((n, id) => { const j = G.allies.find(x => x.id === id); return n + (j ? powerOf(G, j) : 0); }, 0);
    const more = G.allies.some(x => x !== a && canJoin(x) && !joins.includes(x.id)) ? ' Tap a Fighter card to add it.' : '';
    const other = isItem(a) ? (a.suit === 'S' ? '' : ' Or use its trick below.') : a.suit === 'H' ? ' Or heal in place of fighting.' : '';
    const blow = isItem(a) ? ' An item cannot take the blow.' : '';
    const key = hz && a.suit === hz.kind ? ` Or tap the ${HAZARDS[hz.kind].name} to ${HAZARDS[hz.kind].verb.toLowerCase()} it.` : '';
    return `${allyName(a)} fights with ${power}. Tap a monster.${more}${other}${key}${blow}`;
  }
  if (joins.length) return 'Now tap the card that leads the fight.';
  if (!G.monsters.length && !hz) return G.room >= G.cfg.rooms ? 'The last room is clear. Finish the delve.' : 'The room is clear. Move on when you are ready.';
  if (!G.allies.length) return 'No cards left. Leaving is the only way on.';
  if (hz && G.allies.some(x => x.suit === hz.kind)) return `Tap one of your cards to begin. A ${CLASS[hz.kind]} card can ${HAZARDS[hz.kind].verb.toLowerCase()} the ${HAZARDS[hz.kind].name}.`;
  return 'Tap one of your cards to begin.';
}

function healButton(a: Ally, act: string, extra = ''): string {
  const n = healFor(G, a);
  const why = !canHeal(G) ? 'The Affliction stops all healing' : G.hp >= G.maxHp ? 'You are at full health' : n ? `You go to ${G.hp + n} health` : 'Nothing to heal';
  return `<button class="btn" data-act="${act}" ${extra} ${n ? '' : 'disabled'}><b>Heal ${n}</b><span>${why}</span></button>`;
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
  const a = G.allies.find(x => x.id === lead);
  if (a && isItem(a)) {
    if (a.suit === 'H') out.push(healButton(a, 'trick'));
    if (a.suit === 'D' && G.monsters.some(m => m.suit === 'D' && !(m.hidden && m.fog))) out.push(`<button class="btn" data-act="trick"><b>Burn every Vermin for ${worthOf(G, a)}</b><span>They stay, but weaker</span></button>`);
    if (a.suit === 'C' && G.monsters.some(m => m.suit === 'C' || m.hidden)) out.push(`<button class="btn" data-act="aim"><b>Cut a Bandit by ${worthOf(G, a)}</b><span>Turns it up too. Then tap the card</span></button>`);
  } else if (a?.suit === 'H') {
    out.push(healButton(a, 'tend', 'data-what="heal"'));
    if (G.wounded.length) {
      const w = G.wounded.reduce((b, x) => (x.v > b.v ? x : b));
      out.push(`<button class="btn" data-act="tend" data-what="restore"><b>Restore ${esc(allyName(w))}</b><span>Back with your spent cards</span></button>`);
    }
  }
  const known = G.monsters.filter(m => !m.hidden).reduce((n, m) => n + strength(G, m), 0) + hazardCost(G);
  const hidden = G.monsters.filter(m => m.hidden).length;
  const last = G.room >= G.cfg.rooms;
  const danger = G.monsters.length > 0 || hazardCost(G) > 0;
  const parts = [G.monsters.length ? 'monsters' : '', hazardCost(G) ? `the ${HAZARDS[G.hazard!.kind].name}` : ''].filter(Boolean).join(' and ');
  const cost = !danger ? (last ? 'You made it out' : carryRoom(G) ? 'One unused card comes with you' : 'The Toll Gate lets no card come with you')
    : `Leaving ${parts} costs you ${known}${hidden ? ` plus ${hidden > 1 ? `${hidden} hidden cards` : 'a hidden card'}` : ''}${known >= G.hp ? '. This would kill you' : ''}`;
  if (danger && G.slips > 0) out.push(`<button class="btn" data-act="slip"><b>Slip away</b><span>Leave and take no hits. ${G.slips} left this delve</span></button>`);
  out.push(`<button class="btn door${danger ? ' hurt' : ' go'}" data-act="leave"><b>${last ? 'Finish the delve' : 'Next room'}</b><span>${cost}</span></button>`);
  return `<div class="acts">${out.join('')}</div>`;
}

function omenLine(): string {
  const now = omenAt(G), next = G.omens.find(o => o.from > G.room);
  const bits: string[] = [];
  if (now) bits.push(`<b>${OMENS[now.key].name}</b> ${OMENS[now.key].desc}`);
  if (next) bits.push(`<span class="next">From room ${next.from}: <b>${OMENS[next.key].name}</b>${now ? '' : ` ${OMENS[next.key].desc}`}</span>`);
  return bits.length ? `<p class="omen${now ? ' on' : ''}"><i>Omen</i>${bits.join(' ')}</p>` : '';
}

function trainSheet(): string {
  const rows = (Object.keys(TRAINING) as TrainKey[]).map(k => {
    const d = TRAINING[k], lv = meta.training[k], price = d.cost[lv];
    const pips = Array.from({ length: d.max }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('');
    const buy = lv >= d.max ? '<span class="maxed">Full</span>' : `<button class="btn small" data-act="buy" data-key="${k}" ${meta.gold >= price ? '' : 'disabled'}><b>${price} gold</b></button>`;
    return `<li><div><b>${d.name}</b><span class="lv">${pips}</span><p>${d.desc}</p></div>${buy}</li>`;
  }).join('');
  return `<div class="veil" data-act="close"><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="train-h">
    <h2 id="train-h">Training</h2>
    <p>Gold from every delve is banked, win or lose. Training is kept for good and starts with your next delve. You have <b class="num">${meta.gold}</b> gold.</p>
    <ul class="train">${rows}</ul>
    <button class="btn go" data-act="close-x"><b>Done</b></button>
    <button class="link dark" data-act="wipe">${abandon ? 'Tap again to clear all training and gold' : 'Clear all training and gold'}</button>
  </div></div>`;
}

function rules(): string {
  return `<div class="veil" data-act="close"><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="rules-h">
    <h2 id="rules-h">How a delve plays</h2>
    <ol>
      <li>Each room turns up three monsters and four of your cards. Deal with the monsters, then move on. Survive ${G.cfg.rooms} rooms on ${G.maxHp} health.</li>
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
    <h3>Hazards, omens and training</h3>
    <p>Some rooms hold a hazard in place of a monster: a Trap, Curse, Affliction or Barricade. It is not fought. It changes the room while it sits there, and costs you health if you leave it. Any card of its class ends it, whatever its number.</p>
    <p>An omen is one rule change over a few rooms. It is shown above the room before it starts.</p>
    <p>Gold is banked after every delve and buys training that you keep.</p>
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
    <p class="bank">${G.gold} gold banked. You have <b class="num">${meta.gold}</b> to spend on training.</p>
    <div class="acts"><button class="btn go" data-act="new"><b>New delve</b></button><button class="btn" data-act="train"><b>Training</b></button><button class="btn" data-act="retry"><b>Same dungeon again</b></button></div>
  </div>`;
}

function render() {
  const app = document.getElementById('app')!;
  const was = lastHp;
  lastHp = G.hp;
  const arches = Array.from({ length: G.cfg.rooms }, (_, i) => `<i class="${i + 1 < G.room || G.over === 'won' ? 'done' : i + 1 === G.room ? 'now' : ''}"></i>`).join('');
  // Health is a row of mail rings. Rings lost on this turn break with a flash.
  const rings = Array.from({ length: G.maxHp }, (_, i) => `<i class="${i < G.hp ? '' : i < was ? 'lost now' : 'lost'}"></i>`).join('');
  const wounded = G.wounded.length ? `<span class="warn" title="${esc(G.wounded.map(allyName).join(', '))}"><b>${G.wounded.length}</b> wounded</span>` : '<span><b>0</b> wounded</span>';
  const head = `<header class="mast">
    <h1>The Delve</h1>
    <div class="where"><span class="arches" aria-hidden="true">${arches}</span><span>Room ${Math.min(G.room, G.cfg.rooms)} of ${G.cfg.rooms}</span></div>
    <div class="tools"><button class="link" data-act="train">Training</button><button class="link" data-act="rules">Rules</button><button class="link" data-act="abandon">${abandon ? 'Tap again to restart' : 'New delve'}</button></div>
  </header>
  <div class="life${G.hp < was ? ' hit' : ''}">
    <div class="hp" role="img" aria-label="Health ${G.hp} of ${G.maxHp}"><b>${G.hp}</b><span class="mail">${rings}</span></div>
    <div class="ledger"><span><b>${G.deck.length}</b> in deck</span><span><b>${G.discard.length}</b> spent</span>${wounded}<span><b>${G.gold}</b> gold</span></div>
  </div>${G.over ? '' : omenLine()}`;
  let body: string;
  if (G.over) body = endSheet();
  else {
    const c = chips();
    const last = G.log[G.log.length - 1];
    const empty = Array.from({ length: Math.max(0, G.cfg.monstersPerRoom - G.monsters.length - (G.hazard ? 1 : 0)) }, () => '<div class="slot" aria-hidden="true"><span>Beaten</span></div>').join('');
    body = `<section class="dungeon" aria-label="Monsters in this room">
      <div class="row mons">${G.monsters.map(m => monCard(m, c.get(m.id) ?? '')).join('')}${empty}${hazardCard()}</div>
    </section>
    <section class="party" aria-label="Your cards">
      <div class="rubric${nudge ? ' nudge' : ''}" aria-live="polite"><p class="do">${hint()}</p>${last && !G.pending ? `<p class="was">${esc(last)}</p>` : ''}</div>
      <div class="row allies">${G.allies.map(a => allyCard(a)).join('') || '<p class="clear">No cards left in this room.</p>'}</div>
      ${actions()}
    </section>`;
  }
  app.innerHTML = `<div class="delve${G.over ? ' is-over' : ''}">${head}${body}</div>${modal === 'rules' ? rules() : modal === 'carry' ? carrySheet() : modal === 'train' ? trainSheet() : ''}`;
  if (modal) (app.querySelector('.sheet .btn') as HTMLElement | null)?.focus();
  nudge = '';
}

const clearSel = () => { lead = null; joins = []; item = null; };
const save = () => store.set(SAVE, JSON.stringify(G));
const saveMeta = () => store.set(META, JSON.stringify(meta));
function start(seed: string) { G = newDelve(seed, {}, meta.training); clearSel(); abandon = false; lastHp = G.hp; save(); }
/** Gold is banked once, when a delve ends either way. */
function bank() {
  const g = G as Delve & { banked?: boolean };
  if (!G.over || g.banked) return;
  g.banked = true; meta.gold += G.gold; saveMeta();
}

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
    if (it.suit === 'C' && (m.suit === 'C' || m.hidden)) { useItem(G, it.id, m.id); clearSel(); } else nudge = 'That only works on a Bandit or a face-down card.';
    return;
  }
  if (shielded(G, m)) { nudge = `The Barricade is in the way. Any Fighter card breaks it.`; return; }
  if (!a) { nudge = joins.length ? 'Tap the card that leads the fight first.' : 'Tap one of your cards first, then a monster.'; return; }
  if (m.hidden && a.suit === 'C' && isPerson(a) && flip(G, a.id, m.id)) return; // the Rogue stays picked and can still fight
  fight(G, a.id, m.id, joins);
  if (G.pending && !canWound(G)) settle(G, 'damage'); // an item cannot take the blow, so there is no choice to offer
  clearSel();
}

function tapHazard() {
  const h = G.hazard;
  if (!h || G.pending) return;
  const d = HAZARDS[h.kind];
  if (h.done) { nudge = `The ${d.name} is ${d.stamp.toLowerCase()}. It does nothing now.`; return; }
  const picked = G.allies.find(x => x.id === lead) ?? G.allies.find(x => joins.includes(x.id)) ?? G.allies.find(x => x.id === item);
  if (!picked) { nudge = `Tap one of your ${CLASS[h.kind]} cards first, then the ${d.name}.`; return; }
  if (picked.suit !== h.kind) { nudge = `Only a ${CLASS[h.kind]} card can ${d.verb.toLowerCase()} the ${d.name}. It is not fought.`; return; }
  answer(G, picked.id);
  clearSel();
}

function onClick(e: Event) {
  const t = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
  if (!t) return;
  const act = t.dataset.act!, id = Number(t.dataset.id);
  if (act === 'close') { if (e.target !== t) return; modal = null; }
  else if (act === 'close-x') modal = null;
  else if (act === 'train') modal = 'train';
  else if (act === 'buy') { const k = t.dataset.key as TrainKey, price = TRAINING[k].cost[meta.training[k]]; if (price !== undefined && meta.gold >= price) { meta.gold -= price; meta.training[k]++; saveMeta(); } }
  else if (act === 'wipe') { if (abandon) { meta = { gold: 0, training: { ...NO_TRAINING } }; saveMeta(); } else { abandon = true; render(); return; } }
  else if (act === 'hazard') tapHazard();
  else if (act === 'slip') { leave(G, carryRoom(G) && G.allies.length ? [...G.allies].sort((x, y) => y.v - x.v)[0].id : null, true); clearSel(); }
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
    if (G.allies.length > 1 && G.room < G.cfg.rooms && carryRoom(G) > 0) modal = 'carry';
    else { leave(G, G.allies[0]?.id ?? null); clearSel(); }
  } else if (act === 'carry') { leave(G, id); clearSel(); modal = null; }
  abandon = false;
  bank();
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
    const m = store.get(META);
    if (m) { const j = JSON.parse(m) as typeof meta; if (j && typeof j.gold === 'number' && j.training) meta = { gold: j.gold, training: { ...NO_TRAINING, ...j.training } }; }
    if (g && g.cfg && Array.isArray(g.dungeon) && g.stats && Array.isArray(g.hazards) && g.training) { G = g; lastHp = G.hp; } else start(randomSeed());
  } catch { start(randomSeed()); }
  if (!store.get(SEEN)) modal = 'rules';
  const app = document.getElementById('app')!;
  app.addEventListener('click', onClick);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && modal) { modal = null; render(); } });
  if (import.meta.env.DEV) (window as unknown as { __delve: unknown }).__delve = { get G() { return G; }, render };
  render();
}

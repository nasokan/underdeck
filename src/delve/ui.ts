// The delve screen: renders HTML into #app and turns taps into rules calls. All rules live in rules.ts.
import cardsJson from './gen/cards.json';
import artJson from './gen/art.json';
import { randomSeed } from '../rng';
import { wallSvg } from './wall';
import {
  Ally, CLASS, DEFAULTS, Delve, FAMILY, MARK_HP, PRESTIGE, HAZARDS, HazKey, Hazard, KIND, Monster, NO_TRAINING, OMENS, Suit, TRAINING, TrainKey, Training, answer, answers, canHeal, canJoin, canWound, carryRoom, exitToll, fight, flip, floorOf,
  hazardCost, healFor, heldBy, leftText, isItem, isPerson, leave, setAside, comboOf, comboWith, woundRoom, naming, newDelve, canLead, omenAt, powerOf, preview, rank, restorable, riseAt, settle, shielded, sits, standing, strength, tend, train, tricks, useItem, worthOf,
} from './rules';

const CARDS = cardsJson as Record<string, { name: string; flavour: string }>;
const ART = artJson as { of: Record<string, string>; img: Record<string, string>; field: string[] };
const SAVE = 'underdeck-fulldelve-v1';
const META = 'underdeck-fulldelve-meta-v1';
const SEEN = 'underdeck-fulldelve-rules-seen-v1';
const GLYPH: Record<Suit, string> = { S: '♠︎', C: '♣︎', D: '♦︎', H: '♥︎' };

let G: Delve;
let lead: number | null = null;
let joins: number[] = [];
let item: number | null = null;
let modal: null | 'rules' | 'carry' | 'train' | 'floor' | 'count' = null;
/** What is kept between delves: banked gold and training bought with it. */
/** `cleared` counts the prestige tiers won so far, so tiers 0 to `cleared` are open; `tier` is the one the next delve uses. */
let meta: { gold: number; training: Training; tier: number; cleared: number } = { gold: 0, training: { ...NO_TRAINING }, tier: 0, cleared: 0 };
const topTier = () => Math.min(meta.cleared, PRESTIGE.length - 1);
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
  // What an item does in a fight: it needs a character to carry it, unless the rules let it fight alone.
  const own = canLead(a, G.cfg) ? 'Fights alone.' : G.cfg.wield ? `A character carries it for +${worthOf(G, a)}.` : a.suit === 'S' ? 'Joins a fight.' : '';
  switch (a.suit) {
    case 'S': return item ? `Item. ${own} Breaks a Barrier` : 'Fights, or joins a fight';
    case 'C': return item ? `Item. ${own} Or cuts a Bandit by ${worthOf(G, a)}` : 'Fights. Turns up a hidden card first';
    case 'D': return item ? `Item. ${own} Or burns all Vermin for ${worthOf(G, a)}` : 'Fights every Vermin at once';
    case 'H': return item ? `Item. ${own} Or heals you ${worthOf(G, a)}` : 'Fights, heals or restores';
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
  const v = riseAt(G, m);
  return v >= 1 ? `Undead. Rises at ${v} unless a Cleric wins` : 'Undead';
}

const HELD: Partial<Record<HazKey, string>> = { cavein: 'Buried', snare: 'Snared', whispers: 'Spellbound' };
const theHaz = (k: HazKey) => `the ${HAZARDS[k].name.replace(/^The /, '')}`;
/** A hazard's art key. The atlas files a dealt hazard as a dungeon card under its suit and rank; a benched one has no rank and no picture in the game. */
const hazArt = (k: HazKey) => { const d = HAZARDS[k]; return d.v ? `d-${d.kind}-${d.v}` : `h-${d.kind}${(Object.keys(HAZARDS) as HazKey[]).filter(o => HAZARDS[o].kind === d.kind).indexOf(k) + 1}`; };
/** The cards picked right now, lead first. */
const picked = () => [lead, ...joins, item].filter((x): x is number => x !== null).map(id => G.allies.find(a => a.id === id)).filter((a): a is Ally => !!a);

/** The corner always shows the card's rank as a deck prints it (J, Q, K, A). What the card counts for right now sits beside it on a small sticker: always for a court card or an Ace, and for a number card only when something has changed it. */
const sticker = (word: string, now: number, face: number) => `<span class="pow${now > face ? ' up' : now < face ? ' down' : ''}"><i>${word}</i><b>${now}</b></span>`;

function allyCard(a: Ally, extra = '', act = 'ally'): string {
  const held = G && !G.over && act === 'ally' ? heldBy(G, a) : undefined;
  const tag = held ? HELD[held.key] ?? 'Held' : a.id === lead ? (canLead(a, G.cfg) ? 'Leads' : 'Ready') : joins.includes(a.id) ? `${isItem(a) && G.cfg.wield ? 'Carried' : 'Joins'} +${powerOf(G, a)}` : a.id === item ? 'Ready' : '';
  const cls = `${held ? ' is-held' : ''}${a.id === lead ? ' is-lead' : ''}${joins.includes(a.id) ? ' is-join' : ''}${a.id === item ? ' is-lead' : ''}${isItem(a) ? ' is-item' : ''}`;
  return `<button class="card ally s-${a.suit}${cls}${artClass(`p-${a.suit}-${a.v}`)} ${extra}" data-act="${act}" data-id="${a.id}" aria-pressed="${tag && !held ? 'true' : 'false'}" aria-label="${esc(`${allyName(a)}, ${CLASS[a.suit]} ${rank(a.v)}. ${allyCaption(a)}`)}">
    <span class="art"><span class="big">${GLYPH[a.suit]}</span></span>
    <span class="idx"><b>${rank(a.v)}</b><i>${GLYPH[a.suit]}</i></span>
    ${G && !G.over && act === 'ally' && (a.v >= 11 || powerOf(G, a) !== a.v) ? sticker('fights', powerOf(G, a), a.v) : ''}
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
    <span class="idx"><b>${rank(face)}</b><i>${GLYPH[m.suit]}</i></span>
    ${face >= 11 || s !== face ? sticker('counts', s, face) : ''}
    ${chip}
    <span class="foot"><span class="nm">${esc(monName(m))}</span><span class="cap">${monCaption(m)}</span></span>
  </button>`;
}

/** A hazard is a card in the room's row like any other, with its rank and suit. It is not fought: a dashed frame and a tab naming the suit that ends it set it apart. */
function hazardCard(h: Hazard): string {
  const d = HAZARDS[h.key], f = FAMILY[d.kind], sel = picked();
  const chip = h.done ? `<span class="chip stamp">${f.stamp}</span>`
    : sel.length ? (answers(G, h, sel) ? `<span class="chip good">${f.verb} it</span>` : sel[0].suit === d.kind && h.key === 'gate' ? '<span class="chip">Add a second Fighter</span>' : '') : '';
  const pot = h.key === 'chained' && !h.done ? ` ${h.pot ?? 0} gold is behind it.` : '';
  return `<button class="card hazard s-${d.kind}${h.done ? ' done' : ''}${artClass(hazArt(h.key))}" data-act="hazard" data-key="${h.key}" aria-label="${esc(`${d.name}, ${d.v ? `${rank(d.v)} of ${KIND[d.kind]}, ` : ''}a ${f.name}. ${d.sits} If you leave it: ${leftText(G, h.key)} Any ${CLASS[d.kind]} card ends it.`)}">
    <span class="art"><span class="big">${GLYPH[d.kind]}</span></span>
    <span class="idx"><b>${d.v ? rank(d.v) : ''}</b><i>${GLYPH[d.kind]}</i></span>
    ${h.done ? '' : `<span class="ends">${h.key === 'gate' ? `${GLYPH.S} 10 or two` : `Any ${GLYPH[d.kind]} card`}</span>`}
    ${chip}
    <span class="foot"><span class="nm">${d.name}</span>${h.done ? `<span class="cap">${f.name}. It does nothing now</span>` : `<span class="cap">${h.came ? 'Followed you. ' : ''}${d.sits}${pot}</span><span class="cap left">Left: ${leftText(G, h.key)}</span>`}</span>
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
  const hz = standing(G);
  if (it) return G.monsters.some(m => m.suit === 'C' || m.hidden) ? `Tap a Bandit or a face-down card to turn it up and cut it by ${worthOf(G, it)}.` : 'There is nothing here to cut.';
  if (a) {
    const power = powerOf(G, a) + joins.reduce((n, id) => { const j = G.allies.find(x => x.id === id); return n + (j ? powerOf(G, j) : 0); }, 0);
    const mineHz = hz.find(h => HAZARDS[h.key].kind === a.suit);
    if (!canLead(a, G.cfg)) {
      const uses = [mineHz ? `tap ${theHaz(mineHz.key)} to ${FAMILY[a.suit].verb.toLowerCase()} it` : '', G.allies.some(x => canLead(x, G.cfg) && canJoin(a, G, x)) ? `tap a character to carry it for +${powerOf(G, a)}` : '', a.suit !== 'S' && tricks(G) ? 'use its trick below' : ''].filter(Boolean);
      return `${allyName(a)} is an item and cannot fight alone. ${uses.length ? `${uses.join(', or ').replace(/^./, c => c.toUpperCase())}.` : 'There is nothing for it to do here.'}`;
    }
    const free = G.allies.filter(x => x !== a && canJoin(x, G, a) && !joins.includes(x.id));
    const more = free.some(x => canLead(x, G.cfg) || !G.cfg.wield) ? ' Tap a Fighter card to add it.' : free.length && !joins.some(j => { const o = G.allies.find(x => x.id === j); return !!o && isItem(o); }) ? ' Tap an item to carry it.' : '';
    const other = !tricks(G) ? '' : isItem(a) ? (a.suit === 'S' ? '' : ' Or use its trick below.') : a.suit === 'H' ? ' Or heal in place of fighting.' : '';
    const blow = '';
    const mine = hz.find(h => HAZARDS[h.key].kind === a.suit);
    const key = mine ? ` Or tap ${theHaz(mine.key)} to ${FAMILY[a.suit].verb.toLowerCase()} it.` : '';
    return `${allyName(a)} fights with ${power}. Tap a monster.${more}${other}${key}${blow}`;
  }
  if (joins.length) return 'Now tap the card that leads the fight.';
  if (!G.monsters.length && !hz.length) return G.room >= G.cfg.rooms ? 'The last room is clear. Finish the delve.' : 'The room is clear. Move on when you are ready.';
  if (!G.allies.length) return 'No cards left. Leaving is the only way on.';
  const can = hz.find(h => G.allies.some(x => x.suit === HAZARDS[h.key].kind && !heldBy(G, x)));
  if (can) return `Tap one of your cards to begin. A ${CLASS[HAZARDS[can.key].kind]} card can ${FAMILY[HAZARDS[can.key].kind].verb.toLowerCase()} ${theHaz(can.key)}.`;
  return 'Tap one of your cards to begin.';
}

function healButton(a: Ally, act: string, extra = ''): string {
  const n = healFor(G, a);
  const why = !canHeal(G) ? 'Rot stops all healing' : G.hp >= G.maxHp ? 'You are at full health' : n ? `You go to ${G.hp + n} health` : 'Nothing to heal';
  return `<button class="btn" data-act="${act}" ${extra} ${n ? '' : 'disabled'}><b>Heal ${n}</b><span>${why}</span></button>`;
}

function actions(): string {
  if (G.pending) {
    const p = G.pending;
    return `<div class="trade">
      <button class="btn hurt" data-act="settle" data-take="damage"><b>Take ${p.gap} damage</b><span>${p.gap >= G.hp ? 'This would kill you' : `You go to ${G.hp - p.gap} health. ${esc(allyName(p.lead))} is spent as usual`}</span></button>
      <button class="btn" data-act="settle" data-take="wound"><b>${esc(allyName(p.lead))} takes the blow</b><span>Wounded. ${G.cfg.woundLimit ? `That makes ${G.wounded.length + 1} of ${G.cfg.woundLimit}. At ${G.cfg.woundLimit} the party breaks` : 'Out for the rest of the delve'}</span></button>
    </div>`;
  }
  const out: string[] = [];
  const a = G.allies.find(x => x.id === lead);
  if (!a || !tricks(G)) { /* nothing but fighting while the Black Seal sits */ } else if (isItem(a)) {
    if (a.suit === 'H') out.push(healButton(a, 'trick'));
    if (a.suit === 'D' && G.monsters.some(m => m.suit === 'D' && !(m.hidden && m.fog))) out.push(`<button class="btn" data-act="trick"><b>Burn every Vermin for ${worthOf(G, a)}</b><span>They stay, but weaker</span></button>`);
    if (a.suit === 'C' && G.monsters.some(m => m.suit === 'C' || m.hidden)) out.push(`<button class="btn" data-act="aim"><b>Cut a Bandit by ${worthOf(G, a)}</b><span>Turns it up too. Then tap the card</span></button>`);
  } else if (a.suit === 'H') {
    out.push(healButton(a, 'tend', 'data-what="heal"'));
    const w = restorable(G);
    if (w) {
      out.push(`<button class="btn" data-act="tend" data-what="restore"><b>Restore ${esc(allyName(w))}</b><span>Back with your spent cards</span></button>`);
    }
  }
  if (a && G.cfg.keepHand && !heldBy(G, a)) out.push(`<button class="btn" data-act="aside"><b>Set ${esc(allyName(a))} aside</b><span>It joins your spent cards and you draw in its place next room</span></button>`);
  const known = G.monsters.filter(m => !m.hidden).reduce((n, m) => n + strength(G, m), 0) + hazardCost(G);
  const hidden = G.monsters.filter(m => m.hidden).length;
  const last = G.room >= G.cfg.rooms;
  const toll = exitToll(G);
  const danger = G.monsters.length > 0 || hazardCost(G) > 0;
  const regroups = G.cfg.regroup && G.room % G.cfg.floorRooms !== 0 && G.monsters.length ? `${G.monsters.length === 1 ? 'What you leave' : 'Those you leave'} will wait with the Ace` : '';
  const breaks = toll.wounded.length && woundRoom(G) <= toll.wounded.length ? 'The party would break' : '';
  const also = [regroups, toll.wounded.length ? `${toll.wounded.map(allyName).join(' and ')} would be wounded` : '', breaks, !last && toll.follows.length ? `${toll.follows.map(k => HAZARDS[k].name).join(' and ')} would follow you` : '', toll.goldLost ? `${toll.goldLost} gold stays behind the door` : ''].filter(Boolean).join('. ');
  const stays = G.allies.filter(x => !heldBy(G, x)).length;
  const quiet = last ? 'You made it out' : !carryRoom(G) ? 'No card comes with you from this room' : G.cfg.keepHand ? (stays ? `You keep ${stays === 1 ? 'your card' : `your ${stays} cards`} and draw back to ${G.cfg.alliesPerRoom}` : `You draw ${G.cfg.alliesPerRoom} new cards`) : 'One unused card comes with you';
  const cost = (danger ? `Leaving now costs you ${known} health${hidden ? ` plus ${hidden > 1 ? `${hidden} hidden cards` : 'a hidden card'}` : ''}${known >= G.hp ? '. This would kill you' : ''}` : quiet) + (also ? `. ${also}` : '');
  const warn = danger || !!also;
  if (danger && G.slips > 0) out.push(`<button class="btn" data-act="slip"><b>Slip away</b><span>Leave and lose no health. ${G.slips} left this delve</span></button>`);
  out.push(`<button class="btn door${warn ? ' hurt' : ' go'}" data-act="leave"><b>${last ? 'Finish the delve' : G.room % G.cfg.floorRooms === 0 ? 'Take the stairs down' : 'Next room'}</b><span>${cost}</span></button>`);
  return `<div class="acts">${out.join('')}</div>`;
}

function omenLine(): string {
  const now = omenAt(G), next = G.omens.find(o => o.from > G.room);
  const bits: string[] = [];
  if (now) bits.push(`<b>${OMENS[now.key].name}</b> ${OMENS[now.key].desc}`);
  if (next && G.room % G.cfg.floorRooms === 0) bits.push(`<span class="next">Next floor: <b>${OMENS[next.key].name}</b></span>`);
  return bits.length ? `<p class="omen${now ? ' on' : ''}"><i>Omen</i>${bits.join(' ')}</p>` : '';
}

/** The stairs between floors: a rest, the next omen, and a chance to train. */
function floorSheet(): string {
  const f = floorOf(G), o = omenAt(G);
  const rest = G.log.slice(-6).find(l => l.startsWith('You rest on the stairs'));
  return `<div class="veil"><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="floor-h">
    <h2 id="floor-h">Floor ${f - 1} is behind you</h2>
    <p>${rest ? `${esc(rest)} ` : ''}You are at <b class="num">${G.hp}</b> health with <b class="num">${meta.gold}</b> gold to spend.</p>
    ${o ? `<p><b>This floor's omen is ${OMENS[o.key].name}.</b> ${OMENS[o.key].desc}</p>` : ''}
    <p>${f === 4 ? 'The last floor. The court cards wait here, and the last Ace behind them.' : `Floor ${f} turns up higher cards than the last. ${52 - G.dungeon.slice(0, G.room - 1).reduce((n, r, i) => n + r.length + (G.plan[i]?.length ?? 0), 0)} of the dungeon's 52 are still ahead.`}</p>
    <div class="acts"><button class="btn go" data-act="close-x"><b>Go down</b></button><button class="btn" data-act="train"><b>Training</b><span>Spend gold before you go</span></button></div>
  </div></div>`;
}

/** Pick the dungeon for the next delve. Tiers open one at a time by winning the one before. */
function tierPicker(): string {
  const btns = PRESTIGE.map((p, i) => `<button class="tier${i === meta.tier ? ' on' : ''}" data-act="tier" data-n="${i}" ${i <= topTier() ? '' : 'disabled'} aria-pressed="${i === meta.tier}">${i === 0 ? 'Base' : i}</button>`).join('');
  const rules = PRESTIGE.slice(1, meta.tier + 1).map(p => `<li>${p.adds}</li>`).join('');
  const next = topTier() < PRESTIGE.length - 1 ? ` Win at ${PRESTIGE[topTier()].name === 'The Delve' ? 'the base dungeon' : PRESTIGE[topTier()].name} to open the next.` : '';
  return `<div class="prestige">
    <h3>Prestige</h3>
    <p>A harder dungeon for more gold. Each tier keeps the rules of the ones below it.${next}${meta.cleared ? ` You hold <b class="num">${meta.cleared}</b> ${meta.cleared === 1 ? 'mark' : 'marks'}: ${MARK_HP * meta.cleared} more starting health.` : ''}</p>
    <div class="tiers" role="group" aria-label="Prestige tier for the next delve">${btns}</div>
    <p class="tier-now"><b>${meta.tier ? PRESTIGE[meta.tier].name : 'Base dungeon'}</b>${meta.tier ? `, gold counts ${PRESTIGE[meta.tier].gold}%` : ''}${G.cfg.tier !== meta.tier ? '. Starts with your next delve' : ''}</p>
    ${rules ? `<ul class="tier-rules">${rules}</ul>` : ''}
  </div>`;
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
    <p>Gold is banked at the end of every floor, win or lose. Training is kept for good and starts at once. You have <b class="num">${meta.gold}</b> gold.</p>
    <ul class="train">${rows}</ul>
    ${tierPicker()}
    <button class="btn go" data-act="close-x"><b>Done</b></button>
    <button class="link dark" data-act="wipe">${abandon ? 'Tap again to clear all training, gold and prestige' : 'Clear all training, gold and prestige'}</button>
  </div></div>`;
}

function rules(): string {
  const boss = G.cfg.floorRooms - 1;
  return `<div class="veil" data-act="close"><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="rules-h">
    <h2 id="rules-h">Your 52 against the dungeon's 52</h2>
    <ol>
      <li>The dungeon is a full deck of 52 and you face every card of it. Your party is a full deck too. There are four floors: ${boss} rooms of four dungeon cards, then an Ace alone to close the floor. Low cards come first and the court cards wait at the bottom.</li>
      <li>Each room deals you ${G.cfg.alliesPerRoom} cards. Tap a character (6 to King), then tap a monster. If your number meets the monster's, the monster is beaten.</li>
      <li>If you fall short, you choose: take the gap as damage, or the character takes the blow and is wounded. ${G.cfg.woundLimit ? `At ${G.cfg.woundLimit} wounded cards the party breaks and the delve is over. A Cleric who restores a card frees a place.` : ''}</li>
      <li>A monster still standing when you leave hits you for its full number${G.cfg.regroup ? ', and then goes to wait with the Ace that closes the floor. You face it again there' : ''}.</li>
      <li>${G.cfg.keepHand ? `Cards you do not play stay in your hand, and you draw back up to ${G.cfg.alliesPerRoom} in the next room. Tap a card and set it aside if you would sooner draw a new one.` : 'One unused card comes with you.'} When your deck runs out, your spent cards come back. Wounded cards do not.</li>
    </ol>
    <h3>Items need a character</h3>
    <p>The 2 to 5 and the Ace of each suit are items. An item cannot fight alone. ${G.cfg.wield ? `Tap a character and then an item, and the character carries it into the fight and adds its number. One item a fight.` : ''} An item can also end a hazard of its own suit, or do the small trick written on it. If a character carrying an item falls short, the character can take the blow.</p>
    <h3>Your four classes</h3>
    <ul class="classes">
      <li class="s-S"><i>${GLYPH.S}</i><b>Fighter</b> joins another character's fight and adds their number.</li>
      <li class="s-C"><i>${GLYPH.C}</i><b>Rogue</b> turns a face-down Bandit up before you commit, and still fights.</li>
      <li class="s-D"><i>${GLYPH.D}</i><b>Mage</b> fights every Vermin in the room at once.</li>
      <li class="s-H"><i>${GLYPH.H}</i><b>Cleric</b> can heal you or restore a wounded ally in place of fighting. Undead a Cleric beats stay down.</li>
    </ul>
    <h3>The dungeon's four suits</h3>
    <ul class="classes mons">
      <li><i>${GLYPH.S}</i><b>Beasts</b> are plain big numbers.</li>
      <li><i>${GLYPH.C}</i><b>Bandits</b> enter face down.</li>
      <li><i>${GLYPH.D}</i><b>Vermin</b> count one more for each other Vermin in the room.</li>
      <li><i>${GLYPH.H}</i><b>Undead</b> rise once at half their number.</li>
    </ul>
    <h3>Hazards</h3>
    <p>The 3, 5, 7 and 9 of each dungeon suit are hazards: Barriers in ${GLYPH.S}, Traps in ${GLYPH.C}, Curses in ${GLYPH.D}, Afflictions in ${GLYPH.H}. They sit in the room beside the monsters, with a dashed frame. A hazard is not fought. It changes the room while it sits, and if you leave it there it does what its card says. Any card of the same suit ends it, whatever its number, so a low item is the cheap way.</p>
    <h3>Counting cards</h3>
    <p>Every card turns up once, so what you have not seen is still coming. Tap Decks at the top to see which dungeon cards are behind you and where your own cards are.</p>
    <h3>Floors, omens and training</h3>
    <p>Each floor has one omen, a rule change shown above the room. On the stairs between floors you rest and heal ${G.cfg.floorRest}, your gold is banked, and you can spend it on training that you keep.</p>
    <h3>Prestige</h3>
    <p>Win a delve and a harder dungeon opens, up to Prestige ${PRESTIGE.length - 1}. Each tier adds one rule and pays more gold, and the first win at each leaves a mark worth ${MARK_HP} starting health for good. Pick your tier under Training.</p>
    <button class="btn go" data-act="begin"><b>${store.get(SEEN) ? 'Back to the room' : 'Enter the dungeon'}</b></button>
  </div></div>`;
}

/** Both decks laid out by suit and rank. Every card is dealt once, so this is what a careful player could keep in their head. It shows nothing face down or still to come in order. */
function countSheet(): string {
  const suits: Suit[] = ['S', 'C', 'D', 'H'], ranks = Array.from({ length: 13 }, (_, i) => i + 2);
  const before = new Set<string>(), here = new Set<string>();
  G.dungeon.forEach((room, i) => {
    const into = i + 1 < G.room ? before : i + 1 === G.room ? here : null;
    if (!into) return;
    room.forEach(m => into.add(`${m.suit}${m.v}`));
    (G.plan[i] ?? []).forEach(k => into.add(`${HAZARDS[k].kind}${HAZARDS[k].v}`));
  });
  // A card still face down in this room has not been seen yet.
  G.monsters.filter(m => m.hidden).forEach(m => here.delete(`${m.suit}${m.v}`));
  const isHaz = (s: Suit, v: number) => (Object.keys(HAZARDS) as HazKey[]).some(k => HAZARDS[k].kind === s && HAZARDS[k].v === v);
  const dRow = (s: Suit) => `<div class="cnt-row s-${s}"><i>${GLYPH[s]}</i>${ranks.map(v => `<b class="${before.has(`${s}${v}`) ? 'gone' : here.has(`${s}${v}`) ? 'here' : ''}${isHaz(s, v) ? ' hzc' : ''}">${rank(v)}</b>`).join('')}</div>`;
  const where = (s: Suit, v: number) => { const is = (a: Ally) => a.suit === s && a.v === v; return G.wounded.some(is) ? 'wound' : G.allies.some(is) ? 'here' : G.discard.some(is) ? 'gone' : ''; };
  const pRow = (s: Suit) => `<div class="cnt-row s-${s}"><i>${GLYPH[s]}</i>${ranks.map(v => `<b class="${where(s, v)}">${rank(v)}</b>`).join('')}</div>`;
  const ahead = 52 - before.size - G.monsters.filter(m => !m.risen).length - G.hazards.filter(h => !h.came).length;
  return `<div class="veil" data-act="close"><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="count-h">
    <h2 id="count-h">The two decks</h2>
    <h3>The dungeon: ${Math.max(0, ahead)} still ahead</h3>
    <div class="cnt dark">${suits.map(dRow).join('')}</div>
    <p class="cnt-key">Struck out cards are behind you. Ringed cards are in this room. Dashed cards are hazards. The Aces close the floors.</p>
    <h3>Your deck: ${G.deck.length} to come, ${G.discard.length} spent, ${G.wounded.length} wounded</h3>
    <div class="cnt">${suits.map(pRow).join('')}</div>
    <p class="cnt-key">Struck out cards are spent and come back when your deck runs out. Ringed cards are in your hand. Red cards are wounded.</p>
    <button class="btn go" data-act="close-x"><b>Back to the room</b></button>
  </div></div>`;
}

function carrySheet(): string {
  return `<div class="veil" data-act="close"><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="carry-h">
    <h2 id="carry-h">Who comes with you?</h2>
    <p>One unused card carries into the next room. The others join your spent cards and come back when your deck runs out.</p>
    <div class="row allies pick">${G.allies.filter(a => !heldBy(G, a)).map(a => allyCard(a, '', 'carry')).join('')}</div>
    <button class="btn" data-act="close"><b>Stay in this room</b></button>
  </div></div>`;
}

function endSheet(): string {
  const won = G.over === 'won';
  const s = G.stats;
  return `<div class="end ${won ? 'won' : 'dead'}">
    <h2>${won ? 'You made it out' : 'The dungeon keeps you'}</h2>
    <p class="lede">${won ? `All 52 cards of the dungeon are behind you, ${G.hp} health left.` : esc(G.cause)}</p>
    <dl>
      <div><dt>Rooms cleared</dt><dd>${won ? G.cfg.rooms : G.room - 1} of ${G.cfg.rooms}</dd></div>
      <div><dt>Clean wins</dt><dd>${s.clean}</dd></div>
      <div><dt>Allies wounded</dt><dd>${s.wounds}</dd></div>
      <div><dt>Health healed</dt><dd>${s.healed}</dd></div>
      <div><dt>Gold</dt><dd>${G.gold}</dd></div>
      <div><dt>Seed</dt><dd>${esc(G.seed)}</dd></div>
    </dl>
    ${(G as Delve & { opened?: number }).opened ? `<p class="opened"><b>${PRESTIGE[(G as Delve & { opened?: number }).opened!]?.name ?? 'The last tier'} ${PRESTIGE[(G as Delve & { opened?: number }).opened!] ? 'is open' : 'is beaten'}.</b> You earned a mark: ${MARK_HP} more starting health, for good.</p>` : ''}
    <p class="bank">${G.gold} gold earned this delve. You have <b class="num">${meta.gold}</b> to spend on training.</p>
    <div class="acts"><button class="btn go" data-act="new"><b>New delve</b><span>${meta.tier ? PRESTIGE[meta.tier].name : 'Base dungeon'}</span></button><button class="btn" data-act="train"><b>Training and prestige</b></button><button class="btn" data-act="retry"><b>Same dungeon again</b></button></div>
  </div>`;
}

function render() {
  const app = document.getElementById('app')!;
  const was = lastHp;
  lastHp = G.hp;
  const arches = Array.from({ length: G.cfg.rooms }, (_, i) => `<i class="${i + 1 < G.room || G.over === 'won' ? 'done' : i + 1 === G.room ? 'now' : ''}${i && i % G.cfg.floorRooms === 0 ? ' stair' : ''}${(i + 1) % G.cfg.floorRooms === 0 ? ' ace' : ''}"></i>`).join('');
  // Health is a row of mail rings. Rings lost on this turn break with a flash.
  const rings = Array.from({ length: G.maxHp }, (_, i) => `<i class="${i < G.hp ? '' : i < was ? 'lost now' : 'lost'}"></i>`).join('');
  const lim = G.cfg.woundLimit ? ` of ${G.cfg.woundLimit}` : '';
  const waitN = G.cfg.regroup && G.room % G.cfg.floorRooms !== 0 ? (G.waiting ?? []).length : 0;
  const wounded = (G.wounded.length ? `<span class="warn" title="${esc(G.wounded.map(allyName).join(', '))}"><b>${G.wounded.length}</b>${lim} wounded</span>` : `<span><b>0</b>${lim} wounded</span>`) + (waitN ? `<span class="warn" title="${esc((G.waiting ?? []).map(monName).join(', '))}"><b>${waitN}</b> with the Ace</span>` : '');
  const head = `<header class="mast">
    <h1>The Delve</h1><span class="rank-tag">${G.cfg.tier ? `Prestige ${G.cfg.tier}` : '52 against 52'}</span>
    <div class="where"><span class="arches" aria-hidden="true">${arches}</span><span>Floor ${floorOf(G)}, ${G.room % G.cfg.floorRooms === 0 ? (G.monsters.length > 1 ? 'the Ace and those you left' : 'the Ace') : `room ${((G.room - 1) % G.cfg.floorRooms) + 1} of ${G.cfg.floorRooms - 1}`}</span></div>
    <div class="tools"><button class="link" data-act="count">Decks</button><button class="link" data-act="train">Training</button><button class="link" data-act="rules">Rules</button><button class="link" data-act="abandon">${abandon ? 'Tap again to restart' : 'New delve'}</button></div>
  </header>
  <div class="life${G.hp < was ? ' hit' : ''}">
    <div class="hp" role="img" aria-label="Health ${G.hp} of ${G.maxHp}"><b>${G.hp}</b><span class="mail">${rings}</span></div>
    <div class="ledger"><span><b>${52 - G.dungeon.slice(0, G.room).reduce((n, r, i) => n + r.length + (G.plan[i]?.length ?? 0), 0)}</b> dungeon cards ahead</span><span><b>${G.deck.length}</b> in deck</span><span><b>${G.discard.length}</b> spent</span>${wounded}<span><b>${G.gold}</b> gold</span></div>
  </div>${G.over ? '' : omenLine()}`;
  let body: string;
  if (G.over) body = endSheet();
  else {
    const c = chips();
    const last = G.log[G.log.length - 1];
    const empty = Array.from({ length: Math.max(0, (G.dungeon[G.room - 1]?.length ?? G.cfg.monstersPerRoom) - G.monsters.filter(m => !m.risen).length) }, () => '<div class="slot" aria-hidden="true"><span>Beaten</span></div>').join('');
    body = `<section class="dungeon" aria-label="Monsters in this room">
      <div class="row mons">${G.hazards.map(hazardCard).join('')}${G.monsters.map(m => monCard(m, c.get(m.id) ?? '')).join('')}${empty}</div>
    </section>
    <section class="party" aria-label="Your cards">
      <div class="rubric${nudge ? ' nudge' : ''}" aria-live="polite"><p class="do">${hint()}</p>${last && !G.pending ? `<p class="was">${esc(last)}</p>` : ''}</div>
      <div class="row allies">${G.allies.map(a => allyCard(a)).join('') || '<p class="clear">No cards left in this room.</p>'}</div>
      ${actions()}
    </section>`;
  }
  app.innerHTML = `<div class="delve${G.over ? ' is-over' : ''}">${head}${body}</div>${modal === 'rules' ? rules() : modal === 'carry' ? carrySheet() : modal === 'train' ? trainSheet() : modal === 'floor' ? floorSheet() : modal === 'count' ? countSheet() : ''}`;
  document.documentElement.style.setProperty('--n', String(Math.max(5, G.cfg.alliesPerRoom)));
  if (modal) (app.querySelector('.sheet .btn') as HTMLElement | null)?.focus();
  nudge = '';
}

const clearSel = () => { lead = null; joins = []; item = null; };
const save = () => store.set(SAVE, JSON.stringify(G));
const saveMeta = () => store.set(META, JSON.stringify(meta));
/** Rules under test are switched on by a key in the browser's storage, never by default. */
const trial = () => { const t = store.get('underdeck-fulldelve-trial') ?? ''; return { pairs: t.includes('pairs') ? 1 : 0, runs: t.includes('runs') ? 1 : 0 }; };
function start(seed: string, tier = meta.tier) { G = newDelve(seed, { tier, health: DEFAULTS.health + MARK_HP * meta.cleared, ...trial() }, meta.training); clearSel(); abandon = false; lastHp = G.hp; save(); }
/** Gold earned so far is banked at each flight of stairs and when the delve ends. */
function bank() {
  const g = G as Delve & { banked?: number };
  const due = G.gold - (g.banked ?? 0);
  if (due <= 0) return;
  g.banked = G.gold; meta.gold += due; saveMeta();
}

function tapAlly(id: number) {
  const a = G.allies.find(x => x.id === id);
  if (!a || G.pending) return;
  const held = heldBy(G, a);
  if (held) { nudge = `${allyName(a)} cannot act while ${theHaz(held.key)} sits. A ${CLASS[HAZARDS[held.key].kind]} card ends it.`; return; }
  if (id === lead || id === item) return clearSel();
  if (joins.includes(id)) { joins = joins.filter(j => j !== id); return; }
  item = null;
  const l = G.allies.find(x => x.id === lead);
  const js = joins.map(j => G.allies.find(x => x.id === j)).filter((x): x is Ally => !!x);
  if (l && comboWith(G, a, l, js.filter(j => comboWith(G, j, l, [])))) { // a pair or a run in the making (rules under test)
    if (!comboOf(G, l, [...js, a]) && !(G.cfg.runs && js.length < 1 && a.suit === l.suit)) { /* not a combo yet and not a first step of a run: fall through */ } else { joins.push(id); return; }
  }
  if (l && a.suit === 'S' && !canJoin(a, G, l) && sits(G, 'gate')) { joins.push(id); return; } // a second Fighter for the Sealed Gate
  if (l && canJoin(a, G, l)) {
    // One character carries one item: a second item takes the first one's place.
    const isIt = (jid: number) => { const o = G.allies.find(x => x.id === jid); return !!o && isItem(o); };
    if (isItem(a) && G.cfg.wield) while (joins.filter(isIt).length >= G.cfg.wieldMax) joins.splice(joins.findIndex(isIt), 1);
    joins.push(id); return;
  }
  // An item was picked first and now a character: the character leads and carries it.
  if (l && !canLead(l, G.cfg) && canLead(a, G.cfg) && canJoin(l, G, a)) { lead = id; joins = [l.id]; return; }
  joins = [];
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
  if (shielded(G, m)) { nudge = 'The Barricade is in the way. Any Fighter card breaks it.'; return; }
  if (!a) { nudge = joins.length ? 'Tap the card that leads the fight first.' : 'Tap one of your cards first, then a monster.'; return; }
  if (!canLead(a, G.cfg)) { nudge = `${allyName(a)} is an item and cannot fight alone. Tap a character to carry it, then the monster.`; return; }
  if (m.hidden && a.suit === 'C' && isPerson(a) && flip(G, a.id, m.id)) return; // the Rogue stays picked and can still fight
  fight(G, a.id, m.id, joins);
  const pend = G.pending as { lead: Ally; gap: number } | null;
  if (pend && !canWound(G)) { // no choice to offer: an item cannot take the blow, and one more wound would break the party
    if (isPerson(pend.lead)) nudge = `${allyName(pend.lead)} fell ${pend.gap} short and you took it. One more wounded card would break the party.`;
    settle(G, 'damage');
  }
  clearSel();
}

function tapHazard(key: HazKey) {
  const h = G.hazards.find(x => x.key === key);
  if (!h || G.pending) return;
  const d = HAZARDS[key], f = FAMILY[d.kind];
  if (h.done) { nudge = `${d.name} is ${f.stamp.toLowerCase()}. It does nothing now.`; return; }
  const sel = picked();
  if (!sel.length) { nudge = `Tap one of your ${CLASS[d.kind]} cards first, then ${theHaz(key)}.`; return; }
  if (sel.some(a => a.suit !== d.kind)) { nudge = `Only a ${CLASS[d.kind]} card can ${f.verb.toLowerCase()} ${theHaz(key)}. It is not fought.`; return; }
  if (!answers(G, h, sel)) { nudge = key === 'gate' ? 'The Sealed Gate needs a Fighter of 10 or more, or two Fighter cards. Tap a second Fighter, then the Gate.' : `One ${CLASS[d.kind]} card is enough.`; return; }
  answer(G, key, sel[0].id, sel[1]?.id);
  clearSel();
}

function onClick(e: Event) {
  const t = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
  if (!t) return;
  const act = t.dataset.act!, id = Number(t.dataset.id);
  const floorWas = floorOf(G);
  if (act === 'close') { if (e.target !== t) return; modal = null; }
  else if (act === 'train') modal = 'train';
  else if (act === 'count') modal = 'count';
  else if (act === 'aside') { if (lead !== null) setAside(G, lead); clearSel(); }
  else if (act === 'close-x') modal = null;
  else if (act === 'buy') { const k = t.dataset.key as TrainKey, price = TRAINING[k].cost[meta.training[k]]; if (price !== undefined && meta.gold >= price) { meta.gold -= price; meta.training[k]++; saveMeta(); if (!G.over) train(G, k); } }
  else if (act === 'wipe') { if (abandon) { meta = { gold: 0, training: { ...NO_TRAINING }, tier: 0, cleared: 0 }; saveMeta(); } else { abandon = true; render(); return; } }
  else if (act === 'hazard') tapHazard(t.dataset.key as HazKey);
  else if (act === 'slip') { const free = G.allies.filter(x => !heldBy(G, x)); leave(G, G.cfg.keepHand ? null : carryRoom(G) && free.length ? [...free].sort((x, y) => y.v - x.v)[0].id : null, true); clearSel(); }
  else if (act === 'begin') { store.set(SEEN, '1'); modal = null; }
  else if (act === 'rules') modal = 'rules';
  else if (act === 'abandon') { if (abandon) start(randomSeed()); else abandon = true; render(); return; }
  else if (act === 'new') start(randomSeed());
  else if (act === 'retry') start(G.seed, G.cfg.tier);
  else if (act === 'tier') { const n = Number(t.dataset.n); if (n >= 0 && n <= topTier()) { meta.tier = n; saveMeta(); } }
  else if (act === 'ally') tapAlly(id);
  else if (act === 'mon') tapMon(id);
  else if (act === 'settle') settle(G, t.dataset.take as 'damage' | 'wound');
  else if (act === 'tend') { if (lead !== null) tend(G, lead, t.dataset.what as 'heal' | 'restore'); clearSel(); }
  else if (act === 'item') { if (item !== null) useItem(G, item); clearSel(); }
  else if (act === 'trick') { if (lead !== null) useItem(G, lead); clearSel(); }
  else if (act === 'aim') { const id2 = lead; clearSel(); item = id2; }
  else if (act === 'leave') {
    const free = G.allies.filter(x => !heldBy(G, x));
    if (G.cfg.keepHand) { leave(G, null); clearSel(); }
    else if (free.length > 1 && G.room < G.cfg.rooms && carryRoom(G) > 0) modal = 'carry';
    else { leave(G, free[0]?.id ?? null); clearSel(); }
  } else if (act === 'carry') { leave(G, id); clearSel(); modal = null; }
  abandon = false;
  // A new floor opens with the stairs: gold is banked and training is offered.
  if (!G.over && floorOf(G) !== floorWas && G.room > 1 && (act === 'leave' || act === 'carry' || act === 'slip')) { bank(); modal = 'floor'; }
  if (G.over) bank();
  // Winning at your highest open tier opens the next and leaves a mark.
  const won = G as Delve & { opened?: number };
  if (G.over === 'won' && won.opened === undefined && G.cfg.tier >= meta.cleared && meta.cleared < PRESTIGE.length) { meta.cleared = G.cfg.tier + 1; won.opened = meta.cleared; meta.tier = topTier(); saveMeta(); }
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
    if (m) { const j = JSON.parse(m) as typeof meta; if (j && typeof j.gold === 'number' && j.training) meta = { gold: j.gold, training: { ...NO_TRAINING, ...j.training }, tier: Number(j.tier) || 0, cleared: Number(j.cleared) || 0 }; }
    if (g && g.cfg && Array.isArray(g.dungeon) && g.stats && Array.isArray(g.plan) && Array.isArray(g.hazards) && g.training) { G = g; lastHp = G.hp; } else start(randomSeed());
  } catch { start(randomSeed()); }
  if (!store.get(SEEN)) modal = 'rules';
  const app = document.getElementById('app')!;
  app.addEventListener('click', onClick);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && modal) { modal = null; render(); } });
  if (import.meta.env.DEV) (window as unknown as { __delve: unknown }).__delve = { get G() { return G; }, render };
  render();
}

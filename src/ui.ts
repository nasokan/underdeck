import { allyArt, artDefs, bossArt, hazardArt, jokerArt, monsterArt, potionArt, relicIcon, weaponArt } from './art';
import { anim, center, countUp, fly, popup, pulse, shake, slash, wait } from './anim';
import {
  BOSSES, CLASS, CURIO_DEPTH, DEPTHS, HAZARDS, HazardKey, OMENS, UPGRADES, hazardLore, FAMILY, FLOORS, HALLOW_WARD, JOKER_EFFECTS, MARKS, MAX_RELICS, Mark, RELICS, RelicKey, SYM, TIER_NAME, Tier, bestiary, floorTarget, rankName,
} from './data';
import { GLYPH, GlyphKey, GOOD_ART } from './glyphs';
import { play, setSound, soundOn } from './sound';
import {
  Card, Ev, Game, Mode, PICKERS, Score, allyScore, allyUses, buyGood, buyRelic, canAlly, canWeapon, carry, courtEffect, flee, fleeState, gildPay, has, healAmount, healRoom, hpCap, isCourt, isJoker, isMon, isPotion, isWeapon,
  keenReady, killScore, leaveFloor, leaveShop, markOf, needsPick, newGame, nextFloor, openShop, packBonus, pickGood, remaining, withinLimit,
  starterChoices, chooseStarter, buyUp, floorOmen, hazardPlan, hazardStrength, isHazard, upCost, upLevel,
  reroll, resolve, roomSize, sellRelic, strength, weaponPower,
} from './game';
import { SEED_RE, dailySeed, normalizeSeed, randomSeed } from './rng';
import { HintState, clearSave, loadCodex, loadGame, loadHints, loadStats, loadMotion, MotionSetting, recordFound, recordRun, saveGame, saveHints, saveMotion } from './save';
import { actionAllowed, ownsKeyboardInput, Overlay } from './ui-policy';

let G: Game | null = null;
let sel: number | null = null;
let picker: number | null = null; // index of the shop good waiting for a card pick
let modal: 'deck' | 'codex' | null = null;
let hints: HintState = loadHints();
let cardFallback = '';
let busy = false;
let seenIds = new Set<number>();
let sharedSeed: string | null = null;
let toast = '';
let shareFallback = '';
let motion: MotionSetting = loadMotion();
let toastTimer: ReturnType<typeof setTimeout> | undefined;
let barObserver: ResizeObserver | undefined;

const $app = document.getElementById('app')!;
const q = <T extends Element = HTMLElement>(s: string) => $app.querySelector<T>(s);
const esc = (s: string) => s.replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]!));

/** Button forms, by what the button does. See DESIGN.md.
 *  plate: commits the main action. chit: one choice among several. ticket: a fatal move.
 *  tag: a price. door: leaves a place. notice: pinned to the board. */
type Kind = 'plate' | 'chit' | 'ticket' | 'tag' | 'door' | 'notice';
interface Btn { act: string; arg?: string | number; title: string; sub?: string; kind?: Kind; glyph?: GlyphKey; price?: number; cls?: string; disabled?: boolean; attrs?: string }
function btn(o: Btn) {
  const kind = o.cls?.includes('fatal') ? 'ticket' : o.kind ?? (o.cls?.includes('primary') ? 'plate' : 'chit');
  const cls = ['btn', o.cls ?? ''].filter(Boolean).join(' ');
  return `<button class="${cls}" data-act="${o.act}"${o.arg != null ? ` data-arg="${o.arg}"` : ''} data-kind="${kind}" ${o.disabled ? 'disabled' : ''} ${o.attrs ?? ''}>${o.glyph ? `<span class="btn-g">${GLYPH[o.glyph]}</span>` : ''}<span class="btn-t"><b>${o.title}</b>${o.sub ? `<small>${o.sub}</small>` : ''}</span>${o.price != null ? `<span class="coin num" aria-label="${o.price} gold">${o.price}</span>` : ''}</button>`;
}
const markBadge = (m: Mark) => `<span class="badge mark-${m}">${MARKS[m].name}</span>`;

/* ---------------- art + cards ---------------- */
/** Name and caption for any card, hazards included. */
const loreOf = (c: Card) => (isHazard(c) ? hazardLore(c.hz, c.v) : bestiary(c.suit, c.v, c.risen));
function artFor(c: Card) {
  if (isHazard(c)) return hazardArt(c.hz);
  if (isJoker(c)) return jokerArt();
  if (isCourt(c)) return allyArt(c.suit as 'D' | 'H', c.v);
  if (c.suit === 'S' || c.suit === 'C') return monsterArt(c.suit, c.v);
  return c.suit === 'D' ? weaponArt(c.v) : potionArt(c.v);
}

function tipFor(c: Card): string {
  if (!G) return '';
  if (isJoker(c)) return 'Bargain or dismiss';
  if (isHazard(c)) {
    const h = hazardPlan(G, c), d = HAZARDS[c.hz];
    return h.can ? `${d.answer} · <span class="gl">+${h.glory}</span>` : h.dmg ? `<span class="dmg">−${h.dmg}</span> · no answer` : `${h.also || 'No answer'}`;
  }
  if (isCourt(c)) {
    const effect = courtEffect(G, c);
    if (effect.kind === 'fighter') return `Ally · power ${effect.n}`;
    if (effect.kind === 'heal') return `Heal ${Math.min(effect.n, healRoom(G))} HP`;
    if (effect.kind === 'ward') return `+${effect.n} ward`;
    return `+${effect.n} Fury`;
  }
  if (isWeapon(c)) return `Power ${Math.max(0, c.v + G.sigils.D - (G.f.omen === 'dull' ? 1 : 0))}`;
  if (isPotion(c)) {
    if (has(G, 'blood')) return '+2 Fury';
    if (G.f.potionUsed) return has(G, 'censer') ? '+4 ward' : 'Sell · 2g';
    return `Heal ${Math.min(healAmount(G, c), healRoom(G))}`;
  }
  if (canWeapon(G, c)) { const s = killScore(G, c, true); return `<span class="dmg">−${s.dmg}</span> · <span class="gl">+${s.glory}</span>`; }
  if (canAlly(G, c)) { const s = allyScore(G, c); return `Ally · <span class="gl">+${s.glory}</span>`; }
  const s = killScore(G, c, false); return `<span class="dmg">−${s.dmg}</span> · <span class="gl">+${s.glory}</span> bare`;
}

const markDesc = (m: Mark) => (m === 'gild' && G ? `Pays ${gildPay(G)} gold each time you resolve it.` : MARKS[m].desc);

interface CardOpts { inRoom?: boolean; mini?: boolean; button?: string; dim?: boolean; selected?: boolean; i?: number }
function cardHTML(c: Card, o: CardOpts = {}) {
  const lore = loreOf(c), hz = isHazard(c) ? c.hz : null;
  const tag = o.button ? 'button' : 'div';
  const shown = o.inRoom && G ? (isMon(c) ? strength(G, c) : hz ? hazardStrength(G, c) : c.v) : c.v;
  const pack = o.inRoom && G && c.suit === 'C' ? packBonus(G, c) : 0;
  const mark = markOf(c);
  const badges = [
    isCourt(c) ? '<span class="badge ally">Ally</span>' : '',
    hz ? `<span class="badge hazard">${HAZARDS[hz].name}</span>` : '',
    isJoker(c) ? '<span class="badge wild">Wild</span>' : '',
    c.risen ? '<span class="badge risen">Risen</span>' : '',
    pack ? `<span class="badge pack"><span class="w">Pack </span>+${pack}</span>` : '',
    mark ? markBadge(mark) : '',
  ].join('');
  const cls = ['card', `s-${c.suit}`, mark ? `has-mark m-${mark}` : '', c.risen ? 'is-risen' : '', isCourt(c) ? 'is-court' : '', isJoker(c) ? 'is-joker' : '', hz ? `is-hazard hz-${hz}` : '', o.mini ? 'mini' : '', o.selected ? 'sel' : '', o.dim ? 'dim' : ''].join(' ');
  const suits = { S: 'spades', C: 'clubs', D: 'diamonds', H: 'hearts', J: 'Joker', X: 'hazards' };
  const traits = [isCourt(c) ? 'Court ally, not a weapon or potion' : '', isJoker(c) ? 'Optional bargain: six possible outcomes, or dismiss safely' : '', hz ? `${HAZARDS[hz].name}, a ${CLASS[HAZARDS[hz].suit]} hazard` : '', c.risen ? 'Risen: cannot rise again' : '', pack ? `Pack bonus ${pack}` : '', mark ? `${MARKS[mark].name}: ${markDesc(mark)}` : ''].filter(Boolean);
  const label = `${isJoker(c) ? 'Joker' : hz ? `${lore.name}, strength ${c.v}` : `${rankName(c.v)} of ${suits[c.suit]}, ${lore.name}`}${shown !== c.v ? `, strength ${shown}` : ''}${traits.length ? `, ${traits.join(', ')}` : ''}`;
  return `<${tag} class="${cls}" data-id="${c.id}" ${o.button ?? ''} style="--d:${-((c.id * 0.73) % 3).toFixed(2)}s;--i:${o.i ?? 0}" aria-label="${esc(label)}" ${o.inRoom && o.button ? `aria-pressed="${!!o.selected}"` : ''}>
    <span class="c-rank ${isJoker(c) ? 'joker-rank' : ''}">${isJoker(c) ? 'Jkr' : shown !== c.v ? `<s>${rankName(c.v)}</s>${shown}` : rankName(c.v)}<i>${SYM[hz ? HAZARDS[hz].suit : c.suit]}</i></span>
    <span class="c-art">${artFor(c)}</span>
    ${o.mini ? '' : `<span class="c-name">${lore.name}</span>`}
    ${o.inRoom ? `<span class="c-tip">${tipFor(c)}</span>` : ''}
    <span class="c-badges">${badges}</span>
  </${tag}>`;
}
const backHTML = (c: Card, i: number) => `<button class="card back" data-id="${c.id}" data-act="sel" data-arg="${c.id}" style="--i:${i}" aria-label="Face-down card. Picking it immediately resolves it blind. Monsters use a usable weapon, then a capable ally, then bare hands. A Joker is invoked automatically.">
  <span class="back-eye"></span><span class="c-name">Blind</span></button>`;

/* ---------------- HUD ---------------- */
/** Character-sheet tick boxes: filled for HP you have, red strike for HP lost. */
function pipsHTML(hp: number, max: number, lost: number) {
  let out = '';
  for (let i = 0; i < max; i++) out += `<i class="${i < hp ? 'on' : i < hp + lost ? 'lost' : ''}"></i>`;
  return `<div class="pips" role="img" aria-label="${hp} of ${max} health">${out}</div>`;
}

function routeHTML() {
  const g = G!, floor = (g.depth - 1) * FLOORS.length + g.fi + 1;
  const completed = g.screen === 'cleared' || g.screen === 'shop' || g.screen === 'victory';
  return `<nav class="run-route" aria-label="Run progress"><span class="label">${g.screen === 'starter' ? 'Eight depths · 24 floors' : `Floor ${floor} of ${DEPTHS * FLOORS.length} · ${FLOORS[g.fi]}${completed ? ' cleared' : ''}`}</span>
    <ol>${Array.from({ length: DEPTHS }, (_, i) => `<li class="${i + 1 < g.depth || (i + 1 === g.depth && g.screen === 'victory') ? 'complete' : i + 1 === g.depth ? 'current' : ''}" ${i + 1 === g.depth ? 'aria-current="step"' : ''}><span class="route-number">${i + 1}</span>${i + 1 === g.depth ? `<span class="route-floors" aria-hidden="true">${FLOORS.map((_, fi) => `<i class="${fi < g.fi || (fi === g.fi && completed) ? 'done' : fi === g.fi ? 'here' : ''}"></i>`).join('')}</span>` : ''}<span class="sr-only">${i + 1 < g.depth ? ' cleared' : i + 1 === g.depth ? ', current depth' : ', ahead'}</span></li>`).join('')}</ol></nav>`;
}

function hud() {
  const g = G!, f = g.f;
  const pct = Math.min(100, (f.glory / f.target) * 100);
  return `${routeHTML()}<header class="hud">
    <div class="hud-where">
      <div class="label">Depth ${g.depth}/${DEPTHS}${g.daily ? ' · Daily' : ''}</div>
      <h1 class="illum">${FLOORS[g.fi]}${f.boss ? `<span class="boss-name"> · ${BOSSES[f.boss].name}</span>` : f.omen ? `<span class="boss-name omen-name"> · ${OMENS[f.omen].name}</span>` : ''}</h1>
    </div>
    <div class="hud-glory ${f.cleared ? 'done' : ''}">
      <div class="row"><span class="label">Glory</span><span class="num"><b id="glory-num">${f.glory}</b> / ${f.target}</span></div>
      <div class="ruler" role="img" aria-label="${f.glory} of ${f.target} Glory"><i style="width:${pct}%"></i></div>
    </div>
    <div class="hud-gold"><span class="label">Gold</span><b class="num" id="gold-num">${g.gold}</b></div>
  </header>
  ${f.cleared ? `<div class="banner"><div><b>Target reached.</b> Leave now, or press on: +1 gold for each room you finish. Dying still ends the run.</div>
    ${btn({ act: 'leave', title: 'Leave the floor', sub: 'L', cls: 'primary', kind: 'door', glyph: 'door' })}</div>` : ''}`;
}

function bossRule(b: keyof typeof BOSSES) {
  return b === 'swarm' && G && has(G, 'packrat') ? 'Rooms hold 5 cards. With Pack Rat, resolve 3 and carry 2.' : BOSSES[b].desc;
}

function statusBar() {
  const g = G!, f = g.f, w = f.weapon;
  const lostThisFloor = Math.max(0, g.maxHp - g.hp);
  const fb = f.bonusFury + (has(g, 'trophy') ? Math.floor(f.kills / 4) : 0) + (has(g, 'thorns') ? 2 : 0);
  const weapon = w
    ? `<div class="wslot" id="wslot">${cardHTML(w.card, { mini: true })}
        <div class="wmeta"><span class="label">Fury</span><b class="chain num" id="chain">×${1 + w.chain + fb + (has(g, 'glass') ? 3 : 0)}</b>
        <small>${w.last == null ? 'Fresh: hits anything' : `Next kill ${has(g, 'whetstone') ? '≤' : '<'} ${w.last}`}${keenReady(g) ? ' · Keen edge ready' : ''}</small>
        ${w.trail.length ? `<span class="trail">${w.trail.map(v => `<i>${v}</i>`).join('')}</span>` : ''}</div></div>`
    : `<div class="wslot" id="wslot"><div class="card mini empty-slot" aria-label="No weapon"><span>✕</span></div>
        <div class="wmeta"><span class="label">Bare hands</span><b class="chain num" id="chain">×${1 + fb}</b><small>Full damage</small></div></div>`;
  return `<section class="status">
    <div class="hp" id="hp"><div class="row"><span class="label">Health</span><span class="num"><b id="hp-num">${g.hp}</b>/${g.maxHp}</span></div>
      ${pipsHTML(g.hp, g.maxHp, lostThisFloor)}${has(g, 'thorns') ? `<small class="cap-note">Crown of Thorns: heals stop at ${hpCap(g)}</small>` : ''}</div>
    ${weapon}
    <div class="minis">
      <div class="pile-stat"><span class="label">Dungeon</span><span class="pile" aria-hidden="true"></span><b class="num">${f.draw.length + f.risenQueue.length}</b></div>
      <div><span class="label">Flees</span><b class="num">${f.fleesLeft}</b></div>
      <div><span class="label">Potion</span><b>${has(g, 'blood') ? 'Off' : f.potionUsed ? 'Used' : 'Ready'}</b></div>
    </div>
  </section>${supportHTML()}`;
}

function supportHTML() {
  const g = G!, f = g.f, ally = f.ally;
  return `<section class="support-bar" aria-label="Allies and floor support"><div class="ally-slot" id="ally-slot">${ally ? `${cardHTML(ally.card, { mini: true })}<div><span class="label">Ready ally</span><b>${bestiary(ally.card.suit, ally.card.v).name}</b><span>Power ${ally.power} · ${allyUses(g) > 1 ? `${allyUses(g)} kills left` : 'one kill this floor'}</span></div>` : '<div class="card mini empty-slot" aria-hidden="true"><span>+</span></div><div><span class="label">Ready ally</span><span>None. Recruit a ♦ J, Q or K.</span></div>'}</div><div class="support-stat"><span class="label">Ward</span><b class="num" id="ward-num">${f.ward ?? 0}</b><small>Absorbs damage before HP</small></div><div class="support-stat"><span class="label">Floor Fury bonus</span><b class="num">+${f.bonusFury}</b><small>Added to every kill</small></div></section>`;
}

function actionsHTML() {
  const g = G!, f = g.f;
  const slot = f.room.find(s => s.c.id === sel);
  if (!slot) {
    const n = remaining(g), more = f.draw.length + f.risenQueue.length;
    return `<div class="detail-empty"><b>Pick a card.</b> ${n} more to resolve in this room${more ? `; the last ${carry(g) > 1 ? carry(g) + ' carry' : 'one carries'} over` : ''}.</div>`;
  }
  const c = slot.c, lore = loreOf(c);
  let btns = '', extra = '';
  if (isHazard(c)) {
    const h = hazardPlan(g, c), d = HAZARDS[c.hz], fatal = h.dmg >= g.hp;
    const glyph: Record<HazardKey, GlyphKey> = { trap: 'door', curse: 'flame', affliction: 'flask', rival: 'blade' };
    btns += h.can
      ? btn({ act: 'answer', cls: 'primary', glyph: glyph[c.hz], title: d.answer, sub: `${h.cost} · ${h.valor}×${h.fury} = ${h.glory} Glory` })
      : btn({ act: 'none', disabled: true, glyph: glyph[c.hz], title: `Cannot ${d.answer.toLowerCase()}`, sub: h.why });
    const cost = [h.dmg ? `Take ${h.dmg}` : '', h.blocked ? `ward blocks ${h.blocked}` : '', h.saved ? 'the Phylactery leaves you at 1 HP' : '', h.also, c.hz === 'affliction' ? 'spoils this room’s potion' : ''].filter(Boolean).join(' · ');
    btns += btn({ act: 'endure', cls: [h.can ? '' : 'primary', fatal ? 'fatal' : ''].filter(Boolean).join(' '), glyph: 'fist', title: fatal ? `${d.endure} (fatal)` : d.endure, sub: `${cost || 'No cost'} · no Glory` });
    extra = `<span class="trait">${d.name}, a ${CLASS[d.suit]} ${SYM[d.suit]} hazard. ${d.rule}</span>`;
  } else if (isMon(c)) {
    const weaponReady = canWeapon(g, c), allyReady = canAlly(g, c);
    const preferAlly = allyReady && (!weaponReady || killScore(g, c, true).dmg >= g.hp);
    if (f.weapon) {
      if (weaponReady) {
        const s = killScore(g, c, true), fatal = s.dmg >= g.hp, keen = !withinLimit(g, c);
        btns += btn({ act: 'fight', cls: [preferAlly ? '' : 'primary', fatal ? 'fatal' : ''].filter(Boolean).join(' '), glyph: 'blade', title: fatal ? 'Fight (fatal)' : `Fight with ♦${weaponPower(g)}`, sub: `Take ${s.dmg}${scoreNotes(s)} · ${s.valor}×${s.fury} = ${s.glory} Glory${multNotes(s)}${keen ? ' · spends your Keen edge' : ''}` });
      } else btns += btn({ act: 'none', disabled: true, glyph: 'blade', title: 'Weapon too worn', sub: `Needs ${has(g, 'whetstone') ? 'at most' : 'less than'} ${f.weapon.last} strength; this is ${strength(g, c)}` });
    }
    if (f.ally) {
      if (allyReady) {
        const s = allyScore(g, c);
        btns += btn({ act: 'ally', cls: preferAlly ? 'primary' : '', glyph: 'banner', title: `Send ${bestiary(f.ally.card.suit, f.ally.card.v).name}`, sub: `Take 0 · ${s.valor}×${s.fury} = ${s.glory} Glory${multNotes(s)} · ${allyUses(g) > 1 ? 'one of two strikes' : 'uses your ally'}, keeps weapon chain` });
      } else btns += btn({ act: 'none', disabled: true, glyph: 'banner', title: 'Ally outmatched', sub: `Power ${f.ally.power}; this monster has ${strength(g, c)} strength` });
    }
    const s = killScore(g, c, false), fatal = s.dmg >= g.hp, prim = !weaponReady && !allyReady;
    btns += btn({ act: 'brawl', cls: [prim ? 'primary' : '', fatal ? 'fatal' : ''].filter(Boolean).join(' '), glyph: 'fist', title: fatal ? 'Brawl (fatal)' : 'Brawl', sub: `Take ${s.dmg}${scoreNotes(s)} · ${s.valor}×${s.fury} = ${s.glory}${multNotes(s)} · keeps chain` });
  } else if (isCourt(c)) {
    const effect = courtEffect(g, c);
    if (effect.kind === 'fighter') {
      btns += btn({ act: 'recruit', cls: 'primary', glyph: 'banner', title: `Recruit ${lore.name}`, sub: `Power ${effect.n}. Defeats ${has(g, 'seal') ? 'two monsters' : 'one monster'} at or below that strength, then leaves.${f.ally ? ` Replaces ${bestiary(f.ally.card.suit, f.ally.card.v).name}.` : ' One ready ally at a time.'}` });
      extra = '<span class="trait">Ally kills deal no damage, use no ward, keep your weapon chain, and score without weapon-chain Fury. The ally leaves when you change floors.</span>';
    } else {
      const detail = effect.kind === 'heal' ? `Heal ${Math.min(effect.n, healRoom(g))} HP. Independent of potions, Blood Price and The Leech.` : effect.kind === 'ward' ? `Add ${effect.n} ward. Absorbs incoming combat damage before HP; unused ward lasts this floor.` : `+${effect.n} Fury on every kill for the rest of this floor.`;
      btns += btn({ act: 'support', cls: 'primary', glyph: effect.kind === 'heal' ? 'heart' : effect.kind === 'ward' ? 'shield' : 'flame', title: effect.kind === 'heal' ? 'Accept healing' : effect.kind === 'ward' ? 'Accept ward' : 'Accept blessing', sub: detail });
    }
  } else if (isJoker(c)) {
    btns += btn({ act: 'invoke', cls: 'primary', glyph: 'mask', title: 'Take the bargain', sub: has(g, 'die') ? "Philosopher's Die: one of the three helpful outcomes." : 'One of six outcomes. Three helpful, three harmful. No outcome can kill you directly.' })
      + btn({ act: 'discard', glyph: 'cross', title: 'Dismiss safely', sub: 'Resolve this card with no Joker effect.' });
    extra = `<details class="joker-risk"><summary>Possible outcomes · one in six each</summary><ul>${JOKER_EFFECTS.map(e => `<li><b>${e.name}.</b> ${e.desc}</li>`).join('')}</ul><p>The result is fixed for this Joker, seed and floor. Replaying does not reroll it. Ward does not absorb a Joker’s HP loss.</p></details>`;
  } else if (isWeapon(c)) {
    const kept = f.weapon && has(g, 'quarter') ? Math.floor(f.weapon.chain / 2) : 0, start = (c.serr ? 1 : 0) + kept;
    btns += btn({ act: 'equip', cls: 'primary', glyph: 'hilt', title: `Equip ♦${c.v + g.sigils.D}`, sub: `${f.weapon ? `Drops ♦${f.weapon.card.v}, ${kept ? `keeps half of chain ×${1 + f.weapon.chain}` : `resets chain ×${1 + f.weapon.chain}`}` : 'Your first weapon this floor'}${start ? ` · starts ×${1 + start}` : ''}` });
  } else {
    const sub = has(g, 'blood') ? 'Blood Price: +2 Fury this floor' : f.potionUsed ? (has(g, 'censer') ? 'Already healed this room: burn it for 4 ward' : 'Already healed this room: sell for 2 gold') : `Heal ${Math.min(healAmount(g, c), healRoom(g))} HP${has(g, 'thorns') ? ` (Crown of Thorns caps you at ${hpCap(g)})` : ''}`;
    btns += btn({ act: 'drink', cls: 'primary', glyph: 'flask', title: 'Drink', sub: `${sub}${markOf(c) === 'hallow' ? ` · Hallowed: +${HALLOW_WARD} ward` : ''}` });
  }
  const trait = isMon(c) ? `<span class="trait">${FAMILY[c.suit as 'S' | 'C'].name}: ${c.risen ? 'Already risen: this kill is final.' : has(g, 'phylactery') && c.suit === 'S' ? "Rise: face cards come back once. The Lich's Phylactery raises them at full value." : FAMILY[c.suit as 'S' | 'C'].trait}</span>` : '';
  const m = markOf(c), markLine = m ? `<span class="trait mark-line">${markBadge(m)} ${markDesc(m)}</span>` : '';
  return `<div class="lore"><b>${lore.name}</b> <span class="cap">${lore.caption}</span>${trait}${markLine}</div>
    <div class="btns">${btns}<button class="btn ghosty" data-act="desel" aria-label="Cancel">${GLYPH.cross}</button></div>${extra}`;
}

const scoreNotes = (s: Score) => `${s.blocked ? ` · ward blocks ${s.blocked}` : ''}${s.nail ? " · Martyr's Nail halves it" : ''}${s.saved ? ' · the Phylactery leaves you at 1 HP' : ''}`;
const multNotes = (s: Score) => `${s.dbl ? ' (Duelist ×2)' : ''}${s.bane ? ' (Kingsbane ×2)' : ''}`;

const tierStamp = (t: Tier) => (t === 'common' ? '' : `<span class="tier-stamp">${TIER_NAME[t]}</span>`);
const tagStamps = (k: RelicKey) => `<span class="tags">${RELICS[k].tags.map(t => `<i>${t}</i>`).join('')}</span>`;
/** Name, text, curse and tags for a relic, shared by the ledger, shop, starter screen and codex. */
function relicText(k: RelicKey, h: 'b' | 'h2' | 'h3' = 'b') {
  const r = RELICS[k];
  return `<${h} class="r-name">${r.name}${tierStamp(r.tier)}</${h}><span class="r-desc">${r.desc}</span>${r.curse ? `<span class="r-curse">${r.curse}</span>` : ''}${tagStamps(k)}`;
}

function relicList(sell: boolean) {
  const g = G!;
  if (!g.relics.length) return `<p class="muted">No relics yet. Buy them in the shop between floors (${MAX_RELICS} slots).</p>`;
  return `<div class="relics">${g.relics.map(k => `<div class="relic t-${RELICS[k].tier}" data-relic="${k}"><span class="r-icon">${relicIcon(k)}</span><div>${relicText(k)}
    ${k === 'phylactery' ? `<span class="r-state">${g.phylUsed === g.depth ? 'Spent for this Depth.' : 'Ready.'}</span>` : ''}
    ${sell ? `<button class="link" data-act="sell" data-arg="${k}">Sell for ${Math.floor(RELICS[k].cost / 2)} gold</button>` : ''}</div></div>`).join('')}</div>`;
}

function rulesHTML(open = false) {
  const g = G;
  const weaponRule = g && has(g, 'whetstone') ? 'at or below' : 'below';
  const brawlRule = g && has(g, 'bloodletter') ? 'Bloodletter adds your weapon’s chain to brawl Fury.' : 'Brawling does not add weapon chain to Fury.';
  const potionRule = g && has(g, 'blood') ? 'Blood Price replaces healing and potion sales: every potion adds +2 Fury for this floor.' : 'Only the first potion per room heals; extras sell for 2 gold.';
  return `<details class="rules" ${open ? 'open' : ''}><summary>How to play</summary><ul>
    <li>The dungeon starts with 52 cards: ♠♣ 2–A monsters, ♦ 2–10 weapons, ♥ 2–10 potions, six red court allies and two Jokers. There are no red aces. Each room deals ${roomSize(G)} cards; resolve all but ${carry(G)}, the rest carries into the next room.</li>
    <li>Fighting with a weapon: take (monster − weapon) damage. After a kill, the weapon only hits monsters <i>${weaponRule}</i> its last kill’s strength.</li>
    <li><b>Glory = Valor × Fury.</b> Valor is monster strength plus suit sigils and relic bonuses. Fury starts at 1; weapon chains and some relics add more. Long descending chains score big.</li>
    <li>Brawling takes full damage and keeps your chain. ${brawlRule} Other Fury bonuses still apply.</li>
    <li><b>Undead ♠</b> J–A rise once at half strength, rounded down, in the next room. <b>Beasts ♣</b> get +1 strength per other <i>face-up</i> ♣ still in the room. Pack changes as cards leave; effective strength sets your weapon’s last kill.</li>
    <li>${potionRule} Flee an untouched room, never twice in a row; charges are limited each floor. The Warden blocks fleeing even with Coward’s Cloak.</li>
    <li>Survive to reach the Glory target, then leave or press on for +1 gold per completed room. Dying after the target still ends your run. An empty dungeon after the target leaves automatically. HP heals by half between floors and fully after each Lair.</li>
    <li>♦ J/Q/K recruit one-use allies with power 8/10/12 plus ♦ sigils. One ready ally at a time. Send one against a monster at or below its power for no damage; it keeps your weapon chain and scores without weapon-chain Fury.</li>
    <li>♥ J heals 6 plus ♥ sigils, independently of potions, Blood Price and The Leech. ♥ Q adds 5 ward plus ♥ sigils, absorbing combat damage before HP. ♥ K adds +1 Fury for this floor. Allies, ward and bonus Fury expire when you change floors.</li>
    <li>Jokers offer a six-way bargain: gold, healing or Fury; gold loss, nonlethal HP loss or lost weapon chain. Dismiss one safely instead. Picking a face-down Joker invokes it automatically. Both choices resolve the card.</li>
    <li><b>Marks.</b> A card can carry one mark for the rest of the run. Scrolls in the shop apply Gilded, Honed and Hallowed. Keen, Marked and Echo come only from rare and legendary relics. The codex lists them all.</li>
    <li><b>Hazards.</b> Four cards are not monsters, and each new Depth adds two stronger ones. Every hazard belongs to a suit’s class: Traps ♠ Rogue, Curses ♣ Mage, Afflictions ♥ Cleric, Rivals ♦ Fighter. Answer it for Glory (spend a flee, pay gold, use the room’s potion, or bring enough weapon or ally power) or endure its cost. That suit’s sigil softens it.</li>
    <li><b>Omens.</b> From Depth 2, every Hall and Vault has an omen, a small rule change shown in the shop before you descend. Lairs have bosses.</li>
    <li><b>Training.</b> Each shop offers three permanent upgrades: class sigils, Vigor and Footwork. Each level costs more than the last.</li>
    <li><b>Relics.</b> Five slots. Common relics are sold in every shop. From Depth ${CURIO_DEPTH} the curio case holds one rare or legendary relic; some legendary relics carry a curse.</li>
    <li>The same seed, starter relic and choices reproduce a run. A shared link starts at the beginning; it does not copy your current progress. Daily dungeons use the UTC date.</li>
    <li>Keys: 1–5 pick, Enter acts from the page, B brawl, F flee, L leave, Esc cancel. Focused buttons keep their normal keyboard behavior.</li>
  </ul></details>`;
}

function playHTML() {
  const g = G!, f = g.f;
  const [canF, why] = fleeState(g);
  const cards = f.room.map((s, i) => (s.hidden ? backHTML(s.c, i) : cardHTML(s.c, { inRoom: true, button: `data-act="sel" data-arg="${s.c.id}"`, selected: sel === s.c.id, i }))).join('');
  const lairBoss = BOSSES[g.bosses[g.depth - 1]];
  return `${hud()}${statusBar()}
  ${hintHTML()}<section class="room${f.boss ? ' is-lair' : ''}">
    <div class="roomhead"><div><h2>Room <span class="n">${f.roomNo}</span></h2><span class="muted">${f.boss ? bossRule(f.boss) : f.omen ? `<b class="omen">Omen:</b> ${OMENS[f.omen].desc}` : `Lair ahead: ${lairBoss.name}`}</span></div>
      ${btn({ act: 'flee', cls: 'small', kind: 'door', glyph: 'door', title: 'Flee', sub: why, disabled: !canF })}</div>
    <div class="map"><div class="map-floor" data-room="R${f.roomNo}"><div class="cards" style="--n:${Math.max(4, roomSize(g))}">${cards}</div></div></div>
  </section>
  <section class="detail ${sel ? 'has-sel' : ''}" aria-live="polite">${actionsHTML()}</section>
  <section class="ledger">
    <div><h3>Relics <span class="muted">${g.relics.length} of ${MAX_RELICS}</span></h3>${relicList(false)}${rulesHTML()}</div>
    <div><h3>Ledger</h3><div class="log">${g.log.map(l => `<div>${esc(l)}</div>`).join('')}</div>
      ${seedBox()}</div>
  </section>
  ${!g.bossSeen && f.boss ? bossIntro() : ''}`;
}

function seedBox() {
  const g = G!;
  return `<div class="seedbox"><span class="label">Seed</span><code>${esc(g.seed)}</code>
    <button class="link" data-act="share">Copy link</button> <button class="link" data-act="deck">View deck</button>
    <button class="link" data-act="codex">Codex</button> <button class="link" data-act="quit">Main menu</button>${motionHTML()}${soundHTML()}${shareFeedback()}</div>`;
}

function bossIntro() {
  const b = G!.f.boss!, d = BOSSES[b];
  return `<div class="modal boss-intro" role="dialog" aria-modal="true" tabindex="-1" aria-label="${d.name}"><div class="box">
    <div class="label">Depth ${G!.depth} · Lair</div>
    <div class="boss-art">${bossArt(b)}</div>
    <h2>${d.name}</h2><p class="cap">${d.caption}</p><p class="rule">${bossRule(b)}</p>
    ${btn({ act: 'facboss', cls: 'primary center', title: 'Face it' })}</div></div>`;
}

/* ---------------- screens ---------------- */
function motionHTML() {
  const forced = new URLSearchParams(location.search).has('still');
  return `<label class="motion-setting" for="motion-setting"><span>Motion</span> <select id="motion-setting" data-setting="motion" ${forced ? 'disabled aria-describedby="motion-override"' : ''}><option value="auto" ${motion === 'auto' ? 'selected' : ''}>Device preference</option><option value="reduced" ${motion === 'reduced' ? 'selected' : ''}>Reduced</option></select></label>${forced ? '<span id="motion-override" class="muted">Motion is off for this preview link.</span>' : ''}`;
}

function soundHTML() {
  return `<button class="link sound-toggle" data-act="sound" aria-pressed="${soundOn()}">Sound: ${soundOn() ? 'on' : 'off'}</button>`;
}

/* First-run margin notes. Each shows once, in the order the situation comes up. */
const HINTS: { id: string; when: (g: Game) => boolean; text: string }[] = [
  { id: 'pick', when: g => g.screen === 'play' && g.f.roomNo === 1 && g.f.resolved === 0, text: 'Each room deals four cards. Resolve three of them; the last one carries into the next room. Pick a card to see what it does.' },
  { id: 'weapon', when: g => g.screen === 'play' && !g.f.weapon && g.f.room.some(s => !s.hidden && isWeapon(s.c)), text: 'A ♦ is a weapon. Equip one before you fight: with it a monster only costs its strength minus the weapon’s power.' },
  { id: 'chain', when: g => g.screen === 'play' && !!g.f.weapon && g.f.weapon.last != null, text: 'After a kill your weapon only hits weaker monsters. Kill in falling order: every kill in the chain adds Fury, and Glory is Valor × Fury.' },
  { id: 'potion', when: g => g.screen === 'play' && g.hp < g.maxHp && g.f.room.some(s => !s.hidden && isPotion(s.c)), text: 'Only the first ♥ potion in a room heals. A second one sells for 2 gold.' },
  { id: 'target', when: g => g.screen === 'play' && !g.f.cleared && g.f.glory * 2 >= g.f.target, text: 'Reach the Glory target to unlock the way out. If the dungeon runs out of cards before you do, the run ends.' },
  { id: 'cleared', when: g => g.screen === 'play' && g.f.cleared, text: 'Target reached. Leave for the shop, or stay for 1 gold per room at your own risk.' },
  { id: 'hazard', when: g => g.screen === 'play' && g.f.room.some(x => !x.hidden && x.c.suit === 'X'), text: 'Ochre cards are hazards, not monsters. Each belongs to a class: answer it with that class’s tool for Glory, or endure what it costs.' },
  { id: 'omen', when: g => g.screen === 'play' && !!g.f.omen, text: 'This floor has an omen: a rule change that lasts until you leave. The next floor’s omen is shown at the bottom of every shop.' },
  { id: 'shop', when: g => g.screen === 'shop', text: `Relics bend the rules for the rest of the run, and you can carry five. Scrolls mark a card for good. From Depth ${CURIO_DEPTH} a curio case sells rare relics.` },
];
function currentHint(): string | null {
  if (!G || hints.off) return null;
  return HINTS.find(h => !hints.seen.includes(h.id) && h.when(G!))?.id ?? null;
}
function hintHTML() {
  const id = currentHint(), h = HINTS.find(x => x.id === id);
  if (!h) return '';
  return `<aside class="margin-note" aria-label="Hint"><span class="note-g">${GLYPH.quill}</span><p>${h.text}</p>
    <div class="note-acts"><button class="link" data-act="hint" data-arg="${h.id}">Got it</button> <button class="link" data-act="hintsoff">No more hints</button></div></aside>`;
}

function shareFeedback() {
  return `${toast ? `<span class="toast" role="status">${esc(toast)}</span>` : ''}${shareFallback ? `<label class="share-fallback" for="share-link">Copy this seed link<input id="share-link" type="text" value="${esc(shareFallback)}" readonly></label>` : ''}`;
}

function starterHTML() {
  const g = G!;
  return `<div class="screen starter-screen">${routeHTML()}<div class="label">Seed ${esc(g.seed)}${g.daily ? ' · Daily dungeon' : ''}</div><h1 class="illum">Choose your first relic</h1>
    <p>One free relic for the journey. Your choice shapes the same eight-depth dungeon, and uses one of your five relic slots.</p>
    <div class="starter-grid">${starterChoices(g.seed).map(k => `<article class="starter-offer parch"><span class="r-icon big">${relicIcon(k)}</span><div class="r-body">${relicText(k, 'h2')}</div>${btn({ act: 'starter', arg: k, cls: 'primary', title: `Take ${RELICS[k].name}`, sub: 'Free · one relic slot' })}</article>`).join('')}</div>
    <p class="muted">Same seed, same three offers. Choose the same relic and moves to replay a friend’s run.</p>${seedBox()}</div>`;
}

function titleHTML() {
  const st = loadStats(), save = loadGame(), found = loadCodex();
  const fan = [monsterArt('S', 14), monsterArt('C', 13), weaponArt(10), monsterArt('S', 12), potionArt(9)];
  return `<div class="screen title">
    <div class="fan">${fan.map((a, i) => `<div class="card fan-card" style="--k:${i - 2}"><span class="c-art">${a}</span></div>`).join('')}</div>
    <h1 class="logo"><span class="rubric">U</span>nderdeck</h1>
    <p class="tagline">A Scoundrel roguelike, played on the map.</p>
    <p>Choose a free starting relic, then crawl eight depths and 24 floors of a 56-card dungeon that grows as you descend. Recruit court allies, answer traps, curses, afflictions and rivals, and weigh a Joker’s bargain. Kill monsters in falling order to build weapon chains: Glory is Valor × Fury, and Fury grows with every kill your weapon makes.</p>
    <div class="menu">
      ${sharedSeed ? btn({ act: 'seedrun', arg: sharedSeed, cls: 'primary', glyph: 'stairs', title: `Play shared seed ${sharedSeed}`, sub: 'Someone sent you this dungeon' }) : ''}
      ${save ? btn({ act: 'continue', cls: sharedSeed ? '' : 'primary', glyph: 'stairs', title: 'Continue', sub: `${save.screen === 'starter' ? 'Choosing a relic' : `Depth ${save.depth} ${FLOORS[save.fi]}`} · seed ${esc(save.seed)}` }) : ''}
      ${btn({ act: 'newrun', cls: save || sharedSeed ? '' : 'primary', glyph: 'stairs', title: 'New run', sub: 'Random seed' })}
      ${btn({ act: 'daily', kind: 'notice', title: 'Daily dungeon', sub: `Same seed for everyone today: ${dailySeed()}` })}
      <form class="seedform" data-form="seed"><label for="seed-in" class="label">Play a seed</label>
        <div><input id="seed-in" name="seed" placeholder="e.g. K7Q2ZM" maxlength="12" autocomplete="off" spellcheck="false"><button class="btn small primary" type="submit" data-kind="plate"><span class="btn-t"><b>Go</b></span></button></div></form>
      ${btn({ act: 'codex', glyph: 'book', title: 'Codex', sub: `Relics and marks · ${found.relics.length} of ${Object.keys(RELICS).length} relics found` })}
    </div>
    ${st.runs ? `<p class="muted">Runs ${st.runs} · Wins ${st.wins}${st.best ? ` · Best: Depth ${st.best.depth} ${FLOORS[st.best.fi]}, ${st.best.glory} Glory (seed ${st.best.seed})` : ''}</p>` : ''}
    <div class="run-options">${motionHTML()}${soundHTML()}</div>${rulesHTML(!st.runs)}
    <p class="muted credit">Built on the rules of Scoundrel, the solo card game by Zach Gage and Kurt Bieg. An unofficial fan project.</p>
  </div>`;
}

function clearedHTML() {
  const g = G!, s = g.summary!, nx = nextFloor(g);
  return `<div class="screen">${routeHTML()}
    <div class="label">Depth ${g.depth}</div><h2 class="illum">${FLOORS[g.fi]} cleared</h2>
    <p>${s.glory} Glory against a target of ${s.target}.${has(g, 'thorns') ? ` The Crown of Thorns holds your wounds open: HP ${g.hp}/${g.maxHp}.` : g.fi === 2 ? ' Your wounds close: HP restored to full.' : ` You patch up half your wounds: HP ${g.hp}/${g.maxHp}.`}</p>
    <div class="rewards">${s.lines.map(l => `<div class="stat"><span>${l[0]}</span><span class="num">+${l[1]}</span></div>`).join('')}
      <div class="stat total"><span>Gold earned</span><span class="num">+${s.total}</span></div></div>
    <p class="muted">Next: Depth ${nx.d} ${FLOORS[nx.fi]}, target ${floorTarget(nx.d, nx.fi)} Glory.</p>
    <div>${btn({ act: 'shop', cls: 'primary center', kind: 'door', glyph: 'door', title: 'Enter the shop' })}</div>
  </div>`;
}

function shopHTML() {
  const g = G!, sh = g.shop!, nx = nextFloor(g);
  const nb = BOSSES[g.bosses[nx.d - 1]], nextOmen = floorOmen(g.seed, nx.d, nx.fi);
  const full = g.relics.length >= MAX_RELICS;
  const offer = (o: typeof sh.relics[number], i: number) => {
    const r = RELICS[o.k], ok = !o.sold && g.gold >= r.cost && !full;
    return `<div class="offer relic-offer parch t-${r.tier} ${o.sold ? 'sold' : ''}"><span class="r-icon big">${relicIcon(o.k)}</span><div class="r-body">${relicText(o.k, 'h3')}</div>
      ${btn({ act: 'buyr', arg: i, kind: 'tag', cls: ok ? 'primary' : '', disabled: !ok, title: o.sold ? 'Sold' : full ? 'Slots full' : g.gold < r.cost ? `Need ${r.cost - g.gold} more gold` : 'Buy', price: o.sold ? undefined : r.cost })}</div>`;
  };
  const shelf = sh.relics.map((o, i) => (o.curio ? '' : offer(o, i))).join('');
  const curioAt = sh.relics.findIndex(o => o.curio);
  return `${routeHTML()}<header class="hud shop-hud"><div class="hud-where"><div class="label">Between floors</div><h1 class="illum">The Fence’s Stall</h1></div>
    <div class="hud-gold"><span class="label">Gold</span><b class="num">${g.gold}</b></div>
    <div class="shop-stats label">HP ${g.hp}/${g.maxHp} · Deck ${g.deck.length} · Sigils ${(['S', 'C', 'D', 'H'] as const).map(k => `${SYM[k]}${g.sigils[k]}`).join(' ')}</div></header>
  ${hintHTML()}
  <div class="section-h"><h2>Relics</h2><span class="label">${g.relics.length}/${MAX_RELICS} slots</span></div>
  <div class="shopgrid">${shelf || '<p class="muted">You own every common relic.</p>'}</div>
  ${curioAt >= 0 ? `<div class="curio"><div class="curio-h"><h2>The curio case</h2><span class="label">One rare or legendary relic, restocked with each shop and reroll</span></div>${offer(sh.relics[curioAt], curioAt)}</div>`
    : nx.d < CURIO_DEPTH ? `<p class="muted curio-locked">The curio case is locked until Depth ${CURIO_DEPTH}. It holds rare and legendary relics.</p>` : ''}
  ${sh.ups?.length ? `<div class="section-h"><h2>Training</h2><span class="label">Permanent upgrades · prices rise with each level</span></div>
  <div class="shopgrid training">${sh.ups.map((o, i) => {
    const d = UPGRADES[o.k], cost = upCost(g, o.k), lvl = upLevel(g, o.k), ok = !o.sold && g.gold >= cost;
    return `<div class="offer upgrade ${d.suit ? `up-${d.suit}` : `up-${o.k}`} ${o.sold ? 'sold' : ''}"><span class="up-emblem" aria-hidden="true">${d.suit ? SYM[d.suit] : o.k === 'vigor' ? GLYPH.heart : GLYPH.door}</span>
      <h3>${d.name}</h3><span class="up-level label">${d.suit ? `${CLASS[d.suit]} · ` : ''}Level ${lvl}${d.max ? ` of ${d.max}` : ''}</span><p>${d.desc}</p>
      ${btn({ act: 'buyu', arg: i, kind: 'tag', cls: ok ? 'primary' : '', disabled: !ok, title: o.sold ? 'Trained' : g.gold < cost ? `Need ${cost - g.gold} more gold` : 'Train', price: o.sold ? undefined : cost })}</div>`;
  }).join('')}</div>` : ''}
  <div class="section-h"><h2>Goods</h2>${btn({ act: 'reroll', cls: 'small', kind: 'tag', glyph: 'dice', title: 'Reroll', price: sh.reroll, disabled: g.gold < sh.reroll })}</div>
  <div class="shopgrid">${sh.goods.map((gd, i) => {
    const hpFull = gd.k === 'tonic' && g.hp >= hpCap(g);
    const ok = !gd.sold && g.gold >= gd.cost && !hpFull;
    const family = ['gild', 'hone', 'hallow', 'purge'].includes(gd.k) ? 'scroll' : ['armory', 'apoth'].includes(gd.k) ? 'crate' : gd.k;
    const emblem = gd.k === 'sigil' && gd.suit ? `<span class="good-art suit-${gd.suit}">${GOOD_ART.sigil}<i>${SYM[gd.suit]}</i></span>` : `<span class="good-art">${GOOD_ART[gd.k]}</span>`;
    return `<div class="offer good gf-${family} g-${gd.k} ${gd.sold ? 'sold' : ''}">${emblem}<h3>${gd.name}</h3><p>${gd.desc}</p>
      ${btn({ act: 'buyg', arg: i, kind: 'tag', cls: ok ? 'primary' : '', disabled: !ok, title: gd.sold ? 'Sold' : hpFull ? 'Health is full' : 'Buy', price: gd.sold ? undefined : gd.cost })}</div>`;
  }).join('')}</div>
  <div class="section-h"><h2>Your relics</h2><button class="link" data-act="deck">View deck</button></div>
  ${relicList(true)}
  <div class="next">
    <div><div class="label">Next floor</div><h3>Depth ${nx.d} ${FLOORS[nx.fi]} · ${floorTarget(nx.d, nx.fi)} Glory${nextOmen === 'taxman' ? ' +15%' : ''}</h3>
      <div class="muted">${nx.fi === 2 ? `<b class="bad">${nb.name}</b>: ${bossRule(g.bosses[nx.d - 1])}` : `${nextOmen ? `<b class="bad">Omen, ${OMENS[nextOmen].name}</b>: ${OMENS[nextOmen].desc}` : `Lair boss this depth: ${nb.name}`}`}</div></div>
    ${btn({ act: 'leaveshop', cls: 'primary center', kind: 'door', glyph: 'stairs', title: 'Descend' })}
  </div>`;
}

/** A few plain lines that sum up a finished run, for pasting anywhere. */
function runCardText(g: Game) {
  const win = g.screen === 'victory';
  return [
    `Underdeck · seed ${g.seed}${g.daily ? ' · Daily dungeon' : ''}`,
    win ? `Reached the bottom: all ${DEPTHS} depths · ${g.totalGlory} Glory` : `Fell on Depth ${g.depth}, ${FLOORS[g.fi]} · ${g.totalGlory} Glory`,
    ...(win ? [] : [`${g.cause}.`]),
    `Relics: ${g.relics.length ? g.relics.map(k => RELICS[k].name).join(', ') : 'none'}`,
    `${shareBase()}#seed-${g.seed}`,
  ].join('\n');
}

function endHTML(win: boolean) {
  const g = G!, marked = g.deck.filter(c => markOf(c)).length;
  const rows: [string, string][] = [
    ['Seed', esc(g.seed) + (g.daily ? ' · Daily' : '')],
    [win ? 'Cleared' : 'Reached', win ? `All ${DEPTHS} depths, ${DEPTHS * FLOORS.length} floors` : `Depth ${g.depth}, ${FLOORS[g.fi]} (floor ${(g.depth - 1) * FLOORS.length + g.fi + 1} of ${DEPTHS * FLOORS.length})`],
    ['Total Glory', String(g.totalGlory)],
    ['Gold in hand', String(g.gold)],
    ['Marked cards', String(marked)],
  ];
  return `<div class="screen end ${win ? 'charter' : 'obituary'}">${routeHTML()}
    <article class="notice-sheet">
      <span class="sheet-stamp" aria-hidden="true">${win ? 'Charter' : 'Deceased'}</span>
      <p class="tagline">${win ? 'Charter of the deep' : 'Notice of a delver lost'}</p>
      <h1 class="logo">${win ? '<span class="rubric">Y</span>ou reached the bottom' : '<span class="rubric">F</span>allen'}</h1>
      <p>${win ? `All ${DEPTHS} depths cleared. The map is yours to sign.` : `${esc(g.cause)} on Depth ${g.depth}, ${FLOORS[g.fi]}.`}</p>
      <dl class="sheet-rows">${rows.map(r => `<div><dt>${r[0]}</dt><dd class="num">${r[1]}</dd></div>`).join('')}</dl>
      ${g.relics.length ? `<div class="sheet-relics"><div class="label">Relics carried</div><div class="relic-row">${g.relics.map(k => `<span class="r-icon t-${RELICS[k].tier}" title="${esc(RELICS[k].name)}">${relicIcon(k)}</span>`).join('')}</div><p class="muted">${g.relics.map(k => RELICS[k].name).join(' · ')}</p></div>` : ''}
    </article>
    <div class="menu">
      ${btn({ act: 'seedrun', arg: g.seed, cls: 'primary', glyph: 'stairs', title: `Try seed ${g.seed} again` })}
      ${btn({ act: 'newrun', glyph: 'stairs', title: 'New random run' })}
      ${btn({ act: 'copycard', glyph: 'quill', title: 'Copy run card', sub: 'Seed, depth, Glory and relics as text' })}
      ${btn({ act: 'share', kind: 'notice', title: 'Copy link to this seed', sub: 'Challenge a friend' })}
    </div>${shareFeedback()}
    ${cardFallback ? `<label class="share-fallback" for="run-card">Copy this run card<textarea id="run-card" rows="5" readonly>${esc(cardFallback)}</textarea></label>` : ''}
    <p><button class="link" data-act="codex">Open the codex</button></p>
  </div>`;
}

function codexHTML() {
  const found = loadCodex(), keys = Object.keys(RELICS) as RelicKey[];
  const tier = (t: Tier) => {
    const ks = keys.filter(k => RELICS[k].tier === t);
    return `<h3>${TIER_NAME[t]} relics <span class="muted">${RELICS[ks[0]].cost === Math.max(...ks.map(k => RELICS[k].cost)) ? `${RELICS[ks[0]].cost}` : `${Math.min(...ks.map(k => RELICS[k].cost))} to ${Math.max(...ks.map(k => RELICS[k].cost))}`} gold · found ${ks.filter(k => found.relics.includes(k)).length} of ${ks.length}</span></h3>
      <div class="codex-grid">${ks.map(k => `<div class="relic t-${t} ${found.relics.includes(k) ? 'found' : 'unfound'}"><span class="r-icon">${relicIcon(k)}</span><div>${relicText(k)}<span class="r-state">${found.relics.includes(k) ? 'Found' : 'Not yet found'} · ${RELICS[k].cost} gold</span></div></div>`).join('')}</div>`;
  };
  return `<div class="modal" role="dialog" aria-modal="true" tabindex="-1" aria-label="Codex"><div class="box codex"><h2 class="illum">Codex</h2>
    <p class="muted">Every relic and mark in the dungeon. Common relics are sold in every shop; rare and legendary ones appear in the curio case from Depth ${CURIO_DEPTH}.</p>
    <h3>Marks <span class="muted">one per card, for the rest of the run</span></h3>
    <div class="codex-marks">${(Object.keys(MARKS) as Mark[]).map(m => `<div class="${found.marks.includes(m) ? 'found' : 'unfound'}">${markBadge(m)}<span><b>${MARKS[m].on}.</b> ${MARKS[m].desc}</span><small>From: ${MARKS[m].source}</small></div>`).join('')}</div>
    ${tier('common')}${tier('rare')}${tier('legendary')}
    ${btn({ act: 'closemodal', title: 'Close' })}</div></div>`;
}

function modalHTML() {
  if (modal === 'codex') return codexHTML();
  if (!G) return '';
  const sorted = [...G.deck].sort((a, b) => 'SCDHJX'.indexOf(a.suit) - 'SCDHJX'.indexOf(b.suit) || b.v - a.v);
  if (picker != null && G.screen === 'shop') {
    const gd = G.shop?.goods[picker];
    if (!gd || !needsPick(gd)) return '';
    const p = PICKERS[gd.k];
    return `<div class="modal" role="dialog" aria-modal="true" tabindex="-1" aria-label="${p.title}"><div class="box"><h2>${p.title}</h2>
      <div class="grid">${sorted.map(c => cardHTML(c, { mini: true, dim: !p.ok(c), button: `data-act="pick" data-arg="${c.id}" ${p.ok(c) ? '' : 'disabled'}` })).join('')}</div>
      ${btn({ act: 'cancelpick', title: 'Cancel' })}</div></div>`;
  }
  if (modal === 'deck') {
    return `<div class="modal" role="dialog" aria-modal="true" tabindex="-1" aria-label="Your deck"><div class="box"><h2>Your deck · ${G.deck.length} cards</h2>
      <p class="muted">${(['S', 'C', 'D', 'H', 'J', 'X'] as const).map(k => `${k === 'J' ? 'Jokers' : k === 'X' ? 'Hazards' : SYM[k]} ${G!.deck.filter(c => c.suit === k).length}`).join(' · ')}</p>
      <div class="grid">${sorted.map(c => cardHTML(c, { mini: true })).join('')}</div>
      ${btn({ act: 'closemodal', title: 'Close' })}</div></div>`;
  }
  return '';
}

/* ---------------- render and focus ---------------- */
interface FocusToken { act?: string; arg?: string; id?: string }
let renderedOverlay: Overlay = null;
let returnFocus: FocusToken | null = null;
let renderedScreen = '';

function overlay(): Overlay {
  if (picker != null && G?.screen === 'shop') return 'picker';
  if (modal) return modal;
  if (G?.screen === 'play' && !G.bossSeen && G.f.boss) return 'boss';
  return null;
}
function captureFocus(): FocusToken | null {
  const el = document.activeElement as HTMLElement | null;
  if (!el || !$app.contains(el)) return null;
  if (el.id) return { id: el.id };
  if (el.dataset.act) return { act: el.dataset.act, arg: el.dataset.arg };
  return null;
}
function restoreFocus(token: FocusToken | null): boolean {
  if (!token) return false;
  const el = token.id ? Array.from($app.querySelectorAll<HTMLElement>('[id]')).find(e => e.id === token.id)
    : Array.from($app.querySelectorAll<HTMLElement>('[data-act]')).find(e => e.dataset.act === token.act && e.dataset.arg === token.arg);
  if (!el || el.closest('[inert]') || (el as HTMLButtonElement).disabled) return false;
  el.focus({ preventScroll: true });
  return document.activeElement === el;
}
function focusHeading() {
  const h = q<HTMLElement>('h1, h2');
  if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
}
function updateBarHeight() {
  const detail = q('.detail');
  const height = G?.screen === 'play' && matchMedia('(max-width: 700px)').matches ? detail?.getBoundingClientRect().height ?? 0 : 0;
  $app.style.setProperty('--bar-h', `${Math.ceil(height)}px`);
}
function render() {
  const focused = captureFocus(), nextOverlay = overlay(), screen = G?.screen ?? 'title';
  if (nextOverlay && !renderedOverlay) returnFocus = focused;
  let h = '';
  if (!G) h = titleHTML();
  else if (G.screen === 'starter') h = starterHTML();
  else if (G.screen === 'play') h = playHTML();
  else if (G.screen === 'cleared') h = clearedHTML();
  else if (G.screen === 'shop') h = shopHTML();
  else h = endHTML(G.screen === 'victory');
  $app.innerHTML = h + modalHTML();
  $app.dataset.screen = screen;
  // The page ages as the run descends; lairs are ruled in red. See DESIGN.md.
  const root = document.documentElement as HTMLElement | undefined;
  if (root?.dataset) { root.dataset.depth = String(G?.depth ?? 0); root.dataset.lair = String(!!G && G.screen === 'play' && !!G.f.boss); }
  if (G) recordFound(G.relics, [...G.deck, ...(G.f?.room ?? []).map(s => s.c)].map(markOf).filter((m): m is Mark => !!m));
  const dialog = q<HTMLElement>('.modal');
  if (dialog) {
    for (const child of Array.from($app.children)) if (child !== dialog && !child.contains(dialog)) child.setAttribute('inert', '');
    if (!renderedOverlay || !restoreFocus(focused)) dialog.focus({ preventScroll: true });
  } else if (renderedOverlay) {
    if (renderedScreen !== screen || !restoreFocus(returnFocus)) focusHeading();
    returnFocus = null;
  } else if (renderedScreen !== screen) focusHeading();
  else if (!restoreFocus(focused) && screen === 'play') {
    // A resolved action or blind card no longer exists. Keep keyboard play in the room.
    q<HTMLButtonElement>('.room button.card')?.focus({ preventScroll: true });
  }
  renderedOverlay = nextOverlay;
  renderedScreen = screen;
  barObserver?.disconnect();
  const detail = q('.detail');
  if (detail && typeof ResizeObserver !== 'undefined') {
    barObserver ??= new ResizeObserver(updateBarHeight);
    barObserver.observe(detail);
  }
  updateBarHeight();
  if (G?.screen === 'play') dealIn();
}

/** Animate cards that weren't on the table last render. */
function dealIn() {
  const els = Array.from($app.querySelectorAll<HTMLElement>('.room .card'));
  let k = 0;
  for (const el of els) {
    const id = Number(el.dataset.id);
    if (seenIds.has(id)) continue;
    const risen = el.classList.contains('is-risen');
    anim(el, risen
      ? [{ opacity: 0, transform: 'translateY(40px) scale(.85)', filter: 'blur(6px) brightness(2)' }, { opacity: 1, transform: 'none', filter: 'none' }]
      : [{ opacity: 0, transform: 'translateY(-36px) rotateY(85deg) rotate(-4deg)' }, { opacity: 1, transform: 'none' }],
      { duration: risen ? 700 : 420, delay: k++ * 80, easing: 'cubic-bezier(.2,.8,.3,1.1)', fill: 'backwards' });
  }
  seenIds = new Set(els.map(e => Number(e.dataset.id)));
}

function persist() {
  if (!G) return;
  if (G.screen === 'dead' || G.screen === 'victory') clearSave();
  else saveGame(G);
}

/* ---------------- action animations ---------------- */
function setBusy(value: boolean) {
  busy = value;
  $app.setAttribute('aria-busy', String(value));
}
function recordTerminal() {
  if (G?.screen === 'dead' || G?.screen === 'victory') recordRun(G);
}
async function doResolve(id: number, mode?: Mode) {
  if (!G || busy || G.screen !== 'play' || overlay()) return;
  const slot = G.f.room.find(s => s.c.id === id);
  if (!slot) return;
  setBusy(true);
  try {
    const cardEl = q(`.room .card[data-id="${id}"]`);
    const rect = cardEl?.getBoundingClientRect();
    const before = { glory: G.f.glory, gold: G.gold, hp: G.hp, chain: G.f.weapon?.chain ?? -1, cleared: G.f.cleared };
    if (slot.hidden && cardEl) {
      await anim(cardEl, [{ transform: 'rotateY(0)' }, { transform: 'rotateY(90deg)' }], { duration: 180, easing: 'ease-in' });
      cardEl.outerHTML = cardHTML(slot.c, { inRoom: true });
      const fresh = q(`.room .card[data-id="${id}"]`);
      await anim(fresh, [{ transform: 'rotateY(-90deg)' }, { transform: 'rotateY(0)' }], { duration: 200, easing: 'ease-out' });
      await wait(250);
    }
    const target = q(`.room .card[data-id="${id}"]`);
    const ev = resolve(G, id, mode);
    recordTerminal();
    persist(); // Commit the move before waiting on any visual effect.
    await preAnimate(ev, target);
    sel = null;
    render();
    postAnimate(ev, rect, before);
  } catch (err) {
    console.error('Could not finish the action animation', err);
    sel = null;
    persist();
    render();
  } finally {
    setBusy(false);
    if (G?.screen === 'play' && !overlay() && !$app.contains(document.activeElement))
      q<HTMLButtonElement>('.room button.card')?.focus({ preventScroll: true });
  }
}

async function preAnimate(ev: Ev[], cardEl: HTMLElement | null) {
  if (!cardEl) return;
  const wslot = q('#wslot .card');
  if (!ev.length) { await anim(cardEl, [{ opacity: 1 }, { transform: 'translateY(24px)', opacity: 0 }], { duration: 240, fill: 'forwards' }); return; }
  for (const e of ev) {
    if (e.t === 'kill') {
      if (e.weapon && wslot) {
        const a = wslot.getBoundingClientRect(), b = cardEl.getBoundingClientRect();
        const dx = (b.left - a.left) * 0.55, dy = (b.top - a.top) * 0.55;
        void anim(wslot, [
          { transform: 'none' },
          { transform: `translate(${dx}px, ${dy}px) rotate(-30deg) scale(1.15)`, offset: 0.45 },
          { transform: `translate(${dx * 1.05}px, ${dy * 1.05}px) rotate(25deg) scale(1.15)`, offset: 0.6 },
          { transform: 'none' },
        ], { duration: 560, easing: 'cubic-bezier(.5,0,.3,1)' });
        await wait(230);
        void slash(cardEl, 'blade');
      } else {
        if (e.ally) {
          const allyEl = q('#ally-slot .card');
          if (allyEl) void pulse(allyEl, 1.2);
          void slash(cardEl, 'blade');
        } else void slash(cardEl, 'fist');
      }
      cardEl.classList.add('hit');
      await anim(cardEl, [
        { transform: 'none', filter: 'none' },
        { transform: 'translateX(10px) rotate(4deg)', filter: 'brightness(1.6)', offset: 0.15 },
        { transform: 'translateX(-6px) rotate(-3deg)', filter: 'none', offset: 0.35 },
        { transform: 'translateY(40px) rotate(12deg) scale(.9)', opacity: 0 },
      ], { duration: 520, easing: 'ease-in', fill: 'forwards' });
      if (e.dmg > 0) void shake(q('#hp'), 5);
    } else if (e.t === 'equip') {
      const slotEl = q('#wslot .card');
      if (slotEl) await fly(cardEl, slotEl, 440);
    } else if (e.t === 'ally') {
      const allyEl = q('#ally-slot .card');
      if (allyEl) await fly(cardEl, allyEl, 420);
    } else if (e.t === 'heal' || e.t === 'fury' || e.t === 'ward') {
      const hp = q('#hp');
      await anim(cardEl, [
        { transform: 'none', opacity: 1, filter: 'none' },
        { transform: 'translateY(-20px) scale(1.05)', opacity: 1, filter: 'brightness(1.15)', offset: 0.4 },
        { transform: 'translateY(-60px) scale(.6)', opacity: 0 },
      ], { duration: 520, easing: 'ease-in', fill: 'forwards' });
      void pulse(hp, 1.04);
    } else if (e.t === 'hazard') {
      await anim(cardEl, e.answered ? [{ transform: 'none', opacity: 1 }, { transform: 'translateY(-26px) rotate(-6deg) scale(.8)', opacity: 0 }] : [{ transform: 'none', opacity: 1 }, { transform: 'scale(1.12)', opacity: 1, offset: 0.35 }, { transform: 'translateY(20px) scale(.9)', opacity: 0 }], { duration: 420, fill: 'forwards' });
    } else if (e.t === 'wild') {
      await anim(cardEl, [{ transform: 'rotate(-5deg)', opacity: 1 }, { transform: 'rotate(6deg) translateY(-16px)', opacity: .8 }, { transform: 'translateY(-38px) scale(.8)', opacity: 0 }], { duration: 520, easing: 'ease-in', fill: 'forwards' });
    } else if (e.t === 'gold' && !ev.some(x => x.t === 'kill' || x.t === 'heal' || x.t === 'fury' || x.t === 'equip' || x.t === 'ally' || x.t === 'ward' || x.t === 'wild' || x.t === 'hazard')) {
      await anim(cardEl, [{ transform: 'none', opacity: 1 }, { transform: 'translateY(-30px) scale(.7)', opacity: 0 }], { duration: 380, fill: 'forwards' });
    }
  }
}

function postAnimate(ev: Ev[], rect: DOMRect | undefined, before: { glory: number; gold: number; hp: number; chain: number; cleared: boolean }) {
  if (!G) return;
  const at = rect ? center(rect) : { x: innerWidth / 2, y: innerHeight / 3 };
  let delay = 0;
  cueFor(ev);
  for (const e of ev) {
    if (e.t === 'relic') {
      const el = q(`.relic[data-relic="${e.k}"] .r-icon`);
      void anim(el, [{ transform: 'scale(1) rotate(0)' }, { transform: 'scale(1.5) rotate(-8deg)', offset: 0.3 }, { transform: 'scale(1) rotate(0)' }], { duration: 520, easing: 'cubic-bezier(.2,.8,.3,1.2)' });
      el?.closest('.relic')?.classList.add('fired');
    }
    if (e.t === 'mark') popup(MARKS[e.mark].name, e.mark === 'gild' ? 'gold' : 'info', at.x, at.y - 34, delay + 260);
    if (e.t === 'echo') popup('Echo', 'info', at.x, at.y + 50, delay + 300);
    if (e.t === 'hazard') {
      popup(e.answered ? `${HAZARDS[e.kind].answer}: +${e.glory}` : e.dmg ? `−${e.dmg} HP` : HAZARDS[e.kind].endure, e.answered ? 'glory' : 'hurt', at.x, at.y, delay);
      if (!e.answered && e.dmg) shake(q('#hp'));
    }
    if (e.t === 'kill') {
      if (e.dmg > 0) { popup(`−${e.dmg}`, 'hurt', at.x - 30, at.y + 20, delay); }
      if (e.glory) { popup(`+${e.glory}${e.dbl ? ' ×2' : ''}`, 'glory', at.x + 20, at.y - 10, delay + 120); }
      if (e.dmg >= 6) void shake($app, Math.min(14, e.dmg));
      delay += 160;
    }
    if (e.t === 'ally') popup(`Ally ready · ${e.power}`, 'glory', at.x, at.y, delay);
    if (e.t === 'ward') popup(`+${e.n} ward`, 'glory', at.x, at.y, delay);
    if (e.t === 'wild') { popup(e.name, e.good ? 'glory' : 'hurt', innerWidth / 2, at.y, delay); popup(e.text, 'info', innerWidth / 2, at.y + 42, delay + 180); }
    if (e.t === 'kill' && e.ally) popup(G.f.ally ? 'One strike left' : 'Ally spent', 'info', at.x, at.y + 50, delay + 240);
    if (e.t === 'heal') popup(`+${e.n} HP`, 'heal', at.x, at.y, delay);
    if (e.t === 'fury') popup(`+${e.n} Fury`, 'glory', at.x, at.y, delay);
    if (e.t === 'gold') popup(`+${e.n} gold`, 'gold', at.x, at.y + 30, delay + 200);
    if (e.t === 'break') popup('Weapon broke', 'hurt', at.x, at.y + 50, delay + 300);
    if (e.t === 'rise') popup('It will rise…', 'info', at.x, at.y + 50, delay + 300);
    if (e.t === 'target') {
      void anim(q('.banner'), [{ opacity: 0, transform: 'translateY(-12px) scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 500, easing: 'cubic-bezier(.2,.8,.3,1.2)' });
      void pulse(q('.hud-glory'), 1.06);
    }
  }
  if (G.screen !== 'play') return;
  countUp(q('#glory-num'), before.glory, G.f.glory);
  countUp(q('#gold-num'), before.gold, G.gold);
  countUp(q('#hp-num'), before.hp, G.hp);
  const chain = G.f.weapon?.chain ?? -1;
  if (chain > before.chain && chain > 0) void pulse(q('#chain'), 1.5);
  if (G.hp < before.hp) void shake(q('.pips'), 4);
}

/** One sound per move: the most telling event wins. */
function cueFor(ev: Ev[]) {
  const t = (k: Ev['t']) => ev.some(e => e.t === k);
  const kill = ev.find((e): e is Extract<Ev, { t: 'kill' }> => e.t === 'kill');
  if (t('dead')) return play('fall');
  if (G?.screen === 'victory') return play('win');
  const hzEv = ev.find((e): e is Extract<Ev, { t: 'hazard' }> => e.t === 'hazard');
  if (t('target')) play('target');
  else if (hzEv) play(hzEv.answered ? 'stamp' : 'hurt');
  else if (kill) { play(kill.weapon || kill.ally ? 'blade' : 'fist'); if (kill.dmg > 0) setTimeout(() => play('hurt'), 140); }
  else if (t('heal')) play('heal');
  else if (t('ward') || t('fury')) play('ward');
  else if (t('equip') || t('ally')) play('stamp');
  else if (t('gold')) play('coin');
  else play('tick');
  if (kill && t('gold')) setTimeout(() => play('coin'), 320);
}

async function doFlee() {
  if (!G || busy || G.screen !== 'play' || overlay() || !fleeState(G)[0]) return;
  setBusy(true);
  try {
    const els = Array.from($app.querySelectorAll('.room .card'));
    flee(G); sel = null; persist(); play('flee');
    await Promise.all(els.map((el, i) => anim(el, [{ transform: 'none', opacity: 1 }, { transform: 'translateY(50px) rotate(6deg)', opacity: 0 }], { duration: 300, delay: i * 50, fill: 'forwards', easing: 'ease-in' })));
    render();
  } catch (err) { console.error('Could not finish fleeing animation', err); render(); }
  finally { setBusy(false); }
}

/* ---------------- runs + sharing ---------------- */
function resetTransient() {
  sel = null; picker = null; modal = null; seenIds = new Set(); toast = ''; shareFallback = ''; cardFallback = '';
  clearTimeout(toastTimer);
}
function startRun(seed: string, daily = false) {
  G = newGame(seed, daily, true);
  resetTransient(); sharedSeed = null;
  try { history.replaceState(null, '', `#seed-${seed}`); } catch { /* sandboxed frames */ }
  persist(); render();
  window.scrollTo(0, 0);
}
/** Where a seed link points. A hosted copy that runs in a frame sets VITE_SHARE_BASE, because its own address is not the page people open. */
function shareBase() {
  return import.meta.env.VITE_SHARE_BASE || `${location.origin}${location.pathname}`;
}
async function share() {
  if (!G) return;
  const run = G;
  const url = `${shareBase()}#seed-${run.seed}`;
  clearTimeout(toastTimer);
  let copied = false;
  try { await navigator.clipboard.writeText(url); copied = true; } catch { /* Display a selectable link below. */ }
  if (G !== run) return;
  toast = copied ? 'Link copied. Choose the same starter relic to replay this run.' : 'Clipboard unavailable. Select and copy the link below.';
  shareFallback = copied ? '' : url;
  if (busy) return;
  render();
  if (!copied) {
    const input = q<HTMLInputElement>('#share-link');
    input?.focus(); input?.select();
  } else toastTimer = setTimeout(() => { if (G === run) { toast = ''; if (!busy) render(); } }, 4500);
}
async function copyCard() {
  if (!G) return;
  const run = G, text = runCardText(run);
  clearTimeout(toastTimer);
  let copied = false;
  try { await navigator.clipboard.writeText(text); copied = true; } catch { /* Show the text to select instead. */ }
  if (G !== run) return;
  toast = copied ? 'Run card copied.' : 'Clipboard unavailable. Select and copy the run card below.';
  cardFallback = copied ? '' : text; shareFallback = '';
  render();
  if (!copied) { const box = q<HTMLTextAreaElement>('#run-card'); box?.focus(); box?.select(); }
  else toastTimer = setTimeout(() => { if (G === run) { toast = ''; if (!busy) render(); } }, 4500);
}
function applyMotion() {
  if (motion === 'reduced' || new URLSearchParams(location.search).has('still')) document.documentElement.dataset.motion = 'off';
  else delete document.documentElement.dataset.motion;
}

/* ---------------- input ---------------- */
function act(a: string, arg?: string) {
  if (!actionAllowed(G?.screen ?? 'title', overlay(), a, busy)) return;
  switch (a) {
    case 'newrun': return startRun(randomSeed());
    case 'daily': return startRun(dailySeed(), true);
    case 'seedrun': return startRun(arg!);
    case 'continue': { const s = loadGame(); if (s) { G = s; resetTransient(); render(); } return; }
    case 'codex': modal = 'codex'; play('tick'); render(); return;
    case 'closemodal': modal = null; render(); return;
    case 'sound': setSound(!soundOn()); render(); return;
    case 'hint': if (arg && !hints.seen.includes(arg)) { hints.seen.push(arg); saveHints(hints); } render(); return;
    case 'hintsoff': hints.off = true; saveHints(hints); render(); return;
    case 'copycard': void copyCard(); return;
  }
  if (!G) return;
  switch (a) {
    case 'starter': if (!chooseStarter(G, arg as RelicKey)) return; resetTransient(); window.scrollTo(0, 0); play('stamp'); break;
    case 'sel': {
      const s = G.f.room.find(x => x.c.id === Number(arg));
      if (!s) return;
      if (s.hidden) { void doResolve(s.c.id); return; }
      sel = sel === s.c.id ? null : s.c.id;
      play('tick');
      break;
    }
    case 'desel': sel = null; break;
    case 'fight': if (sel != null) void doResolve(sel, 'weapon'); return;
    case 'ally': if (sel != null) void doResolve(sel, 'ally'); return;
    case 'discard': if (sel != null) void doResolve(sel, 'discard'); return;
    case 'recruit': case 'support': case 'invoke': if (sel != null) void doResolve(sel); return;
    case 'brawl': if (sel != null) void doResolve(sel, 'brawl'); return;
    case 'equip': case 'drink': if (sel != null) void doResolve(sel); return;
    case 'answer': if (sel != null) void doResolve(sel, 'answer'); return;
    case 'endure': if (sel != null) void doResolve(sel, 'endure'); return;
    case 'flee': void doFlee(); return;
    case 'leave': leaveFloor(G); if (G.screen === 'victory') { recordRun(G); play('win'); } else play('stamp'); break;
    case 'facboss': G.bossSeen = true; break;
    case 'shop': resetTransient(); openShop(G); window.scrollTo(0, 0); break;
    case 'buyr': { const n = G.relics.length; buyRelic(G, Number(arg)); if (G.relics.length > n) play('stamp'); break; }
    case 'buyg': { const gold = G.gold; if (!buyGood(G, Number(arg))) picker = Number(arg); else if (G.gold < gold) play('coin'); break; }
    case 'pick': if (picker != null) { const gold = G.gold; pickGood(G, picker, Number(arg)); if (G.gold < gold) play('stamp'); picker = null; } break;
    case 'cancelpick': picker = null; break;
    case 'buyu': if (buyUp(G, Number(arg))) play('stamp'); break;
    case 'sell': sellRelic(G, arg as RelicKey); play('coin'); break;
    case 'reroll': reroll(G); play('deal'); break;
    case 'leaveshop': resetTransient(); leaveShop(G); window.scrollTo(0, 0); play('deal'); break;
    case 'deck': modal = 'deck'; break;
    case 'share': void share(); return;
    case 'quit': persist(); G = null; resetTransient(); render(); return;
  }
  persist();
  render();
  if (a === 'sel' && sel != null) void anim(q('.detail'), [{ opacity: 0.4, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 180 });
}

export function boot() {
  document.body.insertAdjacentHTML('afterbegin', artDefs());
  // ?still turns animation off (screenshots, slow devices).
  applyMotion();
  // Dev-only test hook (stripped from production builds).
  if (import.meta.env.DEV) Object.assign(window, { __ud: { get G() { return G; }, render } });
  const m = location.hash.match(/^#seed-([A-Za-z0-9]+)$/);
  const hashSeed = m ? normalizeSeed(m[1]) : null;
  const save = loadGame();
  if (hashSeed && SEED_RE.test(hashSeed)) {
    if (save && save.seed === hashSeed) G = save; // reloading your own run
    else sharedSeed = hashSeed;
  }
  $app.addEventListener('click', e => {
    const t = (e.target as Element).closest<HTMLElement>('[data-act]');
    if (!t || (t as HTMLButtonElement).disabled) return;
    act(t.dataset.act!, t.dataset.arg);
  });
  $app.addEventListener('submit', e => {
    const f = e.target as HTMLFormElement;
    if (f.dataset.form !== 'seed') return;
    e.preventDefault();
    const s = normalizeSeed(String(new FormData(f).get('seed') ?? ''));
    if (!actionAllowed(G?.screen ?? 'title', overlay(), 'seedrun', busy)) return;
    if (SEED_RE.test(s)) startRun(s);
    else { const i = f.querySelector('input'); i?.setCustomValidity('Seeds are 4–12 letters or digits.'); i?.reportValidity(); i?.setCustomValidity(''); }
  });
  $app.addEventListener('change', e => {
    const input = e.target as HTMLSelectElement;
    if (input.dataset.setting !== 'motion') return;
    motion = input.value === 'reduced' ? 'reduced' : 'auto';
    saveMotion(motion); applyMotion();
  });
  window.addEventListener('resize', updateBarHeight);
  document.addEventListener('keydown', e => {
    const target = e.target as HTMLElement;
    const dialog = q<HTMLElement>('.modal');
    if (e.key === 'Tab' && dialog) {
      const stops = Array.from(dialog.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), a[href], [tabindex="0"]'));
      const first = stops[0], last = stops[stops.length - 1];
      if (!first) { e.preventDefault(); dialog.focus(); }
      else if (e.shiftKey && (document.activeElement === first || !stops.includes(document.activeElement as HTMLElement))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey || busy) return;
    if (e.key === 'Escape') {
      if (picker != null) { e.preventDefault(); act('cancelpick'); }
      else if (modal) { e.preventDefault(); act('closemodal'); }
      else if (sel != null && !overlay()) { e.preventDefault(); act('desel'); }
      return;
    }
    // Enter and Space on focused controls must never invoke a different action.
    if (target.closest('input, textarea, select, [contenteditable="true"]')) return;
    if ((e.key === 'Enter' || e.key === ' ') && (ownsKeyboardInput(target.tagName, target.isContentEditable) || target.closest('button, a, summary'))) return;
    if (!G || G.screen !== 'play' || picker != null || modal) return;
    if (!G.bossSeen) { if (e.key === 'Enter') { e.preventDefault(); act('facboss'); } return; }
    const n = parseInt(e.key, 10);
    if (n >= 1 && n <= 5) { const s = G.f.room[n - 1]; if (s) { e.preventDefault(); act('sel', String(s.c.id)); } return; }
    const k = e.key.toLowerCase();
    if (k === 'f') { e.preventDefault(); return act('flee'); }
    if (k === 'l' && G.f.cleared) { e.preventDefault(); return act('leave'); }
    if (k === 'b' && sel != null) { const s = G.f.room.find(x => x.c.id === sel); if (s && isMon(s.c)) { e.preventDefault(); act('brawl'); } return; }
    if (e.key === 'Enter' && sel != null) { const p = q<HTMLButtonElement>('.detail .btn.primary'); if (p && !p.disabled) { e.preventDefault(); p.click(); } }
  });
  try { render(); }
  catch (err) { // a save from an older or broken version: drop it rather than show a blank page
    console.error('Could not restore the saved run', err);
    clearSave(); G = null; render();
  }
}

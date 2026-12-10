// Overdeck, the tower mode: orders, boss rules, bosses, boons and tuning knobs. See docs/OVERDECK.md.

export type Order = 'W' | 'P' | 'C' | 'B';
export const ORDER_KEYS: readonly Order[] = ['W', 'P', 'C', 'B'];

export interface OrderDef { name: string; one: string; captain: string; sym: string; suit: 'S' | 'D' | 'H' | 'C'; job: string; desc: string; capDesc: string; lead: string; leadDesc: string }
export const ORDERS: Record<Order, OrderDef> = {
  W: { name: 'Warriors', one: 'Warrior', captain: 'The Standard-Bearer', sym: '♠', suit: 'S', job: 'Strike', desc: 'Deals +2 damage for each Warrior already sent against this boss.', capDesc: 'Counts as two Warriors sent. No rule cancels her damage.', lead: 'Spearhead', leadDesc: 'Your first play in each fight deals 8 more damage.' },
  P: { name: 'Paladins', one: 'Paladin', captain: 'The Bulwark', sym: '♦', suit: 'D', job: 'Guard', desc: 'Blocks its value from the boss’s next hit only.', capDesc: 'His guard stays until a hit uses it.', lead: 'Shieldwall', leadDesc: 'Start each fight with 5 guard that stays until a hit uses it.' },
  C: { name: 'Clerics', one: 'Cleric', captain: 'The Hospitaller', sym: '♥', suit: 'H', job: 'Mend', desc: 'Returns fallen cards of your choice to the top of the deck. One card for a Cleric of 2 to 5, two for 6 to 10.', capDesc: 'Mends three cards, into your hand when there is room.', lead: 'Hospice', leadDesc: 'At every camp, three fallen cards return for free.' },
  B: { name: 'Bards', one: 'Bard', captain: 'The Skald', sym: '♣', suit: 'C', job: 'Rally', desc: 'Draws a card and lets you send one more card this turn.', capDesc: 'Draws two cards and rallies.', lead: 'Overture', leadDesc: 'Your first Bard in each fight draws 2 cards.' },
};

// Tuning knobs. See docs/OVERDECK.md before changing them.
export const HAND_SIZE = 7;
export const DRAW = 2;
export const WARRIOR_BONUS = 2;
/** A Cleric of this value or more returns two fallen cards. */
export const CLERIC_BIG = 6;
export const MIN_V = 2;
export const MAX_V = 10;
/** Captains join at a muster. They are worth this much and do their order's job better. */
export const CAPTAIN_V = 11;
/** Camp: watches to spend, cards one Tend returns, what a Drill adds, and the values a recruit can have. */
export const WATCHES = 2;
export const TEND = 3;
export const DRILL = 2;
export const RECRUIT_MIN = 7;
export const RECRUIT_MAX = 10;
/** Lead order perks. */
export const SPEARHEAD = 8;
export const SHIELDWALL = 5;
export const HOSPICE = 3;

/* ---------------- boss rules ---------------- */
// A rule is one sentence a boss adds to the game. The behaviour lives in tower.ts, keyed by RuleKey.
// A boss may give a rule its own name (the Gatewright's "Barred" is the `hide` rule).
export type RuleKey = 'none' | 'silence' | 'corrode' | 'decree' | 'borrowed' | 'hide' | 'famine' | 'press' | 'wrath' | 'regrow' | 'narrow' | 'toll' | 'stoop' | 'tithe' | 'starcount';
export const CORRODE_MAX = 4;
export const HIDE = 3;
export const REGROW = 3;
export const NARROW_MAX = 2;
export const STAR_PER_CARD = 5;
export const STAR_MIN = 15;
export interface RuleDef { name: string; text: string }
export const RULES: Record<RuleKey, RuleDef> = {
  none: { name: 'No rule', text: 'It simply hits hard.' },
  silence: { name: 'Silence', text: 'Bards deal damage but do not draw or grant an extra play.' },
  corrode: { name: 'Corrode', text: `Cards of value ${CORRODE_MAX} or less deal no damage. Their effects still work.` },
  decree: { name: 'Decree', text: 'Each turn it names one order. Cards of that order deal no damage this turn. Their effects still work.' },
  borrowed: { name: 'Borrowed light', text: 'Each turn it names one order. Only cards of that order deal damage this turn. Other effects still work.' },
  hide: { name: 'Thick hide', text: `Every play deals ${HIDE} less damage.` },
  famine: { name: 'Famine', text: 'You draw one card fewer at the end of each turn.' },
  press: { name: 'Press', text: 'Your hand holds one card fewer.' },
  wrath: { name: 'Wrath', text: 'Its hit grows every turn.' },
  regrow: { name: 'Regrowth', text: `It recovers ${REGROW} health at the end of every turn it survives.` },
  narrow: { name: 'Narrow stair', text: `You cannot send more than ${NARROW_MAX} cards in one play.` },
  toll: { name: 'Toll', text: 'After it strikes, the top card of your deck falls.' },
  stoop: { name: 'Stoop', text: 'When you pay for its hit, your highest card in hand must be among the cards you give up.' },
  tithe: { name: 'Tithe', text: 'Cards you give up to its hits go to its coffer. They cannot be mended or rested back until it falls.' },
  starcount: { name: 'Star count', text: `Its hit is ${STAR_PER_CARD} for every card in your hand when it strikes, and never less than ${STAR_MIN}.` },
};

/* ---------------- bosses ---------------- */
export interface BossPhase { hits: readonly number[]; rule: RuleKey; ruleName?: string; /** With Wrath: how much the hit grows each turn. */ climb?: number }
export interface TowerBoss extends BossPhase {
  key: string; name: string; floor: string; hp: number;
  /** A second rule and hit pattern once health drops to this fraction. */
  phase2?: BossPhase & { at: number; name: string };
  /** Turns a brisk fight takes. Finishing under par earns Glory. */
  par: number;
}
export interface TowerAct { name: string; bosses: readonly TowerBoss[] }
/** The Lantern Court: the tower's officers, who caged the sun. Roster from the design doc; numbers are tuned with the sim. */
export const TOWER_ACTS: readonly TowerAct[] = [
  { name: 'The Footings', bosses: [
    { key: 'gatewright', name: 'The Gatewright', floor: 'Barbican', hp: 56, hits: [6, 6, 11], rule: 'hide', ruleName: 'Barred', par: 3 },
    { key: 'bellmaster', name: 'The Bellmaster', floor: 'Belfry Stair', hp: 62, hits: [5, 5, 5, 17], rule: 'silence', ruleName: 'Tolling', par: 4 },
    { key: 'castellan', name: 'The Castellan', floor: 'Muster Hall', hp: 84, hits: [8, 8, 13], rule: 'corrode', ruleName: 'Muster', par: 4, phase2: { at: 0.5, name: 'The Castellan at the stair', hits: [8], rule: 'wrath', ruleName: 'Hold the stair', climb: 2 } },
  ] },
  { name: 'The Galleries', bosses: [
    { key: 'falconer', name: 'The Falconer', floor: 'Mews', hp: 100, hits: [10, 15], rule: 'stoop', par: 5 },
    { key: 'glazier', name: 'The Glazier', floor: 'Rose Window', hp: 116, hits: [10, 10, 16], rule: 'decree', ruleName: 'Stained light', par: 6 },
    { key: 'stormwarden', name: 'The Stormwarden', floor: 'Open Bridge', hp: 120, hits: [10, 10, 15], rule: 'narrow', ruleName: 'Crosswind', par: 6, phase2: { at: 0.5, name: 'The Thunderhead', hits: [7, 22], rule: 'none', ruleName: 'Thunderhead' } },
  ] },
  { name: 'The Lantern Court', bosses: [
    { key: 'almoner', name: 'The Almoner', floor: 'Counting Loft', hp: 134, hits: [11, 11, 16], rule: 'tithe', par: 5 },
    { key: 'astronomer', name: 'The Astronomer', floor: 'Orrery', hp: 144, hits: [0], rule: 'starcount', par: 6 },
    { key: 'lampwright', name: 'The Lampwright', floor: 'Lantern', hp: 164, hits: [10, 10, 14], rule: 'borrowed', par: 8, phase2: { at: 0.5, name: 'Daybreak', hits: [11], rule: 'wrath', ruleName: 'Daybreak', climb: 3 } },
  ] },
];
export const TOWER_BOSSES: readonly TowerBoss[] = TOWER_ACTS.flatMap(a => a.bosses);
export const TOWER_FLOORS = TOWER_BOSSES.length;
export const actOf = (floor: number) => { let n = 0; for (let i = 0; i < TOWER_ACTS.length; i++) { n += TOWER_ACTS[i].bosses.length; if (floor < n) return i; } return TOWER_ACTS.length - 1; };
/** True on the last floor of an act. */
export const isActEnd = (floor: number) => actOf(floor) !== actOf(floor + 1) || floor === TOWER_FLOORS - 1;

/* ---------------- honours: what the company earns on the way up, kept for the climb ---------------- */
export type BoonKey = 'whetstone' | 'firstblood' | 'breach' | 'towershield' | 'riposte' | 'standing' | 'hospital' | 'litany' | 'vigil'
  | 'marching' | 'encore' | 'chorus' | 'ledger' | 'colour' | 'charter' | 'ribbon' | 'dawnshard' | 'secondwind';
export interface BoonDef { name: string; desc: string; order?: Order; rare?: boolean }
export const BOONS: Record<BoonKey, BoonDef> = {
  whetstone: { name: 'Whetstone Pennant', desc: 'Each Warrior already sent adds 3 damage, in place of 2.', order: 'W' },
  firstblood: { name: 'First Blood', desc: 'Each fight starts as if one Warrior had already been sent.', order: 'W' },
  breach: { name: 'Breach Horn', desc: 'No rule cancels the damage of a Warrior banner of three or more.', order: 'W', rare: true },
  towershield: { name: 'Tower Shield', desc: 'Half of the guard a hit did not use stays for later hits.', order: 'P' },
  riposte: { name: 'Riposte Clasp', desc: 'Guard beyond the hit is dealt to the boss as damage.', order: 'P' },
  standing: { name: 'Oath of Standing', desc: 'When you block a hit completely, draw 1 card.', order: 'P' },
  hospital: { name: 'Field Hospital', desc: 'Clerics of 4 or more mend two cards.', order: 'C' },
  litany: { name: 'Litany', desc: 'The first card you mend in each fight goes to your hand.', order: 'C', rare: true },
  vigil: { name: 'Candle Vigil', desc: 'At every camp one fallen card returns for free.', order: 'C' },
  marching: { name: 'Marching Song', desc: 'Your hand holds 8 cards.', order: 'B', rare: true },
  encore: { name: 'Encore', desc: 'A turn may hold two rallied plays, in place of one.', order: 'B', rare: true },
  chorus: { name: 'Rousing Chorus', desc: 'After a Bard rallies, your next play this turn deals 3 more damage.', order: 'B' },
  ledger: { name: 'Quartermaster’s Ledger', desc: 'One more watch at every camp.' },
  colour: { name: 'Colour Guard', desc: 'A banner deals 2 more damage for each card after the first.' },
  charter: { name: 'Four-Fold Charter', desc: 'A full party deals double damage.' },
  ribbon: { name: 'Veteran’s Ribbon', desc: 'Cards of 4 or less count for 2 more when given up to a hit.' },
  dawnshard: { name: 'Dawn Shard', desc: 'Once in each fight, a hit that would end the climb is blocked whole.', rare: true },
  secondwind: { name: 'Second Wind', desc: 'Resting takes back two fallen cards.', rare: true },
};
export const BOON_KEYS = Object.keys(BOONS) as BoonKey[];
/** Rare honours are offered only once this many floors are cleared. */
export const RARE_FROM = 3;

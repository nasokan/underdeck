// Overdeck, the tower mode: orders, boss rules, bosses, boons and tuning knobs. See docs/OVERDECK.md.

export type Order = 'W' | 'P' | 'C' | 'B';
export const ORDER_KEYS: readonly Order[] = ['W', 'P', 'C', 'B'];

export interface OrderDef { name: string; one: string; captain: string; sym: string; suit: 'S' | 'D' | 'H' | 'C'; job: string; desc: string }
export const ORDERS: Record<Order, OrderDef> = {
  W: { name: 'Warriors', one: 'Warrior', captain: 'Warrior Captain', sym: '♠', suit: 'S', job: 'Strike', desc: 'Deals +2 damage for each Warrior already sent against this boss.' },
  P: { name: 'Paladins', one: 'Paladin', captain: 'Paladin Captain', sym: '♦', suit: 'D', job: 'Guard', desc: 'Blocks its value from the boss’s next hit only.' },
  C: { name: 'Clerics', one: 'Cleric', captain: 'Cleric Captain', sym: '♥', suit: 'H', job: 'Mend', desc: 'Returns fallen cards of your choice to the top of the deck. One card for a Cleric of 2 to 5, two for 6 to 10.' },
  B: { name: 'Bards', one: 'Bard', captain: 'Bard Captain', sym: '♣', suit: 'C', job: 'Rally', desc: 'Draws a card and lets you make one more play this turn.' },
};

// Tuning knobs. See docs/OVERDECK.md before changing them.
export const HAND_SIZE = 7;
export const DRAW = 2;
export const WARRIOR_BONUS = 2;
/** A Cleric of this value or more returns two fallen cards. */
export const CLERIC_BIG = 6;
export const MIN_V = 2;
export const MAX_V = 10;
/** Captains are recruited at camp. They are worth this much and do their order's job better. */
export const CAPTAIN_V = 12;
/** How many fallen cards "Tend the wounded" returns to the deck at camp. */
export const TEND = 4;

/* ---------------- boss rules ---------------- */
// A rule is one sentence a boss adds to the game. The behaviour lives in tower.ts, keyed by RuleKey.
// A boss may give a rule its own name (the Gatewright's "Barred" is the `hide` rule).
export type RuleKey = 'none' | 'silence' | 'corrode' | 'decree' | 'borrowed' | 'hide' | 'famine' | 'press' | 'wrath' | 'regrow' | 'narrow' | 'toll' | 'stoop' | 'tithe' | 'starcount';
export const CORRODE_MAX = 4;
export const HIDE = 3;
export const REGROW = 3;
export const NARROW_MAX = 2;
export const STAR_PER_CARD = 2;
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
  wrath: { name: 'Wrath', text: 'Its hits grow by 1 for every turn the fight lasts.' },
  regrow: { name: 'Regrowth', text: `It recovers ${REGROW} health at the end of every turn it survives.` },
  narrow: { name: 'Narrow stair', text: `You cannot send more than ${NARROW_MAX} cards in one play.` },
  toll: { name: 'Toll', text: 'After it strikes, the top card of your deck falls.' },
  stoop: { name: 'Stoop', text: 'When you pay for its hit, your highest card in hand must be among the cards you give up.' },
  tithe: { name: 'Tithe', text: 'Cards you give up to its hits go to its coffer. They cannot be mended or rested back until it falls.' },
  starcount: { name: 'Star count', text: `Its hit is ${STAR_PER_CARD} for every card in your hand when it strikes.` },
};

/* ---------------- bosses ---------------- */
export interface BossPhase { hits: readonly number[]; rule: RuleKey; ruleName?: string }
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
    { key: 'gatewright', name: 'The Gatewright', floor: 'Barbican', hp: 26, hits: [5, 6, 8], rule: 'hide', ruleName: 'Barred', par: 4 },
    { key: 'bellmaster', name: 'The Bellmaster', floor: 'Belfry Stair', hp: 36, hits: [4, 4, 4, 14], rule: 'silence', ruleName: 'Tolling', par: 4 },
    { key: 'castellan', name: 'The Castellan', floor: 'Muster Hall', hp: 50, hits: [7, 8, 10], rule: 'corrode', ruleName: 'Muster', par: 5, phase2: { at: 0.5, name: 'The Castellan at the stair', hits: [8, 8], rule: 'wrath', ruleName: 'Hold the stair' } },
  ] },
  { name: 'The Galleries', bosses: [
    { key: 'falconer', name: 'The Falconer', floor: 'Mews', hp: 46, hits: [7, 9, 11], rule: 'stoop', par: 5 },
    { key: 'glazier', name: 'The Glazier', floor: 'Rose Window', hp: 56, hits: [9, 9, 13], rule: 'decree', ruleName: 'Stained light', par: 5 },
    { key: 'stormwarden', name: 'The Stormwarden', floor: 'Open Bridge', hp: 70, hits: [9, 10, 12], rule: 'narrow', ruleName: 'Crosswind', par: 6, phase2: { at: 0.5, name: 'The Thunderhead', hits: [6, 18], rule: 'none', ruleName: 'Thunderhead' } },
  ] },
  { name: 'The Lantern Court', bosses: [
    { key: 'almoner', name: 'The Almoner', floor: 'Counting Loft', hp: 62, hits: [10, 11, 14], rule: 'tithe', par: 5 },
    { key: 'astronomer', name: 'The Astronomer', floor: 'Orrery', hp: 72, hits: [0], rule: 'starcount', par: 5 },
    { key: 'lampwright', name: 'The Lampwright', floor: 'Lantern', hp: 90, hits: [11, 12, 15], rule: 'borrowed', par: 7, phase2: { at: 0.5, name: 'Daybreak', hits: [10, 10], rule: 'wrath', ruleName: 'Daybreak' } },
  ] },
];
export const TOWER_BOSSES: readonly TowerBoss[] = TOWER_ACTS.flatMap(a => a.bosses);
export const TOWER_FLOORS = TOWER_BOSSES.length;
export const actOf = (floor: number) => { let n = 0; for (let i = 0; i < TOWER_ACTS.length; i++) { n += TOWER_ACTS[i].bosses.length; if (floor < n) return i; } return TOWER_ACTS.length - 1; };
/** True on the last floor of an act. */
export const isActEnd = (floor: number) => actOf(floor) !== actOf(floor + 1) || floor === TOWER_FLOORS - 1;

/* ---------------- boons: spoils taken at camp, kept for the climb ---------------- */
export type BoonKey = 'whet' | 'standard' | 'vanguard' | 'bulwark' | 'aegis' | 'hymnal' | 'salve' | 'encore' | 'packs' | 'forage' | 'oath' | 'drums';
export interface BoonDef { name: string; desc: string; order?: Order }
export const BOONS: Record<BoonKey, BoonDef> = {
  whet: { name: 'Honed Edge', desc: 'Warriors gain +3 damage for each Warrior already sent, in place of +2.', order: 'W' },
  standard: { name: 'War Standard', desc: 'A banner deals +3 damage.', order: 'W' },
  vanguard: { name: 'Vanguard', desc: 'Your first play against each boss deals double damage.', order: 'W' },
  bulwark: { name: 'Standing Wall', desc: 'Half of the guard a hit did not use carries to your next turn.', order: 'P' },
  aegis: { name: 'Aegis', desc: 'Start every turn with 2 guard.', order: 'P' },
  hymnal: { name: 'Hymnal', desc: 'Every Cleric returns one more fallen card.', order: 'C' },
  salve: { name: 'Field Salve', desc: 'Resting takes back two fallen cards.', order: 'C' },
  encore: { name: 'Encore', desc: 'Every Bard draws one more card.', order: 'B' },
  drums: { name: 'Marching Drums', desc: 'Draw one more card at the end of each turn.', order: 'B' },
  packs: { name: 'Deep Packs', desc: 'Your hand holds one more card.' },
  forage: { name: 'Forager', desc: 'Fill your hand when you start a new floor.' },
  oath: { name: 'Four Oaths', desc: 'A full party deals +8 damage.' },
};
export const BOON_KEYS = Object.keys(BOONS) as BoonKey[];
export const MAX_BOONS = 6;

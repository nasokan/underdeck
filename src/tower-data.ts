// Overdeck, the tower mode: orders, bosses and tuning knobs. See docs/OVERDECK.md.
import type { BossKey } from './data';

export type Order = 'W' | 'P' | 'C' | 'B';
export const ORDER_KEYS: readonly Order[] = ['W', 'P', 'C', 'B'];

export interface OrderDef { name: string; one: string; sym: string; suit: 'S' | 'D' | 'H' | 'C'; job: string; desc: string }
export const ORDERS: Record<Order, OrderDef> = {
  W: { name: 'Warriors', one: 'Warrior', sym: '♠', suit: 'S', job: 'Strike', desc: 'Deals +2 damage for each Warrior already sent against this boss.' },
  P: { name: 'Paladins', one: 'Paladin', sym: '♦', suit: 'D', job: 'Guard', desc: 'Blocks its value from the boss’s next hit only.' },
  C: { name: 'Clerics', one: 'Cleric', sym: '♥', suit: 'H', job: 'Mend', desc: 'Returns fallen cards of your choice to the top of the deck. One card for a Cleric of 2 to 5, two for 6 to 10.' },
  B: { name: 'Bards', one: 'Bard', sym: '♣', suit: 'C', job: 'Rally', desc: 'Draws a card and lets you make one more play this turn.' },
};

// Tuning knobs. Starting values from a rough bot check; see docs/OVERDECK.md before changing them.
export const HAND_SIZE = 7;
export const DRAW = 2;
export const WARRIOR_BONUS = 2;
/** A Cleric of this value or more returns two fallen cards. */
export const CLERIC_BIG = 6;
/** The Rustking: cards of this value or less deal no damage. */
export const CORRODE_MAX = 4;
export const MIN_V = 2;
export const MAX_V = 10;

export type TowerRule = 'silence' | 'corrode' | 'decree';
export interface TowerBoss { key: BossKey; name: string; floor: string; hp: number; hits: readonly number[]; rule: TowerRule; ruleName: string; ruleText: string }
/** The portraits are Underdeck's bosses, standing in until the tower has its own. */
export const TOWER_BOSSES: readonly TowerBoss[] = [
  { key: 'warden', name: 'The Warden', floor: 'Gatehouse', hp: 30, hits: [6, 6, 10], rule: 'silence', ruleName: 'Silence', ruleText: 'Bards deal damage but do not draw or grant an extra play.' },
  { key: 'rust', name: 'The Rustking', floor: 'Armoury', hp: 45, hits: [8, 8, 12], rule: 'corrode', ruleName: 'Corrode', ruleText: `Cards of value ${CORRODE_MAX} or less deal no damage. Their effects still work.` },
  { key: 'crown', name: 'The Hollow Crown', floor: 'Crown room', hp: 55, hits: [9, 9, 14], rule: 'decree', ruleName: 'Decree', ruleText: 'Each turn it names one order. Cards of that order deal no damage this turn. Their effects still work.' },
];
export const TOWER_FLOORS = TOWER_BOSSES.length;

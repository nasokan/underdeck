import { describe, expect, it } from 'vitest';
import { markOf } from '../src/game';
import {
  CANDLES, DELVE_DEPTHS, MIN_DECK, PRICES, TOWER_GILT, TOWER_LIT, TOWER_STIPEND, buyService, canAfford, enter, fullDeck, leaveDungeon, leaveLab, leaveTower, newJourney, priceOf, seasonDone, takePrize, toDungeon, toTower, turnSeason,
} from '../src/journey';
import { LAB_RINGS } from '../src/labyrinth';
import { campCaptain, campDrill, campHonour, campRecruit, raiseBanner } from '../src/tower';

const card = (J: ReturnType<typeof newJourney>, suit: string, v: number) => J.deck.find(c => c.suit === suit && c.v === v)!;
/** Walk the dungeon to the shop after its Lair without playing it. */
function clearDelve(J: ReturnType<typeof newJourney>) { const G = J.dungeon!; G.fi = 2; G.screen = 'shop'; }
/** Stand the tower at the muster camp that ends this season's act. */
function winAct(J: ReturnType<typeof newJourney>) {
  const T = J.tower!;
  if (T.screen === 'banner') raiseBanner(T, 'W');
  T.deck.push(...T.hand, ...T.resting); T.hand = []; T.resting = [];
  T.floor = J.season * 3 + 2;
  T.camp = { muster: true, honours: ['whetstone'], honour: null, captains: ['W', 'P', 'C'], captain: null, watches: 2, swift: false, recruits: [{ order: 'W', v: 9, taken: false }], freed: 0 };
  T.screen = 'camp';
}

describe('the shared deck', () => {
  it('starts as 52 cards and two Jokers', () => {
    const d = fullDeck();
    expect(d.length).toBe(54);
    expect(new Set(d.map(c => c.id)).size).toBe(54);
  });
  it('gives the dungeon everything but the red aces, with seals read as marks', () => {
    const J = newJourney('T1');
    card(J, 'S', 9).seal = 'lit'; card(J, 'D', 7).seal = 'lit'; card(J, 'H', 5).seal = 'lit'; card(J, 'C', 3).seal = 'gilt'; card(J, 'D', 12).seal = 'echo';
    const d = toDungeon(J);
    expect(d.length).toBe(52);
    expect(d.some(c => (c.suit === 'D' || c.suit === 'H') && c.v === 14)).toBe(false);
    const mark = (suit: string, v: number) => markOf(d.find(c => c.suit === suit && c.v === v)!);
    expect(mark('S', 9)).toBe('marked'); expect(mark('D', 7)).toBe('hone'); expect(mark('H', 5)).toBe('hallow'); expect(mark('C', 3)).toBe('gild'); expect(mark('D', 12)).toBe('echo');
  });
  it('gives the tower the pip cards, Illuminated ones 2 higher and Echoing ones twice', () => {
    const J = newJourney('T2');
    card(J, 'S', 9).seal = 'lit'; card(J, 'H', 4).seal = 'echo';
    enter(J, 'tower');
    const T = J.tower!;
    expect(T.deck.length).toBe(37);
    expect(T.deck.find(c => c.id === card(J, 'S', 9).id)!.v).toBe(9 + TOWER_LIT);
    expect(T.deck.filter(c => c.order === 'C' && c.v === 4).length).toBe(2);
    expect(toTower(J, T).some(c => c.v > 10 && c.order !== 'W')).toBe(false);
  });
});

describe('a delve', () => {
  it('opens on the starter relic, at the season depth, with the journey purse', () => {
    const J = newJourney('T3'); J.gold = 9;
    expect(enter(J, 'dungeon')).toBe(true);
    const G = J.dungeon!;
    expect(G.screen).toBe('starter'); expect(G.depth).toBe(DELVE_DEPTHS[0]); expect(G.gold).toBe(9); expect(G.deck.length).toBe(52);
    expect(leaveDungeon(J)).toBe(false);
  });
  it('brings purges, new cards, marks and gold home', () => {
    const J = newJourney('T4');
    enter(J, 'dungeon');
    const G = J.dungeon!, two = card(J, 'S', 2).id, king = card(J, 'C', 13).id;
    G.deck = G.deck.filter(c => c.id !== two);
    G.deck.find(c => c.id === king)!.mark = 'marked';
    G.deck.push({ id: G.uid++, suit: 'D', v: 10, gild: true });
    G.gold = 21;
    clearDelve(J);
    expect(leaveDungeon(J)).toBe(true);
    expect(J.place).toBe('town'); expect(J.visits.dungeon).toBe('won'); expect(J.gold).toBe(21); expect(J.candles).toBe(CANDLES);
    expect(J.deck.some(c => c.id === two)).toBe(false);
    expect(J.deck.find(c => c.id === king)!.seal).toBe('lit');
    expect(J.deck.filter(c => c.suit === 'D' && c.v === 10).length).toBe(2);
    expect(J.deck.length).toBe(54);
    expect(J.deck.some(c => c.suit === 'H' && c.v === 14)).toBe(true);
  });
  it('costs a candle when you fall, and the next delve starts healed with the same relics', () => {
    const J = newJourney('T5');
    enter(J, 'dungeon');
    const G = J.dungeon!; G.relics.push('cloak'); G.screen = 'dead'; G.hp = 0; G.cause = 'Slain';
    expect(leaveDungeon(J)).toBe(true);
    expect(J.candles).toBe(CANDLES - 1); expect(J.visits.dungeon).toBe('lost'); expect(J.place).toBe('town');
    J.visits = { dungeon: 'open', tower: 'won', labyrinth: 'won' }; J.season = 1;
    enter(J, 'dungeon');
    expect(J.dungeon).toBe(G);
    expect(G.screen).toBe('play'); expect(G.hp).toBe(G.maxHp); expect(G.depth).toBe(DELVE_DEPTHS[1]); expect(G.fi).toBe(0); expect(G.relics).toContain('cloak');
  });
});

describe('a climb', () => {
  it('sends drills and recruits home, pays the stipend, a writ and Gilded cards', () => {
    const J = newJourney('T6');
    const seven = card(J, 'D', 7); card(J, 'C', 5).seal = 'gilt';
    enter(J, 'tower');
    expect(J.tower!.screen).toBe('banner');
    winAct(J);
    const T = J.tower!;
    campHonour(T, 'whetstone'); campCaptain(T, 'W');
    expect(campDrill(T, seven.id).length).toBeGreaterThan(0);
    expect(campRecruit(T, 0).length).toBeGreaterThan(0);
    const gold = J.gold;
    expect(leaveTower(J)).toBe(true);
    expect(seven.v).toBe(9);
    expect(J.deck.filter(c => c.suit === 'S' && c.v === 9).length).toBe(2);
    expect(J.deck.length).toBe(55);
    expect(J.gold).toBe(gold + TOWER_STIPEND + TOWER_GILT); expect(J.writs).toBe(1); expect(J.visits.tower).toBe('won');
  });
  it('keeps captains and honours for the next act and rebuilds the company from the deck', () => {
    const J = newJourney('T7');
    enter(J, 'tower'); winAct(J);
    campHonour(J.tower!, 'whetstone'); campCaptain(J.tower!, 'P');
    leaveTower(J);
    J.deck = J.deck.filter(c => !(c.suit === 'S' && c.v === 2));
    J.visits = { dungeon: 'won', tower: 'open', labyrinth: 'won' }; J.season = 1;
    enter(J, 'tower');
    const T = J.tower!, all = [...T.deck, ...T.hand];
    expect(T.screen).toBe('climb'); expect(T.floor).toBe(3);
    expect(all.filter(c => c.cap).length).toBe(1); expect(all.length).toBe(36);
    expect(T.boons).toContain('whetstone');
  });
  it('costs a candle when the company is routed, and still climbs the next act', () => {
    const J = newJourney('T8');
    enter(J, 'tower'); raiseBanner(J.tower!, 'C');
    J.tower!.screen = 'lost'; J.tower!.cause = 'Overrun';
    expect(leaveTower(J)).toBe(true);
    expect(J.candles).toBe(CANDLES - 1); expect(J.writs).toBe(0);
    J.visits = { dungeon: 'won', tower: 'open', labyrinth: 'won' }; J.season = 1;
    enter(J, 'tower');
    expect(J.tower!.screen).toBe('climb'); expect(J.tower!.floor).toBe(3); expect(J.tower!.fallen.length).toBe(0);
  });
});

describe('the Labyrinth outing, the bench and the seasons', () => {
  it('pays gold and offers a found card on a win', () => {
    const J = newJourney('T9');
    enter(J, 'labyrinth');
    expect(leaveLab(J)).toBe(false);
    const F = J.lab!; F.score = LAB_RINGS[0].target; F.done = true;
    const gold = J.gold;
    expect(leaveLab(J)).toBe(true);
    expect(J.place).toBe('prize'); expect(J.prizes!.length).toBe(3); expect(J.gold).toBe(gold + LAB_RINGS[0].purse);
    expect(takePrize(J, 0)).toBe(true);
    expect(J.deck.length).toBe(55); expect(J.deck[54].seal).toBeTruthy(); expect(J.place).toBe('town');
  });
  it('ends the journey when the last candle goes out', () => {
    const J = newJourney('T10'); J.candles = 1;
    enter(J, 'labyrinth');
    J.lab!.done = true;
    leaveLab(J);
    expect(J.place).toBe('over');
  });
  it('sells seals, tempering and retiring, and a writ pays for one Illumination', () => {
    const J = newJourney('T11'); J.gold = 20;
    const c = card(J, 'S', 6);
    expect(buyService(J, 'gild', c.id)).toBe(true);
    expect(c.seal).toBe('gilt'); expect(J.gold).toBe(20 - PRICES.gild);
    expect(buyService(J, 'echo', c.id)).toBe(false);
    expect(buyService(J, 'lit', card(J, 'J', 0).id)).toBe(false);
    expect(buyService(J, 'lit', card(J, 'H', 12).id)).toBe(false);
    J.writs = 1;
    expect(priceOf(J, 'lit')).toBe(0);
    expect(buyService(J, 'lit', card(J, 'D', 4).id)).toBe(true);
    expect(J.writs).toBe(0); expect(J.gold).toBe(20 - PRICES.gild);
    expect(buyService(J, 'temper', card(J, 'D', 4).id)).toBe(true);
    expect(J.deck.filter(x => x.suit === 'D' && x.v === 5).length).toBe(2);
    expect(buyService(J, 'temper', card(J, 'S', 10).id)).toBe(false);
    expect(buyService(J, 'retire', card(J, 'C', 2).id)).toBe(true);
    expect(J.deck.length).toBe(53);
    J.deck.length = MIN_DECK;
    expect(canAfford(J, 'retire')).toBe(false);
  });
  it('turns the season only when all three places are visited, and wins after the last', () => {
    const J = newJourney('T12');
    expect(turnSeason(J)).toBe(false);
    J.visits = { dungeon: 'won', tower: 'lost', labyrinth: 'won' };
    expect(seasonDone(J)).toBe(true);
    expect(turnSeason(J)).toBe(true);
    expect(J.season).toBe(1); expect(J.visits.tower).toBe('open');
    J.season = 2; J.visits = { dungeon: 'won', tower: 'won', labyrinth: 'won' };
    turnSeason(J);
    expect(J.place).toBe('won');
  });
  it('survives a save and a load in the middle of a delve', () => {
    const J = newJourney('T13');
    enter(J, 'dungeon');
    const back = JSON.parse(JSON.stringify(J));
    clearDelve(back);
    expect(leaveDungeon(back)).toBe(true);
    expect(back.deck.length).toBe(54);
  });
});

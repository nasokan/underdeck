# Fulldeck, the shared-deck journey

One deck of 52 cards and two Jokers, carried through three venues. Underdeck (the dungeon) and Overdeck (the tower) plug in as they are; the Labyrinth is new. It is a separate build: `npm run build:fulldeck` sets `VITE_FULLDECK=1` and writes `dist-fulldeck/index.html`. In dev, open `/?full`. Without the flag the game is Underdeck exactly as before, and nothing in a journey touches Underdeck or Overdeck saves.

Everything here is a first playable. The name, the town, the seasons, the seals and every number are proposals that no person had played when this was written.

## Structure
- A journey is three seasons (Thaw, High summer, Harvest). In each season you visit the dungeon, the Labyrinth and the tower once, in any order, from the town of Middeck. Then you turn the season.
- You carry three candles. A lost outing costs one and pays nothing. No candles ends the journey. Finishing the third season wins it.
- The dungeon and the tower keep their own long-lived state for the whole journey: relics, sigils and max HP in the `Game`; lead order, honours and captains in the `Tower`. The journey pauses them between visits.

| Season | Dungeon | Labyrinth | Tower |
|---|---|---|---|
| 1 | Depth 1 (Hall, Vault, Lair) | The outer coil, 100 Thread | Act 1, three bosses |
| 2 | Depth 2 | The dim coil, 125 Thread | Act 2 |
| 3 | Depth 4 | The heart, 150 Thread | Act 3 and the summit |

## The shared deck
`Journey.deck` is the only copy. A venue borrows it on the way in and hands back what changed on the way out (`src/journey.ts`).

- **Dungeon** (`toDungeon`, `fromDungeon`): takes every card but the red aces. Purged cards leave the deck for good, crate and bounty cards join it, marks come home as seals, and the purse is shared both ways. HP is restored on every entry.
- **Tower** (`toTower`, `fromTower`): takes the 2 to 10 of each suit (spades Warriors, diamonds Paladins, hearts Clerics, clubs Bards). A drill raises the shared card, so a drilled spade is a bigger monster on the next delve. Recruits join the deck. Captains stay with the tower. A won act pays 5 gold and a writ (one free Illuminate).
- **Labyrinth**: lays the whole deck out and changes nothing in it. A win pays gold and offers one of three sealed cards to add.

## Seals
One per card. The bench in Middeck sells them; dungeon marks map onto them (`gild` to Gilded, `echo` to Echoing, the rest to Illuminated, with the exact mark kept in `dmark`).

| Seal | Dungeon | Labyrinth | Tower |
|---|---|---|---|
| Gilded (4 gold) | Pays 3 gold when resolved | Pays 2 gold when stepped on | Pays 2 gold if it comes home standing |
| Illuminated (7 gold or a writ) | Monster: Marked. Weapon: Honed. Potion: Hallowed | Spins 3 more Thread | Counts 2 higher |
| Echoing (10 gold) | Echo mark | The next step can be onto any card | A second copy marches |

The bench also tempers a pip card by 1 up to 10 (3 gold) and retires a card (4 gold, the deck keeps at least 40). Jokers and red courts cannot be Illuminated.

## The Labyrinth (`src/labyrinth.ts`)
A patience game. The deck is dealt into passages five cards deep; the rest is the stock of torches. You stand on one card. Step onto the first card of any passage if it is one rank above or below yours (the Ace sits beside the King and the 2, a Joker beside anything). Each step in a stride spins one more Thread than the last, 2 more on your own suit, 5 more for emptying a passage. Lighting a torch turns a new footing and starts the stride at one. Walking every passage adds 10 plus one per torch left. The ring ends when no step and no torch is left; reaching the target wins.

`npm run labyrinth-sim -- 2000` plays a bot that looks five steps ahead over face-up cards with an unmodified deck:

| Ring | Layout | Target | Bot wins | Bot median |
|---|---|---|---|---|
| The outer coil | 7 passages, all face up | 100 | 98% | 172 |
| The dim coil | 7 passages, two cards lit | 125 | 90% | 174 |
| The heart | 8 passages, one card lit | 150 | 83% | 198 |

A player who takes the first open step every time scores about 90, so the targets ask for some planning and no more.

## Code map
- `src/journey.ts`: pure rules. `newJourney`, `enter`, `leaveDungeon`, `leaveTower`, `leaveLab`, `takePrize`, `buyService`, `turnSeason`. Knobs at the top.
- `src/labyrinth.ts`: pure rules for the Labyrinth. `newLab`, `take`, `flip`, `takeScore`, `labGold`.
- `src/journey-ui.ts`, `src/journey.css`: title, town, deck and picker dialogs, the Labyrinth, the find, end sheets. `ui.ts` and `tower-ui.ts` ask `journeyOn()` in a few places: the route strip, the last shop's way out, the muster camp's way out, the end sheets' menus, saving and records.
- Save key `fulldeck-save-v1` (the whole journey, with its `Game` and `Tower` inside), roll `fulldeck-roll-v1`.
- Seeded streams: the dungeon uses seed `<seed>-D`, the tower `<seed>-T`, the Labyrinth `labyrinth/<season>`, finds `prize/<season>`.
- Dev: `window.__ud.J` is the live journey.

## Not built, and open
- A fourth venue, the Maze, is planned.
- Nothing is balanced across venues. The dungeon's shop gold now also pays for seals, and tower drills make dungeon weapons stronger; neither has been simulated.
- A lost tower act skips its remaining bosses and their honours. A lost delve keeps its gold.
- Underdeck's own daily seed, share link and codex still show inside a delve.

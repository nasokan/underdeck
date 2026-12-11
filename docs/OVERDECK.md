# Overdeck, the tower mode

Underdeck is one scoundrel going down to take things. Overdeck is a company of four orders going up to give something back: the Lantern Court caged the sun at the top of its tower, and you climb nine floors to open the lantern. It is an original boss gauntlet. The idea that your hand is your health comes from Regicide; none of that game's enemies, numbers, suit effects or terms are used.

Design doc (fiction, boss briefs, honours, open questions): https://claude.ai/artifact/KNrbGF5C9Ftu9zMRg1RFA9. Art notes: [OVERDECK-ART.md](OVERDECK-ART.md).

## Rules
- The company is 36 cards, 2 to 10 in four orders. Hand of 7, draw 2 at the end of a turn.
- A turn: send one card, a banner (several of one order) or a full party (one of each order), or rest. Then the boss hits. A hit you do not block is paid with hand cards, which fall. A hit you cannot pay ends the climb.
- Every card deals its value. Warriors add 2 per Warrior already sent this fight. Paladins guard against the next hit only. Clerics return fallen cards to the top of the deck (one for a Cleric of 2 to 5, two for 6 to 10). Bards draw a card and rally: one more single card this turn.
- Resting takes one fallen card back to hand and cannot be done twice in a row.
- Each new floor shuffles everyone who has not fallen and deals a fresh hand. The Fallen pile is the only thing that carries over, so it is the run's health bar.
- Before the first floor you raise a banner: the lead order gives one perk for the climb (Spearhead, Shieldwall, Hospice, Overture) and its honours are offered twice as often.

## The tower
Nine officers in three acts. Each bends one rule; the last of each act changes at half health. Numbers live in `TOWER_ACTS` in `src/tower-data.ts`.

| # | Boss | Health | Hits | Rule |
|---|---|---|---|---|
| 1 | The Gatewright | 56 | 6, 6, 11 | Barred: every play deals 3 less. |
| 2 | The Bellmaster | 62 | 5, 5, 5, 17 | Tolling: Bards do not rally. |
| 3 | The Castellan | 84 | 8, 8, 13, then 8 rising by 2 | Muster: cards of 4 or less deal no damage. Then Hold the stair. |
| 4 | The Falconer | 100 | 10, 15 | Stoop: a payment must include your highest card. |
| 5 | The Glazier | 116 | 10, 10, 16 | Stained light: each turn one named order deals no damage. |
| 6 | The Stormwarden | 120 | 10, 10, 15, then 7, 22 | Crosswind: two cards a play at most. Then Thunderhead. |
| 7 | The Almoner | 134 | 11, 11, 16 | Tithe: cards given up go to his coffer until he falls. |
| 8 | The Astronomer | 144 | 5 per card in hand, at least 15 | Star count. |
| 9 | The Lampwright | 164 | 10, 10, 14, then 11 rising by 3 | Borrowed light: only the named order deals damage. Then Daybreak. |

## Camp
After every boss: take one honour of three (18 in `BOONS`; rares from the fourth floor), then spend watches. Two watches, one more for a swift win (at or under par turns), one more with the Ledger. A watch buys one of: tend up to three chosen fallen cards, drill one card by 2 (up to 10), or recruit one of three offered cards worth 7 to 10. After the third and sixth floors the camp is a muster: every fallen card returns and one of three captains (value 11, a stronger form of the order's job) joins.

Glory is a score only: floor, speed against par, a small Fallen pile, and whether a banner or full party landed the last blow. The roll of honour (`overdeck-roll-v1`) records climbs, summits, best Glory and which of the four windows are lit (a summit lights the lead order's window). Nothing carried between climbs makes the company stronger.

## Code map
- `src/tower-data.ts`: orders, knobs, rules (`RuleKey`), bosses, honours.
- `src/tower.ts`: pure rules. `newTower`, `raiseBanner`, `preview`, `play`, `mend`, `pass`, `rest`, `pay`, then `campHonour`, `campCaptain`, `campTend`, `campDrill`, `campRecruit`, `leaveCamp`. `T.mods` adds rules to every floor and `T.dummy` swaps in a plain boss; tests use both.
- `src/tower-ui.ts`, `src/tower.css`, `src/tower-art.ts`: screens (banner, climb, camp, end), the stone and sky look, and all drawings.
- `towerActionAllowed` in `src/ui-policy.ts` guards every action. Save key `overdeck-save-v2`.
- Seeded streams: `tower/floor/<n>`, `tower/camp/<n>`, `tower/decree`. Nothing in the tower touches Underdeck's `Game`, saves or streams.

## Sim (`npm run tower-sim -- 3000`)
A planning bot that reads only what a player can see and scores each legal play one turn ahead. December 2026, 3,000 climbs, lead order cycled:

| Bot's camp habit | Summit rate |
|---|---|
| Tend, then recruit | 34.5% |
| Tend, then drill | 43.7% |
| No watches spent | 11.3% |
| No honours | 0.1% |

Fights last 3.3 turns (Gatewright) to about 9 (Lampwright); a winning climb is about 49 turns. Each boss stops between 1% and 20% of the climbs that reach it. By lead order with the drill habit: Warriors 43%, Paladins 50%, Clerics 34%, Bards 48%. Other switches: `--leads`, `--honours`, `--camp=`, `--lead=`, `--trace=SEED`, `--tune`, and `HP=1.1 HIT=1.1` to scale bosses for exploration. The balance is steep: 10% more health and hits takes the drill bot from 44% to about 12%.

## Not built, and open
- No person has played the full tower yet. Every number is a sim value.
- Clerics are the weakest lead for the bot. Hospice may need more.
- From the design doc, not built: dismissing a card, oaths on cards, higher ascents, daily climbs, a second captain per order.

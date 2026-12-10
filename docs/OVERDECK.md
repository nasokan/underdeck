# Overdeck: the tower mode

December 10, 2026. A first playable, added beside Underdeck's dungeon and opened from the title screen with "Climb the tower".
Underdeck's rules, saves and seeds are untouched.

Overdeck is an original boss gauntlet. It takes one idea from the card game Regicide (your hand is both your attack and your health)
and deliberately shares none of its enemies, numbers, suit effects or wording. Keep it that way: no royals as enemies, no
effects equal to Regicide's suit powers, none of its terms.

## Rules
- 36 cards: 2 to 10 in four orders. Hand of 7, draw 2 at the end of each turn.
- Warriors ♠ strike (+2 damage per Warrior already sent against this boss). Paladins ♦ guard (block their value from the next hit only).
  Clerics ♥ mend (return chosen fallen cards to the top of the deck; one for 2 to 5, two for 6 to 10). Bards ♣ rally (draw 1 and
  make one more play this turn, once).
- A play is one card, a banner (two or more of one order) or a full party (one of each order).
- A turn: see the boss's intent, play or rest, resolve, then the boss hits. Unblocked damage is paid by giving up hand cards
  worth at least that much. They go to the Fallen pile. Played cards rest and return under the deck when the boss falls.
- Rest: take one fallen card into your hand, then take the hit. Never twice in a row.
- Lose when the hand cannot cover a hit, or when you start a turn with no cards and cannot rest. Win by beating the third boss.

| Floor | Boss | Health | Hits | Rule |
| --- | --- | ---: | --- | --- |
| Gatehouse | The Warden | 30 | 6, 6, 10 | Bards deal damage but do not draw or grant an extra play. |
| Armoury | The Rustking | 45 | 8, 8, 12 | Cards of 4 or less deal no damage. Effects still work. |
| Crown room | The Hollow Crown | 55 | 9, 9, 14 | Each turn names an order whose cards deal no damage. Effects still work. |

Boss names and portraits are Underdeck's, standing in until the tower has its own art. Order cards reuse weapon, potion, ally and Joker art.

## Code
- `src/tower.ts` pure rules, `src/tower-data.ts` orders, bosses and knobs, `src/tower-ui.ts` screens, `src/tower.css` styles.
- `src/ui.ts` hands rendering, actions and keys to the tower while a climb is open. `towerActionAllowed` in `src/ui-policy.ts` guards input.
- Save key `overdeck-save-v1`. Seeded streams: `tower/deck`, `tower/rest/<floor>`, `tower/decree`.
- In dev, `window.__ud.T` is the live climb.

## Balance
`npm run tower-sim -- 3000` runs a greedy bot that looks one play ahead. With the numbers above it beats the Warden in 99.8% of climbs,
the Rustking in 58.8% and the Hollow Crown in 8.0%. That is a floor, not a forecast: no planning bot and no human cohort exists yet.
Open questions: whether a Bard's extra play is too strong, whether chosen mending makes fights solvable, and whether three-turn fights are too short.

## Not built yet
Camp between floors, relics, captains, lead and allied orders, Glory, two-phase bosses, battlefields, daily climbs, hints, codex entries and new art.

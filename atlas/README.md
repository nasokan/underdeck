# Deck atlas

Every card in the shared-deck game, one file per card, with the text an image model needs to draw it.
Browse it as a page (`npm run atlas`, then open `dist-atlas/index.html`) or as a table in [INDEX.md](INDEX.md).

Nothing here is loaded by the game yet. `index.json` is shaped so a build can load it later.

## Layout
| Path | What it is |
|---|---|
| `cards/player/<class>/<value>-<name>.json` | One player card. Classes: `fighter` ♠, `rogue` ♣, `mage` ♦, `cleric` ♥. |
| `cards/dungeon/<family>/<value>-<name>.json` | One dungeon card. Families: `beasts` ♠, `locks` ♣, `hexes` ♦, `afflictions` ♥. |
| `art-direction.json` | The shared art blocks every prompt is built from: style, deck treatment, accent per suit, framing per rank band, format, what to avoid. |
| `verbs.json` | The candidate shared verbs and their working dungeon definitions. |
| `atlas.template.html` | The page shell. The build drops the data into it. |
| `index.json`, `INDEX.md` | Generated. Do not edit. |

File names start with the value (02 to 10, 11 Jack, 12 Queen, 13 King, 14 Ace) so a folder sorts by rank.

## A card file
```json
{
  "id": "p-S10-knight",          // p or d, suit and rank, name
  "name": "Knight",
  "deck": "player",              // player or dungeon
  "suit": "S",                   // S C D H: the faction a card belongs to
  "faction": "Fighter",
  "rank": "10", "value": 10,     // rank as printed, value 2 to 14
  "band": "person",              // player: item, person, hero, relic. dungeon: hazard, threat, lord, legend
  "type": "Person",
  "stock": true,                 // true for the one face that fills this slot in the starting deck
  "verbs": ["answer", "guard"],  // keys from verbs.json (player cards)
  "rules": "…",                  // for a dungeon card this is its bite
  "prize": "…",                  // dungeon cards only: what you win
  "answeredBy": "Fighter",       // dungeon cards only
  "flavour": "…",
  "status": "provisional",       // decided or provisional
  "basis": "…",                  // which decision the card rests on
  "art": { "subject": "…" }      // the one line that is unique to this card's picture
}
```
Suit and rank show faction and value only. A slot is not tied to one identity: add another file with the same suit and rank and `"stock": false` and it appears as an alternate face.

## Image prompts
A card stores only its `art.subject`. The build composes the full prompt in the order given in `art-direction.json`: style, deck treatment, band framing, subject, suit accent, format, avoid. So one edit to the art direction restyles every card. The full prompt for each card is in `index.json` (`art.prompt`) and behind the Copy button in the page.

The look: a two-ink woodcut. Player cards print dark on bone paper. Dungeon cards print in reverse, bone lines cut out of a black block, so the dungeon deck reads as the player's deck turned inside out. One accent colour per suit.

## Adding or changing a card
1. Add or edit a file under `cards/`.
2. Run `npm run atlas`. It fails with a list if a field is missing, a verb is unknown, or a slot has no stock card or more than one.
3. Commit the card file together with the regenerated `index.json` and `INDEX.md`.

## Status on December 11, 2026
Decided by Nish: a standard 52, suits as Fighter, Rogue, Mage and Cleric, higher cards are cooler (a Knight is a high spade), low cards can be items, no fixed identity per slot.
Provisional: which suit is which class, the rank bands, every name, every rules line and number, the whole dungeon deck and its four families, and the verbs.

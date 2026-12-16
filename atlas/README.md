# Deck atlas

Every card in the shared-deck game, one file per card, with the text an image model needs to draw it.
Browse it as a page (`npm run atlas`, then open `dist-atlas/index.html`) or as a table in [INDEX.md](INDEX.md).

Nothing here is loaded by the game yet. `index.json` is shaped so a build can load it later.

## Layout
| Path | What it is |
|---|---|
| `cards/player/<class>/<value>-<name>.json` | One player card. Classes: `fighter` ♠, `rogue` ♣, `mage` ♦, `cleric` ♥. |
| `cards/dungeon/<type>/<value>-<name>.json` | One dungeon face. Types: `beasts` ♠, `bandits` ♣, `vermin` ♦, `undead` ♥. A face that covers several ranks is named by its range, such as `02-05-petty-thief.json`, and lists them in `ranks`. |
| `cards/hazard/<family>/<nn>-<name>.json` | One hazard. Hazards are dungeon cards (`"deck": "dungeon"`, `"kind": "hazard"`) with a suit and an odd rank from 3 to 9. Families: `barriers` ♠, `traps` ♣, `curses` ♦, `afflictions` ♥. The number in the file name is left over from the first layout and is not the rank. Fields `whileItSits` and `ifLeft` hold the two halves of the rule; `artBand` picks the art framing. |
| `cards/shelf/<old family>/` | Cards set aside for later (`"shelved": true`). They fill no slot. Their art is under `art/shelf/`. |
| `art-direction.json` | The shared art blocks every prompt is built from: style, deck treatment, accent per suit, framing per rank band, format, what to avoid. |
| `verbs.json` | The candidate shared verbs and their working dungeon definitions. |
| `atlas.template.html` | The page shell. The build drops the data into it. |
| `art/<deck>/<folder>/<value>-<name>.png` | Finished card art, same folders and names as the card files. |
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
A card stores only its `art.subject`. The build composes the full prompt in the order given in `art-direction.json`: style, motifs, deck treatment, band framing, subject, suit accent, format, avoid. So one edit to the art direction restyles every card. The full prompt for each card is in `index.json` (`art.prompt`) and behind the Copy button in the page.

The look is future medieval, in Nish's sense: a design and fashion aesthetic that remixes medieval motifs (illuminated borders, marginalia creatures, chainmail, gothic symbols) through modern graphic layouts and gritty print textures. No science fiction or technology is shown. Player cards are black on bone paper. Dungeon cards are the negative, bone on black. One accent colour per suit. Blackletter is for the card frame, set in real type by the game, not drawn into the pictures.

## For the art agent
You need only this repository. Work on the branch `claude/project-thread-lbkusz` until it merges.

1. Read `atlas/art-direction.json` once for the shared look, then `atlas/index.json`. Each entry in `cards` is one picture to make.
2. Use `cards[i].art.prompt` as the prompt, unchanged. It is already composed. If your image model takes a separate negative prompt, move the `avoid` block from `art-direction.json` there.
3. Save the picture to `cards[i].art.image`. That path mirrors the card file: `atlas/cards/player/fighter/10-knight.json` becomes `atlas/art/player/fighter/10-knight.png`.
4. Format: PNG, portrait 5:7, 1500 by 2100 pixels or larger, no text and no frame in the image.
5. Extra takes go beside the pick as `10-knight.v2.png`, `10-knight.v3.png`. The file without a suffix is the one the game uses.
6. Start with the stock cards (`"stock": true`). Do a few per suit and per band first so the look can be checked before the full run.
7. Do not edit prompts in `index.json`; it is generated. To change one picture, edit that card's `art.subject`. To change the look of all of them, edit `art-direction.json`. Then run `npm run atlas` and commit.
8. Commit images with the message `Add card art: <card names>` and push to the same branch. After a run, `npm run atlas` marks which cards have art (`art.hasImage`).

## Showing art in the page
After `npm run atlas`, run `python3 scripts/atlas-thumbs.py` (needs Pillow). It writes small JPEG copies to `dist-atlas/art/`, which the page loads from beside `index.html`. Publish `index.html` together with those files.

## Adding or changing a card
1. Add or edit a file under `cards/`.
2. Run `npm run atlas`. It fails with a list if a field is missing, a verb is unknown, or a slot has no stock card or more than one.
3. Commit the card file together with the regenerated `index.json` and `INDEX.md`.

## Status on December 11, 2026
Decided by Nish: a standard 52, suits as Fighter, Rogue, Mage and Cleric, higher cards are cooler (a Knight is a high spade), low cards can be items, no fixed identity per slot.
Provisional on December 11: which suit is which class, the rank bands, every name, every rules line and number, and the verbs. See the December 12 note below for what has been settled since.

December 12: the dungeon deck was rebuilt as one monster type per suit, all named by Nish: Beasts (Fighters), Bandits (Rogues), Vermin (Mages) and Undead (Clerics). The Bandit and Vermin ladders and all Rogue names are approved by Nish (`"nameStatus": "decided"`). The Beast and Undead ladders are carried over from Underdeck and not yet reviewed. Every rules line, prize and number is still provisional. The first pass (Traps and Locks, Hexes, Afflictions) is on the shelf.

December 13: Nish approved a hazard deck of 20 room cards that are not monsters, four families of five, one per class. Any card of that class answers a hazard. The names are approved; the Delve build may tune the numbers. The hazard look (dungeon ground plus one diagonal accent band, no creatures) is a proposal.

December 14: Nish folded the hazards into the 52-card dungeon deck so every card has a suit and number. In each suit, 2 and 4 are the low monster, 6 and 8 the mid monster, 3, 5, 7 and 9 are hazards the same class answers, and 10 to Ace are unchanged. That is 36 monster slots and 16 hazards. Chained Door, Dart Wall, Binding Rune and Weeping Wound are benched as alternate faces. No file or image path changed.

December 15: Nish asked for distinct art on every card in each deck. The player 52 already had it. In the dungeon deck the 2 and 4, and the 6 and 8, of each suit shared a face, so the 4s and 8s now have their own: Giant Spider and Troll (Beasts), Looter and Brigand (Bandits), Roach Tide and Locust Cloud (Vermin), Zombie and Wight (Undead). Four are promoted alternates that already had art. Looter, Brigand, Zombie and Wight are new and need pictures. Nish approved all eight names; their rules are proposals.

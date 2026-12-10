# Overdeck: art audit and visual identity

December 10, 2026. Companion to [OVERDECK.md](OVERDECK.md) and [DESIGN.md](../DESIGN.md).

## Audit of the first playable
Every picture in the first tower build was borrowed from the dungeon, and most said the wrong thing.

| Where | What it showed | Why it was wrong | Now |
|---|---|---|---|
| Cleric cards | Underdeck's potions (vial, flask, cauldron) | You "sent" a bottle to deal damage. A tower card is a person you send, not a thing you pick up. | Acolyte, Priest, Prelate: robed menders with a light in one hand and a staff or mace in the other, so the damage has a cause. |
| Warrior cards | Bare weapons (dagger, sword, axe, greatsword) | An object with no wielder, and the same drawings as the dungeon's loot. | Squire, Sergeant, Champion. |
| Paladin cards | The dungeon's diamond court (Jack, Queen, King) | Royals, which the tower deliberately avoids, and no shield although the order's job is to guard. | Sentinel, Knight, Paragon, each behind a bigger shield. |
| Bard cards | The Joker for every value | One drawing for nine cards, and a trickster rather than a musician. | Piper, Lutenist, Herald. |
| Card ranks | All values of an order looked alike or changed at odd points | Value did not read from the silhouette. | Three ranks per order (2 to 4, 5 to 7, 8 to 10); the figure gets bigger and better equipped. |
| Suit pips | ♠ ♦ ♥ ♣ beside the value | Playing-card pips say "dungeon deck", and red hearts on Clerics fought the order colors. | An order crest in a roundel: crossed swords, shield, chalice, horn. |
| Bosses | The Warden, the Rustking and the Hollow Crown from the dungeon | Dungeon monsters at the top of a tower, with dungeon names. | The nine officers of the Lantern Court, with second looks for the three two-phase bosses. |
| Progress | The dungeon's horizontal route strip | A climb drawn sideways. | A tower drawn upright, one storey per floor, your banner on the current one. |
| Page | Parchment, graph grid, stains, hatched rock | The delver's map. Nothing said height or sky. | A stone wall against a banded sky that moves from dawn to noon to dusk. |
| Card frame | Dungeon card stock | Indistinguishable from the dungeon at a glance. | Banners on a rod with a colored chief and a dagged hem. |
| Piles and intent | Plain ledger columns and a red box | Fine, but pure dungeon vocabulary. | Small plaques with icons, and the incoming hit on a shield. |

## Identity
Underdeck is ink on parchment, read downward: a map of a place you dig into. Overdeck is slate ink on limewashed stone against open sky, read upward: a wall you climb, hung with your own colors.

**Shared, so they stay siblings:** the woodcut drawing language (flat ink masses, carved paper highlights, hatching, one accent), the three typefaces, hard offset shadows, no glows, no blur, plain-sentence copy.

**Different:**

| | Underdeck | Overdeck |
|---|---|---|
| Material | Parchment and ink | Stone, sky and cloth |
| Ink | Warm brown-black `#24211c` | Cool slate `#1b2430` |
| Color | Two meanings: red harm, blue score | Four tinctures, one per order, plus red for the boss and gold for what you choose |
| Direction | Table seen from above | Stair seen from below: boss on top, company at the bottom, spire at the side |
| Card | Card stock on a map | A banner on a rod |
| Time | The page stains as you descend | The sky moves as you climb |
| Enemies | Monsters | Officers of a household |

**Tinctures.** Warriors gules `#a8322a`, Paladins azure `#2a5f92`, Clerics gold `#a87a14`, Bards purple `#6d3f86`. Purple rather than green so red and green never have to be told apart. Put `t-o-W`, `t-o-P`, `t-o-C` or `t-o-B` on any element: it sets `--tinct` and the art's accent.

**Sky.** `data-stage="1|2|3"` on the `.tower` root picks dawn rose, noon blue or dusk gold under the first stars. It is printed in flat bands, not a smooth gradient.

## Files
- `src/tower-art.ts`: all drawings. `orderArt(order, v)`, `orderRank(order, v)`, `orderEmblem(order)`, `captainArt(order)`, `towerBossArt(key, phase)`, `honourArt(key)` (the eighteen honours), `TOWER_ICON`, `towerBackArt()`, `campArt()`, `orderWindowArt(order)`. Boss and honour lookups fall back to a neutral drawing for unknown keys.
- `src/tower.css`: the look. Scoped to `.tower`, `.t-*` and `#app[data-screen^="tower"]`.
- `tower-gallery.html`: dev-only sheet of every drawing (`?size=180`, `?only=orders|bosses|caps|misc`).

## Rules for new tower art
- Same conventions as `art.ts`: 100 by 100 viewBox, classes only, no hard-coded colors.
- An order card is always a person doing the order's job. If it deals damage, show what it strikes with.
- Officers, never royals. No crowns on enemies.
- One accent per drawing. On order cards it is the order's tincture; on bosses it is red.

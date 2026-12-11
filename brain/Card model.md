# Card model

Source of truth: the files under [atlas/](../atlas/README.md). This note is a summary.

## Player deck
A standard 52. Suit is the class and rank is the value. See [Decisions](Decisions.md) for what is settled.

| Suit | Class | Job (proposed) |
|---|---|---|
| ♠ | Fighter | Force and holding the line. Guard. |
| ♣ | Rogue | Seeing ahead and taking prizes. Scout. |
| ♦ | Mage | Spending power for a big effect. Burn. |
| ♥ | Cleric | Keeping the party standing. Mend. |

Proposed bands: 2 to 5 items, 6 to 10 people, Jack to King heroes, Ace a legendary relic.
A slot can hold more than one face. The atlas has the stock 52 plus 8 alternates, for example a Berserker in the Knight's slot.

## Dungeon deck
Nish's idea: a second deck of inverse-suit cards. Proposed families, each the thing one class exists to deal with: Beasts (♠), Traps and Locks (♣), Hexes (♦), Afflictions (♥). The atlas has a first 52.

## Files
- One card: `atlas/cards/<player|dungeon>/<folder>/<value>-<name>.json`
- Everything at once, with composed image prompts: `atlas/index.json`
- A readable table: [atlas/INDEX.md](../atlas/INDEX.md)

Back to [Home](Home.md).

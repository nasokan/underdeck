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
Nish's direction: a second deck with one monster type per suit.

| Class | Strong against | Name | Notes |
|---|---|---|---|
| Fighter | Beasts | Beasts | Single big hitters. |
| Mage | Swarm or mob types | open (Vermin proposed) | Takes Underdeck's Pack rule. |
| Rogue | Human enemy types | Bandits (decided) | Knave is a rank within them. Mechanic open. |
| Cleric | Undead | Undead (decided) | Rise again. Heals and wards hurt them. |

The atlas still holds the earlier first pass (Beasts, Traps and Locks, Hexes, Afflictions). It will be reworked once the swarm type is named and the Bandit mechanic settles.

## Files
- One card: `atlas/cards/<player|dungeon>/<folder>/<value>-<name>.json`
- Everything at once, with composed image prompts: `atlas/index.json`
- A readable table: [atlas/INDEX.md](../atlas/INDEX.md)

Back to [Home](Home.md).

# Card model

Source of truth: the files under [atlas/](../atlas/README.md). This note is a summary.

## Player deck
A standard 52. Suit is the class and rank is the value. See [Decisions](Decisions.md) for what is settled.

| Suit | Class | Ability (accepted, subject to balance) |
|---|---|---|
| ♠ | Fighter | Join: adds its value to another ally's fight. |
| ♣ | Rogue | Scout: flips a face-down Bandit before you commit. |
| ♦ | Mage | Burn: fights every Vermin in the room at once. |
| ♥ | Cleric | Mend: heals you or restores a wounded ally. Undead it beats do not rise. |

Proposed bands: 2 to 5 items, 6 to 10 people, Jack to King heroes, Ace a legendary relic.
A slot can hold more than one face. The atlas has the stock 52 plus alternates, for example a Berserker in the Knight's slot.

## Dungeon deck
One monster type per suit, all named by Nish. Every card has its own face; the 4s and 8s are proposals from December 15.

| Suit | Type | Weak to | Trait | Ladder |
|---|---|---|---|---|
| ♠ | Beasts | Fighters | Single big hitters | Wild Boar 2, Giant Spider 4, Dire Wolf 6, Troll 8, then Cave Bear, Basilisk, Manticore, Wyrm, The Elder Beast (not reviewed) |
| ♣ | Bandits | Rogues | Face down | Petty Thief 2, Ruffian 4, Cutthroat 6, Brigand 8, Highwayman 10, Knave, Poisoner, Bandit King, The Robber Baron (approved) |
| ♦ | Vermin | Mages | Pack | Rat Swarm 2, Roach Tide 4, Bat Cloud 6, Locust Cloud 8, Spider Brood 10, Imp Gang, The Brood Mother, The Rat King, The Plague (approved) |
| ♥ | Undead | Clerics, whose heals and wards hurt them | Rise | Skeleton 2, Zombie 4, Ghoul 6, Wight 8, Wraith 10, Revenant, Banshee, Lich, Bone King (not reviewed) |

Bandit rank names must not cross over with Rogue card names.
You have your own health, starting at 20 (tentative). Party health, how cards are used up, and Jokers are open.
The first dungeon pass (Traps and Locks, Hexes, Afflictions) is on the shelf under `atlas/cards/shelf/`.

## Hazards inside the dungeon deck
Since December 14 hazards are dungeon cards with a suit and number, so the dungeon deck is one standard 52: 36 monster slots and 16 hazards. A hazard is a thing or a condition, and any card of the matching class answers it.

| Rank | ♠ Beasts and Barriers | ♣ Bandits and Traps | ♦ Vermin and Curses | ♥ Undead and Afflictions |
|---|---|---|---|---|
| 2 | Wild Boar | Petty Thief | Rat Swarm | Skeleton |
| 3 | Portcullis | Tripwire | Hex | Rot |
| 4 | Giant Spider | Ruffian | Roach Tide | Zombie |
| 5 | Cave-in | Snare | Whispers | Blight |
| 6 | Dire Wolf | Cutthroat | Bat Cloud | Ghoul |
| 7 | Barricade | Spike Pit | Darkness | Fever |
| 8 | Troll | Brigand | Locust Cloud | Wight |
| 9 | The Sealed Gate | The False Floor | The Black Seal | The Wasting |
| 10 to Ace | unchanged | unchanged | unchanged | unchanged |

Benched as swap faces: Chained Door, Dart Wall, Binding Rune, Weeping Wound.

## Files
- One card: `atlas/cards/<player|dungeon|hazard>/<folder>/<value>-<name>.json`
- Everything at once, with composed image prompts: `atlas/index.json`
- A readable table: [atlas/INDEX.md](../atlas/INDEX.md)

Back to [Home](Home.md).

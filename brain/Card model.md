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
One monster type per suit, all named by Nish. A name can cover several ranks.

| Suit | Type | Weak to | Trait | Ladder |
|---|---|---|---|---|
| ♠ | Beasts | Fighters | Single big hitters | Wild Boar 2 to 5, then Dire Wolf, Cave Bear, Basilisk, Manticore, Wyrm, The Elder Beast (not reviewed) |
| ♣ | Bandits | Rogues | Face down | Petty Thief 2 to 5, Cutthroat 6 to 9, Highwayman 10, Knave, Poisoner, Bandit King, The Robber Baron (approved) |
| ♦ | Vermin | Mages | Pack | Rat Swarm 2 to 5, Bat Cloud 6 to 9, Spider Brood 10, Imp Gang, The Brood Mother, The Rat King, The Plague (approved) |
| ♥ | Undead | Clerics, whose heals and wards hurt them | Rise | Skeleton 2 to 5, Ghoul 6 to 9, Wraith 10, Revenant, Banshee, Lich, Bone King (not reviewed) |

Bandit rank names must not cross over with Rogue card names.
You have your own health, starting at 20 (tentative). Party health, how cards are used up, and Jokers are open.
The first dungeon pass (Traps and Locks, Hexes, Afflictions) is on the shelf under `atlas/cards/shelf/`.

## Hazard deck
Approved by Nish on December 13. Room cards that are not monsters: things and conditions. Any card of the matching class answers one. The fifth in each family is the rare, nasty one.

| Suit | Family | Answered by | Cards |
|---|---|---|---|
| ♠ | Barriers | Fighters break them | Barricade, Portcullis, Cave-in, Chained Door, The Sealed Gate |
| ♣ | Traps | Rogues disarm them | Tripwire, Spike Pit, Snare, Dart Wall, The False Floor |
| ♦ | Curses | Mages dispel them | Hex, Darkness, Binding Rune, Whispers, The Black Seal |
| ♥ | Afflictions | Clerics cure them | Rot, Fever, Blight, Weeping Wound, The Wasting |

## Files
- One card: `atlas/cards/<player|dungeon|hazard>/<folder>/<value>-<name>.json`
- Everything at once, with composed image prompts: `atlas/index.json`
- A readable table: [atlas/INDEX.md](../atlas/INDEX.md)

Back to [Home](Home.md).

# The Delve: 52 against 52 (full-deck variant)

**This branch is a variant, not the live game.** The Delve as published lives on `claude/project-thread-hrqwn0` (PR 11). This branch (`claude/project-thread-ygg6lr`) changes the defaults to the full-deck game below and is published as its own artifact, "The Delve: 52 against 52". The earlier shape is still in the code as `CLASSIC` in `rules.ts` and its tests still run against it. Everything under "The Delve (first playable)" further down describes that earlier shape.

## What Nish asked for (December 15)
- "what do you think about making them have to face all 52?" and "why dont we have access to our whole deck too?", then "yeah can we do it as a separate branch and artifact".
- "lets have the hazard cards appear in the same row as the others. Its like each room in a dungeon has some hazards and some monsters you need to tackle with your party."
- "to make it harder let's not let the low card items attack anymore unless used by a character suit?? Maybe they still serve a purpose against hazards though?"

## Every dungeon card has its own face (December 16)
Nish approved eight new faces so no monster repeats: Giant Spider and Troll (4 and 8 of Beasts), Looter and Brigand (Bandits), Roach Tide and Locust Cloud (Vermin), Zombie and Wight (Undead). Names and pictures come from the atlas. In this game they are plain monsters of their type: the one-line rules the atlas gives them are a first pass Nish has not reviewed, so none is built and the balance numbers below are unchanged.

## Wound limit, regrouping and the kept hand (December 16)
Nish's answers to the playtest proposals: wound limit "sounds good"; forcing hazards no ("leave it to make hazards annoying"); carrying two items no; leftover monsters "should hit you and regroup with the floor's ace"; "yeah we can do the keep your hand draw to six". Built:
- **Wound limit** (`woundLimit` 5). At five wounded cards the party breaks and the delve ends. A Cleric restoring a card frees a place. Claude's reading: the wound that would be the fifth is never offered (you take the gap); a wound a hazard forces can still be the fifth.
- **Regroup** (`regroup` 1). A monster left standing hits you in full, then waits face up, as it is, with the Ace that closes the floor. Left standing in the Ace's own room it only hits.
- **Kept hand** (`keepHand` 1). Cards you do not play stay; you draw back up to six. Portcullis, the False Floor and the Toll Gate now empty the hand. Claude's addition: any card can be **set aside** to the spent pile (`setAside`), because a kept hand clogged with items: the planner won 65% keeping items and 83% setting every unused item aside.

| | Planner (400) | Careless (1,200) |
|---|---|---|
| Before these three | 76% | 6% |
| **Now** | **83%** | **4.5%** |
| Wound limit off | 51% in a short run (the planner over-wounds without the limit pricing) | 2% |
| Kept hand off | 75% | 2% |

Deaths are still on floor four. About 2.5 wounds a delve, so the limit of five is seldom hit by a careful player; it is what stops the free kills on the last floor.

**Pairs and runs, under test, off by default** (`pairs`, `runs`; in the browser set the storage key `underdeck-fulldelve-trial` to `pairs,runs` and start a new delve). A pair is two cards of one rank fighting one monster with their sum, any class, items included. A run is three in a row in one suit fighting every monster in the room with their sum. Planner, 150 delves each: pairs 92%, runs 84%, both 95% (base 83%). Pairs are a plain power boost of about nine points; runs almost never come up because the planner does not hold cards for them. Not approved to ship. Trump and mirrors are not built.

## The rules as built
| | The Delve (live) | 52 against 52 |
|---|---|---|
| Dungeon | 27 or so of the 52, drawn at random | All 52, each dealt once |
| Your party | 20 cards picked for you | Your whole deck of 52 |
| Shape | 3 floors of 3 rooms | 4 floors: 3 rooms of four cards, then an Ace alone (16 rooms) |
| Order | Rooms get harder | Strict bands: floor one is 2 to 4, floor two 5 to 7, floor three 8 to 10, floor four Jack to King. An Ace closes each floor |
| Cards dealt a room | 5 | 6 |
| Low items (2 to 5) | Fight alone | Cannot fight alone. A character (6 to King) carries one item into a fight and adds its number |
| Hazards | Plaques above the room | Cards in the same row as the monsters, dashed frame, a tab naming the suit that ends them |
| Counting | none | A Decks sheet shows which dungeon cards are behind you and where your own cards are |

## Claude's defaults here, not reviewed by Nish
- **Four floors of 13, an Ace closing each** (`floorRooms` 4, `rooms` 16). Which Ace closes which floor is set by the seed. The Ace counts 14, 16, 18, 20 by floor (`bossBonus` 0, 2, 4, 6), since one card alone against six of yours was no threat.
- **Strict bands** (`spread` 0). It makes counting simple. A side effect: floor two holds eight of the sixteen hazards (the 5s and 7s) and only four monsters (the 6s); floor four holds no hazards. `spread=4` blends neighbouring floors and plays about the same (83% and 14% in a short run, before the Ace bonus).
- **Six cards a room** (`alliesPerRoom`). With five, the last floor was a wall: the planner won 33%. Six means you see your whole deck by about room 10, your spent cards come back once, and floor four is fought by everyone who is not wounded. That is where a wound costs you.
- **An item is carried by any character, one item a fight** (`wield` 1, `wieldMax` 1). `wield=2` (only a character of the item's own suit) left more items idle. If the pair falls short the character can take the blow.
- **Aces fight alone** (`aceLeads` 1). Nish said "low card items". The Ace is an item by name but counts 14, so it leads its own fight and is not carried. Without this the planner wins 61%.
- **Items against hazards:** unchanged. Any card of the suit ends a hazard, so a low item is the cheap answer; 13 of the 16 hazards get answered in a typical delve. Items also keep their small tricks (Rogue item cuts a Bandit, Mage item burns Vermin, Cleric item heals).
- **Crooked Halls is out of the omen pool:** every hazard is already dealt, so no room can hold one more.
- **Gold is divided by three** (`goldDiv`), because there are about three times as many cards to beat and training prices are unchanged. A delve earns about 100.
- **Prestige tiers 2 and 5 changed** to fit the shape: tier 2 is "each floor's Ace counts 3 more", tier 5 is "every hazard bites and each Ace counts 3 more again".
- Health is still 20, the stairs rest is still 5, leftover monsters still hit in full, Jokers are still out.

## Balance (planner 500 delves, careless 1,500)
| | Planner | Careless |
|---|---|---|
| **52 against 52, as built** | **76%** | **6%** |
| The live Delve, for comparison | 95% | 24% |

- **Length:** 16 rooms against 9, and 52 dungeon cards against about 30. About 81 of your cards are dealt.
- **Where runs end:** almost nobody dies before room 10. The planner's deaths are on floor four (rooms 13 to 15); the careless player's are spread over floors three and four.
- **Do low items feel useless?** About 30% of dealt cards cannot lead a fight. Of all cards dealt, 18% are neither played nor carried, and six in ten of those are items, so about one dealt card in nine is an item that did nothing. They are not lost: unused cards come back when the deck turns over.
- **Damage:** Undead do half of it (12.6 of 24 a delve). Hazards left standing cost 8.5 health a delve.

What moved the number while tuning (150 to 200 planner delves each):
| Setting | Planner | Careless |
|---|---|---|
| Five cards a room, items need a character, Aces are items | 19% | 0% |
| Same, but items fight alone as in the live game | 67% | 0% |
| Five cards, Aces fight alone | 33% | 0% |
| Five cards, Aces fight alone, 24 health | 45% | 1% |
| Six cards, Aces are items | 61% | 4% |
| Six cards, Aces fight alone, no Ace bonus | 80% | 14% |
| **Six cards, Aces fight alone, Ace bonus 0, 2, 4, 6** | **76%** | **6%** |

Known soft spots: a wound is nearly free on floor four, as before. Floor one is very gentle (2s, 3s and 4s) apart from its Ace.

# The Delve (first playable)

A dungeon mode prototype built on the decisions in `brain/Decisions.md`. It is a separate page (`delve.html`) and does not touch Underdeck.

```bash
npm run dev               # then open http://localhost:5173/delve.html
npm run delve:sim -- 5000 # scripted playthroughs; add knob=value to try a change, --naive for the careless player
npm run delve:artifact    # single-file dist-delve/index.html for the Claude artifact
npm run delve:assets      # refresh card names and small art from the atlas (needs Pillow)
```

| File | Role |
|---|---|
| `src/delve/rules.ts` | All rules, no DOM. Every undecided number is a knob on `Cfg` (`DEFAULTS`). |
| `src/delve/ui.ts`, `delve.css` | The screen. |
| `src/delve/gen/` | Generated from the atlas by `scripts/delve-assets.py`. Do not edit. |
| `scripts/delve-policy.ts` | The scripted player. It searches every line of play inside the current room and never reads a face-down Bandit, later rooms or the draw. |
| `scripts/delve-sim.ts` | Runs many delves and reports win rate and where runs die. |
| `tests/delve.test.ts` | Rules tests. |

## Decided by Nish
Own health starting at 20 (tentative). The room deals three monsters and four allies face up, one unused ally carries over, no hand. Falling short: take the gap as damage or the ally is wounded for the delve. Beasts, Vermin (pack), Bandits (face down), Undead (rise). Class abilities: Fighters join a fight, a Mage fights every Vermin, a Rogue flips a Bandit and still fights, a Cleric heals or restores in place of fighting and its Undead kills stay down.

Items fight alone with their number (December 12, "sure lets items fight alone"), after Nish found item-heavy rooms left them with useless cards.

## Defaults chosen for this build (Claude's, all easy to change)
- **Length:** three floors of three rooms (was 8 rooms), 27 monsters drawn from the 52 and sorted so rooms get harder (rooms 1 to 3 weakest, 7 and 8 strongest).
- **Party:** 20 cards, five per class, at least two of them people (three before items could fight). With all 52 a card shows up once at most, so a wound would cost nothing. Twenty cards cycle about once in eight rooms.
- **Items** (2 to 5 and the Ace) fight with their number, or do a small version of their class trick: a Rogue item turns up a Bandit and cuts it by its number, a Mage item burns every Vermin for its number, a Cleric item heals you. A Fighter item can join a fight like any Fighter. **An item cannot take the blow** (`itemsWound`): if it falls short you take the gap. Without that limit every monster can be removed by wounding a spare 2, and the scripted player wins every delve.
- **After a clean win** the card is spent. Spent cards shuffle back when the deck runs out, at no cost. Wounded cards do not come back unless a Cleric restores one (the strongest).
- **Rise:** every Undead rises once at half its number, rounded down, in the same room, unless a Cleric led the fight.
- **Leaving:** a monster still standing hits for its full number.
- **Rewards:** gold for each clean win and each hazard answered; banked for training (see below).
- **Mage:** no cap. **Beasts:** no bonus. **Pack:** +1 per other Vermin.
- **Not in this build:** Jokers, the shadow mechanic, card rules text from the atlas beyond the class tricks.

## Prestige (December 15)
Nish: "make sure we're finding ways to incorporate prestige mechanics into the delve runs with increased dungeon difficulty". Everything below is Claude's default, not reviewed.

Winning at your highest open tier opens the next (`PRESTIGE` in `rules.ts`, knob `tier`). Each tier keeps every rule below it and adds one. Gold is multiplied by the tier. The first win at each tier leaves a mark: 1 more starting health for good (`MARK_HP`). Training and gold are never reset. The tier for the next delve is picked on the Training sheet or the end sheet.

| Tier | Adds | Gold | Planner | Careless | Careless, some training |
|---|---|---|---|---|---|
| Base | | 100% | 95% | 24% | |
| 1 | Every monster counts 1 more | 125% | 93% | 15% | 29% |
| 2 | Floor two turns up four cards a room | 150% | 89% | 7% | 19% |
| 3 | No rest on the stairs | 175% | 86% | 5% | 13% |
| 4 | Every monster counts 2 more | 200% | 80% | 2% | 6% |
| 5 | Every hazard also bites for its number; floor one turns up four cards | 250% | 35% | 0.5% | 1% |

Planner 400 delves a tier, careless 1,000, no marks counted. "Some training" is one level of each sigil and two of Vigor. With every training bought, tier 5 is 85% for the planner and 8% for the careless player.

## Hazards are cards of the 52 (December 14)
Nish: "we have drifted away from core deck style since the hazard cards dont have a suit and number", then proposed putting hazards in the repeated low monster slots, and said "sure" to this layout. It replaces the separate hazard deck in the next section; the hazard effects there still hold.

| Rank | Spades | Clubs | Diamonds | Hearts |
|---|---|---|---|---|
| 2, 4 | low Beast | low Bandit | low Vermin | low Undead |
| 3 | Portcullis | Tripwire | Hex | Rot |
| 5 | Cave-in | Snare | Whispers | Blight |
| 6, 8 | mid Beast | mid Bandit | mid Vermin | mid Undead |
| 7 | Barricade | Spike Pit | Darkness | Fever |
| 9 | The Sealed Gate | The False Floor | The Black Seal | The Wasting |
| 10 to A | unchanged | unchanged | unchanged | unchanged |

So the dungeon deck is 36 monsters and 16 hazards. Chained Door, Dart Wall, Binding Rune and Weeping Wound are benched as swap faces: their rules and art stay in the code (`HAZARDS` entries with no `v`) but are never dealt.

**Claude's defaults for this, not reviewed by Nish.**
- **The number as bite** (`hazardBite` 1): a hazard whose only cost for leaving it was health now takes its number. Portcullis, Tripwire and Rot 3, Blight 5, Spike Pit 7, The Sealed Gate 9. Hazards that already do something else when left (wound or lose a card, follow you, the Barricade's monster) keep that and take no health. Making every hazard bite for its number as well (`hazardBite=2`) drops the careless player from 10% to 5% in the same setting, so it was not adopted.
- **A hazard takes a card slot.** A room turns up three dungeon cards on floors one and two and four on floor three (`cardsByFloor` 3, 3, 4); the ones that are not hazards are monsters. Before, hazards were on top of three monsters. Without this the game got much harder, because taking 3, 5, 7 and 9 out of the monsters raised the average monster from 8 to 8.9 (careless 6% with three monsters plus hazards).
- **Floors turn up ranks** (`hazardRanks`): floor one only 3s, floor two 3s and 5s, floor three 5s, 7s and 9s. Floor one has a hazard in about one room in three (`hazardsByFloor` 0.34, 1, 1.3). The Crooked Halls omen adds a hazard on top of the room's cards.
- Answering a hazard pays its number in gold, like beating a monster.
- On screen hazards are still plaques above the room, now with rank and suit on the left.

**Balance (planner 1,000 delves, careless 3,000).**
| Setting | Planner | Careless |
|---|---|---|
| Before (separate hazard deck, hazards on top of 3 monsters) | 94% | 15% |
| Hazards in the deck, still on top of 3 monsters | not run | 6% |
| Hazards in the deck, 3 cards then 4 and 4 | not run | 10% |
| **Current: 3, 3 and 4 cards a room** | **95%** | **24%** |

Almost every careless death is now on floor three (rooms 7 to 9); floors one and two are gentle.

## The hazard deck and floors (December 13, later)
Nish approved a 20-card hazard deck ("yeah this works lets build it") and asked for several rooms a floor, hazards as extra cards in the room, five allies a room, a double-hazard omen and hazards stacking deeper. Nish picked Barricade as the Fighter hazard. This replaces the four-hazard version described in the next section.

**Shape.** Three floors of three rooms (`rooms` 9, `floorRooms` 3). Each room deals three monsters and five allies. Hazards are extra: none on floor one, one a room on floor two, one or two on floor three (`hazardsByFloor` 0, 1, 1.3; the fraction is the chance of a second). The rare card of each family only appears on floor three. A room never gets two hazards of one family, and a hazard is never dealt twice in a delve. One omen a floor; Crooked Halls now means one more hazard in each room. On the stairs you rest and heal 5 (`floorRest`), gold is banked and training can be bought and starts at once.

**The deck** is `HAZARDS` in `rules.ts`, and the atlas has the same 20 under `atlas/cards/hazard/`. Any card of the family's class answers one; it pays 4 gold (8 for a rare).

| Card | While it sits | If you leave it |
|---|---|---|
| Barricade | The monster behind it cannot be fought | That monster hits in full |
| Portcullis | No card carries over | Lose 2 |
| Cave-in | One dealt card is buried | That card is wounded |
| Chained Door | Gold won here is locked behind it | No gold here |
| The Sealed Gate | Needs a Fighter of 10 or two Fighters | Lose 5 |
| Tripwire | Each fight costs 1 | Lose 2 |
| Spike Pit | The first card played is wounded | Lose 3 |
| Snare | The lowest card is held | That card is spent |
| Dart Wall | Waits | Lose 4 |
| The False Floor | Waits | No carry, best unused card wounded |
| Hex | Cards count 2 less | Follows |
| Darkness | Monsters face down | Follows |
| Binding Rune | Monsters count 1 more | Lose 2 |
| Whispers | The highest card is held | That card is spent |
| The Black Seal | Class abilities and item tricks off | Follows |
| Rot | No healing | Lose 2 |
| Fever | Lose 1 on leaving | Follows until cured |
| Blight | Undead rise at full | Lose 2 |
| Weeping Wound | Wounds here cannot be restored | Lose 3 |
| The Wasting | Full health 2 lower | Follows until cured |

**Claude's readings of the table, not reviewed by Nish.**
- A held card (Cave-in, Snare, Whispers) is never one that could answer that hazard, so the hazard can always be answered if you were dealt the class.
- The False Floor: the approved text was "lose the ally you carry over". As written a player just carries nothing, so it wounds the best unused card and stops the carry.
- Answering the Spike Pit itself does not spring it; any other card played first does.
- A hazard that follows keeps following until answered, across floors, and counts toward the three a room can hold.
- Slipping away skips health loss only. Held cards, followers and locked gold still apply.
- Footwork is one level at 120 gold (was two): two slips took the planner to 99%.
- Rest on the stairs (5 health) is new, added because nine rooms and extra hazards were too hard without it.

**Balance (planner 1,500 delves, careless 3,000).**
| Setting | Planner | Careless |
|---|---|---|
| Before this change (8 rooms, 4 allies, hazard replaces a monster) | 87% | 32% |
| New shape with no hazards at all | not run | 55% |
| **Current** | **94%** | **15%** |
| Current with rest 6 and one more easy room (`tiers=4,3`) | 95% | 19% |
| Current but floor three never doubles (`hazardsByFloor=0,1,1`) | not run | 24% |

Five allies make the monsters easier and the hazards take that back, but only from a player who plays cards in a poor order: the careless player answers every hazard at once with its weakest matching card and never heals. The planner leaves about half the hazards standing on purpose (Barricade, Snare and Chained Door are often cheap to leave). The gap between careful and careless play is wider than before.

## Hazards, omens and training, first version (December 13, superseded above)
Nish asked for these three ideas, first built by mistake on the original Underdeck (branch `claude/dungeon-hazards`, left unmerged), to be brought into The Delve. Nish's direction: hazards should feel slightly different from monsters; Rival is rejected as the Fighter hazard; Jokers stay out. Everything below is Claude's translation and default, not yet reviewed.

**Hazards.** One per class: Barricade (Fighter), Trap (Rogue), Curse (Mage), Affliction (Cleric). A hazard takes the place of one monster in rooms 2, 4, 6 and 7 (`hazardRooms`). It has no strength to beat. Any card of its class, whatever its number, answers it; the card is spent, the hazard is stamped (Broken, Disarmed, Dispelled, Cured) and pays its number plus 3 in gold. While it sits it changes the room, and if you leave it there it costs its number in health (`hazardBase` 2, plus 1 every two rooms).

| Hazard | While it sits |
|---|---|
| Barricade | The monster behind it cannot be fought. |
| Trap | Each fight costs you 1 health. |
| Curse | Your cards count 2 less in a fight. |
| Affliction | You cannot heal. |

The hazard is always face up and answering is always a choice, so no card is spent without the player choosing it, and there is no item that deletes a hazard for free.

**Omens.** Two a delve (`omenStarts` rooms 3 and 6, each lasting to the room before the next or the end), named ahead of time in a line above the room. Grave Fog (one more monster enters face down), Lean Season (heals 2 less), Damp Stone (items count 2 less), Blood Moon (monsters +1), Toll Gate (no card carries over), Crooked Halls (hazards cost 2 more), The Tithe (half gold), Restless Dead (Undead rise at full).

**Training.** Gold is banked when a delve ends and kept in the browser (`underdeck-delve-meta-v1`). It buys: a sigil per class (+1 to that class's cards, 3 levels, 40/60/80), Vigor (+2 health, 3 levels, 40/60/80), Footwork (one slip a delve: leave a room and take no hits, 2 levels, 80/120). A delve earns about 100 gold.

**Balance (3,000 delves each).**
| Setting | Planner | Careless |
|---|---|---|
| Before (no hazards or omens) | 92% | 28% |
| Hazards only | 92% | not run |
| Omens only | 86% | 25% |
| **Current: both, no training** | **87%** | **32%** |
| All four sigils at 1 | 93% | 43% |
| Vigor 3 | 95% | 43% |
| Footwork 2 | 99% | 32% |
| Everything bought | 100% | 83% |

Hazards barely move the win rate because they replace a monster; omens are what make it harder. Footwork is very strong for a careful player and may need a higher price or one level. Art: the Trap and Affliction borrow shelved atlas pictures (False Chest, Spore Cloud); Curse and Barricade have none yet.

## Balance after items fight alone (December 12, later)
| Setting | Planner wins | Careless player wins |
|---|---|---|
| Before: items cannot fight, 3 people a class | 63% | 3% |
| Items fight, items may take the blow, 3 people | 100% | not run |
| Items fight, cannot take the blow, 3 people | 97% | 42% |
| **Current: items fight, cannot take the blow, 2 people** | **92%** | **28%** |
| Items fight, cannot take the blow, no people floor | 78% | 13% |

Before the change 26% of dealt cards could not lead a fight and 27% of rooms were dealt fewer leaders than monsters; both are now zero, and hits from monsters left standing fell from 20 a delve to 4. Other options tested and not adopted: dealing five allies (98% for the planner even under the old rules), carrying two (no gain while the room still holds four: 90%).

## Balance evidence for the first build (5,000 seeded delves each, December 12)
| Player | Wins | Notes |
|---|---|---|
| Scripted planner, defaults | 63% | No deaths before room 4; most in rooms 7 and 8. 16% of wins end on 5 health or less. About 3 wounds a delve. |
| Careless player (strongest ally at the strongest monster, no tricks) | 3% | Dies in rooms 4 to 6. |

What moved the number (2,000 delves each, planner): party with no people floor 18%, four people per class 89%, five allies a room 97%, health 16 gives 52% and 24 gives 74%, 6 rooms 74% and 10 rooms 56%, no Rise 79%, Mage capped at one Vermin 61%, Beasts +2 62%, Pack +2 64%, reshuffle costing 2 health 60%.

Findings to weigh:
- Undead cause over half of all damage taken (13 of 23 a delve). Rise is the strongest monster rule by far; Pack and face-down Bandits barely move the win rate.
- Monsters left standing do most of the damage (20 a delve), because items cannot fight. The people floor in the party is the biggest single lever.
- A wound gets cheaper as the delve goes on and is free in the last room, since the card would not have come back anyway.
- The planner is a careful player with no foresight past the room. Treat 63% as a ceiling for a first-time human.

## Look and feel
The screen is laid out like the cards. The dungeon is a black field, your side is a sheet of bone paper, and one red and one blue do all the colour work: red is harm and health, blue is help (a join, a safe pick).
- **One screen a turn.** Card width comes from the window's height as well as its width (`--cw` in `delve.css`), so monsters, your cards and the buttons fit without scrolling from about 600px tall, at the 750px side pane and on a phone.
- **Nothing is a clean vector box.** Frames, slips and the paper edge are drawn through the `#ink0` to `#ink2` SVG filters added in `ui.ts`, so lines wobble like a pressed edge and neighbours differ. A print grain sits over the whole page. Cards sit a fraction of a degree off square.
- **The background** is a black stone wall (`src/delve/wall.ts`): masonry, damp and grit from SVG noise, and scratched graffiti of the kinds found on real medieval walls (daisy wheel, tally marks, cross, ship, Marian mark, merchant's mark). It is fixed behind the cards and is decoration only. Nish asked for this and for the red paragraph mark to go.
- **Health** is a row of mail rings that break. **The route** is a run of arches. **The rubric** (the bold line above your cards) always says what a tap will do, and under it what just happened, using card names.
- **Outcomes are stamped on the monster** before you commit: Wins, Short by 3, Unknown.
- Rank and suit sit straight on the art, in the suit colour on bare paper or in bone with a dark edge where colour runs under them (`field` in `gen/art.json`).
- Ruled out: boxed stat tiles, a coloured bar down the left of a callout, hard offset shadows, glows, rounded panels, tick emoji, all-caps labels.

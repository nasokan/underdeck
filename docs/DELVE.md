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
- **Length:** 8 rooms, 24 monsters drawn from the 52 and sorted so rooms get harder (rooms 1 to 3 weakest, 7 and 8 strongest).
- **Party:** 20 cards, five per class, at least two of them people (three before items could fight). With all 52 a card shows up once at most, so a wound would cost nothing. Twenty cards cycle about once in eight rooms.
- **Items** (2 to 5 and the Ace) fight with their number, or do a small version of their class trick: a Rogue item turns up a Bandit and cuts it by its number, a Mage item burns every Vermin for its number, a Cleric item heals you. A Fighter item can join a fight like any Fighter. **An item cannot take the blow** (`itemsWound`): if it falls short you take the gap. Without that limit every monster can be removed by wounding a spare 2, and the scripted player wins every delve.
- **After a clean win** the card is spent. Spent cards shuffle back when the deck runs out, at no cost. Wounded cards do not come back unless a Cleric restores one (the strongest).
- **Rise:** every Undead rises once at half its number, rounded down, in the same room, unless a Cleric led the fight.
- **Leaving:** a monster still standing hits for its full number.
- **Rewards:** gold for each clean win and each hazard answered; banked for training (see below).
- **Mage:** no cap. **Beasts:** no bonus. **Pack:** +1 per other Vermin.
- **Not in this build:** Jokers, the shadow mechanic, card rules text from the atlas beyond the class tricks.

## Hazards, omens and training (December 13)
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

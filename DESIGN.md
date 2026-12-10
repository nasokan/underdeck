# Underdeck — visual design

## Concept: the delver's map
The game is played on a page from a pen-and-paper dungeon module. The page is aged paper with a faint inked masonry pattern, like a dungeon wall (`--stones` in `src/illuminated.css`). Only the room floor keeps the graph grid.
The current room is drawn on it the way old dungeon maps draw rooms: a heavy inked wall,
cross-hatched rock outside it, a gridded floor inside. Cards are pieces of card stock laid on the map.
Everything else (health, gold, the log, the shop) reads like the margins of a character sheet:
ruled lines, tick boxes and ledger columns, not floating UI panels.

The woodcut art (black ink on bone) already lives in this world, so the interface is built from
the same two materials: paper and ink.

## Palette
| Token | Use |
|---|---|
| `--page` #e9dec4 | the map sheet |
| `--card` #f6efdc | card stock, sheets, the action bar |
| `--ink` #24211c | text, walls, outlines, the art |
| `--ink-soft` #5d5547 | secondary text |
| `--grid` #3e6a8a | the blue lines of the graph paper; also Glory, chain and selection, so "score" reads as the map's own blue |
| `--rubric` #a3281e | red rubrication: harm, HP, bosses, fatal moves, the logo's initial |
| `--ochre` #956813 | gold, and nothing else |

Light only. Red and blue never decorate; each one means something (harm vs. score).

## Type
All three faces ship inside the build through `@fontsource` (see `src/main.ts`), so the page never falls back to a system serif.
- **New Rocker**: the dungeon face. Logo, floor and room names, card names, relic names, stamps. Never for running text or buttons.
- **Overlock**: everything people read or press. A humanist face with a little flare, legible at the sizes of card tips and the phone action bar. Buttons use its black weight.
- **Germania One**: large numerals only (card ranks, HP, Glory, gold, Fury, coin prices). Small inline numbers stay in Overlock.
- Labels are sentence case in the body face. No tracked all-caps micro-labels.
- Headings with the class `illum` get an illuminated initial: a red block with a paper letter, like a rubricated manuscript.

## Components
- **Room**: a map room with a hatched-rock frame, a 3px ink wall and a graph-paper floor. The door gap at the top is where cards come in.
- **Health**: a row of tick boxes, as on a character sheet. Filled boxes are HP you have; lost HP is struck through in red.
- **Glory**: a ruler. Tick marks every tenth of the target, filled with blue hatching.
- **Buttons**: the form says what kind of act it is. `ui.ts` `btn()` sets `data-kind`; the forms live in `src/illuminated.css`.
  - *Plate*: commits the main action. Solid ink with notched corners.
  - *Chit*: one choice among several. A printed block with an inked glyph well (`src/glyphs.ts`).
  - *Ticket*: a fatal move. Red, with perforated ends.
  - *Tag*: a price. A luggage tag with a punched hole and a coin showing the cost.
  - *Door*: leaves a place (flee, descend, leave the stall). Arched, with a threshold.
  - *Notice*: pinned to the board with a red tack (daily dungeon, share).
  - Cancel is a round seal. Asides (view deck, codex, sound) are wavy-underlined ink, not boxes.
- **The page ages**: `html[data-depth]` darkens the paper and raises the stain layer from Depth 3 down. Lairs rule the room in red.
- **Relics**: common relics have a plain icon frame, rare a blue double rule with a Rare stamp, legendary a red and ochre frame with a Legendary stamp. Curses are written in red. Tags are dotted-underline words.
- **Marks**: a badge in the card's top-right strip plus a border treatment per mark (ochre Gilded, blue Honed, double blue Keen, green Hallowed, red Marked, a stacked shadow for Echo).
- **Relic icons**: struck plaques with corner studs, a hatched ground and a hard shadow. Rare plaques are blue with an arched top; legendary ones are red and ochre with a sunburst behind the icon.
- **Relic offers**: scraps of parchment (`.parch`) with an uneven edge, foxed corners and a pinhole. Rare scraps carry a blue rule, legendary ones a red edge and a wax seal.
- **Goods**: each is a different object on the stall. Scrolls sit between two rollers, crates are nailed slats, the tonic is an arched apothecary label, a sigil is a dark stamped tile, the bounty is a notice torn off the board. Emblems are in `GOOD_ART` (`src/glyphs.ts`).
- **Curio case**: a glass-fronted cabinet in the shop for the one rare or legendary relic.
- **Margin notes**: first-run hints, in italics with a quill and a blue rule. One at a time, dismissable for good.
- **End sheets**: a black-bordered obituary notice for a death, an ochre charter for a win, each with a tilted stamp.
- **Sections**: separated by double rules, like a ledger. There are no rounded panels with borders.
- **Popups**: rubber stamps (New Rocker, boxed, tilted a few degrees), red for harm, blue for Glory, ochre for gold.
- **Modals**: a sheet of card stock on a dimmed map, with no blur and no glow.

## One screen on desktop
On a window at least 1040px wide and 540px tall (`src/onescreen.css`) a turn never needs scrolling. The play screen is a table beside a margin: ledger header, character sheet with the support line, the room, and the action bar on the left; the route, hints, relics, ledger and options in the margin, which scrolls on its own if it runs long. The room takes the height that is left and the cards size themselves to it. The action bar keeps one height whether or not a card is picked, so the room does not jump. The shop puts the shelf, the curio case and the goods on one sheet with the way down pinned to the bottom edge; only the relics you own can fall below the fold. Phones and narrow windows keep the stacked page.

## Ruled out
Dark mode with a single bright accent, gradient progress bars, glows, a radial vignette,
emoji or star icons, a uniform corner radius on every block, tracked uppercase labels,
two-tone gradient banners, and em dashes in UI copy.

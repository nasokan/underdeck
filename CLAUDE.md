# Underdeck

A roguelike deckbuilder built on the rules of Scoundrel (solo card game by Zach Gage and Kurt Bieg).
Vite + TypeScript, no framework. Live at https://nasokan.github.io/underdeck/ (repo `nasokan/underdeck`).
Local path: `/Users/nish/code/underdeck`.

Read first: [SPEC.md](SPEC.md) (game design), [DESIGN.md](DESIGN.md) (visual direction).
For a review task, see [docs/REVIEW.md](docs/REVIEW.md).

## Commands
```bash
npm install
npm run dev     # http://localhost:5173
npm test        # vitest rules, UI dispatch, modal policy and save tests
npm run playtest -- 100 --out /tmp/underdeck-playtest # visible-room planning and legal starter cohorts
npm run sim     # greedy bot plays 3000 seeded runs; prints clear rates per Depth
npm run tower-sim -- 3000 # planning bot climbs the Overdeck tower; prints clear rates per floor
npm run build   # tsc --noEmit + vite build into dist/
npm run build:artifact # single-file dist-artifact/index.html for the Claude artifact; seed links use VITE_SHARE_BASE
npm run build:fulldeck # single-file dist-fulldeck/index.html: the shared-deck journey, a separate artifact
```
Pushing to `main` runs tests, builds and deploys to GitHub Pages (`.github/workflows/deploy.yml`).

## Code map
| File | Role |
|---|---|
| `src/game.ts` | All rules. Pure: no DOM. Functions mutate a `Game` and return `Ev[]` events for the UI to animate. |
| `src/data.ts` | Relics, bosses, bestiary names/captions, balance knobs (`BASE_TARGETS`, `GROWTH`). |
| `src/rng.ts` | Seeded RNG (mulberry32). Separate named streams: `bosses`, `floor/depth/fi`, `shop/depth/fi`. |
| `src/ui-policy.ts` | Pure screen/modal action guards and native keyboard policy. |
| `src/save.ts` | localStorage autosave (`underdeck-save-v1`) and stats (`underdeck-stats-v1`). |
| `src/ui.ts` | Rendering (HTML strings into `#app`), input, action animations. Module-level state: `G`, `sel`, `picker`, `modal`, `busy`. |
| `src/anim.ts` | Web Animations helpers. Every animation times out, so gameplay never waits on a stalled animation. |
| `src/art.ts` / `src/art.css` | Woodcut SVG art for monsters, weapons, potions, bosses and relic icons. Colors come from CSS classes only (`.ink .paper .acc`…). |
| `src/style.css` | The paper-map look. Tokens on `:root`; see DESIGN.md. |
| `src/illuminated.css` | Loaded after style.css: button forms by `data-kind`, depth ageing, illuminated initials, relic tiers, marks, curio case, hints, end sheets, codex. |
| `src/onescreen.css` | Loaded last: desktop layouts (1040px wide and up, 540px tall and up) that fit play, shop, starter and title in the window. Play is a table beside a margin; cards size to the room's height. Phones keep the stacked page. |
| `src/glyphs.ts` / `src/sound.ts` | Inline SVG button glyphs; WebAudio cues (off by default, no audio files). |
| `src/tower.ts` / `src/tower-data.ts` / `src/tower-ui.ts` / `src/tower.css` / `src/tower-art.ts` | Overdeck, the tower mode: pure rules, knobs, screens, styles and art. See docs/OVERDECK.md and docs/OVERDECK-ART.md. |
| `gallery.html` | Dev-only art gallery (`/gallery.html?grid=200&zones` outlines card-corner safe zones). Not in the production build. |
| `prototype/underdeck-v0.html` | The original single-file prototype, kept for history. |

## Conventions
- Rules changes go in `game.ts` with a test in `tests/game.test.ts`. Keep `game.ts` free of DOM.
- All randomness goes through `rng.ts` streams so seeds stay reproducible. Never call `Math.random` in rules.
- Bump the save key if the `Game` shape changes incompatibly (a broken save already falls back to the title screen).
- Art: no hard-coded colors. Keep the card-corner zones empty (top-left x 0–26, y 0–27; badge strip top-right x 70–100, y 0–14 of the 100×100 viewBox).
- Type: New Rocker for names and titles only; Overlock for text and buttons; Germania One for large numerals. Fonts are bundled through `@fontsource` imports in `src/main.ts`; do not link web fonts.
- Buttons go through `btn()` in `ui.ts`; pick a `kind` (plate, chit, ticket, tag, door, notice) by what the action does. Forms are in `src/illuminated.css`.
- UI copy: plain sentences, no em dashes, no all-caps labels.

## Testing aids
- `?still` in the URL turns all animation off. The Claude desktop browser pane freezes animations while hidden, so use it there.
- In dev, `window.__ud.G` is the live game state and `window.__ud.render()` re-renders. Use them to stage rooms, e.g.
  `__ud.G.f.room = [{c:{id:1,suit:'C',v:10},hidden:false}, …]; __ud.render()`.
- `#seed-XXXXXX` in the URL offers that seed on the title screen.

## November 2026 upgrade
- New UI runs call `newGame(seed, daily, true)` and enter `starter`; existing callers default to immediate play. `starterChoices` uses an isolated stream, and `chooseStarter` applies exactly one free relic.
- Preserve 8 depths/24 floors, one difficulty and base HP; tune targets only with paired evidence.
- Keep modal actions guarded by `ui-policy.ts`, background content inert, and focus inside dialogs. Persist rules mutations before visual waits; release busy locks in finally.
- Mobile bar clearance comes from ResizeObserver; do not restore a fixed padding guess.
- Findings, design decisions and research: [docs/UPGRADE.md](docs/UPGRADE.md).

## Court and Joker rules
- `isCourt`/`isJoker` must branch before weapon/potion handling. Honing applies only to `isWeapon`.
- Fighters are one-use floor resources (`f.ally`), heart supports heal/grant ward/add Fury, `killScore.dmg` is HP damage after ward with `blocked` explicit. `allyScore` excludes weapon-chain and Executioner bonuses.
- `migrateGame` upgrades legacy decks once (`rulesVersion: 2`) without altering their current room/draw. `f.ally` and `f.ward` stay optional for v1 compatibility.
- Joker RNG uses isolated seed/floor/card streams. Never let planning inspect its seeded outcome; tests enforce hidden/future/outcome privacy.
- Hoarder caps at `HOARDER_CAP` (20) per completed room. Late targets use LATE_GROWTH=1.11 after Depth 4; starter stats are unchanged. Further tuning needs paired evidence.
- `scripts/playtest-policy.ts` is a deterministic visible-room planner, not a human difficulty forecast. `scripts/playtest.ts` reports legal starter samples, matched comparisons and public-only traces. See docs/PLAYTEST.md.

## Illuminated edition (December 2026)
- Relics have tiers (`RELICS[k].tier`), tags and optional curses. Rare and legendary relics only appear in the shop's curio case from `CURIO_DEPTH`. New relics need an icon in `art.ts`, a rank in `scripts/playtest-policy.ts` and a test in `tests/relics.test.ts`.
- A card holds one mark (`markOf(c)`); always set marks through `setMark` so the deck card and floor copies agree. Legacy `gild`/`serr` fields still read as marks.
- `rulesVersion` is 3; v2 saves must keep loading (`migrateGame`). Extra localStorage keys: `underdeck-codex-v1`, `underdeck-hints-v1`, `underdeck-sound-v1`.
- Hints are one-line margin notes shown once each. Do not grow them into a tutorial mode.
- The planner's curio ranks are deliberately below the common Glory engines; see docs/PLAYTEST.md before changing them or `LATE_GROWTH`.

## Overdeck, the tower mode (December 2026)
- A second mode in the same build, opened from the title screen. It has its own rules module, save key (`overdeck-save-v2`), roll of honour (`overdeck-roll-v1`) and action guard (`towerActionAllowed`). Do not let it touch `Game`, Underdeck saves or Underdeck seed streams.
- It is an original boss gauntlet inspired by Regicide's hand-as-health idea. Do not copy Regicide's enemies, numbers, suit effects or terms. Bosses are officers of the Lantern Court, never royals.
- Every tower card is a person in the company. Copy says send, fall and mend; never attack, discard, relic, shop or gold.
- Rules tests use `T.dummy` and `T.mods` so they do not depend on the roster. New honours need a test in `tests/tower.test.ts` and a rank in `scripts/tower-sim.ts`.
- The balance is steep (10% more boss health and hits cuts the bot's summit rate by two thirds). Change boss numbers only with a `tower-sim` run before and after.
- Rules, bosses, camp, sim results and what is not built yet: [docs/OVERDECK.md](docs/OVERDECK.md).

## Fulldeck, the shared-deck journey (December 2026)
- A separate build of the same code: `npm run build:fulldeck` (or `/?full` in dev). Without `VITE_FULLDECK` the game must behave exactly as Underdeck with its tower mode. Guard every journey change in `ui.ts` and `tower-ui.ts` with `journeyOn()`.
- `Journey.deck` is the one shared deck. Venues borrow it and hand back changes in `src/journey.ts`; do not let a venue keep its own copy between visits. The dungeon and tower keep relics, honours and captains in their own paused `Game` and `Tower`.
- A journey saves only to `fulldeck-save-v1`. It must never write Underdeck or Overdeck saves, stats or rolls.
- The third venue is the Labyrinth (`src/labyrinth.ts`), an original patience game. Change its targets only with a `labyrinth-sim` run. A fourth venue, the Maze, is planned.
- The Fulldeck playtest artifact is separate from the Underdeck one. Never publish a Fulldeck build to the Underdeck artifact.
- Rules, seals, numbers and what is open: [docs/FULLDECK.md](docs/FULLDECK.md).

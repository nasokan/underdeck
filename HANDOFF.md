# Handoff: hazards, omens and training

Status as of December 13, 2026. Read this first, then CLAUDE.md.

## Where things are
- Branch `claude/dungeon-hazards`, draft pull request nasokan/underdeck#12 against `main`. Not merged.
- `main` and the GitHub Pages site still hold the illuminated edition (pull request #2).
- The work was done in a cloud session, so a local clone needs `git fetch origin claude/dungeon-hazards` and `git checkout claude/dungeon-hazards`.

## What this branch adds
- **Class hazards**: suit `X` cards with `hz` of `trap` (♠ Rogue), `curse` (♣ Mage), `affliction` (♥ Cleric) or `rival` (♦ Fighter). Each is answered with its class's resource for Glory, or endured. `hazardPlan(G, c)` in `src/game.ts` is the single source for both choices.
- **Omens**: one of eight seeded rule changes on every Hall and Vault from Depth 2 (`floorOmen`). Lairs keep their bosses.
- **Training**: a shop shelf of three permanent upgrades (`UPGRADES` in `src/data.ts`, bought with `buyUp`). Sigils moved here from Goods.
- **Scaling**: targets unchanged. The deck starts with four hazards and gains two each Depth. Evidence is the last section of docs/PLAYTEST.md.
- `rulesVersion` is 4; older saves migrate once.

Full rules are in the last section of SPEC.md.

## Checked
- `npx tsc --noEmit`, `npm test` (109 passing), `npm run build`, `npm run build:artifact`.
- Scripted full browser run with no console errors; hazard room and shop viewed at desktop and phone widths.

## Not done
- Hazards and omens are not in the codex.
- No independent code review of this branch yet (pull request #2 had one).
- No human playtest. The planner bot wins 35% of runs (74% before); it answers hazards greedily, so people may do better. If the game feels too hard or too easy, tune `HAZARD_START` and the per-Depth growth in `leaveShop` before touching targets, and rerun `npm run playtest -- 120 --out <prefix>` on the same seeds.
- The fighters' hazard (Rival) was the builder's choice, not a confirmed design decision.

## Standing rules from the owner
- Confirm with the owner before pushing, merging or publishing anything public. The repo and its Pages site are public. Merging to `main` redeploys the site.
- The Claude artifact build (`dist-artifact/index.html`) is republished separately and stays private unless the owner shares it.

Delete this file when the branch merges.

# Brief for agents working on this project

Read this first. It is written for an agent that knows nothing about the project and has only this repository.
Code conventions for the existing game are in [CLAUDE.md](CLAUDE.md). The project notes are in [brain/Home.md](brain/Home.md).

## What the project is
A sword and sorcery card game on a standard 52-card deck. One shared deck travels through several game modes. The owner is Nish (GitHub `nasokan`).

- The live game is **Underdeck**, the dungeon mode, on `main`. Vite and TypeScript, no framework.
- The shared-deck game is still being designed. The current focus is the dungeon. See [brain/Current focus.md](brain/Current%20focus.md).
- Every card is catalogued in the **deck atlas** under [atlas/](atlas/README.md), one JSON file per card, each with an image prompt.

## Your job: card art
Make one illustration per card from the prompts in the atlas. Do not write or change game code.

1. Read `atlas/art-direction.json` once for the shared look (future medieval), then `atlas/index.json`.
2. Each entry in `cards` is one picture. Use `art.prompt` unchanged. If your image model takes a separate negative prompt, move the `avoid` block from `art-direction.json` there.
3. Save the picture to that entry's `art.image` path. It mirrors the card file: `atlas/cards/player/fighter/10-knight.json` becomes `atlas/art/player/fighter/10-knight.png`.
4. Format: PNG, portrait 5:7, 1500 by 2100 pixels or larger. No legible text or numbers and no full frame around the image. Fragments of illuminated border inside the picture are wanted.
5. Extra takes sit beside the pick as `10-knight.v2.png`, `10-knight.v3.png`. The file with no suffix is the one the game will use.
6. Order of work: stock cards first (`"stock": true`). Start with a test sheet of eight, one item or hazard and one person or threat from each of two player suits and two dungeon families, and stop for Nish to check the look before the full run of 112.
7. Every card in both decks has its own face and its own picture since December 15. The current job is four new dungeon faces: Ruffian (`atlas/art/dungeon/bandits/04-ruffian.png`), Brigand (`atlas/art/dungeon/bandits/08-brigand.png`), Zombie (`atlas/art/dungeon/undead/04-zombie.png`) and Wight (`atlas/art/dungeon/undead/08-wight.png`). To find work at any time, look in `atlas/index.json` for cards where `art.hasImage` is false and `shelved` is not true. File names such as `02-05-petty-thief` are kept from an earlier layout so paths stay stable; trust `art.image` and `rank`, not the name.
8. Hazards are part of the dungeon deck since December 14: each has a suit and an odd rank from 3 to 9, and `"kind": "hazard"` in `atlas/index.json`. Their files and pictures did not move (`atlas/cards/hazard/`, `atlas/art/hazard/`), and all 20 pictures exist, so no new hazard art is needed. A hazard is a thing or a condition, never a creature or a person, and carries one diagonal accent band.
9. Original work only. Do not imitate a specific existing game or a named living artist.

## Sync
- Branch: `claude/project-thread-lbkusz` (draft pull request 10). Until it merges, the atlas exists only there.
- Get it: `git clone --branch claude/project-thread-lbkusz https://github.com/nasokan/underdeck.git`
- Before each session: `git pull --rebase origin claude/project-thread-lbkusz`. Claude updates card files and prompts on this branch as design decisions land, so prompts can change between sessions.
- After adding images: `npm run atlas` (needs Node only, no install; it marks which cards have art), then commit as `Add card art: <card names>` and push to the same branch. If you cannot push, leave the commits local and tell Nish.
- Keep commits to `atlas/art/` plus the regenerated `atlas/index.json` and `atlas/INDEX.md`.

## Do not touch
- `atlas/index.json` and `atlas/INDEX.md` by hand. They are generated.
- `atlas/art-direction.json` and the card files under `atlas/cards/`, unless Nish asks. If a prompt gives bad pictures, say which card and why in your hand-back, or propose the change to `art.subject` in a separate commit.
- Anything under `src/`, `tests/`, `scripts/`, `prototype/` or `docs/`.
- `main`, and any other branch. Never force-push. Never merge a pull request or mark one ready: ask Nish.
- The published artifacts linked in [brain/Links.md](brain/Links.md). Claude republishes those.

## Decided and provisional
Only what is listed in [brain/Decisions.md](brain/Decisions.md) is settled. Every card name, rules line and number in the atlas is a first proposal (`"status": "provisional"`), and the wording of the art direction is Claude's, built on Nish's definition of future medieval (a design aesthetic, not a sci-fi world). Expect them to change, and do not treat any card as final.

## Handing back
End a session with a short note to Nish: which cards you made, which prompts fought you, and what you would change in the shared art direction.

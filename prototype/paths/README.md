# Labyrinth and Maze proof of concept

Two standalone prototypes for feeling the core loops on a plain 52 card deck. No build step: open `index.html` over any static server (`python3 -m http.server` in this folder). They do not touch Underdeck, Overdeck or Fulldeck code.

- `rules.js`: pure rules for both games, knobs at the top (`LAB`, `MAZE`).
- `ui.js`, `style.css`: the screens. `window.__poc.L` and `window.__poc.M` are the live states.
- `sim.cjs`: `node prototype/paths/sim.cjs 1000` plays test bots. They are for catching broken numbers, not a forecast of how hard a person finds it.

## Labyrinth
34 cards coil to the heart. Step to any of the next 3 cards that is one rank up or down (Ace beside King and 2). Steps are free. A stride of steps spins 1, 2, 3... Thread. Laying a hand card as a plank changes your footing and lets the beast move; resting draws 3 and lets the beast move. The beast starts 5 behind and moves 2, 2, then 3 each time. Bots: first-legal-move 52%, one-stride lookahead 68% reach the heart.

## Maze
12 junctions, 14 cards each for you and the Keeper, 24 door cards. Win the trick for the lit door, lose for the dark door. Red doors help (diamonds gold, hearts heal), black doors harm (spades life, clubs steal gold). Life 7. The Keeper wants helpful lit doors and wants you to take harmful ones, and plays the cheapest card that gets its way. Options on screen: who leads, and whether the Keeper's hand is face up. Bots with winner-leads: random 59% escape, a simple reader 82% escape and 51% out-earn the Keeper.

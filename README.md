# Emberfall Duel

[![make.fun bounty](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/dyn92/best-card-game-20261218-0000/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/dyn92/best-card-game-20261218-0000/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000)

A three-lane card duel against the Ash Warden, built for the
[make.fun "Make the best card game" bounty](https://make.fun/bounty/best-card-game-20261218-0000).

![The duel table](screenshots/1-duel.jpg)

## How to play

Three lanes — **Ember ▲** (orange), **Tide ●** (blue), **Thorn ◆** (green) — one
creature per lane per side. Play cards with energy that refills and grows each turn:

- **Attune**: a creature played into its own suit's lane gets +1/+1.
- **Kindle**: play two cards of one suit in a turn to draw a card.
- **Strike**: at end of turn your creatures attack the opposing creature in their
  lane, or the enemy hero if the lane is empty — unless a **Guard** intercepts.
  Creatures wait a turn before striking, except **Swift** ones, which also strike
  first and slip away from the return hit if they kill.
- Keywords: Guard, Swift, Lifedrain, Insight (draw on play), Spark (1 to the hero).
- Spells: Ignite (blast), Healing Rain (mend + draw), Kindling (+energy),
  Riptide (damage all enemy creatures), Overgrow (+2/+2).

The Warden's intent is shown every turn — how much damage is coming at your hero —
so its choices can be read and countered. Three difficulties: Story, Duel, Inferno.

Controls: mouse (click a card, then a lane or target) and keyboard
(1–7 select, Q/W/E lanes, Enter end turn, R restart, M mute). All sound is
synthesized with WebAudio; there are no assets and no network requests.

## Run it

```sh
node serve.ts            # play at http://localhost:8080
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # hand-in: copies game/ + screenshots/, writes dossier.json
```

`game/` is plain static files (index.html + ES modules, no build step).
Source is split by job: `cards.js` (the pool), `engine.js` (the rules),
`ai.js` (the Warden), `render.js` (the table), `audio.js` (synth sfx),
`shots.js` (screenshot scenes), `main.js` (input + turn flow).

MIT licensed.

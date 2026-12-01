# EMBERFALL — Survive Pinewood

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/chongphoshun/makefun-best-survival-game-20261130-2200/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/chongphoshun/makefun-best-survival-game-20261130-2200/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

Entry for [Make the best survival game](https://make.fun/bounty/best-survival-game-20261130-2200) on [make.fun](https://make.fun/).

Gather by day. Burn by night. Survive Pinewood.

A 2D top-down survival game that runs in a desktop browser from static files —
no network, no libraries. You are Ash, alone in PINEWOOD with a Stone Axe and
a growling stomach. Chop pines for Wood, mine boulders for Stone, pick Ember
Berries to stay fed — and hunt the rabbits that graze PINEWOOD by day: catch
one with the Stone Axe and its Meat restores twice a berry's hunger. Raise a
Campfire before dusk — because when night falls the Grey Wolves come hunting,
and only firelight holds them back.

## Play

Open `game/index.html` in desktop Chrome, or serve it locally:

```
node serve.ts
# open http://localhost:8080
```

WASD move, click to gather / hunt, E eat food (berries first, then meat), F
build a Campfire (5 Wood + 3 Stone), 1–4 switch tools (Stone Axe, Torch,
Build Hammer, Hunter Bow). Rabbits flee when you get close — corner one and
click with the Stone Axe equipped to catch it (+1 Meat, +40 hunger when
eaten); a new rabbit wanders in ~20 s later. Hunger drains constantly; at
zero, health drains. Standing near a lit campfire heals you and burns wolves
that come too close. Survive to Day 4 and the dawn is yours.

Screenshots: open `game/index.html?shot=dusk` (or `night-wolves`,
`build-craft`, `dawn-victory`) — each stages a deterministic scene.

## Build (entry program)

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output directory and writes
`dossier.json` with the vendored make.fun library. Screenshots are real renders
of this game's own code, captured at 1280x480 with `shot.mjs` (headless Chrome
over CDP). `playtest.mjs` runs the simulation headlessly in Node: gathering,
crafting, wolves, hunger and determinism checks, no browser needed.

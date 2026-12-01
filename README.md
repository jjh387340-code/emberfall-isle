# 🔥 Emberfall Isle — a survival game

[![make.fun bounty](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/jjh387340-code/emberfall-isle-survival/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/jjh387340-code/emberfall-isle-survival/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)

You washed ashore on **Emberfall Isle** with nothing but an axe and a rumour of
rescue. Survive **five days**, gather, craft, fight the night — and light the
**signal fire** on the stone ring before the dawn of day 6, when the rescue boat
comes.

## Play it

Open `game/index.html` in desktop Chrome (or serve `game/` with any static
server). No build step, no network — every file the game loads lives under
`game/`.

## The game

- **A living island** — seeded terrain with beaches, forest, a freshwater pond,
  a camp clearing and the signal-fire stone ring, north beach.
- **Day & night** — a 150-second day/night cycle. Days are for gathering; at
  night the dark closes in, the cold bites, and wolves hunt.
- **Survival stats** — health, hunger, thirst and warmth, all on the HUD.
  Starve, go thirsty or freeze and your health drains; eat, drink at the pond
  and warm up by a fire to recover.
- **Gather & craft** — chop trees for wood, mine rocks for stone, pick berry
  bushes for berries and fibre. Craft a campfire, torch, spear, shelter,
  bandages, cooked meat — and the signal fire that wins the game.
- **Threats** — wolf packs at night (they fear firelight), charging boars by
  day (they drop raw meat), and rainstorms that chill you to the bone.
- **Win / lose** — light the signal fire and live to the dawn of day 6 to be
  rescued; fall to hunger, cold or wolves and the island keeps you.
- **Feel** — synthesized WebAudio sound (no audio files), particles, floating
  pickups, a minimap, a day clock, toasts and a full crafting panel.

## Controls

| Keys | Action |
| --- | --- |
| WASD / arrows | Move (Shift to sprint) |
| E | Gather / chop / mine / pick / drink |
| Space / click | Attack with axe or spear |
| C | Crafting (1–7 to craft) |
| 1 / 2 / 5 | Eat berries / cooked meat / use bandage |
| 4 | Raise or lower torch |
| H | Help · P pause · M sound · R restart |

## Shots

`?shot=1` midday camp · `?shot=2` night wolves · `?shot=3` crafting · `?shot=4` rescue dawn

## Layout

- `game/index.html` — the page; `game/src/` — one file per job:
  `config` (tuning & recipes), `random` (seeded RNG), `world` (island &
  resources), `entities` (player, wolves, boars), `crafting` (recipes &
  inventory), `input`, `audio` (synthesized sound), `render` (all drawing),
  `main` (loop & survival rules), `shots` (screenshot scenes).
- `main.ts` — the make.fun hand-in program; `vendor/makefun-game.ts` — the
  kit's dossier library, unchanged.
- `screenshots/` — 4 real gameplay captures at 1280×800.

An original game: its art, sounds, names and story were made for this island.

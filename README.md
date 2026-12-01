[![make.fun · best-gardening-game-20261201-2200](https://make.fun/badge/best-gardening-game-20261201-2200.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200?utm_source=github&utm_medium=readme&utm_campaign=best-gardening-game-20261201-2200)
[![rank](https://make.fun/badge/best-gardening-game-20261201-2200/AuruumAshcroft/mf-dewdrop-garden/rank.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-gardening-game-20261201-2200)
[![reward](https://make.fun/badge/best-gardening-game-20261201-2200/AuruumAshcroft/mf-dewdrop-garden/reward.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200?utm_source=github&utm_medium=readme&utm_campaign=best-gardening-game-20261201-2200)

Bounty: [Bounty page](https://make.fun/bounty/best-gardening-game-20261201-2200)

# DEWDROP GARDEN — a gardening game

A complete 2D gardening game for the make.fun best-gardening-game bounty.
You tend three beds across a 28-day season: plant seeds, water them every day,
harvest ripe crops and earn **500 coins before Day 28 ends**. Rain waters for
free, Market Day 21 pays double, and the Day 14 festival lifts pumpkins.

## How to run

```sh
node serve.ts
# open http://localhost:8080
```

Plain static files, no build step, no libraries, no network requests. All art is
drawn on canvas and all sound is synthesized with WebAudio.

## Controls

- **1–6** — pick a seed (Radish, Lettuce, Carrot, Tomato, Corn, Pumpkin)
- **Q / W / E** — trowel (plant) / watering can / harvest basket, or click the tools
- **Click a plot** — do what the tool in hand does
- **Click a seed row** — select it; **BUY** adds one seed for coins
- **Space** — end the day · **M** — mute · **H** — help · **R** — restart (season end)

## The loop

- Six crops pay off on different schedules (2–5 watered days) at different prices.
  Spring loves radish & lettuce (1 day faster, +25% coins); summer loves tomato &
  corn; autumn loves pumpkin. The choice is always *plant fast now* or *plant
  dear for the season's reward*.
- Water and soil carry between days: a watered plot grows overnight, then dries.
  Two dry days and a crop wilts — water it to revive it.
- Harvest a glowing READY crop for coins; the basket tracks every crop picked.
- The calendar on screen shows all 28 days, rain days, Market Day and Festival Day.

## Screenshots (deterministic)

Each scene is staged from a fixed state (`?shot=<scene>`) so the same URL always
renders the same frame:

- `1-garden.jpg` — Day 12, full garden at every growth stage, watering can in hand
- `2-planting.jpg` — Day 3, first sprouts, trowel in hand
- `3-harvest.jpg` — Day 18, beds glowing READY, basket in hand
- `4-market.jpg` — Day 21 Market Day, double prices, late-season garden

## Source layout (`game/src/`)

| File | Job |
| --- | --- |
| `config.js` | Tuning numbers, palette, crop and season definitions |
| `random.js` | Seeded RNG (mulberry32) for reproducible weather |
| `crops.js` | Growth stages, season bonuses, sell prices |
| `garden.js` | Pure simulation: plots, water, shop, days, seasons |
| `layout.js` | Every screen rectangle, shared by input and render |
| `input.js` | Keyboard + mouse, tool and seed selection |
| `audio.js` | Procedural WebAudio sounds, no audio files |
| `render.js` | All canvas drawing: beds, plants, panels, calendar, HUD |
| `shots.js` | Deterministic staged scenes for the screenshots |
| `main.js` | Boot, game loop, screen state machine |

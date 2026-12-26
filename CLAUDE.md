# Interline

A trucking board game built as a video game. Inspired by Rail Baron / Boxcars, but it must feel distinctly its own, and clearly different from Rail Baron and Ticket to Ride.

Read `docs/RULES.md` before touching game logic. It is the source of truth. If code and rules disagree, ask.

**The code is still the old train game.** The rules changed to trucking (v4) after Alex played the train version and it had no feeling of finding your way across the country. Everything in `src/` plays the old rules (v3, `git show 38482ff:docs/RULES.md`) until it is rebuilt. That mismatch is expected.

## What the game should feel like

- The fun is **navigation** and **building a network**: long trips across a real map, more than one good way to go, and planning each day so you sleep on your own road.
- The player finds the clever route, not the game. Show distances, owners and where each night would fall. Never pick or highlight a best route.
- More depth and less luck than Rail Baron. Jobs are random, but everyone sees them all and can drive to a better one.
- Competition should be strategic, not rushed or mean. Nobody can block a road or wreck your network.
- Big useful highways, small cheap ones and truck upgrades should each be a good first buy. The choice is the order.
- Avoid Rail Baron's problems: 3-hour games, and a late game that plays itself.

## What is in this folder

- `docs/RULES.md`: full rules, what the bot games showed, what is undecided, ideas on hold
- `docs/highway-map.png`: a picture of the board
- `data/highway-map.json`: the board. 108 cities, 63 junctions, 57 highways. Load it; never retype it.
  - `cities[name]` and `junctions[name]` = `{ lat, lon, x, y }`. `x`/`y` are ready-to-draw map coordinates: x runs 0 to about 1000, y runs down from 0 to about 640 (Key West).
  - `highways[name] = { from, to, dots, shape }[]`, in order along the road. `shape` is the line to draw, from `from` to `to`, in map coordinates. The `dots - 1` stops in between are spread evenly along it.
  - A stretch shared by two highways is listed under both, with the same `dots`. Count it once when finding distances.
  - I-59 and US-95 are each in two pieces. I-76 and I-84 are each two unconnected roads in real life, so they are separate highways here: East and West.
  - The roads were traced from Natural Earth's public domain data.
- `data/us-outline.json`: the coast and state lines, in the same map units

Left over from the train game, for the code that still uses it: `data/rail-map.json`, `docs/BALANCE.md`, `docs/map.png`, `docs/player-scaling.png`, `docs/superpowers/` and `sim/`.

## Tech

- Vite + React + TypeScript + three.js (React Three Fiber), confirmed by Alex
- `~/projects/boxcars` is Alex's earlier train game on the same stack. Use it as a reference for structure and tooling; its rules are different
- Suggested, not confirmed: iPhone build later with Capacitor
- Online multiplayer only if the game is ever released

Hard requirements, whatever the stack:

- **The rules engine is a pure module.** No rendering, timers, or storage. State is plain JSON data. `applyAction(state, action)` returns a new state or a typed error, and `legalActions(state)` lists what is allowed.
- **Randomness is seeded and lives in the state,** so any game can be replayed.
- **Every tunable number lives in one config object** (see the table in RULES.md). They will change.
- **Save after every action.** Games can last over an hour and must survive the app being closed.
- **Bots use the same `legalActions` / `applyAction` as people.**

## Where the app lives

This describes the train game's code. The structure should carry over.

- `src/engine/`: rules, plus `planRoutes` (full routes) and `changesBetween` (what an action did)
- `src/app/`: the store, saving and autoplay. Only the store calls `applyAction` and `decide`.
- The board is the interface: people play by pressing things on the map, not in side panels. `src/app/tokens.ts` decides what can be pressed; `src/app/view.ts` what a person sees.
- `src/board/`: the three.js board. `layout.ts` keeps tokens apart and off the corner plates. `src/ui/`: menu, corner plates, sheets and messages. Neither works out a rule.
- The app can be installed and works offline. `vite-plugin-pwa` in `vite.config.ts` makes the manifest and service worker, in builds only. `src/app/update.ts` notices a new version; the menu offers it, or it loads once the app is fully closed.
- When the shape of a saved game changes, raise `GameState.version` or the save version, so old saves are refused. Map changes are noticed by themselves.

## Commands

- `pnpm dev`: play it in the browser
- `pnpm build && pnpm preview`: the built app, with the service worker
- `pnpm check`: types, lint, format and tests
- `pnpm test`: tests only
- `pnpm sim players=4 games=200 seed=1`: bot games and a summary; any number rule can be overridden by name

## Working with Alex

- Full-stack developer, strong in TypeScript and React. The project is 100% vibe-coded, so favor simple, well-documented tools over clever ones.
- In TypeScript, use `type`, not `interface`.
- Mostly a solo project for personal use, so bots matter. Local pass-and-play is useful. Public release is a maybe.

## Build order

Proposed for the trucking game. Alex has not said to start yet.

1. Rules engine with tests, including full bot games run without a screen
2. The highway board: pan/zoom, see each city's job, draw a route and see its distance and nights
3. Pass-and-play for 2 players, start to finish
4. Bots to play against
5. Play it, tune the numbers, and only then add depth, art and iOS

The goal of the first version is to learn whether the game is fun. Do not spend time on art before step 5.

## Tests worth having

- The map loads with 108 cities, 63 junctions, 57 highways and 896 dots (shared stretches counted once), and everything is connected. Los Angeles to New York is 58 dots.
- Highway prices come from the map: US-83 costs $11,000 and I-80 $47,000
- Money audit after every action: cash = start + jobs + nights received + cannonball prize - nights paid - highways - upgrades. Never negative.
- A highway can never have two owners
- All players get the same number of turns in every finished game
- Full bot games finish on their own, as there is no limit on days

# Interline

A train-themed board game built as a video game. Inspired by Rail Baron / Boxcars, but it must feel distinctly its own, and clearly different from Rail Baron and Ticket to Ride. The rules were designed and balance-tested in an earlier Claude chat; this repo starts from that result.

Read `docs/RULES.md` before touching game logic. It is the source of truth. If code and rules disagree, ask.

## What the game should feel like

- The fun is building a railroad network and finding clever routes: loading cargo and filling orders "on the way" and weighing a rival's quick track against your own slower track.
- Competition should be strategic, not rushed or mean. Nobody can wreck your network.
- Everyone expands. Strategies differ in what you go for first: which regions, one cargo at double pay or the mixed regions, and which upgrade. Each should be viable. Staying in one area does not need to be.
- Every upgrade should be good, and most players own most of them by the end. The choice is the order.
- Avoid Rail Baron's problems: 3-hour games, and a late game that plays itself.

## What is in this folder

- `docs/RULES.md`: full rules, open questions, ideas on hold
- `docs/BALANCE.md`: what the bot simulations showed, and what is still off
- `docs/map.png`, `docs/player-scaling.png`: reference pictures of the board
- `data/rail-map.json`: the board. 12 regions, 72 cities, 162 tracks. Load it; never retype it.
  - `regions[name] = { capital, specialty, cities: { [city]: { lat, lon, x, y, makes } } }`. `makes` is the cargo a city makes; `specialty` is a cargo or null. `x`/`y` are ready-to-draw map coordinates: x runs 0-1000, y runs down from 0 to about 600.
  - `tracks[] = { from, to, spaces }`. Undirected. Each pair appears once.
  - `boards["2".."6"]` = the regions in play for that player count
- `sim/`: the C simulator used for balancing the old ticket rules. History only, not code to ship.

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

- `src/engine/`: rules, plus `planRoutes` (full routes) and `changesBetween` (what an action did)
- `src/app/`: the store, saving and autoplay. Only the store calls `applyAction` and `decide`.
- The board is the interface: people play by pressing things on the map, not in side panels. `src/app/tokens.ts` decides what can be pressed; `src/app/view.ts` what a person sees.
- `src/board/`: the three.js board. `layout.ts` keeps tokens apart and off the corner plates. `src/ui/`: menu, corner plates, sheets and messages. Neither works out a rule.
- `data/us-outline.json`: the coast and state lines, in the same map units as `rail-map.json`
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

1. Rules engine with tests, including full bot-vs-bot games run without a screen
2. Board in three.js, seen from above: pan/zoom, see what each city makes and wants, tap a city to highlight the best route and its tolls
3. Pass-and-play for 2 players on the 4-region board, start to finish
4. Bots to play against
5. Play it, tune the numbers, and only then add depth, art and iOS

The goal of the first prototype is to learn whether the game is fun. Do not spend time on art before step 5.

## Tests worth having

- The map loads with 72 cities, 162 tracks, and 387 total spaces, and all five boards are fully connected
- Money audit after every action: cash = seed + deliveries + grants + tolls received - tolls paid - track - upgrades. Never negative. Starter tracks are free.
- A track can never have two owners
- All players get the same number of turns in every finished game
- Full bot games finish on their own, as there is no round cap

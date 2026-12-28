# Interline

A trucking board game built as a video game. Inspired by Rail Baron / Boxcars, but it must feel distinctly its own, and clearly different from Rail Baron and Ticket to Ride.

Read `docs/RULES.md` before touching game logic. It is the source of truth. If code and rules disagree, ask.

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
- `docs/DEPLOY.md`: running online games at home and on Railway
- `data/us-outline.json`: the coast and state lines, in the same map units

## Tech

- Vite + React + TypeScript + three.js (React Three Fiber), confirmed by Alex
- Suggested, not confirmed: iPhone build later with Capacitor
- Online games: a Node server that runs the TypeScript directly, with hono, ws, valibot and Postgres. Set up like Highball, Alex's other board game.

Hard requirements, whatever the stack:

- **The rules engine is a pure module.** No rendering, timers, or storage. State is plain JSON data. `applyAction(state, action)` returns a new state or a typed error, and `legalActions(state)` lists what is allowed.
- **Randomness is seeded and lives in the state,** so any game can be replayed.
- **Every tunable number lives in one config object** (see the table in RULES.md). They will change.
- **Save after every action.** Games can last over an hour and must survive the app being closed.
- **Bots use the same `legalActions` / `applyAction` as people.**

## Where the app lives

- `src/data/highwayMap.ts`: loads the map. Every place a truck can stand is a "spot"; dots are named by stretch and step, like `12.3`.
- `src/engine/`: the rules. `applyAction` also returns `events`, which the log and the money on the board come from. `route.ts` finds the ways along one highway and where nights fall.
- `src/bots/`: `decide` picks one action. `styles.ts` has the four kinds of bot.
- `src/app/`: the store, saving and autoplay. `table.ts` has the turns: routes, auto drive, bots and the pauses in between. It is pure, and the store and the server both play through it, so only it calls `applyAction` and `decide`.
- The board is the interface: people play by pressing things on the map. Tapping a place offers to drive there now, along one highway. Drawing a route is a mode of its own (`planning` in the store, "Route" in the row of buttons): there a tap adds the place at once, unless two highways go there. `src/app/plan.ts` is the route a person has drawn, `tokens.ts` decides what can be pressed, `view.ts` what a person sees.
- Auto drive is a switch per person, `auto` in the store. It follows their route and ends their day, and stops when the route is done, after a delivery, or when only rivals can be paid for the night and there is a choice. It never changes the route, and buys only what they marked on it (`buy` on a step of the plan).
- `src/board/`: the three.js board. It should look like `docs/highway-map.png`, which Alex picked over realistic roads: thin lines, a color per highway, squares for cities. A sold highway turns bold, in its owner's color. `size.ts` keeps lines and squares about the same size on the screen at any zoom. Trucks are small and keep one size on the map, as Alex asked; the rings around them are what you see from far away. Names, shields and jobs are printed on the map: `labelPlan.ts` gives each one place and one size for good, and Alex asked that they never move. Every job must show: one with no room under its city's name goes beside or over it, or on two lines. `Labels.tsx` draws them on a flat canvas over the board, with the nights and other marks of the game. `layout.ts` keeps buttons off each other and the corner plates.
- The board only draws when something moves (`frameloop="demand"`), as it drained Alex's iPad. When everything is at rest, no frames may be drawn: a glide must always be able to arrive. There is no shadow map, which cost more than the rest of the board together: `Shadow` in `pieces/parts.tsx` lays the trucks flat instead.
- `pieces/Semi.tsx` has the day cab and the longer sleeper cab, by whether the player bought the upgrade. Loaded trailers bend at the hitch as the truck turns, and swing in behind it (`straighten` in `motion.ts`).
- The camera rides along with a truck that drives (`Camera.tsx`), smoothly and right over it, until the player drags the map. Trucks are drawn a little behind the game to make one drive of many dots; `motion.ts` has the math, and `DrawnTrucks` where they are on the screen. A big screen only follows a truck that leaves its view.
- The button for the job here only selects a `trip`, which rings both of its cities and shows them together. "Take this job" or Back comes from there, as Alex wants people to see where a city is before they commit. The trip stays until the next tap after it is taken.
- `news` in the store is what leads to the end: all roads sold, a cannonball run started or finished. `News.tsx` shows each for 5 seconds as large words over the board. Alex wants only words: no background, and the game goes on and can be played behind them.
- Alex wants little on the screen besides the map. `Status.tsx` is the one card, about the person looking, and opens everyone's. The "?" next to it opens the hints; without it, `Message.tsx` only speaks up when needed, such as when a tap did nothing. `Actions.tsx` is the row of buttons at the bottom, with no card behind them: Drive, Route, Jobs, Buy (yellow when something can be bought here) and Sleep. Sleep asks first while there are dots left or a choice of whom to pay. Buttons there have the class `do`, which the board keeps clear of, as it does of `plate`.
- `src/ui/`: menu, status, buttons, sheets and messages. Neither works out a rule. Text boxes need text of 16px or more, or iPhones zoom the page in and leave it so.
- The app can be installed and works offline. `vite-plugin-pwa` in `vite.config.ts` makes the manifest and service worker, in builds only. `src/app/update.ts` notices a new version; the menu offers it, or it loads once the app is fully closed.
- When the shape of a saved game changes, raise `GameState.version` or the save version (`GameState.version` is 2 now, the save version 1), so old saves are refused. Map changes are noticed by themselves. Both end the online games that are on.

## Online games

One big screen hosts a room and shows the map. Everyone else joins with a four-letter code and plays on their own phone. `/tv/CODE` is the big screen and `/r/CODE` a seat.

A room can also be made for phones only. It has no host: `leaderOf` in `src/net/leader.ts` says who runs the lobby (the first person in who is connected), for the server and the app alike. Everyone who plays can show the seat codes. `/tv/CODE` only watches there.

- **The server has the game.** The app sends what a person does, and shows what the server says. It never plays a step or a bot itself while online, and never writes the save of the game on the device.
- `src/net/protocol.ts` is every message, for both sides. `schema.ts` checks them on the server, and does not compile if the two differ. When an old app could not understand a new server, raise `PROTOCOL_VERSION`.
- `src/net/redact.ts` hides the seed and the kinds of bots, as anyone could work out the next jobs from them. Routes are only sent to the seat that drew them.
- `server/room.ts` is pure, like the engine: what a room is, and what every command does to it. `rooms.ts` has the connections, timing and saving. When the shape of a room changes, raise `ROOM_DATA_VERSION`, unless rooms from before still fit it.
- `src/app/netStore.ts` is the room and the connection, `onlineGame.ts` the game in it. `useGame.ts` hands the screens whichever game is on, so most of them do not know if it is online. `useViewer` is the seat of the person looking; never work it out from the game.
- Seat codes (4 digits) and the host code (6) bring anyone back on another device. If someone is gone on their turn, others can let a bot play for them until they are back.
- Replicas must stay at 1, as a room lives in one process.

## Commands

- `pnpm dev`: play it in the browser
- `pnpm dev:mp`: the same with the server for online games, open to phones on the network
- `pnpm build && pnpm preview`: the built app, with the service worker
- `pnpm start`: the server with the built app, as it runs on Railway. Node 24 or newer.
- `pnpm check`: types, lint, format and tests
- `pnpm test`: tests only
- `pnpm sim players=4 games=200 seed=1`: bot games and a summary; any number rule can be overridden by name

## Working with Alex

- Full-stack developer, strong in TypeScript and React. The project is 100% vibe-coded, so favor simple, well-documented tools over clever ones.
- In TypeScript, use `type`, not `interface`.
- Mostly a solo project for personal use, so bots matter. Local pass-and-play is useful. Public release is a maybe.

## Build order

1. Done: rules engine, highway board, pass-and-play and bots
2. **Now: play it, and tune the numbers.** The goal is to learn whether the game is fun.
3. Only then add depth, art and iOS

## Tests worth having

- The map loads with 108 cities, 63 junctions, 57 highways and 896 dots (shared stretches counted once), and everything is connected. Los Angeles to New York is 58 dots.
- Highway prices come from the map: US-83 costs $4,400 and I-80 $21,200
- Money audit after every action: cash = start + jobs + nights received + cannonball prize - nights paid - highways - upgrades. Never negative.
- A highway can never have two owners
- All players get the same number of turns in every finished game
- Online: a full game over real sockets gives everyone the same end, and goes on after a restart
- Full bot games finish on their own, as there is no limit on days

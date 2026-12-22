# First playable board: design

Approved by Alex in chat on 2026-12-22. Game rules live in `docs/RULES.md`; this covers the board people play on.

## Why

The engine and bots work, but nobody has played the game. This board exists to answer one question: is it fun? The fun is meant to be in choosing routes, so the board's main job is to make those choices easy to see and weigh.

## Goals

- Two people play a full game on one screen, from setup to final score
- A bot can fill any seat
- Closing or reloading the page loses nothing
- `pnpm check` passes

## Not in this piece

Art, sound, state outlines, undo, online play, the iPhone build, a tutorial, more than one saved game.

## Must not happen

- Game rules worked out in the UI. It asks the engine.
- The board making the player's decisions. It shows options and prices, and never builds, claims or buys unasked.
- Anything that looks like boxcars, Rail Baron or Ticket to Ride.

## Approaches

| Approach | Trade-off |
|---|---|
| **three.js from above (picked by Alex)** | One board that gains depth later. Labels and tapping take more work now. |
| Flat SVG first, 3D later | Slightly quicker to a first game, but the board is thrown away. |

## Decided by Alex

- Vite, React, TypeScript and three.js, going straight to three.js.
- The rules in `docs/RULES.md`, random tickets, blocking allowed, no free move for stuck trains, no bot that rushes the ending.

Alex approved everything below as proposed.

## What players see

### Screen

The map fills the screen, with a panel at the side, or underneath on a narrow screen. A bar on top shows the round, each player's cash, and how many regions are settled. Everything is visible to everyone, so there is no "pass the device" screen.

On the map, strong color always means a player: their track and their trains. Regions are pale patches with a name. Cities are neutral dots, and capitals are stars. Unbuilt track is thin and gray. A track of N spaces shows its N-1 dots.

### New game

Choose 2 to 6 seats. Each is a person with a name, or a bot with one of the five styles. The number of seats picks the board. The 2-player board gets the most testing.

### Setup

- Home: tap a city, then confirm.
- Starter tracks: tap a track, see its price, then confirm. The log says when a pick was skipped.

### A turn

Selecting something never spends anything. Every action is a button that shows its price first. A button that is not allowed is disabled and shows the engine's own message.

- **Tap a city:** the tickets that start there, claim buttons, upgrades if a train is in that capital, and "Route here".
- **Tap a track:** its length, its owner, and Move or Build with the price, toll or land grant.
- **Tap a ticket:** its routes. For a ticket on offer, that is from the selected train to the pickup, then on to the destination. For a ticket on a train, it is straight to the destination.
- **Go:** follows the highlighted route one track at a time. It stops at the pickup, at unbuilt track, at a toll the player cannot pay, or when moves run out. Deliveries on the way pay automatically.
- **Two trains:** each has a card, and tapping one selects it.
- **End turn:** the button shows the moves and builds still unused.

### Routes

Two choices, shown as one when they are the same:

- **Fastest:** arrives in the fewest turns, then with the most moves left, then for the least money. It counts waiting for builds, since only 1 track (2 with a crew) can be built per turn.
- **Cheapest:** the least paid in tolls and track, then the fewest turns.

Each lists its spaces, turns, tolls by owner, track to build, and land grants. Grants are listed separately because they are paid after the full price. If the total is more than the player's cash, the route says how much they are short.

Both may use unbuilt track, because early in the game almost nothing is built. They look only at the board as it stands, and do not guess what rivals will do.

### Bots

Bots act one step at a time with a short pause, and a Skip button finishes their turns at once. A bot turn interrupted by a reload carries on.

### Log and ending

- A log lists payouts, tolls, land grants, builds, claims, upgrades and skipped starter picks.
- A banner says who drove the Golden Spike and which round is the last.
- The final screen shows each player's points from cash and from regions, tickets delivered, and the winner or shared win.

### Saving

One game, saved in the browser after every action and resumed on opening. A save from a different map or game version is refused with a clear message, and is kept until the player starts a new game. If the browser cannot save, the screen says so.

## How it is built

| Part | Job |
|---|---|
| `src/engine/` | Unchanged, except for the two new pure files below |
| Routes, beside the engine | Full routes for a train, as a list of tracks with totals |
| Changes, beside the engine | Compares an old and new state and lists what happened |
| Shared bot memory helper, in `src/bots/` | The seeding now inside `playGame`, used by both. `pnpm sim` results must not change. |
| Saving | One `loadGame` that checks the save format, game version and map |
| Store | Zustand holding plain JSON. The only place that calls `applyAction` and `decide`. |
| Board and panels | Draw the state and send actions |

- The save holds the state, one bot memory per seat, the log, and a map fingerprint. The fingerprint is computed from the cities, capitals, tracks and boards, so nobody has to remember to update a version number. Moving a city on screen does not change it.
- The store lets a bot act only when the current seat is a bot and the game is not over.
- A perspective camera looks straight down, so tilting it later is a small change.
- The UI gets its own TypeScript config. The engine and bots keep the Node one, so `pnpm sim` still runs directly.
- New packages: React, three.js, React Three Fiber, drei, Zustand, Vite and its React plugin. All are already used in boxcars.

## How we know it works

- Tests for routes, changes, saving and the bot memory helper. Route tests cover tolls, build limits, trains partway along a track, and pickups.
- A test plays full games through the store, reloading from the save after every action, for two people and for a person against a bot.
- Full games played in the real browser, including a reload in the middle of a bot's turn.

## Also changes

The build order in `CLAUDE.md` still says a flat 2D board comes first. Approving this design includes updating that to three.js from above.

## Left to the builder

File names, exact colors, pause lengths, label placement, and private helpers.

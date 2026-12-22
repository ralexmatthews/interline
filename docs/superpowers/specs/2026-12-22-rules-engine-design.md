# Rules engine and bots: design

Approved by Alex in chat on 2026-12-22. Game rules live in `docs/RULES.md`; this covers how they get built.

## Why

The first prototype has to answer one question: is the game fun? That needs rules that are correct, and bots worth playing against, before any screen exists.

## Goals

- Every rule in `docs/RULES.md`, playable from setup to final score by 2 to 6 players
- Bots that play full games without a screen
- Evidence the rules were carried over correctly: results that line up with the C simulator

## Not in this piece

The board, saving to disk, pass-and-play, sound, art, multiplayer. The board is the next plan.

## Must not happen

- Rules leaking into bots or, later, the UI
- Drifting back toward Rail Baron because code was copied from boxcars

## Approaches

| Approach | Trade-off |
|---|---|
| **Copy boxcars' structure and tooling, write the rules fresh (picked)** | Proven setup, none of the old game's assumptions |
| Fork boxcars and strip it | Something on screen sooner, but dice, railroads, auctions and multiplayer run all through it |
| Start from nothing | Cleanest, but redoes solved setup work |

## Decided with Alex

- Vite + React + three.js. This piece needs only TypeScript and Vitest; the rest arrives with the board.
- Buying up tracks to block a region is a valid strategy.
- No free move for stuck trains.
- Tickets are drawn at random. No fixed decks yet.
- Deliveries pay automatically on arrival.
- Movement is one track at a time. A train partway along a track can only continue forward.
- Ties: most regions connected, then most tickets delivered, then a shared win.
- Bots are the simulator's five styles. No bot tries to end the game early just to end it; the simulator's "goober" was only a balance check.

## Filled in from the simulator

`RULES.md` does not say these. They match what was balance-tested.

- A speed upgrade or second crew takes effect next turn. A third slot or second train works right away.
- A train with no moves left can still claim a ticket in the city it is in.
- A player who cannot afford any legal starter track skips that pick.
- Only cash on hand counts when building. A land grant cannot help pay for the track that earns it.

## Shape

- `src/engine/` is pure: no rendering, timers, storage, `Date.now()` or `Math.random()`.
- The state is plain JSON. It holds the random seed and the rule numbers, so a game replays the same even after the defaults are retuned.
- `applyAction(state, action)` returns a new state or a typed error. `legalActions(state)` lists what is allowed. Both use one shared check, so they cannot disagree.
- A bot takes a state and returns one action. Its small memory is plain JSON too, and losing it only makes the bot slightly less steady.

## Left to the builder

Function bodies, private helpers, and extra tests.

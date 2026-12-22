# Balance notes

From roughly 200,000 games in the C simulator. These are bots, so trust them for broken math, not for whether the game is fun.

## C simulator results, with the old free move

| Players | Middle game length | Range (10th to 90th percentile) | Hit the round cap | Goober win rate | Fair share |
|---|---|---|---|---|---|
| 2 | 10 rounds | 8-15 | 2% | 9% | 50% |
| 3 | 12 | 9-20 | 5% | 2% | 33% |
| 4 | 13 | 10-21 | 5% | 1% | 25% |
| 5 | 15 | 11-21 | 6% | 0.4% | 20% |
| 6 | 16 | 12-21 | 8% | 0% | 17% |

A "goober" is a player who only tries to end the game early. He is a balance check, not a bot in the game. Check rule changes against him with the C simulator (`mode=goober`).

Win rate compared with a fair share (1.00 = fair), in games with a random mix of styles:

| Style | 2 players | 4 players | 6 players |
|---|---|---|---|
| Balanced | 0.99 | 1.12 | 1.49 |
| Compact | 1.24 | 1.47 | 1.42 |
| Sprawler | 1.13 | 1.04 | 0.95 |
| Long hauler | 0.79 | 0.92 | 1.04 |
| Local looper | 0.84 | 0.48 | 0.19 |

Typical 4-player game, per player: 14 tracks, 19 tickets, $15,700 income (80% from long tickets, 12.5% from tolls), 1.7 regions connected, 48 points.

## Changes that mattered

- **Land grants.** Without them, 54% of 4-player games and 88% of 6-player games ran into the round cap.
- **Equal turns after the spike.** "One last turn each" gave the first player an extra turn, and a 60% win rate with 2 players. It is now 51/49.

## Still a bit off

- Speed is close to a must-buy with 6 players.
- The second train is a poor buy with 2 players.
- Whoever drives the spike wins about 62% of 4-player games, mostly because players wait until they are ahead.

## Fine as is

- A player can lock others out of connecting a region by owning every track into one of its cities. The cheapest case is Boston: two tracks, $600. This is a valid strategy, since rivals can still ride for the toll.

## Limits of the bots

- They only buy an upgrade when a train happens to pass through a capital.
- They plan with the tickets they can see and never predict what rivals will do.
- They never hold back a build just to annoy someone.

## Running the simulator

Balancing now happens with `pnpm sim`, which plays the TypeScript engine and bots. Any plain number rule can be overridden by name, and the same command gives the same numbers.

    pnpm sim players=4 games=400 seed=1
    pnpm sim players=4 games=400 seed=1 landGrant=400 secondTrainCost=3000

## `pnpm sim` results

The results above came from the C simulator and are kept as history. These are from the TypeScript engine, seed 1:

| | 2 players (600 games) | 4 players (400 games) | 6 players (100 games) |
|---|---|---|---|
| Rounds p10 / p50 / p90 | 7 / 10 / 13 | 10 / 13 / 21 | 12 / 15 / 21 |
| Hit the round cap | 1.2% | 4.5% | 6.0% |
| Score | 34.5 | 51.8 | 66.8 |
| Tickets | 14.2 | 18.4 | 18.9 |
| Tracks | 12.4 | 14.5 | 15.1 |
| Regions | 1.40 | 1.64 | 1.68 |
| Balanced win/fair | 0.87 | 1.15 | 1.42 |
| Compact | 1.40 | 1.29 | 0.82 |
| Sprawler | 1.14 | 1.22 | 1.51 |
| Long hauler | 0.83 | 1.08 | 1.05 |
| Local looper | 0.77 | 0.19 | 0.08 |

Starter tracks became free on 2026-12-22, and bots now prefer longer ones. Game length barely moved. Scores rose 2 to 5 points per player.

Score, tickets, tracks and regions are per player. 100 games are too few to compare styles with 6 players.

C's local share drifted from its 75% setting: about 77% with 2 players and 74% with 4. The engine uses exactly 75%, so expect ticket counts to differ from C by about 3%.

## The C simulator

Still needed for the goober check, which `pnpm sim` does not have. It includes the free move for stuck trains, which is no longer in the rules. Removing it barely changes the results.

    cd sim
    gcc -O3 -o sim rail-sim.c -lm
    ./sim n=4 games=1000 mode=goober
    ./sim n=2 games=1 trace=1 rng=5

`trace=1` prints a whole game move by move. The city list in `rail-map.h` was generated from `data/rail-map.json`, so regenerate it if the map changes.

# Balance notes

From roughly 200,000 simulated games. These are bots, so trust them for broken math, not for whether the game is fun.

## With the current rules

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

The simulator still includes the free move for stuck trains, which is no longer in the rules. Removing it barely changes the results.

    cd sim
    gcc -O3 -o sim rail-sim.c -lm
    ./sim n=4 games=1000
    ./sim n=4 games=1000 mode=goober
    ./sim n=2 games=1 trace=1 rng=5
    ./sim n=4 games=1000 grant=400 train=3000

`trace=1` prints a whole game move by move. The city list in `rail-map.h` was generated from `data/rail-map.json`, so regenerate it if the map changes. Once the TypeScript engine can run bot games, move balancing there and retire this.

# Balance notes

**This is about the old train game (rules v3).** Results for the trucking game are in `RULES.md`.

Newer sections come from the TypeScript bots (`pnpm sim`). The oldest, from the first version of the rules, come from roughly 200,000 games in the C simulator, kept as history. These are all bots, so trust them for broken math, not for whether the game is fun.

## New bot styles

Changed on 2026-12-23. Alex no longer sees staying in one area as a strategy: everyone expands, and players differ in the regions, cargo and upgrades they go for first. The styles now do too.

| Style | Goes for | First upgrade |
|---|---|---|
| Roamer | The best pay, wherever it is | Speed |
| Builder (was sprawler) | Track and regions, early | Crew |
| Hauler | Big orders | Slot |
| Dispatcher (new) | Two trains at once | Train |
| Specialist | Regions with a specialty, for double pay | Crew |
| Trader (new) | Mixed regions, for the extra loads | Slot |

The homebody is gone. So are two habits that only cost games: counting pay far from home as half, and counting your own cargo as worth more than it pays. The hauler now overrates big orders by 10%, not 30%.

**Tried and dropped:** a rider that builds little and pays tolls on rivals' track. It won 0.61 to 0.91 of its fair share.

**Results** (each style dealt equally often, new seeds):

| | 2 players (180 games) | 3 (160) | 4 (360) | 5 (72) | 6 (60) |
|---|---|---|---|---|---|
| Rounds p10 / p50 / p90 | 10 / 12 / 14 | 10 / 12 / 15 | 11 / 14 / 16 | 13 / 15 / 17 | 14 / 16 / 21 |
| Longest | 17 | 19 | 20 | 22 | 26 |
| Score | 84 | 86 | 100 | 121 | 136 |
| Share from regions | 39% | 41% | 37% | 32% | 28% |
| Regions | 2.16 | 2.33 | 2.47 | 2.55 | 2.53 |
| Roamer win/fair | 1.10 | 0.73 | 0.82 | 1.04 | 0.90 |
| Builder | 1.12 | 0.99 | 1.23 | 1.12 | 1.00 |
| Hauler | 1.00 | 0.92 | 0.99 | 0.92 | 1.00 |
| Dispatcher | 1.08 | 1.24 | 0.98 | 0.79 | 1.10 |
| Specialist | 0.83 | 0.71 | 0.81 | 0.75 | 0.90 |
| Trader | 0.87 | 1.41 | 1.18 | 1.38 | 1.10 |
| Home in a specialty region | 0.84 | 0.82 | 0.92 | 0.86 | 0.88 |
| Home in a mixed region | 1.20 | 1.49 | 1.18 | 1.23 | 1.26 |

Styles are give or take 0.25 with 2 and 4 players, 0.3 with 3, and 0.5 to 0.6 with 5 and 6. Every game ended on its own.

**Still off:** a home in a mixed region wins more than one in a specialty region, at every player count. A trader drawn to them as strongly as the specialist is to its own won about 1.45, and one that only chased their reward did no better than anyone else, so it is the start that helps. Nothing has been changed for this yet.

## A fair first upgrade

Changed on 2026-12-23. Alex's goal: every upgrade is good and most players own most of them by the end, so the strategy is which to buy first. Many players buying an upgrade is therefore not a fault.

| | Before | Now |
|---|---|---|
| Second crew | $2,000 | $3,000 |
| Speed, first / second step | $3,000 / $5,000 | the same |
| Third slot | $5,000 | $4,000 |
| Second train | $7,000 | $5,000 |

**How the prices were found.** Four roamers who differ only in the upgrade they buy first, waiting for it if they must. Each seed is played 4 times, so every first upgrade gets every seat. This is how often each won compared with a fair share, with 4 players:

| Crew / speed / slot / train | Crew first | Speed first | Slot first | Train first |
|---|---|---|---|---|
| $2,000 / $3,000, $5,000 / $5,000 / $7,000 (before) | 1.45 | 1.05 | 0.74 | 0.76 |
| $3,000 / $3,000, $5,000 / $4,000 / $6,000 | 1.23 | 0.95 | 0.89 | 0.94 |
| $4,000 / $3,000, $5,000 / $4,000 / $6,000 | 1.14 | 1.04 | 1.09 | 0.74 |
| **$3,000 / $3,000, $5,000 / $4,000 / $5,000** | 1.11 | 0.96 | 1.00 | 0.93 |
| $4,000 / $4,000, $6,000 / $4,000 / $5,000 | 0.81 | 0.89 | 1.25 | 1.05 |

160 games each, give or take 0.25. The chosen prices again, on new seeds:

| | 2 players (320 games) | 3 (240) | 4 (320) | 5 (96) | 6 (96) |
|---|---|---|---|---|---|
| Crew first | 1.01 | 1.06 | 1.03 | 0.79 | 1.15 |
| Speed first | 1.02 | 1.11 | 1.01 | 0.96 | 0.96 |
| Slot first | 0.93 | 1.01 | 0.92 | 1.00 | 0.77 |
| Train first | 1.04 | 0.83 | 1.04 | 1.25 | 1.12 |
| Give or take | 0.14 | 0.19 | 0.18 | 0.3 | 0.3 |

**Bots** used to buy the first thing they could afford, and only the sprawler ever bought a crew. Now each style waits for its own first upgrade, then buys what it can: roamer speed, homebody train, hauler slot, specialist and sprawler crew.

**Real games** (`seed=11001`, a random style in every seat):

| | 2 players (60 games) | 3 (60) | 4 (160) | 5 (40) | 6 (40) |
|---|---|---|---|---|---|
| Rounds p10 / p50 / p90 | 10 / 12 / 13 | 11 / 14 / 17 | 12 / 14 / 17 | 13 / 16 / 19 | 13 / 16 / 20 |
| Longest | 18 | 19 | 19 | 22 | 23 |
| Score | 81 | 102 | 107 | 136 | 138 |
| Share from regions | 41% | 35% | 35% | 29% | 28% |
| Regions | 2.21 | 2.39 | 2.51 | 2.65 | 2.55 |
| Owns a crew | 78% | 96% | 99% | 100% | 99% |
| Owns any speed | 93% | 96% | 97% | 99% | 98% |
| Owns a third slot | 52% | 76% | 88% | 95% | 91% |
| Owns a second train | 38% | 61% | 78% | 90% | 83% |
| Roamer win/fair | 1.39 | 1.28 | 1.21 | 1.25 | 1.46 |
| Homebody | 0.79 | 0.65 | 0.57 | 0.83 | 1.00 |
| Hauler | 0.60 | 0.75 | 1.12 | 0.59 | 0.98 |
| Specialist | 1.26 | 0.63 | 0.86 | 1.33 | 0.56 |
| Sprawler | 1.04 | 1.60 | 1.30 | 1.10 | 0.97 |

Every game ended on its own.

**Still off**

- The homebody wins least with 4 players, because it counts pay away from its home regions as half. See "New bot styles" above.
- **Games are shorter**, by 1 to 4 rounds at the median, as everyone now lays two tracks a turn. Whether they are too short is for Alex to judge by playing.

## Rising orders, upgrades anywhere, homes with space

Changed on 2026-12-23, after Alex's second full game: three regions stood empty late in a game with 6 players, and shuttling between the same few cities paid too well. An order gains $100 for each round it waits, upgrades work in any city, and bots lean toward homes away from rivals.

**What each does.** 40 games with 6 players each, on the same seeds:

| | Median rounds | Regions without track in round 15 |
|---|---|---|
| Before | 33 | 2.2 |
| Bots lean toward space | 23 | 1.3 |
| Orders gain $100 a round | 24 | 1.9 |
| Upgrades in any city | 31 | 2.3 |
| Space and rising orders | 20 | 0.5 |

Paying $1,000 for a player's first delivery in each region also shortened games, to 21 rounds. It was not adopted, as it pays once and then the shuttling goes on.

**With all three** (`seed=9001`, a random style in every seat):

| | 2 players (60 games) | 3 (60) | 4 (120) | 5 (40) | 6 (40) |
|---|---|---|---|---|---|
| Rounds p10 / p50 / p90 | 10 / 13 / 18 | 11 / 15 / 19 | 14 / 16 / 22 | 17 / 19 / 24 | 16 / 20 / 27 |
| Longest | 25 | 26 | 25 | 26 | 32 |
| Score | 107 | 121 | 161 | 204 | 219 |
| Share from regions | 26% | 25% | 22% | 18% | 17% |
| Regions | 1.88 | 2.02 | 2.31 | 2.44 | 2.44 |
| Buys a third slot | 76% | 93% | 98% | 99% | 98% |
| Buys any speed | 99% | 99% | 100% | 100% | 100% |
| Buys a second train | 5% | 37% | 77% | 82% | 88% |
| Roamer win/fair | 1.10 | 0.86 | 1.04 | 0.66 | 0.75 |
| Homebody | 0.79 | 0.51 | 0.66 | 0.37 | 0.43 |
| Hauler | 0.87 | 0.67 | 0.73 | 0.82 | 1.24 |
| Specialist | 1.00 | 1.28 | 0.87 | 0.53 | 0.55 |
| Sprawler | 1.30 | 1.77 | 1.81 | 2.77 | 2.27 |

Every game ended on its own. One with 6 players did not at first: the west was a network of its own, and the leader kept heading for the end of the missing track that its train could not reach. Bots now pick an end they can ride to.

**Still off**

- The sprawler wins too much with 3 or more players, mostly because only it bought a second crew. See "A fair first upgrade" above.
- $100 is a first guess. Nothing between $0 and $100 has been tried.

## Capital homes and local starter tracks

Changed on 2026-12-23 at Alex's request, in two steps: starter tracks must stay inside the home region, then homes must be capitals, so no two players share a home region. Same seeds (from 1 up), 60 games each, with a random style in every seat:

| | 2 players | 3 | 4 |
|---|---|---|---|
| Median rounds: before / local starters / and capital homes | 13 / 14 / 15 | 16 / 18 / 17 | 18 / 19 / 19 |
| Score | 68 / 80 / 85 | 105 / 117 / 105 | 112 / 138 / 138 |
| Regions per player | 1.94 / 1.92 / 2.08 | 2.27 / 2.26 / 2.21 | 2.43 / 2.46 / 2.47 |

Every game ended on its own, as did 15 games with 6 players. 60 games are too few to compare styles.

## Dearer upgrades

Changed on 2026-12-23, after Alex suggested it instead of cutting pay. Orders still pay $400 a load. "Rules v3: cargo" below has the numbers from before.

| | Before | Now |
|---|---|---|
| Extra build | $1,000 | $2,000 |
| Speed, first / second step | $1,000 / $2,000 | $3,000 / $5,000 |
| Third slot | $1,500 | $5,000 |
| Second train | $3,500 | $7,000 |

**How the prices were found.** Bots buy whatever they can afford, so how often they buy does not show what an upgrade is worth. Instead, random players in each game were barred from one upgrade. This is how often they won compared with a fair share, over 180 games with 4 players per price set, all on the same seeds:

| Speed / slot / train | Bars nothing | No slot | No speed | No second step | No second train |
|---|---|---|---|---|---|
| $2,000, $4,000 / $3,000 / $7,000 (all doubled) | 1.32 | 0.52 | 0.89 | 1.11 | 1.13 |
| $2,000, $4,000 / $5,000 / $7,000 | 1.29 | 0.74 | 0.68 | 1.13 | 1.16 |
| **$3,000, $5,000 / $5,000 / $7,000** | 1.04 | 0.62 | 1.20 | 0.98 | 1.13 |
| $3,000, $6,000 / $4,500 / $7,000 | 1.29 | 0.68 | 1.03 | 0.89 | 1.10 |
| $3,000, $5,000 / $6,000 / $7,000 | 0.91 | 0.68 | 1.11 | 1.09 | 1.19 |
| $4,000, $8,000 / $6,000 / $7,000 | 1.11 | 0.83 | 1.08 | 1.09 | 0.88 |

Each is give or take about 0.3. Speed and the second train are fair to skip at the chosen prices. Skipping the slot still hurts at every price tried, and at $6,000 few players buy it.

**Recheck** on new seeds (from 4001 up), with a random style in every seat:

| | 2 players (60 games) | 3 (60) | 4 (180) | 5 (40) | 6 (40) |
|---|---|---|---|---|---|
| Rounds p10 / p50 / p90 | 10 / 13 / 19 | 11 / 15 / 20 | 13 / 18 / 23 | 16 / 21 / 33 | 19 / 28 / 41 |
| Longest | 25 | 23 | 32 | 38 | 47 |
| Score | 70 | 84 | 114 | 158 | 249 |
| Share from regions | 40% | 38% | 32% | 24% | 16% |
| Income per round | $1,381 | $1,699 | $2,074 | $2,297 | $2,711 |
| Buys a third slot | 23% | 43% | 60% | 66% | 73% |
| Buys any speed | 88% | 87% | 92% | 92% | 94% |
| Buys a second train | 1% | 10% | 19% | 22% | 35% |
| First to connect win/fair | 0.98 | 1.02 | 1.00 | 1.00 | 0.60 |
| Roamer win/fair | 0.75 | 0.97 | 0.82 | 0.79 | 1.35 |
| Homebody | 1.00 | 1.10 | 1.26 | 1.19 | 1.14 |
| Hauler | 1.12 | 0.99 | 0.72 | 0.61 | 1.32 |
| Specialist | 0.89 | 0.85 | 0.85 | 0.78 | 0.27 |
| Sprawler | 1.20 | 1.12 | 1.38 | 1.76 | 0.79 |

Every game ended on its own. Win rates are give or take 0.3 with 4 players, and 0.3 to 0.8 with the others.

**Still off:** games of 6 are a little over the limit of 27.3 rounds. Nobody buys a second train with 2 players. The sprawler with 5 players and the specialist with 6 are outside the targets set for 4, but 40 games are too few to be sure.

## Rules v3: cargo

Changed on 2026-12-22: cargo replaces tickets, and the third slot costs $1,500. These games use seeds that were never used for tuning (from 1001 up), with a random style in every seat:

| | 2 players (60 games) | 3 (60) | 4 (180) | 5 (40) | 6 (40) |
|---|---|---|---|---|---|
| Rounds p10 / p50 / p90 | 10 / 13 / 15 | 12 / 14 / 19 | 14 / 18 / 22 | 14 / 20 / 29 | 18 / 27 / 37 |
| Longest | 26 | 28 | 30 | 35 | 40 |
| Score | 103 | 166 | 227 | 290 | 408 |
| Share from regions | 27% | 21% | 16% | 13% | 10% |
| Loads delivered | 49.9 | 75.6 | 100.1 | 121.9 | 164.9 |
| Tracks | 13.1 | 16.3 | 17.6 | 18.2 | 18.8 |
| Regions | 1.86 | 2.33 | 2.48 | 2.60 | 2.65 |
| Income per round | $2,435 | $3,407 | $4,016 | $4,357 | $4,635 |
| Income from double pay | 15% | 20% | 21% | 23% | 24% |
| Ever buys a third slot | 86% | 98% | 98% | 98% | 98% |
| First to connect win/fair | 1.17 | 1.40 | 1.04 | 1.12 | 1.05 |
| Roamer win/fair | 1.09 | 0.97 | 0.93 | 0.79 | 0.96 |
| Homebody | 1.41 | 1.15 | 1.08 | 1.16 | 0.75 |
| Hauler | 1.21 | 0.97 | 0.99 | 0.95 | 1.12 |
| Specialist | 0.25 | 0.62 | 0.70 | 0.47 | 1.08 |
| Sprawler | 0.74 | 1.12 | 1.29 | 1.44 | 1.15 |

Every game ended on its own. Score, loads, tracks and regions are per player; income counts deliveries and tolls. The win rates are rough: give or take 0.3 with 4 players, and 0.3 to 0.7 with the others. The middle length with 6 players is anywhere from 23 to 30 rounds.

A second look with 4 players agrees. Over 360 games, with 180 new ones: roamer 0.96, homebody 1.04, hauler 0.94, specialist 0.76, sprawler 1.30, each give or take 0.2. In a separate 90 games the sprawler won about 1.57, so its lead is real and near the limit of 1.5.

**What changed in the bots**

- Homebody and hauler buy a second train, and homebody and specialist buy the fastest speed. Without them, homebody won 0.18 times its share with 4 players.
- The specialist favors its own cargo less (1.2 times, was 1.5).
- A bot in the lead works toward the spike with 7 turns left, not 3. On the same seeds, that makes games about 1 round shorter with 4 players and 1 to 2 with 6.

**Tried and undone**

- Bots that expect more income and pay more for a region: no real change.
- Leaders who stop minding the cost of the ending sooner: no real change.
- 20 points per region: no real change in length or regions.

**Still off**

- **Money swamps regions.** Bots earn over twice what they did with tickets, and regions are 16% of the score with 4 players, down from 31%.
- **One train cannot keep up.** The hauler with one train won about 0.3 to 0.5 times its share with 4 players, and none of 40 games with 6. Now every style buys two.
- **Upgrades are not a choice.** With 3 or more players, nearly everyone but the sprawler has a third slot, two speed steps and a second train by round 10. The slot is never the first upgrade, but only because bots list speed first, so that says nothing about its price.
- **Games of 6 drag.** In two of three games followed turn by turn, regions nobody needed stayed empty while cash piled up. Then the leader linked them, one track a turn.
- **The styles have grown alike.** Four of the five now want the same upgrades, all but the sprawler. The hauler is close to a roamer that prefers big orders.
- **Whoever drives the spike usually wins:** 3.16 times their share with 4 players, or about 79% of games. It was 62% in the first version.
- The specialist is the weakest style with 2 to 5 players.

**What lower pay would do (not adopted)**

180 games with 4 players at each pay, on the same seeds:

| Pay for 1 / 2 / 3 loads | $400 / $1,000 / $2,000 (now) | $250 / $625 / $1,250 |
|---|---|---|
| Rounds p10 / p50 / p90 | 14 / 17 / 22 | 15 / 20 / 26 |
| Income per round | $3,950 | $2,046 |
| Share from regions | 17% | 29% |
| Ever buys a second train | 97% | 65% |
| Roamer win/fair | 0.99 | 1.17 |
| Homebody | 0.99 | 1.40 |
| Hauler | 0.88 | 0.84 |
| Specialist | 0.81 | 0.63 |
| Sprawler | 1.30 | 0.98 |
| Hauler that never buys a second train | 0.34 | 0.72 |

The last row comes from separate games where only the hauler changed. Win rates are give or take about 0.3.

With 6 players, 40 games at $250 had a middle length of 34 rounds, over the limit of 27.3. At $400 it was 27.

So lower pay makes one train a fair choice again and regions matter more, but games of 6 get longer. The bots were tuned at $400, so results at $250 could still shift.

## Rules v2: longer games

Changed on 2026-12-22, after Alex's first full game felt too short, track felt free and regions felt pointless: track $300 a space, no land grants, 3 tickets in every city, 15 points per region, no round cap. Before this, land grants brought the average track from $345 down to about $140.

From `playGame` with a random style in every seat:

| | 2 players (120 games) | 3 (80) | 4 (180) | 5 (40) | 6 (40) |
|---|---|---|---|---|---|
| Rounds p10 / p50 / p90 | 10 / 13 / 18 | 12 / 16 / 22 | 13 / 17 / 22 | 15 / 19 / 28 | 15 / 21 / 29 |
| Longest | 24 | 29 | 33 | 35 | 36 |
| Score | 71 | 96 | 104 | 130 | 136 |
| Share from regions | 37% | 32% | 31% | 26% | 25% |
| Tickets | 26.9 | 32.9 | 33.4 | 37.0 | 34.4 |
| Tracks | 12.6 | 14.9 | 15.6 | 16.4 | 16.2 |
| Regions | 1.75 | 2.06 | 2.16 | 2.25 | 2.25 |
| Balanced win/fair | 1.20 | 1.64 | 1.88 | 2.45 | 3.07 |
| Compact | 1.11 | 1.14 | 0.93 | 0.69 | 0.28 |
| Sprawler | 1.13 | 1.40 | 1.32 | 1.06 | 1.67 |
| Long hauler | 1.14 | 0.62 | 0.95 | 0.51 | 0.15 |
| Local looper | 0.47 | 0.17 | 0.01 | 0.00 | 0.11 |

**To watch:** balanced pulls ahead as players are added, and short tickets alone cannot win. The second train is not the reason: with one train each, balanced still wins 1.73 times its share with 4 players.

With no cap, a bot in the lead now works toward the spike once a game has run its usual length. If rivals have boxed its network in, its train rides over and builds from there.

Everything below is from the first version of the rules.

## C simulator results, with the old free move

| Players | Middle game length | Range (10th to 90th percentile) | Hit the round cap | Goober win rate | Fair share |
|---|---|---|---|---|---|
| 2 | 10 rounds | 8-15 | 2% | 9% | 50% |
| 3 | 12 | 9-20 | 5% | 2% | 33% |
| 4 | 13 | 10-21 | 5% | 1% | 25% |
| 5 | 15 | 11-21 | 6% | 0.4% | 20% |
| 6 | 16 | 12-21 | 8% | 0% | 17% |

A "goober" is a player who only tries to end the game early. He is a balance check, not a bot in the game. The C simulator ran him as `mode=goober`.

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

- They plan with the tickets they can see and never predict what rivals will do.
- They never hold back a build just to annoy someone.

## Running the simulator

Balancing now happens with `pnpm sim`, which plays the TypeScript engine and bots. Any plain number rule can be overridden by name, and the same command gives the same numbers. "Never finished" counts games stopped after round 80.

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

History only: it plays the first version of the rules. It has a goober check, which `pnpm sim` does not. It includes the free move for stuck trains, which is no longer in the rules. Removing it barely changes the results.

    cd sim
    gcc -O3 -o sim rail-sim.c -lm
    ./sim n=4 games=1000 mode=goober
    ./sim n=2 games=1 trace=1 rng=5

`trace=1` prints a whole game move by move. The city list in `rail-map.h` was generated from `data/rail-map.json`, so regenerate it if the map changes.

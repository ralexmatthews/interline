# Cargo instead of tickets: design

Approved by Alex in chat on 2026-12-22. It replaces the ticket rules in `docs/RULES.md`, which stays as it is until this is built.

## Why

Tickets feel bland: you move a train back and forth. Any trip of 5 spaces or more pays the same per space, and tickets are random, so there is nothing to build toward.

With cargo, what a city makes never changes, so a network can have a purpose. What a city wants does change, so no route stays the best one.

## Goals

- As many workable strategies as possible: roaming, staying in two regions, hauling one cargo in bulk, specializing in one cargo
- Regions matter during the game, not only at the end
- You can keep changing your mind about where to sell while you travel

Exact balance is not a goal. Close is good enough.

## Must not happen

- One strategy that is clearly the best. Looping between two regions is fine as *a* strategy, not as *the* strategy.
- A late game that plays itself
- Tickets again under another name: one pickup with one fixed destination

## The rules

### Cargo

- Four cargos: grain, coal, oil and logs.
- Every city makes one cargo, the same in every game.
- Every city has one open order: a cargo it does not make, and how many loads it wants.
- An order is for 1 load (60%), 2 loads (30%) or 3 loads (10%).
- Everyone sees every order.

### Picking up

- A train can load in the city it is in, if it has a free slot. Loading is free.
- A city gives you 1 load per turn. A capital gives 2.
- The limit is per player, whichever of your trains does the loading. It resets for each player's turn, so nobody can lock a rival out.
- Trains start with 2 slots and can buy a third. Each train has its own slots.

### Delivering

- An order is filled all at once, from one train. No part deliveries.
- Pay does not depend on where the cargo came from.

| Order | Pay | With double pay |
|---|---|---|
| 1 load | $400 | $800 |
| 2 loads (2.5x) | $1,000 | $2,000 |
| 3 loads (5x) | $2,000 | $4,000 |

- The city gets a new order right away. It is never for the cargo it just received.
- Delivering is your choice, not automatic, so you can hold two coal for a bigger order further on.
- A train can throw cargo away for free at any time on your turn, so it can never get stuck with loads nobody wants.

### Connecting a region

Connecting still means your own tracks link all 6 cities. The reward starts at once and lasts all game.

| Region | Reward |
|---|---|
| Specialty | Orders for its cargo pay you double, anywhere, wherever you loaded it |
| No specialty | Every city in it gives you 2 loads per turn. Its capital stays at 2 |

Double pay does not stack: connecting both coal regions still pays double, not 4x. Each still scores its 15 points.

### Upgrades

Raised on 2026-12-23, after the balance tests: extra build $2,000, speed $3,000 then $5,000, third slot $5,000, second train $7,000. See `docs/BALANCE.md`.

### What stays the same

Track, tolls, building, movement, settling regions, the Golden Spike, and scoring. Setup is the same too, except that every city is dealt one order instead of 3 tickets. Cargo still on a train at the end is worth nothing. The last tie-breaker becomes most loads delivered.

## The map

In a specialty region the capital and 3 other cities make its cargo, and 2 cities make something else. A no-specialty region makes all four, with two of them repeated.

No two regions with the same cargo touch, and no two no-specialty regions touch.

The regions are Alex's. The cities are a first pass by Claude for Alex to change. Capitals are in bold.

| Region | Specialty | Grain | Coal | Oil | Logs |
|---|---|---|---|---|---|
| North Plains | Grain | **Minneapolis**, Fargo, Sioux Falls, Duluth | | Bismarck | Rapid City |
| Southeast | Grain | **Atlanta**, Charlotte, Raleigh, Tampa | | Miami | Jacksonville |
| Ohio Valley | Coal | | **Pittsburgh**, Cincinnati, Louisville, Columbus | Cleveland | Nashville |
| Mountain | Coal | | **Denver**, Salt Lake City, Cheyenne, Grand Junction | Billings | Idaho Falls |
| Texas/Oklahoma | Oil | Amarillo | San Antonio | **Dallas**, Houston, Oklahoma City, Tulsa | |
| California/Nevada | Oil | Sacramento | | **Los Angeles**, San Francisco, San Diego, Fresno | Reno |
| Heartland | Logs | Wichita | Des Moines | | **Kansas City**, St. Louis, Springfield, Omaha |
| Northwest | Logs | Spokane | Boise | | **Seattle**, Portland, Medford, Missoula |
| Great Lakes | None | **Chicago**, Milwaukee | Indianapolis, Detroit | Grand Rapids | Green Bay |
| Gulf | None | Little Rock, Jackson | Birmingham, Mobile | **New Orleans** | Memphis |
| Northeast | None | Buffalo | Washington | **New York**, Philadelphia | Boston, Albany |
| Southwest | None | **Phoenix** | Tucson, Albuquerque | El Paso, Las Vegas | Flagstaff |

Cities making each cargo:

| Players | Grain | Coal | Oil | Logs |
|---|---|---|---|---|
| 2 | 6 | 6 | 6 | 6 |
| 3 | 10 | 10 | 8 | 8 |
| 4 | 15 | 11 | 11 | 11 |
| 5 | 16 | 17 | 14 | 13 |
| 6 | 18 | 18 | 18 | 18 |

The 2-player board has no grain or coal region, so nobody can earn double pay on those there.

## Approaches

| Approach | Trade-off |
|---|---|
| **Fixed supply, changing orders, flat pay (picked with Alex)** | You can plan a network around it, and no loop stays best. Replaces the core of the game. |
| Keep tickets, vary the pay | Far less work, but the destination is still fixed when you pick up. |
| Cargo paid by distance | Rewards long trips directly, but a city does not care where its lumber came from. |

For building it, cargo replaces tickets outright. Keeping both behind a switch would mean two sets of bots and two boards to look after.

## Who decided what

**Alex:** the cargo idea; 4 and 2 cities in specialty regions; no distance pay; order sizes, their 60/30/10 split and 2.5x / 5x pay; all at once; one load per city per turn; starting with 2 slots; a third slot priced near a speed upgrade; capitals giving 2; double pay and double cargo as region rewards; which region makes what.

**Claude, for Alex to check:**

- Which city makes what
- $400 for a single load
- $1,500 for the third slot (raised since, see Upgrades)
- Delivering by choice, and throwing cargo away for free
- Double pay not stacking
- A new order never repeating the cargo just delivered
- Loads delivered as the last tie-breaker

$400 comes from today's bot games, where tickets bring in about $1,000 a round early on and $1,200 to $1,750 on average. It is a starting guess, and upgrade prices should move with it.

## What the tests showed

From a throwaway script, on the 4-player board with the cities above. One train played each style for 20 rounds with one region connected, against three roaming trains. 100 is the best result; differences under about 5 points mean little.

| Style | Specialty region | No-specialty region |
|---|---|---|
| Roams the whole map | 96 | 97 |
| Hauls one cargo at a time | 88 | 88 |
| Stays in two regions | 72 | 100 |
| Only ever hauls its region's cargo | 67 | not tested |
| Never carries two the same | 51 | 41 |

Earlier versions of the script also showed:

- If orders never change, staying in two regions gets much closer to roaming.
- Paying more than 5x for a triple does not get more triples filled.
- With one region connected, a roaming train earns about 20% to 30% more.

**What it left out:** all track was already built, every train had 3 slots, regions were connected from the start, and there were no second trains or points. Trains also sold as soon as they could, and never held back for a bigger order. Trust the comparisons, not the money.

## Watch in real bot games

- **Runaway leaders.** If the first player to connect a region keeps winning, lower the 15 points before touching the reward.
- **Staying home winning too much.** That style needs less track, which the script did not count.
- **The third slot as an automatic first buy.** If so, raise its price.
- **Game length.** Today's middle game is 13 rounds with 2 players and 21 with 6.

## What it touches

- **Map data:** each city gets its cargo and each region its specialty. The check that spots map changes in old saves must include both.
- **Engine:** offers, tickets and claiming give way to orders, loading, delivering and throwing away. The turn has to remember what each city has given. All new numbers go in the one rules object. Raise the game and save versions.
- **Bots:** the planner is built around tickets with fixed destinations, so it needs a rewrite. The five styles should become ones that fit cargo, close to those in the table above.
- **Board:** each city shows what it makes and what it wants, readable without tapping. Strong color still always means a player, so cargos must be told apart by shape. Tickets beside the train become cargo to load and an order to fill. A longer ride pauses at any city whose order the train can fill.
- **Ticket list:** becomes a list of open orders, nearest first, with the ones you can fill now on top.
- **`docs/RULES.md` and `docs/BALANCE.md`:** updated together with the code.

## Order of work

1. Map data and engine, with tests
2. Bots, then `pnpm sim` to tune the numbers
3. The board

The numbers should look sane in bot games before the board is redone.

## Left to the builder

Names, data shapes, how bots plan, and the exact look of cargos and orders.

## Not in this piece

Cargo that changes during a game, limited supply that runs out, reserving an order, a fourth slot, new upgrades.

## Done when

- Full bot games finish on their own at every player count, and the money audit holds after every action
- With a random mix of styles and 4 players, at least four styles win a reasonable share, and none wins more than about 1.5 times its fair share. Today one wins 1.88 times its share and another almost never wins.
- A person can play a full game against bots on the board, and `pnpm check` passes

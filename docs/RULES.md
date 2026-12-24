# Rules (v3: cargo instead of tickets)

2 to 6 players. Each player runs a railroad: build track, carry cargo to the cities that want it, and finish with the best score.

## The board

- 72 cities in 12 regions. Every region has 6 cities, and one is the capital.
- Two regions per player are in play. Cities and tracks outside those regions do not exist for that game.

| Players | Regions | Cities | Tracks |
|---|---|---|---|
| 2 | Heartland, Great Lakes, Texas/Oklahoma, Gulf | 24 | 48 |
| 3 | + Ohio Valley, Southeast | 36 | 79 |
| 4 | + North Plains, Northeast | 48 | 106 |
| 5 | + Mountain, Southwest | 60 | 135 |
| 6 | + Northwest, California/Nevada | 72 | 162 |

- Only listed city pairs can be connected. Each pair has room for **one track, owned by one player**.
- A track is 1 to 7 spaces long (1 space is about 100 miles). A track of N spaces is drawn with N-1 dots between its cities. Each dot or city a train moves to is 1 space.

## Cargo and orders

- There are four cargos: grain, ore, oil and logs.
- Every city makes one cargo, the same in every game.
- Every city has one open **order**: a cargo it does not make, and how many loads of it the city wants. Everyone sees every order.
- An order is for 1 load (60%), 2 loads (30%) or 3 loads (10%).
- A new order is made at random, so there is no fixed deck and orders never run out. It is never for what the city makes, nor for the cargo the city just received.

| Order | Pay | With double pay |
|---|---|---|
| 1 load | $400 | $800 |
| 2 loads | $1,000 | $2,000 |
| 3 loads | $2,000 | $4,000 |

Pay does not depend on where the cargo came from.

**Waiting orders pay more.** An order gains $100 for each full round it has waited, with no limit. The orders dealt at the start count from round 1. The extra is never doubled. Filling an order starts the city's next one at its normal pay.

## Regions

In a region with a specialty, the capital and 3 other cities make that cargo. A region with no specialty makes all four cargos.

| Specialty | Regions |
|---|---|
| Grain | North Plains, Southeast |
| Ore | Ohio Valley, Mountain |
| Oil | Texas/Oklahoma, California/Nevada |
| Logs | Heartland, Northwest |
| None | Great Lakes, Gulf, Northeast, Southwest |

You **connect** a region when your **own** tracks link all 6 of its cities. The route may pass through other regions, and more than one player can connect the same region. The reward starts at once and lasts all game:

| Region | Reward |
|---|---|
| Has a specialty | Orders for its cargo pay you double, anywhere, wherever you loaded it |
| No specialty | Every city in it gives you 2 loads per turn. Its capital stays at 2 |

Double pay does not stack: connecting both ore regions still pays double. The 2-player board has no grain or ore region, so those never pay double there.

## Setup

1. Deal one order to every city in play.
2. Each player gets $2,000.
3. In turn order, each player picks a different capital as home and puts a train there. So no two players share a home region.
4. Players place 3 starter tracks each, one at a time in snake order (1-2-3-3-2-1-1-2-3). They are free, whatever their length. The first touches home; later ones connect to your network. Both ends must be in your home region. A starter pick is skipped if every track in reach is taken. A starter track may join two cities already in your network.

## Your turn

Do these in any order, and mix them freely during movement:

- **Move** each train up to its speed (starts at 5 spaces). Trains run on any built track. A train may stop partway along a track and carry on next turn in the same direction.
- **Load** what a city makes, with a train in that city and a free slot. Loading is free. A city gives you 1 load per turn and a capital gives 2, whichever of your trains does the loading. The limit is yours alone, so nobody can lock a rival out.
- **Deliver** to fill the order of the city your train is in. The whole order must come from that one train: no part deliveries. You are paid immediately and the city gets a new order, which you may fill straight away. Delivering is your choice, so you can hold cargo for a better order further on.
- **Throw away** a load, free, at any time on your turn.
- **Build 1 track** for $300 per space. It must touch your network or a city one of your trains is in. You can build in the middle of a move and use the track right away.
- **Upgrade** once per turn, with a train in any city.

A train with no moves left can still load, deliver or buy an upgrade.

**Tolls:** entering a rival's track costs $100 per track, whatever its length, paid to the owner. You cannot enter if you cannot pay.

**Blocking:** buying up the tracks around a city to keep rivals from connecting a region is allowed on purpose. They can still ride those tracks for the toll.

## Upgrades

| Upgrade | Cost | Applies to |
|---|---|---|
| Speed 5 to 7 | $3,000 | The train in the city |
| Speed 7 to 10 | $5,000 | The train in the city |
| Third cargo slot | $4,000 | The train in the city |
| Second construction crew (build 2 tracks per turn) | $3,000 | The player |
| Second train (max 2; starts at home, basic speed, 2 slots) | $5,000 | The player |

A speed upgrade or second crew takes effect next turn. A third slot or second train works right away. Most players should own most upgrades by the end; the choice is which to buy first. Why these prices: see "A fair first upgrade" in `BALANCE.md`.

## Ending: the Golden Spike

- A region is **settled** when its capital and at least 3 of its other cities are on the main connected rail network, no matter who owns the track.
- Before everything is linked, the main network is the piece with the most capitals, then the most cities.
- When every region in play is settled on **one connected network**, the Golden Spike is driven.
- Finish the current round, then play one more full round. Everyone gets the same number of turns.
- There is no round cap. Only the spike ends the game.
- There is no bonus for driving the spike, on purpose: it would pay people to rush.

## Scoring

- 1 point per $250 cash left (round down)
- 15 points per region connected.
- Tracks, upgrades, and cargo still on a train are worth nothing.
- Ties go to most regions connected, then most loads delivered, then a shared win.

## All tunable numbers

| Name | Value |
|---|---|
| Starting cash | 2000 |
| Track cost per space | 300 |
| Toll per track | 100 |
| Land grant per new city | 0 (off) |
| Train speeds | 5 / 7 / 10 |
| Speed upgrade costs | 3000 / 5000 |
| Cargo slots | 2, up to 3 |
| Third slot cost | 4000 |
| Most trains | 2 |
| Second train cost | 5000 |
| Builds per turn | 1 (2 with a crew) |
| Second crew cost | 3000 |
| Starter tracks | 3, free, inside the home region |
| Order pay for 1 / 2 / 3 loads | 400 / 1000 / 2000 |
| Extra pay for each round an order waits | 100 |
| Share of orders for 1 / 2 / 3 loads | 60% / 30% / 10% |
| Specialty pay | 2x |
| Loads per turn from a city / capital / city in a connected no-specialty region | 1 / 2 / 2 |
| Cities needed to settle a region | 4, including the capital |
| Cash per point | 250 |
| Points per connected region | 15 |

## Not decided yet

- **What is public.** Suggested: show cash and settled regions, and let players work out the rest.
- **Final city list.** Alex still wants to review the 72 cities and what each one makes.
- **The name of the game.**

## Ideas on hold

- Free move for a stuck train to a neighboring city without track. Left out for now: it let trains cross any distance and skip tolls. Without it, simulated games came out about the same and nobody got stranded.
- National contracts: one huge order everybody races for
- Bonus for your first delivery to each region

## Rejected, with reasons

- Tickets (carry one pickup to one fixed destination): fixed destinations left nothing to decide on the way
- Pay by distance: a city does not care where its cargo came from
- Land grants ($300 for bringing rail to a new city): they paid for most tracks, so it hardly mattered which one you built. The engine can still pay them if `landGrant` is set
- A round cap: Alex wants the network to end the game, not a clock
- Running out of track pieces as a limit or an ending: too Ticket to Ride
- A fixed number of rounds as the main ending: Alex prefers an event
- Points per delivery or per track: rewarded running in circles and building without thinking
- Scoring total money earned instead of cash left: made spending free, so everyone bought everything
- Ending when only the capitals are linked: one player could end a 2-player game around round 2

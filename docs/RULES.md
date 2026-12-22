# Rules (v1, balance-tested with bots, not yet played by people)

2 to 6 players. Each player runs a railroad: build track, carry tickets between cities, and finish with the best score.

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

## Tickets

- A ticket has an origin city, a destination city, and a payout.
- Every region has its own tickets, and all of them start in that region. For now each new ticket is made at random, so there is no fixed deck and tickets never run out. About 75% end in the same region and 25% end in another region in play, with no forced split: if a region only has small tickets, that is a reason to travel.
- Capitals come up more often. In the simulator a capital is 3 times as likely as any other city to be the origin, and 3 times as likely to be the destination of an out-of-region ticket.
- **6 tickets are face up per region.** Everyone sees all of them. A claimed ticket is replaced right away.
- Payout uses the shortest route on the board in play, no matter who owns what:
  - under 5 spaces: $100 per space
  - 5 spaces or more: $200 per space

## Setup

1. Deal 6 tickets face up in each region in play.
2. Each player gets $2,000.
3. In turn order, each player picks a different home city and puts a train there.
4. Players place 3 starter tracks each, one at a time in snake order (1-2-3-3-2-1-1-2-3). They are free, whatever their length. The first touches home; later ones connect to your network. Setup builds earn no land grants, but the cities they touch count as having rail. A starter pick is skipped if every track in reach is taken. A starter track may join two cities already in your network.

## Your turn

Do these in any order, and mix them freely during movement:

- **Move** each train up to its speed (starts at 5 spaces). Trains run on any built track. A train may stop partway along a track and carry on next turn in the same direction.
- **Claim** a ticket whose origin is the city your train is in. Each train holds up to 2.
- **Deliver** a ticket when the train carrying it reaches the destination. You are paid immediately.
- **Build 1 track** for $200 per space. It must touch your network or a city one of your trains is in. You can build in the middle of a move and use the track right away.
- **Upgrade** once per turn, with a train in any capital.

A train with no moves left can still claim a ticket or buy an upgrade.

**Tolls:** entering a rival's track costs $100 per track, whatever its length, paid to the owner. You cannot enter if you cannot pay.

**Land grants:** when your track brings rail to a city that has none, you get $300 from the bank. A track can earn this for both ends. You need the full price in cash to build. A land grant is paid after, so it cannot help pay for its own track.

**Blocking:** buying up the tracks around a city to keep rivals from connecting a region is allowed on purpose. They can still ride those tracks for the toll.

## Upgrades

| Upgrade | Cost | Applies to |
|---|---|---|
| Speed 5 to 7 | $1,000 | The train in the capital |
| Speed 7 to 10 | $2,000 | The train in the capital |
| Third ticket slot | $750 | The train in the capital |
| Second construction crew (build 2 tracks per turn) | $1,000 | The player |
| Second train (max 2; starts at home, basic speed, 2 slots) | $3,500 | The player |

A speed upgrade or second crew takes effect next turn. A third slot or second train works right away.

## Ending: the Golden Spike

- A region is **settled** when its capital and at least 3 of its other cities are on the main connected rail network, no matter who owns the track.
- Before everything is linked, the main network is the piece with the most capitals, then the most cities.
- When every region in play is settled on **one connected network**, the Golden Spike is driven.
- Finish the current round, then play one more full round. Everyone gets the same number of turns.
- If it never happens, the game ends after round 20.
- There is no bonus for driving the spike, on purpose: it would pay people to rush.

## Scoring

- 1 point per $250 cash left (round down)
- 5 points per region connected: your **own** tracks link all 6 of its cities. The route may pass through other regions. More than one player can score the same region.
- Tracks, upgrades, and undelivered tickets are worth nothing.
- Ties go to most regions connected, then most tickets delivered, then a shared win.

## All tunable numbers

| Name | Value |
|---|---|
| Starting cash | 2000 |
| Track cost per space | 200 |
| Short / long payout per space | 100 / 200 |
| Long ticket starts at | 5 spaces |
| Toll per track | 100 |
| Land grant per new city | 300 |
| Train speeds | 5 / 7 / 10 |
| Ticket slots | 2, up to 3 |
| Face-up tickets per region | 6 |
| Local share of tickets | 75% |
| Capital weight for tickets | 3 |
| Starter tracks | 3, free |
| Builds per turn | 1 (2 with a crew) |
| Most trains | 2 |
| Cities needed to settle a region | 4, including the capital |
| Cash per point | 250 |
| Points per connected region | 5 |
| Round cap | 20 |
| Upgrade costs | see above |

## Not decided yet

- **Ticket decks.** Random for now. Whether to use a fixed deck per region, and what is in it, comes later.
- **What is public.** Suggested: show cash and settled regions, and let players work out the rest.
- **Can you drop a ticket?** The simulator never does.
- **Final city list.** Alex still wants to review the 72 cities.
- **The name of the game.**

## Ideas on hold

- Free move for a stuck train to a neighboring city without track. Left out for now: it let trains cross any distance and skip tolls. Without it, simulated games came out about the same and nobody got stranded.
- National contracts: one huge job everybody races for
- Bonus for your first delivery to each region
- Unclaimed tickets slowly going up in value

## Rejected, with reasons

- Running out of track pieces as a limit or an ending: too Ticket to Ride
- A fixed number of rounds as the main ending: Alex prefers an event
- Points per ticket or per track: rewarded running in circles and building without thinking
- Scoring total money earned instead of cash left: made spending free, so everyone bought everything
- Ending when only the capitals are linked: one player could end a 2-player game around round 2

# Rules (v4: trucking)

2 to 6 players. Each player drives a truck around the real US highways, hauling jobs from city to city and buying highways so rivals pay to stop on them. When every highway is sold, someone makes a coast-to-coast cannonball run, and the richest player wins.

This replaces the train game. Its rules are in git history (`git show 38482ff:docs/RULES.md`).

All numbers are first guesses from bot games. Expect them to change once people play.

## The board

- The whole country, in every game, whatever the number of players: 108 cities, 63 junctions and 57 highways, in `data/highway-map.json`. `highway-map.png` shows it.
- A highway is a chain of cities and junctions with dots between them. **One dot is about 50 miles.** Moving to the next dot, junction or city is 1 dot.
- A junction is a place where highways meet with no city of its own. You can change roads there, but it never has a job.
- I-59 and US-95 are each in two pieces. Buying one gets you both pieces.
- Some stretches carry two highways, such as I-80 and I-90 west of Cleveland. They belong to both.
- Anyone can drive on any highway, always, for free.

## Setup

1. Every city gets a job.
2. Each player gets $50,000 and a day cab.
3. In turn order, each player picks a city to start in. Players may share one.

## Your turn is one day

1. **Drive** up to your truck's range, on any roads you like. You may turn around, and you may stop early.
2. **Pick up** the job in a city you are in, if you are not carrying one.
3. **Deliver** by reaching the job's destination. It happens by itself: you are paid at once and may buy one thing (see below). You can then pick up a new job and keep driving on the same day.
4. **Stop for the night** wherever you end the day, on any dot, junction or city. If the highway there is not yours, pay for the night.

## Jobs

- Every city has one job at a time, to a random other city. Everyone sees every job.
- The first truck there to pick it up gets it, and the city gets a new job right away.
- A truck carries one job, and keeps it until it is delivered.
- Longer jobs pay more per dot. Length is the shortest route between the two cities, whatever route you take.

| Dots | Pays per dot | Total by the end of the row |
|---|---|---|
| 1-10 | $1,000 | $10,000 |
| 11-20 | $1,100 | $21,000 |
| 21-30 | $1,200 | $33,000 |
| 31-40 | $1,300 | $46,000 |
| each 10 after | $100 more than the last | |

- Each job then pays up to 20% more or less than this, set when it appears. Round it to the nearest $100.

## Nights

- A night costs **$3,000**. It goes to whoever owns the highway you stopped on, or to the bank if nobody does.
- It is free on a highway you own.
- **Where highways meet or share a stretch,** it is free if any of them is yours. Otherwise you pick which one to pay.
- If you cannot afford it, you pay what you have. Nobody goes below $0.

## Buying

After each delivery you may buy **one** thing: a highway or an upgrade. You have until the end of that day. Two deliveries in a day give you two.

**Highways.** Any highway nobody owns, anywhere on the map. You own all of it. A highway has one owner, and it cannot be sold or traded.

**Price: $8,000, plus $1,200 for each other highway it meets.** Useful roads are the ones that cross many others, so length does not count.

| Highway | Meets | Price |
|---|---|---|
| US-1 (Miami to Key West) | 2 | $10,400 |
| US-2 | 4 | $12,800 |
| I-79 | 6 | $15,200 |
| I-44 | 8 | $17,600 |
| I-70 | 21 | $33,200 |
| I-80 | 26 | $39,200 |

**Upgrades.** Each can be bought once, in either order. They work from your next day.

| Upgrade | Cost | Range |
|---|---|---|
| None (day cab) | | 8 dots a day |
| Sleeper cab | $180,000 | +4 |
| Radar detector | $140,000 | +3 |

With both, a truck goes 15 dots a day.

## Ending: the cannonball run

- Once the last highway is sold, anyone may make the run: Los Angeles to New York, or New York to Los Angeles, by any route.
- A run starts when you are in one of the two cities with no job on board and say so. You cannot pick up a job during it. Nights cost the same as always.
- The first player to finish gets **$75,000**, about what a job of that length pays. That ends the game once everyone has had the same number of turns.

## Final score

- Your cash, plus **$20,000 for each highway you own**, whatever you paid for it.
- Upgrades and an undelivered job are worth nothing.
- The most money wins. Ties go to whoever owns more highways, then to whoever delivered more jobs, then it is a shared win.

## What players can see

- Everything is public: cash, highways, trucks and jobs. You need to know who is ahead to judge when to run.
- **The game never picks a route for you.** It shows distances, who owns what, and where each night would fall on the route you draw. Finding the clever route is the game.

## All tunable numbers

| Name | Value |
|---|---|
| Starting cash | 50000 |
| Range of a day cab | 8 |
| Sleeper cab: cost / range | 180000 / +4 |
| Radar detector: cost / range | 140000 / +3 |
| Night | 3000 |
| Highway price: base / per highway it meets | 8000 / 1200 |
| Purchases per delivery | 1 |
| Job pay per dot: first step / added each step / dots in a step | 1000 / 100 / 10 |
| Job pay varies by | 20% |
| Cannonball prize | 75000 |
| Final score per highway | 20000 |

## What the bot games showed

From 600 games with 4 of the game's own bots (`pnpm sim players=4 games=600 seed=11`). Trust this for broken math, not for fun.

- Every game ended by itself. The middle one took 67 days, and 80% took 64 to 70. The last highway sold on about day 62.
- The winner usually finished with about $509,000 (the middle 80%: $455,000 to $581,000), and last place with about $396,000.
- A player made about 23 deliveries, paid $72,000 to the bank for nights and $31,000 to rivals.
- **The $20,000 per highway mostly hands back what highways cost.** All 57 cost $1,012,800 and score $1,140,000. The winner averaged 15.1 highways and last place 13.3, so most of the gap between them came from jobs and nights.

| Bot | Wins (25% is fair) |
|---|---|
| Useful and cheap highways in turn, first upgrade after 3 | 35% |
| Truck upgrades first, then useful highways | 30% |
| Useful highways, first upgrade after 4 | 25% |
| Cheap highways, first upgrade after 5 | 10% |

| Players | Days | Winner |
|---|---|---|
| 2 | 93 | $945,000 |
| 3 | 76 | $670,000 |
| 4 | 67 | $509,000 |
| 6 | 56 | $425,000 |

**Why these prices**

- **$1,200 per crossing.** At $1,500, the bot that goes for useful highways won 15% of games. At $1,200 it wins its fair share.
- **The truck costs more than first planned** ($180,000 and $140,000, up from $120,000 and $96,000). At the old prices, buying the truck first won 55% of games, so the choice of what to buy first was no choice. Games take about 10 days longer for it.

**To watch**

- **Cheap highways alone win too little.** They are good beside useful ones, which is what the best bot does.
- **With 6 players the truck comes too late.** Money is split more ways, and the truck-first bot won almost never.
- **The late game may go quiet.** In an earlier test, a player who owned four of the best highways and planned every stop slept free on 78% to 91% of nights. If it gets dull, swap nights for gas: every dot costs the same, paid to whoever owns the road.
- **67 days could be long,** and 93 with 2 players more so. Nobody has timed a real game yet.

## Not decided yet

Claude filled these in so the rules are complete. Change any of them.

- Players pick their starting city.
- A job cannot be dropped.
- An upgrade uses up your one purchase after a delivery.
- The cannonball run needs an empty truck, and the round is finished after it.
- The tie-breakers.
- The name. "Interline" still fits: in trucking it means freight handed from one carrier to another.

## Ideas on hold

- Time limits: days = dots / 8, rounded up. They changed nothing for a day cab, since that is as fast as it can go.
- Rush jobs: rounded down instead, for better pay. A day cab could make few of them and a sleeper nearly all, so the sleeper would open up new jobs.
- A second truck, or a double trailer that carries two jobs
- A bigger tank or cheaper nights as an upgrade

## Rejected, with reasons

- Laying track, regions and cargo (the train game): trips were about 3 spaces long and 9 in 10 had only one sensible route, so there was nothing to navigate
- Scoring cash only: roads cost more than they earned, so a player who never bought one won every test game
- Scoring what you paid for your highways: too much to keep track of
- Pricing highways by length: a road like US-2 is long but hardly useful, and tiny roads became the best buy from the first day
- Buying only highways in the city you delivered to: over half the test games had not ended by day 150
- The same pay per dot for every job: driving empty to a better job was never worth it
- Pay that climbs by $5,000 every 10 dots: nobody took a job under 20 dots

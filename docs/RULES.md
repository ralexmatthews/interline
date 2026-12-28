# Rules

2 to 6 players. Each player drives a truck around the real US highways, hauling jobs from city to city and buying highways so rivals pay to stop on them. When every highway is sold, someone makes a coast-to-coast cannonball run, and the richest player wins.

All numbers are first guesses from bot games. Expect them to change once people play.

## The board

- The whole country, in every game, whatever the number of players: 108 cities, 63 junctions and 57 highways, in `data/highway-map.json`. `highway-map.png` shows it.
- A highway is a chain of cities and junctions with dots between them. **One dot is about 50 miles.** Moving to the next dot, junction or city is 1 dot.
- A junction is a place where highways meet with no city of its own. You can change roads there, but it never has a job.
- I-59 and US-95 are each in two pieces. Buying one gets you both pieces.
- Some stretches carry two highways, such as I-80 and I-90 west of Cleveland. They belong to both.
- Anyone can drive on any highway, always, for free.

## Setup

1. Each player gets $50,000 and a day cab.
2. Who goes first is random. Turns go around from there, in the same order all game.
3. In turn order, each player picks a city to start in. Players may share one.
4. Every city gets a job. Nobody sees any job before everyone has picked, so a good first job is luck, not a reason to pick a city.

## Your turn is one day

1. **Drive** up to your truck's range, on any roads you like. You may turn around, and you may stop early.
2. **Pick up** the job in a city you are in, if you are not carrying one.
3. **Deliver** by reaching the job's destination. It happens by itself: you are paid at once. You can then pick up a new job and keep driving on the same day.
4. **Buy** one thing where you are, if you like: a highway you are on, or in a city, an upgrade. That ends your driving for the day.
5. **Stop for the night** wherever you end the day, on any dot, junction or city. If the highway there is not yours, pay for the night.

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

- A night costs **$5,000**. It goes to whoever owns the highway you stopped on, or to the bank if nobody does.
- It is free on a highway you own, also one you bought that same day.
- **Where highways meet or share a stretch,** it is free if any of them is yours. Otherwise you pick which one to pay.
- If you cannot afford it, you pay what you have. Nobody goes below $0.

## Buying

Once you have delivered your first job, you may buy **one** thing a night, with or without a delivery that day. This keeps players from starting in a city just to buy its highway on day 1. Buying means stopping: you cannot drive on that day, though in a city you can still take its job.

**Highways.** One that nobody owns and that your truck is on. Where highways meet, you pick one. You own all of it, and sleep free on it that same night. A highway has one owner, and it cannot be sold or traded.

**Price: $3,000, plus $700 for each other highway it meets.** Useful roads are the ones that cross many others, so length does not count.

| Highway | Meets | Price |
|---|---|---|
| US-1 (Miami to Key West) | 2 | $4,400 |
| US-2 | 4 | $5,800 |
| I-79 | 6 | $7,200 |
| I-44 | 8 | $8,600 |
| I-70 | 21 | $17,700 |
| I-80 | 26 | $21,200 |

**Upgrades.** Sold in every city. Each can be bought once, in either order. You still pay for the night there. They work from your next day.

| Upgrade | Cost | Range |
|---|---|---|
| None (day cab) | | 8 dots a day |
| Sleeper cab | $100,000 | +4 |
| Radar detector | $80,000 | +3 |

With both, a truck goes 15 dots a day.

## Ending: the cannonball run

- Once the last highway is sold, anyone may make the run: Los Angeles to New York, or New York to Los Angeles, by any route.
- A run starts when you are in one of the two cities with no job on board and say so. You cannot pick up a job during it. Nights cost the same as always.
- The first player to finish gets **$75,000**, about what a job of that length pays. That ends the game once everyone has had the same number of turns.

## Final score

- Your cash, plus **$8,000 for each highway you own**, whatever you paid for it.
- Upgrades and an undelivered job are worth nothing.
- The most money wins. Ties go to whoever owns more highways, then to whoever delivered more jobs, then it is a shared win.

## What players can see

- Everything is public once the jobs are dealt: cash, highways, trucks and jobs. You need to know who is ahead to judge when to run.
- **The game never picks a route for you.** It shows distances, who owns what, and where each night would fall on the route you draw. Finding the clever route is the game.

## All tunable numbers

| Name | Value |
|---|---|
| Starting cash | 50000 |
| Range of a day cab | 8 |
| Sleeper cab: cost / range | 100000 / +4 |
| Radar detector: cost / range | 80000 / +3 |
| Night | 5000 |
| Highway price: base / per highway it meets | 3000 / 700 |
| Deliveries before you can buy | 1 |
| Job pay per dot: first step / added each step / dots in a step | 1000 / 100 / 10 |
| Job pay varies by | 20% |
| Cannonball prize | 75000 |
| Final score per highway | 8000 |

## What the bot games showed

From 500 games with 4 of the game's own bots (`pnpm sim players=4 games=500 seed=11`). Trust this for broken math, not for fun.

- Every game ended by itself. The middle one took 55 days, and 80% took 50 to 65. The last highway sold on about day 49.
- The winner usually finished with about $423,000 (the middle 80%: $339,000 to $572,000), and last place with about $287,000.
- A player made about 11 deliveries, paid $65,000 to the bank for nights and $29,000 to rivals.
- **Highways are a bit under a third of the winner's score,** as Alex wants: 15.3 of them, worth $122,000. All 57 cost $495,800 and score $456,000, so a highway has to earn its keep in nights.

| Bot | Wins (25% is fair) |
|---|---|
| Useful highways, first upgrade after 4 | 34% |
| Useful and cheap highways in turn, first upgrade after 3 | 30% |
| Truck upgrades first, then useful highways | 26% |
| Cheap highways, first upgrade after 5 | 10% |

| Players | Days | Winner |
|---|---|---|
| 2 | 82 | $767,000 |
| 3 | 64 | $522,000 |
| 4 | 55 | $423,000 |
| 6 | 44 | $312,000 |

**Other ways to play,** each tried in 144 games against the bots, before the first delivery was needed to buy and while the first jobs could still be seen:

| Way to play | Wins (25% is fair) |
|---|---|
| Never buys a highway | 4% |
| Stops at five highways | 24% |
| Truck first, then big roads, long jobs only | 21% |
| Truck first, any job | 26% |
| Long jobs, buying a bit of everything | 29% |

**Why these numbers**

- **Alex's goal:** highways should be a quarter to a third of the final score and useful while you play, but not the key to winning. Going without should hurt.
- **Nights cost $5,000** so that owning roads pays off along the way, not only at the end.
- **Highways score $8,000,** about what the average one costs.
- **Trucks at $110,000 and $90,000** played about the same.

**To watch**

- **Cheap highways alone win too little.**
- **2-player games are long,** at 82 days.
- **With 6 players, useful highways first wins too much:** 49%, where 25% is fair.
- **The late game may go quiet,** once a player owns enough good roads to sleep free most nights. If it gets dull, swap nights for gas: every dot costs the same, paid to whoever owns the road.

## Not decided yet

Claude filled these in so the rules are complete. Change any of them.

- Players pick their starting city.
- A job cannot be dropped.
- An upgrade uses up your one purchase for the night.
- The cannonball run needs an empty truck, and the round is finished after it.
- The tie-breakers.
- The name. "Interline" still fits: in trucking it means freight handed from one carrier to another.

## Ideas on hold

- Time limits: days = dots / 8, rounded up. They changed nothing for a day cab, since that is as fast as it can go.
- Rush jobs: rounded down instead, for better pay. A day cab could make few of them and a sleeper nearly all, so the sleeper would open up new jobs.
- A second truck, or a double trailer that carries two jobs
- A bigger tank or cheaper nights as an upgrade

## Rejected, with reasons

- Buying from day 1, and seeing the jobs before picking a city: players could start in a city just to buy its best highway
- One purchase after each delivery: a long job then earned the same one purchase as a short one, so hauling long loads and buying the big roads lost. Highways were also about 60% of the final score.
- $5,000 per highway at the end, with nothing else changed: a bot that never bought a road won 97% of games
- Scoring cash only: roads cost more than they earned, so a player who never bought one won every test game
- Scoring what you paid for your highways: too much to keep track of
- Pricing highways by length: a road like US-2 is long but hardly useful, and tiny roads became the best buy from the first day
- Buying only highways in the city you delivered to: over half the test games had not ended by day 150
- The same pay per dot for every job: driving empty to a better job was never worth it
- Pay that climbs by $5,000 every 10 dots: nobody took a job under 20 dots

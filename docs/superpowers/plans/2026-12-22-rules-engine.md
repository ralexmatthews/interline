# Rules Engine and Bots Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Full games of the rail game, bots against bots, played correctly from the command line with no screen.

**Architecture:** A pure rules engine (`src/engine/`) over plain JSON state, with one shared legality check behind both `applyAction` and `legalActions`. Bots (`src/bots/`) are a port of the C simulator's planner that returns one action at a time. A headless runner plays games and compares the results with the C simulator.

**Tech Stack:** TypeScript (strict), Node 24 running `.ts` directly, pnpm, Vitest, oxlint, Prettier

**Spec:** `docs/superpowers/specs/2026-12-22-rules-engine-design.md`, which defers to `docs/RULES.md` for every game rule

## Global Constraints

- `docs/RULES.md` is the source of truth. If this plan and the rules disagree, the rules win; record the conflict.
- `type`, never `interface`. Named exports. Relative imports include the `.ts` extension. Only erasable TypeScript (no enums, namespaces or parameter properties).
- `src/engine/` and `src/data/` never use `Date.now()`, `Math.random()`, timers, storage, Node APIs, or anything from `src/bots/`.
- `GameState` and `BotMemory` are plain JSON: no classes, `Map`, `Set`, functions or `undefined` values.
- `applyAction` never changes the state it is given and never throws on a bad action.
- Every tunable number is a field of `Rules`. No game number appears inline in engine code.
- Never retype map data. Load `data/rail-map.json`.
- Comments are rare and brief.
- Tests sit beside their source as `*.test.ts`. No test run may take over 60 seconds.
- `~/projects/boxcars` is a read-only reference for tooling and structure. Do not copy its game rules, names or numbers.
- Git: commit on the plan's branch only. Never push or add a remote. End each commit message with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.
- `pnpm check` (types, lint, format, tests) passes before every commit.

## Review Focus

1. A tap that arrives late (wrong player, ticket already claimed, track already built): a typed error, state unchanged. Task 4, Task 5.
2. A malformed action (unknown city, train index -1 or 99, track 9999, `"constructor"` as a city): a typed error, no crash. Task 7.
3. A broke player standing among rivals' tracks: they can always end their turn, and the game goes on. Task 4.
4. Starter money running out after two long tracks: that pick is skipped and setup still finishes. Task 3.
5. Two tickets for the same city on one train: both pay on arrival. Task 4.

## Files

| File | Responsibility |
|---|---|
| `src/data/railMap.ts` | Loads the map; the board in play per player count, with shortest distances |
| `src/engine/rules.ts` | `Rules` type and `DEFAULT_RULES` |
| `src/engine/rng.ts` | Seeded random numbers |
| `src/engine/types.ts` | State, action and error types |
| `src/engine/tickets.ts` | Drawing and pricing tickets |
| `src/engine/setup.ts` | `createGame`, starter order |
| `src/engine/network.ts` | Networks, rail in a city, settled and connected regions |
| `src/engine/check.ts` | Is this action allowed? |
| `src/engine/apply.ts` | `applyAction` and turn flow |
| `src/engine/legal.ts` | `legalActions` |
| `src/engine/scoring.ts` | Scores and winners |
| `src/engine/index.ts` | The public API; bots import only from here and `src/data/railMap.ts` |
| `src/engine/testUtils.ts` | Test helpers |
| `src/bots/styles.ts` | The six styles as data |
| `src/bots/routes.ts` | Cheapest routes for one player |
| `src/bots/planner.ts` | Which ticket or city a train goes for next |
| `src/bots/builds.ts` | Extra builds, including the goober's |
| `src/bots/opening.ts` | Home city and starter tracks |
| `src/bots/decide.ts` | One state in, one action out |
| `src/bots/play.ts` | Plays one full game |
| `src/bots/stats.ts`, `src/bots/simCli.ts` | Many games, summarized |

## Models

Tasks 1-7 and 10: a mid-tier model. Tasks 8 and 9 port dense C code and need the most capable model, as does the final review. Reviewers: mid-tier, except the most capable for Tasks 6, 8 and 9.

---

### Task 1: Project setup and the map

**Files:**
- Create: `package.json`, `tsconfig.json`, `vitest.config.ts`, `.oxlintrc.json`, `.prettierrc`, `.prettierignore`, `src/data/railMap.ts`
- Test: `src/data/railMap.test.ts`

**Interfaces:**
- Produces:

```ts
export type CityId = string;      // the city's name
export type RegionId = string;    // the region's name
export type TrackId = number;     // index into rail-map.json `tracks`
export type City = { id: CityId; region: RegionId; isCapital: boolean; x: number; y: number };
export type Track = { id: TrackId; from: CityId; to: CityId; spaces: number };
export type Board = {
  regions: RegionId[];                             // in rail-map.json `boards` order
  cities: ReadonlyMap<CityId, City>;
  citiesByRegion: ReadonlyMap<RegionId, CityId[]>; // capital first
  tracks: ReadonlyMap<TrackId, Track>;             // only tracks in play
  tracksAt: ReadonlyMap<CityId, TrackId[]>;
};
export function boardFor(players: number): Board;                   // cached; RangeError outside 2-6
export function distance(board: Board, a: CityId, b: CityId): number; // shortest, in spaces
export function otherEnd(track: Track, city: CityId): CityId;
export function trackBetween(board: Board, a: CityId, b: CityId): Track | undefined;
```

- [ ] **Step 1: Set up tooling.** Package `rail-game`, private, `"type": "module"`, `packageManager` `pnpm@12.25.1`, Node `>=24.2`. Dev dependencies at boxcars' versions: `typescript ~7.0.2`, `vitest ^5.1.2`, `oxlint ^1.94.0`, `prettier ^3.10.1`, `@types/node ^26.6.6`. Compiler options copied from boxcars' `tsconfig.server.json`, including `src` and `data`. The oxlint config is boxcars' minus the React plugin and rules, plus `typescript/consistent-type-definitions: ["error", "type"]`. Prettier uses defaults and ignores `pnpm-lock.yaml`, `data`, `docs`, `sim` and `*.md`. Scripts:

```json
"typecheck": "tsc --noEmit",
"lint": "oxlint",
"format": "prettier --write .",
"format:check": "prettier --check .",
"test": "vitest run",
"check": "pnpm typecheck && pnpm lint && pnpm format:check && pnpm test",
"sim": "node src/bots/simCli.ts"
```

- [ ] **Step 2: Write the failing map tests**

```ts
const full = boardFor(6);

it("loads the whole map", () => {
  expect(full.cities.size).toBe(72);
  expect(full.tracks.size).toBe(162);
  expect([...full.tracks.values()].reduce((n, t) => n + t.spaces, 0)).toBe(387);
});

it.each([[2, 24, 48], [3, 36, 79], [4, 48, 106], [5, 60, 135], [6, 72, 162]])(
  "%i players: %i cities, %i tracks, fully connected",
  (players, cities, tracks) => {
    const b = boardFor(players);
    expect(b.regions).toHaveLength(players * 2);
    expect(b.cities.size).toBe(cities);
    expect(b.tracks.size).toBe(tracks);
    for (const c of b.cities.keys()) expect(distance(b, "Kansas City", c)).toBeLessThan(100);
  },
);

it("finds shortest distances", () => {
  expect(distance(boardFor(2), "Kansas City", "Chicago")).toBe(5);
  expect(distance(boardFor(2), "San Antonio", "Green Bay")).toBe(13);
  expect(distance(full, "San Francisco", "Boston")).toBe(29);
});

it("rejects a bad player count", () => {
  expect(() => boardFor(1)).toThrow(RangeError);
  expect(() => boardFor(7)).toThrow(RangeError);
});
```

Also assert that each region has 6 cities with exactly one capital, listed first, and that no city pair appears twice.

- [ ] **Step 3: Run `pnpm test`.** Expected: FAIL, `railMap.ts` not found.
- [ ] **Step 4: Implement `src/data/railMap.ts`.** Import the JSON with `with { type: "json" }`. Compute all distances once per board with Floyd-Warshall.
- [ ] **Step 5: Run `pnpm check`.** Expected: all pass.
- [ ] **Step 6: Commit** `Set up the project and load the map`

---

### Task 2: Rules, state and tickets

**Files:**
- Create: `src/engine/rules.ts`, `src/engine/rng.ts`, `src/engine/types.ts`, `src/engine/tickets.ts`, `src/engine/setup.ts`, `src/engine/index.ts`
- Test: `src/engine/rng.test.ts`, `src/engine/tickets.test.ts`, `src/engine/setup.test.ts`

**Interfaces:**
- Consumes: Task 1's `Board`, `boardFor`, `distance`, id types
- Produces, in `rules.ts` (every value from the RULES.md table):

```ts
export type Rules = {
  startingCash: number; trackCostPerSpace: number;           // 2000, 200
  shortPayoutPerSpace: number; longPayoutPerSpace: number;   // 100, 200
  longTicketFrom: number; toll: number; landGrant: number;   // 5, 100, 300
  speeds: number[]; speedCosts: number[];                    // [5, 7, 10], [1000, 2000]
  startingSlots: number; maxSlots: number; slotCost: number; // 2, 3, 750
  maxTrains: number; secondTrainCost: number;                // 2, 3500
  buildsPerTurn: number; buildsWithCrew: number; crewCost: number; // 1, 2, 1000
  starterTracks: number;                                     // 3
  ticketsPerRegion: number; localShare: number; capitalWeight: number; // 6, 0.75, 3
  settledCities: number; roundCap: number;                   // 4, 20
  cashPerPoint: number; pointsPerRegion: number;             // 250, 5
};
export const DEFAULT_RULES: Rules;
```

- Produces, in `types.ts`:

```ts
export type PlayerId = string;  // "p0", "p1", ... in turn order
export type TicketId = number;  // unique within a game
export type Ticket = { id: TicketId; from: CityId; to: CityId; spaces: number; payout: number };
export type TrainPosition =
  | { at: "city"; city: CityId }
  | { at: "track"; track: TrackId; to: CityId; left: number }; // spaces still to go
export type Train = { position: TrainPosition; speed: number; slots: number; tickets: Ticket[]; movesLeft: number };
export type Ledger = { tickets: number; grants: number; tollsReceived: number; tollsPaid: number; track: number; upgrades: number };
export type Player = {
  id: PlayerId; name: string; bot: string | null; // bot style, null for a person
  home: CityId | null; cash: number; trains: Train[]; hasCrew: boolean;
  delivered: number; ledger: Ledger;
};
export type Phase =
  | { kind: "chooseHome" }
  | { kind: "starterTrack"; pick: number } // 0-based position in the snake order
  | { kind: "turn"; buildsLeft: number; upgraded: boolean }
  | { kind: "gameOver"; winners: PlayerId[] };
export type GameState = {
  version: 1; seed: number; rng: RngState; rules: Rules;
  players: Player[]; current: number; round: number; // round is 0 during setup
  phase: Phase;
  owners: Record<string, PlayerId>;    // key: String(trackId); unowned tracks are absent
  offers: Record<RegionId, Ticket[]>;
  nextTicketId: TicketId;
  spikeBy: PlayerId | null; finalRound: number | null;
};
export type Upgrade = "speed" | "slot" | "crew" | "train";
export type Action =
  | { type: "chooseHome"; player: PlayerId; city: CityId }
  | { type: "placeStarter"; player: PlayerId; track: TrackId }
  | { type: "move"; player: PlayerId; train: number; track: TrackId }
  | { type: "claim"; player: PlayerId; train: number; ticket: TicketId }
  | { type: "build"; player: PlayerId; track: TrackId }
  | { type: "upgrade"; player: PlayerId; train: number; upgrade: Upgrade }
  | { type: "endTurn"; player: PlayerId };
export type ErrorCode = "game-over" | "not-your-turn" | "wrong-phase" | "invalid-target" | "not-allowed" | "cannot-afford";
export type GameError = { code: ErrorCode; message: string }; // message is shown to players
export type ApplyResult = { state: GameState; error?: undefined } | { error: GameError; state?: undefined };
```

- Produces functions:

```ts
// rng.ts
export type RngState = number;
export function nextFloat(rng: RngState): [value: number, next: RngState]; // 0 <= value < 1
export function nextInt(rng: RngState, below: number): [value: number, next: RngState];
// tickets.ts
export function makeTicket(rules: Rules, board: Board, id: TicketId, from: CityId, to: CityId): Ticket;
export function drawTicket(rules: Rules, board: Board, region: RegionId, id: TicketId, rng: RngState): [Ticket, RngState];
// setup.ts
export type PlayerSetup = { name: string; bot: string | null };
export function createGame(options: { seed: number; players: PlayerSetup[]; rules?: Partial<Rules> }): GameState;
```

- [ ] **Step 1: Write failing tests**
  - `rng.test.ts`: the same seed gives the same 5 values; 10,000 values stay in `[0, 1)`; `nextInt(_, 6)` hits all of 0-5 within 200 draws.
  - `tickets.test.ts`:

```ts
const b = boardFor(2);
const pay = (from: string, to: string) => makeTicket(DEFAULT_RULES, b, 1, from, to).payout;

it("pays $100 a space under 5 spaces and $200 from 5", () => {
  expect(pay("Kansas City", "St. Louis")).toBe(200);
  expect(pay("Kansas City", "Dallas")).toBe(400);
  expect(pay("Kansas City", "Chicago")).toBe(1000);
  expect(pay("San Antonio", "Green Bay")).toBe(2600);
});
```

  Over 20,000 Heartland draws on the 4-player board: every ticket starts in Heartland and never ends where it starts; the local share is within 0.02 of 0.75; Kansas City is the origin within 0.02 of 3/8; New York is the destination within 0.06 of 3/8 of the tickets that go to the Northeast.
  - `setup.test.ts`: for 2 to 6 players, `createGame` starts in `chooseHome`, round 0, player 0; everyone has $2,000 and an empty `trains` list; every region in play has 6 offers with unique ids; `JSON.parse(JSON.stringify(state))` equals the state; `rules: { toll: 250 }` changes only the toll; 1 or 7 players throws `RangeError`.
- [ ] **Step 2: Run `pnpm test`.** Expected: FAIL, modules not found.
- [ ] **Step 3: Implement.** `rng.ts` is mulberry32. To draw a ticket: pick the origin in the region, with the capital weighted `capitalWeight` to 1; then with probability `localShare` pick one of the region's other 5 cities evenly; otherwise pick another region in play evenly, then a city in it with the capital weighted the same way. `index.ts` re-exports everything public.
- [ ] **Step 4: Run `pnpm check`.** Expected: all pass.
- [ ] **Step 5: Commit** `Add rule numbers, game state and tickets`

---

### Task 3: Homes and starter tracks

**Files:**
- Create: `src/engine/network.ts`, `src/engine/check.ts`, `src/engine/apply.ts`, `src/engine/legal.ts`, `src/engine/testUtils.ts`
- Modify: `src/engine/setup.ts`, `src/engine/index.ts`
- Test: `src/engine/opening.test.ts`

**Interfaces:**
- Consumes: Task 2's types and `createGame`
- Produces:

```ts
// network.ts
export function boardOf(state: GameState): Board;
export function ownerOf(state: GameState, track: TrackId): PlayerId | null;
export function tracksOf(state: GameState, player: PlayerId): TrackId[];
export function networkOf(state: GameState, player: PlayerId): Set<CityId>; // home plus both ends of every own track
export function hasRail(state: GameState, city: CityId): boolean;           // any track, any owner
// setup.ts
export function starterPlayer(pick: number, players: number): number; // snake order
// check.ts: null means allowed
export function checkAction(state: GameState, action: Action): GameError | null;
// apply.ts
export function applyAction(state: GameState, action: Action): ApplyResult;
// legal.ts
export function legalActions(state: GameState): Action[]; // for the current player; [] when the game is over
// testUtils.ts
export function newGame(players?: number, seed?: number, rules?: Partial<Rules>): GameState; // default 2, 1
export function must(state: GameState, action: Action): GameState; // throws on error
export function trackId(a: CityId, b: CityId): TrackId;            // throws if there is none
export function inTurn(
  homes: CityId[],
  options?: { own?: [CityId, CityId][][]; cash?: number[]; round?: number; rules?: Partial<Rules> },
): GameState; // skips setup: one basic train at each home, player 0's turn, round 1; own[i] is player i's track
export function withOffer(state: GameState, from: CityId, to: CityId): { state: GameState; ticket: Ticket }; // replaces the region's first offer
```

- [ ] **Step 1: Write failing tests**
  - Homes are chosen in turn order. A taken city gives `invalid-target`; the wrong player gives `not-your-turn`; `endTurn` in this phase gives `wrong-phase`. Choosing a home puts a train there: speed 5, 2 slots, no tickets.
  - Starter order:

```ts
it("goes in snake order", () => {
  expect(Array.from({ length: 9 }, (_, i) => starterPlayer(i, 3))).toEqual([0, 1, 2, 2, 1, 0, 0, 1, 2]);
});
```

  - From home Kansas City, Kansas City-Omaha is legal and leaves $1,600. Dallas-Houston gives `not-allowed`. A track someone owns gives `invalid-target`. No land grant is paid.
  - After 3 picks each, the phase is `{ kind: "turn", buildsLeft: 1, upgraded: false }`, round 1, player 0, and every train has 5 moves.
  - Money runs out (Review Focus 4): in a 6-player game, player 0 has home New Orleans, builds New Orleans-Miami ($1,400), then Miami-Jacksonville ($600). Their third pick is skipped and setup still reaches round 1.
  - Every action in `legalActions` succeeds in both setup phases, and the input state is unchanged (compare a deep copy).
- [ ] **Step 2: Run `pnpm test`.** Expected: FAIL.
- [ ] **Step 3: Implement.** `applyAction` calls `checkAction`, then changes a `structuredClone`. `legalActions` builds every candidate and keeps those `checkAction` allows. A starter track must touch the player's network; a loop inside it is allowed. A pick is skipped when no starter track is legal for that player.
- [ ] **Step 4: Run `pnpm check`.** Expected: all pass.
- [ ] **Step 5: Commit** `Add home cities and starter tracks`

---

### Task 4: Moving, tolls and tickets

**Files:**
- Modify: `src/engine/check.ts`, `src/engine/apply.ts`, `src/engine/legal.ts`
- Test: `src/engine/moving.test.ts`

**Interfaces:**
- Consumes: Task 3's functions and test helpers
- Produces: the `move`, `claim` and `endTurn` actions. `endTurn` passes to the next player and raises `round` after the last one. A turn starts by setting `phase` to a fresh turn and each of that player's trains' `movesLeft` to its `speed`.

- [ ] **Step 1: Write failing tests.** All use 2 players, player 1 at home in Dallas unless stated.
  - **Distance:** player 0 at Kansas City owns Kansas City-St. Louis (2), St. Louis-Memphis (2) and Memphis-Jackson (2). The first two moves leave 1 move. The third puts the train at `{ at: "track", to: "Jackson", left: 1 }` with 0 moves. Next turn, `move` on that same track arrives with 4 moves left.
  - A train partway along a track cannot take any other track (`not-allowed`), claim or upgrade.
  - An unbuilt track gives `not-allowed`; a track not touching the train's city gives `invalid-target`; 0 moves left gives `not-allowed`.
  - **Tolls:** player 1 owns Kansas City-St. Louis. Moving costs player 0 $100 and pays player 1 $100, with both ledgers updated. With $99 it gives `cannot-afford`. With $100 it works. With 3 players, crossing a rival's New Orleans-Miami (7 spaces) over two turns costs $100 once.
  - **Claiming:** a ticket starting in the train's city moves to the train, and that region has 6 offers again with a new id in the same slot. A ticket from another city gives `not-allowed`. A third ticket gives `not-allowed`. Claiming with 0 moves left works. Claiming an id that is no longer on offer gives `invalid-target` with the state unchanged (Review Focus 1).
  - **Delivery:** arriving pays at once and raises `delivered`. Two tickets for the same city both pay on arrival (Review Focus 5). A ticket on one train is not delivered by the other. A toll is paid before the delivery: with $50 and a paying ticket at the far end of a rival's track, the move still gives `cannot-afford`.
  - **Broke (Review Focus 3):** player 0 has $0 at St. Louis with no track of their own there and only player 1's around. `legalActions` contains `endTurn` and no `move`, and `endTurn` succeeds.
  - **Turns:** after both players end their turns, it is round 2 and player 0's turn. Acting out of turn gives `not-your-turn`.
- [ ] **Step 2: Run `pnpm test`.** Expected: FAIL.
- [ ] **Step 3: Implement.** A `move` spends `min(movesLeft, spaces left)`. Continuing along a track never charges a second toll.
- [ ] **Step 4: Run `pnpm check`.** Expected: all pass.
- [ ] **Step 5: Commit** `Add movement, tolls and ticket delivery`

---

### Task 5: Building, land grants and upgrades

**Files:**
- Modify: `src/engine/check.ts`, `src/engine/apply.ts`, `src/engine/legal.ts`
- Test: `src/engine/building.test.ts`

**Interfaces:**
- Consumes: Tasks 3-4
- Produces: the `build` and `upgrade` actions, completing the `Action` union

- [ ] **Step 1: Write failing tests**
  - **Cost and grants:** player 0 at home in Kansas City with no track and $2,000 builds Kansas City-Omaha: $400 cost, two $300 grants, ends with $2,200. Extending from St. Louis to Memphis when St. Louis already has rail pays one grant. A city that already has a rival's rail pays none.
  - With $399, that first build gives `cannot-afford`, even though the grants would cover it.
  - **Where:** a track touching the network is allowed. A track touching only a city where the player's train stands is allowed. Anything else gives `not-allowed`. An owned track gives `invalid-target` and the owner never changes (Review Focus 1). A track outside the board in play gives `invalid-target`.
  - A second build in one turn gives `not-allowed`. A track built mid-move can be used right away.
  - **Upgrades:** each needs the named train to be in any capital (`not-allowed` otherwise), and only one is allowed per turn.

| Upgrade | Cost | Effect | Limit |
|---|---|---|---|
| `speed` | $1,000, then $2,000 | speed 7, then 10; `movesLeft` unchanged this turn | `not-allowed` at 10 |
| `slot` | $750 | 3 slots right away | `not-allowed` at 3 |
| `crew` | $1,000 | `buildsLeft` unchanged this turn, 2 from the next turn | `not-allowed` if owned |
| `train` | $3,500 | a second train at home with speed 5, 2 slots and 5 moves right away | `not-allowed` at 2 trains |

  - One dollar short of each price gives `cannot-afford`. Each price lands in `ledger.upgrades`.
- [ ] **Step 2: Run `pnpm test`.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run `pnpm check`.** Expected: all pass.
- [ ] **Step 5: Commit** `Add building, land grants and upgrades`

---

### Task 6: The Golden Spike and scoring

**Files:**
- Create: `src/engine/scoring.ts`
- Modify: `src/engine/network.ts`, `src/engine/apply.ts`, `src/engine/index.ts`
- Test: `src/engine/ending.test.ts`

**Interfaces:**
- Consumes: Tasks 3-5
- Produces:

```ts
// network.ts
export function allSettled(state: GameState, extraTrack?: TrackId): boolean; // as if extraTrack were also built
export function connectedRegions(state: GameState, player: PlayerId): RegionId[];
// scoring.ts
export function scoreOf(state: GameState, player: PlayerId): number;
export function winnersOf(state: GameState): PlayerId[]; // more than one only on a full tie
```

- [ ] **Step 1: Write failing tests.** `SPIKE` settles the 2-player board with 16 cities:

```ts
const SPIKE: [CityId, CityId][] = [
  ["Kansas City", "St. Louis"], ["Kansas City", "Omaha"], ["Kansas City", "Des Moines"],
  ["Des Moines", "Chicago"], ["Chicago", "Milwaukee"], ["Chicago", "Grand Rapids"], ["Chicago", "Indianapolis"],
  ["Kansas City", "Tulsa"], ["Oklahoma City", "Tulsa"], ["Dallas", "Oklahoma City"], ["Dallas", "Houston"],
  ["Houston", "New Orleans"], ["New Orleans", "Mobile"], ["New Orleans", "Jackson"], ["Memphis", "Jackson"],
];
```

  - With all 15 tracks split between two players, `allSettled` is true. Without Memphis-Jackson it is false, and true again with that track as `extraTrack`.
  - Swap Des Moines-Chicago for Green Bay-Milwaukee: every region has enough linked cities but the network is in two pieces, so it is false.
  - Replace Chicago-Indianapolis and Chicago-Grand Rapids with nothing: Great Lakes has only 2 cities, so it is false.
  - **Ending:** in round 7, player 1 (last in order) builds the final track: `spikeBy` is `"p1"`, `finalRound` is 8, and the game ends after player 1's round 8 turn. When player 0 builds it in round 7, the end is the same. Both players take the same number of turns each time. A later build changes neither field.
  - With no spike, the game ends after round 20. A spike in round 20 ends it after round 21.
  - After the end, every action gives `game-over` and `legalActions` is `[]`.
  - **Scoring:** New Orleans-Mobile, New Orleans-Jackson, Memphis-Jackson, Memphis-Little Rock and Birmingham-Jackson connect the Gulf. With $2,499, the score is 9 + 5 = 14. Replacing Memphis-Little Rock with Springfield-Little Rock and Springfield-Memphis still connects it. If a rival owns one of those tracks, it does not.
  - Two players can both score the same region.
  - **Ties:** equal scores go to more connected regions, then more deliveries, then both players win.
- [ ] **Step 2: Run `pnpm test`.** Expected: FAIL.
- [ ] **Step 3: Implement.** A region is settled when its capital and at least `settledCities - 1` others are on the one network that contains every capital. Check for the spike after each `build` only, and never during setup.
- [ ] **Step 4: Run `pnpm check`.** Expected: all pass.
- [ ] **Step 5: Commit** `Add the Golden Spike, scoring and winners`

---

### Task 7: Random-play safety net

**Files:**
- Test: `src/engine/fuzz.test.ts`, `src/engine/purity.test.ts`
- Modify: any engine file where these tests expose a bug

**Interfaces:**
- Consumes: the full engine API
- Produces: `export function expectSound(state: GameState): void` in `src/engine/testUtils.ts`, reused by Task 10

- [ ] **Step 1: Write `expectSound`.** It asserts, for every player, that `cash === startingCash + tickets + grants + tollsReceived - tollsPaid - track - upgrades` and `cash >= 0`; that tolls paid and received match across all players; that every owner is a real player and every owned track is in play; that no train exceeds its slots; and that each region has `ticketsPerRegion` offers.
- [ ] **Step 2: Write the random games.** A seeded picker plays 5 full games per player count (2-6), choosing evenly among action types and then among that type's legal actions. After every action: `expectSound` passes. At every 25th action: each legal action applies without an error, and the input state is unchanged. At the end: the round is at most 21, and all players ended the same number of turns.
- [ ] **Step 3: Write replay and save tests.** Replaying a recorded action list from the same seed gives an identical final state. Putting the state through `JSON.parse(JSON.stringify(...))` after every action gives that same final state.
- [ ] **Step 4: Write malformed-action tests (Review Focus 2).** In each phase, try an unknown player, city `"Atlantis"`, city `"constructor"`, track `9999`, `-1` and `NaN`, train `-1`, `99` and `0.5`, an unknown ticket, an unknown upgrade and an unknown action type. Each returns an error with a code, never throws, and leaves the state unchanged.
- [ ] **Step 5: Write `purity.test.ts`.** It reads every non-test file in `src/engine` and `src/data` except `testUtils.ts`, and fails on `Math.random`, `Date`, `setTimeout`, `localStorage`, `node:` or an import from `bots`.
- [ ] **Step 6: Run `pnpm test`.** Fix any engine bug the tests expose, adding a small direct test for it to that rule's test file.
- [ ] **Step 7: Run `pnpm check`.** Expected: all pass, in under 60 seconds.
- [ ] **Step 8: Commit** `Test the engine with random full games`

---

### Task 8: Bot route and ticket planning

**Files:**
- Create: `src/bots/styles.ts`, `src/bots/routes.ts`, `src/bots/planner.ts`
- Test: `src/bots/routes.test.ts`, `src/bots/planner.test.ts`

**Interfaces:**
- Consumes: the engine's public API; `inTurn` and `withOffer` from `testUtils.ts`; `sim/README.md` (read it before `sim/rail-sim.c`)
- Produces:

```ts
// styles.ts
export type BotStyle = "balanced" | "compact" | "sprawler" | "longHauler" | "localLooper" | "goober";
export type StyleTraits = {
  trackValue: number;       // C asset()
  regionValue: number;      // C rw
  grantReserve: number;     // cash kept back when building for grants
  longTicketValue: number; shortTicketValue: number; // C mult
  upgrades: Partial<Record<"crew" | "train" | "speed7" | "slot" | "speed10", number>>; // buy with at least this many turns left
};
export const STYLES: Record<BotStyle, StyleTraits>;
// routes.ts
export type RouteMode = "normal" | "noBuild" | "desperate";
export type Route = { time: number; value: number; cash: number; firstTrack: TrackId | null };
export function turnsLeft(state: GameState): number;
export function routesFrom(state: GameState, player: PlayerId, from: CityId, style: BotStyle, mode: RouteMode): Map<CityId, Route>; // unreachable cities are absent
// planner.ts
export type Plan = { target: CityId; pickup: TicketId | null; route: Route };
export function planTrain(state: GameState, train: number, style: BotStyle, lastTarget: CityId | null): Plan | null; // train is in a city
```

- [ ] **Step 1: Fill in `styles.ts`** from the C tables. Upgrades left blank are never bought.

| Style | trackValue | regionValue | grantReserve | long / short | upgrades |
|---|---|---|---|---|---|
| balanced | 0.55 | 1 | 300 | 1 / 1 | train 7, speed7 5, slot 6, speed10 6 |
| compact | 0.35 | 1 | 500 | 1 / 1 | speed7 5, slot 6 |
| sprawler | 0.75 | 1.25 | 300 | 1 / 1 | crew 8, train 6, speed7 6 |
| longHauler | 0.6 | 0.9 | 300 | 1.15 / 0.5 | speed7 4, speed10 5 |
| localLooper | 0.4 | 1.1 | 500 | 0.35 / 1.2 | slot 5 |
| goober | 0.5 | 0 | 300 | 1 / 1 | crew 0 |

- [ ] **Step 2: Write failing route tests**
  - Own track costs no cash and takes its number of spaces. A rival's track adds the $100 toll to `cash`.
  - With an own route and an equally long unbuilt route, `firstTrack` is the own track.
  - `noBuild` never crosses an unbuilt track. A track costing over `cash + 300` is never used.
  - `turnsLeft` in round 1 of a 4-player game is 15, in round 15 it is 3, in round 20 it is 1, and in the final round it is 1.
- [ ] **Step 3: Implement `routes.ts`** from C `remain`, `expEnd`, `prep` and `dij`.
- [ ] **Step 4: Write failing planner tests.** Clear `offers` down to the named tickets first; the planner must cope with fewer than 6.
  - Holding one ticket reachable on own track, it plans to that ticket's destination with `pickup: null`.
  - At Kansas City holding nothing, with own track to Chicago and a Kansas City-Chicago ticket on offer, it plans `{ target: "Kansas City", pickup: <that id> }`.
  - Holding Kansas City-Chicago with own track through St. Louis, and a St. Louis-Chicago ticket on offer, it targets St. Louis to pick it up on the way.
  - Full slots: `pickup` is null.
  - No tickets held and none on offer: returns null.
  - In the last round, it ignores a ticket it cannot deliver in time.
- [ ] **Step 5: Implement `planner.ts`** from C `dfs` and `plan`, trying modes in the order `normal`, `noBuild`, `desperate` as `turn` does. Work out routes from each city at most once per call.
- [ ] **Step 6: Run `pnpm check`.** Expected: all pass.
- [ ] **Step 7: Commit** `Add bot route and ticket planning`

---

### Task 9: Bots that play whole turns

**Files:**
- Create: `src/bots/builds.ts`, `src/bots/opening.ts`, `src/bots/decide.ts`
- Test: `src/bots/decide.test.ts`

**Interfaces:**
- Consumes: Task 8; `allSettled`, `connectedRegions`, `scoreOf`, `applyAction`, `legalActions`; `sim/README.md` (read it before `sim/rail-sim.c`)
- Produces:

```ts
// decide.ts
export type BotMemory = { rng: RngState; targets: (CityId | null)[] };
export function newMemory(seed: number): BotMemory;
export function decide(state: GameState, memory: BotMemory): { action: Action; memory: BotMemory }; // for the current player; style from player.bot, "balanced" if null or unknown
// builds.ts
export function givesAwayTheWin(state: GameState, player: PlayerId, track: TrackId): boolean;
export function extraBuild(state: GameState, player: PlayerId, style: BotStyle, targets: (CityId | null)[]): TrackId | null;
export function gooberBuild(state: GameState, player: PlayerId): { track: TrackId | null; goTo: CityId | null };
// opening.ts
export function pickHome(state: GameState, style: BotStyle, rng: RngState): [CityId, RngState];
export function pickStarter(state: GameState, rng: RngState): [TrackId, RngState];
```

`decide` is called again after each action, so it returns the first of these that applies:

1. Goober, before the spike: `gooberBuild` if a build is left and affordable.
2. For each train in order: continue along its track if it has moves; buy the style's next upgrade if in a capital (order: crew, train, speed7, slot, speed10; keep $300 back); claim the planned ticket if already in its city; build the plan's first track if it is unbuilt and a build is left; otherwise move along it. When `gooberBuild` gives a `goTo` city, a goober with over $800 heads there instead of following its plan.
3. `extraBuild`, if a build is left.
4. `endTurn`.

- [ ] **Step 1: Write failing tests**
  - For each style and player count from 2 to 6, one full game where every action returned by `decide` is in `legalActions(state)`. The game ends by round 21.
  - The same state and memory give the same action. Memory survives a JSON round trip. Fresh memory mid-game still gives a legal action.
  - `givesAwayTheWin` is true for the track that would drive the spike while the player is behind, and false when they are strictly ahead, after the spike, or in round 20. A balanced bot who is behind never builds that track.
  - A bot one track short of connecting a region, with cash to spare, builds it.
  - In a capital with $1,300 in round 2, a compact bot buys speed. With $1,299 it does not.
  - A goober offered a track that would drive the spike builds it even when behind.
- [ ] **Step 2: Run `pnpm test`.** Expected: FAIL.
- [ ] **Step 3: Implement.** Sources in C: `turn` for the order; `upgrade` for purchases; `doBuild`'s `refuse` line for `givesAwayTheWin`; the `leftover builds` loop with `finishCost` for `extraBuild`, in its order (along the planned route, finish a region, earn a grant, end the game while ahead); `goobEdge` for `gooberBuild`; the start of `game` for `opening.ts`.
- [ ] **Step 4: Run `pnpm check`.** Expected: all pass, in under 60 seconds.
- [ ] **Step 5: Commit** `Add bots that play full games`

---

### Task 10: Headless games and the comparison with C

**Files:**
- Create: `src/bots/play.ts`, `src/bots/stats.ts`, `src/bots/simCli.ts`
- Modify: `docs/BALANCE.md` (the "Running the simulator" section), `CLAUDE.md` (a short "Commands" section)
- Test: `src/bots/play.test.ts`

**Interfaces:**
- Consumes: `decide`, `newMemory`, `expectSound`, the engine API
- Produces:

```ts
// play.ts
export type GameRecord = { final: GameState; actions: Action[]; turns: number[] }; // turns ended, per player
export function playGame(options: { seed: number; styles: BotStyle[]; rules?: Partial<Rules>; onState?: (s: GameState) => void }): GameRecord;
// stats.ts
export type Summary = {
  games: number; rounds: { p10: number; p50: number; p90: number }; hitCap: number; // share with no spike
  score: number; tickets: number; tracks: number; regions: number;                  // per player
  styles: Partial<Record<BotStyle, { winVsFair: number; score: number }>>;
};
export function summarize(records: GameRecord[]): Summary;
```

- [ ] **Step 1: Write failing tests.** Two mixed-style games per player count: `expectSound` after every action, all `turns` equal, round at most 21, and the recorded actions replay to the same final state. `summarize` on three hand-made final states gives hand-checked numbers.
- [ ] **Step 2: Implement `play.ts` and `stats.ts`.** An illegal bot action throws with the seed, style and action. `winVsFair` shares a win evenly among players tied on score alone, ignoring the tie-breakers, because the C simulator does.
- [ ] **Step 3: Implement `simCli.ts`.** Usage: `pnpm sim players=4 games=200 seed=1 mode=mix`, where `mix` gives each seat a random non-goober style and `goober` puts one goober in a random seat. Any `Rules` number can be overridden by name (`landGrant=400`). An unknown name prints the valid ones and exits with code 1. It prints the summary and the time taken.
- [ ] **Step 4: Compare with C.** Run the 2-player (600 games), 4-player (400) and 6-player (100) mixes and both goober runs at the same time, each in the background. Expected, from C with the free move turned off:

| | 2 players | 4 players | 6 players |
|---|---|---|---|
| Rounds p10 / p50 / p90 | 8 / 10 / 16 | 10 / 13 / 21 | 12 / 16 / 21 |
| Score | 32.0 | 48.0 | 62.2 |
| Tickets | 14.7 | 18.4 | 18.6 |
| Tracks | 12.0 | 13.8 | 14.4 |
| Regions | 1.47 | 1.65 | 1.71 |
| Balanced | 0.96 | 1.06 | 1.6 |
| Compact | 1.26 | 1.38 | 1.2 |
| Sprawler | 1.09 | 1.10 | 1.0 |
| Long hauler | 0.80 | 0.96 | 1.0 |
| Local looper | 0.90 | 0.51 | 0.23 |
| Goober wins | 8% | under 1% | |

  Passing for 2 and 4 players: median round within 1; score, tickets and tracks within 8%; regions within 0.15; each style within 0.25; goober wins under 13% and under 4%. The 6-player run is too small to judge styles; check only its median round, score, tickets and tracks, within 12%.

  If a number misses, find the cause with the C trace (`trace=1`) before changing anything. A wrong port gets fixed. A real rule difference gets reported with its reason. Never widen the ranges to pass.
- [ ] **Step 5: Update the docs.** In `BALANCE.md`, add `pnpm sim` with its measured results and say balancing now happens there. In `CLAUDE.md`, list `pnpm check`, `pnpm test` and `pnpm sim`.
- [ ] **Step 6: Run `pnpm check`.** Expected: all pass, in under 60 seconds.
- [ ] **Step 7: Commit** `Add headless games and match the C simulator`

---

## Done When

- `pnpm check` passes. Expected: no type, lint, format or test failures.
- `pnpm sim players=4 games=20 seed=7` prints a summary. Expected: exit code 0, p90 round at most 21.
- The Task 10 comparison is within range, or each miss has a known reason.

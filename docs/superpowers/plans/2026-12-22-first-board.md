# First Playable Board Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Two people, or people and bots, play a full game on one screen, and a reload loses nothing.

**Architecture:** Two new pure engine files plan full routes and describe what an action changed. A Zustand store is the only caller of `applyAction` and `decide`, and saves after every action. React panels and a React Three Fiber board draw the store and send actions.

**Tech Stack:** Vite, React 19, TypeScript, three.js, React Three Fiber, drei, Zustand, Vitest, pnpm

**Spec:** `docs/superpowers/specs/2026-12-22-first-board-design.md`; game rules in `docs/RULES.md`

## Global Constraints

- `type`, never `interface`. Named exports. Relative imports include the extension. Brief, rare comments.
- `src/engine/` and `src/data/` stay pure (`purity.test.ts` enforces it).
- The UI never works out a rule. Prices, permission and scores come from the engine; disabled buttons show `checkAction(...).message`.
- State in the store is plain JSON, never a Proxy.
- Selecting never spends. Strong color always means a player.
- `pnpm sim players=4 games=40 seed=1` prints the same numbers before and after.
- Work on branch `board`, cut from `main`. Never push. `pnpm check` passes before every commit.

## Review Focus

1. Double-clicking End turn on a shared screen: only one turn ends. Task 7.
2. A selected ticket that a rival claims: the selection clears. Task 5.
3. The browser refuses to store the save: the game goes on with a warning. Tasks 4 and 5.
4. Reloading halfway through a bot's turn or a Go: the game continues from the last action. Task 5.
5. A route that goes out to a dead-end pickup and back over track it builds: that track is paid for once. Task 2.

## Files

| File | Responsibility |
|---|---|
| `src/engine/route.ts` | Fastest and cheapest full routes for a train |
| `src/engine/changes.ts` | What one action changed |
| `src/data/railMap.ts` | Adds `mapFingerprint()` |
| `src/bots/decide.ts` | Adds `newMemories()` |
| `src/app/save.ts` | Save format, `loadGame`, `writeGame` |
| `src/app/store.ts` | Game, selection, Go, bot steps |
| `src/app/useAutoplay.ts` | Timers for bot steps and Go |
| `src/board/geometry.ts` | Pure: tap picking, label placement, region patches, train positions |
| `src/board/*.tsx` | Canvas, camera, regions, tracks, cities, trains, route highlight |
| `src/ui/*.tsx`, `src/ui/describe.ts` | Menu, top bar, panels, log, final score; log wording |

---

### Task 1: Tooling and an empty page

**Files:** Create `index.html`, `src/main.tsx`, `src/ui/App.tsx`, `src/ui/app.css`, `vite.config.ts`, `tsconfig.app.json`, `tsconfig.node.json`, `.claude/launch.json`. Modify `package.json`, `tsconfig.json`, `.oxlintrc.json`. Delete `vitest.config.ts`.

- [ ] Record the output of `pnpm sim players=4 games=40 seed=1` for Task 4.
- [ ] Install the packages at the versions boxcars uses.
- [ ] `tsconfig.json` only references the other two. The node config keeps today's settings and covers `src/engine`, `src/bots`, `src/data` and `vite.config.ts`. The app config adds the DOM and JSX and covers `src/app`, `src/board`, `src/ui` and `src/main.tsx`. `typecheck` becomes `tsc -b`; add `dev`, `build` and `preview`.
- [ ] `pnpm check` and `pnpm build` pass, and the page opens. Commit.

### Task 2: Routes

**Files:** Create `src/engine/route.ts`, `src/engine/route.test.ts`. Export from `src/engine/index.ts`.

**Produces:**

```ts
export type RouteStep = { track: TrackId; from: CityId; to: CityId; owner: PlayerId | null };
export type TripRoute = {
  steps: RouteStep[];      // whole tracks still to enter
  spaces: number;          // includes finishing the current track
  turns: number;           // 1 = arrives this turn
  tolls: Record<PlayerId, number>;
  trackCost: number;
  grants: number;          // not taken off the cost
  short: number;           // cash missing for tolls and track
  tooLate: boolean;        // arrives after the last round
};
/** For the current player's train, through `stops` in order. Null outside a turn. */
export function planRoutes(state: GameState, train: number, stops: CityId[]):
  { fastest: TripRoute; cheapest: TripRoute } | null;
```

Approach: one search over (stops made, city), keeping every label not beaten on time, next free build and money. Time is counted in spaces of movement, including movement lost to waiting. A track can be built ahead of the train when one of its ends is already in the player's network, as the rules allow. A track the route has already built is free to ride again.

- [ ] Write failing tests: own track costs nothing; each entry to a rival's track costs one toll whatever its length; a faster toll route and a slower own route come back as fastest and cheapest; two unbuilt tracks take two turns, or one with a crew; building ahead saves a turn; a train partway along a track finishes it first; a pickup is visited before the destination; an out-and-back over a new track pays once; land grants count each new city once; `short`; `tooLate`; null during setup.
- [ ] Add a property test: on random mid-game states, following `fastest` through `applyAction` with unlimited cash arrives in exactly `turns` turns and pays exactly `tolls` and `trackCost`.
- [ ] Implement, pass, commit.

### Task 3: What changed

**Files:** Create `src/engine/changes.ts`, `src/engine/changes.test.ts`. Export from `src/engine/index.ts`.

**Produces:** `changesBetween(before: GameState, after: GameState): GameChange[]` for two states one action apart, with `GameChange` a union on `kind`: `home`, `starter`, `starterSkipped`, `toll`, `delivered`, `claimed`, `built` (with `cost` and `grant`), `upgraded` (with `upgrade` and `cost`), `spike` (with `finalRound`), `turn` (with `round`), `gameOver` (with `winners`).

- [ ] Write a failing test for each kind, two deliveries on one arrival, and skipped picks when money runs out.
- [ ] Add a property test over full bot games: the changes add up to every player's ledger.
- [ ] Implement, pass, commit.

### Task 4: Bot memory and saving

**Files:** Modify `src/bots/decide.ts`, `src/bots/play.ts`, `src/data/railMap.ts`. Create `src/app/save.ts` and tests.

**Produces:**

```ts
export function newMemories(seed: number, seats: number): BotMemory[];
export function mapFingerprint(): string;
export type LogEntry = { id: number; round: number; change: GameChange };
export type Save = { saveVersion: 1; map: string; state: GameState; bots: BotMemory[]; log: LogEntry[] };
export type LoadResult = { kind: "none" } | { kind: "ok"; save: Save } | { kind: "refused"; message: string };
export function loadGame(storage: Storage): LoadResult;
/** False when the browser refuses. */
export function writeGame(storage: Storage, save: Omit<Save, "saveVersion" | "map">): boolean;
```

- [ ] Write failing tests: a round trip; no save; broken JSON; wrong save version, state version and map; storage that throws; a fingerprint that ignores `x`/`y`.
- [ ] Implement. `pnpm sim` matches the numbers from Task 1. Commit.

### Task 5: The store

**Files:** Create `src/app/store.ts`, `src/app/store.test.ts`, `src/app/useAutoplay.ts`.

**Produces:** `createGameStore({ storage, newSeed })` and the hook `useGame`, with `game`, `log`, `selection`, `train`, `routeChoice`, `going`, `notice`, `saveFailed`, `refused`, and the actions `newGame`, `act`, `select`, `selectTrain`, `chooseRoute`, `startGo`, `goStep`, `botStep`, `skipBots`, `leave`, `resume`.

- `botStep` acts only when the seat is a bot and the game is not over.
- `goStep` makes one move, or stops at an unclaimed pickup, unbuilt track, an unpayable toll or no moves.
- Claiming a selected ticket keeps it selected as a carried ticket. A selection that no longer exists clears.

- [ ] Write failing tests for those rules and Review Focus 2 to 4.
- [ ] Write the full-game tests: two people, and a person against a bot, each reloading from storage after every action, ending in the same final state as a game never reloaded.
- [ ] Implement, pass, commit.

### Task 6: The board

**Files:** Create `src/board/geometry.ts`, its test, and the board components.

- [ ] Test the pure parts: a tap near a city picks it over its tracks; a tap by a track picks that track; empty ground picks nothing; labels do not cover cities; a train partway along a track is drawn at its dot.
- [ ] Build: perspective camera straight down with pan and zoom, fitted to the regions in play; pale region patches with names; tracks with N-1 dots; stars for capitals; trains that slide; the highlighted route, with unbuilt track dashed; rings on cities or tracks that can be picked during setup.
- [ ] Check in the browser at desktop and phone widths. Commit.

### Task 7: Panels

**Files:** Create the `src/ui/` components and `src/ui/describe.ts` with its test.

- [ ] Test the log wording for every change kind.
- [ ] Build the menu (2 to 6 seats, resume, refused-save message), top bar, city, track, ticket and train panels, log, spike banner and final score. End turn ignores clicks for 600 ms after a turn starts.
- [ ] Check in the browser. Commit.

### Task 8: Play it

- [ ] In the browser: a full two-person game, a full game against a bot, and a reload in the middle of a bot's turn.
- [ ] Update the build order and commands in `CLAUDE.md`.
- [ ] Review the whole branch, fix what turns up, and run `pnpm check` and `pnpm build`. Commit.

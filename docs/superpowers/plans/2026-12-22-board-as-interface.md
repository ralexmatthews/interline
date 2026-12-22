# Board as the Interface: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Tasks 1 and 2 go to agents working in parallel; the rest is done in the main session. Agents touch only the files their task lists, and never commit.

**Goal:** A turn is played by touching the board: arrows, hammers, tickets and flags sit where the action is.

**Architecture:** A pure `tokens.ts` turns the game and what is selected into a list of things to press, each with its engine action or the engine's reason against it. `Tokens.tsx` draws them as buttons pinned to board positions. The three.js board becomes a tilted slab of the real US with track, trains and markers. Side panels go away; three small corner plates and one sheet remain.

**Tech Stack:** as before. No new packages.

**Spec:** `docs/superpowers/specs/2026-12-22-board-as-interface-design.md`; mockup beside it; game rules in `docs/RULES.md`

## Global Constraints

- `type`, never `interface`. Named exports. Relative imports include the extension. Brief, rare comments.
- `src/engine/` and `src/data/` stay pure.
- The UI never works out a rule. Permission and messages come from `checkAction`, prices and routes from the engine.
- Every spend takes two taps, except an arrow onto a rival's track, which shows its toll.
- Strong color always means a player.
- Must not look like Boxcars, Rail Baron or Ticket to Ride.
- The board draws on demand, not every frame.
- World units: `SCALE = 0.1` per map unit, y up, board surface at y = 0.
- Work on branch `board-interface`. Never push. `pnpm check` passes before every commit.

## Review Focus

1. Tapping a token twice quickly, or during a ride or a bot's turn: one action at most. Tasks 3 and 5.
2. A flagged ticket that anyone claims, or a reload: the flag clears, or survives. Task 3.
3. Two trains, together in one city and partway along a track: each can be selected, and arrows belong to the selected one. Tasks 3 and 5.
4. A phone-sized screen with six players: tokens and plates stay on screen and tappable. Tasks 5 and 6.
5. Passing the device: nothing from the last player stays selected, flagged or open. Tasks 3 and 6.

### Task 1: City labels (agent)

**Files:** Modify `src/board/geometry.ts`, `src/board/geometry.test.ts`

**Produces:** `type LabelSpot = Rect & { align: "left" | "center" | "right" }`; `labelSpots(board): Map<CityId, LabelSpot>`. `align` is the side of the rectangle that touches the city, so text narrower than the estimate still sits against its city.

- [ ] Tests, for all five boards: the gap from a name's rectangle to its city's dot is at most 4 map units; it is less than half the gap to any other city; existing no-overlap tests still pass; no name covers another city; `labelSpots` on the 6-player board takes under 150 ms.
- [ ] Implement: many positions close around the city, a cost for crossing track, a high cost for being near another city, then improvement passes that move names whose neighbors could be placed better.

### Task 2: Pieces (agent)

**Files:** Create `src/board/pieces/Engine.tsx`, `Clock.tsx`, `Flag.tsx`, `HomeRing.tsx`

**Produces:** `<Engine color />` facing +x, wheels at y = 0, about 2.4 long; `<Clock color payout? small? />` and `<Flag color />` standing at the origin; `<HomeRing color capital />` flat round a city at the origin. No positions, no store, no animation. Geometry and shared materials are made once at module level.

- [ ] Engine: reads as a real steam locomotive from above at a tilt, stylized and chunky.
- [ ] Clock: a plain disc on a post in the player's color, two hands, no numerals. `payout` shows on a small plate under it. `small` is about 60%.
- [ ] HomeRing: thick ring in the player's color with a small pennant. No building.
- [ ] Look at them in the browser at phone and desktop distance.

### Task 3: What can be pressed

**Files:** Create `src/app/tokens.ts`, `tokens.test.ts`, `src/app/view.ts`; modify `src/app/save.ts`, `store.ts` and their tests

**Produces:**

```ts
type Token =
  | { kind: "arrow"; to: CityId; toll: number; action: Action; why: string | null }
  | { kind: "stub"; ticket: Ticket; action: Action; why: string | null }
  | { kind: "workshop"; train: number }
  | { kind: "home"; city: CityId; action: Action; why: string | null }
  | { kind: "build"; track: TrackId; cost: number; grant: number; spike: boolean; action: Action; why: string | null }
  | { kind: "ride"; choice: keyof RouteChoices; at: CityId; route: TripRoute; shown: boolean; stop: string | null };
type Goal = { city: CityId; player: PlayerId; payout: number; ticket: TicketId; mine: boolean };
tokensFor(game, { selection, train, routeChoice }): Token[]
goalsFor(game, viewer): Goal[]
viewerOf(game): number          // the person looking: whose turn it is, else the last person who played
nearestFirst(game, train): { city: CityId; away: number; tickets: Ticket[] }[]
floatFor(change, game): { at: Point; text: string; player: PlayerId } | null
```

Store: `flags: (TicketId | null)[]` by seat, `flag(ticket | null)`. Saved, with `SAVE_VERSION = 2`.

- [ ] Tests: arrows only for the selected train, one arrow partway along a track, none at 0 moves, a toll shown for a rival's track, a faded arrow with the engine's message when the toll cannot be paid; stubs only for the city the train is in, faded when full; a starter hammer costs 0; a hammer out of reach carries the engine's message; two ride tokens only when the routes differ; a route that needs track also offers the hammer for its first gap; nothing on a bot's turn or after the end.
- [ ] Tests: a flag survives a reload, clears when anyone claims the ticket, and belongs to one seat.

### Task 4: The board

**Files:** Create `data/us-outline.json`, `src/board/Land.tsx`, `outline.test.ts`; rewrite `Regions.tsx`, `Tracks.tsx`, `Cities.tsx`, `Trains.tsx`, `RouteLine.tsx`, `Camera.tsx`, `BoardView.tsx`, `space.ts`, `shapes.tsx`; create `Markers.tsx`

- [ ] Test: every city of the 6-player board is on land.
- [ ] Slab, coast, lakes and state lines; region tints on land only.
- [ ] All ties, beds, rails and posts in instanced meshes: bare ties until built, then the owner's bed with ties and rails.
- [ ] Tilted camera that frames given points, and keeps the player's own pan and zoom on resize.

### Task 5: Tokens on the board

**Files:** Create `src/board/Tokens.tsx`, `src/board/spread.ts`, `spread.test.ts`, `src/board/Floats.tsx`

**Produces:** `spread(angles, gap): number[]`, keeping order and at least `gap` between neighbors.

- [ ] Tests for `spread`: untouched when apart, evenly pushed when close, across the ±π seam, and more arrows than fit.
- [ ] Buttons pinned to board positions and updated in the render loop, with labels for screen readers. Edge pointers for the viewer's goals that are off screen.

### Task 6: Corners and sheets

**Files:** Create `src/ui/Corners.tsx`, `Sheet.tsx`, `Tickets.tsx`, `Workshop.tsx`, `Info.tsx`, `Message.tsx`; modify `App.tsx`, `FinalScore.tsx`, `EndTurn.tsx`, `Log.tsx`, `app.css`; delete `Panel.tsx`, `TopBar.tsx`, `CityPanel.tsx`, `TrackPanel.tsx`, `TripPanel.tsx`, `TrainCards.tsx`

- [ ] Players and cash top left, tickets top right, moves and End turn bottom right (Skip on a bot's turn), messages at the bottom.
- [ ] One sheet open at a time; it closes on a new turn.

### Task 7: Play it

- [ ] In the browser: setup and a first turn by touch alone on a phone-sized and a desktop screen; full games against bots at 2, 4 and 6 seats; reload mid-turn; save refused and save failed.
- [ ] Delete the mockup files. Update `CLAUDE.md`.
- [ ] Independent review of the branch, then fixes, each with a failing test first where it can have one.

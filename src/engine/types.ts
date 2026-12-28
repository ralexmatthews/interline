import type { CityId, HighwayId, SpotId } from "../data/highwayMap.ts";
import type { RngState } from "./rng.ts";
import type { Rules, Upgrade } from "./rules.ts";

/** "p0", "p1", ... in the order of the seats. Turns go around in it, from
 * whoever goes first. */
export type PlayerId = string;
export type Job = { from: CityId; to: CityId; pay: number };
export type Ledger = {
  jobs: number;
  nightsReceived: number;
  nightsPaid: number;
  prize: number;
  highways: number;
  upgrades: number;
};
export type Player = {
  id: PlayerId;
  name: string;
  /** Bot style, null for a person. */
  bot: string | null;
  cash: number;
  /** Where the truck is. Null until its player picks a city. */
  at: SpotId | null;
  /** On board. */
  job: Job | null;
  /** Where a cannonball run is headed. */
  runTo: CityId | null;
  upgrades: Upgrade[];
  /** How many jobs. */
  delivered: number;
  ledger: Ledger;
};
export type Phase =
  | { kind: "chooseStart" }
  /** `left` is the dots left today. `bought` is true once something was bought,
   * which also ends the day's driving. */
  | { kind: "turn"; left: number; bought: boolean }
  | { kind: "gameOver"; winners: PlayerId[] };
export type GameState = {
  version: 2;
  seed: number;
  rng: RngState;
  rules: Rules;
  players: Player[];
  /** The seat that goes first, every day. Missing in older games, where it was
   * always seat 0. */
  first?: number;
  current: number;
  /** 0 during setup. */
  day: number;
  phase: Phase;
  /** Unowned highways are absent. */
  owners: Record<HighwayId, PlayerId>;
  /** One for every city. Empty until all players have picked a city. */
  jobs: Record<CityId, Job>;
  /** The first to finish a cannonball run. */
  finishedBy: PlayerId | null;
};
export type Action =
  | { type: "chooseStart"; player: PlayerId; city: CityId }
  /** One dot. Reaching a job's city delivers it. */
  | { type: "drive"; player: PlayerId; to: SpotId }
  | { type: "pickUp"; player: PlayerId }
  /** One the truck stands on. */
  | { type: "buyHighway"; player: PlayerId; highway: HighwayId }
  /** In a city. */
  | { type: "buyUpgrade"; player: PlayerId; upgrade: Upgrade }
  | { type: "startRun"; player: PlayerId }
  /** `highway` is the one whose rest stop is used. */
  | { type: "endDay"; player: PlayerId; highway: HighwayId };
/** What an action did, for the log. */
export type GameEvent =
  | { kind: "started"; player: PlayerId; city: CityId }
  | { kind: "day"; player: PlayerId; day: number }
  | { kind: "pickedUp"; player: PlayerId; job: Job }
  | { kind: "delivered"; player: PlayerId; job: Job }
  | {
      kind: "boughtHighway";
      player: PlayerId;
      highway: HighwayId;
      price: number;
    }
  | {
      kind: "boughtUpgrade";
      player: PlayerId;
      upgrade: Upgrade;
      price: number;
    }
  | { kind: "soldOut" }
  /** `to` is null for the bank, and the player's own id when it is free. */
  | {
      kind: "night";
      player: PlayerId;
      highway: HighwayId;
      to: PlayerId | null;
      paid: number;
    }
  | { kind: "runStarted"; player: PlayerId; to: CityId }
  | { kind: "runFinished"; player: PlayerId; prize: number }
  | { kind: "gameOver"; winners: PlayerId[] };
export type ErrorCode =
  | "game-over"
  | "not-your-turn"
  | "wrong-phase"
  | "invalid-target"
  | "not-allowed"
  | "cannot-afford";
/** `message` is shown to players. */
export type GameError = { code: ErrorCode; message: string };
export type ApplyResult =
  | { state: GameState; events: GameEvent[]; error?: undefined }
  | { error: GameError; state?: undefined; events?: undefined };

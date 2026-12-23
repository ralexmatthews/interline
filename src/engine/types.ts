import type { Cargo, CityId, RegionId, TrackId } from "../data/railMap.ts";
import type { RngState } from "./rng.ts";
import type { Rules } from "./rules.ts";

/** "p0", "p1", ... in turn order. */
export type PlayerId = string;
/** Unique within a game. */
export type TicketId = number;
export type Ticket = {
  id: TicketId;
  from: CityId;
  to: CityId;
  spaces: number;
  payout: number;
};
export type Order = { cargo: Cargo; loads: number };
export type TrainPosition =
  | { at: "city"; city: CityId }
  /** `left` is the spaces still to go. */
  | { at: "track"; track: TrackId; to: CityId; left: number };
export type Train = {
  position: TrainPosition;
  speed: number;
  slots: number;
  tickets: Ticket[];
  /** In loading order. */
  cargo: Cargo[];
  movesLeft: number;
};
export type Ledger = {
  tickets: number;
  deliveries: number;
  grants: number;
  tollsReceived: number;
  tollsPaid: number;
  track: number;
  upgrades: number;
};
export type Player = {
  id: PlayerId;
  name: string;
  /** Bot style, null for a person. */
  bot: string | null;
  home: CityId | null;
  cash: number;
  trains: Train[];
  hasCrew: boolean;
  delivered: number;
  ledger: Ledger;
};
export type Phase =
  | { kind: "chooseHome" }
  /** `pick` is the 0-based position in the snake order. */
  | { kind: "starterTrack"; pick: number }
  | {
      kind: "turn";
      buildsLeft: number;
      upgraded: boolean;
      /** Loads taken this turn; absent means 0. */
      taken: Record<CityId, number>;
    }
  | { kind: "gameOver"; winners: PlayerId[] };
export type GameState = {
  version: 3;
  seed: number;
  rng: RngState;
  rules: Rules;
  players: Player[];
  current: number;
  /** 0 during setup. */
  round: number;
  phase: Phase;
  /** Keyed by String(trackId). Unowned tracks are absent. */
  owners: Record<string, PlayerId>;
  offers: Record<RegionId, Ticket[]>;
  nextTicketId: TicketId;
  orders: Record<CityId, Order>;
  spikeBy: PlayerId | null;
  finalRound: number | null;
};
export type Upgrade = "speed" | "slot" | "crew" | "train";
export type Action =
  | { type: "chooseHome"; player: PlayerId; city: CityId }
  | { type: "placeStarter"; player: PlayerId; track: TrackId }
  | { type: "move"; player: PlayerId; train: number; track: TrackId }
  | { type: "claim"; player: PlayerId; train: number; ticket: TicketId }
  /** What the city makes. */
  | { type: "load"; player: PlayerId; train: number }
  /** The city's whole order. */
  | { type: "deliver"; player: PlayerId; train: number }
  | { type: "dump"; player: PlayerId; train: number; cargo: Cargo }
  | { type: "build"; player: PlayerId; track: TrackId }
  | { type: "upgrade"; player: PlayerId; train: number; upgrade: Upgrade }
  | { type: "endTurn"; player: PlayerId };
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
  | { state: GameState; error?: undefined }
  | { error: GameError; state?: undefined };

import type { Upgrade } from "../engine/index.ts";

export type BotStyle =
  "roamer" | "homebody" | "hauler" | "specialist" | "sprawler";

export type StyleTraits = {
  /** Share of a track's cost that owning it is worth early in the game. */
  trackValue: number;
  regionValue: number;
  /** Cash kept back when building for land grants. */
  buildReserve: number;
  /** Multiplies pay for orders of 2 or 3 loads. */
  bigOrders: number;
  /** Multiplies pay outside the player's two home regions. */
  awayPay: number;
  /** Multiplies pay for the player's own cargo. */
  ownCargo: number;
  /** Bought before any other upgrade. */
  firstUpgrade: Upgrade;
};

export const STYLES: Record<BotStyle, StyleTraits> = {
  roamer: {
    trackValue: 0.55,
    regionValue: 1,
    buildReserve: 300,
    bigOrders: 1,
    awayPay: 1,
    ownCargo: 1,
    firstUpgrade: "speed",
  },
  homebody: {
    trackValue: 0.35,
    regionValue: 1.1,
    buildReserve: 500,
    bigOrders: 1,
    awayPay: 0.5,
    ownCargo: 1,
    firstUpgrade: "train",
  },
  hauler: {
    trackValue: 0.55,
    regionValue: 1,
    buildReserve: 300,
    bigOrders: 1.3,
    awayPay: 1,
    ownCargo: 1,
    firstUpgrade: "slot",
  },
  specialist: {
    trackValue: 0.5,
    regionValue: 1.25,
    buildReserve: 300,
    bigOrders: 1.1,
    awayPay: 1,
    ownCargo: 1.2,
    firstUpgrade: "crew",
  },
  sprawler: {
    trackValue: 0.75,
    regionValue: 1.25,
    buildReserve: 300,
    bigOrders: 1,
    awayPay: 1,
    ownCargo: 1,
    firstUpgrade: "crew",
  },
};

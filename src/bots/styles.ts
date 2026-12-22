export type BotStyle =
  "balanced" | "compact" | "sprawler" | "longHauler" | "localLooper";

export type StyleTraits = {
  /** Share of a track's cost that owning it is worth early in the game. */
  trackValue: number;
  regionValue: number;
  /** Cash kept back when building for land grants. */
  grantReserve: number;
  longTicketValue: number;
  shortTicketValue: number;
  /** Buy with at least this many turns left. Absent means never. */
  upgrades: Partial<
    Record<"crew" | "train" | "speed7" | "slot" | "speed10", number>
  >;
};

export const STYLES: Record<BotStyle, StyleTraits> = {
  balanced: {
    trackValue: 0.55,
    regionValue: 1,
    grantReserve: 300,
    longTicketValue: 1,
    shortTicketValue: 1,
    upgrades: { train: 7, speed7: 5, slot: 6, speed10: 6 },
  },
  compact: {
    trackValue: 0.35,
    regionValue: 1,
    grantReserve: 500,
    longTicketValue: 1,
    shortTicketValue: 1,
    upgrades: { speed7: 5, slot: 6 },
  },
  sprawler: {
    trackValue: 0.75,
    regionValue: 1.25,
    grantReserve: 300,
    longTicketValue: 1,
    shortTicketValue: 1,
    upgrades: { crew: 8, train: 6, speed7: 6 },
  },
  longHauler: {
    trackValue: 0.6,
    regionValue: 0.9,
    grantReserve: 300,
    longTicketValue: 1.15,
    shortTicketValue: 0.5,
    upgrades: { speed7: 4, speed10: 5 },
  },
  localLooper: {
    trackValue: 0.4,
    regionValue: 1.1,
    grantReserve: 500,
    longTicketValue: 0.35,
    shortTicketValue: 1.2,
    upgrades: { slot: 5 },
  },
};

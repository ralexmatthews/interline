import type { Upgrade } from "../engine/index.ts";

export type BotStyle =
  "roamer" | "builder" | "hauler" | "dispatcher" | "specialist" | "trader";

/** How much a style is drawn to one kind of region. */
type Lean = {
  /** Added to the score of a home there. */
  home: number;
  /** Multiplies what the reward for connecting one is worth. */
  reward: number;
};

export type StyleTraits = {
  /** Share of a track's cost that owning it is worth early in the game. */
  trackValue: number;
  /** Multiplies what connecting any region is worth. */
  regionValue: number;
  /** Multiplies pay for orders of 2 or 3 loads. */
  bigOrders: number;
  /** Regions with a specialty. */
  specialty: Lean;
  /** Regions that make all four cargos. */
  mixed: Lean;
  /** Bought before any other upgrade. */
  firstUpgrade: Upgrade;
};

/** Goes wherever the pay is best, on a fast train. */
const roamer: StyleTraits = {
  trackValue: 0.55,
  regionValue: 1,
  bigOrders: 1,
  specialty: { home: 0, reward: 1 },
  mixed: { home: 0, reward: 1 },
  firstUpgrade: "speed",
};

/** Every style wants to expand. They differ in what they go for first. */
export const STYLES: Record<BotStyle, StyleTraits> = {
  roamer,
  /** Lays track early, two at a time. */
  builder: {
    ...roamer,
    trackValue: 0.75,
    regionValue: 1.25,
    firstUpgrade: "crew",
  },
  /** Fills big orders. */
  hauler: { ...roamer, bigOrders: 1.1, firstUpgrade: "slot" },
  /** Runs two trains as soon as it can. */
  dispatcher: { ...roamer, firstUpgrade: "train" },
  /** Wants double pay for a cargo. */
  specialist: {
    ...roamer,
    specialty: { home: 400, reward: 1.5 },
    firstUpgrade: "crew",
  },
  /** Wants the extra loads of the mixed regions. */
  trader: {
    ...roamer,
    mixed: { home: 120, reward: 1.25 },
    firstUpgrade: "slot",
  },
};

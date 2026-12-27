/** What a bot spends its money on first. */
export type BotStyle = "networker" | "gearhead" | "collector" | "allrounder";

export type StyleTraits = {
  /**
   * How many highways it wants before each upgrade. From then on it saves up
   * and buys nothing else.
   */
  upgradesAfter: readonly [first: number, second: number];
  /** What it likes in its next highway, by how many it owns: much traffic, or
   * a low price. */
  picks: (owned: number) => "busy" | "cheap";
};

export const STYLES: Record<BotStyle, StyleTraits> = {
  networker: { upgradesAfter: [4, 9], picks: () => "busy" },
  gearhead: { upgradesAfter: [0, 4], picks: () => "busy" },
  collector: { upgradesAfter: [5, 10], picks: () => "cheap" },
  allrounder: {
    upgradesAfter: [3, 8],
    picks: (owned) => (owned % 2 === 0 ? "busy" : "cheap"),
  },
};

export type Rules = {
  startingCash: number;
  trackCostPerSpace: number;
  toll: number;
  landGrant: number;
  speeds: number[];
  /** Cost of each step up through `speeds`. */
  speedCosts: number[];
  startingSlots: number;
  maxSlots: number;
  slotCost: number;
  maxTrains: number;
  secondTrainCost: number;
  buildsPerTurn: number;
  buildsWithCrew: number;
  crewCost: number;
  starterTracks: number;
  settledCities: number;
  cashPerPoint: number;
  pointsPerRegion: number;
  orderPay1: number;
  orderPay2: number;
  orderPay3: number;
  /** Added to an order's pay for each round it has waited. */
  orderGrowth: number;
  /** Shares of orders for 2 and 3 loads; the rest are for 1. */
  orderShare2: number;
  orderShare3: number;
  specialtyPay: number;
  cityLoads: number;
  capitalLoads: number;
  connectedLoads: number;
};

export const DEFAULT_RULES: Rules = {
  startingCash: 2000,
  trackCostPerSpace: 300,
  toll: 100,
  landGrant: 0,
  speeds: [5, 7, 10],
  speedCosts: [3000, 5000],
  startingSlots: 2,
  maxSlots: 3,
  slotCost: 4000,
  maxTrains: 2,
  secondTrainCost: 5000,
  buildsPerTurn: 1,
  buildsWithCrew: 2,
  crewCost: 3000,
  starterTracks: 3,
  settledCities: 4,
  cashPerPoint: 250,
  pointsPerRegion: 15,
  orderPay1: 400,
  orderPay2: 1000,
  orderPay3: 2000,
  orderGrowth: 100,
  orderShare2: 0.3,
  orderShare3: 0.1,
  specialtyPay: 2,
  cityLoads: 1,
  capitalLoads: 2,
  connectedLoads: 2,
};

export function trackCost(rules: Rules, track: { spaces: number }): number {
  return track.spaces * rules.trackCostPerSpace;
}

export function buildsPerTurn(
  rules: Rules,
  player: { hasCrew: boolean },
): number {
  return player.hasCrew ? rules.buildsWithCrew : rules.buildsPerTurn;
}

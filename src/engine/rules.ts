export type Rules = {
  startingCash: number;
  trackCostPerSpace: number;
  shortPayoutPerSpace: number;
  longPayoutPerSpace: number;
  longTicketFrom: number;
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
  ticketsPerRegion: number;
  localShare: number;
  capitalWeight: number;
  settledCities: number;
  roundCap: number;
  cashPerPoint: number;
  pointsPerRegion: number;
};

export const DEFAULT_RULES: Rules = {
  startingCash: 2000,
  trackCostPerSpace: 200,
  shortPayoutPerSpace: 100,
  longPayoutPerSpace: 200,
  longTicketFrom: 5,
  toll: 100,
  landGrant: 300,
  speeds: [5, 7, 10],
  speedCosts: [1000, 2000],
  startingSlots: 2,
  maxSlots: 3,
  slotCost: 750,
  maxTrains: 2,
  secondTrainCost: 3500,
  buildsPerTurn: 1,
  buildsWithCrew: 2,
  crewCost: 1000,
  starterTracks: 3,
  ticketsPerRegion: 6,
  localShare: 0.75,
  capitalWeight: 3,
  settledCities: 4,
  roundCap: 20,
  cashPerPoint: 250,
  pointsPerRegion: 5,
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

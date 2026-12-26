import { highwayAt, type HighwayId } from "../data/highwayMap.ts";

/** Every number worth tuning. See the table in docs/RULES.md. */
export type Rules = {
  startingCash: number;
  /** Dots a day for a truck with no upgrades. */
  dayCabRange: number;
  sleeperCost: number;
  /** Added to the range, as is the radar detector's. */
  sleeperRange: number;
  radarCost: number;
  radarRange: number;
  nightPrice: number;
  /** A highway costs this much, plus more for each other one it meets. */
  highwayBase: number;
  highwayPerMeet: number;
  buysPerDelivery: number;
  /** For each of the first dots of a job. */
  payPerDot: number;
  /** Added to that after every `payStepDots` dots. */
  payStep: number;
  payStepDots: number;
  /** 0.2 is up to 20% more or less. */
  payVaries: number;
  cannonballPrize: number;
  scorePerHighway: number;
};

export const DEFAULT_RULES: Rules = {
  startingCash: 50_000,
  dayCabRange: 8,
  sleeperCost: 180_000,
  sleeperRange: 4,
  radarCost: 140_000,
  radarRange: 3,
  nightPrice: 3000,
  highwayBase: 8000,
  highwayPerMeet: 1200,
  buysPerDelivery: 1,
  payPerDot: 1000,
  payStep: 100,
  payStepDots: 10,
  payVaries: 0.2,
  cannonballPrize: 75_000,
  scorePerHighway: 20_000,
};

export const UPGRADES = ["sleeper", "radar"] as const;
export type Upgrade = (typeof UPGRADES)[number];

export const highwayPrice = (rules: Rules, id: HighwayId): number =>
  rules.highwayBase + rules.highwayPerMeet * highwayAt(id).meets.length;

export const upgradePrice = (rules: Rules, upgrade: Upgrade): number =>
  upgrade === "sleeper" ? rules.sleeperCost : rules.radarCost;

export const upgradeRange = (rules: Rules, upgrade: Upgrade): number =>
  upgrade === "sleeper" ? rules.sleeperRange : rules.radarRange;

/** Dots a day. */
export const rangeWith = (rules: Rules, upgrades: readonly Upgrade[]): number =>
  upgrades.reduce(
    (sum, upgrade) => sum + upgradeRange(rules, upgrade),
    rules.dayCabRange,
  );

/** What a job of this length pays, before it varies. */
export function usualPay(rules: Rules, dots: number): number {
  let pay = 0;
  let rate = rules.payPerDot;
  for (let left = dots; left > 0; left -= rules.payStepDots) {
    pay += Math.min(left, rules.payStepDots) * rate;
    rate += rules.payStep;
  }
  return pay;
}

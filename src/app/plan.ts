import { spotAt, type HighwayId, type SpotId } from "../data/highwayMap.ts";
import {
  mayBuy,
  nightsAt,
  nightsOn,
  rangeWith,
  type GameState,
  type Night,
  type Step,
} from "../engine/index.ts";

/**
 * The route a person has drawn, from where their truck is. The game never
 * suggests one. `leg` marks the end of each piece they added, for undoing.
 * `buy` is a highway to buy there, which also makes it a night.
 */
export type Plan = (Step & { leg?: boolean; buy?: HighwayId })[];

/** Whether a truck at `from` could drive this. Routes sent by a phone can hold
 * anything. */
export function isRoute(from: SpotId, plan: Plan): boolean {
  let at = from;
  for (const { spot, buy } of plan) {
    if (!spotAt(at).next.includes(spot)) return false;
    if (buy !== undefined && !spotAt(spot).highways.includes(buy)) return false;
    at = spot;
  }
  return true;
}

/** Where the next leg would start. */
export const endOf = (game: GameState, plan: Plan): SpotId =>
  plan.at(-1)?.spot ?? game.players[game.current]!.at!;

export const withLeg = (plan: Plan, path: readonly SpotId[]): Plan => [
  ...plan,
  ...path.map((spot, i) =>
    i === path.length - 1 ? { spot, leg: true } : { spot },
  ),
];

export function withoutLastLeg(plan: Plan): Plan {
  const before = plan.slice(0, -1).findLastIndex(({ leg }) => leg);
  return plan.slice(0, before + 1);
}

/** Ends the route at this place in it. */
export const cutAfter = (plan: Plan, index: number): Plan =>
  plan
    .slice(0, index + 1)
    .map((step, i) => (i === index ? { ...step, leg: true } : step));

/** Plans to stop there for the night, or no longer does. */
export const withSleep = (plan: Plan, index: number): Plan =>
  plan.map((step, i) =>
    i === index
      ? { ...step, sleep: step.sleep ? undefined : true, buy: undefined }
      : step,
  );

/** Plans to stop there and buy a highway, or no longer does. */
export const withBuy = (plan: Plan, index: number, buy: HighwayId): Plan =>
  plan.map((step, i) => {
    if (i !== index) return step;
    return step.buy === buy
      ? { ...step, sleep: undefined, buy: undefined }
      : { ...step, sleep: true, buy };
  });

/** Whether they will have delivered enough to buy by this step, or by now
 * without one. */
export function mayBuyBy(game: GameState, plan: Plan, index = -1): boolean {
  const { delivered, job } = game.players[game.current]!;
  const arrives = plan.findIndex(({ spot }) => spot === job?.to);
  const more = arrives >= 0 && arrives <= index ? 1 : 0;
  return mayBuy(game.rules, delivered + more);
}

/** Once a highway is sold, there is no need to stop for it. */
export const withoutBuy = (plan: Plan, sold: HighwayId): Plan =>
  plan.some(({ buy }) => buy === sold)
    ? plan.map((step) =>
        step.buy === sold
          ? { ...step, sleep: undefined, buy: undefined }
          : step,
      )
    : plan;

export type PlannedNight = {
  /** Its place in the plan. */
  index: number;
  spot: SpotId;
  /** What to buy there first. */
  buy?: HighwayId;
  /** The ways to spend it, as things stand now. */
  nights: Night[];
};

/** None for a player whose turn it is not. */
const dotsLeft = ({ phase, current }: GameState, seat: number): number =>
  phase.kind === "turn" && seat === current ? phase.left : 0;

/** Every night on a player's route. */
export function plannedNights(
  game: GameState,
  plan: Plan,
  seat = game.current,
): PlannedNight[] {
  const player = game.players[seat]!;
  const range = rangeWith(game.rules, player.upgrades);
  // From the first planned purchase on, that highway is theirs.
  let then = game;
  return nightsOn(plan, dotsLeft(game, seat), range).map((index) => {
    const { spot, buy } = plan[index]!;
    if (buy) then = { ...then, owners: { ...then.owners, [buy]: player.id } };
    return { index, spot, buy, nights: nightsAt(then, player.id, spot) };
  });
}

/** How many steps of the route to drive now, up to today's stop. */
export function stepsToday(game: GameState, plan: Plan): number {
  if (dotsLeft(game, game.current) === 0) return 0;
  const [first] = plannedNights(game, plan);
  return first ? first.index + 1 : plan.length;
}

/** Where auto drive spends the night: free, or else paying the bank. Null when
 * only rivals can be paid and there is more than one, as that is a choice for
 * the player. */
export function autoNight(nights: readonly Night[]): Night | null {
  const bank = nights.find(({ to }) => to === null);
  return bank ?? (nights.length === 1 ? nights[0]! : null);
}

export type PlanTotals = {
  dots: number;
  /** The day it ends. */
  arrives: number;
  nights: number;
  free: number;
  /** For all nights on the way that are not free. */
  cost: number;
};

/** For the current player's route, not counting the night at its end. */
export function totalsOf(game: GameState, plan: Plan): PlanTotals {
  const nights = plannedNights(game, plan).filter(
    ({ index }) => index < plan.length - 1,
  );
  const prices = nights.map((night) => night.nights[0]!.price);
  // With no dots left, the first night is right here.
  const today = dotsLeft(game, game.current) > 0 ? 0 : 1;
  return {
    dots: plan.length,
    arrives: game.day + nights.length + today,
    nights: nights.length,
    free: prices.filter((price) => price === 0).length,
    cost: prices.reduce((sum, price) => sum + price, 0),
  };
}

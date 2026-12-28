import { totalsOf, type Plan } from "../app/plan.ts";
import type { LogEntry } from "../app/save.ts";
import { isBotTurn } from "../app/table.ts";
import { buysHere, type Selection } from "../app/tokens.ts";
import {
  distance,
  highwayAt,
  isCity,
  spotAt,
  type HighwayId,
  type SpotId,
} from "../data/highwayMap.ts";
import {
  allSold,
  checkAction,
  highwayPrice,
  mayBuy,
  ownerOf,
  rangeWith,
  RUN_ENDS,
  waysBetween,
  type GameState,
  type Player,
} from "../engine/index.ts";
import {
  describeEvent,
  inPlace,
  listOf,
  money,
  nameOf,
  placeName,
  plural,
} from "./describe.ts";

function aboutJob(game: GameState, city: SpotId): string {
  const { to, pay } = game.jobs[city]!;
  return `Job to ${to}, ${plural(distance(city, to), "dot")}, pays ${money(pay)}.`;
}

function aboutHighway(game: GameState, player: Player, id: HighwayId): string {
  const { at, delivered } = player;
  const here = at !== null && spotAt(at).highways.includes(id);
  const how = !mayBuy(game.rules, delivered)
    ? ", once you have delivered your first job."
    : here
      ? ", and you are on it."
      : ": stop on it to buy it.";
  const { dots, meets } = highwayAt(id);
  const owner = ownerOf(game, id);
  const sale =
    owner === null
      ? `For sale at ${money(highwayPrice(game.rules, id))}${how}`
      : `Owned by ${nameOf(game, owner)}.`;
  return `${id}: ${plural(dots, "dot")}, meets ${plural(meets.length, "highway")}. ${sale}`;
}

function aboutSpot(
  game: GameState,
  player: Player,
  /** Null when not planning one. */
  plan: Plan | null,
  spot: SpotId,
): string {
  const { at } = player;
  const name = placeName(spot);
  const title = name[0]!.toUpperCase() + name.slice(1);
  const roads = `on ${listOf(spotAt(spot).highways)}`;
  const away = distance(at!, spot);
  const where =
    spot === at ? "you are here" : `${plural(away, "dot")} from your truck`;
  // Before everyone has picked a city there are no jobs.
  const job = isCity(spot) && game.jobs[spot] ? ` ${aboutJob(game, spot)}` : "";
  const end = plan?.at(-1)?.spot ?? at!;
  const known = spot === end || plan?.some((step) => step.spot === spot);
  const far =
    known || waysBetween(end, spot).length > 0
      ? ""
      : ` No single highway goes there from ${placeName(end)}: ${plan ? "pick a place on the way first" : "plan a route to get there"}.`;
  return `${title}, ${roads}, ${where}.${job}${far}`;
}

function aboutPlan(game: GameState, plan: Plan): string {
  const { dots, arrives, nights, free, cost } = totalsOf(game, plan);
  const buys = plan.flatMap(({ buy }) => buy ?? []);
  const bill = buys.reduce((sum, id) => sum + highwayPrice(game.rules, id), 0);
  const shopping =
    buys.length === 0 ? "" : ` You buy ${listOf(buys)} for ${money(bill)}.`;
  const end = inPlace(plan.at(-1)!.spot);
  const when = arrives === game.day ? "today" : `on day ${arrives}`;
  const beds =
    nights === 0
      ? ""
      : ` ${plural(nights, "night")} on the way: ` +
        (cost === 0
          ? "free."
          : free > 0
            ? `${free} free, ${money(cost)} for the rest.`
            : `${money(cost)}.`);
  return `Your route is ${plural(dots, "dot")} and ends ${end} ${when}.${beds}${shopping}`;
}

/** While drawing a route. */
const aboutPlanning = (game: GameState, plan: Plan): string =>
  plan.length === 0
    ? "Tap a place on a road you are on, then the next one, to build your route."
    : `${aboutPlan(game, plan)} Tap a place on it to sleep or buy there.`;

/** What to do next, for someone with nothing planned. */
function hint(game: GameState, player: Player): string {
  const { at, job, runTo, name } = player;
  if (runTo) return `Cannonball! Get to ${runTo} before anyone else does.`;
  if (job)
    return `${name}, take your load to ${job.to}. Tap a place on a road you are on to drive there, or plan a route.`;
  if (allSold(game) && !game.finishedBy)
    return at !== null && RUN_ENDS.includes(at)
      ? `Every highway is sold. Tap ${at} to start a cannonball run, or take its job.`
      : `Every highway is sold. Start a cannonball run from ${RUN_ENDS.join(" or ")}, or keep hauling.`;
  if (at !== null && isCity(at))
    return `${name}, pick a job: take the one here, tap another city to see what it offers, or open Jobs.`;
  return `${name}, pick a job: tap a city to see what it offers, or open Jobs.`;
}

/** While someone else plays. */
function whatTheyDo(game: GameState, log: readonly LogEntry[]): string {
  const { name } = game.players[game.current]!;
  const last = log.at(-1)?.event;
  const news =
    last && last.kind !== "day" ? `${describeEvent(last, game)}.` : null;
  if (game.phase.kind !== "chooseStart") return news ?? `${name} is driving.`;
  const now = `${name} is picking a city to start in.`;
  return news === null ? now : `${news} ${now}`;
}

/** The one line shown under the board. */
export function messageFor(
  game: GameState,
  view: {
    selection: Selection | null;
    plan: Plan;
    /** They are drawing it now. */
    planning?: boolean;
    log: readonly LogEntry[];
    /** Whoever is looking, if it may not be their turn. */
    seat?: number | null;
  },
): string | null {
  const { selection, plan, planning = false, log, seat = null } = view;
  const { phase } = game;
  const player = game.players[game.current]!;
  if (phase.kind === "gameOver") return null;
  if (isBotTurn(game)) {
    // Others can take a while, so there is time to look around.
    const viewer = seat === null ? null : game.players[seat]!;
    if (!selection || selection.kind === "trip" || !viewer?.at)
      return whatTheyDo(game, log);
    return selection.kind === "highway"
      ? aboutHighway(game, viewer, selection.highway)
      : aboutSpot(game, viewer, null, selection.spot);
  }
  if (selection?.kind === "highway")
    return aboutHighway(game, player, selection.highway);
  if (phase.kind === "chooseStart") {
    if (selection?.kind !== "spot")
      return `${player.name}, ${game.current === game.first ? "you go first: " : ""}tap the city you want to start in. Jobs come out once everyone has picked.`;
    const { spot } = selection;
    return isCity(spot)
      ? `${spot}, on ${listOf(spotAt(spot).highways)}.`
      : "Trucks start in a city.";
  }
  if (selection?.kind === "trip") {
    const { from, to } = selection;
    const dots = plural(distance(from, to), "dot");
    return player.job
      ? `You are hauling from ${from} to ${to} for ${money(player.job.pay)}, ${dots}.`
      : `This job goes from ${from} to ${to}, ${dots}, and pays ${money(game.jobs[from]!.pay)}.`;
  }
  if (selection)
    return aboutSpot(game, player, planning ? plan : null, selection.spot);
  if (planning) return aboutPlanning(game, plan);
  if (plan.length > 0) return aboutPlan(game, plan);
  const range = rangeWith(game.rules, player.upgrades);
  if (phase.left === 0)
    return checkAction(game, { type: "pickUp", player: player.id }) === null
      ? `That is all the driving for today. You can still take the job here before you sleep.`
      : phase.bought
        ? "Bought! That ends today's driving. Time to sleep."
        : buysHere(game).length > 0
          ? "That is all the driving for today. Buy something here, or just sleep."
          : "That is all for today. Time to sleep.";
  return phase.left === range || player.job === null
    ? hint(game, player)
    : null;
}

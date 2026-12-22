import { isBotTurn } from "../app/store.ts";
import { findTicket, nextMove, type Trip } from "../app/trip.ts";
import { gameStore, useGame, useTrip } from "../app/useGame.ts";
import {
  ownerOf,
  type GameState,
  type RouteChoices,
  type TicketId,
  type TripRoute,
} from "../engine/index.ts";
import { ActionButton } from "./ActionButton.tsx";
import { listOf, money, nameOf, plural } from "./describe.ts";
import { BuildButton } from "./TrackPanel.tsx";

const tracksOf = (route: TripRoute) =>
  route.steps.map((step) => step.track).join();

function RouteFacts({ game, route }: { game: GameState; route: TripRoute }) {
  const tolls = Object.entries(route.tolls);
  const toBuild = new Set(
    route.steps.filter((s) => s.owner === null).map((s) => s.track),
  ).size;
  return (
    <>
      <span>
        {plural(route.spaces, "space")}, {plural(route.turns, "turn")}
      </span>
      <span>
        {tolls.length === 0
          ? "No tolls"
          : `Tolls: ${listOf(tolls.map(([to, sum]) => `${money(sum)} to ${nameOf(game, to)}`))}`}
      </span>
      {toBuild > 0 && (
        <span>
          Build {plural(toBuild, "track")} for {money(route.trackCost)}
          {route.grants > 0 && `, land grants ${money(route.grants)}`}
        </span>
      )}
      {route.short > 0 && (
        <span className="bad">You are {money(route.short)} short today</span>
      )}
      {route.tooLate && (
        <span className="bad">Arrives after the last round</span>
      )}
    </>
  );
}

function Routes({ game, trip }: { game: GameState; trip: Trip }) {
  const choice = useGame((s) => s.routeChoice);
  const going = useGame((s) => s.going);
  const { fastest, cheapest } = trip.choices;
  const same = tracksOf(fastest) === tracksOf(cheapest);
  const options: [keyof RouteChoices, string][] = same
    ? [["fastest", "Best route"]]
    : [
        ["fastest", "Fastest"],
        ["cheapest", "Cheapest"],
      ];
  const toBuild = trip.choices[choice].steps.find(
    ({ track }) => ownerOf(game, track) === null,
  );
  const next = nextMove(game, trip, choice);
  const { chooseRoute, startGo } = gameStore.getState();
  return (
    <>
      <div className="routes">
        {options.map(([key, title]) => (
          <button
            key={key}
            className="route"
            aria-pressed={same || key === choice}
            onClick={() => chooseRoute(key)}
          >
            <b>{title}</b>
            <RouteFacts game={game} route={trip.choices[key]} />
          </button>
        ))}
      </div>
      <div className="action">
        <button
          className="primary"
          disabled={going || !next.action}
          onClick={startGo}
        >
          Go
        </button>
        {!going && next.stop && <p className="quiet">{next.stop}</p>}
      </div>
      {toBuild && <BuildButton game={game} track={toBuild.track} />}
    </>
  );
}

export function TripPanel({ game, title }: { game: GameState; title: string }) {
  const trip = useTrip();
  return (
    <section>
      <h3>{title}</h3>
      {trip && <Routes game={game} trip={trip} />}
    </section>
  );
}

export function TicketPanel({ game, id }: { game: GameState; id: TicketId }) {
  const trip = useTrip();
  const selectedTrain = useGame((s) => s.train);
  const found = findTicket(game, id);
  if (!found) return null;
  const { ticket } = found;
  const player = game.players[game.current]!;
  const canClaim =
    found.player === null && game.phase.kind === "turn" && !isBotTurn(game);
  const trainsHere = [...player.trains.keys()].filter((i) => {
    const { position } = player.trains[i]!;
    return position.at === "city" && position.city === ticket.from;
  });
  const claimer = trainsHere.includes(selectedTrain)
    ? selectedTrain
    : (trainsHere[0] ?? selectedTrain);
  return (
    <section>
      <h3>
        {ticket.from} → {ticket.to}
      </h3>
      <p className="quiet">
        {plural(ticket.spaces, "space")} by the shortest way, pays{" "}
        {money(ticket.payout)}
      </p>
      {canClaim && (
        <ActionButton
          game={game}
          action={{
            type: "claim",
            player: player.id,
            train: claimer,
            ticket: ticket.id,
          }}
        >
          Claim{player.trains.length > 1 && ` with train ${claimer + 1}`}
        </ActionButton>
      )}
      {trip && <Routes game={game} trip={trip} />}
    </section>
  );
}

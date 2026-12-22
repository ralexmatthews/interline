import { isBotTurn } from "../app/store.ts";
import { gameStore, useGame } from "../app/useGame.ts";
import type { CityId } from "../data/railMap.ts";
import {
  boardOf,
  upgradePrice,
  UPGRADES,
  type GameState,
  type Train,
  type Upgrade,
} from "../engine/index.ts";
import { ActionButton } from "./ActionButton.tsx";
import { money } from "./describe.ts";
import { TicketRow } from "./TicketRow.tsx";

function upgradeName(game: GameState, train: Train, upgrade: Upgrade): string {
  const { speeds, buildsWithCrew } = game.rules;
  switch (upgrade) {
    case "speed":
      return `Speed ${train.speed} to ${speeds[speeds.indexOf(train.speed) + 1]}, from next turn`;
    case "slot":
      return `Ticket slot ${train.slots + 1} on this train`;
    case "crew":
      return `Second crew: ${buildsWithCrew} builds a turn, from next turn`;
    case "train":
      return "Second train, starting at home";
  }
}

export function CityPanel({ game, city }: { game: GameState; city: CityId }) {
  const selectedTrain = useGame((s) => s.train);
  const { region, isCapital } = boardOf(game).cities.get(city)!;
  const player = game.players[game.current]!;
  const tickets = game.offers[region]!.filter((t) => t.from === city);
  const acting = !isBotTurn(game);
  const inTurn = acting && game.phase.kind === "turn";
  const trainsHere = [...player.trains.keys()].filter((i) => {
    const { position } = player.trains[i]!;
    return position.at === "city" && position.city === city;
  });
  const index = trainsHere.includes(selectedTrain)
    ? selectedTrain
    : trainsHere[0];
  const train = index === undefined ? null : player.trains[index]!;

  return (
    <section>
      <h3>{city}</h3>
      <p className="quiet">{isCapital ? `Capital of ${region}` : region}</p>
      {acting && game.phase.kind === "chooseHome" && (
        <ActionButton
          game={game}
          action={{ type: "chooseHome", player: player.id, city }}
        >
          Make {city} home
        </ActionButton>
      )}
      <h4>Tickets from {city}</h4>
      {tickets.length === 0 && <p className="quiet">None right now.</p>}
      {tickets.map((ticket) => (
        <TicketRow key={ticket.id} ticket={ticket} />
      ))}
      {inTurn && !train && (
        <button
          onClick={() => gameStore.getState().select({ kind: "trip", city })}
        >
          Route here
        </button>
      )}
      {inTurn && train && isCapital && (
        <>
          <h4>
            Upgrades{player.trains.length > 1 && ` for train ${index! + 1}`}
          </h4>
          {UPGRADES.map((upgrade) => {
            const price = upgradePrice(game.rules, player, train, upgrade);
            if (price === null) return null;
            return (
              <ActionButton
                key={upgrade}
                game={game}
                action={{
                  type: "upgrade",
                  player: player.id,
                  train: index!,
                  upgrade,
                }}
              >
                {upgradeName(game, train, upgrade)} · {money(price)}
              </ActionButton>
            );
          })}
        </>
      )}
    </section>
  );
}

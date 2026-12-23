import { isBotTurn } from "../app/store.ts";
import { useGame } from "../app/useGame.ts";
import {
  upgradePrice,
  UPGRADES,
  type GameState,
  type Train,
  type Upgrade,
} from "../engine/index.ts";
import { ActionButton } from "./ActionButton.tsx";
import { money } from "./describe.ts";

function about(game: GameState, train: Train, upgrade: Upgrade) {
  const { speeds, buildsWithCrew } = game.rules;
  switch (upgrade) {
    case "speed": {
      const next = speeds[speeds.indexOf(train.speed) + 1];
      return ["Faster train", `${next} moves a turn, from next turn`];
    }
    case "slot":
      return [
        "Another cargo slot",
        `Carry ${train.slots + 1} loads on this train`,
      ];
    case "crew":
      return ["Second crew", `${buildsWithCrew} builds a turn, from next turn`];
    case "train":
      return ["Second train", "Starts at your home city"];
  }
}

export function Workshop({ game }: { game: GameState }) {
  const selected = useGame((s) => s.train);
  const player = game.players[game.current]!;
  const train = player.trains[selected];
  if (!train || isBotTurn(game)) return null;
  return (
    <div className="list">
      <p className="quiet">One upgrade a turn.</p>
      {UPGRADES.map((upgrade) => {
        const price = upgradePrice(game.rules, player, train, upgrade);
        if (price === null) return null;
        const [title, effect] = about(game, train, upgrade);
        return (
          <ActionButton
            key={upgrade}
            game={game}
            action={{
              type: "upgrade",
              player: player.id,
              train: selected,
              upgrade,
            }}
          >
            <span>
              <strong>{title}</strong>
              <small>{effect}</small>
            </span>
            <b>{money(price)}</b>
          </ActionButton>
        );
      })}
    </div>
  );
}

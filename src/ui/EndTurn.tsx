import { stepsToday, type Plan } from "../app/plan.ts";
import { gameStore, useGame } from "../app/useGame.ts";
import {
  nightsAt,
  rangeWith,
  type GameState,
  type Night,
} from "../engine/index.ts";
import { ownerColor, playerColor } from "./colors.ts";
import { money, nameOf, plural } from "./describe.ts";
import { usePause } from "./usePause.ts";

const priceOf = (game: GameState, { to, price }: Night): string => {
  if (price === 0) return "sleep free";
  return `${money(price)} to ${to === null ? "the bank" : nameOf(game, to)}`;
};

/** Driving the route and ending the day. Give it a new `key` each turn. */
export function EndTurn({ game, plan }: { game: GameState; plan: Plan }) {
  const ready = usePause();
  const going = useGame((s) => s.going);
  const { phase } = game;
  if (phase.kind !== "turn") return null;
  const player = game.players[game.current]!;
  const { clearPlan, undoLeg, startGo, select, act, openSheet } =
    gameStore.getState();
  const range = rangeWith(game.rules, player.upgrades);
  // An upgrade bought today only counts from tomorrow.
  const pips = Math.max(range, phase.left);
  const steps = stepsToday(game, plan);
  return (
    <div
      className="plate turn"
      style={{ ["--mine" as string]: playerColor(player.id) }}
    >
      <div className="today">
        <span className="pips" aria-hidden="true">
          {Array.from({ length: pips }, (_, i) => (
            <i key={i} data-used={i >= phase.left} />
          ))}
        </span>
        <span>
          Day {game.day}, {plural(phase.left, "dot")} left
        </span>
      </div>
      {going ? (
        <button onClick={() => select(null)}>Stop the truck</button>
      ) : (
        <>
          {plan.length > 0 && (
            <div className="row">
              <button onClick={undoLeg}>Undo</button>
              <button onClick={clearPlan}>Clear route</button>
            </div>
          )}
          {phase.buys > 0 && (
            <button className="shop" onClick={() => openSheet("shop")}>
              Buy something
            </button>
          )}
          {steps > 0 && (
            <button className="primary" disabled={!ready} onClick={startGo}>
              Drive {plural(steps, "dot")}
            </button>
          )}
          {nightsAt(game, player.id, player.at!).map((night) => (
            <button
              key={night.highway}
              className={steps === 0 && phase.left === 0 ? "primary" : ""}
              disabled={!ready}
              onClick={() =>
                act({
                  type: "endDay",
                  player: player.id,
                  highway: night.highway,
                })
              }
            >
              <i
                className="chip"
                style={{ background: ownerColor(night.to) }}
              />
              End day, {priceOf(game, night)}
            </button>
          ))}
        </>
      )}
    </div>
  );
}

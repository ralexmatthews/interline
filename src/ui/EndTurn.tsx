import { autoNight, stepsToday, type Plan } from "../app/plan.ts";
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

/** Lets a player's turns drive their route and end the day by themselves. */
export function AutoDrive({ seat }: { seat: number }) {
  const on = useGame((s) => s.auto[seat]!);
  return (
    <label className="auto">
      <input
        type="checkbox"
        role="switch"
        checked={on}
        onChange={() => gameStore.getState().setAuto(seat, !on)}
      />
      Auto drive
    </label>
  );
}

/** Driving the route and ending the day. Give it a new `key` each turn. */
export function EndTurn({ game, plan }: { game: GameState; plan: Plan }) {
  const ready = usePause();
  const going = useGame((s) => s.going);
  const auto = useGame((s) => s.auto[game.current]!);
  const { phase } = game;
  if (phase.kind !== "turn") return null;
  const player = game.players[game.current]!;
  const { clearPlan, undoLeg, startGo, select, act, openSheet } =
    gameStore.getState();
  const range = rangeWith(game.rules, player.upgrades);
  // An upgrade bought today only counts from tomorrow.
  const pips = Math.max(range, phase.left);
  const steps = stepsToday(game, plan);
  const sleeps =
    auto &&
    steps < plan.length &&
    phase.buys === 0 &&
    autoNight(nightsAt(game, player.id, plan[steps - 1]?.spot ?? player.at!));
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
      {plan.length > 0 && (
        <div className="row">
          <AutoDrive seat={game.current} />
          {!going && (
            <>
              <button onClick={undoLeg}>Undo</button>
              <button aria-label="Clear route" onClick={clearPlan}>
                Clear
              </button>
            </>
          )}
        </div>
      )}
      {going ? (
        <button disabled={!ready} onClick={() => select(null)}>
          Stop the truck
        </button>
      ) : (
        <>
          {phase.buys > 0 && (
            <button className="shop" onClick={() => openSheet("shop")}>
              Buy something
            </button>
          )}
          {steps > 0 && (
            <button className="primary" disabled={!ready} onClick={startGo}>
              Drive {plural(steps, "dot")}
              {sleeps && ", then sleep"}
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

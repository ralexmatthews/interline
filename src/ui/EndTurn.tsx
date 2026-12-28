import { autoNight, stepsToday, type Plan } from "../app/plan.ts";
import { buysHere, jobHere } from "../app/tokens.ts";
import { gameStore, lookOver, useGame } from "../app/useGame.ts";
import { lookBack } from "../board/look.ts";
import {
  highwayPrice,
  nightsAt,
  rangeWith,
  type Action,
  type GameState,
  type Night,
} from "../engine/index.ts";
import { Shield } from "./Shield.tsx";
import { ownerColor, playerColor } from "./colors.ts";
import { money, nameOf, plural } from "./describe.ts";
import { usePause } from "./usePause.ts";

const priceOf = (game: GameState, { to, price }: Night): string => {
  if (price === 0) return "sleep free";
  return `${money(price)} to ${to === null ? "the bank" : nameOf(game, to)}`;
};

/** What can be bought by stopping here. More than one thing is for the shop. */
function BuyHere({ game, ready }: { game: GameState; ready: boolean }) {
  const { act, openSheet } = gameStore.getState();
  const offers = buysHere(game);
  const [offer] = offers;
  if (!offer) return null;
  const parked = game.phase.kind === "turn" && game.phase.left === 0;
  const one = offers.length === 1 && offer.type === "buyHighway" ? offer : null;
  return (
    <button
      className={parked ? "shop" : ""}
      disabled={!ready}
      onClick={() => (one ? act(one) : openSheet("shop"))}
    >
      {parked ? "Buy" : "Stop and buy"}{" "}
      {one ? (
        <>
          <Shield highway={one.highway} owner={null} />{" "}
          {money(highwayPrice(game.rules, one.highway))}
        </>
      ) : (
        "something"
      )}
    </button>
  );
}

/** In place of everything else while looking over the job here. */
function TakeJob({ action, ready }: { action: Action; ready: boolean }) {
  const { act, select } = gameStore.getState();
  return (
    <div className="row">
      <button
        onClick={() => {
          select(null);
          lookBack();
        }}
      >
        Back
      </button>
      <button className="take" disabled={!ready} onClick={() => act(action)}>
        Take this job
      </button>
    </div>
  );
}

/** In place of everything else while a route is being drawn. */
function Planning({ plan }: { plan: Plan }) {
  const { clearPlan, undoLeg, setPlanning } = gameStore.getState();
  const none = plan.length === 0;
  return (
    <div className="row">
      <button disabled={none} onClick={undoLeg}>
        Undo
      </button>
      <button disabled={none} aria-label="Clear route" onClick={clearPlan}>
        Clear
      </button>
      <button className="primary" onClick={() => setPlanning(false)}>
        Done
      </button>
    </div>
  );
}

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
  const planning = useGame((s) => s.planning);
  const looking = useGame((s) => s.selection?.kind === "trip");
  const auto = useGame((s) => s.auto[game.current]!);
  const { phase } = game;
  if (phase.kind !== "turn") return null;
  const player = game.players[game.current]!;
  const { setPlanning, startGo, select, act } = gameStore.getState();
  const offer = jobHere(game);
  const deciding = looking && offer !== null;
  const range = rangeWith(game.rules, player.upgrades);
  // An upgrade bought today only counts from tomorrow.
  const pips = Math.max(range, phase.left);
  const steps = stepsToday(game, plan);
  const stop = plan[steps - 1];
  const buys = stop?.buy;
  const sleeps =
    auto &&
    steps < plan.length &&
    (buys || autoNight(nightsAt(game, player.id, stop?.spot ?? player.at!)));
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
          {planning ? (
            <strong>Planning your route</strong>
          ) : (
            <>
              Day {game.day}, {plural(phase.left, "dot")} left
            </>
          )}
        </span>
      </div>
      {!planning && !deciding && plan.length > 0 && (
        <div className="row">
          <AutoDrive seat={game.current} />
          {!going && (
            <button onClick={() => setPlanning(true)}>Change route</button>
          )}
        </div>
      )}
      {planning ? (
        <Planning plan={plan} />
      ) : going ? (
        <button disabled={!ready} onClick={() => select(null)}>
          Stop the truck
        </button>
      ) : deciding ? (
        <TakeJob action={offer.action} ready={ready} />
      ) : (
        <>
          {offer && (
            <button
              className="take"
              disabled={!ready}
              onClick={() => lookOver(offer.job)}
            >
              → {offer.job.to} {money(offer.job.pay)}
            </button>
          )}
          {plan.length === 0 && (
            <button disabled={!ready} onClick={() => setPlanning(true)}>
              Plan a route
            </button>
          )}
          {steps === 0 && <BuyHere game={game} ready={ready} />}
          {steps > 0 && (
            <button className="primary" disabled={!ready} onClick={startGo}>
              Drive {plural(steps, "dot")}
              {buys && `, buy ${buys}`}
              {sleeps && (buys ? ", sleep" : ", then sleep")}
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

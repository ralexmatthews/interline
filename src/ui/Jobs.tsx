import { useState } from "react";
import { gameStore, useGame } from "../app/useGame.ts";
import { openJobs, viewerOf, type JobOrder } from "../app/view.ts";
import { lookAt } from "../board/look.ts";
import { distance, spotAt, type CityId } from "../data/highwayMap.ts";
import type { GameState } from "../engine/index.ts";
import { money, plural } from "./describe.ts";

function show(game: GameState, city: CityId, to: CityId) {
  const { at } = game.players[viewerOf(game)]!;
  gameStore.getState().select({ kind: "spot", spot: city });
  lookAt([...(at ? [spotAt(at)] : []), spotAt(city), spotAt(to)]);
}

/** Every city's job. Tapping one shows it on the map. */
export function Jobs({ game }: { game: GameState }) {
  const [order, setOrder] = useState<JobOrder>("near");
  const selection = useGame((s) => s.selection);
  const { at, job } = game.players[viewerOf(game)]!;
  const picked = selection?.kind === "spot" ? selection.spot : null;
  return (
    <>
      {job && at && (
        <button
          className="line onboard"
          onClick={() => lookAt([spotAt(at), spotAt(job.to)])}
        >
          <span>
            <strong>Yours: to {job.to}</strong>
            <small>
              From {job.from}, {plural(distance(at, job.to), "dot")} to go
            </small>
          </span>
          <b>{money(job.pay)}</b>
        </button>
      )}
      {at !== null && (
        <div className="tabs" role="group" aria-label="Order">
          {(["near", "pay"] as const).map((each) => (
            <button
              key={each}
              aria-pressed={order === each}
              onClick={() => setOrder(each)}
            >
              {each === "near" ? "Nearest first" : "Best paid first"}
            </button>
          ))}
        </div>
      )}
      <div className="list">
        {openJobs(game, at === null ? "pay" : order).map((open) => (
          <button
            key={open.city}
            className="line"
            aria-pressed={picked === open.city}
            onClick={() => show(game, open.city, open.job.to)}
          >
            <span>
              <strong>
                {open.city} → {open.job.to}
              </strong>
              <small>
                {at !== null &&
                  (open.away === 0 ? "Right here, " : `${open.away} away, `)}
                {plural(open.dots, "dot")} long
              </small>
            </span>
            <b>{money(open.job.pay)}</b>
          </button>
        ))}
      </div>
    </>
  );
}

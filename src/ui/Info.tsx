import { gameStore, useNet } from "../app/useGame.ts";
import { linesOf } from "../board/geometry.ts";
import { lookAt } from "../board/look.ts";
import {
  highwaysOf,
  rangeWith,
  scoreOf,
  unsold,
  type GameState,
} from "../engine/index.ts";
import { RoomCodes } from "./Codes.tsx";
import { playerColor } from "./colors.ts";
import { inPlace, money, plural } from "./describe.ts";
import { Log } from "./Log.tsx";
import { Shield } from "./Shield.tsx";

/** Everyone's money, highways and trucks, and the log. */
export function Info({ game }: { game: GameState }) {
  const left = unsold(game).length;
  const { scorePerHighway } = game.rules;
  const seats = useNet((s) => s.room?.seats);
  return (
    <div className="list">
      <p className="quiet">
        {left > 0
          ? `${plural(left, "highway")} still for sale. When all are sold, the first cannonball run ends the game.`
          : "Every highway is sold. The first cannonball run ends the game."}{" "}
        The score is cash plus {money(scorePerHighway)} for each highway.
      </p>
      <ul className="scores">
        {game.players.map((player, i) => {
          const { id, name, at, job, runTo, upgrades, delivered } = player;
          const goal = job?.to ?? runTo;
          return (
            <li key={id}>
              <i className="chip" style={{ background: playerColor(id) }} />
              <span>
                <strong>{name}</strong>
                {seats?.[i]?.standIn ? (
                  <small>A bot is playing for them</small>
                ) : (
                  seats?.[i]?.connected === false && <small>Away</small>
                )}
                <small>
                  {at === null ? "Not on the road yet" : `Truck ${inPlace(at)}`}
                  {goal &&
                    `, ${runTo ? "racing" : "hauling"} to ${goal}${job ? ` for ${money(job.pay)}` : ""}`}
                </small>
                <small>
                  {rangeWith(game.rules, upgrades)} dots a day,{" "}
                  {plural(delivered, "job")} done
                </small>
                <span className="owned-list">
                  {highwaysOf(game, id).map((highway) => (
                    <button
                      key={highway}
                      className="bare"
                      onClick={() => {
                        const { select } = gameStore.getState();
                        select({ kind: "highway", highway });
                        lookAt(linesOf(highway).flat());
                      }}
                    >
                      <Shield highway={highway} owner={id} />
                    </button>
                  ))}
                </span>
              </span>
              <b>
                {money(scoreOf(game, id))}
                <small>{money(player.cash)} cash</small>
              </b>
            </li>
          );
        })}
      </ul>
      <RoomCodes />
      <Log game={game} />
      <button onClick={() => gameStore.getState().leave()}>
        Leave to the menu
      </button>
    </div>
  );
}

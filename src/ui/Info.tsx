import { gameStore } from "../app/useGame.ts";
import {
  boardOf,
  connectedRegions,
  settledRegions,
  type GameState,
} from "../engine/index.ts";
import { playerColor } from "./colors.ts";
import { money, plural, rewardFor } from "./describe.ts";
import { Log } from "./Log.tsx";

/** What the board does not show: everyone's money, regions and the log. */
export function Info({ game }: { game: GameState }) {
  const settled = new Set(settledRegions(game));
  const { regions } = boardOf(game);
  return (
    <div className="list">
      <ul className="scores">
        {game.players.map((player) => (
          <li key={player.id}>
            <i
              className="chip"
              style={{ background: playerColor(player.id) }}
            />
            <span>
              <strong>{player.name}</strong>
              <small>
                {player.home ?? "No home yet"}, {player.delivered} delivered
              </small>
              {connectedRegions(game, player.id).map((region) => (
                <small key={region}>
                  {region}: {rewardFor(game, region)}
                </small>
              ))}
            </span>
            <b>{money(player.cash)}</b>
          </li>
        ))}
      </ul>
      <section>
        <h3>
          {settled.size} of {plural(regions.length, "region")} settled. The
          game's last rounds begin when all are. Link all of a region's cities
          with your own track to earn its reward:
        </h3>
        <ul className="regions">
          {regions.map((region) => (
            <li key={region} data-settled={settled.has(region)}>
              <span>
                {region}
                {settled.has(region) && ", settled"}
              </span>
              <small>{rewardFor(game, region)}</small>
            </li>
          ))}
        </ul>
      </section>
      <Log game={game} />
      <button onClick={() => gameStore.getState().leave()}>
        Leave to the menu
      </button>
    </div>
  );
}

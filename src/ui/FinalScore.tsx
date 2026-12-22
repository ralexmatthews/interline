import {
  connectedRegions,
  scoreOf,
  type GameState,
  type PlayerId,
} from "../engine/index.ts";
import { playerColor } from "./colors.ts";
import { gameStore } from "../app/useGame.ts";
import { describeChange, money } from "./describe.ts";

export function FinalScore(props: { game: GameState; winners: PlayerId[] }) {
  const { game, winners } = props;
  const rows = game.players
    .map((player) => {
      const score = scoreOf(game, player.id);
      const regions = connectedRegions(game, player.id);
      const fromRegions = regions.length * game.rules.pointsPerRegion;
      return { player, score, regions, fromRegions };
    })
    .toSorted((a, b) => b.score - a.score);
  return (
    <section className="final list">
      <h3 className="winner">
        {describeChange({ kind: "gameOver", winners }, game)}
      </h3>
      <table>
        <thead>
          <tr>
            <th>Player</th>
            <th>Cash</th>
            <th>Regions</th>
            <th>Total</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ player, score, regions, fromRegions }) => (
            <tr key={player.id}>
              <th>
                <span
                  className="chip"
                  style={{ background: playerColor(player.id) }}
                />
                {player.name}
                <small>{player.delivered} delivered</small>
              </th>
              <td>
                {score - fromRegions}
                <small>{money(player.cash)}</small>
              </td>
              <td>
                {fromRegions}
                <small>{regions.join(", ") || "none"}</small>
              </td>
              <td>
                <b>{score}</b>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <button className="primary" onClick={() => gameStore.getState().leave()}>
        Back to the menu
      </button>
    </section>
  );
}

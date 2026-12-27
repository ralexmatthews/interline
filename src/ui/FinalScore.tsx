import {
  highwaysOf,
  scoreOf,
  type GameState,
  type PlayerId,
} from "../engine/index.ts";
import { gameStore } from "../app/useGame.ts";
import { playerColor } from "./colors.ts";
import { describeEvent, money, plural } from "./describe.ts";

export function FinalScore(props: { game: GameState; winners: PlayerId[] }) {
  const { game, winners } = props;
  const rows = game.players
    .map((player) => ({
      player,
      score: scoreOf(game, player.id),
      highways: highwaysOf(game, player.id).length,
    }))
    .toSorted((a, b) => b.score - a.score);
  return (
    <section className="final list">
      <h3 className="winner">
        {describeEvent({ kind: "gameOver", winners }, game)} after{" "}
        {plural(game.day, "day")}
      </h3>
      <table>
        <thead>
          <tr>
            <th>Player</th>
            <th>Cash</th>
            <th>Highways</th>
            <th>Total</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ player, score, highways }) => (
            <tr key={player.id}>
              <th>
                <span
                  className="chip"
                  style={{ background: playerColor(player.id) }}
                />
                {player.name}
                <small>
                  {plural(player.delivered, "job")}
                  {player.ledger.prize > 0 && ", won the run"}
                </small>
              </th>
              <td>{money(player.cash)}</td>
              <td>
                {money(highways * game.rules.scorePerHighway)}
                <small>{highways} owned</small>
              </td>
              <td>
                <b>{money(score)}</b>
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

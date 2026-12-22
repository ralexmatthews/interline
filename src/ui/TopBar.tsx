import { gameStore, useGame } from "../app/useGame.ts";
import { boardOf, settledRegions, type GameState } from "../engine/index.ts";
import { playerColor } from "./colors.ts";
import { listOf, money, nameOf } from "./describe.ts";

export function TopBar({ game }: { game: GameState }) {
  const saveFailed = useGame((s) => s.saveFailed);
  const settled = settledRegions(game);
  const { regions } = boardOf(game);
  const over = game.phase.kind === "gameOver";
  return (
    <header className="topbar">
      <button onClick={() => gameStore.getState().leave()}>Menu</button>
      <strong>{game.round === 0 ? "Setup" : `Round ${game.round}`}</strong>
      <ul className="players">
        {game.players.map((player, i) => (
          <li
            key={player.id}
            className={!over && i === game.current ? "current" : ""}
          >
            <span
              className="chip"
              style={{ background: playerColor(player.id) }}
            />
            {player.name} <b>{money(player.cash)}</b>
          </li>
        ))}
      </ul>
      <span title={settled.length > 0 ? listOf(settled) : "None yet"}>
        Settled regions: {settled.length} of {regions.length}
      </span>
      {game.spikeBy !== null && !over && (
        <p className="spike">
          {nameOf(game, game.spikeBy)} drove the Golden Spike. Round{" "}
          {game.finalRound} is the last.
        </p>
      )}
      {saveFailed && (
        <p className="warning">
          This browser is not saving the game. Closing the page will lose it.
        </p>
      )}
    </header>
  );
}

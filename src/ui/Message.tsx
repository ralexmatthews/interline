import { gameStore, useGame, useTrip } from "../app/useGame.ts";
import { nameOf } from "./describe.ts";
import type { GameState } from "../engine/index.ts";
import { messageFor } from "./message.ts";

export function Message({ game }: { game: GameState }) {
  const notice = useGame((s) => s.notice);
  const saveFailed = useGame((s) => s.saveFailed);
  const selection = useGame((s) => s.selection);
  const routeChoice = useGame((s) => s.routeChoice);
  const log = useGame((s) => s.log);
  const trip = useTrip();
  const text =
    notice ?? messageFor(game, { selection, trip, routeChoice, log });
  const lastRound = game.spikeBy !== null && game.phase.kind !== "gameOver";
  return (
    <div className="messages">
      {lastRound && (
        <button
          className="plate message spike"
          onClick={() => gameStore.getState().openSheet("info")}
        >
          {nameOf(game, game.spikeBy!)} drove the Golden Spike. Round{" "}
          {game.finalRound} is the last.
        </button>
      )}
      {saveFailed && (
        <p className="plate message warning">
          This browser is not saving the game. Closing the page will lose it.
        </p>
      )}
      <div role="status">
        {text && (
          <p className={notice ? "plate message notice" : "plate message"}>
            {text}
          </p>
        )}
      </div>
    </div>
  );
}

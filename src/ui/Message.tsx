import { gameStore, useGame, usePlan } from "../app/useGame.ts";
import type { GameState } from "../engine/index.ts";
import { nameOf } from "./describe.ts";
import { messageFor } from "./message.ts";

export function Message({ game }: { game: GameState }) {
  const notice = useGame((s) => s.notice);
  const saveFailed = useGame((s) => s.saveFailed);
  const selection = useGame((s) => s.selection);
  const log = useGame((s) => s.log);
  const plan = usePlan();
  const text = notice ?? messageFor(game, { selection, plan, log });
  const lastDay = game.finishedBy !== null && game.phase.kind !== "gameOver";
  return (
    <div className="messages">
      {lastDay && (
        <button
          className="plate message finish"
          onClick={() => gameStore.getState().openSheet("info")}
        >
          {nameOf(game, game.finishedBy!)} finished a cannonball run. The game
          ends with this day.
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

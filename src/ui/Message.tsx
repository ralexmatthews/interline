import { gameStore, useGame, usePlan } from "../app/useGame.ts";
import { viewerOf } from "../app/view.ts";
import { distance } from "../data/highwayMap.ts";
import type { GameState } from "../engine/index.ts";
import { nameOf, plural } from "./describe.ts";
import { messageFor } from "./message.ts";

export function Message({ game }: { game: GameState }) {
  const notice = useGame((s) => s.notice);
  const saveFailed = useGame((s) => s.saveFailed);
  const selection = useGame((s) => s.selection);
  const log = useGame((s) => s.log);
  const plan = usePlan();
  const text = notice ?? messageFor(game, { selection, plan, log });
  const over = game.phase.kind === "gameOver";
  // Nobody else can win the prize once someone has.
  const runners =
    over || game.finishedBy !== null
      ? []
      : game.players.filter(
          ({ runTo }, seat) => runTo && seat !== viewerOf(game),
        );
  const lastDay = game.finishedBy !== null && !over;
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
      {runners.map(({ id, name, at, runTo }) => (
        <p key={id} className="plate message finish">
          {name} is on a cannonball run: {plural(distance(at!, runTo!), "dot")}{" "}
          to {runTo}.
        </p>
      ))}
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

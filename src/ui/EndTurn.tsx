import { useEffect, useState } from "react";
import { gameStore } from "../app/useGame.ts";
import type { GameState } from "../engine/index.ts";
import { plural } from "./describe.ts";

/** So a double click cannot end two people's turns. */
const PAUSE = 600;

/** Give it a new `key` each turn. */
export function EndTurn({ game }: { game: GameState }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), PAUSE);
    return () => clearTimeout(timer);
  }, []);
  if (game.phase.kind !== "turn") return null;
  const player = game.players[game.current]!;
  const moves = player.trains.reduce((sum, t) => sum + t.movesLeft, 0);
  const { buildsLeft } = game.phase;
  return (
    <div className="action">
      <button
        className="end"
        disabled={!ready}
        onClick={() =>
          gameStore.getState().act({ type: "endTurn", player: player.id })
        }
      >
        End turn
      </button>
      <p className="quiet">
        Unused: {plural(moves, "move")}, {plural(buildsLeft, "build")}
      </p>
    </div>
  );
}

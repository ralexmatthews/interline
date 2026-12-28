import { useEffect, useState, type MouseEvent } from "react";
import { doubleTapFilter } from "../app/doubleTap.ts";
import { gameStore, useGame } from "../app/useGame.ts";
import { BoardView } from "../board/BoardView.tsx";
import type { GameState } from "../engine/index.ts";
import { Actions } from "./Actions.tsx";
import { FinalScore } from "./FinalScore.tsx";
import { Info } from "./Info.tsx";
import { Jobs } from "./Jobs.tsx";
import { Message } from "./Message.tsx";
import { News } from "./News.tsx";
import { Sheet } from "./Sheet.tsx";
import { Shop } from "./Shop.tsx";
import { Status } from "./Status.tsx";

const ignoreTap = doubleTapFilter();

function dropDoubleTap(event: MouseEvent) {
  const onButton = (event.target as Element).closest("button") !== null;
  if (!ignoreTap(event.timeStamp, onButton)) return;
  event.preventDefault();
  event.stopPropagation();
}

/** The board and the plates over it, for the people who play here. */
export function Game({ game }: { game: GameState }) {
  const sheet = useGame((s) => s.sheet);
  const [help, setHelp] = useState(false);
  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      gameStore.getState().openSheet(null);
      gameStore.getState().select(null);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, []);
  return (
    <div className="game" onClickCapture={dropDoubleTap}>
      <BoardView game={game} />
      <div className="top">
        <div className="row">
          <Status game={game} />
          <button
            className="plate help"
            aria-label="What now?"
            aria-expanded={help}
            onClick={() => setHelp(!help)}
          >
            ?
          </button>
        </div>
        <Message game={game} always={help} />
      </div>
      <div className="bottom">
        <Actions game={game} />
      </div>
      {sheet === "jobs" && (
        <Sheet title="Jobs">
          <Jobs game={game} />
        </Sheet>
      )}
      {sheet === "shop" && (
        <Sheet title="Shop">
          <Shop game={game} />
        </Sheet>
      )}
      {sheet === "info" && (
        <Sheet title={game.day === 0 ? "Setting up" : `Day ${game.day}`}>
          <Info game={game} />
        </Sheet>
      )}
      {sheet === "score" && game.phase.kind === "gameOver" && (
        <Sheet title="Final score">
          <FinalScore game={game} winners={game.phase.winners} />
        </Sheet>
      )}
      <News game={game} />
    </div>
  );
}

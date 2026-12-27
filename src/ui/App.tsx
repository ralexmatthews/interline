import { useEffect, type MouseEvent } from "react";
import { BoardView } from "../board/BoardView.tsx";
import { doubleTapFilter } from "../app/doubleTap.ts";
import { gameStore, useAutoplay, useGame } from "../app/useGame.ts";
import { Lists, Players, TurnPlate } from "./Corners.tsx";
import { FinalScore } from "./FinalScore.tsx";
import { Info } from "./Info.tsx";
import { Jobs } from "./Jobs.tsx";
import { Menu } from "./Menu.tsx";
import { Message } from "./Message.tsx";
import { News } from "./News.tsx";
import { Sheet } from "./Sheet.tsx";
import { Shop } from "./Shop.tsx";

const ignoreTap = doubleTapFilter();

function dropDoubleTap(event: MouseEvent) {
  const onButton = (event.target as Element).closest("button") !== null;
  if (!ignoreTap(event.timeStamp, onButton)) return;
  event.preventDefault();
  event.stopPropagation();
}

export function App() {
  const game = useGame((s) => s.game);
  const playing = useGame((s) => s.screen === "game");
  const sheet = useGame((s) => s.sheet);
  useAutoplay();
  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      gameStore.getState().openSheet(null);
      gameStore.getState().select(null);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, []);
  if (!playing || !game) return <Menu />;
  return (
    <div className="game" onClickCapture={dropDoubleTap}>
      <BoardView game={game} />
      <div className="top">
        <Players game={game} />
        <Lists game={game} />
      </div>
      <div className="bottom">
        <Message game={game} />
        <TurnPlate game={game} />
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

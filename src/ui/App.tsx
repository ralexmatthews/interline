import { useEffect, type MouseEvent } from "react";
import { BoardView } from "../board/BoardView.tsx";
import { doubleTapFilter } from "../app/doubleTap.ts";
import { gameStore, useAutoplay, useGame } from "../app/useGame.ts";
import { Players, Satchel, TurnPlate } from "./Corners.tsx";
import { FinalScore } from "./FinalScore.tsx";
import { Info } from "./Info.tsx";
import { Menu } from "./Menu.tsx";
import { Message } from "./Message.tsx";
import { Sheet } from "./Sheet.tsx";
import { Tickets } from "./Tickets.tsx";
import { Workshop } from "./Workshop.tsx";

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
      <Players game={game} />
      <Satchel game={game} />
      <TurnPlate game={game} />
      <Message game={game} />
      {sheet === "tickets" && (
        <Sheet title="Tickets">
          <Tickets game={game} />
        </Sheet>
      )}
      {sheet === "workshop" && (
        <Sheet title="Upgrades">
          <Workshop game={game} />
        </Sheet>
      )}
      {sheet === "info" && (
        <Sheet title={game.round === 0 ? "Setting up" : `Round ${game.round}`}>
          <Info game={game} />
        </Sheet>
      )}
      {sheet === "score" && game.phase.kind === "gameOver" && (
        <Sheet title="Final score">
          <FinalScore game={game} winners={game.phase.winners} />
        </Sheet>
      )}
    </div>
  );
}

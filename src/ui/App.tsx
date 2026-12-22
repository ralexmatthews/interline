import { BoardView } from "../board/BoardView.tsx";
import { useAutoplay, useGame } from "../app/useGame.ts";
import { Menu } from "./Menu.tsx";
import { Panel } from "./Panel.tsx";
import { TopBar } from "./TopBar.tsx";

export function App() {
  const game = useGame((s) => s.game);
  const playing = useGame((s) => s.screen === "game");
  useAutoplay();
  if (!playing || !game) return <Menu />;
  return (
    <div className="game">
      <TopBar game={game} />
      <div className="board">
        <BoardView game={game} />
      </div>
      <Panel game={game} />
    </div>
  );
}

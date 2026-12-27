import { useAutoplay, useLocalGame, useNet } from "../app/useGame.ts";
import { NetError } from "./Connection.tsx";
import { Game } from "./Game.tsx";
import { Menu } from "./Menu.tsx";
import { Room } from "./Room.tsx";

function Here() {
  const game = useLocalGame((s) => s.game);
  const playing = useLocalGame((s) => s.screen === "game");
  return playing && game ? <Game game={game} /> : <Menu />;
}

export function App() {
  const route = useNet((s) => s.route);
  useAutoplay();
  return (
    <>
      {route.kind === "local" ? <Here /> : <Room route={route} />}
      <NetError />
    </>
  );
}

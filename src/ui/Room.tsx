import { useGame, useNet } from "../app/useGame.ts";
import type { OnlineRoute } from "../net/route.ts";
import { Connection, NoRoom, OldRoom } from "./Connection.tsx";
import { Game } from "./Game.tsx";
import { BigLobby, SeatLobby, TakeSeat } from "./Lobby.tsx";
import { Tv } from "./Tv.tsx";
import { useWakeLock } from "./useWakeLock.ts";

function Screen({ route }: { route: OnlineRoute }) {
  const room = useNet((s) => s.room);
  const game = useGame((s) => s.game);
  if (!room) return <NoRoom code={route.code} />;
  if (room.status === "incompatible") return <OldRoom code={room.code} />;
  if (route.kind === "tv")
    return game ? <Tv game={game} room={room} /> : <BigLobby room={room} />;
  if (!game) return <SeatLobby room={room} />;
  return room.you ? <Game game={game} /> : <TakeSeat room={room} />;
}

/** Everything a device shows while it is in an online room. */
export function Room({ route }: { route: OnlineRoute }) {
  const isIn = useNet((s) => s.room !== null);
  useWakeLock();
  return (
    <>
      <Screen route={route} />
      {isIn && <Connection />}
    </>
  );
}

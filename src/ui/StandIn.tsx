import { useEffect, useState } from "react";
import { net, useNet } from "../app/useGame.ts";
import type { GameState } from "../engine/index.ts";
import { STAND_IN_GRACE_MS } from "../net/protocol.ts";

/** Ready once the person has been gone for long enough. Give it a new `key` for
 * each time they are gone. */
function LetBotPlay(props: { seat: number; name: string; since: number }) {
  const { seat, name, since } = props;
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const wait = since + STAND_IN_GRACE_MS - Date.now();
    const timer = setTimeout(() => setReady(true), wait);
    return () => clearTimeout(timer);
  }, [since]);
  if (!ready) return null;
  return (
    <button
      onClick={() => net.getState().send({ t: "standIn", seat, on: true })}
    >
      Let a bot play for {name}
    </button>
  );
}

/** When the game waits for someone who is gone, or a bot plays for the person
 * looking. */
export function StandIn({ game }: { game: GameState }) {
  const room = useNet((s) => s.room);
  const awaySince = useNet((s) => s.awaySince);
  const mayDecide = useNet((s) => s.role !== "view");
  if (!room || room.status !== "playing") return null;
  const mine = room.you?.seat;
  if (mine !== undefined && room.seats[mine]?.standIn)
    return (
      <div className="plate message finish">
        A bot is playing for you.{" "}
        <button
          onClick={() =>
            net.getState().send({ t: "standIn", seat: mine, on: false })
          }
        >
          Play myself
        </button>
      </div>
    );
  const seat = game.current;
  const { name, connected, standIn } = room.seats[seat]!;
  const since = awaySince[seat];
  if (connected || standIn || seat === mine || since === undefined) return null;
  return (
    <div className="plate message finish">
      It is {name}'s turn, but they are not connected.{" "}
      {mayDecide && (
        <LetBotPlay key={since} seat={seat} name={name} since={since} />
      )}
    </div>
  );
}

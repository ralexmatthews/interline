import { useEffect } from "react";
import { net, useNet } from "../app/useGame.ts";
import type { CloseReason } from "../net/client.ts";

/** Why the connection stays closed, and what to do about it. */
function closedBy(
  reason: CloseReason | null,
  isTv: boolean,
): [text: string, verb: string, press: () => void] {
  const { resume, leave } = net.getState();
  switch (reason) {
    case "superseded":
      return [
        isTv
          ? "This room is open on another screen."
          : "Your seat is open in another place.",
        "Use it here",
        resume,
      ];
    case "no_room":
      return ["There is no such room.", "Back to the menu", leave];
    case "proto_mismatch":
      return [
        "There is a newer version of the game.",
        "Reload",
        () => location.reload(),
      ];
    default:
      return ["The connection was lost.", "Try again", resume];
  }
}

/** Shown over the game while it is not connected. */
export function Connection() {
  const connection = useNet((s) => s.connection);
  const closed = useNet((s) => s.closed);
  const isTv = useNet((s) => s.route.kind === "tv");
  if (connection === "open") return null;
  if (connection !== "closed")
    return (
      <p className="plate connection" role="status">
        Connecting again…
      </p>
    );
  const [text, verb, press] = closedBy(closed, isTv);
  return (
    <div className="plate connection" role="alert">
      {text} <button onClick={press}>{verb}</button>
    </div>
  );
}

/** In place of a room that is not there yet, or not at all. */
export function NoRoom({ code }: { code: string }) {
  const connection = useNet((s) => s.connection);
  const closed = useNet((s) => s.closed);
  const isTv = useNet((s) => s.route.kind === "tv");
  const { leave } = net.getState();
  const [text, verb, press] = closedBy(closed, isTv);
  return (
    <main className="menu">
      <h1>Room {code}</h1>
      {connection === "closed" ? (
        <>
          <p>{text}</p>
          <div className="row">
            <button className="primary" onClick={press}>
              {verb}
            </button>
            {press !== leave && (
              <button onClick={leave}>Back to the menu</button>
            )}
          </div>
        </>
      ) : (
        <>
          <p>Connecting…</p>
          <div className="row">
            <button onClick={leave}>Back to the menu</button>
          </div>
        </>
      )}
    </main>
  );
}

/** For a room from before an update of the rules or the map. */
export function OldRoom({ code }: { code: string }) {
  return (
    <main className="menu">
      <h1>Room {code}</h1>
      <p>
        This game was started in an older version, and the rules or the map have
        changed since. It cannot go on.
      </p>
      <div className="row">
        <button className="primary" onClick={net.getState().leave}>
          Back to the menu
        </button>
      </div>
    </main>
  );
}

const SHOWN = 4000;

/** Why something just asked for did not happen. */
export function NetError() {
  const error = useNet((s) => s.error);
  useEffect(() => {
    if (error === null) return;
    const timer = setTimeout(net.getState().clearError, SHOWN);
    return () => clearTimeout(timer);
  }, [error]);
  if (error === null) return null;
  return (
    <p className="plate message notice error" role="alert">
      {error}
    </p>
  );
}

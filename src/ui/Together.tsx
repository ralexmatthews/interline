import { useState, useSyncExternalStore } from "react";
import { net, useNet } from "../app/useGame.ts";
import {
  isRoomCode,
  normalizeRoomCode,
  ROOM_CODE_LENGTH,
} from "../net/codes.ts";

const watchOnline = (changed: () => void) => {
  window.addEventListener("online", changed);
  window.addEventListener("offline", changed);
  return () => {
    window.removeEventListener("online", changed);
    window.removeEventListener("offline", changed);
  };
};

export function RoomCodeForm() {
  const [code, setCode] = useState("");
  return (
    <form
      className="row"
      onSubmit={(event) => {
        event.preventDefault();
        net.getState().open({ kind: "seat", code });
      }}
    >
      <input
        className="code"
        aria-label="Room code"
        placeholder="Code"
        autoCapitalize="characters"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        value={code}
        onChange={(event) =>
          setCode(
            normalizeRoomCode(event.target.value).slice(0, ROOM_CODE_LENGTH),
          )
        }
      />
      <button disabled={!isRoomCode(code)}>Join</button>
    </form>
  );
}

/** The part of the menu that leads to an online game. */
export function Together() {
  const last = useNet((s) => s.last);
  const online = useSyncExternalStore(watchOnline, () => navigator.onLine);
  const [making, setMaking] = useState(false);
  const { host, open, forgetLast } = net.getState();
  const make = async (as: "tv" | "phones") => {
    setMaking(true);
    await host(as);
    setMaking(false);
  };
  return (
    <section>
      <h2>Play together</h2>
      <p className="quiet">
        Everyone plays on their own phone. A TV or a laptop can show the map for
        all to see.
      </p>
      {!online && <p className="warning">This needs a connection.</p>}
      {last && (
        <div className="row">
          <button className="primary wide" onClick={() => open(last)}>
            Back to room {last.code}
          </button>
          <button aria-label="Forget this room" onClick={forgetLast}>
            ×
          </button>
        </div>
      )}
      <div className="row">
        <button
          className="wide"
          disabled={making || !online}
          onClick={() => make("phones")}
        >
          Phones only
        </button>
        <button
          className="wide"
          disabled={making || !online}
          onClick={() => make("tv")}
        >
          Host on this screen
        </button>
      </div>
      <RoomCodeForm />
    </section>
  );
}

import { useState } from "react";
import { net, useNet } from "../app/useGame.ts";
import { normalizeDigits } from "../net/codes.ts";
import {
  HOST_CODE_DIGITS,
  SEAT_CODE_DIGITS,
  type RoomView,
} from "../net/protocol.ts";

/** Without the "https://", for typing it in. */
export const addressOf = ({ code }: RoomView): string =>
  `${location.host}/r/${code}`;

export const linkTo = (room: RoomView): string =>
  `${location.protocol}//${addressOf(room)}`;

/** Through whatever the phone sends links with, or else to paste. */
export function SendLink({ room }: { room: RoomView }) {
  const [copied, setCopied] = useState(false);
  const shares = "share" in navigator;
  // Browsers only have these at a secure address.
  if (!shares && !("clipboard" in navigator)) return null;
  const send = async () => {
    const url = linkTo(room);
    try {
      if (shares) return await navigator.share({ title: "Interline", url });
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      // Closed without sending it.
    }
  };
  return (
    <button onClick={send}>
      {shares ? "Send the link" : copied ? "Link copied" : "Copy the link"}
    </button>
  );
}

/** Takes a place in the room back with its code. */
export function ReclaimForm({ place }: { place: "seat" | "host" }) {
  const [code, setCode] = useState("");
  const digits = place === "seat" ? SEAT_CODE_DIGITS : HOST_CODE_DIGITS;
  return (
    <form
      className="row"
      onSubmit={(event) => {
        event.preventDefault();
        net.getState().send({
          t: place === "seat" ? "reclaimSeat" : "reclaimHost",
          rejoinCode: code,
        });
        setCode("");
      }}
    >
      <input
        className="code"
        aria-label={place === "seat" ? "Seat code" : "Host code"}
        placeholder={`${digits} digits`}
        inputMode="numeric"
        autoComplete="off"
        value={code}
        onChange={(event) =>
          setCode(normalizeDigits(event.target.value).slice(0, digits))
        }
      />
      <button disabled={code.length < digits}>
        {place === "seat" ? "Take my seat" : "Be the host"}
      </button>
    </form>
  );
}

/** Every person's seat code, once asked for. */
export function SeatCodes({ room }: { room: RoomView }) {
  const codes = useNet((s) => s.codes);
  if (!codes)
    return (
      <button onClick={() => net.getState().send({ t: "revealCodes" })}>
        Show everyone's seat code
      </button>
    );
  return (
    <ul>
      {room.seats.map(
        ({ name }, seat) =>
          codes[seat] && (
            <li key={seat}>
              {name}'s seat code <b>{codes[seat]}</b>
            </li>
          ),
      )}
    </ul>
  );
}

/** What it takes to come back on another device. */
export function RoomCodes() {
  const room = useNet((s) => s.room);
  if (!room?.you) return null;
  return (
    <section className="codes">
      <dl>
        <div>
          <dt>Room</dt>
          <dd>{room.code}</dd>
        </div>
        <div>
          <dt>Your seat</dt>
          <dd>{room.you.rejoinCode}</dd>
        </div>
        {room.tv && (
          <div>
            <dt>Host</dt>
            <dd>{room.hostRejoinCode}</dd>
          </div>
        )}
      </dl>
      <p className="quiet">
        To go on with another phone, join the room there and enter your seat
        code. {room.tv && "The host code does the same for the big screen. "}
        If you leave, your seat stays yours.
      </p>
      {!room.tv && <SeatCodes room={room} />}
    </section>
  );
}

import { useState } from "react";
import { lastName, net, useNet } from "../app/useGame.ts";
import { MAX_PLAYERS, MIN_PLAYERS } from "../engine/index.ts";
import { leaderOf } from "../net/leader.ts";
import {
  MAX_NAME_LENGTH,
  seatPlayerId,
  type RoomView,
} from "../net/protocol.ts";
import { addressOf, linkTo, ReclaimForm, SendLink } from "./Codes.tsx";
import { playerColor } from "./colors.ts";
import { Qr } from "./Qr.tsx";

/** In turn order. */
function Seats(props: {
  room: RoomView;
  /** With buttons to remove people. */
  leads?: boolean;
}) {
  const { room, leads } = props;
  if (room.seats.length === 0)
    return <p className="quiet">Nobody is here yet.</p>;
  return (
    <ol className="seats">
      {room.seats.map(({ name, kind, connected }, seat) => (
        <li key={seat}>
          <span
            className="chip"
            style={{ background: playerColor(seatPlayerId(seat)) }}
          />
          <strong>{name}</strong>
          {kind === "bot" && <small>Bot</small>}
          {!connected && <small>Away</small>}
          {seat === room.you?.seat && <small>You</small>}
          {leads && seat !== room.you?.seat && (
            <button
              aria-label={`Remove ${name}`}
              onClick={() =>
                net.getState().send({ t: "removeSeat", seat, rev: room.rev })
              }
            >
              ×
            </button>
          )}
        </li>
      ))}
    </ol>
  );
}

const Leave = () => (
  <button onClick={net.getState().leave}>Back to the menu</button>
);

function waiting({ tv, hostConnected, seats }: RoomView): string | null {
  if (!tv) {
    const leader = seats[leaderOf(seats)];
    return leader ? `The game starts when ${leader.name} is ready.` : null;
  }
  return hostConnected
    ? "The game starts when the host is ready."
    : "The host's screen is not connected.";
}

/** For whoever runs the lobby. */
function Setup({ room: { seats } }: { room: RoomView }) {
  const { send } = net.getState();
  const missing =
    seats.length < MIN_PLAYERS
      ? `It takes ${MIN_PLAYERS} to play.`
      : seats.every(({ kind }) => kind === "bot")
        ? "At least one person has to join."
        : null;
  return (
    <>
      <div className="row">
        <button
          disabled={seats.length >= MAX_PLAYERS}
          onClick={() => send({ t: "addBot" })}
        >
          Add a bot
        </button>
        <button
          className="primary wide"
          disabled={missing !== null}
          onClick={() => send({ t: "start" })}
        >
          Start
        </button>
      </div>
      {missing && <p className="quiet">{missing}</p>}
    </>
  );
}

const JoinCode = ({ room }: { room: RoomView }) => (
  <Qr text={linkTo(room)} label={`Code to join room ${room.code}`} />
);

/** The big screen before the game: how to join, and who has. */
export function BigLobby({ room }: { room: RoomView }) {
  const isHost = useNet((s) => s.role === "host");
  const { seats, code, tv } = room;
  return (
    <main className="menu big">
      <h1>Interline</h1>
      <div className="halves">
        <section className="invite">
          <JoinCode room={room} />
          <p>
            Scan this with your phone, or go to <b>{addressOf(room)}</b>
          </p>
          <p className="room-code">{code}</p>
        </section>
        <section>
          <h2>
            Players <small>{`${seats.length} of ${MAX_PLAYERS}`}</small>
          </h2>
          <Seats room={room} leads={isHost} />
          {isHost ? (
            <>
              <Setup room={room} />
              <p className="quiet">
                Host code <b>{room.hostRejoinCode}</b>. Write it down, or see it
                on any player's phone, to go on if this screen closes.
              </p>
            </>
          ) : (
            <>
              <p>{waiting(room)}</p>
              {tv && (
                <>
                  <p className="quiet">Is this the host's screen?</p>
                  <ReclaimForm place="host" />
                </>
              )}
            </>
          )}
          <Leave />
        </section>
      </div>
    </main>
  );
}

function NameForm(props: {
  name: string;
  /** What the button says. */
  verb: string;
  save: (name: string) => void;
}) {
  const [name, setName] = useState(props.name);
  const trimmed = name.trim();
  return (
    <form
      className="row"
      onSubmit={(event) => {
        event.preventDefault();
        lastName.set(trimmed);
        props.save(trimmed);
      }}
    >
      <input
        aria-label="Your name"
        placeholder="Your name"
        autoComplete="nickname"
        maxLength={MAX_NAME_LENGTH}
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <button className="primary" disabled={!trimmed}>
        {props.verb}
      </button>
    </form>
  );
}

/** A phone before the game, with a seat or on its way to one. */
export function SeatLobby({ room }: { room: RoomView }) {
  const { send } = net.getState();
  const { you, seats, code, tv } = room;
  const mine = you && seats[you.seat];
  const leads = !tv && you !== null && you.seat === leaderOf(seats);
  const full = seats.length >= MAX_PLAYERS;
  return (
    <main className="menu">
      <h1>Room {code}</h1>
      {mine ? (
        <section>
          <h2>You are in</h2>
          <NameForm
            key={mine.name}
            name={mine.name}
            verb="Rename"
            save={(name) => send({ t: "rename", name })}
          />
        </section>
      ) : full ? (
        <p>All {MAX_PLAYERS} seats are taken.</p>
      ) : (
        <section>
          <h2>Join the game</h2>
          <NameForm
            name={lastName.get()}
            verb="Join"
            save={(name) => send({ t: "join", name })}
          />
        </section>
      )}
      <section>
        <h2>Players</h2>
        <Seats room={room} leads={leads} />
        {leads ? (
          <Setup room={room} />
        ) : (
          <p className="quiet">{waiting(room)}</p>
        )}
      </section>
      {!tv && mine && !full && (
        <section>
          <h2>Ask others to join</h2>
          <div className="ask">
            <JoinCode room={room} />
            <div>
              <p className="room-code">{code}</p>
              <p className="quiet">
                Scan this, or enter the code at {location.host}
              </p>
              <SendLink room={room} />
            </div>
          </div>
        </section>
      )}
      <div className="row">
        {mine && (
          <button onClick={() => send({ t: "leaveSeat" })}>
            Give up my seat
          </button>
        )}
        <Leave />
      </div>
    </main>
  );
}

/** A phone without a seat, once the game has started. */
export function TakeSeat({ room }: { room: RoomView }) {
  return (
    <main className="menu">
      <h1>Room {room.code}</h1>
      <section>
        <p>
          This game has started. If one of these is your seat, enter its code.{" "}
          {room.tv
            ? "The host can show it: tap the room's name on the big screen."
            : "Anyone who plays can show it: tap the players at the top of the map."}
        </p>
        <Seats room={room} />
        <ReclaimForm place="seat" />
      </section>
      <div className="row">
        <button
          onClick={() => net.getState().open({ kind: "tv", code: room.code })}
        >
          Just watch
        </button>
        <Leave />
      </div>
    </main>
  );
}

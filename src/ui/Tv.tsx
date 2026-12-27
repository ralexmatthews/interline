import { useState } from "react";
import { net, useGame, useNet } from "../app/useGame.ts";
import { BoardView } from "../board/BoardView.tsx";
import { distance } from "../data/highwayMap.ts";
import { highwaysOf, type GameState, type Player } from "../engine/index.ts";
import type { RoomView, SeatView } from "../net/protocol.ts";
import { addressOf, ReclaimForm } from "./Codes.tsx";
import { playerColor } from "./colors.ts";
import { ShowScore } from "./Corners.tsx";
import { money, plural } from "./describe.ts";
import { FinalScore } from "./FinalScore.tsx";
import { Message } from "./Message.tsx";
import { News } from "./News.tsx";
import { Sheet } from "./Sheet.tsx";

/** For the host: what it takes to get anyone back in. */
function RoomPanel({ room }: { room: RoomView }) {
  const isHost = useNet((s) => s.role === "host");
  const codes = useNet((s) => s.codes);
  const { send, leave } = net.getState();
  return (
    <div className="plate room-panel">
      <p>
        Phones join at <b>{addressOf(room)}</b>
      </p>
      {isHost ? (
        <>
          <p>
            Host code <b>{room.hostRejoinCode}</b>
          </p>
          {codes ? (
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
          ) : (
            <button onClick={() => send({ t: "revealCodes" })}>
              Show everyone's seat code
            </button>
          )}
        </>
      ) : (
        <>
          <p className="quiet">Is this the host's screen?</p>
          <ReclaimForm place="host" />
        </>
      )}
      <button onClick={leave}>Back to the menu</button>
    </div>
  );
}

const stateOf = ({ kind, connected, standIn }: SeatView): string | null =>
  standIn
    ? "a bot is playing"
    : connected
      ? null
      : kind === "human"
        ? "away"
        : null;

function Ticket(props: {
  game: GameState;
  player: Player;
  seat: SeatView;
  current: boolean;
}) {
  const { game, player, seat, current } = props;
  const { id, name, at, job, runTo, cash } = player;
  const goal = job?.to ?? runTo;
  const state = stateOf(seat);
  return (
    <li
      className="plate ticket"
      data-current={current}
      style={{ ["--mine" as string]: playerColor(id) }}
    >
      <span className="who">
        <i className="chip" style={{ background: playerColor(id) }} />
        <strong>{name}</strong>
        {state && <small>{state}</small>}
      </span>
      <span className="has">
        <b>{money(cash)}</b>
        <small>{plural(highwaysOf(game, id).length, "highway")}</small>
      </span>
      {goal && at && (
        <span className="load">
          → {goal}
          <small>
            {plural(distance(at, goal), "dot")}
            {job ? `, ${money(job.pay)}` : ", cannonball"}
          </small>
        </span>
      )}
    </li>
  );
}

/** The game on a screen for everyone: the map, and what all players have.
 * Nothing on it plays. */
export function Tv({ game, room }: { game: GameState; room: RoomView }) {
  const [open, setOpen] = useState(false);
  const sheet = useGame((s) => s.sheet);
  const over = game.phase.kind === "gameOver";
  return (
    <div className="game tv">
      <BoardView game={game} everyone />
      <div className="top">
        <div className="room">
          <button
            className="plate"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            Room {room.code}
          </button>
          {open && <RoomPanel room={room} />}
        </div>
      </div>
      <aside>
        <p className="plate day">
          {game.day === 0 ? "Setting up" : `Day ${game.day}`}
        </p>
        <ol>
          {game.players.map((player, seat) => (
            <Ticket
              key={player.id}
              game={game}
              player={player}
              seat={room.seats[seat]!}
              current={!over && seat === game.current}
            />
          ))}
        </ol>
      </aside>
      <div className="bottom">
        <Message game={game} everyone />
        {over && sheet === null && <ShowScore />}
      </div>
      {game.phase.kind === "gameOver" && sheet === "score" && (
        <Sheet title="Final score">
          <FinalScore game={game} winners={game.phase.winners} />
        </Sheet>
      )}
      <News game={game} />
    </div>
  );
}

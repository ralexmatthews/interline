import { useState } from "react";
import { useStore } from "zustand";
import type { BotStyle } from "../bots/styles.ts";
import { BOT_NAMES, newBot } from "../app/newBot.ts";
import { applyUpdate, update } from "../app/update.ts";
import { lastName, localGame, useLocalGame } from "../app/useGame.ts";
import { DEFAULT_RULES, MAX_PLAYERS, MIN_PLAYERS } from "../engine/index.ts";
import { MAX_NAME_LENGTH } from "../net/protocol.ts";
import { playerColor } from "./colors.ts";
import { money } from "./describe.ts";
import { Together } from "./Together.tsx";

const FIRST_BOTS = 3;

type Seat = { key: number; name: string; bot: BotStyle | null };

function firstSeats(): Seat[] {
  const seats: Seat[] = [{ key: 0, name: lastName.get(), bot: null }];
  for (let key = 1; key <= FIRST_BOTS; key++)
    seats.push({ key, ...newBot(seats.map(({ name }) => name)) });
  return seats;
}

function HowToPlay() {
  const { nightPrice, cannonballPrize, scorePerHighway } = DEFAULT_RULES;
  return (
    <details>
      <summary>How to play</summary>
      <ul>
        <li>
          Every city has a job. Drive there, take it, and haul it to its city
          for the pay. Everyone can see every job, and the first truck there
          gets it.
        </li>
        <li>
          Draw your route on the map, one highway at a time. Driving is free,
          but each night costs {money(nightPrice)}, paid to whoever owns that
          highway. On your own it is free.
        </li>
        <li>
          Once you have delivered your first job, you can buy one thing each
          night: a highway you stopped on, or in a city, an upgrade to drive
          further each day. It ends your driving for the day, and you sleep free
          on a highway you just bought.
        </li>
        <li>
          Once every highway is sold, anyone can race an empty truck between Los
          Angeles and New York. The first to make it wins{" "}
          {money(cannonballPrize)}, and the game ends that day.
        </li>
        <li>
          Your score is your cash plus {money(scorePerHighway)} for each
          highway.
        </li>
      </ul>
    </details>
  );
}

/** The way back to the saved game, or one that cannot be opened any more. */
function SavedGame({ refused }: { refused: string | null }) {
  const [deleting, setDeleting] = useState(false);
  const { resume, erase } = localGame.getState();
  if (deleting)
    return (
      <section>
        <p>Delete the saved game? You cannot get it back.</p>
        <div className="row">
          <button className="wide" onClick={() => setDeleting(false)}>
            Keep it
          </button>
          <button className="wide danger" onClick={erase}>
            Delete it
          </button>
        </div>
      </section>
    );
  return (
    <section>
      {refused && <p className="warning">{refused}</p>}
      <div className="row">
        {!refused && (
          <button className="primary wide" onClick={resume}>
            Back to the saved game
          </button>
        )}
        <button
          aria-label="Delete the saved game"
          onClick={() => setDeleting(true)}
        >
          {refused ? "Delete the saved game" : "×"}
        </button>
      </div>
      <p className="quiet">Starting a new game replaces it.</p>
    </section>
  );
}

export function Menu() {
  const saved = useLocalGame((s) => s.game);
  const refused = useLocalGame((s) => s.refused);
  const updateReady = useStore(update, (s) => s.ready);
  const [seats, setSeats] = useState(firstSeats);
  const { newGame } = localGame.getState();
  const change = (key: number, part: Partial<Seat>) =>
    setSeats(seats.map((s) => (s.key === key ? { ...s, ...part } : s)));
  const botFor = () => newBot(seats.map(({ name }) => name));
  /** A name someone typed stays. */
  const switchTo = (seat: Seat, who: string) => {
    if (who === "bot") {
      const { name, bot } = botFor();
      change(seat.key, { name: seat.name.trim() || name, bot });
    } else {
      const name = BOT_NAMES.includes(seat.name) ? "" : seat.name;
      change(seat.key, { name, bot: null });
    }
  };
  const defaultName = (i: number) => `Player ${i + 1}`;

  return (
    <main className="menu">
      <h1>Interline</h1>
      {updateReady && (
        <section>
          <button onClick={applyUpdate}>Update to the new version</button>
          {saved && (
            <p className="quiet">
              Some updates cannot open a game saved in an older version.
            </p>
          )}
        </section>
      )}
      {(saved || refused) && <SavedGame refused={refused} />}
      <section>
        <h2>New game</h2>
        <ol className="seats">
          {seats.map((seat, i) => (
            <li key={seat.key}>
              <span
                className="chip"
                style={{ background: playerColor(`p${i}`) }}
              />
              <input
                aria-label={`Name of seat ${i + 1}`}
                value={seat.name}
                placeholder={defaultName(i)}
                maxLength={MAX_NAME_LENGTH}
                onChange={(e) => change(seat.key, { name: e.target.value })}
              />
              <select
                aria-label={`Who plays seat ${i + 1}`}
                value={seat.bot ? "bot" : "person"}
                onChange={(e) => switchTo(seat, e.target.value)}
              >
                <option value="person">Person</option>
                <option value="bot">Bot</option>
              </select>
              <button
                aria-label={`Remove seat ${i + 1}`}
                disabled={seats.length <= MIN_PLAYERS}
                onClick={() => setSeats(seats.filter((s) => s !== seat))}
              >
                ×
              </button>
            </li>
          ))}
        </ol>
        <div className="row">
          <button
            disabled={seats.length >= MAX_PLAYERS}
            onClick={() => {
              const key = Math.max(...seats.map((s) => s.key)) + 1;
              setSeats([...seats, { key, ...botFor() }]);
            }}
          >
            Add a seat
          </button>
          <button
            className="primary"
            onClick={() => {
              const person = seats.find((seat) => seat.bot === null);
              if (person) lastName.set(person.name.trim());
              newGame(
                seats.map((seat, i) => ({
                  name: seat.name.trim() || defaultName(i),
                  bot: seat.bot,
                })),
              );
            }}
          >
            Start
          </button>
        </div>
      </section>
      <Together />
      <HowToPlay />
    </main>
  );
}

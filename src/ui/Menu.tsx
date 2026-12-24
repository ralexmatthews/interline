import { useState } from "react";
import { useStore } from "zustand";
import type { BotStyle } from "../bots/styles.ts";
import { BOT_NAMES, newBot } from "../app/newBot.ts";
import { applyUpdate, update } from "../app/update.ts";
import { gameStore, useGame } from "../app/useGame.ts";
import { playerColor } from "./colors.ts";

const MIN_SEATS = 2;
const MAX_SEATS = 6;

type Seat = { key: number; name: string; bot: BotStyle | null };

export function Menu() {
  const saved = useGame((s) => s.game);
  const refused = useGame((s) => s.refused);
  const updateReady = useStore(update, (s) => s.ready);
  const [seats, setSeats] = useState<Seat[]>([
    { key: 0, name: "", bot: null },
    { key: 1, name: "", bot: null },
  ]);
  const { newGame, resume } = gameStore.getState();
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
      {refused && (
        <p className="warning">
          {refused} It stays saved until you start a new game.
        </p>
      )}
      {saved && (
        <section>
          <button className="primary" onClick={resume}>
            Back to the saved game
          </button>
          <p className="quiet">Starting a new game replaces it.</p>
        </section>
      )}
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
                maxLength={14}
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
                disabled={seats.length <= MIN_SEATS}
                onClick={() => setSeats(seats.filter((s) => s !== seat))}
              >
                ×
              </button>
            </li>
          ))}
        </ol>
        <div className="row">
          <button
            disabled={seats.length >= MAX_SEATS}
            onClick={() => {
              const key = Math.max(...seats.map((s) => s.key)) + 1;
              setSeats([...seats, { key, ...botFor() }]);
            }}
          >
            Add a seat
          </button>
          <button
            className="primary"
            onClick={() =>
              newGame(
                seats.map((seat, i) => ({
                  name: seat.name.trim() || defaultName(i),
                  bot: seat.bot,
                })),
              )
            }
          >
            Start
          </button>
        </div>
      </section>
    </main>
  );
}

import { useState } from "react";
import { STYLES, type BotStyle } from "../bots/styles.ts";
import { gameStore, useGame } from "../app/useGame.ts";
import { playerColor } from "./colors.ts";

const MIN_SEATS = 2;
const MAX_SEATS = 6;
const STYLE_NAMES: Record<BotStyle, string> = {
  balanced: "Balanced",
  compact: "Compact",
  sprawler: "Sprawler",
  longHauler: "Long hauler",
  localLooper: "Local looper",
};

type Seat = { key: number; name: string; bot: BotStyle | null };

export function Menu() {
  const saved = useGame((s) => s.game);
  const refused = useGame((s) => s.refused);
  const [seats, setSeats] = useState<Seat[]>([
    { key: 0, name: "", bot: null },
    { key: 1, name: "", bot: null },
  ]);
  const { newGame, resume } = gameStore.getState();
  const change = (key: number, part: Partial<Seat>) =>
    setSeats(seats.map((s) => (s.key === key ? { ...s, ...part } : s)));
  const defaultName = ({ bot }: Seat, i: number) =>
    bot === null ? `Player ${i + 1}` : `${STYLE_NAMES[bot]} ${i + 1}`;

  return (
    <main className="menu">
      <h1>Rail game</h1>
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
                placeholder={defaultName(seat, i)}
                maxLength={14}
                onChange={(e) => change(seat.key, { name: e.target.value })}
              />
              <select
                aria-label={`Who plays seat ${i + 1}`}
                value={seat.bot ?? "person"}
                onChange={(e) => {
                  const { value } = e.target;
                  const bot = value === "person" ? null : (value as BotStyle);
                  change(seat.key, { bot });
                }}
              >
                <option value="person">Person</option>
                {(Object.keys(STYLES) as BotStyle[]).map((style) => (
                  <option key={style} value={style}>
                    Bot: {STYLE_NAMES[style]}
                  </option>
                ))}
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
              setSeats([...seats, { key, name: "", bot: "balanced" }]);
            }}
          >
            Add a seat
          </button>
          <button
            className="primary"
            onClick={() =>
              newGame(
                seats.map((seat, i) => ({
                  name: seat.name.trim() || defaultName(seat, i),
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

import { isBotTurn } from "../app/store.ts";
import { gameStore, useGame } from "../app/useGame.ts";
import type { GameState, TrainPosition } from "../engine/index.ts";
import { plural } from "./describe.ts";
import { TicketRow } from "./TicketRow.tsx";

const where = (position: TrainPosition): string =>
  position.at === "city"
    ? `In ${position.city}`
    : `${plural(position.left, "space")} from ${position.to}`;

export function TrainCards({ game }: { game: GameState }) {
  const selected = useGame((s) => s.train);
  const { trains } = game.players[game.current]!;
  const only = isBotTurn(game) ? "Train" : "Your train";
  return trains.map((train, i) => (
    <section
      key={i}
      className={trains.length > 1 && i === selected ? "train on" : "train"}
    >
      <button
        className="heading"
        aria-pressed={i === selected}
        onClick={() => gameStore.getState().selectTrain(i)}
      >
        <b>{trains.length > 1 ? `Train ${i + 1}` : only}</b>
        <span>{where(train.position)}</span>
      </button>
      <p className="quiet">
        {train.movesLeft} of {plural(train.speed, "move")} left,{" "}
        {train.tickets.length} of {plural(train.slots, "ticket slot")} used
      </p>
      {train.tickets.map((ticket) => (
        <TicketRow key={ticket.id} ticket={ticket} />
      ))}
    </section>
  ));
}

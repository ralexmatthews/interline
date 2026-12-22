import { useState } from "react";
import { gameStore, useGame } from "../app/useGame.ts";
import { nearestFirst, viewerOf } from "../app/view.ts";
import { lookAt } from "../board/look.ts";
import { boardOf, type GameState, type Ticket } from "../engine/index.ts";
import { money, plural } from "./describe.ts";

function Row(props: { game: GameState; ticket: Ticket; onOffer: boolean }) {
  const { game, ticket, onOffer } = props;
  const { cities } = boardOf(game);
  const viewer = viewerOf(game);
  const flagged = useGame((s) => s.flags[viewer] === ticket.id);
  const selected = useGame((s) => (viewer === game.current ? s.train : 0));
  const { select, flag, openSheet } = gameStore.getState();
  const show = () => {
    if (onOffer) flag(ticket.id);
    if (viewer === game.current) select({ kind: "ticket", ticket: ticket.id });
    openSheet(null);
    const { trains } = game.players[viewer]!;
    const carrying = trains.find((t) => t.tickets.includes(ticket));
    const { position } = carrying ?? trains[selected] ?? trains[0]!;
    const train = cities.get(
      position.at === "city" ? position.city : position.to,
    )!;
    lookAt([train, cities.get(ticket.from)!, cities.get(ticket.to)!]);
  };
  return (
    <li className="ticket">
      <button onClick={show}>
        <span>
          {ticket.from} to <strong>{ticket.to}</strong>
          <small>{plural(ticket.spaces, "space")}</small>
        </span>
        <b>{money(ticket.payout)}</b>
      </button>
      {flagged && (
        <button
          className="unflag"
          aria-label={`Take down the flag for ${ticket.from} to ${ticket.to}`}
          onClick={() => flag(null)}
        >
          Unflag
        </button>
      )}
    </li>
  );
}

function Mine({ game }: { game: GameState }) {
  const viewer = viewerOf(game);
  const flag = useGame((s) => s.flags[viewer] ?? null);
  const { trains } = game.players[viewer]!;
  const flagged = Object.values(game.offers)
    .flat()
    .find(({ id }) => id === flag);
  return (
    <>
      {trains.map(({ tickets, slots }, i) => (
        <section key={i}>
          <h3>
            {trains.length > 1 ? `On train ${i + 1}` : "On your train"},{" "}
            {tickets.length} of {slots}
          </h3>
          {tickets.length === 0 && (
            <p>Nothing yet. Tickets wait beside your train in their city.</p>
          )}
          <ul>
            {tickets.map((ticket) => (
              <Row
                key={ticket.id}
                game={game}
                ticket={ticket}
                onOffer={false}
              />
            ))}
          </ul>
        </section>
      ))}
      {flagged && (
        <section>
          <h3>Flagged to pick up</h3>
          <ul>
            <Row game={game} ticket={flagged} onOffer />
          </ul>
        </section>
      )}
    </>
  );
}

const distanceTo = (city: string, away: number) =>
  away === 0 ? `Here in ${city}` : `${city}, ${plural(away, "space")} away`;

function All({ game }: { game: GameState }) {
  const viewer = viewerOf(game);
  const selected = useGame((s) => s.train);
  const train = viewer === game.current ? selected : 0;
  return nearestFirst(game, train, viewer).map(({ city, away, tickets }) => (
    <section key={city}>
      <h3>{distanceTo(city, away)}</h3>
      <ul>
        {tickets.map((ticket) => (
          <Row key={ticket.id} game={game} ticket={ticket} onOffer />
        ))}
      </ul>
    </section>
  ));
}

export function Tickets({ game }: { game: GameState }) {
  const viewer = viewerOf(game);
  const carrying = game.players[viewer]!.trains.some((t) => t.tickets.length);
  const [tab, setTab] = useState<"mine" | "all">(carrying ? "mine" : "all");
  return (
    <>
      <div className="tabs">
        <button aria-pressed={tab === "mine"} onClick={() => setTab("mine")}>
          Yours
        </button>
        <button aria-pressed={tab === "all"} onClick={() => setTab("all")}>
          All, nearest first
        </button>
      </div>
      <div className="list">
        {tab === "mine" ? <Mine game={game} /> : <All game={game} />}
      </div>
    </>
  );
}

import { gameStore, useGame } from "../app/useGame.ts";
import { openOrders, viewerOf, type OpenOrder } from "../app/view.ts";
import { lookAt } from "../board/look.ts";
import { boardOf, type GameState } from "../engine/index.ts";
import { CargoIcon } from "./cargo.tsx";
import { money, plural } from "./describe.ts";

function Row({ game, open }: { game: GameState; open: OpenOrder }) {
  const { city, order, pay, away } = open;
  const { cargo, loads } = order;
  const where = away === 0 ? "Here" : `${plural(away, "space")} away`;
  const show = () => {
    const { select, openSheet } = gameStore.getState();
    // Someone else's turn is not theirs to plan.
    if (viewerOf(game) === game.current) select({ kind: "city", city });
    openSheet(null);
    lookAt([boardOf(game).cities.get(city)!]);
  };
  return (
    <li>
      <button
        className="order"
        aria-label={`${city} wants ${plural(loads, "load")} of ${cargo} for ${money(pay)}. ${where}.`}
        onClick={show}
      >
        <span>
          <strong>{city}</strong>
          <small>{where}</small>
        </span>
        <span className="loads">
          {Array.from({ length: loads }, (_, i) => (
            <CargoIcon key={i} cargo={cargo} />
          ))}
        </span>
        <b>{money(pay)}</b>
      </button>
    </li>
  );
}

/** Every city's order, the ones that can be filled first. */
export function Orders({ game }: { game: GameState }) {
  const viewer = viewerOf(game);
  const selected = useGame((s) => s.train);
  const train = viewer === game.current ? selected : 0;
  const orders = openOrders(game, train, viewer);
  const sections = [
    ["You have the cargo", orders.filter((o) => o.ready)],
    ["Nearest first", orders.filter((o) => !o.ready)],
  ] as const;
  return (
    <div className="list">
      {sections.map(
        ([title, rows]) =>
          rows.length > 0 && (
            <section key={title}>
              <h3>{title}</h3>
              <ul>
                {rows.map((open) => (
                  <Row key={open.city} game={game} open={open} />
                ))}
              </ul>
            </section>
          ),
      )}
    </div>
  );
}

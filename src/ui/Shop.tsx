import { useState } from "react";
import { isBotTurn } from "../app/store.ts";
import { gameStore, useGame } from "../app/useGame.ts";
import { forSale, viewerOf, type SaleOrder } from "../app/view.ts";
import { linesOf } from "../board/geometry.ts";
import { lookAt } from "../board/look.ts";
import { highwayAt, type HighwayId } from "../data/highwayMap.ts";
import {
  mayBuy,
  UPGRADES,
  upgradePrice,
  upgradeRange,
  type GameState,
} from "../engine/index.ts";
import { ActionButton } from "./ActionButton.tsx";
import { money, plural, UPGRADE_NAMES } from "./describe.ts";
import { Shield } from "./Shield.tsx";

const ORDERS: Record<SaleOrder, string> = {
  near: "Nearest",
  price: "By price",
  length: "By length",
};

function show(highway: HighwayId) {
  gameStore.getState().select({ kind: "highway", highway });
  lookAt(linesOf(highway).flat());
}

/** Keeps the buy button of what was picked in sight. */
const intoView = (row: HTMLElement | null) =>
  row?.scrollIntoView({ block: "nearest" });

/** Upgrades and unsold highways, and what can be bought right here. */
export function Shop({ game }: { game: GameState }) {
  const [order, setOrder] = useState<SaleOrder>("near");
  const selection = useGame((s) => s.selection);
  const player = game.players[viewerOf(game)]!;
  const early = !mayBuy(game.rules, player.delivered);
  const buying =
    game.phase.kind === "turn" &&
    !isBotTurn(game) &&
    !game.phase.bought &&
    !early;
  const picked = selection?.kind === "highway" ? selection.highway : null;
  const open = forSale(game, order).map((sale) => ({
    ...sale,
    ...highwayAt(sale.highway),
  }));
  const upgrades = UPGRADES.filter((u) => !player.upgrades.includes(u));
  return (
    <>
      <p className="quiet">
        {early && "You can buy once you have delivered your first job. "}
        Stop on a highway to buy it, or in a city for an upgrade: one thing a
        night. You have {money(player.cash)}.
      </p>
      <div className="list">
        {upgrades.map((upgrade) => {
          const price = upgradePrice(game.rules, upgrade);
          const face = (
            <>
              <span>
                <strong>{UPGRADE_NAMES[upgrade]}</strong>
                <small>
                  Drive {upgradeRange(game.rules, upgrade)} more dots a day,
                  from tomorrow
                </small>
              </span>
              <b>{money(price)}</b>
            </>
          );
          return buying ? (
            <ActionButton
              key={upgrade}
              game={game}
              action={{ type: "buyUpgrade", player: player.id, upgrade }}
            >
              {face}
            </ActionButton>
          ) : (
            <div key={upgrade} className="line">
              {face}
            </div>
          );
        })}
        <h3>
          {open.length > 0
            ? `${plural(open.length, "highway")} for sale. Each is worth ${money(game.rules.scorePerHighway)} at the end.`
            : "Every highway is sold."}
        </h3>
        {open.length > 1 && (
          <div className="tabs" role="group" aria-label="Order">
            {(Object.keys(ORDERS) as SaleOrder[]).map((each) => (
              <button
                key={each}
                aria-pressed={order === each}
                onClick={() => setOrder(each)}
              >
                {ORDERS[each]}
              </button>
            ))}
          </div>
        )}
        {open.map(({ highway, price, away, dots, meets }) => (
          <div
            key={highway}
            className="sale"
            ref={picked === highway ? intoView : undefined}
          >
            <button
              className="line"
              aria-pressed={picked === highway}
              onClick={() => show(highway)}
            >
              <Shield highway={highway} owner={null} />
              <small>
                {player.at !== null &&
                  (away === 0 ? "Right here, " : `${away} away, `)}
                {plural(dots, "dot")}, meets {meets.length}
              </small>
              <b>{money(price)}</b>
            </button>
            {picked === highway && buying && (
              <ActionButton
                game={game}
                action={{ type: "buyHighway", player: player.id, highway }}
              >
                Buy {highway} for {money(price)}
              </ActionButton>
            )}
          </div>
        ))}
      </div>
    </>
  );
}

import { useState } from "react";
import { isBotTurn } from "../app/table.ts";
import { gameStore, useGame, useViewer } from "../app/useGame.ts";
import { forSale, type SaleOrder } from "../app/view.ts";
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

/** Keeps what was picked in sight. */
const intoView = (row: HTMLElement | null) =>
  row?.scrollIntoView({ block: "nearest" });

/** Upgrades and unsold highways, and what can be bought right here. */
export function Shop({ game }: { game: GameState }) {
  const [order, setOrder] = useState<SaleOrder>("near");
  const selection = useGame((s) => s.selection);
  const viewer = useViewer();
  const player = game.players[viewer]!;
  const early = !mayBuy(game.rules, player.delivered);
  const buying =
    game.phase.kind === "turn" &&
    !isBotTurn(game) &&
    !game.phase.bought &&
    !early;
  const picked = selection?.kind === "highway" ? selection.highway : null;
  const open = forSale(game, order, viewer).map((sale) => ({
    ...sale,
    ...highwayAt(sale.highway),
  }));
  const isHere = ({ away }: { away: number }) =>
    player.at !== null && away === 0;
  const here = open.filter(isHere);
  const elsewhere = open.filter((sale) => !isHere(sale));
  const row = (sale: (typeof open)[number]) => {
    const { highway, price, away, dots, meets } = sale;
    if (buying && isHere(sale))
      return (
        <ActionButton
          key={highway}
          game={game}
          action={{ type: "buyHighway", player: player.id, highway }}
        >
          <span>
            <strong>Buy {highway}</strong>
            <small>
              {plural(dots, "dot")}, meets {meets.length}
            </small>
          </span>
          <b>{money(price)}</b>
        </ActionButton>
      );
    return (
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
            {away > 0 && `${away} away, `}
            {plural(dots, "dot")}, meets {meets.length}
          </small>
          <b>{money(price)}</b>
        </button>
      </div>
    );
  };
  const upgrades = UPGRADES.filter((u) => !player.upgrades.includes(u));
  return (
    <>
      <p className="quiet">
        {early && "You can buy once you have delivered your first job. "}
        You can buy a highway you are on, or in a city, an upgrade: one thing a
        night. Each highway is worth {money(game.rules.scorePerHighway)} at the
        end. You have {money(player.cash)}.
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
        {here.length > 0 && <h3>The highways you are on</h3>}
        {here.map(row)}
        <h3>
          {open.length === 0
            ? "Every highway is sold."
            : `${here.length > 0 ? "Elsewhere: " : ""}${plural(elsewhere.length, "highway")} for sale once you stop there`}
        </h3>
        {elsewhere.length > 1 && (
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
        {elsewhere.map(row)}
      </div>
    </>
  );
}

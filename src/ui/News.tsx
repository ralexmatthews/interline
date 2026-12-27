import { useEffect } from "react";
import type { News as Item } from "../app/shown.ts";
import { gameStore, useGame } from "../app/useGame.ts";
import type { GameState } from "../engine/index.ts";
import { playerColor } from "./colors.ts";
import { money, nameOf } from "./describe.ts";

/** How long it stays, in ms. app.css gets this too, for the fading. */
const SHOWN = 5000;

function textOf(news: Item, game: GameState): [title: string, more: string] {
  const prize = money(game.rules.cannonballPrize);
  switch (news.kind) {
    case "soldOut":
      return [
        "All roads are sold!",
        `The first cannonball run wins ${prize} and ends the game`,
      ];
    case "runStarted":
      return [
        `${nameOf(game, news.player)} started their run!`,
        `Reaching ${news.to} wins ${prize} and ends the game`,
      ];
    case "runFinished":
      return [
        `${nameOf(game, news.player)} finished their run!`,
        "The game ends with this day",
      ];
  }
}

function Words({ news, game }: { news: Item; game: GameState }) {
  useEffect(() => {
    const timer = setTimeout(gameStore.getState().nextNews, SHOWN);
    return () => clearTimeout(timer);
  }, []);
  const [title, more] = textOf(news, game);
  const color =
    news.kind === "soldOut" ? "var(--ink)" : playerColor(news.player);
  return (
    <div
      className="news"
      role="alert"
      style={{ color, ["--shown" as string]: `${SHOWN}ms` }}
    >
      <strong>{title}</strong>
      <span>{more}</span>
    </div>
  );
}

/** Large words over the board for a few seconds. The game goes on behind them,
 * and they cannot be tapped. */
export function News({ game }: { game: GameState }) {
  const news = useGame((s) => s.news[0]);
  if (!news) return null;
  // The key starts the time again for the next one.
  const key = news.kind === "soldOut" ? news.kind : news.kind + news.player;
  return <Words key={key} news={news} game={game} />;
}

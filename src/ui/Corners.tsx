import { isBotTurn, type Sheet } from "../app/store.ts";
import { gameStore, useGame } from "../app/useGame.ts";
import { viewerOf } from "../app/view.ts";
import type { GameState, Player } from "../engine/index.ts";
import { playerColor } from "./colors.ts";
import { money, plural } from "./describe.ts";
import { EndTurn } from "./EndTurn.tsx";
import { usePause } from "./usePause.ts";

const toggle = (sheet: Sheet) => {
  const store = gameStore.getState();
  store.openSheet(store.sheet === sheet ? null : sheet);
};

export function Players({ game }: { game: GameState }) {
  const viewer = viewerOf(game);
  const over = game.phase.kind === "gameOver";
  const seats = game.players.map((player, seat) => ({ player, seat }));
  const shown = [
    seats[viewer]!,
    ...seats.filter(({ seat }) => seat !== viewer),
  ];
  return (
    <button
      className="plate players"
      aria-label="Players, regions and log"
      onClick={() => toggle("info")}
    >
      {shown.map(({ player, seat }) => (
        <span
          key={player.id}
          className={seat === viewer ? "me" : "rival"}
          data-current={!over && seat === game.current}
          title={player.name}
        >
          <i className="chip" style={{ background: playerColor(player.id) }} />
          {seat === viewer && <span className="name">{player.name}</span>}
          <b>{money(player.cash)}</b>
        </span>
      ))}
    </button>
  );
}

export function Satchel({ game }: { game: GameState }) {
  const selected = useGame((s) => s.train);
  if (game.round === 0) return null;
  const viewer = viewerOf(game);
  const { trains } = game.players[viewer]!;
  const train = trains[viewer === game.current ? selected : 0] ?? trains[0]!;
  return (
    <button className="plate satchel" onClick={() => toggle("tickets")}>
      Tickets{" "}
      <b aria-label={`${train.tickets.length} of ${train.slots} carried`}>
        {train.tickets.length}/{train.slots}
      </b>
    </button>
  );
}

function ShowScore() {
  const ready = usePause();
  return (
    <button
      className="plate turn"
      disabled={!ready}
      onClick={() => toggle("score")}
    >
      Final score
    </button>
  );
}

function SkipAhead({ player }: { player: Player }) {
  const ready = usePause();
  return (
    <button
      className="plate turn"
      disabled={!ready}
      aria-label={`Skip ${player.name}'s turn`}
      onClick={() => gameStore.getState().skipBots()}
    >
      <i className="chip" style={{ background: playerColor(player.id) }} />
      Skip ahead
    </button>
  );
}

/** Bottom right: what is left to do, and ending the turn. */
export function TurnPlate({ game }: { game: GameState }) {
  const selected = useGame((s) => s.train);
  const player = game.players[game.current]!;
  if (game.phase.kind === "gameOver") return <ShowScore />;
  if (isBotTurn(game)) return <SkipAhead player={player} />;
  if (game.phase.kind !== "turn") return null;
  const train = player.trains[selected] ?? player.trains[0]!;
  const moves = player.trains.reduce((sum, t) => sum + t.movesLeft, 0);
  return (
    <EndTurn
      key={`${game.round} ${game.current}`}
      player={player.id}
      train={train}
      buildsLeft={game.phase.buildsLeft}
      done={moves === 0 && game.phase.buildsLeft === 0}
      left={`${plural(moves, "move")} and ${plural(game.phase.buildsLeft, "build")} left`}
    />
  );
}

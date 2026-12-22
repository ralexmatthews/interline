import { isBotTurn } from "../app/store.ts";
import { gameStore, useGame } from "../app/useGame.ts";
import type { GameState } from "../engine/index.ts";
import { CityPanel } from "./CityPanel.tsx";
import { playerColor } from "./colors.ts";
import { EndTurn } from "./EndTurn.tsx";
import { FinalScore } from "./FinalScore.tsx";
import { Log } from "./Log.tsx";
import { TicketPanel, TripPanel } from "./TripPanel.tsx";
import { TrackPanel } from "./TrackPanel.tsx";
import { TrainCards } from "./TrainCards.tsx";

function hint(game: GameState, chosen: boolean): string | null {
  if (chosen) return null;
  switch (game.phase.kind) {
    case "chooseHome":
      return "Tap a city to make it your home. Your train starts there.";
    case "starterTrack":
      return "Tap a dark track to place it. It must touch your home or your own track.";
    case "turn":
      return "Tap a city for its tickets, or a track to move or build.";
    case "gameOver":
      return null;
  }
}

function Selected({ game }: { game: GameState }) {
  const selection = useGame((s) => s.selection);
  switch (selection?.kind) {
    case "city":
      return <CityPanel game={game} city={selection.city} />;
    case "track":
      return <TrackPanel game={game} track={selection.track} />;
    case "ticket":
      return <TicketPanel game={game} id={selection.ticket} />;
    case "trip":
      return <TripPanel game={game} title={`Route to ${selection.city}`} />;
    default:
      return null;
  }
}

export function Panel({ game }: { game: GameState }) {
  const notice = useGame((s) => s.notice);
  const chosen = useGame((s) => s.selection !== null);
  const player = game.players[game.current]!;
  const bot = isBotTurn(game);
  const text = bot ? null : hint(game, chosen);
  if (game.phase.kind === "gameOver")
    return (
      <aside className="panel">
        <FinalScore game={game} winners={game.phase.winners} />
        <Selected game={game} />
        <Log game={game} />
      </aside>
    );
  return (
    <aside className="panel">
      <div className="whose" style={{ borderColor: playerColor(player.id) }}>
        <h2>{bot ? `${player.name} is playing` : `${player.name}'s turn`}</h2>
        {bot && (
          <button onClick={() => gameStore.getState().skipBots()}>Skip</button>
        )}
      </div>
      {text && <p className="hint">{text}</p>}
      {notice && (
        <p className="warning" role="status">
          {notice}
        </p>
      )}
      <Selected game={game} />
      {game.phase.kind === "turn" && <TrainCards game={game} />}
      {game.phase.kind === "turn" && !bot && (
        <EndTurn key={`${game.round} ${game.current}`} game={game} />
      )}
      <Log game={game} />
    </aside>
  );
}

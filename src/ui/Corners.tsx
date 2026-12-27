import type { Sheet } from "../app/shown.ts";
import { isBotTurn } from "../app/table.ts";
import { gameStore, useNet, usePlan, useViewer } from "../app/useGame.ts";
import { distance } from "../data/highwayMap.ts";
import { highwaysOf, type GameState, type Player } from "../engine/index.ts";
import { playerColor } from "./colors.ts";
import { money } from "./describe.ts";
import { AutoDrive, EndTurn } from "./EndTurn.tsx";
import { usePause } from "./usePause.ts";

const toggle = (sheet: Sheet) => {
  const store = gameStore.getState();
  store.openSheet(store.sheet === sheet ? null : sheet);
};

export function Players({ game }: { game: GameState }) {
  const viewer = useViewer();
  const online = useNet((s) => s.room?.seats);
  const over = game.phase.kind === "gameOver";
  const seats = game.players.map((player, seat) => ({ player, seat }));
  const shown = [
    seats[viewer]!,
    ...seats.filter(({ seat }) => seat !== viewer),
  ];
  return (
    <button
      className="plate players"
      aria-label="Players and log"
      onClick={() => toggle("info")}
    >
      {shown.map(({ player, seat }) => (
        <span
          key={player.id}
          className={seat === viewer ? "me" : "rival"}
          data-current={!over && seat === game.current}
          data-away={online?.[seat]?.connected === false}
          title={player.name}
        >
          <i className="chip" style={{ background: playerColor(player.id) }} />
          {seat === viewer && <span className="name">{player.name}</span>}
          <b>{money(player.cash)}</b>
          <small title="Highways owned">
            {highwaysOf(game, player.id).length}
          </small>
        </span>
      ))}
    </button>
  );
}

/** Top right: the job on board, and the way to the lists. */
export function Lists({ game }: { game: GameState }) {
  const { at, job, runTo } = game.players[useViewer()]!;
  const goal = job?.to ?? runTo;
  return (
    <div className="plate lists">
      {game.phase.kind !== "chooseStart" && (
        <button onClick={() => toggle("jobs")}>
          {goal && at ? (
            <>
              <span className="goal">→ {goal}</span>
              <small>{distance(at, goal)} dots</small>
            </>
          ) : (
            "Jobs"
          )}
        </button>
      )}
      <button onClick={() => toggle("shop")}>Shop</button>
    </div>
  );
}

export function ShowScore() {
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

function SkipAhead(props: {
  player: Player;
  /** Whose route auto drive could follow, if any. */
  planner: number | null;
}) {
  const { player, planner } = props;
  const ready = usePause();
  const { skipBots } = gameStore.getState();
  // Online there is no skipping, as everyone watches the same game.
  if (!skipBots)
    return (
      planner !== null && (
        <div className="plate turn">
          <AutoDrive seat={planner} />
        </div>
      )
    );
  const skip = (className?: string) => (
    <button className={className} disabled={!ready} onClick={skipBots}>
      <span>
        <i className="chip" style={{ background: playerColor(player.id) }} />
        Skip ahead
      </span>
    </button>
  );
  if (planner === null) return skip("plate turn");
  return (
    <div className="plate turn">
      <AutoDrive seat={planner} />
      {skip()}
    </div>
  );
}

/** Bottom right: driving, and ending the day. */
export function TurnPlate({ game }: { game: GameState }) {
  const plan = usePlan();
  const viewer = useViewer();
  const player = game.players[game.current]!;
  if (game.phase.kind === "gameOver") return <ShowScore />;
  if (isBotTurn(game)) {
    const planner = plan.length > 0 ? viewer : null;
    return <SkipAhead player={player} planner={planner} />;
  }
  if (game.phase.kind !== "turn") return null;
  return (
    <EndTurn key={`${game.day} ${game.current}`} game={game} plan={plan} />
  );
}

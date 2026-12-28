import { isBotTurn } from "../app/table.ts";
import { gameStore, useGame, useViewer } from "../app/useGame.ts";
import { distance } from "../data/highwayMap.ts";
import { highwaysOf, rangeWith, type GameState } from "../engine/index.ts";
import { playerColor } from "./colors.ts";
import { money, plural } from "./describe.ts";
import { Icon } from "./Icon.tsx";

/** How the person looking is doing. Opens the same for everyone. */
export function Status({ game }: { game: GameState }) {
  const viewer = useViewer();
  const seat = useGame((s) => s.seat);
  const { id, name, at, cash, job, runTo, upgrades } = game.players[viewer]!;
  const { phase, current, players } = game;
  const goal = job?.to ?? runTo;
  const left = phase.kind === "turn" && current === viewer ? phase.left : 0;
  // An upgrade bought today only counts from tomorrow.
  const range = Math.max(rangeWith(game.rules, upgrades), left);
  const shared =
    seat === null && players.filter(({ bot }) => bot === null).length > 1;
  const other = players[current]!;
  return (
    <button
      className="plate status"
      aria-label="Your status. Opens everyone's, and the log"
      style={{ ["--mine" as string]: playerColor(id) }}
      onClick={() => {
        const { sheet, openSheet } = gameStore.getState();
        openSheet(sheet === "info" ? null : "info");
      }}
    >
      <span>
        <i className="chip" style={{ background: playerColor(id) }} />
        {shared && <span className="name">{name}</span>}
        <b>{money(cash)}</b>
        <span className="owned" title="Highways owned">
          <Icon name="road" />
          {highwaysOf(game, id).length}
        </span>
        <span className="aside">
          {phase.kind === "gameOver" ? (
            "The end"
          ) : isBotTurn(game) ? (
            <>
              <i
                className="chip"
                style={{ background: playerColor(other.id) }}
              />
              {other.name}'s turn
            </>
          ) : phase.kind === "turn" ? (
            `${plural(left, "dot")} left`
          ) : (
            "Pick a city"
          )}
        </span>
      </span>
      {phase.kind !== "chooseStart" && (
        <span>
          <span className="goal">{goal ? `→ ${goal}` : "No job on board"}</span>
          {goal && at && (
            <span className="aside">
              {plural(distance(at, goal), "dot")} to go
            </span>
          )}
        </span>
      )}
      <span className="pips" aria-hidden="true">
        {Array.from({ length: range }, (_, i) => (
          <i key={i} data-used={i >= left} />
        ))}
      </span>
    </button>
  );
}

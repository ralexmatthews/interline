import { gameStore, useGame, usePlan, useViewer } from "../app/useGame.ts";
import type { Plan } from "../app/plan.ts";
import { isBotTurn } from "../app/table.ts";
import { tokensFor, type Selection } from "../app/tokens.ts";
import { distance } from "../data/highwayMap.ts";
import type { GameState } from "../engine/index.ts";
import { nameOf, plural } from "./describe.ts";
import { messageFor } from "./message.ts";
import { StandIn } from "./StandIn.tsx";

/** Whether to say something without being asked: why a tap did nothing, or what
 * was tapped if there is nothing to press there. */
function speaksUp(
  game: GameState,
  selection: Selection | null,
  plan: Plan,
  planning: boolean,
): boolean {
  if (selection?.kind === "trip") return false;
  if (selection) return tokensFor(game, selection, plan, planning).length === 0;
  if (isBotTurn(game)) return false;
  return game.phase.kind === "chooseStart" || (planning && plan.length === 0);
}

/** `everyone` is for a big screen, which is nobody's own. */
export function Message({
  game,
  everyone = false,
  always = everyone,
}: {
  game: GameState;
  /** Also shows hints and such, not only what needs saying. */
  always?: boolean;
  everyone?: boolean;
}) {
  const notice = useGame((s) => s.notice);
  const saveFailed = useGame((s) => s.saveFailed);
  const selection = useGame((s) => s.selection);
  const planning = useGame((s) => s.planning);
  const log = useGame((s) => s.log);
  const plan = usePlan();
  const seat = useGame((s) => s.seat);
  const viewer = useViewer();
  const speaks = always || speaksUp(game, selection, plan, planning);
  const text =
    notice ??
    (speaks
      ? messageFor(game, { selection, plan, planning, log, seat })
      : null);
  const over = game.phase.kind === "gameOver";
  // Nobody else can win the prize once someone has.
  const runners =
    over || game.finishedBy !== null
      ? []
      : game.players.filter(
          ({ runTo }, i) => runTo && (everyone || i !== viewer),
        );
  const lastDay = game.finishedBy !== null && !over;
  return (
    <div className="messages">
      {lastDay && (
        <button
          className="plate message finish"
          onClick={() => gameStore.getState().openSheet("info")}
        >
          {nameOf(game, game.finishedBy!)} finished a cannonball run. The game
          ends with this day.
        </button>
      )}
      {runners.map(({ id, name, at, runTo }) => (
        <p key={id} className="plate message finish">
          {name} is on a cannonball run: {plural(distance(at!, runTo!), "dot")}{" "}
          to {runTo}.
        </p>
      ))}
      <StandIn game={game} />
      {saveFailed && (
        <p className="plate message warning">
          This browser is not saving the game. Closing the page will lose it.
        </p>
      )}
      <div role="status">
        {text && (
          <p className={notice ? "plate message notice" : "plate message"}>
            {text}
          </p>
        )}
      </div>
    </div>
  );
}

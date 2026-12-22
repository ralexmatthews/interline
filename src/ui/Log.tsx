import { useGame } from "../app/useGame.ts";
import type { GameState } from "../engine/index.ts";
import { describeChange } from "./describe.ts";

const SHOWN = 80;

/** Newest first. */
export function Log({ game }: { game: GameState }) {
  const log = useGame((s) => s.log);
  if (log.length === 0) return null;
  return (
    <section className="log">
      <h4>Log</h4>
      <ul>
        {log
          .slice(-SHOWN)
          .toReversed()
          .map(({ id, change }) => (
            <li key={id} className={change.kind}>
              {describeChange(change, game)}
            </li>
          ))}
      </ul>
    </section>
  );
}

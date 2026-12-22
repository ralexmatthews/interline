import { useGame } from "../app/useGame.ts";
import type { GameState } from "../engine/index.ts";
import { describeChange, newestFirst } from "./describe.ts";

const SHOWN = 80;

export function Log({ game }: { game: GameState }) {
  const log = useGame((s) => s.log);
  if (log.length === 0) return null;
  return (
    <section className="log">
      <h3>What happened, newest first</h3>
      <ul>
        {newestFirst(log)
          .slice(0, SHOWN)
          .map(({ id, change }) => (
            <li key={id} className={change.kind}>
              {describeChange(change, game)}
            </li>
          ))}
      </ul>
    </section>
  );
}

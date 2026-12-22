import type { ReactNode } from "react";
import { gameStore } from "../app/useGame.ts";
import { checkAction, type Action, type GameState } from "../engine/index.ts";

/** Disabled, with the engine's reason, when the action is not allowed. */
export function ActionButton(props: {
  game: GameState;
  action: Action;
  children: ReactNode;
}) {
  const { game, action, children } = props;
  const error = checkAction(game, action);
  return (
    <div className="action">
      <button
        className="primary"
        disabled={error !== null}
        onClick={() => gameStore.getState().act(action)}
      >
        {children}
      </button>
      {error && <p className="quiet">{error.message}</p>}
    </div>
  );
}

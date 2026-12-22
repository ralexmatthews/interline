import { useEffect, useState } from "react";
import { gameStore } from "../app/useGame.ts";
import type { PlayerId, Train } from "../engine/index.ts";
import { playerColor } from "./colors.ts";
import { Icon } from "./Icon.tsx";

/** So a double click cannot end two people's turns. */
const PAUSE = 600;

/** Give it a new `key` each turn. */
export function EndTurn(props: {
  player: PlayerId;
  train: Train;
  buildsLeft: number;
  /** Nothing is left to use. */
  done: boolean;
  /** For screen readers. */
  left: string;
}) {
  const { player, train, buildsLeft, done, left } = props;
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), PAUSE);
    return () => clearTimeout(timer);
  }, []);
  const hammers = Math.max(1, buildsLeft);
  return (
    <button
      className={done ? "plate turn done" : "plate turn"}
      style={{ ["--mine" as string]: playerColor(player) }}
      disabled={!ready}
      aria-label={`End turn, ${left}`}
      onClick={() => gameStore.getState().act({ type: "endTurn", player })}
    >
      <span className="pips">
        {Array.from({ length: train.speed }, (_, i) => (
          <i key={i} data-used={i >= train.movesLeft} />
        ))}
      </span>
      <span className="hammers" data-used={buildsLeft === 0}>
        {Array.from({ length: hammers }, (_, i) => (
          <Icon key={i} name="hammer" />
        ))}
      </span>
      End turn
    </button>
  );
}

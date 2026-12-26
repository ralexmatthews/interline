import type { HighwayId } from "../data/highwayMap.ts";
import type { PlayerId } from "../engine/index.ts";
import { playerColor, roadColor } from "./colors.ts";

/** A highway's name, in its owner's color. */
export function Shield(props: { highway: HighwayId; owner: PlayerId | null }) {
  const { highway, owner } = props;
  return (
    <span
      className={owner === null ? "shield" : "shield owned"}
      style={
        owner === null
          ? { borderColor: roadColor(highway) }
          : { background: playerColor(owner) }
      }
    >
      {highway}
    </span>
  );
}

import type { Board, TrackId } from "../data/railMap.ts";
import { ownerOf, type GameState } from "../engine/index.ts";
import { GROUND, INK, playerColor, UNBUILT } from "../ui/colors.ts";
import { dotsOf, endsOf } from "./geometry.ts";
import { Spot, Stroke } from "./shapes.tsx";
import { LAYER } from "./space.ts";

export function Tracks(props: {
  board: Board;
  game: GameState;
  /** Starter tracks that can be placed now. */
  open: ReadonlySet<TrackId>;
  selected: TrackId | null;
}) {
  const { board, game, open, selected } = props;
  return [...board.tracks.values()].map((track) => {
    const [from, to] = endsOf(board, track);
    const owner = ownerOf(game, track.id);
    const color =
      owner !== null ? playerColor(owner) : open.has(track.id) ? INK : UNBUILT;
    const width = owner !== null ? 5 : open.has(track.id) ? 2.6 : 1.6;
    return (
      <group key={track.id}>
        {track.id === selected && (
          <Stroke
            from={from}
            to={to}
            width={13}
            color="#ffffff"
            height={LAYER.highlight + 0.002}
          />
        )}
        <Stroke
          from={from}
          to={to}
          width={width}
          color={color}
          height={LAYER.track}
        />
        {dotsOf(board, track).map((dot, i) => (
          <group key={i}>
            <Spot at={dot} size={3.4} color={color} height={LAYER.dot} />
            <Spot at={dot} size={2} color={GROUND} height={LAYER.dot + 0.001} />
          </group>
        ))}
      </group>
    );
  });
}

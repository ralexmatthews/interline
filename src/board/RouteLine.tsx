import type { Board, CityId } from "../data/railMap.ts";
import type { TripRoute } from "../engine/index.ts";
import { ACCENT } from "../ui/colors.ts";
import { Spot, Stroke } from "./shapes.tsx";
import { LAYER, PIECES } from "./space.ts";

const WIDTH = 14 * PIECES;

/** Lights up the way under the track. */
export function RouteLine(props: {
  board: Board;
  route: TripRoute;
  stops: CityId[];
}) {
  const { board, route, stops } = props;
  return (
    <group>
      {route.steps.map(({ track, from, to }, i) => (
        <Stroke
          key={`${track} ${i}`}
          from={board.cities.get(from)!}
          to={board.cities.get(to)!}
          width={WIDTH}
          color={ACCENT}
          height={LAYER.highlight}
        />
      ))}
      {stops.map((city) => (
        <Spot
          key={city}
          at={board.cities.get(city)!}
          size={13 * PIECES}
          color={ACCENT}
          height={LAYER.ring}
        />
      ))}
    </group>
  );
}

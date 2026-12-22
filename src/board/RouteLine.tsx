import type { Board, CityId } from "../data/railMap.ts";
import type { TripRoute } from "../engine/index.ts";
import { INK } from "../ui/colors.ts";
import { Dashes, Spot, Stroke } from "./shapes.tsx";
import { LAYER } from "./space.ts";

const WIDTH = 11;

/** Dashed where the track is not built yet. */
export function RouteLine(props: {
  board: Board;
  route: TripRoute;
  stops: CityId[];
}) {
  const { board, route, stops } = props;
  return (
    <group>
      {route.steps.map(({ track, from, to, owner }, i) => {
        const Shape = owner === null ? Dashes : Stroke;
        return (
          <Shape
            key={`${track} ${i}`}
            from={board.cities.get(from)!}
            to={board.cities.get(to)!}
            width={WIDTH}
            color={INK}
            height={LAYER.highlight}
          />
        );
      })}
      {stops.map((city) => (
        <Spot
          key={city}
          at={board.cities.get(city)!}
          size={15}
          shape="ring"
          color={INK}
          height={LAYER.ring + 0.002}
        />
      ))}
    </group>
  );
}

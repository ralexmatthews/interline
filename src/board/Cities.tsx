import { useMemo } from "react";
import type { Board, CityId } from "../data/railMap.ts";
import type { GameState } from "../engine/index.ts";
import { GROUND, INK, playerColor } from "../ui/colors.ts";
import { CITY_SIZE, LABEL_HEIGHT, labelSpots } from "./geometry.ts";
import { Spot, Words } from "./shapes.tsx";
import { LAYER } from "./space.ts";

export function Cities(props: {
  board: Board;
  game: GameState;
  /** Homes that can be chosen now. */
  open: ReadonlySet<CityId>;
  selected: CityId | null;
}) {
  const { board, game, open, selected } = props;
  const labels = useMemo(() => labelSpots(board), [board]);
  return [...board.cities.values()].map((city) => {
    const { id, isCapital } = city;
    const home = game.players.find((p) => p.home === id);
    const label = labels.get(id)!;
    return (
      <group key={id}>
        {id === selected && (
          <Spot at={city} size={14} color="#ffffff" height={LAYER.ring} />
        )}
        {(home || open.has(id)) && (
          <Spot
            at={city}
            size={home ? 10 : 9}
            shape="ring"
            color={home ? playerColor(home.id) : INK}
            height={LAYER.ring + 0.001}
          />
        )}
        <Spot
          at={city}
          size={isCapital ? 9 : CITY_SIZE}
          shape={isCapital ? "star" : "disc"}
          color={INK}
          height={LAYER.city}
        />
        <Words
          text={id}
          at={{ x: (label.x0 + label.x1) / 2, y: (label.y0 + label.y1) / 2 }}
          size={LABEL_HEIGHT}
          color={INK}
          halo={GROUND}
          weight={isCapital ? 800 : 500}
          height={LAYER.label}
        />
      </group>
    );
  });
}

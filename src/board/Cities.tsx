import { useMemo } from "react";
import {
  CylinderGeometry,
  Matrix4,
  MeshStandardMaterial,
  Vector3,
} from "three";
import type { Board, City, CityId } from "../data/railMap.ts";
import type { GameState } from "../engine/index.ts";
import { ACCENT, ENAMEL, INK, PAPER, playerColor } from "../ui/colors.ts";
import { Many, type Copy } from "./Many.tsx";
import { HomeRing } from "./pieces/HomeRing.tsx";
import { Spot } from "./shapes.tsx";
import { LAYER, PIECES, toWorld } from "./space.ts";

const PAINT = new MeshStandardMaterial({ roughness: 0.7 });
const SIZE = new Vector3(PIECES, 1, PIECES);
const TOWN = {
  base: new CylinderGeometry(0.42, 0.46, 0.2, 28),
  top: new CylinderGeometry(0.23, 0.23, 0.06, 24),
  color: INK,
};
const CAPITAL = {
  base: new CylinderGeometry(0.64, 0.7, 0.2, 8),
  top: new CylinderGeometry(0.41, 0.41, 0.06, 8),
  color: ENAMEL,
};

function Discs(props: { cities: City[]; look: typeof TOWN }) {
  const { cities, look } = props;
  const [bases, tops] = useMemo(
    () =>
      [
        [0.1, look.color],
        [0.22, PAPER],
      ].map(([height, color]) =>
        cities.map((city): Copy => {
          const at = toWorld(city, height as number);
          const matrix = new Matrix4().scale(SIZE).setPosition(...at);
          return { matrix, color: color as string };
        }),
      ),
    [cities, look],
  );
  return (
    <>
      <Many geometry={look.base} material={PAINT} copies={bases!} castShadow />
      <Many geometry={look.top} material={PAINT} copies={tops!} />
    </>
  );
}

export function Cities(props: {
  board: Board;
  game: GameState;
  selected: CityId | null;
}) {
  const { board, game, selected } = props;
  const all = useMemo(() => [...board.cities.values()], [board]);
  const towns = useMemo(() => all.filter((c) => !c.isCapital), [all]);
  const capitals = useMemo(() => all.filter((c) => c.isCapital), [all]);
  return (
    <>
      <Discs cities={towns} look={TOWN} />
      <Discs cities={capitals} look={CAPITAL} />
      {selected !== null && (
        <Spot
          at={board.cities.get(selected)!}
          size={13 * PIECES}
          color={ACCENT}
          height={LAYER.ring}
        />
      )}
      {game.players.map(({ id, home }) => {
        if (home === null) return null;
        const city = board.cities.get(home)!;
        return (
          <group key={id} position={toWorld(city)} scale={PIECES}>
            <HomeRing color={playerColor(id)} capital={city.isCapital} />
          </group>
        );
      })}
    </>
  );
}

import { useMemo } from "react";
import { CylinderGeometry, Matrix4, MeshStandardMaterial } from "three";
import type { Board, City, CityId } from "../data/railMap.ts";
import type { GameState } from "../engine/index.ts";
import { ACCENT, ENAMEL, INK, PAPER, playerColor } from "../ui/colors.ts";
import { LABEL_HEIGHT, type LabelSpot } from "./geometry.ts";
import { Many, type Copy } from "./Many.tsx";
import { HomeRing } from "./pieces/HomeRing.tsx";
import { Spot, Words } from "./shapes.tsx";
import { LAYER, toWorld } from "./space.ts";

const PAINT = new MeshStandardMaterial({ roughness: 0.7 });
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
          const matrix = new Matrix4().setPosition(...at);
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

function Name({ city, spot }: { city: City; spot: LabelSpot }) {
  const { x0, x1, y0, align } = spot;
  const x = { left: x0, center: (x0 + x1) / 2, right: x1 }[align];
  const look = city.isCapital
    ? { color: "#ffffff", plate: ENAMEL, weight: 700 }
    : { color: INK, halo: "#f4f4e8", weight: 600 };
  return (
    <Words
      text={city.id}
      at={{ x, y: y0 + LABEL_HEIGHT / 2 }}
      align={align}
      size={LABEL_HEIGHT}
      height={LAYER.label}
      {...look}
    />
  );
}

export function Cities(props: {
  board: Board;
  game: GameState;
  labels: ReadonlyMap<CityId, LabelSpot>;
  selected: CityId | null;
}) {
  const { board, game, labels, selected } = props;
  const all = useMemo(() => [...board.cities.values()], [board]);
  const towns = useMemo(() => all.filter((c) => !c.isCapital), [all]);
  const capitals = useMemo(() => all.filter((c) => c.isCapital), [all]);
  return (
    <>
      <Discs cities={towns} look={TOWN} />
      <Discs cities={capitals} look={CAPITAL} />
      {all.map((city) => (
        <Name key={city.id} city={city} spot={labels.get(city.id)!} />
      ))}
      {selected !== null && (
        <Spot
          at={board.cities.get(selected)!}
          size={13}
          color={ACCENT}
          height={LAYER.ring}
        />
      )}
      {game.players.map(({ id, home }) => {
        if (home === null) return null;
        const city = board.cities.get(home)!;
        return (
          <group key={id} position={toWorld(city)}>
            <HomeRing color={playerColor(id)} capital={city.isCapital} />
          </group>
        );
      })}
    </>
  );
}

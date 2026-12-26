import { useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
  CylinderGeometry,
  DoubleSide,
  Matrix4,
  MeshBasicMaterial,
  Quaternion,
  Vector3,
} from "three";
import {
  SPOTS,
  STRETCHES,
  type HighwayId,
  type SpotId,
  type Stretch,
} from "../data/highwayMap.ts";
import type { GameState } from "../engine/index.ts";
import { ACCENT, INK, PAPER, playerColor, ROAD } from "../ui/colors.ts";
import { beside, lineAlong, linesOf } from "./geometry.ts";
import { Many, type Copy } from "./Many.tsx";
import { ribbons, type Ribbon } from "./ribbon.ts";
import { LAYER, SCALE, toWorld } from "./space.ts";

/** Widths, in map units. */
const LANE = { free: 3.2, owned: 5.2 };
const EDGE = 1.1;
const GLOW = 13;

const FLAT = new MeshBasicMaterial({
  vertexColors: true,
  side: DoubleSide,
  toneMapped: false,
});
const DOT = new CylinderGeometry(1, 1, 1, 20);
const DOT_PAINT = new MeshBasicMaterial({ toneMapped: false });

type Owners = GameState["owners"];

/** Each highway of a stretch in its own lane, always in the same order. */
function lanesOf({ highways, spots }: Stretch, owners: Owners): Ribbon[] {
  const line = lineAlong(spots);
  const [a, b] = [line[0]!, line.at(-1)!];
  // Keeps lanes on the same side whichever way the stretch was drawn.
  const side = b.x - a.x < 0 ? -1 : 1;
  const lanes = highways.toSorted().map((id) => {
    const owner = owners[id];
    return {
      width: owner === undefined ? LANE.free : LANE.owned,
      color: owner === undefined ? ROAD.top : playerColor(owner),
      edge: owner === undefined ? ROAD.edge : INK,
    };
  });
  const whole = lanes.reduce((sum, { width }) => sum + width, 0);
  let across = -whole / 2;
  return lanes.flatMap(({ width, color, edge }) => {
    const at = beside(line, side * (across + width / 2));
    across += width;
    return [
      {
        line: at,
        width: width + EDGE * 2,
        color: edge,
        height: LAYER.roadEdge,
      },
      { line: at, width, color, height: LAYER.road },
    ];
  });
}

const DOT_SIZE = { city: 5, junction: 3.4, dot: 1.7 };

function dots(owners: Owners): Copy[] {
  const none = new Quaternion();
  return [...SPOTS.values()].flatMap((spot) => {
    const { kind, highways } = spot;
    const size = DOT_SIZE[kind];
    const owned = highways.some((id) => owners[id] !== undefined);
    const at = (radius: number, height: number, color: string): Copy => ({
      matrix: new Matrix4().compose(
        new Vector3(...toWorld(spot, height)),
        none,
        new Vector3(radius * SCALE, 0.03, radius * SCALE),
      ),
      color,
    });
    if (kind === "dot") return [at(size, LAYER.dot, owned ? PAPER : ROAD.dot)];
    return [
      at(size, LAYER.dot, INK),
      at(size * 0.66, LAYER.dot + 0.02, kind === "city" ? PAPER : ROAD.edge),
    ];
  });
}

function Strips({ strips }: { strips: readonly Ribbon[] }) {
  const geometry = useMemo(() => ribbons(strips), [strips]);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    invalidate();
    return () => geometry.dispose();
  }, [geometry, invalidate]);
  return <mesh geometry={geometry} material={FLAT} frustumCulled={false} />;
}

export function Roads(props: {
  owners: Owners;
  selected: HighwayId | null;
  /** The planned route, from where the truck is. */
  route: readonly SpotId[];
}) {
  // Every action makes a new `owners`, but few change it.
  const owners = JSON.stringify(props.owners);
  const { selected, route } = props;
  const [roads, spots] = useMemo(() => {
    const now: Owners = JSON.parse(owners);
    const lanes = STRETCHES.flatMap((stretch) => lanesOf(stretch, now));
    return [lanes, dots(now)];
  }, [owners]);
  const glow = useMemo(() => {
    const strip = (line: Ribbon["line"], color: string, over = 0): Ribbon => ({
      line,
      width: GLOW,
      color,
      height: LAYER.glow + over,
    });
    return [
      ...(route.length > 1 ? [strip(lineAlong(route), ACCENT)] : []),
      ...(selected
        ? linesOf(selected).map((line) => strip(line, "#ffffff", 0.01))
        : []),
    ];
  }, [selected, route]);
  return (
    <>
      <Strips strips={glow} />
      <Strips strips={roads} />
      <Many geometry={DOT} material={DOT_PAINT} copies={spots} />
    </>
  );
}

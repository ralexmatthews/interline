import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  Matrix4,
  MeshBasicMaterial,
} from "three";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import { LineSegments2 } from "three/addons/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/addons/lines/LineSegmentsGeometry.js";
import {
  SPOTS,
  STRETCHES,
  type HighwayId,
  type Point,
  type SpotId,
} from "../data/highwayMap.ts";
import type { GameState } from "../engine/index.ts";
import { ACCENT, INK, LAND_TOP, playerColor, roadColor } from "../ui/colors.ts";
import { beside, lineAlong, linesOf } from "./geometry.ts";
import { Many, type Copy } from "./Many.tsx";
import { growth, PIXELS, zoomAt } from "./size.ts";
import { LAYER, ORDER, SCALE, toWorld } from "./space.ts";

/** Between two highways that share a stretch, in map units. */
const LANES_APART = 4;
/** Room on each side of a line, in pixels, so crossings stay clear. */
const CASING = 1.3;

type Owners = GameState["owners"];
type Stroke = { line: readonly Point[]; color: string };

/** World units to a pixel, for shapes that keep their size on the screen. */
const pixel = { value: 0.1 };

/** For shapes measured in pixels. */
const PAINT = new MeshBasicMaterial({ toneMapped: false, depthWrite: false });
PAINT.onBeforeCompile = (shader) => {
  shader.uniforms.pixel = pixel;
  shader.vertexShader = `uniform float pixel;\n${shader.vertexShader}`.replace(
    "#include <begin_vertex>",
    "vec3 transformed = position * vec3(pixel, 1.0, pixel);",
  );
};
const ROUND = new CylinderGeometry(1, 1, 0.01, 20);
const SQUARE = new BoxGeometry(2, 0.01, 2);

/** Lines this many pixels wide, a little wider up close. */
function Lines(props: {
  strokes: readonly Stroke[];
  width: number;
  height: number;
  order: number;
}) {
  const { strokes, width, height, order } = props;
  const drawn = useRef<LineSegments2>(null);
  const invalidate = useThree((s) => s.invalidate);
  const lines = useMemo(() => {
    const positions: number[] = [];
    const colors: number[] = [];
    const paint = new Color();
    for (const { line, color } of strokes) {
      const { r, g, b } = paint.set(color);
      line.slice(1).forEach((to, i) => {
        positions.push(...toWorld(line[i]!, height), ...toWorld(to, height));
        colors.push(r, g, b, r, g, b);
      });
    }
    const geometry = new LineSegmentsGeometry();
    geometry.setPositions(positions);
    geometry.setColors(colors);
    const material = new LineMaterial({
      vertexColors: true,
      depthWrite: false,
      toneMapped: false,
    });
    const made = new LineSegments2(geometry, material);
    made.frustumCulled = false;
    made.renderOrder = order;
    return made;
  }, [strokes, height, order]);
  useEffect(() => {
    invalidate();
    return () => {
      lines.geometry.dispose();
      lines.material.dispose();
    };
  }, [lines, invalidate]);
  useFrame(({ camera, size }) => {
    if (!drawn.current) return;
    const zoom = zoomAt(camera.position.y, size.height);
    drawn.current.material.linewidth = width * growth(zoom);
  });
  return strokes.length > 0 ? <primitive ref={drawn} object={lines} /> : null;
}

/** Keeps places the right size as the camera moves. */
function Sizer() {
  useFrame(({ camera, size }) => {
    const zoom = zoomAt(camera.position.y, size.height);
    pixel.value = (growth(zoom) * SCALE) / zoom;
  });
  return null;
}

/** Each highway of a stretch in its own lane, always in the same order. */
function layRoads(owners: Owners) {
  const free: Stroke[] = [];
  const owned: Stroke[] = [];
  for (const { highways, spots } of STRETCHES) {
    const line = lineAlong(spots);
    // Keeps lanes on the same side whichever way the stretch was drawn.
    const side = line.at(-1)!.x < line[0]!.x ? -1 : 1;
    highways.toSorted().forEach((id, i) => {
      const across = (i - (highways.length - 1) / 2) * LANES_APART;
      const lane = beside(line, side * across);
      const owner = owners[id];
      if (owner === undefined) free.push({ line: lane, color: roadColor(id) });
      else owned.push({ line: lane, color: playerColor(owner) });
    });
  }
  return { free, owned };
}

/** Squares for cities, black dots for junctions and open ones for the rest. */
function layPlaces(owners: Owners): { round: Copy[]; square: Copy[] } {
  const round: Copy[] = [];
  const square: Copy[] = [];
  for (const spot of SPOTS.values()) {
    const { kind, highways } = spot;
    const at = (radius: number, over: number, color: string): Copy => ({
      matrix: new Matrix4()
        .makeScale(radius, 1, radius)
        .setPosition(...toWorld(spot, LAYER.dot + over)),
      color,
    });
    const size = PIXELS[kind];
    if (kind === "junction") round.push(at(size, 0, INK));
    else if (kind === "city")
      square.push(at(size, 0.02, INK), at(size - 1.6, 0.03, "#ffffff"));
    else {
      const owned = highways.find((id) => owners[id] !== undefined);
      const rim = owned ? playerColor(owners[owned]!) : roadColor(highways[0]!);
      round.push(at(size, 0, rim), at(size - 1, 0.01, "#ffffff"));
    }
  }
  return { round, square };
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
  const { free, owned, casing, round, square } = useMemo(() => {
    const now: Owners = JSON.parse(owners);
    const roads = layRoads(now);
    const clear = ({ line }: Stroke): Stroke => ({ line, color: LAND_TOP });
    return { ...roads, ...layPlaces(now), casing: roads.free.map(clear) };
  }, [owners]);
  const planned = useMemo(
    () => (route.length > 1 ? [{ line: lineAlong(route), color: ACCENT }] : []),
    [route],
  );
  const chosen = useMemo(() => {
    if (selected === null) return [];
    const color = `#${new Color(roadColor(selected))
      .lerp(new Color("#ffffff"), 0.55)
      .getHexString()}`;
    return linesOf(selected).map((line) => ({ line, color }));
  }, [selected]);
  const road = { height: LAYER.road, order: ORDER.road };
  const glow = { height: LAYER.glow, order: ORDER.glow, width: PIXELS.glow };
  return (
    <>
      <Sizer />
      <Lines strokes={casing} {...road} width={PIXELS.road + CASING * 2} />
      <Lines strokes={chosen} {...glow} order={ORDER.road + 0.1} />
      <Lines strokes={planned} {...glow} order={ORDER.road + 0.2} />
      <Lines
        strokes={free}
        {...road}
        order={ORDER.road + 0.3}
        width={PIXELS.road}
      />
      <Lines
        strokes={owned}
        {...road}
        order={ORDER.road + 0.4}
        width={PIXELS.owned}
      />
      <Many
        geometry={ROUND}
        material={PAINT}
        copies={round}
        order={ORDER.dot}
      />
      <Many
        geometry={SQUARE}
        material={PAINT}
        copies={square}
        order={ORDER.dot + 0.1}
      />
    </>
  );
}

import { CircleGeometry, PlaneGeometry, RingGeometry } from "three";
import type { Point } from "./geometry.ts";
import { SCALE, toWorld } from "./space.ts";

const flat = <T extends { rotateX: (angle: number) => T }>(geometry: T): T =>
  geometry.rotateX(-Math.PI / 2);

const PLANE = flat(new PlaneGeometry(1, 1));
const SPOTS = {
  disc: flat(new CircleGeometry(1, 36)),
  ring: flat(new RingGeometry(0.8, 1, 48)),
};

export function Spot(props: {
  at: Point;
  size: number;
  color: string;
  height: number;
  shape?: keyof typeof SPOTS;
}) {
  const { at, size, color, height, shape = "disc" } = props;
  return (
    <mesh
      geometry={SPOTS[shape]}
      position={toWorld(at, height)}
      scale={[size * SCALE, 1, size * SCALE]}
    >
      <meshBasicMaterial color={color} toneMapped={false} />
    </mesh>
  );
}

export function Stroke(props: {
  from: Point;
  to: Point;
  width: number;
  color: string;
  height: number;
}) {
  const { from, to, width, color, height } = props;
  const middle = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  return (
    <mesh
      geometry={PLANE}
      position={toWorld(middle, height)}
      rotation-y={-Math.atan2(to.y - from.y, to.x - from.x)}
      scale={[length * SCALE, 1, width * SCALE]}
    >
      <meshBasicMaterial color={color} toneMapped={false} />
    </mesh>
  );
}

export const FONT = `"Avenir Next", "Segoe UI", system-ui, sans-serif`;

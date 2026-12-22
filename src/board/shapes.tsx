import { useEffect, useMemo } from "react";
import {
  CanvasTexture,
  CircleGeometry,
  PlaneGeometry,
  RingGeometry,
  Shape,
  ShapeGeometry,
  SRGBColorSpace,
  Vector2,
} from "three";
import type { Point } from "./geometry.ts";
import { SCALE, toWorld } from "./space.ts";

const flat = <T extends { rotateX: (angle: number) => T }>(geometry: T): T =>
  geometry.rotateX(-Math.PI / 2);

const PLANE = flat(new PlaneGeometry(1, 1));
const DISC = flat(new CircleGeometry(1, 28));
const RING = flat(new RingGeometry(0.78, 1, 36));
const STAR = flat(
  new ShapeGeometry(
    new Shape(
      Array.from({ length: 10 }, (_, i) => {
        const angle = Math.PI / 2 + (i * Math.PI) / 5;
        const reach = i % 2 === 0 ? 1 : 0.5;
        return [Math.cos(angle) * reach, Math.sin(angle) * reach] as const;
      }).map(([x, y]) => new Vector2(x, y)),
    ),
  ),
);
const SPOTS = { disc: DISC, ring: RING, star: STAR };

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

const DASH = 7;

export function Dashes(props: {
  from: Point;
  to: Point;
  width: number;
  color: string;
  height: number;
}) {
  const { from, to } = props;
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const count = Math.max(1, Math.round(length / (DASH * 2)));
  const at = (t: number) => ({
    x: from.x + (to.x - from.x) * t,
    y: from.y + (to.y - from.y) * t,
  });
  return Array.from({ length: count }, (_, i) => (
    <Stroke
      key={i}
      {...props}
      from={at((i + 0.2) / count)}
      to={at((i + 0.8) / count)}
    />
  ));
}

const TEXT_PX = 64;
const FONT = `"Avenir Next", "Segoe UI", system-ui, sans-serif`;

function drawText(text: string, color: string, weight: number, halo: string) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d")!;
  const font = `${weight} ${TEXT_PX}px ${FONT}`;
  context.font = font;
  canvas.width = Math.ceil(context.measureText(text).width) + 24;
  canvas.height = Math.ceil(TEXT_PX * 1.4);
  context.font = font;
  context.textBaseline = "middle";
  context.lineJoin = "round";
  if (halo) {
    context.strokeStyle = halo;
    context.lineWidth = 12;
    context.strokeText(text, 12, canvas.height / 2);
  }
  context.fillStyle = color;
  context.fillText(text, 12, canvas.height / 2);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return { texture, ratio: canvas.width / canvas.height };
}

/** `size` is the height of the line of text, in map units. */
export function Words(props: {
  text: string;
  at: Point;
  size: number;
  color: string;
  height: number;
  weight?: number;
  halo?: string;
}) {
  const { text, at, size, color, height, weight = 600, halo = "" } = props;
  const { texture, ratio } = useMemo(
    () => drawText(text, color, weight, halo),
    [text, color, weight, halo],
  );
  useEffect(() => () => texture.dispose(), [texture]);
  const tall = size * 1.4 * SCALE;
  return (
    <mesh
      geometry={PLANE}
      position={toWorld(at, height)}
      scale={[tall * ratio, 1, tall]}
    >
      <meshBasicMaterial
        map={texture}
        transparent
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
}

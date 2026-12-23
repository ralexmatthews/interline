import { useEffect, useMemo } from "react";
import {
  CanvasTexture,
  CircleGeometry,
  PlaneGeometry,
  RingGeometry,
  SRGBColorSpace,
} from "three";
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

const TEXT_PX = 64;
export const FONT = `"Avenir Next", "Segoe UI", system-ui, sans-serif`;
const PAD = 12;

type Look = { color: string; weight: number };

function drawText(text: string, { color, weight }: Look) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d")!;
  const font = `${weight} ${TEXT_PX}px ${FONT}`;
  context.font = font;
  canvas.width = Math.ceil(context.measureText(text).width) + PAD * 2;
  canvas.height = Math.ceil(TEXT_PX * 1.4);
  const { width, height } = canvas;
  context.font = font;
  context.textBaseline = "middle";
  context.fillStyle = color;
  context.fillText(text, PAD, height / 2);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return { texture, width, height };
}

/** Centered on `at`. `size` is the height of the letters' line, in map units. */
export function Words(
  props: Look & { text: string; at: Point; size: number; height: number },
) {
  const { text, at, size, height, color, weight } = props;
  const drawn = useMemo(
    () => drawText(text, { color, weight }),
    [text, color, weight],
  );
  useEffect(() => () => drawn.texture.dispose(), [drawn]);
  const unit = size / TEXT_PX;
  return (
    <mesh
      geometry={PLANE}
      position={toWorld(at, height)}
      scale={[drawn.width * unit * SCALE, 1, drawn.height * unit * SCALE]}
      renderOrder={1}
    >
      <meshBasicMaterial
        map={drawn.texture}
        transparent
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
}

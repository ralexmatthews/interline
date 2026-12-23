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
const FONT = `"Avenir Next", "Segoe UI", system-ui, sans-serif`;
const PAD = { bare: 12, plate: 18 };

type Look = { color: string; weight: number; halo?: string; plate?: string };

function drawText(text: string, { color, weight, halo, plate }: Look) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d")!;
  const font = `${weight} ${TEXT_PX}px ${FONT}`;
  const pad = plate ? PAD.plate : PAD.bare;
  context.font = font;
  canvas.width = Math.ceil(context.measureText(text).width) + pad * 2;
  canvas.height = Math.ceil(TEXT_PX * 1.4);
  const { width, height } = canvas;
  context.font = font;
  context.textBaseline = "middle";
  context.lineJoin = "round";
  if (plate) {
    context.fillStyle = plate;
    context.beginPath();
    // No taller than the line, so it stays off whatever is under it.
    context.roundRect(0, (height - TEXT_PX) / 2, width, TEXT_PX, 14);
    context.fill();
  }
  if (halo) {
    context.strokeStyle = halo;
    context.lineWidth = 14;
    context.strokeText(text, pad, height / 2);
  }
  context.fillStyle = color;
  context.fillText(text, pad, height / 2);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  // A plate's own edge lines up with the spot; bare text ignores its padding.
  return { texture, width, height, inset: plate ? 0 : pad };
}

/** `size` is the height of the letters' line, in map units. */
export function Words(
  props: Look & {
    text: string;
    at: Point;
    size: number;
    height: number;
    /** The side of the text that `at` marks. */
    align?: "left" | "center" | "right";
  },
) {
  const { text, at, size, height, align = "center" } = props;
  const { color, weight, halo, plate } = props;
  const drawn = useMemo(
    () => drawText(text, { color, weight, halo, plate }),
    [text, color, weight, halo, plate],
  );
  useEffect(() => () => drawn.texture.dispose(), [drawn]);
  const unit = size / TEXT_PX;
  const reach = (drawn.width / 2 - drawn.inset) * unit;
  const shift = align === "center" ? 0 : align === "left" ? reach : -reach;
  return (
    <mesh
      geometry={PLANE}
      position={toWorld({ x: at.x + shift, y: at.y }, height)}
      scale={[drawn.width * unit * SCALE, 1, drawn.height * unit * SCALE]}
      // Names stay readable when a train stands beside them.
      renderOrder={halo || plate ? 3 : 1}
    >
      <meshBasicMaterial
        map={drawn.texture}
        transparent
        depthTest={!(halo || plate)}
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
}

import { useEffect, useMemo } from "react";
import {
  CanvasTexture,
  CircleGeometry,
  PlaneGeometry,
  SRGBColorSpace,
} from "three";
import { box, IRON, merge, paint, Part, rod, turned } from "./parts.tsx";

const HEAD_HEIGHT = 2.2;
/** Leans the face back to meet a camera that looks down at the board. */
const LEAN = -0.75;

const STAND = merge(
  turned([
    [0, 0],
    [0.36, 0],
    [0.36, 0.08],
    [0.14, 0.2],
    [0.08, 0.32],
    [0, 0.32],
  ]),
  rod(0.08, 0.08, HEAD_HEIGHT, 16).translate(0, HEAD_HEIGHT / 2, 0),
);

// The head is modelled facing +z, then leaned back as a whole.
const RIM = turned(
  [
    [0, -0.12],
    [0.72, -0.12],
    [0.8, -0.05],
    [0.8, 0.07],
    [0.74, 0.13],
    [0.62, 0.13],
    [0.58, 0.05],
  ],
  48,
).rotateX(Math.PI / 2);
const FACE_PAINT = paint("#fffaea", 0.4);
const FACE = new CircleGeometry(0.6, 48).translate(0, 0, 0.06);

const hand = (length: number, width: number, angle: number) =>
  box(width, length, 0.04, 0.018)
    .translate(0, length / 2 - 0.05, 0.09)
    .rotateZ(angle);
const HANDS = merge(
  hand(0.36, 0.11, 0.95),
  hand(0.52, 0.09, -0.5),
  rod(0.08, 0.08, 0.06, 20)
    .rotateX(Math.PI / 2)
    .translate(0, 0, 0.09),
);

const PLATE = { width: 1.6, height: 0.52, y: -1.02 };
const PLATE_EDGE = box(PLATE.width, PLATE.height, 0.1).translate(0, PLATE.y, 0);
const PLATE_FACE = new PlaneGeometry(
  PLATE.width - 0.1,
  PLATE.height - 0.1,
).translate(0, PLATE.y, 0.055);

function drawPayout(payout: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 384;
  canvas.height = Math.round(
    (384 * (PLATE.height - 0.1)) / (PLATE.width - 0.1),
  );
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#fffaea";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#17212b";
  context.font = `800 100px "Avenir Next", "Segoe UI", system-ui, sans-serif`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(
    payout,
    canvas.width / 2,
    canvas.height / 2 + 6,
    canvas.width - 24,
  );
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function Payout({ color, payout }: { color: string; payout: string }) {
  const texture = useMemo(() => drawPayout(payout), [payout]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <>
      <Part geometry={PLATE_EDGE} material={paint(color)} />
      <mesh geometry={PLATE_FACE}>
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
    </>
  );
}

/** Marks where a ticket is going. */
export function Clock(props: {
  color: string;
  payout?: string;
  small?: boolean;
}) {
  const { color, payout, small = false } = props;
  return (
    <group scale={small ? 0.6 : 1}>
      <Part geometry={STAND} material={paint(color)} />
      <group position-y={HEAD_HEIGHT} rotation-x={LEAN}>
        <Part geometry={RIM} material={paint(color)} />
        <Part geometry={FACE} material={FACE_PAINT} />
        <Part geometry={HANDS} material={IRON} />
        {payout && <Payout color={color} payout={payout} />}
      </group>
    </group>
  );
}

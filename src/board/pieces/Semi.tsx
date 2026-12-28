import {
  BRASS,
  box,
  IRON,
  merge,
  paint,
  PALE,
  Part,
  rod,
  Shadow,
} from "./parts.tsx";

const SIDES = [-1, 1];

const wheel = (x: number, side: number) =>
  rod(0.17, 0.17, 0.14, 20)
    .rotateX(Math.PI / 2)
    .translate(x, 0.17, side * 0.27);

const wheels = (...places: number[]) =>
  places.flatMap((x) => SIDES.map((side) => wheel(x, side)));

/** Faces +x, with its wheels on y = 0. The middle of the cab is at x = 0. */
const CAB = merge(
  // Hood, cab and the wind deflector on top.
  box(0.5, 0.36, 0.5, 0.08).translate(0.42, 0.46, 0),
  box(0.55, 0.72, 0.62, 0.07).translate(-0.05, 0.66, 0),
  box(0.36, 0.2, 0.52, 0.08).translate(-0.12, 1.08, 0),
  ...SIDES.map((side) =>
    box(0.34, 0.14, 0.14, 0.05).translate(0.45, 0.32, side * 0.27),
  ),
);
const DARK = merge(
  box(1.3, 0.12, 0.42, 0.03).translate(-0.15, 0.26, 0),
  // Windshield and side windows
  box(0.04, 0.24, 0.5, 0.01).translate(0.235, 0.82, 0),
  box(0.26, 0.22, 0.64, 0.01).translate(0.02, 0.82, 0),
  ...wheels(0.45, -0.4, -0.72),
);
const CHROME = merge(
  box(0.05, 0.26, 0.34, 0.01).translate(0.68, 0.45, 0),
  box(0.08, 0.1, 0.62, 0.03).translate(0.7, 0.24, 0),
  ...SIDES.map((side) =>
    rod(0.035, 0.035, 0.75, 12).translate(-0.38, 0.85, side * 0.29),
  ),
);

const BOX = box(1.9, 0.84, 0.66, 0.04).translate(-1.35, 0.86, 0);
const STRIPE = merge(
  ...SIDES.map((side) =>
    box(1.8, 0.2, 0.02, 0).translate(-1.35, 0.78, side * 0.335),
  ),
  box(0.02, 0.2, 0.6, 0).translate(-2.305, 0.78, 0),
  box(1.5, 0.02, 0.24, 0).translate(-1.35, 1.285, 0),
);
const AXLES = merge(
  box(1.7, 0.08, 0.4, 0.02).translate(-1.4, 0.4, 0),
  ...wheels(-1.75, -2.07),
);

const TRACTOR = merge(CAB, DARK, CHROME);
const RIG = merge(TRACTOR, BOX, AXLES);

/** A semi truck, with a trailer only when it is loaded. */
export function Semi(props: { color: string; loaded: boolean }) {
  const color = paint(props.color);
  return (
    <group>
      <Shadow geometry={props.loaded ? RIG : TRACTOR} />
      <Part geometry={CAB} material={color} />
      <Part geometry={DARK} material={IRON} />
      <Part geometry={CHROME} material={BRASS} />
      {props.loaded && (
        <>
          <Part geometry={BOX} material={PALE} />
          <Part geometry={STRIPE} material={color} />
          <Part geometry={AXLES} material={IRON} />
        </>
      )}
    </group>
  );
}

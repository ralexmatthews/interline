import type { RefObject } from "react";
import type { BufferGeometry, Group } from "three";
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

/** Two kinds of truck. Both face +x, with their wheels on y = 0. */
type Tractor = {
  cab: BufferGeometry;
  dark: BufferGeometry;
  chrome: BufferGeometry;
  whole: BufferGeometry;
  /** How far behind x = 0 the trailer hooks on. */
  hitch: number;
  /** How far ahead a truck without a trailer is moved, to have its middle on
   * the spot. */
  ahead: number;
};

function makeTractor(
  shape: { back: BufferGeometry[]; stacks: number; tail: number },
  hitch: number,
): Tractor {
  const { back, stacks, tail } = shape;
  const nose = 0.7;
  const cab = merge(
    // Hood and fenders
    box(0.5, 0.36, 0.5, 0.08).translate(0.42, 0.46, 0),
    ...SIDES.map((side) =>
      box(0.34, 0.14, 0.14, 0.05).translate(0.45, 0.32, side * 0.27),
    ),
    ...back,
  );
  const dark = merge(
    box(nose - tail, 0.12, 0.42, 0.03).translate((nose + tail) / 2, 0.26, 0),
    // Windshield and side windows
    box(0.04, 0.24, 0.5, 0.01).translate(0.235, 0.82, 0),
    box(0.22, 0.22, 0.64, 0.01).translate(0.04, 0.82, 0),
    // What the trailer rests on
    rod(0.17, 0.17, 0.06, 20).translate(-hitch, 0.37, 0),
    ...wheels(0.45, 0.16 - hitch, -0.16 - hitch),
  );
  const chrome = merge(
    box(0.05, 0.26, 0.34, 0.01).translate(0.68, 0.45, 0),
    box(0.08, 0.1, 0.62, 0.03).translate(0.7, 0.24, 0),
    ...SIDES.map((side) =>
      rod(0.035, 0.035, 0.75, 12).translate(stacks, 0.85, side * 0.29),
    ),
  );
  const whole = merge(cab, dark, chrome);
  return { cab, dark, chrome, whole, hitch, ahead: -(nose + tail) / 2 };
}

/** Short and low, with a bare frame behind it. */
const DAY_CAB = makeTractor(
  {
    back: [box(0.4, 0.66, 0.62, 0.07).translate(0.03, 0.63, 0)],
    stacks: -0.23,
    tail: -0.84,
  },
  0.58,
);
/** Has a bedroom as tall as the trailer, so it is much longer from above. */
const SLEEPER = makeTractor(
  {
    back: [
      box(0.44, 0.7, 0.62, 0.07).translate(0.01, 0.65, 0),
      box(0.56, 0.98, 0.66, 0.07).translate(-0.42, 0.79, 0),
      // From the roof up to the top of the bedroom
      box(0.26, 0.2, 0.54, 0.08).translate(-0.06, 1.06, 0),
    ],
    stacks: -0.75,
    tail: -1.24,
  },
  1.02,
);

/** From the hitch to the middle of the trailer's axles. */
export const TRAILER_LENGTH = 1.31;
/** The trailer hooks on at x = 0. */
const BOX = box(1.9, 0.84, 0.66, 0.04).translate(-0.75, 0.86, 0);
const STRIPE = merge(
  ...SIDES.map((side) =>
    box(1.8, 0.2, 0.02, 0).translate(-0.75, 0.78, side * 0.335),
  ),
  box(0.02, 0.2, 0.6, 0).translate(-1.705, 0.78, 0),
  box(1.5, 0.02, 0.24, 0).translate(-0.75, 1.285, 0),
);
const AXLES = merge(
  box(1.4, 0.08, 0.4, 0.02).translate(-0.95, 0.4, 0),
  ...wheels(-1.15, -1.47),
);
const TRAILER = merge(BOX, AXLES);

/** A semi truck, with a trailer only when it is loaded. */
export function Semi(props: {
  color: string;
  loaded: boolean;
  sleeper: boolean;
  /** Turns around the hitch. */
  trailer: RefObject<Group | null>;
}) {
  const { loaded, sleeper, trailer } = props;
  const color = paint(props.color);
  const { cab, dark, chrome, whole, hitch, ahead } = sleeper
    ? SLEEPER
    : DAY_CAB;
  return (
    <>
      {/* Loaded, the hitch is on the spot: about the middle of the whole rig. */}
      <group position-x={loaded ? hitch : ahead}>
        <Shadow geometry={whole} />
        <Part geometry={cab} material={color} />
        <Part geometry={dark} material={IRON} />
        <Part geometry={chrome} material={BRASS} />
      </group>
      {loaded && (
        <group ref={trailer}>
          <Shadow geometry={TRAILER} />
          <Part geometry={BOX} material={PALE} />
          <Part geometry={STRIPE} material={color} />
          <Part geometry={AXLES} material={IRON} />
        </group>
      )}
    </>
  );
}

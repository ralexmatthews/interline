import { MapControls } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useCallback, useEffect, useRef, type ComponentRef } from "react";
import { MathUtils, Vector3 } from "three";
import { SPOTS, type Point } from "../data/highwayMap.ts";
import {
  dayView,
  frame,
  hasRoom,
  inSight,
  MARGIN,
  shiftFor,
  TILT,
  type Covered,
} from "./frame.ts";
import { boundsOf } from "./geometry.ts";
import { looks } from "./look.ts";
import { nearest } from "./size.ts";
import { SCALE, toWorld } from "./space.ts";

/** Bigger is faster. */
const GLIDE = 6;

const BOARD = boundsOf(SPOTS.values());
const CORNERS = [
  { x: BOARD.x0, y: BOARD.y0 },
  { x: BOARD.x1, y: BOARD.y1 },
];

/** How far the plates at the bottom reach into the view, past the room that
 * `frame` leaves there anyway. */
function underPlates(height: number): number {
  const plates = [...document.querySelectorAll(".bottom .plate")];
  const top = Math.min(
    height,
    ...plates.map((plate) => plate.getBoundingClientRect().top),
  );
  return Math.max(0, height - top - MARGIN.y + TAG_ROOM);
}
/** For the tag on a place, in pixels. */
const TAG_ROOM = 40;

type View = { target: Vector3; distance: number };

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Looks down at a slant. Glides to `start` when `turn` changes. */
export function Camera(props: {
  /** Names the person and turn. Null leaves the camera alone. */
  turn: string | null;
  start: readonly Point[];
  /** The truck to keep in view as it moves. */
  follow: Point | null;
  covered: Covered;
  /** Nobody presses anything here, so trucks need no room around them. */
  watching: boolean;
}) {
  const { turn, start, follow, covered, watching } = props;
  const controls = useRef<ComponentRef<typeof MapControls>>(null);
  const goal = useRef<View | null>(null);
  /** The turn last shown. Null until the camera is first placed. */
  const placed = useRef<string | null>(null);
  const pressed = useRef(false);
  /** The camera is being moved from here, not by the player. */
  const gliding = useRef(false);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);

  const move = useCallback(
    ({ target, distance }: View) => {
      controls.current!.target.copy(target);
      camera.position.set(
        target.x,
        distance * Math.cos(TILT),
        target.z + distance * Math.sin(TILT),
      );
      gliding.current = true;
      controls.current!.update();
      gliding.current = false;
      invalidate();
    },
    [camera, invalidate],
  );

  const glideTo = useCallback(
    (view: View) => {
      if (calm()) move(view);
      else goal.current = view;
      invalidate();
    },
    [move, invalidate],
  );

  const show = useCallback(
    (points: readonly Point[], keepZoom: boolean) => {
      const { center, distance } = frame(points, size, {
        right: covered.right,
        bottom: Math.max(covered.bottom, underPlates(size.height)),
      });
      const now = camera.position.distanceTo(controls.current!.target);
      glideTo({
        target: new Vector3(...toWorld(center)),
        distance: keepZoom ? Math.min(now, dayView(size)) : distance,
      });
    },
    [camera, covered, glideTo, size],
  );

  const onScreen = useCallback(
    (point: Point): Point => {
      camera.updateMatrixWorld();
      const { x, y } = new Vector3(...toWorld(point)).project(camera);
      return {
        x: ((x + 1) / 2) * size.width,
        y: ((1 - y) / 2) * size.height,
      };
    },
    [camera, size],
  );

  const before = useRef(covered);
  const isFine = useCallback(
    (point: Point): boolean =>
      watching
        ? // From a ref, as a sheet that opens is no reason to move to the truck.
          inSight(onScreen(point), size, before.current)
        : hasRoom(onScreen(point), size),
    [onScreen, size, watching],
  );

  // What was in the middle stays there when a sheet opens or closes.
  useEffect(() => {
    const right = covered.right - before.current.right;
    const bottom = covered.bottom - before.current.bottom;
    before.current = covered;
    if (right === 0 && bottom === 0) return;
    const now = goal.current ?? {
      target: controls.current!.target.clone(),
      distance: camera.position.distanceTo(controls.current!.target),
    };
    const { x, y } = shiftFor({ right, bottom }, now.distance, size);
    const target = now.target.clone();
    target.x += x * SCALE;
    target.z += y * SCALE;
    glideTo({ target, distance: now.distance });
  }, [covered, camera, glideTo, size]);

  const followX = follow?.x;
  const followY = follow?.y;
  useEffect(() => {
    if (followX === undefined || followY === undefined) return;
    if (placed.current === null || pressed.current) return;
    const spot = { x: followX, y: followY };
    if (isFine(spot)) return;
    const distance =
      goal.current?.distance ??
      camera.position.distanceTo(controls.current!.target);
    glideTo({ target: new Vector3(...toWorld(spot)), distance });
  }, [followX, followY, camera, glideTo, isFine]);

  useEffect(() => {
    controls.current!.maxDistance = frame(CORNERS, size).distance * 1.2;
  }, [size]);

  useEffect(() => {
    if (placed.current === (turn ?? "")) return;
    if (placed.current === null) {
      const { center, distance } = frame(start, size, covered);
      move({
        target: new Vector3(...toWorld(center)),
        distance: start.length === 1 ? dayView(size) : distance,
      });
    } else if (turn !== null && !start.every(isFine))
      show(start, start.length === 1);
    if (turn !== null || placed.current === null) placed.current = turn ?? "";
  }, [turn, start, size, covered, move, isFine, show]);

  useEffect(
    () => looks.subscribe(({ points }) => points && show(points, false)),
    [show],
  );

  useFrame((_, delta) => {
    const to = goal.current;
    if (!to) return;
    const { target } = controls.current!;
    const step = 1 - Math.exp(-GLIDE * Math.min(delta, 0.05));
    const distance = MathUtils.lerp(
      camera.position.distanceTo(target),
      to.distance,
      step,
    );
    const near =
      target.distanceTo(to.target) < 0.05 &&
      Math.abs(distance - to.distance) < 0.1;
    if (near) goal.current = null;
    move(
      near ? to : { target: target.clone().lerp(to.target, step), distance },
    );
  }, -2);

  // These must not change between draws: new ones reset the controls mid-drag.
  const press = useCallback(() => {
    pressed.current = true;
  }, []);
  const release = useCallback(() => {
    pressed.current = false;
  }, []);
  const change = useCallback(() => {
    if (pressed.current && !gliding.current) goal.current = null;
    // Keeps the middle of the view on the board.
    const { target, object } = controls.current!;
    const { x0, y0, x1, y1 } = BOARD;
    const [left, , top] = toWorld({ x: x0, y: y0 });
    const [right, , bottom] = toWorld({ x: x1, y: y1 });
    const x = MathUtils.clamp(target.x, left, right);
    const z = MathUtils.clamp(target.z, top, bottom);
    object.position.x += x - target.x;
    object.position.z += z - target.z;
    target.x = x;
    target.z = z;
  }, []);

  return (
    <MapControls
      ref={controls}
      makeDefault
      enableRotate={false}
      minDistance={nearest(size.height)}
      zoomToCursor
      onStart={press}
      onEnd={release}
      onChange={change}
    />
  );
}

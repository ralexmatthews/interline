import { MapControls } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useCallback, useEffect, useRef, type ComponentRef } from "react";
import { MathUtils, Vector3 } from "three";
import type { Board } from "../data/railMap.ts";
import { frame, TILT } from "./frame.ts";
import { boundsOf, type Point } from "./geometry.ts";
import { looks } from "./look.ts";
import { toWorld } from "./space.ts";

/** Bigger is faster. */
const GLIDE = 6;
const NEAREST = 16;
/** A new turn never starts from further away than this. */
const TURN_DISTANCE = 50;

type View = { target: Vector3; distance: number };

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Looks down at a slant. Glides to `start` when `turn` changes. */
export function Camera(props: {
  board: Board;
  /** Names the person and turn. Null leaves the camera alone. */
  turn: string | null;
  start: readonly Point[];
}) {
  const { board, turn, start } = props;
  const controls = useRef<ComponentRef<typeof MapControls>>(null);
  const goal = useRef<View | null>(null);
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
      controls.current!.update();
      invalidate();
    },
    [camera, invalidate],
  );

  const show = useCallback(
    (points: readonly Point[], keepZoom: boolean) => {
      const { center, distance } = frame(points, size);
      const now = camera.position.distanceTo(controls.current!.target);
      const view = {
        target: new Vector3(...toWorld(center)),
        distance: keepZoom ? Math.min(now, TURN_DISTANCE) : distance,
      };
      if (calm()) move(view);
      else goal.current = view;
      invalidate();
    },
    [camera, move, invalidate, size],
  );

  useEffect(() => {
    const corners = boundsOf(board);
    const all = [
      { x: corners.x0, y: corners.y0 },
      { x: corners.x1, y: corners.y1 },
    ];
    controls.current!.maxDistance = frame(all, size).distance * 1.2;
  }, [board, size]);

  const placed = useRef<string | null>(null);
  useEffect(() => {
    if (placed.current === (turn ?? "")) return;
    if (placed.current === null) {
      const { center, distance } = frame(start, size);
      move({ target: new Vector3(...toWorld(center)), distance });
    } else if (turn !== null) show(start, start.length === 1);
    if (turn !== null || placed.current === null) placed.current = turn ?? "";
  }, [turn, start, size, move, show]);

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

  /** Keeps the middle of the view on the board. */
  const stayOnBoard = () => {
    const { target, object } = controls.current!;
    const { x0, y0, x1, y1 } = boundsOf(board);
    const [left, , top] = toWorld({ x: x0, y: y0 });
    const [right, , bottom] = toWorld({ x: x1, y: y1 });
    const x = MathUtils.clamp(target.x, left, right);
    const z = MathUtils.clamp(target.z, top, bottom);
    object.position.x += x - target.x;
    object.position.z += z - target.z;
    target.x = x;
    target.z = z;
  };

  return (
    <MapControls
      ref={controls}
      makeDefault
      enableRotate={false}
      minDistance={NEAREST}
      zoomToCursor
      onStart={() => {
        goal.current = null;
      }}
      onChange={stayOnBoard}
    />
  );
}

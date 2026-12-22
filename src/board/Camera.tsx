import { MapControls } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { useLayoutEffect, useRef, type ComponentRef } from "react";
import { MathUtils, PerspectiveCamera } from "three";
import type { Board } from "../data/railMap.ts";
import { boundsOf } from "./geometry.ts";
import { SCALE, toWorld } from "./space.ts";

export const FIELD_OF_VIEW = 35;
/** Exactly straight down leaves the controls without a heading. */
const LEAN = 0.001;

/** Looks straight down, and starts with the whole board in view. */
export function Camera({ board }: { board: Board }) {
  const controls = useRef<ComponentRef<typeof MapControls>>(null);
  const camera = useThree((s) => s.camera);
  const { width, height } = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  /** The board the player has panned or zoomed. */
  const moved = useRef<Board | null>(null);

  useLayoutEffect(() => {
    if (!(camera instanceof PerspectiveCamera) || !controls.current) return;
    const { x0, y0, x1, y1 } = boundsOf(board);
    const half = Math.tan(MathUtils.degToRad(FIELD_OF_VIEW / 2));
    const distance = Math.max(
      ((y1 - y0) * SCALE) / 2 / half,
      ((x1 - x0) * SCALE) / 2 / (half * (width / height)),
    );
    controls.current.maxDistance = distance * 1.25;
    // A phone resizes the page often, which must not undo a zoom.
    if (moved.current === board) return;
    const [x, , z] = toWorld({ x: (x0 + x1) / 2, y: (y0 + y1) / 2 });
    controls.current.target.set(x, 0, z);
    camera.position.set(x, distance, z + distance * LEAN);
    controls.current.update();
    invalidate();
  }, [board, camera, width, height, invalidate]);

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
      minDistance={1.5}
      zoomToCursor
      onStart={() => {
        moved.current = board;
      }}
      onChange={stayOnBoard}
    />
  );
}

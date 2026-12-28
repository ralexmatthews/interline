import { invalidate, useFrame } from "@react-three/fiber";
import { useLayoutEffect, useRef } from "react";
import { Matrix4, Vector3 } from "three";
import type { Point } from "../data/highwayMap.ts";
import type { Screen } from "./layout.ts";
import { middleZoom } from "./size.ts";
import { toWorld } from "./space.ts";

export type ToScreen = (point: Point) => Point;
/** `zoom` is in pixels per map unit, and the same wherever the map is. */
type Draw = (toScreen: ToScreen, screen: Screen, zoom: number) => void;

const drawers = new Set<{ current: Draw }>();
const HEIGHT = 0.15;
/** Something over the board has changed since it was last drawn. */
let stale = true;

/** Goes inside the canvas, and redraws what lies over it when that changes or
 * the camera moves. A truck can drive, or its ring beat, without either. */
export function OverlayDriver() {
  const flat = useRef(new Vector3());
  const seen = useRef(new Matrix4());
  const view = useRef(new Matrix4());
  useFrame(({ camera, size }) => {
    camera.updateMatrixWorld();
    // The projection changes with the size of the screen.
    view.current.multiplyMatrices(
      camera.projectionMatrix,
      camera.matrixWorldInverse,
    );
    if (!stale && view.current.equals(seen.current)) return;
    stale = false;
    seen.current.copy(view.current);
    const toScreen: ToScreen = (point) => {
      const { x, y } = flat.current
        .set(...toWorld(point, HEIGHT))
        .project(camera);
      return {
        x: ((x + 1) / 2) * size.width,
        y: ((1 - y) / 2) * size.height,
      };
    };
    const zoom = middleZoom(camera.position.y, size.height);
    for (const { current } of drawers) current(toScreen, size, zoom);
  });
  return null;
}

/** Calls `draw` after every render of its component and every camera move. */
export function useOverlay(draw: Draw): void {
  const latest = useRef(draw);
  useLayoutEffect(() => {
    latest.current = draw;
    stale = true;
    invalidate();
  });
  useLayoutEffect(() => {
    drawers.add(latest);
    return () => void drawers.delete(latest);
  }, []);
}

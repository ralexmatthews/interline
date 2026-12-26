import { invalidate, useFrame } from "@react-three/fiber";
import { useLayoutEffect, useRef } from "react";
import { Vector3 } from "three";
import type { Point } from "../data/highwayMap.ts";
import type { Screen } from "./layout.ts";
import { toWorld } from "./space.ts";

export type ToScreen = (point: Point) => Point;
type Draw = (toScreen: ToScreen, screen: Screen) => void;

const drawers = new Set<{ current: Draw }>();
const HEIGHT = 0.15;

/** Goes inside the canvas, and redraws what lies over it as the camera moves. */
export function OverlayDriver() {
  const flat = useRef(new Vector3());
  useFrame(({ camera, size }) => {
    camera.updateMatrixWorld();
    const toScreen: ToScreen = (point) => {
      const { x, y } = flat.current
        .set(...toWorld(point, HEIGHT))
        .project(camera);
      return {
        x: ((x + 1) / 2) * size.width,
        y: ((1 - y) / 2) * size.height,
      };
    };
    for (const { current } of drawers) current(toScreen, size);
  });
  return null;
}

/** Calls `draw` after every render of its component and every camera move. */
export function useOverlay(draw: Draw): void {
  const latest = useRef(draw);
  useLayoutEffect(() => {
    latest.current = draw;
    invalidate();
  });
  useLayoutEffect(() => {
    drawers.add(latest);
    return () => void drawers.delete(latest);
  }, []);
}

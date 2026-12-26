import { createStore } from "zustand/vanilla";
import type { Point } from "../data/highwayMap.ts";

/** Asks the camera to show these places. */
export const looks = createStore<{ points: readonly Point[] | null }>(() => ({
  points: null,
}));

export const lookAt = (points: readonly Point[]): void =>
  looks.setState({ points: [...points] });

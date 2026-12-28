import { createStore } from "zustand/vanilla";
import type { Point } from "../data/highwayMap.ts";

/** Asks the camera to show these places, or with "back", what it showed before
 * the last ones. */
export const looks = createStore<{
  points: readonly Point[] | "back" | null;
}>(() => ({ points: null }));

export const lookAt = (points: readonly Point[]): void =>
  looks.setState({ points: [...points] });

export const lookBack = (): void => looks.setState({ points: "back" });

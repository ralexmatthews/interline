import { expect, it } from "vitest";
import { boardFor } from "../data/railMap.ts";
import { onLand } from "./outline.ts";

/** El Paso is right on the border. */
const NEAR = [-2, 0, 2];

it("puts every city on land", () => {
  const wet = [...boardFor(6).cities.values()].filter(
    ({ x, y }) =>
      !NEAR.some((dx) => NEAR.some((dy) => onLand({ x: x + dx, y: y + dy }))),
  );
  expect(wet.map(({ id }) => id)).toEqual([]);
});

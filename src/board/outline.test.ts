import { expect, it } from "vitest";
import { CITIES, spotAt } from "../data/highwayMap.ts";
import { onLand } from "./outline.ts";

/** Some are right on the water or the border. */
const NEAR = [-4, -2, 0, 2, 4];

it("puts every city on land", () => {
  const wet = CITIES.map(spotAt).filter(
    ({ x, y }) =>
      !NEAR.some((dx) => NEAR.some((dy) => onLand({ x: x + dx, y: y + dy }))),
  );
  expect(wet.map(({ id }) => id)).toEqual([]);
});

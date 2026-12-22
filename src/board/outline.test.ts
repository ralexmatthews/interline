import { expect, it } from "vitest";
import { boardFor } from "../data/railMap.ts";
import { labelSpots, regionNameSpots } from "./geometry.ts";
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

it.each([2, 3, 4, 5, 6])(
  "prints region names on land, %i players",
  (n) => {
    const board = boardFor(n);
    const names = regionNameSpots(board, labelSpots(board), onLand);
    const wet = [...names].filter(([, { x0, x1, y0, y1 }]) =>
      [x0, (x0 + x1) / 2, x1].some((x) => !onLand({ x, y: (y0 + y1) / 2 })),
    );
    expect(wet.map(([region]) => region)).toEqual([]);
  },
  30_000,
);

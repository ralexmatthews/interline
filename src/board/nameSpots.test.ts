import { describe, expect, it } from "vitest";
import { boardFor } from "../data/railMap.ts";
import { regionPatch, type Point } from "./geometry.ts";
import { regionNameSpots, type NameSpot } from "./nameSpots.ts";
import { onLand } from "./outline.ts";

const BOARDS = [2, 3, 4, 5, 6].map((n) => {
  const board = boardFor(n);
  return [n, board, regionNameSpots(board, onLand)] as const;
});

/** Points all over the box, edges included. */
function pointsOf({ at, turn, width, height }: NameSpot): Point[] {
  const parts = Array.from({ length: 13 }, (_, i) => i / 12 - 0.5);
  return parts.flatMap((i) =>
    parts.map((j) => ({
      x: at.x + i * width * Math.cos(turn) - j * height * Math.sin(turn),
      y: at.y + i * width * Math.sin(turn) + j * height * Math.cos(turn),
    })),
  );
}

const isInside = (patch: Point[], { x, y }: Point): boolean =>
  patch.every((a, i) => {
    const b = patch[(i + 1) % patch.length]!;
    return (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x) > 0;
  });

describe.each(BOARDS)("region names, %i players", (_n, board, names) => {
  it("stay inside their own region", () => {
    const patches = board.regions.map((region) =>
      regionPatch(
        board.citiesByRegion.get(region)!.map((id) => board.cities.get(id)!),
      ),
    );
    const out = board.regions.filter((region, i) =>
      pointsOf(names.get(region)!).some(
        (point) => !isInside(patches[i]!, point),
      ),
    );
    expect(out).toEqual([]);
  });

  it("stay on land", () => {
    // Give or take the grid the land is checked on.
    const near = [-2, 0, 2];
    const wet = [...names].filter(([, spot]) =>
      pointsOf(spot).some(
        ({ x, y }) =>
          !near.some((dx) =>
            near.some((dy) => onLand({ x: x + dx, y: y + dy })),
          ),
      ),
    );
    expect(wet.map(([region]) => region)).toEqual([]);
  });

  it("never read upside down", () => {
    for (const { turn } of names.values())
      expect(Math.abs(turn)).toBeLessThan(Math.PI / 2);
  });
});

it("tilts only the names of long, slanted regions", () => {
  const names = BOARDS.at(-1)![2];
  const tilted = [...names].filter(([, { turn }]) => turn !== 0);
  expect(tilted.map(([region]) => region).toSorted()).toEqual([
    "California/Nevada",
    "Ohio Valley",
  ]);
});

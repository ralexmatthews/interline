import { describe, expect, it } from "vitest";
import {
  CITIES,
  HIGHWAYS,
  spotAt,
  SPOTS,
  type Point,
} from "../data/highwayMap.ts";
import { moved, PRINTED, printMap, shieldBox } from "./labelPlan.ts";
import { TILT } from "./frame.ts";
import { overlap, reach, type Rect } from "./layout.ts";

// About as wide as the real font.
const wide = (letter: number) => (font: string, text: string) =>
  text.length * Number(/(\d+)px/.exec(font)![1]) * letter;
const measure = wide(0.54);
const print = printMap(measure);
const onBoard = ({ x, y }: Point) => ({
  x: x * PRINTED,
  y: y * PRINTED * Math.cos(TILT),
});
const place = (city: string) => onBoard(spotAt(city));
const overlapsPoint = (box: Rect, at: Point) => reach(at, box) === 0;

describe("the printed map", () => {
  it("names every city, and no two names touch", () => {
    const boxes = print.names.map(({ city, box }) => moved(box, place(city)));
    expect(boxes).toHaveLength(CITIES.length);
    boxes.forEach((box, i) => {
      for (const other of boxes.slice(0, i))
        expect(overlap(box, other)).toBe(0);
    });
  });

  // Fonts differ between devices.
  it.each([0.5, 0.54, 0.58])(
    "has no name that seems to belong to another city, at width %f",
    (letter) => {
      const wrong = printMap(wide(letter)).names.flatMap(({ city, box }) =>
        CITIES.filter(
          (other) =>
            other !== city && reach(place(other), moved(box, place(city))) < 20,
        ).map((other) => `${city} by ${other}`),
      );
      expect(wrong).toEqual([]);
    },
  );

  it("has a shield for every highway", () => {
    const shown = new Set(print.shields.map(({ highway }) => highway));
    expect(shown.size).toBe(HIGHWAYS.size);
  });

  it.each([0.5, 0.54, 0.58])(
    "has no shield where roads meet, at width %f",
    (letter) => {
      const covered = printMap(wide(letter)).shields.flatMap((shield) => {
        const box = shieldBox(shield.highway, wide(letter));
        const at = onBoard(shield.at);
        return [...SPOTS.values()]
          .filter(({ kind }) => kind !== "dot")
          .filter((spot) => overlapsPoint(moved(box, at), onBoard(spot)))
          .map(({ id }) => `${shield.highway} at ${id}`);
      });
      expect(covered).toEqual([]);
    },
  );

  it("prints no jobs before they are dealt", () => {
    expect(print.jobs({}).size).toBe(0);
  });

  it.each([0.5, 0.54, 0.58])(
    "shows every job, and hardly any touch, at width %f",
    (letter) => {
      const { jobs, names, shields } = printMap(wide(letter));
      let covered = 0;
      const deals = 60;
      for (let deal = 0; deal < deals; deal++) {
        const labels = jobs(
          Object.fromEntries(
            CITIES.map((city, i) => {
              const to = CITIES[(i * 31 + deal * 17) % CITIES.length]!;
              return [city, [`→ ${to}`, "$42,700"]];
            }),
          ),
        );
        expect(labels.size).toBe(CITIES.length);
        const boxes = [
          ...names.map(({ city, box }) => moved(box, place(city))),
          ...shields.map(({ highway, at }) =>
            moved(shieldBox(highway, wide(letter)), onBoard(at)),
          ),
        ];
        for (const [city, { box }] of labels) {
          const there = moved(box, place(city));
          if (boxes.some((other) => overlap(there, other) > 0)) covered++;
          boxes.push(there);
        }
      }
      expect(covered / deals).toBeLessThan(0.25);
    },
  );
});

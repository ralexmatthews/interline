import { describe, expect, it } from "vitest";
import { CITIES, HIGHWAYS, spotAt } from "../data/highwayMap.ts";
import { moved, PRINTED, printMap } from "./labelPlan.ts";
import { TILT } from "./frame.ts";
import { overlap, reach } from "./layout.ts";

// About as wide as the real font.
const wide = (letter: number) => (font: string, text: string) =>
  text.length * Number(/(\d+)px/.exec(font)![1]) * letter;
const measure = wide(0.54);
const print = printMap(measure);
const place = (city: string) => {
  const { x, y } = spotAt(city);
  return { x: x * PRINTED, y: y * PRINTED * Math.cos(TILT) };
};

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

  it("has room for most jobs, clear of each other", () => {
    const jobs = print.jobs(
      Object.fromEntries(CITIES.map((city) => [city, "→ Tulsa $10,000"])),
    );
    expect(jobs.size).toBeGreaterThan(70);
    const boxes = [...jobs].map(([city, box]) => moved(box, place(city)));
    boxes.forEach((box, i) => {
      for (const other of boxes.slice(0, i))
        expect(overlap(box, other)).toBe(0);
    });
  });
});

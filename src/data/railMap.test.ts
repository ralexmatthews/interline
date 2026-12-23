import { describe, expect, it } from "vitest";
import data from "../../data/rail-map.json" with { type: "json" };
import {
  boardFor,
  CARGOS,
  distance,
  fingerprint,
  mapFingerprint,
  otherEnd,
  trackBetween,
} from "./railMap.ts";

const full = boardFor(6);

describe("rail map", () => {
  it("loads the whole map", () => {
    expect(full.cities.size).toBe(72);
    expect(full.tracks.size).toBe(162);
    expect([...full.tracks.values()].reduce((n, t) => n + t.spaces, 0)).toBe(
      387,
    );
  });

  it.each([
    [2, 24, 48],
    [3, 36, 79],
    [4, 48, 106],
    [5, 60, 135],
    [6, 72, 162],
  ])(
    "%i players: %i cities, %i tracks, fully connected",
    (players, cities, tracks) => {
      const b = boardFor(players);
      expect(b.regions).toHaveLength(players * 2);
      expect(b.cities.size).toBe(cities);
      expect(b.tracks.size).toBe(tracks);
      for (const c of b.cities.keys())
        expect(distance(b, "Kansas City", c)).toBeLessThan(100);
    },
  );

  it("gives each region six cities with the one capital first", () => {
    for (const region of full.regions) {
      const ids = full.citiesByRegion.get(region)!;
      expect(ids).toHaveLength(6);
      expect(ids.map((id) => full.cities.get(id)!.isCapital)).toEqual([
        true,
        false,
        false,
        false,
        false,
        false,
      ]);
      for (const id of ids) expect(full.cities.get(id)!.region).toBe(region);
    }
  });

  it("has no city pair twice", () => {
    const pairs = [...full.tracks.values()].map((t) =>
      [t.from, t.to].sort().join("|"),
    );
    expect(new Set(pairs).size).toBe(pairs.length);
  });

  it("indexes tracks by city, only those in play", () => {
    const b = boardFor(2);
    for (const [city, ids] of b.tracksAt) {
      for (const id of ids) {
        const track = b.tracks.get(id)!;
        expect(track.id).toBe(id);
        expect([track.from, track.to]).toContain(city);
        expect(b.cities.has(otherEnd(track, city))).toBe(true);
      }
    }
    expect([...b.tracksAt.values()].flat()).toHaveLength(b.tracks.size * 2);
  });

  it("finds the track between two cities in either direction", () => {
    const track = full.tracks.get(0)!;
    expect(trackBetween(full, track.from, track.to)).toBe(track);
    expect(trackBetween(full, track.to, track.from)).toBe(track);
    expect(otherEnd(track, track.from)).toBe(track.to);
    expect(otherEnd(track, track.to)).toBe(track.from);
    expect(trackBetween(full, "Seattle", "Boston")).toBeUndefined();
    expect(trackBetween(full, "constructor", "Boston")).toBeUndefined();
  });

  it("finds shortest distances", () => {
    expect(distance(boardFor(2), "Kansas City", "Chicago")).toBe(5);
    expect(distance(boardFor(2), "San Antonio", "Green Bay")).toBe(13);
    expect(distance(full, "San Francisco", "Boston")).toBe(29);
    expect(distance(full, "Boston", "Boston")).toBe(0);
  });

  it("rejects a city that is not in play", () => {
    expect(() => distance(boardFor(2), "Kansas City", "Boston")).toThrow(
      RangeError,
    );
  });

  it("caches boards", () => {
    expect(boardFor(6)).toBe(full);
  });

  it("rejects a bad player count", () => {
    expect(() => boardFor(1)).toThrow(RangeError);
    expect(() => boardFor(7)).toThrow(RangeError);
  });
});

describe("cargo", () => {
  it.each([
    [2, { grain: 6, coal: 6, oil: 6, logs: 6 }],
    [3, { grain: 10, coal: 10, oil: 8, logs: 8 }],
    [4, { grain: 15, coal: 11, oil: 11, logs: 11 }],
    [5, { grain: 16, coal: 17, oil: 14, logs: 13 }],
    [6, { grain: 18, coal: 18, oil: 18, logs: 18 }],
  ])("%i players: cities making each cargo", (players, counts) => {
    const made = [...boardFor(players).cities.values()].map((c) => c.makes);
    expect(
      Object.fromEntries(
        CARGOS.map((cargo) => [cargo, made.filter((m) => m === cargo).length]),
      ),
    ).toEqual(counts);
  });

  const makes = (region: string) =>
    full.citiesByRegion.get(region)!.map((id) => full.cities.get(id)!.makes);

  it("gives a specialty region 4 cities making it, the capital among them", () => {
    const specialised = full.regions.filter((r) => full.specialties.get(r));
    expect(specialised).toHaveLength(8);
    for (const region of specialised) {
      const cargo = full.specialties.get(region);
      expect(makes(region)[0]).toBe(cargo);
      expect(makes(region).filter((m) => m === cargo)).toHaveLength(4);
    }
  });

  it("makes all four cargos in a region with no specialty", () => {
    const plain = full.regions.filter((r) => full.specialties.get(r) === null);
    expect(plain).toHaveLength(4);
    for (const region of plain) {
      const counts = CARGOS.map(
        (cargo) => makes(region).filter((m) => m === cargo).length,
      );
      expect(counts.sort()).toEqual([1, 1, 2, 2]);
    }
  });

  it("never joins two regions with the same specialty, none included", () => {
    const regionOf = (id: string) => full.cities.get(id)!.region;
    const clashes = [...full.tracks.values()].filter(({ from, to }) => {
      const [a, b] = [regionOf(from), regionOf(to)];
      return a !== b && full.specialties.get(a) === full.specialties.get(b);
    });
    expect(clashes).toEqual([]);
  });
});

describe("the map fingerprint", () => {
  const copy = () => structuredClone(data) as Parameters<typeof fingerprint>[0];

  it("stays the same when a city only moves on screen", () => {
    const moved = copy();
    moved.regions["Gulf"]!.cities["Memphis"]!.x += 5;
    expect(fingerprint(moved)).toBe(mapFingerprint());
  });

  it("changes with what a city makes or a region's specialty", () => {
    const made = copy();
    made.regions["Gulf"]!.cities["Memphis"]!.makes = "oil";
    const special = copy();
    special.regions["Gulf"]!.specialty = "oil";
    const prints = [made, special].map(fingerprint);
    expect(new Set([...prints, mapFingerprint()]).size).toBe(3);
  });

  it("changes with a track, a capital, a city name or a board", () => {
    const longer = copy();
    longer.tracks[3]!.spaces++;
    const reordered = copy();
    reordered.tracks.reverse();
    const capital = copy();
    capital.regions["Gulf"]!.capital = "Memphis";
    const renamed = copy();
    const { cities } = renamed.regions["Gulf"]!;
    cities["Natchez"] = cities["Jackson"]!;
    delete cities["Jackson"];
    const boards = copy();
    boards.boards["2"]!.pop();
    const prints = [longer, reordered, capital, renamed, boards].map(
      fingerprint,
    );
    expect(new Set([...prints, mapFingerprint()]).size).toBe(6);
  });
});

import {
  CITIES,
  HIGHWAYS,
  spotAt,
  SPOTS,
  STRETCHES,
  type CityId,
  type HighwayId,
  type Point,
} from "../data/highwayMap.ts";
import { TILT } from "./frame.ts";
import { lineBetween, partWay } from "./geometry.ts";
import { boxAround, crowd, overlap, reach, type Rect } from "./layout.ts";

/**
 * Where the words on the board go. They are part of the map, as if printed on
 * it: each has one place and one size, and only grows as the map does.
 */

/** Larger on the map. */
export const BIG: ReadonlySet<CityId> = new Set(
  (
    "New York|Los Angeles|Chicago|Houston|Dallas|Phoenix|Philadelphia|Atlanta|" +
    "Miami|Denver|Seattle|San Francisco|Boston|Detroit|Minneapolis|" +
    "Kansas City|St. Louis|New Orleans|Salt Lake City|Washington"
  ).split("|"),
);
const RANKED = CITIES.toSorted(
  (a, b) =>
    Number(BIG.has(b)) - Number(BIG.has(a)) ||
    spotAt(b).highways.length - spotAt(a).highways.length,
);

const FONT = `"Avenir Next", "Segoe UI", system-ui, sans-serif`;
/** Sizes are in pixels at `PRINTED`, and scale with the map. */
export type Text = { font: string; height: number };
export const NAME: Text = { font: `600 12px ${FONT}`, height: 15 };
export const BIG_NAME: Text = { font: `700 14px ${FONT}`, height: 17 };
export const JOB: Text = { font: `500 9px ${FONT}`, height: 11 };
export const SHIELD: Text = { font: `700 9px ${FONT}`, height: 13 };
export const TAG: Text = { font: `700 12px ${FONT}`, height: 21 };
const SHIELD_PADDING = 7;

/** How wide a text is, in pixels. */
export type Measure = (font: string, text: string) => number;

export const SIDES = [
  "right",
  "left",
  "below",
  "above",
  "belowRight",
  "aboveRight",
  "belowLeft",
  "aboveLeft",
] as const;
export type Side = (typeof SIDES)[number];

/** From the middle of a city to its name. */
const GAP = 11;

/** Words this near to another city, in pixels, seem to belong to that one. */
export const TOO_NEAR = 26;

/** Where a name goes, from the middle of its city. Its job goes
 * under it, so straight above the city there has to be room for both. */
export function nameBox(side: Side, width: number, height: number): Rect {
  const x0 = side.endsWith("ight")
    ? GAP
    : side.endsWith("eft")
      ? -GAP - width
      : -width / 2;
  const y0 = side.startsWith("below")
    ? GAP * (side === "below" ? 1 : 0.7)
    : side.startsWith("above")
      ? -GAP * 0.7 - height - (side === "above" ? JOB.height : 0)
      : -height / 2;
  return { x0, y0, x1: x0 + width, y1: y0 + height };
}

export function jobBox(side: Side, name: Rect, width: number): Rect {
  const x0 = side.endsWith("ight")
    ? name.x0
    : side.endsWith("eft")
      ? name.x1 - width
      : -width / 2;
  return { x0, y0: name.y1, x1: x0 + width, y1: name.y1 + JOB.height };
}

/** Other places for a job, for when the usual one is taken: to either side,
 * over the name, and on two lines. The likeliest first. */
function otherJobBoxes(
  name: Rect,
  /** Of the whole job on one line, and of the longer half of it. */
  width: { whole: number; half: number },
): { box: Rect; split: boolean }[] {
  return [false, true].flatMap((split) => {
    const across = split ? width.half : width.whole;
    const height = JOB.height * (split ? 2 : 1);
    const middle = (name.x0 + name.x1 - across) / 2;
    return [name.y1, name.y0 - height].flatMap((y0) =>
      [name.x0, name.x1 - across, middle].map((x0) => ({
        box: { x0, y0, x1: x0 + across, y1: y0 + height },
        split,
      })),
    );
  });
}

export const moved = (box: Rect, { x, y }: Point): Rect => ({
  x0: box.x0 + x,
  y0: box.y0 + y,
  x1: box.x1 + x,
  y1: box.y1 + y,
});

/** The zoom the map is laid out for, in pixels per map unit. A lower one makes
 * all words larger on the map, and leaves less room between them. */
export const PRINTED = 2.4;
/** Half the width of a city's square there. */
const SQUARE = 6;

const LEAN = Math.cos(TILT);
/** Where a place is on the flat board, in pixels at `PRINTED`. */
const onBoard = ({ x, y }: Point): Point => ({
  x: x * PRINTED,
  y: y * PRINTED * LEAN,
});
const cityAt = (city: CityId): Point => onBoard(spotAt(city));

/** "I-76 West" is "I-76 W" on a shield. */
export const onShield = (id: HighwayId): string =>
  id.replace(/(East|West)$/, (side) => side[0]!);

export const styleOf = (city: CityId): Text =>
  BIG.has(city) ? BIG_NAME : NAME;

/** A side for a city's name and job, and what is under them there. */
type Choice = { side: Side; boxes: Rect[]; cost: number };

/** About as wide as most jobs. */
const SOME_JOB = "→ Kansas City $24,600";

/** The side of its city each name goes on, clear of roads and other names. */
function chooseSides(measure: Measure): Map<CityId, Side> {
  const roads = STRETCHES.flatMap(({ lines }) => lines.flat()).map(onBoard);
  const dots = [...SPOTS.values()]
    .filter(({ kind }) => kind !== "dot")
    .map((spot) => ({
      id: spot.id,
      box: boxAround(onBoard(spot), SQUARE * 2, SQUARE * 2),
    }));
  const jobWidth = measure(JOB.font, SOME_JOB);
  /** For each city and side: its name, its job, and what is under them. */
  const choices = new Map(
    CITIES.map((city) => {
      const { font, height } = styleOf(city);
      const width = measure(font, city);
      return [
        city,
        SIDES.map((side, i): Choice => {
          const name = nameBox(side, width, height);
          const boxes = [name, jobBox(side, name, jobWidth)].map((box) =>
            moved(box, cityAt(city)),
          );
          let cost = i * 0.4;
          boxes.forEach((box, line) => {
            for (const dot of dots)
              if (dot.id !== city && overlap(dot.box, box) > 0)
                cost += line === 0 ? 20 : 6;
            for (const other of CITIES) {
              if (other === city) continue;
              const near = 1 - reach(cityAt(other), box) / TOO_NEAR;
              if (near > 0) cost += near * (line === 0 ? 60 : 40);
            }
            for (const { x, y } of roads)
              if (x > box.x0 && x < box.x1 && y > box.y0 && y < box.y1)
                cost += line === 0 ? 1 : 0.4;
          });
          return { side, boxes, cost };
        }),
      ];
    }),
  );
  /** How badly two cities' words cover each other. Names matter most. */
  const clash = (a: Choice, b: Choice): number => {
    let cost = 0;
    a.boxes.forEach((one, i) =>
      b.boxes.forEach((other, j) => {
        if (overlap(one, other) > 0) cost += [200, 25, 10][i + j]!;
      }),
    );
    return cost;
  };
  /** The cities whose words could meet a city's own. */
  const near = new Map(
    CITIES.map((city) => {
      const { x, y } = cityAt(city);
      const others = RANKED.filter((other) => {
        const at = cityAt(other);
        const close = Math.abs(at.x - x) < 270 && Math.abs(at.y - y) < 75;
        return other !== city && close;
      });
      return [city, others];
    }),
  );
  const chosen = new Map<CityId, Choice>();
  /** What a choice costs next to all others so far, but for one city. */
  const costOf = (city: CityId, choice: Choice, but?: CityId): number =>
    near.get(city)!.reduce((sum, other) => {
      const there = other === but ? undefined : chosen.get(other);
      return there ? sum + clash(choice, there) : sum;
    }, choice.cost);
  // Later rounds know where every other name went.
  for (let round = 0; round < 6; round++) {
    for (const city of RANKED) {
      let least = Infinity;
      for (const choice of choices.get(city)!) {
        const cost = costOf(city, choice);
        if (cost >= least) continue;
        least = cost;
        chosen.set(city, choice);
      }
    }
    // Two cities can be in each other's way, so that neither can move alone.
    for (const city of RANKED)
      for (const other of near.get(city)!) {
        const now = [chosen.get(city)!, chosen.get(other)!] as const;
        let least =
          costOf(city, now[0], other) +
          costOf(other, now[1], city) +
          clash(...now);
        // Both are as good as they can be.
        if (least < 2) continue;
        const theirs = choices
          .get(other)!
          .map((choice) => ({ choice, cost: costOf(other, choice, city) }));
        for (const mine of choices.get(city)!) {
          const own = costOf(city, mine, other);
          if (own >= least) continue;
          for (const { choice, cost } of theirs) {
            const both = own + cost + clash(mine, choice);
            if (both >= least) continue;
            least = both;
            chosen.set(city, mine).set(other, choice);
          }
        }
      }
  }
  return new Map([...chosen].map(([city, { side }]) => [city, side]));
}

/** Where roads meet, with room for a finger. No shield goes there. */
const CROSSINGS: readonly Rect[] = [...SPOTS.values()]
  .filter(({ kind }) => kind === "junction")
  .map((spot) => boxAround(onBoard(spot), 16, 16));

/** Between two shields of one highway. */
const SHIELDS_APART = 300;

export type Shield = { key: string; highway: HighwayId; at: Point };
/** Places along each highway for its shield, those near the middle first. */
const ANCHORS: ReadonlyMap<HighwayId, Shield[]> = new Map(
  [...HIGHWAYS.values()].map(({ id, pieces }) => [
    id,
    pieces
      .flatMap((piece, n) =>
        // On each spot, and on the way to the next.
        piece.slice(1).flatMap((to, i) => {
          const line = lineBetween(piece[i]!, to);
          return [0.5, 0, 0.25, 0.75].map((share) => ({
            key: `${id} ${n}.${i}.${share}`,
            highway: id,
            at: partWay(line, share),
            off: Math.abs(i + share - piece.length / 2),
          }));
        }),
      )
      .toSorted((a, b) => a.off - b.off),
  ]),
);
const LONGEST_FIRST = [...HIGHWAYS.values()]
  .toSorted((a, b) => b.dots - a.dots)
  .map(({ id }) => id);
const EVERY_SHIELD = LONGEST_FIRST.flatMap((id) => ANCHORS.get(id)!);

/** Around the middle of a shield. */
export const shieldBox = (highway: HighwayId, measure: Measure): Rect =>
  boxAround(
    { x: 0, y: 0 },
    measure(SHIELD.font, onShield(highway)) + SHIELD_PADDING,
    SHIELD.height,
  );

export type NameLabel = {
  city: CityId;
  side: Side;
  /** From the middle of the city. */
  box: Rect;
};
/** Everything printed on the map, which never changes. */
export type Print = {
  names: readonly NameLabel[];
  shields: readonly Shield[];
  /** Every job, under its city's name if there is room. */
  jobs: (jobs: Readonly<Record<CityId, JobText>>) => Map<CityId, JobLabel>;
};
/** Where a job goes, and what it pays. */
export type JobText = readonly [goes: string, pays: string];
/** On two lines where one is too long. `box` is from the middle of the city. */
export type JobLabel = { lines: readonly string[]; box: Rect };

/** Lays out the map, for the fonts of this device. */
export function printMap(measure: Measure): Print {
  const sides = chooseSides(measure);
  const taken: Rect[] = CITIES.map((city) =>
    boxAround(cityAt(city), SQUARE * 1.6, SQUARE * 1.6),
  );
  const names = CITIES.map((city): NameLabel => {
    const side = sides.get(city)!;
    const { font, height } = styleOf(city);
    const box = nameBox(side, measure(font, city), height);
    taken.push(moved(box, cityAt(city)));
    return { city, side, box };
  });

  const jobWidth = measure(JOB.font, SOME_JOB);
  const usualJobs = names.map(({ city, side, box }) =>
    moved(jobBox(side, box, jobWidth), cityAt(city)),
  );
  const room = crowd(taken);
  const shields: Shield[] = [];
  const add = (shield: Shield, overJobs: boolean): boolean => {
    const point = onBoard(shield.at);
    const box = moved(shieldBox(shield.highway, measure), point);
    if (CROSSINGS.some((other) => overlap(other, box) > 0)) return false;
    if (!overJobs && usualJobs.some((job) => overlap(job, box) > 0))
      return false;
    if (!room.add(box)) return false;
    shields.push(shield);
    return true;
  };
  // Every highway needs one, even if a job has to go. The short ones have the
  // fewest places for it.
  for (const highway of LONGEST_FIRST.toReversed()) {
    const places = ANCHORS.get(highway)!;
    if (places.some((place) => add(place, false))) continue;
    if (places.some((place) => add(place, true))) continue;
    // No clear place at all, so the one that covers least.
    const covers = (place: Shield) => {
      const box = moved(shieldBox(highway, measure), onBoard(place.at));
      return [...taken, ...CROSSINGS].reduce(
        (sum, other) => sum + overlap(other, box),
        0,
      );
    };
    const [best] = places.toSorted((a, b) => covers(a) - covers(b));
    room.force(moved(shieldBox(highway, measure), onBoard(best!.at)));
    shields.push(best!);
  }
  for (const shield of EVERY_SHIELD) {
    const { x, y } = onBoard(shield.at);
    const near = shields.some((other) => {
      const at = onBoard(other.at);
      const away = Math.hypot(at.x - x, at.y - y);
      return other.highway === shield.highway && away < SHIELDS_APART;
    });
    if (!near) add(shield, false);
  }

  const jobs: Print["jobs"] = (texts) => {
    const used = [...taken];
    const free = crowd(used);
    const labels = new Map<CityId, JobLabel>();
    const crowdedOut: CityId[] = [];
    for (const city of RANKED) {
      const text = texts[city];
      // Before the jobs are dealt, there are none.
      if (!text) continue;
      const line = text.join(" ");
      const { side, box: name } = names[CITIES.indexOf(city)]!;
      const box = jobBox(side, name, measure(JOB.font, line));
      if (free.add(moved(box, cityAt(city))))
        labels.set(city, { lines: [line], box });
      else crowdedOut.push(city);
    }
    // These go wherever they cover least, as every job has to be seen.
    for (const city of crowdedOut) {
      const text = texts[city]!;
      const line = text.join(" ");
      const width = {
        whole: measure(JOB.font, line),
        half: Math.max(...text.map((half) => measure(JOB.font, half))),
      };
      const near = CITIES.filter((other) => other !== city).map(cityAt);
      let best: JobLabel | null = null;
      let least = Infinity;
      const { box: name } = names[CITIES.indexOf(city)]!;
      otherJobBoxes(name, width).forEach(({ box, split }, i) => {
        const there = moved(box, cityAt(city));
        const cost =
          i +
          used.reduce((sum, other) => sum + overlap(other, there), 0) * 10 +
          near.reduce(
            (sum, at) => sum + Math.max(0, TOO_NEAR - reach(at, there)),
            0,
          );
        if (cost >= least) return;
        [best, least] = [{ lines: split ? text : [line], box }, cost];
      });
      labels.set(city, best!);
      free.force(moved(best!.box, cityAt(city)));
    }
    return labels;
  };
  return { names, shields, jobs };
}

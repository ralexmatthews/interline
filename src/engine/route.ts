import {
  highwayAt,
  spotAt,
  type HighwayId,
  type SpotId,
} from "../data/highwayMap.ts";

/** One way to go from one spot to another without changing roads. */
export type Way = {
  /** More than one if they share the whole way. */
  highways: HighwayId[];
  /** Every spot after the start. */
  path: SpotId[];
};

/** Every single highway that goes from one spot to the other. */
export function waysBetween(from: SpotId, to: SpotId): Way[] {
  if (from === to) return [];
  const ways = new Map<string, Way>();
  for (const highway of spotAt(from).highways)
    for (const piece of highwayAt(highway).pieces) {
      const [start, end] = [piece.indexOf(from), piece.indexOf(to)];
      if (start < 0 || end < 0) continue;
      const path =
        start < end
          ? piece.slice(start + 1, end + 1)
          : piece.slice(end, start).toReversed();
      const key = path.join();
      const same = ways.get(key);
      if (same) same.highways.push(highway);
      else ways.set(key, { highways: [highway], path });
    }
  return [...ways.values()];
}

/** A spot on a planned route. `sleep` means stopping there for the night. */
export type Step = { spot: SpotId; sleep?: boolean };

/**
 * Where each night falls, as places in `route`: wherever the player plans to
 * sleep, or else where the day's dots run out. The end of the route is one
 * only if the dots run out right there.
 */
export function nightsOn(
  route: readonly Step[],
  /** Dots left today. */
  left: number,
  /** Dots a day after that. */
  range: number,
): number[] {
  const nights: number[] = [];
  let dots = left;
  route.forEach(({ sleep }, i) => {
    // Today's dots can already be gone.
    if (dots === 0) dots = range;
    dots--;
    if (dots > 0 && !sleep) return;
    nights.push(i);
    dots = range;
  });
  return nights;
}

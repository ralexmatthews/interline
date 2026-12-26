import {
  CITIES,
  distancesFrom,
  HIGHWAYS,
  nextTo,
  numberOf,
  SPOT_IDS,
  spotAt,
  type HighwayId,
} from "../data/highwayMap.ts";

/** Trips between all pairs of cities that pass each spot, one way each. */
function tripsPast(): Float64Array {
  const total = new Float64Array(SPOT_IDS.length);
  const isCity = new Uint8Array(SPOT_IDS.length);
  for (const city of CITIES) isCity[numberOf(city)] = 1;
  const spots = SPOT_IDS.map((_, i) => i);
  for (const city of CITIES) {
    const dots = distancesFrom(city);
    const through = Float64Array.from(isCity);
    // From the far end back, each spot hands its trips to one nearer.
    for (const spot of spots.toSorted((a, b) => dots[b]! - dots[a]!)) {
      total[spot]! += through[spot]!;
      const back = nextTo(spot).find((n) => dots[n] === dots[spot]! - 1);
      if (back !== undefined) through[back]! += through[spot]!;
    }
  }
  return total;
}

let shares: Map<HighwayId, number> | undefined;

/** The share of all driving, by the shortest ways, that is on this highway. */
export function trafficOn(highway: HighwayId): number {
  if (!shares) {
    const trips = tripsPast();
    const all = trips.reduce((sum, n) => sum + n, 0);
    shares = new Map([...HIGHWAYS.keys()].map((id) => [id, 0]));
    trips.forEach((n, i) => {
      for (const id of spotAt(SPOT_IDS[i]!).highways)
        shares!.set(id, shares!.get(id)! + n / all);
    });
  }
  return shares.get(highway)!;
}

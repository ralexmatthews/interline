export type RngState = number;

export function checkSeed(seed: number): void {
  if (!Number.isSafeInteger(seed))
    throw new RangeError(`The seed must be a whole number, not ${seed}`);
}

/** Mulberry32. 0 <= value < 1. */
export function nextFloat(rng: RngState): [value: number, next: RngState] {
  const next = (rng + 0x6d2b79f5) >>> 0;
  let t = Math.imul(next ^ (next >>> 15), next | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, next];
}

export function nextInt(
  rng: RngState,
  below: number,
): [value: number, next: RngState] {
  const [value, next] = nextFloat(rng);
  return [Math.floor(value * below), next];
}

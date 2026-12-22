import { describe, expect, it } from "vitest";
import { nextFloat, nextInt, type RngState } from "./rng.ts";

function take(seed: RngState, count: number): number[] {
  let rng = seed;
  return Array.from({ length: count }, () => {
    const [value, next] = nextFloat(rng);
    rng = next;
    return value;
  });
}

describe("rng", () => {
  it("gives the same values for the same seed", () => {
    expect(take(42, 5)).toEqual(take(42, 5));
    expect(take(42, 5)).not.toEqual(take(43, 5));
  });

  it("stays in [0, 1)", () => {
    const values = take(7, 10_000);
    expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...values)).toBeLessThan(1);
  });

  it("hits every integer below the limit", () => {
    let rng: RngState = 1;
    const seen = new Set<number>();
    for (let i = 0; i < 200; i++) {
      const [value, next] = nextInt(rng, 6);
      seen.add(value);
      rng = next;
    }
    expect([...seen].sort()).toEqual([0, 1, 2, 3, 4, 5]);
  });
});

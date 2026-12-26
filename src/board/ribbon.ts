import { BufferGeometry, Color, Float32BufferAttribute } from "three";
import type { Point } from "../data/highwayMap.ts";
import { SCALE, toWorld } from "./space.ts";

export type Ribbon = {
  line: readonly Point[];
  /** In map units. */
  width: number;
  color: string;
  height: number;
};

/** The furthest a corner may stick out, in half widths. */
const SHARPEST = 1.6;

/** Flat strips along lines, as one shape with a color for each. */
export function ribbons(strips: readonly Ribbon[]): BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const index: number[] = [];
  const paint = new Color();
  for (const { line, width, color, height } of strips) {
    paint.set(color);
    const half = (width * SCALE) / 2;
    const start = positions.length / 3;
    line.forEach((point, i) => {
      const [x, , z] = toWorld(point);
      const before = line[Math.max(0, i - 1)]!;
      const after = line[Math.min(line.length - 1, i + 1)]!;
      const side = (a: Point, b: Point) => {
        const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        return { x: -(b.y - a.y) / length, y: (b.x - a.x) / length };
      };
      const first = i === 0 ? side(point, after) : side(before, point);
      const second = i === line.length - 1 ? first : side(point, after);
      const sum = { x: first.x + second.x, y: first.y + second.y };
      const length = Math.hypot(sum.x, sum.y) || 1;
      const out = Math.min(SHARPEST, 2 / length) * half;
      const [dx, dz] = [(sum.x / length) * out, (sum.y / length) * out];
      positions.push(x + dx, height, z + dz, x - dx, height, z - dz);
      colors.push(paint.r, paint.g, paint.b, paint.r, paint.g, paint.b);
      if (i === 0) return;
      const at = start + i * 2;
      index.push(at - 2, at, at - 1, at - 1, at, at + 1);
    });
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setIndex(index);
  return geometry;
}

import type { Cargo } from "../data/railMap.ts";
import { CARGO_COLORS } from "./colors.ts";

const GRAIN = [
  "M12 1c2 2.1 2 4.7 0 6.8c-2-2.1-2-4.7 0-6.8z",
  "M11.2 9.5h1.6V23h-1.6z",
  ...[11.5, 16, 20.5].flatMap((y) => [
    `M13.2 ${y}c0-3.2 1.9-5 5.8-5.2c.2 3.6-1.9 5.2-5.8 5.2z`,
    `M10.8 ${y}c0-3.2-1.9-5-5.8-5.2c-.2 3.6 1.9 5.2 5.8 5.2z`,
  ]),
].join("");

const ORE = [
  "M7.6 10.4 8.6 5.2 12.8 2.8 17 4.9 17.8 9.2 13.4 11.4z",
  "M1.8 20.6 1.4 15.8 4.8 12.2 9.6 12.6 11.6 16.6 10 21z",
  "M13 21 13.4 15.8 16.4 12.8 20.6 12 22.8 16.4 21.6 21z",
].join("");

const OIL =
  "M12 1.5C10 5.5 4.5 11 4.5 15.4a7.5 7.5 0 0 0 15 0C19.5 11 14 5.5 12 1.5z";

/** `sweep` is the direction it is drawn in: one cuts a hole in the other. */
const circle = (x: number, y: number, r: number, sweep: 0 | 1): string =>
  `M${x - r} ${y}a${r} ${r} 0 1 ${sweep} ${2 * r} 0a${r} ${r} 0 1 ${sweep} ${-2 * r} 0z`;

const LOGS = [
  [12, 6.4],
  [6.3, 16.9],
  [17.7, 16.9],
]
  .map(
    ([x, y]) =>
      circle(x!, y!, 5.5, 0) + circle(x!, y!, 3.6, 1) + circle(x!, y!, 1.6, 0),
  )
  .join("");

/** For a 24 x 24 box, to be filled. */
export const CARGO_PATHS: Record<Cargo, string> = {
  grain: GRAIN,
  ore: ORE,
  oil: OIL,
  logs: LOGS,
};

export function CargoIcon({ cargo }: { cargo: Cargo }) {
  const { fill, mark } = CARGO_COLORS[cargo];
  return (
    <svg
      className="icon cargo"
      viewBox="0 0 24 24"
      aria-hidden="true"
      style={{ background: fill }}
    >
      <path d={CARGO_PATHS[cargo]} fill={mark} />
    </svg>
  );
}

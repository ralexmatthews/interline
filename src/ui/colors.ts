import type { Cargo } from "../data/railMap.ts";
import type { PlayerId } from "../engine/index.ts";

const PLAYER_COLORS = [
  "#d6303a",
  "#1c6dd0",
  "#138a53",
  "#e07a00",
  "#7a3cc2",
  "#e056b0",
];

/** Strong colors belong to players only. */
export const playerColor = (player: PlayerId): string =>
  PLAYER_COLORS[Number(player.slice(1))] ?? "#444444";

export const INK = "#1d2a2e";
export const PAPER = "#fbfaf4";
export const WATER = "#8fb0b8";
export const LAND_TOP = "#c3c6ae";
export const LAND_EDGE = "#93855f";
export const STATE_LINE = "#a4a68c";
export const REGION_NAME = "#5f645252";
/** Capitals, painted like enamel signs. */
export const ENAMEL = "#1f4a43";
/** What is selected or can be done. */
export const ACCENT = "#ffd24a";
export const TIES = { bare: "#a99f88", open: "#5d533f", built: "#4a3426" };
export const RAIL = "#e6eaec";
export const POST = "#8b8370";
/** `mark` is drawn on `fill`. `tint` is for the regions known for it. */
export const CARGO_COLORS: Record<
  Cargo,
  { fill: string; mark: string; tint: string }
> = {
  grain: { fill: "#f0c63c", mark: INK, tint: "#ebdfa6" },
  ore: { fill: "#8b5a35", mark: PAPER, tint: "#d9bfa5" },
  oil: { fill: "#262a2c", mark: PAPER, tint: "#9b9f9f" },
  logs: { fill: "#5f8f3e", mark: PAPER, tint: "#c6d6b1" },
};
/** For regions with no specialty. */
export const PLAIN_TINT = "#eeece2";

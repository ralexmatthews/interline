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

export const GROUND = "#e8ecef";
export const INK = "#17212b";
export const UNBUILT = "#a9b3bc";
export const PATCHES = [
  "#dfe6df",
  "#e4e0ea",
  "#ebe5da",
  "#dbe5ec",
  "#ece0de",
  "#dce8e6",
];

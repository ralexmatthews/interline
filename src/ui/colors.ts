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
export const LAND_TOP = "#dfe1d0";
export const LAND_EDGE = "#a8997a";
export const STATE_LINE = "#b5b69f";
export const REGION_NAME = "#8d927f99";
/** Capitals, painted like enamel signs. */
export const ENAMEL = "#1f4a43";
/** What is selected or can be done. */
export const ACCENT = "#ffd24a";
export const TIES = { bare: "#a99f88", open: "#5d533f", built: "#4a3426" };
export const RAIL = "#e6eaec";
export const POST = "#8b8370";
export const PATCHES = [
  "#d3dfc4",
  "#dcd6e4",
  "#eddcc0",
  "#c9dde3",
  "#ecd2ca",
  "#dfe3b9",
  "#cfdcee",
  "#e6d3dd",
];

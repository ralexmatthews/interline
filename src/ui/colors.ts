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

/** Null is the bank, for highways nobody owns. */
export const ownerColor = (player: PlayerId | null): string =>
  player === null ? BANK : playerColor(player);

export const INK = "#1d2a2e";
export const PAPER = "#fbfaf4";
export const WATER = "#8fb0b8";
export const LAND_TOP = "#c9ccb6";
export const LAND_EDGE = "#93855f";
export const STATE_LINE = "#aeb097";
/** What is selected or planned. */
export const ACCENT = "#ffd24a";
export const BANK = "#5b676b";
/** A road nobody owns: its edge, its surface and its dots. */
export const ROAD = { edge: "#8d8a78", top: "#f3efe0", dot: "#8d8a78" };

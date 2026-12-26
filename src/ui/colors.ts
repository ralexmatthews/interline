import { HIGHWAYS, type HighwayId } from "../data/highwayMap.ts";
import type { PlayerId } from "../engine/index.ts";

const PLAYER_COLORS = [
  "#d6303a",
  "#1c6dd0",
  "#138a53",
  "#e07a00",
  "#7a3cc2",
  "#e056b0",
];

export const playerColor = (player: PlayerId): string =>
  PLAYER_COLORS[Number(player.slice(1))] ?? "#444444";

/** Null is the bank, for highways nobody owns. */
export const ownerColor = (player: PlayerId | null): string =>
  player === null ? BANK : playerColor(player);

export const INK = "#1d2a2e";
export const PAPER = "#fbfaf4";
export const WATER = "#c9dde3";
export const LAND_TOP = "#f7f3e8";
export const LAND_EDGE = "#b9c4c2";
export const STATE_LINE = "#ddd5c0";
/** What is selected or planned. */
export const ACCENT = "#ffd24a";
export const BANK = "#5b676b";

const ROAD_COLORS = [
  "#c0392b",
  "#1f5fa8",
  "#2e8b57",
  "#d9822b",
  "#7d3c98",
  "#0e8c8c",
  "#8a5a2b",
  "#d4508a",
  "#4a5a6a",
  "#7a9a1f",
  "#3949ab",
  "#b8860b",
];

/** Highways that meet differ, as far as the colors go. */
const roadColors = new Map<HighwayId, string>();
for (const { id, meets } of [...HIGHWAYS.values()].toSorted(
  (a, b) => b.meets.length - a.meets.length,
)) {
  const near = new Set(meets.map((other) => roadColors.get(other)));
  const used = [...roadColors.values()];
  const count = (color: string) => used.filter((c) => c === color).length;
  const free = ROAD_COLORS.filter((color) => !near.has(color));
  const [color] = (free.length > 0 ? free : ROAD_COLORS).toSorted(
    (a, b) => count(a) - count(b),
  );
  roadColors.set(id, color!);
}

/** A highway's own color, shown until someone buys it. */
export const roadColor = (highway: HighwayId): string =>
  roadColors.get(highway)!;

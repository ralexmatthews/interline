import { describe, expect, it } from "vitest";
import { boardFor, distance } from "../data/railMap.ts";
import type { RngState } from "./rng.ts";
import { DEFAULT_RULES } from "./rules.ts";
import { drawTicket, makeTicket } from "./tickets.ts";
import type { Ticket } from "./types.ts";

describe("makeTicket", () => {
  const board = boardFor(2);
  const pay = (from: string, to: string) =>
    makeTicket(DEFAULT_RULES, board, 1, from, to).payout;

  it("pays $100 a space under 5 spaces and $200 from 5", () => {
    expect(pay("Kansas City", "St. Louis")).toBe(200);
    expect(pay("Kansas City", "Dallas")).toBe(400);
    expect(pay("Kansas City", "Chicago")).toBe(1000);
    expect(pay("San Antonio", "Green Bay")).toBe(2600);
  });

  it("records the ends and the shortest distance", () => {
    expect(
      makeTicket(DEFAULT_RULES, board, 9, "Kansas City", "Chicago"),
    ).toEqual({
      id: 9,
      from: "Kansas City",
      to: "Chicago",
      spaces: distance(board, "Kansas City", "Chicago"),
      payout: 1000,
    });
  });
});

describe("drawTicket", () => {
  const board = boardFor(4);
  const draws: Ticket[] = [];
  let rng: RngState = 2024;
  for (let id = 0; id < 20_000; id++) {
    const [ticket, next] = drawTicket(
      DEFAULT_RULES,
      board,
      "Heartland",
      id,
      rng,
    );
    draws.push(ticket);
    rng = next;
  }
  const regionOf = (city: string) => board.cities.get(city)!.region;
  const share = (list: Ticket[], test: (ticket: Ticket) => boolean) =>
    list.filter(test).length / list.length;
  it("starts in the region and never ends where it starts", () => {
    expect(draws.every((t) => regionOf(t.from) === "Heartland")).toBe(true);
    expect(draws.every((t) => t.from !== t.to)).toBe(true);
  });

  it("stays in the region for the local share", () => {
    const local = share(draws, (t) => regionOf(t.to) === "Heartland");
    expect(Math.abs(local - 0.75)).toBeLessThan(0.02);
  });

  it("weights the capital as the origin", () => {
    const capital = share(draws, (t) => t.from === "Kansas City");
    expect(Math.abs(capital - 3 / 8)).toBeLessThan(0.02);
  });

  it("spreads local destinations evenly over the other 5 cities", () => {
    const cities = board.citiesByRegion.get("Heartland")!;
    for (const from of cities) {
      const local = draws.filter(
        (t) => t.from === from && regionOf(t.to) === "Heartland",
      );
      for (const to of cities.filter((city) => city !== from)) {
        const part = share(local, (t) => t.to === to);
        expect(Math.abs(part - 1 / 5)).toBeLessThan(0.05);
      }
    }
  });

  it("spreads out-of-region tickets evenly over the other regions", () => {
    const away = draws.filter((t) => regionOf(t.to) !== "Heartland");
    const others = board.regions.filter((r) => r !== "Heartland");
    for (const region of others) {
      const part = share(away, (t) => regionOf(t.to) === region);
      expect(Math.abs(part - 1 / others.length)).toBeLessThan(0.02);
    }
  });

  it("weights the capital of another region as the destination", () => {
    const northeast = draws.filter((t) => regionOf(t.to) === "Northeast");
    const capital = share(northeast, (t) => t.to === "New York");
    expect(Math.abs(capital - 3 / 8)).toBeLessThan(0.06);
  });
});
